import type {
  ActiveAiBattle,
  CampaignAlert,
  CampaignState,
  Difficulty,
  FactionId,
  FleetComposition,
  MoonState,
  SectorState,
  StrategicFleet,
  StructureDef,
  TradeConvoy,
} from '../data/types';
import {
  computeTravelDurationFromDistance,
  ECONOMY_CONFIG,
  getUnitBuildTime,
  getUnitEffectiveCost,
  isCapitalShip,
} from '../data/economyConfig';
import { ALL_FACTION_IDS, FACTIONS } from '../data/factions';
import { GALAXY_SECTORS, getSectorDistance, SECTOR_BY_ID } from '../data/galaxy';
import { getMoonsForSector, MOON_BY_ID, MOONS } from '../data/moons';
import { STRUCTURES } from '../data/structures';
import { areTechPrereqsMet, getTechNodeById, getUnlockTechForUnit, isUnitUnlocked } from '../data/techTree';
import { UNITS } from '../data/units';

function makeFactionRecord<T>(factory: () => T): Record<FactionId, T> {
  return {
    thanaric: factory(),
    vanati: factory(),
    xyntaria: factory(),
    dronos: factory(),
    kurax: factory(),
  };
}
import {
  areSectorsConnected,
  calculateFleetSupplyUsed,
  calculateFactionIncomeBreakdown,
  calculateFactionStorageCaps,
  canMoveFleetAlongLane,
  canonicalLaneKey,
  checkCampaignWinner,
  computeSectorVisibility,
  countOwnedAndQueuedUnit,
  getBlockadedLanes,
  isEnemyFleetVisible,
  stepSectorCapture,
} from './rules';
import { BATTLE_CONFIG } from '../data/battleConfig';
import {
  getAdmiralProfile,
  getAdmiralUnlockTech,
  getCommandShipUnitId,
  getDefaultAdmiralId,
  getFleetAdmiralIds,
  getFleetCommandCap,
  isAdmiralRoleUnlocked,
  MAX_ADMIRALS_PER_FLEET,
  syncFleetAdmiralFields,
} from './admirals';
import { audio } from './audio';
import {
  BattleSimulation,
  WORLD_H,
  WORLD_W,
  type BattleResearchBonus,
  type BattleSummary,
} from './simulation';
import {
  DEFAULT_BATTLE_SIZE,
  MAX_DEFENSE_STATION_LEVEL,
  getDefenseStationGarrisonUnits,
  getDefenseStationUpgradeCost,
  sanitizeBattleSize,
} from './garrison';

export const CAMPAIGN_SLOT_COUNT = 3;
export type CampaignSlotIndex = 0 | 1 | 2;

const STORAGE_KEY = 'erebus_conflict_campaign_save_v1';
const SLOT_STORAGE_KEYS: readonly string[] = [
  'erebus_conflict_campaign_slot_0_v1',
  'erebus_conflict_campaign_slot_1_v1',
  'erebus_conflict_campaign_slot_2_v1',
];
const ACTIVE_SLOT_KEY = 'erebus_conflict_active_slot_v1';
const AUTOSAVE_INTERVAL_MS = 20_000;

export interface CampaignSlotSummary {
  slot: CampaignSlotIndex;
  empty: boolean;
  playerFaction: FactionId | null;
  difficulty: Difficulty | null;
  sectorsOwned: number;
  totalSectors: number;
  fleetsCount: number;
  credits: number;
  alloys: number;
  elapsedTime: number;
  winner: FactionId | null;
  autosaveTimestamp: number;
}

let activeSaveSlotCache: CampaignSlotIndex | null = null;
let legacyMigrationChecked = false;

function clampSlotIndex(raw: unknown): CampaignSlotIndex {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (n === 1) return 1;
  if (n === 2) return 2;
  return 0;
}

export function migrateLegacyCampaignSave(): void {
  if (legacyMigrationChecked) return;
  legacyMigrationChecked = true;
  try {
    const legacy = localStorage.getItem(STORAGE_KEY);
    if (!legacy) return;
    if (!localStorage.getItem(SLOT_STORAGE_KEYS[0])) {
      localStorage.setItem(SLOT_STORAGE_KEYS[0], legacy);
    }
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors (private browsing / headless tests)
  }
}

export function getActiveCampaignSlot(): CampaignSlotIndex {
  if (activeSaveSlotCache !== null) return activeSaveSlotCache;
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
    activeSaveSlotCache = raw === null ? 0 : clampSlotIndex(raw);
  } catch {
    activeSaveSlotCache = 0;
  }
  return activeSaveSlotCache;
}

export function setActiveCampaignSlot(slot: CampaignSlotIndex): void {
  const safe = clampSlotIndex(slot);
  activeSaveSlotCache = safe;
  try {
    localStorage.setItem(ACTIVE_SLOT_KEY, String(safe));
  } catch {
    // Ignore storage quota/access errors
  }
}

/** Reset internal slot cache (useful for isolated unit tests). */
export function resetCampaignSlotCache(): void {
  activeSaveSlotCache = null;
  legacyMigrationChecked = false;
}

let uidCounter = 1;
function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${uidCounter++}`;
}

export function pushAlert(
  state: CampaignState,
  kind: CampaignAlert['kind'],
  message: string,
  extra: { sectorId?: string; moonId?: string; ttl?: number } = {}
): void {
  if (!state.alerts) state.alerts = [];
  // Deduplicate identical active alerts
  if (state.alerts.some((a) => a.message === message && a.ttl > 2)) return;
  state.alerts.unshift({
    id: uid('alt'),
    kind,
    message,
    sectorId: extra.sectorId,
    moonId: extra.moonId,
    createdAt: state.elapsedTime,
    ttl: extra.ttl ?? 9.0,
  });
  if (state.alerts.length > 8) state.alerts.length = 8;
}

function createInitialMoonState(moonId: string, parentSectorId: string, owner: FactionId | null): MoonState {
  return {
    id: moonId,
    parentSectorId,
    owner,
    integrity: 100,
    militia: ECONOMY_CONFIG.moons.militiaMax,
    unrestTimer: 0,
    level: 0,
    upgraded: false,
    raidedBy: null,
    raidTimer: 0,
    captureProgress: 0,
    capturingFaction: null,
  };
}

function makeCommandShipComp(faction: FactionId, admiralId: string): FleetComposition {
  return {
    id: uid('cmd'),
    unitId: getCommandShipUnitId(faction),
    hullRatio: 1,
    armorRatio: 1,
    shieldRatio: 1,
    subsystemEngine: 100,
    subsystemWeapon: 100,
    admiralId,
  };
}

function ensureFleetCommandShips(state: CampaignState): void {
  for (const fleet of state.fleets) {
    const admIds = getFleetAdmiralIds(fleet);
    syncFleetAdmiralFields(fleet, admIds);
    for (const admId of admIds) {
      const hasHull = fleet.ships.some(
        (s) => s.admiralId === admId && Boolean(UNITS[s.unitId]?.isCommandShip)
      );
      if (!hasHull) {
        fleet.ships.unshift(makeCommandShipComp(fleet.faction, admId));
      }
    }
  }
}

export function createInitialCampaign(
  playerFaction: FactionId,
  difficulty: Difficulty,
): CampaignState {
  const sectors: Record<string, SectorState> = {};
  const moons: Record<string, MoonState> = {};

  for (const s of GALAXY_SECTORS) {
    const isThanaricHome = s.id === 'thanaric_prime';
    const isVanatiHome = s.id === 'vanati_prime';
    const isXyntariaHome = s.id === 'xyntaria_prime';
    const isDronosHome = s.id === 'dronos_prime';
    const isKuraxActive = playerFaction === 'kurax';
    const isKuraxHome = isKuraxActive && s.id === 'kurax_wormhole';
    const owner: FactionId | null = isThanaricHome
      ? 'thanaric'
      : isVanatiHome
        ? 'vanati'
        : isXyntariaHome
          ? 'xyntaria'
          : isDronosHome
            ? 'dronos'
            : isKuraxHome
              ? 'kurax'
              : null;
    sectors[s.id] = {
      id: s.id,
      owner,
      exploredBy: {
        thanaric: isThanaricHome || SECTOR_BY_ID['thanaric_prime'].neighbors.includes(s.id),
        vanati: isVanatiHome || SECTOR_BY_ID['vanati_prime'].neighbors.includes(s.id),
        xyntaria: isXyntariaHome || (SECTOR_BY_ID['xyntaria_prime']?.neighbors.includes(s.id) ?? false),
        dronos: isDronosHome || (SECTOR_BY_ID['dronos_prime']?.neighbors.includes(s.id) ?? false),
        kurax: isKuraxHome || (isKuraxActive && (SECTOR_BY_ID['kurax_wormhole']?.neighbors.includes(s.id) ?? false)),
      },
      structures: isThanaricHome || isVanatiHome || isXyntariaHome || isDronosHome || isKuraxHome ? ['mining_station'] : [],
      captureProgress: 0,
      capturingFaction: null,
      hasBase: isThanaricHome || isVanatiHome || isXyntariaHome || isDronosHome || isKuraxHome,
      baseUnitId: isThanaricHome
        ? 'thanaric_base'
        : isVanatiHome
          ? 'vanati_base'
          : isXyntariaHome
            ? 'xyntaria_base'
            : isDronosHome
              ? 'dronos_base'
              : isKuraxHome
                ? 'kurax_base'
                : null,
      baseHpRatio: 1,
    };
  }

  for (const m of MOONS) {
    const parentOwner = sectors[m.parentSectorId]?.owner ?? null;
    moons[m.id] = createInitialMoonState(m.id, m.parentSectorId, parentOwner);
  }

  const buildFleetShips = (faction: FactionId, admiralId: string): FleetComposition[] => {
    const list: FleetComposition[] = [makeCommandShipComp(faction, admiralId)];
    for (const item of FACTIONS[faction].campaignStartFleet) {
      for (let i = 0; i < item.count; i++) {
        list.push({
          id: uid('ship'),
          unitId: item.unitId,
          hullRatio: 1,
          armorRatio: 1,
          shieldRatio: 1,
          subsystemEngine: 100,
          subsystemWeapon: 100,
        });
      }
    }
    return list;
  };

  const defT = getDefaultAdmiralId('thanaric', 0);
  const defV = getDefaultAdmiralId('vanati', 0);
  const defX = getDefaultAdmiralId('xyntaria', 0);
  const defD = getDefaultAdmiralId('dronos', 0);
  const defK = getDefaultAdmiralId('kurax', 0);

  const fleets: StrategicFleet[] = [
    {
      id: uid('flt_t'),
      faction: 'thanaric',
      sectorId: 'thanaric_prime',
      ships: buildFleetShips('thanaric', defT),
      originSectorId: null,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6.0,
      patrolMoonId: null,
      admiralId: defT,
      admiralIds: [defT],
    },
    {
      id: uid('flt_v'),
      faction: 'vanati',
      sectorId: 'vanati_prime',
      ships: buildFleetShips('vanati', defV),
      originSectorId: null,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6.0,
      patrolMoonId: null,
      admiralId: defV,
      admiralIds: [defV],
    },
    {
      id: uid('flt_x'),
      faction: 'xyntaria',
      sectorId: 'xyntaria_prime',
      ships: buildFleetShips('xyntaria', defX),
      originSectorId: null,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6.0,
      patrolMoonId: null,
      admiralId: defX,
      admiralIds: [defX],
    },
    {
      id: uid('flt_d'),
      faction: 'dronos',
      sectorId: 'dronos_prime',
      ships: buildFleetShips('dronos', defD),
      originSectorId: null,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6.0,
      patrolMoonId: null,
      admiralId: defD,
      admiralIds: [defD],
    },
    ...(playerFaction === 'kurax'
      ? [
          {
            id: uid('flt_k'),
            faction: 'kurax' as FactionId,
            sectorId: 'kurax_wormhole',
            ships: buildFleetShips('kurax', defK),
            originSectorId: null,
            movingToSectorId: null,
            travelProgress: 0,
            travelDuration: 6.0,
            patrolMoonId: null,
            admiralId: defK,
            admiralIds: [defK],
          },
        ]
      : []),
  ];

  const homeSectorId =
    playerFaction === 'thanaric'
      ? 'thanaric_prime'
      : playerFaction === 'xyntaria'
        ? 'xyntaria_prime'
        : playerFaction === 'dronos'
          ? 'dronos_prime'
          : playerFaction === 'kurax'
            ? 'kurax_wormhole'
            : 'vanati_prime';

  return {
    difficulty,
    playerFaction,
    elapsedTime: 0,
    credits: makeFactionRecord(() => ECONOMY_CONFIG.startingCredits),
    alloys: makeFactionRecord(() => ECONOMY_CONFIG.startingAlloys),
    sectors,
    moons,
    fleets,
    buildQueues: makeFactionRecord(() => []),
    completedResearch: makeFactionRecord(() => []),
    selectedSectorId: homeSectorId,
    selectedMoonId: null,
    selectedFleetId: fleets.find((f) => f.faction === playerFaction)?.id ?? null,
    pendingBattleSectorId: null,
    pendingBattleKind: null,
    pendingBattleFleetIds: null,
    pendingBattleEnemyFaction: null,
    pendingBattleName: null,
    winner: null,
    autosaveTimestamp: Date.now(),
    battlesWon: 0,
    shipsLost: 0,
    enemiesDestroyed: 0,
    speed: 1,
    alerts: [],
    constructionPaused: makeFactionRecord(() => false),
    aiPersonality: difficulty === 'hard' ? 'aggressive' : Math.random() < 0.85 ? 'aggressive' : 'cautious',
    cameraState: null,
    hiredAdmirals: {
      thanaric: [defT],
      vanati: [defV],
      xyntaria: [defX],
      dronos: [defD],
      kurax: [defK],
    },
  };
}

export function saveCampaignToStorage(state: CampaignState, slot?: CampaignSlotIndex): void {
  try {
    migrateLegacyCampaignSave();
    const targetSlot = slot !== undefined ? clampSlotIndex(slot) : getActiveCampaignSlot();
    if (slot !== undefined) setActiveCampaignSlot(targetSlot);
    state.autosaveTimestamp = Date.now();
    localStorage.setItem(SLOT_STORAGE_KEYS[targetSlot], JSON.stringify(state));
  } catch {
    // Ignore storage quota failures
  }
}

function parseCampaignRaw(raw: string): CampaignState | null {
  const legacyTag = 'van' + 'tex';
  const migratedRaw = raw.includes(legacyTag)
    ? raw.replace(new RegExp(`"${legacyTag}(_[a-z0-9_]+)?"`, 'gi'), (m) =>
        m.replace(new RegExp(legacyTag, 'gi'), 'vanati')
      )
    : raw;
  const parsed = JSON.parse(migratedRaw) as CampaignState;
  if (!parsed || !parsed.sectors || !parsed.fleets) return null;
  return parsed;
}

export function listCampaignSlots(): CampaignSlotSummary[] {
  migrateLegacyCampaignSave();
  const totalSectors = GALAXY_SECTORS.length;
  const result: CampaignSlotSummary[] = [];
  for (let i = 0; i < CAMPAIGN_SLOT_COUNT; i++) {
    const slot = i as CampaignSlotIndex;
    try {
      const raw = localStorage.getItem(SLOT_STORAGE_KEYS[slot]);
      if (!raw) {
        result.push({
          slot,
          empty: true,
          playerFaction: null,
          difficulty: null,
          sectorsOwned: 0,
          totalSectors,
          fleetsCount: 0,
          credits: 0,
          alloys: 0,
          elapsedTime: 0,
          winner: null,
          autosaveTimestamp: 0,
        });
        continue;
      }
      const parsed = parseCampaignRaw(raw);
      if (!parsed || !parsed.playerFaction) {
        result.push({
          slot,
          empty: true,
          playerFaction: null,
          difficulty: null,
          sectorsOwned: 0,
          totalSectors,
          fleetsCount: 0,
          credits: 0,
          alloys: 0,
          elapsedTime: 0,
          winner: null,
          autosaveTimestamp: 0,
        });
        continue;
      }
      const pf = parsed.playerFaction;
      let sectorsOwned = 0;
      for (const s of Object.values(parsed.sectors)) {
        if (s?.owner === pf) sectorsOwned++;
      }
      let fleetsCount = 0;
      for (const f of parsed.fleets) {
        if (f?.faction === pf) fleetsCount++;
      }
      result.push({
        slot,
        empty: false,
        playerFaction: pf,
        difficulty: parsed.difficulty ?? 'normal',
        sectorsOwned,
        totalSectors,
        fleetsCount,
        credits: Math.round(parsed.credits?.[pf] ?? 0),
        alloys: Math.round(parsed.alloys?.[pf] ?? 0),
        elapsedTime: Math.max(0, Number(parsed.elapsedTime ?? 0)),
        winner: parsed.winner ?? null,
        autosaveTimestamp: Number(parsed.autosaveTimestamp ?? 0),
      });
    } catch {
      result.push({
        slot,
        empty: true,
        playerFaction: null,
        difficulty: null,
        sectorsOwned: 0,
        totalSectors,
        fleetsCount: 0,
        credits: 0,
        alloys: 0,
        elapsedTime: 0,
        winner: null,
        autosaveTimestamp: 0,
      });
    }
  }
  return result;
}

export function hasAnyCampaignSave(): boolean {
  return listCampaignSlots().some((s) => !s.empty);
}

export function findFirstEmptyCampaignSlot(): CampaignSlotIndex {
  const slots = listCampaignSlots();
  const empty = slots.find((s) => s.empty);
  return empty ? empty.slot : getActiveCampaignSlot();
}

/**
 * Gracefully migrates older saves so every new field (moons, alloys, alerts, speed, paused flags)
 * is backfilled without breaking or wiping existing progress.
 */
export function loadCampaignFromStorage(slot?: CampaignSlotIndex): CampaignState | null {
  try {
    migrateLegacyCampaignSave();
    let targetSlot: CampaignSlotIndex = slot !== undefined ? clampSlotIndex(slot) : getActiveCampaignSlot();
    let parsed: CampaignState | null = null;
    const tryParseSlot = (idx: CampaignSlotIndex): CampaignState | null => {
      try {
        const raw = localStorage.getItem(SLOT_STORAGE_KEYS[idx]);
        return raw ? parseCampaignRaw(raw) : null;
      } catch {
        return null;
      }
    };
    parsed = tryParseSlot(targetSlot);
    // When no explicit slot is requested and the active slot is empty or corrupt, fall back to the first valid slot
    if (!parsed && slot === undefined) {
      for (let i = 0; i < CAMPAIGN_SLOT_COUNT; i++) {
        const idx = i as CampaignSlotIndex;
        if (idx === targetSlot) continue;
        const candidate = tryParseSlot(idx);
        if (candidate) {
          targetSlot = idx;
          parsed = candidate;
          break;
        }
      }
    }
    if (!parsed) return null;
    if (slot !== undefined || targetSlot !== getActiveCampaignSlot()) {
      setActiveCampaignSlot(targetSlot);
    }

    for (const s of GALAXY_SECTORS) {
      if (!parsed.sectors[s.id]) {
        const exploredByT = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'thanaric');
        const exploredByV = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'vanati');
        const exploredByX = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'xyntaria');
        const exploredByD = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'dronos');
        const exploredByK = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'kurax');
        parsed.sectors[s.id] = {
          id: s.id,
          owner: null,
          exploredBy: { thanaric: exploredByT, vanati: exploredByV, xyntaria: exploredByX, dronos: exploredByD, kurax: exploredByK },
          structures: [],
          captureProgress: 0,
          capturingFaction: null,
          hasBase: false,
          baseUnitId: null,
          baseHpRatio: 1,
        };
      } else {
        if (!parsed.sectors[s.id].exploredBy) {
          parsed.sectors[s.id].exploredBy = { thanaric: false, vanati: false, xyntaria: false, dronos: false, kurax: false };
        } else {
          if (parsed.sectors[s.id].exploredBy.xyntaria === undefined) {
            parsed.sectors[s.id].exploredBy.xyntaria = false;
          }
          if (parsed.sectors[s.id].exploredBy.dronos === undefined) {
            parsed.sectors[s.id].exploredBy.dronos = false;
          }
          if (parsed.sectors[s.id].exploredBy.kurax === undefined) {
            parsed.sectors[s.id].exploredBy.kurax = false;
          }
        }
      }
    }

    if (!parsed.credits) parsed.credits = makeFactionRecord(() => ECONOMY_CONFIG.startingCredits);
    if (!parsed.alloys) parsed.alloys = makeFactionRecord(() => ECONOMY_CONFIG.startingAlloys);
    if (!parsed.buildQueues) parsed.buildQueues = makeFactionRecord(() => []);
    if (!parsed.constructionPaused) parsed.constructionPaused = makeFactionRecord(() => false);
    if (!parsed.completedResearch) parsed.completedResearch = makeFactionRecord(() => []);
    for (const f of ALL_FACTION_IDS) {
      if (parsed.credits[f] === undefined) parsed.credits[f] = ECONOMY_CONFIG.startingCredits;
      if (parsed.alloys[f] === undefined) parsed.alloys[f] = ECONOMY_CONFIG.startingAlloys;
      if (!Array.isArray(parsed.buildQueues[f])) parsed.buildQueues[f] = [];
      if (parsed.constructionPaused[f] === undefined) parsed.constructionPaused[f] = false;
      if (!Array.isArray(parsed.completedResearch[f])) parsed.completedResearch[f] = [];
    }

    if (!parsed.moons) parsed.moons = {};
    for (const m of MOONS) {
      if (!parsed.moons[m.id]) {
        const parentOwner = parsed.sectors[m.parentSectorId]?.owner ?? null;
        parsed.moons[m.id] = createInitialMoonState(m.id, m.parentSectorId, parentOwner);
      } else {
        const ms = parsed.moons[m.id];
        if (typeof ms.level !== 'number') {
          ms.level = ms.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0;
        } else {
          ms.level = Math.max(0, Math.min(ECONOMY_CONFIG.moons.maxUpgradeLevel, Math.floor(ms.level)));
        }
        ms.upgraded = ms.level > 0;
        ms.raidedBy = null;
        ms.raidTimer = 0;
      }
    }
    if (typeof parsed.speed !== 'number') parsed.speed = 1;
    if (!Array.isArray(parsed.alerts)) parsed.alerts = [];
    if (parsed.selectedMoonId === undefined) parsed.selectedMoonId = null;
    if (parsed.pendingBattleEnemyFaction === undefined) parsed.pendingBattleEnemyFaction = null;
    if (!parsed.aiPersonality) parsed.aiPersonality = parsed.difficulty === 'hard' ? 'aggressive' : Math.random() < 0.85 ? 'aggressive' : 'cautious';
    if (!parsed.cameraState) parsed.cameraState = null;
    if (!Array.isArray(parsed.tradeConvoys)) parsed.tradeConvoys = [];
    if (typeof parsed.convoySpawnTimer !== 'number') parsed.convoySpawnTimer = 3.0;

    if (!parsed.hiredAdmirals) {
      parsed.hiredAdmirals = makeFactionRecord(() => []);
    }
    for (const f of ALL_FACTION_IDS) {
      if (!Array.isArray(parsed.hiredAdmirals[f])) parsed.hiredAdmirals[f] = [];
    }

    for (const s of Object.values(parsed.sectors)) {
      if (typeof s.siegeProgress !== 'number') s.siegeProgress = 0;
      if (s.siegeFaction === undefined) s.siegeFaction = null;
      if (typeof s.isBesieged !== 'boolean') s.isBesieged = false;
      if (typeof s.siegeDurationSec !== 'number') s.siegeDurationSec = 0;
    }

    for (const f of parsed.fleets) {
      if (f.originSectorId === undefined) f.originSectorId = null;
      if (f.patrolMoonId === undefined) f.patrolMoonId = null;
      const ids = getFleetAdmiralIds(f);
      // Drop any legacy custom admiral IDs that no longer exist
      syncFleetAdmiralFields(f, ids);
      for (const admId of f.admiralIds ?? []) {
        if (!parsed.hiredAdmirals[f.faction].includes(admId)) {
          parsed.hiredAdmirals[f.faction].push(admId);
        }
      }
    }

    ensureFleetCommandShips(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function clearCampaignSave(slot?: CampaignSlotIndex): void {
  try {
    migrateLegacyCampaignSave();
    const targetSlot = slot !== undefined ? clampSlotIndex(slot) : getActiveCampaignSlot();
    localStorage.removeItem(SLOT_STORAGE_KEYS[targetSlot]);
  } catch {
    // ignore
  }
}

export function getResearchBonus(state: CampaignState, faction: FactionId): BattleResearchBonus {
  const res: BattleResearchBonus = {
    shieldBonus: 0,
    armorBonus: 0,
    weaponDamageBonus: 0,
    fighterSpeedBonus: 0,
    sensorBonus: 0,
  };
  for (const rId of state.completedResearch[faction] ?? []) {
    // Check new tech tree first, then legacy faction research for old saves
    const node = getTechNodeById(faction, rId);
    const legacy = FACTIONS[faction].research.find((r) => r.id === rId);
    const eff = node?.effect ?? legacy?.effect;
    if (!eff) continue;
    res.shieldBonus += eff.shieldBonus ?? 0;
    res.armorBonus += eff.armorBonus ?? 0;
    res.weaponDamageBonus += eff.weaponDamageBonus ?? 0;
    res.fighterSpeedBonus += eff.fighterSpeedBonus ?? 0;
    res.sensorBonus += eff.sensorBonus ?? 0;
  }
  const inc = calculateFactionIncomeBreakdown(state, faction);
  res.sensorBonus += inc.sensorBonus * 0.45;
  return res;
}

export function getProductionMultiplier(state: CampaignState, faction: FactionId): number {
  const inc = calculateFactionIncomeBreakdown(state, faction);
  let mult = FACTIONS[faction].productionSpeedMult + inc.prodSpeedBonus;
  for (const rId of state.completedResearch[faction] ?? []) {
    const node = getTechNodeById(faction, rId);
    const legacy = FACTIONS[faction].research.find((r) => r.id === rId);
    mult += node?.effect.buildSpeedBonus ?? legacy?.effect.buildSpeedBonus ?? 0;
  }
  return mult;
}

export function getFacilityCapitalSlotCount(state: CampaignState, faction: FactionId, sectorId: string): { max: number; used: number } {
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return { max: 0, used: 0 };
  const hasHome = sec.hasBase ? 1 : 0;
  const shipyards = sec.structures.filter((st) => st === 'orbital_shipyard').length;
  const max = (hasHome + shipyards) * ECONOMY_CONFIG.maxConcurrentCapitalsPerFacility;
  const used = state.buildQueues[faction].filter(
    (q) => q.kind === 'unit' && q.sectorId === sectorId && UNITS[q.targetId] && isCapitalShip(UNITS[q.targetId])
  ).length;
  return { max, used };
}

/**
 * Recruits an Admiral (Total War general) at an owned Home Base or Orbital Shipyard.
 * Spawns a new fleet containing the Admiral's Command Ship and unlocks their command point cap.
 */
export function recruitAdmiral(
  state: CampaignState,
  faction: FactionId,
  admiralId: string,
  sectorId: string,
  targetFleetId?: string | null,
): { error: string | null; fleetId?: string } {
  const profile = getAdmiralProfile(admiralId);
  if (!profile) return { error: 'Admiral not found.' };
  if (profile.faction !== faction) return { error: 'Admiral belongs to another faction.' };

  if (!state.hiredAdmirals) state.hiredAdmirals = makeFactionRecord(() => []);
  if (state.hiredAdmirals[faction].includes(admiralId)) {
    return { error: 'Admiral is already employed.' };
  }

  if (!isAdmiralRoleUnlocked(faction, profile.role, state.completedResearch[faction] ?? [])) {
    const req = getAdmiralUnlockTech(faction, profile.role);
    return { error: req ? `Locked: Research ${req.name} first.` : 'Admiral rank locked by tech tree.' };
  }

  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return { error: 'Sector not controlled.' };
  if (sec.isBesieged) return { error: 'Cannot recruit while planet is besieged.' };
  if (!sec.hasBase && !sec.structures.includes('military_academy')) {
    return { error: 'Requires Home Base or a Military Academy on this planet.' };
  }

  const targetFleet = targetFleetId
    ? state.fleets.find(
        (f) => f.id === targetFleetId && f.faction === faction && !f.movingToSectorId && f.sectorId === sectorId
      )
    : undefined;
  if (targetFleet) {
    const curAdms = getFleetAdmiralIds(targetFleet);
    if (curAdms.length >= MAX_ADMIRALS_PER_FLEET) {
      return { error: `Selected fleet already has the maximum of ${MAX_ADMIRALS_PER_FLEET} Admirals.` };
    }
  }

  if (state.credits[faction] < profile.hireCost) {
    return { error: `Need ${profile.hireCost} Credits to employ ${profile.name}.` };
  }

  state.credits[faction] -= profile.hireCost;
  state.hiredAdmirals[faction].push(admiralId);

  if (targetFleet) {
    targetFleet.ships.push(makeCommandShipComp(faction, admiralId));
    syncFleetAdmiralFields(targetFleet, [...getFleetAdmiralIds(targetFleet), admiralId]);
    if (faction === state.playerFaction) {
      state.selectedFleetId = targetFleet.id;
      pushAlert(
        state,
        'info',
        `${profile.name} (${profile.rankLabel}) assigned to ${targetFleet.name ?? 'selected fleet'} at ${SECTOR_BY_ID[sectorId]?.name ?? sectorId}.`,
        { sectorId, ttl: 6 }
      );
    }
    return { error: null, fleetId: targetFleet.id };
  }

  const newFleet: StrategicFleet = {
    id: uid('flt_adm'),
    faction,
    sectorId,
    ships: [makeCommandShipComp(faction, admiralId)],
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 6.0,
    patrolMoonId: null,
    admiralId,
    admiralIds: [admiralId],
  };
  state.fleets.push(newFleet);

  if (faction === state.playerFaction) {
    state.selectedFleetId = newFleet.id;
    pushAlert(state, 'info', `${profile.name} (${profile.rankLabel}) commissioned at ${SECTOR_BY_ID[sectorId]?.name ?? sectorId}.`, {
      sectorId,
      ttl: 6,
    });
  }
  return { error: null, fleetId: newFleet.id };
}

/**
 * Finds a stationary friendly Admiral fleet at `sectorId` that can absorb `unitSupply` command points.
 */
export function findAvailableAdmiralFleet(
  state: CampaignState,
  faction: FactionId,
  sectorId: string,
  unitSupply: number,
  preferredFleetId?: string,
  allowDelegated = false,
): { fleet: StrategicFleet | null; hasAnyAdmiralFleet: boolean; blockedByDelegation?: boolean } {
  const allStationed = state.fleets.filter(
    (f) => f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId && getFleetAdmiralIds(f).length > 0
  );
  if (allStationed.length === 0) return { fleet: null, hasAnyAdmiralFleet: false };

  const stationed = allowDelegated ? allStationed : allStationed.filter((f) => !f.delegated);
  if (stationed.length === 0) {
    return { fleet: null, hasAnyAdmiralFleet: true, blockedByDelegation: true };
  }

  const q = state.buildQueues[faction] ?? [];
  if (preferredFleetId) {
    const prefRaw = allStationed.find((f) => f.id === preferredFleetId);
    if (prefRaw?.delegated && !allowDelegated) {
      return { fleet: null, hasAnyAdmiralFleet: true, blockedByDelegation: true };
    }
    const pref = stationed.find((f) => f.id === preferredFleetId);
    if (pref) {
      const cap = getFleetCommandCap(pref);
      const used = calculateFleetSupplyUsed(pref, q);
      if (used + unitSupply <= cap) return { fleet: pref, hasAnyAdmiralFleet: true };
    }
  }

  let best: StrategicFleet | null = null;
  let bestRoom = -1;
  for (const f of stationed) {
    const room = getFleetCommandCap(f) - calculateFleetSupplyUsed(f, q);
    if (room >= unitSupply && room > bestRoom) {
      best = f;
      bestRoom = room;
    }
  }
  return { fleet: best, hasAnyAdmiralFleet: true };
}

export function queueUnitBuild(
  state: CampaignState,
  faction: FactionId,
  unitId: string,
  sectorId: string,
  targetFleetId?: string,
  allowDelegated = false,
): string | null {
  const def = UNITS[unitId];
  if (!def) return 'Unknown unit.';
  if (def.isCommandShip) return 'Recruit an Admiral to commission a Command Ship.';
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return 'Sector not controlled.';
  if (!sec.hasBase && !sec.structures.includes('orbital_shipyard')) {
    return 'Requires Home Base or Orbital Shipyard.';
  }

  // Tech tree lock check
  if (!isUnitUnlocked(faction, unitId, state.completedResearch[faction] ?? [])) {
    const req = getUnlockTechForUnit(faction, unitId);
    return req ? `Locked: Research ${req.name} first.` : 'Unit locked by tech tree.';
  }

  // Capital build slot constraint (1 capital at a time per Orbital Shipyard / Home Base)
  if (isCapitalShip(def)) {
    const slots = getFacilityCapitalSlotCount(state, faction, sectorId);
    if (slots.max === 0) return 'Capital ships require Home Base or Orbital Shipyard.';
    if (slots.used >= slots.max) return 'Shipyard capital bay busy (1 capital per facility).';
  }

  const unitSupply = ECONOMY_CONFIG.supplyOverrides[def.id] ?? def.fleetSupply;
  const { fleet: hostFleet, hasAnyAdmiralFleet, blockedByDelegation } = findAvailableAdmiralFleet(
    state,
    faction,
    sectorId,
    unitSupply,
    targetFleetId,
    allowDelegated,
  );
  if (!hasAnyAdmiralFleet) {
    return 'Employ an Admiral at this world first to command new ships.';
  }
  if (blockedByDelegation) {
    return 'Fleet is on Autonomous AI. Deactivate Auto AI before building ships for it.';
  }
  if (!hostFleet) {
    return 'Admiral command point limit reached. Employ or combine an Admiral.';
  }

  const ownedCount = countOwnedAndQueuedUnit(state, faction, unitId);
  const price = getUnitEffectiveCost(def, ownedCount);
  if (state.credits[faction] < price.credits) return `Need ${price.credits} Credits.`;
  if ((state.alloys?.[faction] ?? 0) < price.alloys) return `Need ${price.alloys} Alloys.`;

  state.credits[faction] -= price.credits;
  state.alloys[faction] = (state.alloys[faction] ?? 0) - price.alloys;
  const prodMult = getProductionMultiplier(state, faction);
  const totalTime = getUnitBuildTime(def, prodMult);
  state.buildQueues[faction].push({
    id: uid('bq'),
    kind: 'unit',
    targetId: unitId,
    label: def.name,
    remainingTime: totalTime,
    totalTime,
    cost: price.credits,
    alloyCost: price.alloys,
    sectorId,
    targetFleetId: hostFleet.id,
  });
  return null;
}

export function queueStructureBuild(
  state: CampaignState,
  faction: FactionId,
  structureId: StructureDef['id'],
  sectorId: string
): string | null {
  const def = STRUCTURES[structureId];
  const secDef = SECTOR_BY_ID[sectorId];
  const sec = state.sectors[sectorId];
  if (!def || !secDef || !sec || sec.owner !== faction) return 'Sector not controlled.';
  if (sec.structures.length + state.buildQueues[faction].filter((q) => q.kind === 'structure' && q.sectorId === sectorId).length >= secDef.buildSlots) {
    return 'No free build slots.';
  }
  if (state.credits[faction] < def.cost) return `Need ${def.cost} Credits.`;
  if ((state.alloys?.[faction] ?? 0) < def.alloyCost) return `Need ${def.alloyCost} Alloys.`;

  state.credits[faction] -= def.cost;
  state.alloys[faction] = (state.alloys[faction] ?? 0) - def.alloyCost;
  const prodMult = getProductionMultiplier(state, faction);
  const totalTime = Math.max(6, Math.round(def.buildTime / prodMult));
  state.buildQueues[faction].push({
    id: uid('sq'),
    kind: 'structure',
    targetId: structureId,
    label: def.name,
    remainingTime: totalTime,
    totalTime,
    cost: def.cost,
    alloyCost: def.alloyCost,
    sectorId,
  });
  return null;
}

export function queueResearch(state: CampaignState, faction: FactionId, researchId: string): string | null {
  const node = getTechNodeById(faction, researchId);
  if (!node) return 'Unknown technology.';
  if (state.completedResearch[faction].includes(researchId)) return 'Already researched.';
  if (!areTechPrereqsMet(faction, researchId, state.completedResearch[faction])) {
    return 'Prerequisite research required.';
  }
  if (state.buildQueues[faction].some((q) => q.kind === 'research' && q.targetId === researchId)) {
    return 'Already in progress.';
  }
  if (state.credits[faction] < node.creditCost) return `Need ${node.creditCost} Credits.`;
  if ((state.alloys?.[faction] ?? 0) < node.alloyCost) return `Need ${node.alloyCost} Alloys.`;

  const homeId =
    faction === 'thanaric'
      ? 'thanaric_prime'
      : faction === 'xyntaria'
        ? 'xyntaria_prime'
        : faction === 'dronos'
          ? 'dronos_prime'
          : 'vanati_prime';
  state.credits[faction] -= node.creditCost;
  state.alloys[faction] = (state.alloys[faction] ?? 0) - node.alloyCost;
  state.buildQueues[faction].push({
    id: uid('rq'),
    kind: 'research',
    targetId: researchId,
    label: node.name,
    remainingTime: node.researchTime,
    totalTime: node.researchTime,
    cost: node.creditCost,
    alloyCost: node.alloyCost,
    sectorId: homeId,
  });
  return null;
}

export function queueMoonUpgrade(state: CampaignState, faction: FactionId, moonId: string): string | null {
  const mDef = MOON_BY_ID[moonId];
  const mState = state.moons?.[moonId];
  if (!mDef || !mState) return 'Moon not found.';
  if (mState.owner !== faction) return 'Moon not controlled.';
  const currentLevel = mState.level ?? (mState.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0);
  if (currentLevel >= ECONOMY_CONFIG.moons.maxUpgradeLevel) {
    return `Moon already at max level (${ECONOMY_CONFIG.moons.maxUpgradeLevel}).`;
  }
  if (state.buildQueues[faction].some((q) => q.kind === 'moon_upgrade' && q.moonId === moonId)) {
    return 'Upgrade already queued.';
  }
  const cCost = ECONOMY_CONFIG.moons.upgradeCreditCost;
  const aCost = ECONOMY_CONFIG.moons.upgradeAlloyCost;
  if (state.credits[faction] < cCost) return `Need ${cCost} Credits.`;
  if ((state.alloys?.[faction] ?? 0) < aCost) return `Need ${aCost} Alloys.`;

  const nextLevel = currentLevel + 1;
  state.credits[faction] -= cCost;
  state.alloys[faction] = (state.alloys[faction] ?? 0) - aCost;
  state.buildQueues[faction].push({
    id: uid('mq'),
    kind: 'moon_upgrade',
    targetId: moonId,
    label: `${mDef.name} Lv ${nextLevel}`,
    remainingTime: ECONOMY_CONFIG.moons.upgradeTime,
    totalTime: ECONOMY_CONFIG.moons.upgradeTime,
    cost: cCost,
    alloyCost: aCost,
    sectorId: mDef.parentSectorId,
    moonId,
  });
  return null;
}

/** Sells surplus Aluminum/Alloys for Credits at the galactic exchange. */
export function tradeAlloysForCredits(
  state: CampaignState,
  faction: FactionId,
  amount: number
): string | null {
  const cfg = ECONOMY_CONFIG.alloyActions;
  const isBulk = amount >= cfg.sellBulkAmount;
  const sellQty = isBulk ? cfg.sellBulkAmount : cfg.sellSmallAmount;
  const gainCr = isBulk ? cfg.sellBulkCredits : cfg.sellSmallCredits;
  if ((state.alloys?.[faction] ?? 0) < sellQty) return `Need ${sellQty} Al.`;
  const caps = calculateFactionStorageCaps(state, faction);
  state.alloys[faction] -= sellQty;
  state.credits[faction] = Math.min(caps.creditCap, state.credits[faction] + gainCr);
  return null;
}

/** Purchases Aluminum/Alloys with Credits. */
export function buyAlloysWithCredits(
  state: CampaignState,
  faction: FactionId
): string | null {
  const cfg = ECONOMY_CONFIG.alloyActions;
  if (state.credits[faction] < cfg.buyCreditCost) return `Need ${cfg.buyCreditCost} Cr.`;
  const caps = calculateFactionStorageCaps(state, faction);
  if ((state.alloys?.[faction] ?? 0) >= caps.alloyCap) return 'Aluminum depot is full.';
  state.credits[faction] -= cfg.buyCreditCost;
  state.alloys[faction] = Math.min(caps.alloyCap, (state.alloys[faction] ?? 0) + cfg.buyAmount);
  return null;
}

/** Instantly performs Aluminum-funded field repairs & subsystem refits on a fleet anywhere. */
export function repairFleetWithAlloys(
  state: CampaignState,
  fleetId: string
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (fleet.delegated) return 'Deactivate Autonomous AI first.';
  const cost = ECONOMY_CONFIG.alloyActions.fieldRepairCost;
  if ((state.alloys?.[fleet.faction] ?? 0) < cost) return `Need ${cost} Al.`;
  const needsRepair = fleet.ships.some(
    (s) => s.hullRatio < 0.99 || s.armorRatio < 0.99 || s.shieldRatio < 0.99 || s.subsystemEngine < 99 || s.subsystemWeapon < 99
  );
  if (!needsRepair) return 'Fleet is already at full integrity.';
  state.alloys[fleet.faction] -= cost;
  for (const s of fleet.ships) {
    s.hullRatio = Math.min(1, s.hullRatio + 0.35);
    s.armorRatio = Math.min(1, s.armorRatio + 0.5);
    s.shieldRatio = 1;
    s.subsystemEngine = Math.min(100, s.subsystemEngine + 50);
    s.subsystemWeapon = Math.min(100, s.subsystemWeapon + 50);
  }
  return null;
}

/** Spends pure Aluminum/Alloys to reinforce a friendly starbase and push back siege progress. */
export function fortifySectorWithAlloys(
  state: CampaignState,
  faction: FactionId,
  sectorId: string
): string | null {
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return 'Sector not controlled.';
  const cost = ECONOMY_CONFIG.alloyActions.fortifyBaseCost;
  if ((state.alloys?.[faction] ?? 0) < cost) return `Need ${cost} Al.`;
  const canHealBase = sec.hasBase && (sec.baseHpRatio ?? 1) < 0.99;
  const canEaseSiege = Boolean(sec.isBesieged && (sec.siegeProgress ?? 0) > 0);
  if (!canHealBase && !canEaseSiege) return 'Base is already at full strength.';
  state.alloys[faction] -= cost;
  if (sec.hasBase) sec.baseHpRatio = Math.min(1, (sec.baseHpRatio ?? 1) + 0.4);
  if (sec.siegeProgress) sec.siegeProgress = Math.max(0, sec.siegeProgress - 25);
  return null;
}

/** Fabricates a faction Corvette using pure Aluminum/Alloys (0 Credits) into a stationed Admiral fleet. */
export function buildAlloyCorvette(
  state: CampaignState,
  faction: FactionId,
  sectorId: string
): string | null {
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return 'Sector not controlled.';
  if (sec.isBesieged) return 'Cannot fabricate while sector is besieged.';
  if (!sec.hasBase && !sec.structures.includes('orbital_shipyard')) {
    return 'Requires Home Base or Orbital Shipyard.';
  }
  const cost = ECONOMY_CONFIG.alloyActions.corvetteFabricateCost;
  if ((state.alloys?.[faction] ?? 0) < cost) return `Need ${cost} Al.`;
  const unitId = faction === 'thanaric' ? 'sentinel' : faction === 'xyntaria' ? 'swift' : faction === 'dronos' ? 'crv_03_sentry' : 'wasp';
  const def = UNITS[unitId];
  if (!def) return 'Corvette blueprint unavailable.';
  const supply = ECONOMY_CONFIG.supplyOverrides[unitId] ?? def.fleetSupply;
  const host = findAvailableAdmiralFleet(state, faction, sectorId, supply);
  if (!host.fleet) {
    if (host.blockedByDelegation) return 'Deactivate Autonomous AI on stationed fleets first.';
    return host.hasAnyAdmiralFleet
      ? 'No stationed Admiral fleet has enough spare command cap.'
      : 'Employ an Admiral at this planet first.';
  }
  state.alloys[faction] -= cost;
  host.fleet.ships.push({
    id: uid('sh'),
    unitId,
    hullRatio: 1,
    armorRatio: 1,
    shieldRatio: 1,
    subsystemEngine: 100,
    subsystemWeapon: 100,
  });
  return null;
}

export function raidMoon(state: CampaignState, faction: FactionId, moonId: string): string | null {
  const mDef = MOON_BY_ID[moonId];
  const mState = state.moons?.[moonId];
  if (!mDef || !mState) return 'Moon not found.';
  if (mState.owner === faction) return 'Cannot raid your own moon.';
  const fleet = state.fleets.find(
    (f) => f.faction === faction && f.sectorId === mDef.parentSectorId && !f.movingToSectorId && f.ships.length > 0
  );
  if (!fleet) return 'Requires a fleet orbiting the parent planet.';
  if (mState.raidedBy === faction) return 'Raid already underway.';

  mState.raidedBy = faction;
  mState.raidTimer = ECONOMY_CONFIG.moons.raidDuration;
  const prevOwner = mState.owner;
  if (prevOwner === state.playerFaction) {
    pushAlert(state, 'moon_attacked', `${mDef.name} is being raided!`, {
      sectorId: mDef.parentSectorId,
      moonId,
      ttl: 12,
    });
  }
  return null;
}

export function captureMoonOrder(state: CampaignState, faction: FactionId, moonId: string): string | null {
  const mDef = MOON_BY_ID[moonId];
  const mState = state.moons?.[moonId];
  if (!mDef || !mState) return 'Moon not found.';
  if (mState.owner === faction) return 'Already controlled.';
  const fleet = state.fleets.find(
    (f) => f.faction === faction && f.sectorId === mDef.parentSectorId && !f.movingToSectorId && f.ships.length > 0
  );
  if (!fleet) return 'Move a fleet to the parent planet first.';
  const enemyHere = state.fleets.some(
    (f) => f.faction !== faction && f.sectorId === mDef.parentSectorId && !f.movingToSectorId && f.ships.length > 0
  );
  if (enemyHere) return 'Clear enemy defenders first.';
  mState.capturingFaction = faction;
  if (mState.owner === state.playerFaction) {
    pushAlert(state, 'moon_attacked', `${mDef.name} is under capture attempt!`, {
      sectorId: mDef.parentSectorId,
      moonId,
      ttl: 12,
    });
  }
  return null;
}

export function toggleFleetDelegation(
  state: CampaignState,
  fleetId: string,
  value?: boolean,
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  const hasAdmiral = getFleetAdmiralIds(fleet).length > 0;
  const next = value !== undefined ? value : !fleet.delegated;
  if (next && !hasAdmiral) {
    return 'Assign an Admiral to this fleet before delegating command.';
  }
  fleet.delegated = next;
  if (next) fleet.blockading = false;
  return null;
}

export function toggleFleetBlockade(
  state: CampaignState,
  fleetId: string,
  value?: boolean,
  allowDelegated = false,
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (fleet.delegated && !allowDelegated) {
    return 'Fleet is on Autonomous AI. Deactivate Auto AI first.';
  }
  if (fleet.movingToSectorId) {
    return 'Cannot establish hyperlane blockade while in transit.';
  }
  if (fleet.ships.length === 0) {
    return 'Fleet has no warships to enforce a blockade.';
  }
  const next = value !== undefined ? value : !fleet.blockading;
  fleet.blockading = next;
  if (next && fleet.faction === state.playerFaction) {
    const secName = SECTOR_BY_ID[fleet.sectorId]?.name ?? fleet.sectorId;
    pushAlert(state, 'blockade_established', `Hyperlane blockade established at ${secName}.`, {
      sectorId: fleet.sectorId,
      ttl: 6,
    });
  }
  return null;
}

export function assignFleetPatrolMoon(
  state: CampaignState,
  fleetId: string,
  moonId: string | null,
  allowDelegated = false,
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (fleet.delegated && !allowDelegated) {
    return 'Fleet is on Autonomous AI. Deactivate Auto AI first.';
  }
  if (moonId === null) {
    fleet.patrolMoonId = null;
    return null;
  }
  const mDef = MOON_BY_ID[moonId];
  if (!mDef || mDef.parentSectorId !== fleet.sectorId) {
    return 'Fleet must orbit the moon’s parent planet.';
  }
  fleet.patrolMoonId = moonId;
  return null;
}

export function moveFleetToSector(
  state: CampaignState,
  fleetId: string,
  targetSectorId: string,
  selectedShipIds?: string[],
  allowDelegated = false,
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (fleet.delegated && !allowDelegated) {
    return 'Fleet is on Autonomous AI. Deactivate Auto AI first.';
  }
  if (fleet.movingToSectorId) return 'Fleet already in transit.';
  if (!areSectorsConnected(fleet.sectorId, targetSectorId)) return 'Sectors not directly connected.';
  const laneCheck = canMoveFleetAlongLane(state, fleet.faction, fleet.sectorId, targetSectorId);
  if (!laneCheck.allowed) return laneCheck.reason ?? 'Route blocked.';

  let dispatchFleet = fleet;

  // Support splitting a subset of ships via checkboxes (keeps Command Ships paired with their Admirals)
  if (selectedShipIds && selectedShipIds.length > 0 && selectedShipIds.length < fleet.ships.length) {
    const idSet = new Set(selectedShipIds);
    const parentAdmIds = getFleetAdmiralIds(fleet);
    // Keep any Command Ship tied to an Admiral moving when that ship is selected (and vice versa)
    const movingAdmIds = new Set<string>();
    for (const s of fleet.ships) {
      if (idSet.has(s.id) && s.admiralId && UNITS[s.unitId]?.isCommandShip) {
        movingAdmIds.add(s.admiralId);
      }
    }
    const movingShips = fleet.ships.filter((s) => idSet.has(s.id));
    const stayingShips = fleet.ships.filter((s) => !idSet.has(s.id));
    if (movingShips.length === 0) return 'No ships selected.';
    const stayingAdmIds = parentAdmIds.filter((id) => !movingAdmIds.has(id));
    fleet.ships = stayingShips;
    syncFleetAdmiralFields(fleet, stayingAdmIds);

    const movedIds = parentAdmIds.filter((id) => movingAdmIds.has(id));
    const splitFleet: StrategicFleet = {
      id: uid('flt_spl'),
      faction: fleet.faction,
      sectorId: fleet.sectorId,
      ships: movingShips,
      originSectorId: fleet.sectorId,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6,
      patrolMoonId: null,
      admiralId: movedIds[0] ?? null,
      admiralIds: movedIds,
    };
    state.fleets.push(splitFleet);
    dispatchFleet = splitFleet;
    if (state.selectedFleetId === fleet.id) {
      state.selectedFleetId = splitFleet.id;
    }
  }

  const dist = getSectorDistance(dispatchFleet.sectorId, targetSectorId);
  const blockadedLanes = getBlockadedLanes(state);
  const laneKey = canonicalLaneKey(dispatchFleet.sectorId, targetSectorId);
  const blockaderFaction = blockadedLanes.get(laneKey);
  const isLaneBlockaded = Boolean(blockaderFaction && blockaderFaction !== dispatchFleet.faction);
  const slowMult = isLaneBlockaded ? ECONOMY_CONFIG.trade.blockadeTransitSlowMult : 1.0;
  const crossesWormhole = Boolean(
    SECTOR_BY_ID[dispatchFleet.sectorId]?.isWormhole || SECTOR_BY_ID[targetSectorId]?.isWormhole
  );
  const baseTravelSec = crossesWormhole
    ? ECONOMY_CONFIG.wormholeTravelSeconds
    : computeTravelDurationFromDistance(dist);

  dispatchFleet.originSectorId = dispatchFleet.sectorId;
  dispatchFleet.movingToSectorId = targetSectorId;
  dispatchFleet.travelProgress = 0;
  dispatchFleet.travelDuration = Number((baseTravelSec * slowMult).toFixed(1));
  dispatchFleet.patrolMoonId = null;
  dispatchFleet.blockading = false;

  if (isLaneBlockaded && dispatchFleet.faction === state.playerFaction) {
    const destName = SECTOR_BY_ID[targetSectorId]?.name ?? targetSectorId;
    pushAlert(state, 'info', `Running hostile blockade toward ${destName} — transit slowed!`, {
      sectorId: targetSectorId,
      ttl: 7,
    });
  }

  // Incoming enemy fleet warning ONLY when targeting player territory or detected by live sensors / outposts
  const targetSec = state.sectors[targetSectorId];
  if (dispatchFleet.faction !== state.playerFaction) {
    const intel = computeSectorVisibility(state, state.playerFaction);
    const detected = targetSec?.owner === state.playerFaction || isEnemyFleetVisible(dispatchFleet, state.playerFaction, intel);
    if (detected && targetSec?.owner === state.playerFaction) {
      const targetName = SECTOR_BY_ID[targetSectorId]?.name ?? targetSectorId;
      pushAlert(state, 'incoming_fleet', `Incoming enemy fleet heading to ${targetName}!`, {
        sectorId: targetSectorId,
        ttl: Math.max(8, dispatchFleet.travelDuration),
      });
    }
  }

  return null;
}

export function recallMovingFleet(state: CampaignState, fleetId: string): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (fleet.delegated) {
    return 'Fleet is on Autonomous AI. Deactivate Auto AI before recalling it.';
  }
  if (!fleet.movingToSectorId) return 'Fleet is not travelling.';
  const origin = fleet.originSectorId ?? fleet.sectorId;
  const dest = fleet.movingToSectorId;
  const progressDone = Math.max(0.05, Math.min(0.95, fleet.travelProgress));
  fleet.sectorId = dest;
  fleet.originSectorId = dest;
  fleet.movingToSectorId = origin;
  fleet.travelProgress = 1 - progressDone;
  pushAlert(state, 'info', `Fleet recalled toward ${SECTOR_BY_ID[origin]?.name ?? origin}.`, {
    sectorId: origin,
    ttl: 5,
  });
  return null;
}

export function combineFleetsInSector(
  state: CampaignState,
  faction: FactionId,
  sectorId: string,
  primaryFleetId?: string,
): string | null {
  const allStationed = state.fleets.filter(
    (f) => f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId
  );
  if (primaryFleetId) {
    const requested = allStationed.find((f) => f.id === primaryFleetId);
    if (requested?.isStandingArmy) {
      return 'Standing army fleets cannot combine with other fleets.';
    }
    if (requested?.delegated) {
      return 'Deactivate Autonomous AI on this fleet before combining.';
    }
  }
  const stationary = allStationed.filter((f) => !f.delegated && !f.isStandingArmy);
  if (stationary.length <= 1) {
    if (allStationed.some((f) => f.isStandingArmy) && allStationed.length > 1) {
      return 'Standing army fleets cannot combine with other fleets.';
    }
    return allStationed.length > 1
      ? 'Deactivate Autonomous AI on delegated fleets before combining them.'
      : 'Need at least two friendly fleets orbiting this planet to combine.';
  }
  const primary =
    (primaryFleetId ? stationary.find((f) => f.id === primaryFleetId) : undefined) ?? stationary[0];
  const mergedAdmIds = [...getFleetAdmiralIds(primary)];

  let mergedAny = false;
  let skippedForCap = false;
  for (const other of stationary) {
    if (other.id === primary.id) continue;
    const otherNewAdms = getFleetAdmiralIds(other).filter((id) => !mergedAdmIds.includes(id));
    if (mergedAdmIds.length + otherNewAdms.length > MAX_ADMIRALS_PER_FLEET) {
      skippedForCap = true;
      continue;
    }
    primary.ships.push(...other.ships);
    mergedAdmIds.push(...otherNewAdms);
    // Re-point any queued units targeting the merged fleet
    for (const item of state.buildQueues[faction] ?? []) {
      if (item.targetFleetId === other.id) item.targetFleetId = primary.id;
    }
    state.fleets = state.fleets.filter((f) => f.id !== other.id);
    mergedAny = true;
  }
  if (!mergedAny && skippedForCap) {
    return `Fleet limit is ${MAX_ADMIRALS_PER_FLEET} Admirals max per fleet.`;
  }
  syncFleetAdmiralFields(primary, mergedAdmIds);
  if (faction === state.playerFaction) {
    state.selectedFleetId = primary.id;
  }
  return null;
}

/**
 * Upgrades a planet's existing Defense Station from Lv 1..4 up to Lv 5.
 * Higher levels automatically deploy stronger defensive garrisons when attacked.
 */
export function upgradeDefenseStation(
  state: CampaignState,
  faction: FactionId,
  sectorId: string,
): { error: string | null; level?: number } {
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return { error: 'You must control this planet.' };
  if (!sec.structures.includes('defense_station')) {
    return { error: 'Build a Defense Station first.' };
  }
  const curLv = Math.max(1, sec.defenseStationLevel ?? 1);
  if (curLv >= MAX_DEFENSE_STATION_LEVEL) {
    return { error: `Defense Station is already at max level (${MAX_DEFENSE_STATION_LEVEL}).` };
  }
  const nextLv = curLv + 1;
  const cost = getDefenseStationUpgradeCost(nextLv);
  if ((state.credits[faction] ?? 0) < cost.credits) {
    return { error: `Need ${cost.credits} Credits to upgrade to Lv ${nextLv}.` };
  }
  if ((state.alloys[faction] ?? 0) < cost.alloys) {
    return { error: `Need ${cost.alloys} Alloys to upgrade to Lv ${nextLv}.` };
  }
  state.credits[faction] -= cost.credits;
  state.alloys[faction] -= cost.alloys;
  sec.defenseStationLevel = nextLv;
  if (faction === state.playerFaction) {
    pushAlert(state, 'info', `${SECTOR_BY_ID[sectorId]?.name ?? sectorId} Defense Station upgraded to Lv ${nextLv}.`, {
      sectorId,
      ttl: 5,
    });
  }
  saveCampaignToStorage(state);
  return { error: null, level: nextLv };
}

/**
 * Commissions a new standalone Standing Army fleet at a player-owned planet that
 * contains a Military Academy. Accepts 1..5 admirals and marks the fleet with
 * `isStandingArmy: true` so it cannot freely combine with other fleets.
 */
export function createStandingFleet(
  state: CampaignState,
  faction: FactionId,
  sectorId: string,
  admiralIds: string[],
  customName?: string,
): { error: string | null; fleetId?: string } {
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) {
    return { error: 'Select a planet you control.' };
  }
  const hasActiveFleet = state.fleets.some((f) => f.faction === faction && f.ships.length > 0);
  if (!sec.structures.includes('military_academy') && hasActiveFleet) {
    return { error: 'Planet must have a Military Academy to commission a standing fleet.' };
  }
  const uniqueIds = Array.from(new Set(admiralIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { error: 'Select at least 1 Admiral.' };
  }
  if (uniqueIds.length > MAX_ADMIRALS_PER_FLEET) {
    return { error: `Maximum ${MAX_ADMIRALS_PER_FLEET} Admirals per standing fleet.` };
  }

  const hiredList = state.hiredAdmirals?.[faction] ?? [];
  const assignedElsewhere = new Set(
    state.fleets
      .filter((f) => f.faction === faction)
      .flatMap((f) => getFleetAdmiralIds(f))
  );

  const completedResearch = state.completedResearch?.[faction] ?? [];
  let totalHireCredits = 0;
  const toHire: string[] = [];
  for (const id of uniqueIds) {
    const profile = getAdmiralProfile(id);
    if (!profile || profile.faction !== faction) {
      return { error: 'Invalid Admiral selection.' };
    }
    if (!isAdmiralRoleUnlocked(faction, profile.role, completedResearch)) {
      const req = getAdmiralUnlockTech(faction, profile.role);
      return {
        error: req
          ? `${profile.name} locked: Research ${req.name} first.`
          : `${profile.rankLabel} rank locked by tech tree.`,
      };
    }
    if (assignedElsewhere.has(id)) {
      return { error: `${profile.name} is already commanding another fleet.` };
    }
    if (!hiredList.includes(id)) {
      totalHireCredits += profile.hireCost;
      toHire.push(id);
    }
  }
  if ((state.credits[faction] ?? 0) < totalHireCredits) {
    return { error: `Need ${totalHireCredits} Credits to commission selected Admirals.` };
  }

  state.credits[faction] -= totalHireCredits;
  if (!state.hiredAdmirals) {
    state.hiredAdmirals = makeFactionRecord(() => []);
  }
  for (const id of toHire) {
    if (!state.hiredAdmirals[faction].includes(id)) {
      state.hiredAdmirals[faction].push(id);
    }
  }

  const ships: FleetComposition[] = uniqueIds.map((admId) => makeCommandShipComp(faction, admId));
  const standingCount = state.fleets.filter((f) => f.faction === faction && f.isStandingArmy).length + 1;
  const fleet: StrategicFleet = {
    id: uid('flt_std'),
    faction,
    sectorId,
    ships,
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 6.0,
    patrolMoonId: null,
    admiralId: uniqueIds[0],
    admiralIds: uniqueIds,
    isStandingArmy: true,
    name: customName?.trim() || `Standing Fleet ${standingCount}`,
  };
  state.fleets.push(fleet);
  if (faction === state.playerFaction) {
    state.selectedFleetId = fleet.id;
    state.selectedSectorId = sectorId;
    pushAlert(state, 'info', `${fleet.name} commissioned at ${SECTOR_BY_ID[sectorId]?.name ?? sectorId}.`, {
      sectorId,
      ttl: 5,
    });
  }
  saveCampaignToStorage(state);
  return { error: null, fleetId: fleet.id };
}

export function splitAdmiralFromFleet(
  state: CampaignState,
  fleetId: string,
  admiralId: string,
  shipIdsToMove?: string[],
): { error: string | null; fleetId?: string } {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return { error: 'Fleet not found.' };
  if (fleet.delegated) {
    return { error: 'Fleet is on Autonomous AI. Deactivate Auto AI before splitting.' };
  }
  if (fleet.movingToSectorId) return { error: 'Cannot split a fleet while in transit.' };

  const currentAdms = getFleetAdmiralIds(fleet);
  if (!currentAdms.includes(admiralId)) return { error: 'Admiral not attached to this fleet.' };
  const remainingAdms = currentAdms.filter((id) => id !== admiralId);
  if (remainingAdms.length === 0) {
    return { error: 'At least one Admiral must remain with this fleet.' };
  }

  const moveSet = new Set(shipIdsToMove ?? []);
  // Always move this Admiral's own Command Ship with them
  const cmdShip = fleet.ships.find((s) => s.admiralId === admiralId && UNITS[s.unitId]?.isCommandShip);
  if (cmdShip) moveSet.add(cmdShip.id);

  // Never move another Admiral's Command Ship
  const movingShips = fleet.ships.filter(
    (s) => moveSet.has(s.id) && !(UNITS[s.unitId]?.isCommandShip && s.admiralId && s.admiralId !== admiralId)
  );
  const stayingShips = fleet.ships.filter((s) => !movingShips.some((ms) => ms.id === s.id));

  fleet.ships = stayingShips;
  syncFleetAdmiralFields(fleet, remainingAdms);

  if (movingShips.length === 0) {
    movingShips.push(makeCommandShipComp(fleet.faction, admiralId));
  }

  const newFleet: StrategicFleet = {
    id: uid('flt_spl'),
    faction: fleet.faction,
    sectorId: fleet.sectorId,
    ships: movingShips,
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 6.0,
    patrolMoonId: null,
    admiralId,
    admiralIds: [admiralId],
  };
  state.fleets.push(newFleet);
  if (fleet.faction === state.playerFaction) {
    state.selectedFleetId = newFleet.id;
  }
  return { error: null, fleetId: newFleet.id };
}

export function mergeFleetsInSector(state: CampaignState, faction: FactionId, sectorId: string): void {
  combineFleetsInSector(state, faction, sectorId);
}

export function transferPlanetMoons(state: CampaignState, sectorId: string, newOwner: FactionId): void {
  for (const mDef of getMoonsForSector(sectorId)) {
    const ms = state.moons[mDef.id];
    if (!ms) continue;
    ms.owner = newOwner;
    ms.unrestTimer = ECONOMY_CONFIG.moons.unrestDuration;
    ms.captureProgress = 0;
    ms.capturingFaction = null;
    ms.raidedBy = null;
    ms.raidTimer = 0;
  }
}

export function stepCampaign(state: CampaignState, dt: number): { autoSaved: boolean } {
  if (state.winner || state.pendingBattleSectorId) return { autoSaved: false };
  state.elapsedTime += dt;

  if (!state.alloys) state.alloys = makeFactionRecord(() => ECONOMY_CONFIG.startingAlloys);
  if (!state.alerts) state.alerts = [];
  if (!state.constructionPaused) state.constructionPaused = makeFactionRecord(() => false);

  // Tick alerts
  state.alerts = state.alerts.filter((a) => {
    a.ttl -= dt;
    return a.ttl > 0;
  });

  // Income, Alloys & Upkeep — clamp to storage caps & pause construction if depleted!
  for (const faction of ALL_FACTION_IDS) {
    const inc = calculateFactionIncomeBreakdown(state, faction);
    const caps = calculateFactionStorageCaps(state, faction);
    state.alloys[faction] = Math.min(caps.alloyCap, (state.alloys[faction] ?? 0) + inc.alloys * dt);
    const nextCredits = (state.credits[faction] ?? 0) + inc.netCredits * dt;
    if (nextCredits <= 0) {
      state.credits[faction] = 0;
      const wasPaused = state.constructionPaused[faction];
      state.constructionPaused[faction] = true;
      if (!wasPaused && faction === state.playerFaction) {
        pushAlert(state, 'upkeep_warning', 'Credits depleted by upkeep! Construction paused.', { ttl: 10 });
      }
    } else {
      state.credits[faction] = Math.min(caps.creditCap, nextCredits);
      state.constructionPaused[faction] = false;
    }
  }

  // Repair docked ships in sectors with a Home Base or Orbital Shipyard (+ Refinery moon bonus!)
  for (const fleet of state.fleets) {
    if (fleet.movingToSectorId) continue;
    const sec = state.sectors[fleet.sectorId];
    if (
      sec &&
      sec.owner === fleet.faction &&
      (sec.hasBase || sec.structures.includes('orbital_shipyard') || sec.structures.includes('repair_bay'))
    ) {
      const inc = calculateFactionIncomeBreakdown(state, fleet.faction);
      const repairMult = 1 + inc.repairBonus;
      for (const s of fleet.ships) {
        s.hullRatio = Math.min(1, s.hullRatio + dt * 0.08 * repairMult);
        s.armorRatio = Math.min(1, s.armorRatio + dt * 0.12 * repairMult);
        s.shieldRatio = 1;
        s.subsystemEngine = Math.min(100, s.subsystemEngine + dt * 14 * repairMult);
        s.subsystemWeapon = Math.min(100, s.subsystemWeapon + dt * 14 * repairMult);
      }
    }
  }

  // Advance build queues (paused if upkeep exhausted credits!)
  for (const faction of ALL_FACTION_IDS) {
    if (state.constructionPaused[faction]) continue;
    const q = state.buildQueues[faction] ?? [];
    if (q.length === 0) continue;
    const activeKinds = new Set<string>();
    const activeCapFacilities = new Set<string>();
    const remaining = [];
    for (const item of q) {
      const isCapUnit = item.kind === 'unit' && UNITS[item.targetId] && isCapitalShip(UNITS[item.targetId]);
      const slotKey = isCapUnit ? `cap:${item.sectorId}` : item.kind;
      const canTick = isCapUnit ? !activeCapFacilities.has(slotKey) : !activeKinds.has(item.kind);

      if (canTick) {
        if (isCapUnit) activeCapFacilities.add(slotKey);
        else activeKinds.add(item.kind);

        const resMult = item.kind === 'research' ? 1 + calculateFactionIncomeBreakdown(state, faction).researchSpeedBonus : 1;
        item.remainingTime -= dt * resMult;
        if (item.remainingTime <= 0) {
          const buildSec = state.sectors[item.sectorId];
          if (item.kind === 'unit') {
            if (!buildSec || buildSec.owner !== faction) {
              const caps = calculateFactionStorageCaps(state, faction);
              state.credits[faction] = Math.min(caps.creditCap, (state.credits[faction] ?? 0) + Math.round(item.cost * 0.5));
              state.alloys[faction] = Math.min(caps.alloyCap, (state.alloys[faction] ?? 0) + Math.round((item.alloyCost ?? 0) * 0.5));
              continue;
            }
            const unitDef = UNITS[item.targetId];
            const sup = unitDef ? (ECONOMY_CONFIG.supplyOverrides[unitDef.id] ?? unitDef.fleetSupply) : 1;
            const qAfter = remaining;
            const fleetHasRoom = (f: StrategicFleet) =>
              getFleetAdmiralIds(f).length === 0 || calculateFleetSupplyUsed(f, qAfter) + sup <= getFleetCommandCap(f);
            let fleet =
              (item.targetFleetId
                ? state.fleets.find(
                    (f) =>
                      f.id === item.targetFleetId &&
                      f.faction === faction &&
                      f.sectorId === item.sectorId &&
                      !f.movingToSectorId &&
                      fleetHasRoom(f)
                  )
                : undefined) ??
              state.fleets.find(
                (f) =>
                  f.faction === faction &&
                  f.sectorId === item.sectorId &&
                  !f.movingToSectorId &&
                  !f.delegated &&
                  getFleetAdmiralIds(f).length > 0 &&
                  fleetHasRoom(f)
              ) ??
              state.fleets.find(
                (f) => f.faction === faction && f.sectorId === item.sectorId && !f.movingToSectorId && !f.delegated
              );
            if (!fleet) {
              fleet = {
                id: uid('flt'),
                faction,
                sectorId: item.sectorId,
                ships: [],
                originSectorId: null,
                movingToSectorId: null,
                travelProgress: 0,
                travelDuration: 6.0,
                patrolMoonId: null,
                admiralId: null,
                admiralIds: [],
              };
              state.fleets.push(fleet);
            }
            fleet.ships.push({
              id: uid('ship'),
              unitId: item.targetId,
              hullRatio: 1,
              armorRatio: 1,
              shieldRatio: 1,
              subsystemEngine: 100,
              subsystemWeapon: 100,
            });
          } else if (item.kind === 'structure') {
            if (buildSec && buildSec.owner === faction) {
              buildSec.structures.push(item.targetId as StructureDef['id']);
              if (item.targetId === 'defense_station') {
                buildSec.defenseStationLevel = Math.max(1, buildSec.defenseStationLevel ?? 0);
              }
              if (item.targetId === 'sensor_array') {
                for (const nb of SECTOR_BY_ID[item.sectorId].neighbors) {
                  state.sectors[nb].exploredBy[faction] = true;
                }
              }
            } else {
              const caps = calculateFactionStorageCaps(state, faction);
              state.credits[faction] = Math.min(caps.creditCap, (state.credits[faction] ?? 0) + Math.round(item.cost * 0.5));
              state.alloys[faction] = Math.min(caps.alloyCap, (state.alloys[faction] ?? 0) + Math.round((item.alloyCost ?? 0) * 0.5));
            }
          } else if (item.kind === 'research') {
            if (!state.completedResearch[faction].includes(item.targetId)) {
              state.completedResearch[faction].push(item.targetId);
              if (faction === state.playerFaction) {
                pushAlert(state, 'tech_done', `Research complete: ${item.label}`, { ttl: 7 });
              }
            }
          } else if (item.kind === 'moon_upgrade' && item.moonId) {
            const ms = state.moons[item.moonId];
            if (ms && ms.owner === faction) {
              const curLv = ms.level ?? (ms.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0);
              ms.level = Math.min(ECONOMY_CONFIG.moons.maxUpgradeLevel, curLv + 1);
              ms.upgraded = ms.level > 0;
              ms.militia = Math.min(
                ECONOMY_CONFIG.moons.militiaMax + ECONOMY_CONFIG.moons.militiaUpgradeBonus * ms.level,
                ms.militia + ECONOMY_CONFIG.moons.militiaUpgradeBonus
              );
            }
          }
          continue;
        }
      }
      remaining.push(item);
    }
    state.buildQueues[faction] = remaining;
  }

  // Track fleets locked inside an ongoing Mount & Blade AI battle so they hold position
  const lockedBattleFleetIds = new Set<string>();
  for (const b of state.activeAiBattles ?? []) {
    if (b.fleetIdA) lockedBattleFleetIds.add(b.fleetIdA);
    if (b.fleetIdB) lockedBattleFleetIds.add(b.fleetIdB);
  }

  const fleetPowerCalc = (fleet: StrategicFleet) =>
    fleet.ships.reduce((acc, s) => {
      const u = UNITS[s.unitId];
      return acc + (u ? u.threatRating * (0.4 + 0.6 * s.hullRatio) : 0);
    }, 0);

  // Advance moving fleets
  for (const fleet of state.fleets) {
    if (!fleet.movingToSectorId || lockedBattleFleetIds.has(fleet.id)) continue;
    fleet.travelProgress += dt / Math.max(0.5, fleet.travelDuration);
    if (fleet.travelProgress >= 1) {
      fleet.sectorId = fleet.movingToSectorId;
      fleet.originSectorId = null;
      fleet.movingToSectorId = null;
      fleet.travelProgress = 0;
      const sec = state.sectors[fleet.sectorId];
      if (sec) {
        sec.exploredBy[fleet.faction] = true;
        for (const nb of SECTOR_BY_ID[fleet.sectorId].neighbors) {
          state.sectors[nb].exploredBy[fleet.faction] = true;
        }
      }
      // Reinforce any active sector AI battle with arriving fleet power
      const ongoingBattle = (state.activeAiBattles ?? []).find(
        (b) => b.kind === 'sector' && b.sectorId === fleet.sectorId
      );
      if (ongoingBattle) {
        const reinforcePow = Math.max(10, Math.round(fleetPowerCalc(fleet)));
        if (ongoingBattle.factionA === fleet.faction) {
          ongoingBattle.currentPowerA += reinforcePow;
          ongoingBattle.initialPowerA += reinforcePow;
          if (!ongoingBattle.fleetIdA) ongoingBattle.fleetIdA = fleet.id;
        } else if (ongoingBattle.factionB === fleet.faction) {
          ongoingBattle.currentPowerB += reinforcePow;
          ongoingBattle.initialPowerB += reinforcePow;
          if (!ongoingBattle.fleetIdB) ongoingBattle.fleetIdB = fleet.id;
        }
      }
      if (!fleet.isStandingArmy) {
        mergeFleetsInSector(state, fleet.faction, fleet.sectorId);
      }
    }
  }

  // Detect mid-route head-on fleet intercepts on the same hyperlane -> Deep Space Battle (or AI-vs-AI resolve)

  const movingFleets = state.fleets.filter(
    (f) => f.movingToSectorId && f.ships.length > 0 && !lockedBattleFleetIds.has(f.id)
  );
  if (!state.activeAiBattles) state.activeAiBattles = [];
  for (let i = 0; i < movingFleets.length; i++) {
    const a = movingFleets[i];
    if (lockedBattleFleetIds.has(a.id)) continue;
    const aOrig = a.originSectorId ?? a.sectorId;
    const aDest = a.movingToSectorId!;
    for (let j = i + 1; j < movingFleets.length; j++) {
      const b = movingFleets[j];
      if (lockedBattleFleetIds.has(b.id) || a.faction === b.faction) continue;
      const bOrig = b.originSectorId ?? b.sectorId;
      const bDest = b.movingToSectorId!;
      if (aOrig === bDest && aDest === bOrig && a.travelProgress + b.travelProgress >= 0.92) {
        const isManualPlayerClash =
          (a.faction === state.playerFaction && !a.delegated) ||
          (b.faction === state.playerFaction && !b.delegated);
        if (isManualPlayerClash) {
          const playerFleet = a.faction === state.playerFaction ? a : b;
          const enemyFleet = a.faction === state.playerFaction ? b : a;
          const nameA = SECTOR_BY_ID[aOrig]?.name ?? aOrig;
          const nameB = SECTOR_BY_ID[aDest]?.name ?? aDest;
          state.pendingBattleKind = 'deep_space';
          state.pendingBattleFleetIds = [playerFleet.id, enemyFleet.id];
          state.pendingBattleEnemyFaction = enemyFleet.faction;
          state.pendingBattleSectorId = playerFleet.originSectorId ?? playerFleet.sectorId;
          state.pendingBattleName = `Deep Space Intercept · ${nameA} — ${nameB}`;
          pushAlert(state, 'incoming_fleet', `Fleets collided in deep space between ${nameA} and ${nameB}!`, { ttl: 12 });
          return { autoSaved: false };
        }
        // Launch a live Mount & Blade-style timed battle on the Galaxy Map
        const fleetA = b.faction === state.playerFaction ? b : a;
        const fleetB = b.faction === state.playerFaction ? a : b;
        const powA = Math.max(10, Math.round(fleetPowerCalc(fleetA)));
        const powB = Math.max(10, Math.round(fleetPowerCalc(fleetB)));
        const nameA = SECTOR_BY_ID[aOrig]?.name ?? aOrig;
        const nameB = SECTOR_BY_ID[aDest]?.name ?? aDest;
        const powTot = Math.max(1, powA + powB);
        const battle: ActiveAiBattle = {
          id: uid('aib'),
          kind: 'deep_space',
          sectorId: fleetA.originSectorId ?? fleetA.sectorId,
          originSectorId: aOrig,
          destSectorId: aDest,
          label: `${nameA} — ${nameB}`,
          factionA: fleetA.faction,
          factionB: fleetB.faction,
          fleetIdA: fleetA.id,
          fleetIdB: fleetB.id,
          initialPowerA: powA,
          initialPowerB: powB,
          currentPowerA: powA,
          currentPowerB: powB,
          progress: Math.round((Math.max(powA, powB) / powTot) * 100),
          durationSec: 30,
          elapsedSec: 0,
          hasPlayerSide: fleetA.faction === state.playerFaction,
        };
        state.activeAiBattles.push(battle);
        lockedBattleFleetIds.add(fleetA.id);
        lockedBattleFleetIds.add(fleetB.id);
        pushAlert(
          state,
          'info',
          `${FACTIONS[fleetA.faction].shortName} vs ${FACTIONS[fleetB.faction].shortName} clash between ${nameA} and ${nameB}!`,
          { ttl: 10 }
        );
      }
    }
  }

  // Keep permanent exploration memory updated whenever live sensors/scouts illuminate a sector
  for (const faction of ALL_FACTION_IDS) {
    const intel = computeSectorVisibility(state, faction);
    for (const s of GALAXY_SECTORS) {
      if (intel.visibility[s.id] === 'visible' && state.sectors[s.id]) {
        state.sectors[s.id].exploredBy[faction] = true;
      }
    }
  }

  // Step moons: unrest decay, integrity/militia recovery, and captures (raids removed)
  for (const mDef of MOONS) {
    const ms = state.moons[mDef.id];
    if (!ms) continue;
    if (ms.unrestTimer > 0) ms.unrestTimer = Math.max(0, ms.unrestTimer - dt);
    if (ms.raidedBy) {
      ms.raidedBy = null;
      ms.raidTimer = 0;
    }

    const moonLv = ms.level ?? (ms.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0);
    const maxMilitia =
      ECONOMY_CONFIG.moons.militiaMax + ECONOMY_CONFIG.moons.militiaUpgradeBonus * moonLv;

    ms.integrity = Math.min(100, ms.integrity + ECONOMY_CONFIG.moons.integrityRecoveryPerSec * dt);
    ms.militia = Math.min(maxMilitia, ms.militia + ECONOMY_CONFIG.moons.militiaRecoveryPerSec * dt);

    // Moon capture progress when capturing fleet is orbiting unopposed
    if (ms.capturingFaction && ms.capturingFaction !== ms.owner) {
      const capFleet = state.fleets.find(
        (f) => f.faction === ms.capturingFaction && f.sectorId === mDef.parentSectorId && !f.movingToSectorId && f.ships.length > 0
      );
      const defenderPresent = state.fleets.some(
        (f) => f.faction !== ms.capturingFaction && f.sectorId === mDef.parentSectorId && !f.movingToSectorId && f.ships.length > 0
      );
      if (!capFleet || defenderPresent) {
        ms.captureProgress = Math.max(0, ms.captureProgress - dt * 10);
        if (ms.captureProgress <= 0) ms.capturingFaction = null;
      } else if (ms.militia > 0) {
        ms.militia = Math.max(0, ms.militia - dt * 22);
      } else {
        ms.captureProgress += (dt / ECONOMY_CONFIG.moons.captureTime) * 100;
        if (ms.captureProgress >= 100) {
          ms.owner = ms.capturingFaction;
          ms.captureProgress = 0;
          ms.capturingFaction = null;
          ms.raidedBy = null;
          ms.raidTimer = 0;
          ms.militia = 35;
          ms.unrestTimer = ECONOMY_CONFIG.moons.unrestDuration * 0.5;
        }
      }
    }
  }

  // Check sector battles & capture timers (3-way war + AI-vs-AI tactical resolution)
  for (const secDef of GALAXY_SECTORS) {
    const sec = state.sectors[secDef.id];
    const fleetsByFaction: Record<FactionId, StrategicFleet[]> = {
      thanaric: state.fleets.filter((f) => f.faction === 'thanaric' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
      vanati: state.fleets.filter((f) => f.faction === 'vanati' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
      xyntaria: state.fleets.filter((f) => f.faction === 'xyntaria' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
      dronos: state.fleets.filter((f) => f.faction === 'dronos' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
      kurax: state.fleets.filter((f) => f.faction === 'kurax' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
    };
    const fleetByFaction: Record<FactionId, StrategicFleet | undefined> = {
      thanaric: fleetsByFaction.thanaric[0],
      vanati: fleetsByFaction.vanati[0],
      xyntaria: fleetsByFaction.xyntaria[0],
      dronos: fleetsByFaction.dronos[0],
      kurax: fleetsByFaction.kurax[0],
    };

    const presentFactions = ALL_FACTION_IDS.filter((f) => {
      const hasStatic = sec.owner === f && (sec.hasBase || sec.structures.includes('defense_station'));
      return fleetsByFaction[f].length > 0 || hasStatic;
    });

    if (presentFactions.length >= 2) {
      const existingBattle = state.activeAiBattles?.find(
        (b) => b.kind === 'sector' && b.sectorId === secDef.id
      );
      const pFleetsHere = fleetsByFaction[state.playerFaction];
      const hasManualPlayerFleet = pFleetsHere.some((f) => !f.delegated);
      const manualPlayerInvolved =
        presentFactions.includes(state.playerFaction) &&
        (hasManualPlayerFleet || pFleetsHere.length === 0 || sec.owner === state.playerFaction);

      if (manualPlayerInvolved) {
        // Player fleet physically arrived at an ongoing AI vs AI battle -> intervene cleanly!
        if (existingBattle && hasManualPlayerFleet) {
          joinAiBattle(state, existingBattle.id);
          return { autoSaved: false };
        }
        const enemyFac =
          presentFactions.find((f) => f !== state.playerFaction && fleetsByFaction[f].length > 0) ??
          presentFactions.find((f) => f !== state.playerFaction)!;
        state.pendingBattleSectorId = secDef.id;
        state.pendingBattleKind = 'sector';
        state.pendingBattleEnemyFaction = enemyFac;
        state.pendingBattleName = secDef.name;
        return { autoSaved: false };
      }

      // Skip spawning a duplicate battle if an active live AI battle is already running in this sector
      if (existingBattle) {
        continue;
      }

      // Start a live Mount & Blade-style sector battle
      const powerForSide = (f: FactionId) => {
        const fPow = fleetsByFaction[f].reduce((sum, fl) => sum + fleetPowerCalc(fl), 0);
        const defLv = sec.structures.includes('defense_station')
          ? Math.max(1, sec.defenseStationLevel ?? 1)
          : 0;
        const garrisonPower =
          sec.owner === f && defLv > 0
            ? getDefenseStationGarrisonUnits(f, defLv).reduce(
                (acc, id) => acc + (UNITS[id]?.threatRating ?? 12) * 1.15,
                0
              )
            : 0;
        const defBonus =
          sec.owner === f
            ? (sec.hasBase ? 135 * sec.baseHpRatio : 0) +
              sec.structures.filter((st) => st === 'defense_station').length * 42 +
              garrisonPower +
              sec.structures.filter((st) => st === 'shield_generator').length * 18
            : 0;
        return Math.max(10, Math.round(fPow + defBonus));
      };
      const facA = presentFactions.includes(state.playerFaction)
        ? state.playerFaction
        : presentFactions[0];
      const facB = presentFactions.find((f) => f !== facA)!;
      const powA = powerForSide(facA);
      const powB = powerForSide(facB);
      const tot = Math.max(1, powA + powB);
      const battle: ActiveAiBattle = {
        id: uid('aib'),
        kind: 'sector',
        sectorId: secDef.id,
        label: secDef.name,
        factionA: facA,
        factionB: facB,
        fleetIdA: fleetByFaction[facA]?.id ?? null,
        fleetIdB: fleetByFaction[facB]?.id ?? null,
        initialPowerA: powA,
        initialPowerB: powB,
        currentPowerA: powA,
        currentPowerB: powB,
        progress: Math.round((Math.max(powA, powB) / tot) * 100),
        durationSec: 30,
        elapsedSec: 0,
        hasPlayerSide: facA === state.playerFaction,
      };
      if (!state.activeAiBattles) state.activeAiBattles = [];
      state.activeAiBattles.push(battle);
      pushAlert(
        state,
        'info',
        `${FACTIONS[facA].shortName} vs ${FACTIONS[facB].shortName} battle erupted over ${secDef.name}!`,
        { sectorId: secDef.id, ttl: 12 }
      );
      continue;
    }

    const solo: FactionId | null = ALL_FACTION_IDS.find((f) => Boolean(fleetByFaction[f])) ?? null;

    // Unified planet capture (neutral & undefended enemy planets capture the exact same way:
    // hover a fleet in orbit; enemy fleets arriving trigger battle to challenge capture)
    sec.isBesieged = false;
    sec.siegeProgress = 0;
    sec.siegeFaction = null;
    if (solo && solo !== sec.owner) {
      const prevOwner = sec.owner;
      const cap = stepSectorCapture(
        sec.captureProgress,
        sec.capturingFaction,
        null,
        solo,
        dt * (12 / Math.max(8, BATTLE_CONFIG.siege.neutralCaptureTime))
      );
      sec.captureProgress = cap.progress;
      sec.capturingFaction = cap.capturingFaction;
      if (cap.captured && cap.owner) {
        sec.owner = cap.owner;
        sec.structures = [];
        sec.hasBase = false;
        sec.baseUnitId = null;
        sec.captureProgress = 0;
        sec.capturingFaction = null;
        sec.exploredBy[cap.owner] = true;
        for (const nb of secDef.neighbors) state.sectors[nb].exploredBy[cap.owner] = true;
        transferPlanetMoons(state, secDef.id, cap.owner);
        if (prevOwner !== null) {
          pushAlert(
            state,
            'info',
            `${FACTIONS[cap.owner].shortName} captured ${secDef.name} from ${FACTIONS[prevOwner].shortName}!`,
            { sectorId: secDef.id, ttl: 10 }
          );
        }
      }
    } else if (sec.captureProgress > 0) {
      sec.captureProgress = Math.max(0, sec.captureProgress - BATTLE_CONFIG.siege.recoveryRatePerSec * 2 * dt);
      if (sec.captureProgress <= 0) {
        sec.capturingFaction = null;
      }
    } else {
      sec.capturingFaction = null;
    }
  }

  // Step Trade Convoys & Hyperlane Blockade Interceptions
  if (!state.tradeConvoys) state.tradeConvoys = [];
  if (typeof state.convoySpawnTimer !== 'number') state.convoySpawnTimer = 3.5;

  const currentBlockadedLanes = getBlockadedLanes(state);
  const survivors: TradeConvoy[] = [];
  for (const convoy of state.tradeConvoys) {
    convoy.progress += dt / Math.max(2, convoy.duration);
    const laneKey = canonicalLaneKey(convoy.fromSectorId, convoy.toSectorId);
    const blockader = currentBlockadedLanes.get(laneKey);
    const enemyAtDest = state.fleets.find(
      (f) => f.faction !== convoy.faction && f.sectorId === convoy.toSectorId && !f.movingToSectorId && f.ships.length > 0
    );
    const interceptedBy: FactionId | null =
      blockader && blockader !== convoy.faction && convoy.progress >= 0.42
        ? blockader
        : enemyAtDest && convoy.progress >= 0.88
          ? enemyAtDest.faction
          : null;

    if (interceptedBy) {
      const caps = calculateFactionStorageCaps(state, interceptedBy);
      const stolenCreds = Math.round(convoy.creditValue * ECONOMY_CONFIG.trade.plunderShare);
      const stolenAlloys = Math.round(convoy.alloyValue * ECONOMY_CONFIG.trade.plunderShare);
      state.credits[interceptedBy] = Math.min(caps.creditCap, (state.credits[interceptedBy] ?? 0) + stolenCreds);
      state.alloys[interceptedBy] = Math.min(caps.alloyCap, (state.alloys[interceptedBy] ?? 0) + stolenAlloys);
      if (interceptedBy === state.playerFaction || convoy.faction === state.playerFaction) {
        const destName = SECTOR_BY_ID[convoy.toSectorId]?.name ?? convoy.toSectorId;
        pushAlert(
          state,
          'convoy_plundered',
          interceptedBy === state.playerFaction
            ? `Blockade intercepted ${FACTIONS[convoy.faction].shortName} convoy (+${stolenCreds} Cr, +${stolenAlloys} Al)`
            : `Trade convoy to ${destName} plundered by ${FACTIONS[interceptedBy].shortName} blockade!`,
          { sectorId: convoy.toSectorId, ttl: 8 }
        );
      }
      continue;
    }

    if (convoy.progress >= 1) {
      const toSec = state.sectors[convoy.toSectorId];
      if (toSec && toSec.owner === convoy.faction && !toSec.isBesieged) {
        const caps = calculateFactionStorageCaps(state, convoy.faction);
        state.credits[convoy.faction] = Math.min(caps.creditCap, (state.credits[convoy.faction] ?? 0) + convoy.creditValue);
        state.alloys[convoy.faction] = Math.min(caps.alloyCap, (state.alloys[convoy.faction] ?? 0) + convoy.alloyValue);
      }
      continue;
    }
    survivors.push(convoy);
  }
  state.tradeConvoys = survivors;

  state.convoySpawnTimer -= dt;
  if (state.convoySpawnTimer <= 0) {
    state.convoySpawnTimer = ECONOMY_CONFIG.trade.convoyDispatchIntervalSec;
    for (const faction of ALL_FACTION_IDS) {
      const activeCount = state.tradeConvoys.filter((c) => c.faction === faction).length;
      if (activeCount >= ECONOMY_CONFIG.trade.maxActiveConvoysPerFaction) continue;
      const candidates: Array<{ fromId: string; toId: string; score: number; creditValue: number; alloyValue: number }> = [];
      for (const secDef of GALAXY_SECTORS) {
        const sec = state.sectors[secDef.id];
        if (!sec || sec.owner !== faction || sec.isBesieged) continue;
        for (const nbId of secDef.neighbors) {
          const nbSec = state.sectors[nbId];
          const nbDef = SECTOR_BY_ID[nbId];
          if (!nbSec || !nbDef || nbSec.owner !== faction || nbSec.isBesieged) continue;
          const lKey = canonicalLaneKey(secDef.id, nbId);
          const blk = currentBlockadedLanes.get(lKey);
          if (blk && blk !== faction) continue;
          const alreadyActive = state.tradeConvoys.some(
            (c) => c.faction === faction && canonicalLaneKey(c.fromSectorId, c.toSectorId) === lKey
          );
          if (alreadyActive) continue;
          const richMult = ECONOMY_CONFIG.trade.richnessBonus[secDef.richness] ?? 1;
          const hubMult =
            (nbSec.hasBase ? 0.35 : 0) +
            (sec.structures.includes('mining_station') ? 0.25 : 0) +
            (nbSec.structures.includes('storage_vault') ? 0.25 : 0) +
            (sec.structures.includes('trade_hub') ? ECONOMY_CONFIG.structures.trade_hub.tradeConvoyBonus : 0) +
            (nbSec.structures.includes('trade_hub') ? ECONOMY_CONFIG.structures.trade_hub.tradeConvoyBonus : 0);
          const totalMult = richMult + hubMult;
          const creditValue = Math.round(ECONOMY_CONFIG.trade.baseCreditValue * totalMult);
          const alloyValue = Math.round(ECONOMY_CONFIG.trade.baseAlloyValue * totalMult);
          candidates.push({
            fromId: secDef.id,
            toId: nbId,
            score: totalMult * (0.7 + Math.random() * 0.6),
            creditValue,
            alloyValue,
          });
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.score - a.score);
        const chosen = candidates[0];
        const dist = getSectorDistance(chosen.fromId, chosen.toId);
        state.tradeConvoys.push({
          id: uid('cnv'),
          faction,
          fromSectorId: chosen.fromId,
          toSectorId: chosen.toId,
          progress: 0,
          duration: Math.max(7.5, computeTravelDurationFromDistance(dist) * 1.45),
          creditValue: chosen.creditValue,
          alloyValue: chosen.alloyValue,
        });
      }
    }
  }

  // Step live Mount & Blade-style AI vs AI battles on the Galaxy Map every tick!
  stepActiveAiBattles(state, dt);

  state.winner = checkCampaignWinner(state);

  if (Date.now() - state.autosaveTimestamp > AUTOSAVE_INTERVAL_MS) {
    saveCampaignToStorage(state);
    return { autoSaved: true };
  }
  return { autoSaved: false };
}

export function buildBattleForSector(
  state: CampaignState,
  sectorId: string,
  battleSize: number = DEFAULT_BATTLE_SIZE,
): BattleSimulation {
  const maxWarships = sanitizeBattleSize(battleSize);
  const secDef = SECTOR_BY_ID[sectorId];
  const sec = state.sectors[sectorId];
  const playerFaction = state.playerFaction;
  const enemyFleetHere = state.fleets.find(
    (f) => f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0 && f.faction !== playerFaction
  );
  const enemyFaction: FactionId =
    state.pendingBattleEnemyFaction && state.pendingBattleEnemyFaction !== playerFaction
      ? state.pendingBattleEnemyFaction
      : enemyFleetHere?.faction ??
        (sec.owner && sec.owner !== playerFaction
          ? sec.owner
          : playerFaction === 'thanaric'
            ? 'vanati'
            : 'thanaric');

  const playerFleetsHere = state.fleets.filter(
    (f) => f.faction === playerFaction && f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0
  );
  const enemyFleetsHere = state.fleets.filter(
    (f) => f.faction === enemyFaction && f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0
  );
  const playerAdmIds = Array.from(new Set(playerFleetsHere.flatMap((f) => getFleetAdmiralIds(f))));
  const enemyAdmIds = Array.from(new Set(enemyFleetsHere.flatMap((f) => getFleetAdmiralIds(f))));
  const defenderFaction: FactionId = sec.owner === playerFaction ? playerFaction : enemyFaction;
  const attackerFaction: FactionId = defenderFaction === playerFaction ? enemyFaction : playerFaction;
  const sim = new BattleSimulation({
    playerFaction,
    enemyFaction,
    difficulty: state.difficulty,
    sectorId,
    sectorName: secDef.name,
    planetHue: secDef.planetHue,
    nebulaTint: secDef.nebulaTint,
    playerBonus: getResearchBonus(state, playerFaction),
    enemyBonus: getResearchBonus(state, enemyFaction),
    playerAdmiralId: playerAdmIds[0] ?? null,
    enemyAdmiralId: enemyAdmIds[0] ?? null,
    playerAdmiralIds: playerAdmIds,
    enemyAdmiralIds: enemyAdmIds,
    maxActiveWarshipsPerSide: maxWarships,
    attackerFaction,
    defenderFaction,
    battleTimeLimitSec: BATTLE_CONFIG.campaignTimeLimitSec,
  });
  sim.credits[playerFaction] = state.credits[playerFaction];
  sim.credits[enemyFaction] = state.credits[enemyFaction];

  const spawnFleet = (faction: FactionId, sideX: number, dir: 1 | -1) => {
    const shieldGenCount =
      sec.owner === faction ? sec.structures.filter((s) => s === 'shield_generator').length : 0;
    const orbitalShieldMult = 1 + shieldGenCount * ECONOMY_CONFIG.structures.shield_generator.orbitalShieldBonus;
    if (sec.owner === faction && sec.hasBase && sec.baseUnitId) {
      sim.spawnShip(sec.baseUnitId, faction, sideX - dir * 520, WORLD_H / 2, dir === 1 ? 0 : Math.PI, {
        hullRatio: sec.baseHpRatio,
        shieldMult: orbitalShieldMult,
      });
    }
    if (sec.owner === faction) {
      const defCount = sec.structures.filter((s) => s === 'defense_station').length;
      const stationUnitId =
        faction === 'thanaric'
          ? 'defense_station_thanaric'
          : faction === 'xyntaria'
            ? 'defense_station_xyntaria'
            : faction === 'dronos'
              ? 'defense_station_dronos'
              : 'defense_station_vanati';
      for (let i = 0; i < defCount; i++) {
        sim.spawnShip(
          stationUnitId,
          faction,
          sideX - dir * 200,
          WORLD_H / 2 + (i - (defCount - 1) / 2) * 380,
          dir === 1 ? 0 : Math.PI,
          { shieldMult: orbitalShieldMult }
        );
      }
      // Spawn automatic planetary garrison granted by Defense Station level (1..5)
      if (defCount > 0) {
        const garrisonLv = Math.max(1, sec.defenseStationLevel ?? 1);
        const garrisonUnits = getDefenseStationGarrisonUnits(faction, garrisonLv);
        garrisonUnits.forEach((gUnitId, gIdx) => {
          const gDef = UNITS[gUnitId];
          if (!gDef) return;
          const gRow = gIdx % 5;
          const gCol = Math.floor(gIdx / 5);
          sim.spawnShip(
            gUnitId,
            faction,
            sideX - dir * (60 - gCol * 150),
            WORLD_H / 2 + (gRow - 2) * 190,
            dir === 1 ? 0 : Math.PI,
            { shieldMult: orbitalShieldMult }
          );
        });
      }
    }
    const sideFleets = state.fleets.filter(
      (f) => f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0
    );
    if (sideFleets.length === 0) return;
    const sideAdmIds = Array.from(new Set(sideFleets.flatMap((f) => getFleetAdmiralIds(f))));
    const allShips = sideFleets.flatMap((f) => f.ships);
    const cmdShips = allShips.filter((sc) => Boolean(UNITS[sc.unitId]?.isCommandShip));
    const lineShips = allShips.filter((sc) => !UNITS[sc.unitId]?.isCommandShip);

    // Cap active deployment to 40 warships per side; overflow enters Total War rear reserve queue
    const classOrder: Record<string, number> = {
      capital: 0,
      cruiser: 1,
      frigate: 2,
      corvette: 3,
    };
    const sortedLine = [...lineShips].sort(
      (a, b) => (classOrder[UNITS[a.unitId]?.shipClass ?? ''] ?? 9) - (classOrder[UNITS[b.unitId]?.shipClass ?? ''] ?? 9)
    );
    let spawnedWarships = 0;

    // Command Ships default to backline behind main line formation
    cmdShips.forEach((sc, cIdx) => {
      const admId = sc.admiralId ?? sideAdmIds[cIdx] ?? null;
      if (spawnedWarships >= maxWarships) {
        sim.enqueueReserveShip(faction, {
          unitId: sc.unitId,
          campaignShipId: sc.id,
          hullRatio: sc.hullRatio,
          armorRatio: sc.armorRatio,
          shieldRatio: sc.shieldRatio,
          subsystemEngine: sc.subsystemEngine,
          subsystemWeapon: sc.subsystemWeapon,
          admiralId: admId,
        });
        return;
      }
      spawnedWarships++;
      const sx = sideX - dir * 320;
      const sy = WORLD_H / 2 + (cIdx - (cmdShips.length - 1) / 2) * 260;
      sim.spawnShip(sc.unitId, faction, sx, sy, dir === 1 ? 0 : Math.PI, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
        admiralId: admId,
      });
    });

    sortedLine.forEach((sc, idx) => {
      const def = UNITS[sc.unitId];
      if (!def) return;
      if (!def.isStarfighter && spawnedWarships >= maxWarships) {
        sim.enqueueReserveShip(faction, {
          unitId: sc.unitId,
          campaignShipId: sc.id,
          hullRatio: sc.hullRatio,
          armorRatio: sc.armorRatio,
          shieldRatio: sc.shieldRatio,
          subsystemEngine: sc.subsystemEngine,
          subsystemWeapon: sc.subsystemWeapon,
        });
        return;
      }
      if (!def.isStarfighter) spawnedWarships++;
      const row = idx % 6;
      const col = Math.floor(idx / 6);
      const sx = sideX + dir * (220 + col * 190);
      const sy = WORLD_H / 2 + (row - 2.5) * 205;
      const ent = sim.spawnShip(sc.unitId, faction, sx, sy, dir === 1 ? 0 : Math.PI, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
      });
      if (ent && faction === playerFaction && idx === 0) ent.selected = true;
    });
  };

  spawnFleet(playerFaction, 1180, 1);
  spawnFleet(enemyFaction, WORLD_W - 1180, -1);

  const hasDefStations = sec.structures.includes('defense_station');
  const totalWarships = sim.ships.filter((s) => !UNITS[s.unitId].isStarfighter).length;
  if (sec.hasBase || hasDefStations) {
    sim.battleKind = 'siege';
  } else if (totalWarships >= 10) {
    sim.battleKind = 'fleet';
  } else {
    sim.battleKind = 'skirmish';
  }

  // Populate reinforcement waves for major sieges from nearby friendly worlds & moons
  if (sim.battleKind === 'siege') {
    for (const fac of [playerFaction, enemyFaction] as FactionId[]) {
      const pool: string[] = [];
      const friendlyNeighbors = secDef.neighbors.filter((nb) => state.sectors[nb]?.owner === fac);
      const localMoons = getMoonsForSector(sectorId).filter((m) => state.moons?.[m.id]?.owner === fac);
      const candidates =
        fac === 'thanaric'
          ? ['sentinel', 'hound', 'vindicator', 'lancer', 'legatus']
          : fac === 'xyntaria'
            ? ['swift', 'sentry', 'watcher', 'concrete', 'concord']
            : fac === 'dronos'
              ? ['crv_03_sentry', 'crv_04_striker', 'frg_05_lance', 'frg_06_gunship', 'frg_09_volley']
              : ['wasp', 'hornet', 'bastion', 'ghost', 'falk'];
      const neighborShipCount = Math.round(
        friendlyNeighbors.length * BATTLE_CONFIG.reinforcements.bonusPerFriendlyNeighbor +
          localMoons.length * BATTLE_CONFIG.reinforcements.bonusPerMoon
      );
      const total = Math.max(0, Math.min(8, neighborShipCount + (friendlyNeighbors.length > 0 ? 1 : 0)));
      for (let i = 0; i < total; i++) {
        pool.push(candidates[i % candidates.length]);
      }
      sim.reinforcementPool[fac] = pool;
    }
    sim.reinforcementTimer = BATTLE_CONFIG.reinforcements.waveIntervalSec;
  } else {
    sim.reinforcementPool = makeFactionRecord(() => []);
    sim.reinforcementTimer = 0;
  }

  return sim;
}

export function buildDeepSpaceBattle(
  state: CampaignState,
  playerFleetId: string,
  enemyFleetId: string,
  label = 'Deep Space Intercept'
): BattleSimulation {
  const playerFaction = state.playerFaction;
  const enemyFleetObj = state.fleets.find((f) => f.id === enemyFleetId);
  const enemyFaction: FactionId =
    enemyFleetObj?.faction && enemyFleetObj.faction !== playerFaction
      ? enemyFleetObj.faction
      : state.pendingBattleEnemyFaction && state.pendingBattleEnemyFaction !== playerFaction
        ? state.pendingBattleEnemyFaction
        : playerFaction === 'thanaric'
          ? 'vanati'
          : 'thanaric';
  const playerFleetObj = state.fleets.find((f) => f.id === playerFleetId);
  const pAdmIds = playerFleetObj ? getFleetAdmiralIds(playerFleetObj) : [];
  const eAdmIds = enemyFleetObj ? getFleetAdmiralIds(enemyFleetObj) : [];
  const sim = new BattleSimulation({
    playerFaction,
    enemyFaction,
    difficulty: state.difficulty,
    sectorId: null,
    sectorName: label,
    planetHue: 220,
    nebulaTint: 'rgba(18, 28, 52, 0.08)',
    isDeepSpace: true,
    playerBonus: getResearchBonus(state, playerFaction),
    enemyBonus: getResearchBonus(state, enemyFaction),
    playerAdmiralId: pAdmIds[0] ?? null,
    enemyAdmiralId: eAdmIds[0] ?? null,
    playerAdmiralIds: pAdmIds,
    enemyAdmiralIds: eAdmIds,
    maxActiveWarshipsPerSide: DEFAULT_BATTLE_SIZE,
    attackerFaction: playerFaction,
    defenderFaction: enemyFaction,
    battleTimeLimitSec: BATTLE_CONFIG.campaignTimeLimitSec,
  });
  sim.battleKind = 'fleet';
  sim.credits[playerFaction] = state.credits[playerFaction];
  sim.credits[enemyFaction] = state.credits[enemyFaction];
  sim.reinforcementPool = makeFactionRecord(() => []);
  sim.reinforcementTimer = 0;

  const spawnSide = (fleetId: string, faction: FactionId, sideX: number, dir: 1 | -1) => {
    const fleet = state.fleets.find((f) => f.id === fleetId);
    if (!fleet) return;
    const cmdShips = fleet.ships.filter((sc) => Boolean(UNITS[sc.unitId]?.isCommandShip));
    const lineShips = fleet.ships.filter((sc) => !UNITS[sc.unitId]?.isCommandShip);

    const classOrder: Record<string, number> = {
      capital: 0,
      cruiser: 1,
      frigate: 2,
      corvette: 3,
    };
    const sortedLine = [...lineShips].sort(
      (a, b) => (classOrder[UNITS[a.unitId]?.shipClass ?? ''] ?? 9) - (classOrder[UNITS[b.unitId]?.shipClass ?? ''] ?? 9)
    );
    let spawnedWarships = 0;

    cmdShips.forEach((sc, cIdx) => {
      const admId = sc.admiralId ?? getFleetAdmiralIds(fleet)[cIdx] ?? null;
      if (spawnedWarships >= sim.maxActiveWarshipsPerSide) {
        sim.enqueueReserveShip(faction, {
          unitId: sc.unitId,
          campaignShipId: sc.id,
          hullRatio: sc.hullRatio,
          armorRatio: sc.armorRatio,
          shieldRatio: sc.shieldRatio,
          subsystemEngine: sc.subsystemEngine,
          subsystemWeapon: sc.subsystemWeapon,
          admiralId: admId,
        });
        return;
      }
      spawnedWarships++;
      const sx = sideX - dir * 320;
      const sy = WORLD_H / 2 + (cIdx - (cmdShips.length - 1) / 2) * 260;
      sim.spawnShip(sc.unitId, faction, sx, sy, dir === 1 ? 0 : Math.PI, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
        admiralId: admId,
      });
    });

    sortedLine.forEach((sc, idx) => {
      const def = UNITS[sc.unitId];
      if (!def) return;
      if (!def.isStarfighter && spawnedWarships >= sim.maxActiveWarshipsPerSide) {
        sim.enqueueReserveShip(faction, {
          unitId: sc.unitId,
          campaignShipId: sc.id,
          hullRatio: sc.hullRatio,
          armorRatio: sc.armorRatio,
          shieldRatio: sc.shieldRatio,
          subsystemEngine: sc.subsystemEngine,
          subsystemWeapon: sc.subsystemWeapon,
        });
        return;
      }
      if (!def.isStarfighter) spawnedWarships++;
      const row = idx % 6;
      const col = Math.floor(idx / 6);
      const sx = sideX + dir * (240 + col * 195);
      const sy = WORLD_H / 2 + (row - 2.5) * 210;
      const ent = sim.spawnShip(sc.unitId, faction, sx, sy, dir === 1 ? 0 : Math.PI, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
      });
      if (ent && faction === playerFaction && idx === 0) ent.selected = true;
    });
  };

  spawnSide(playerFleetId, playerFaction, 1320, 1);
  spawnSide(enemyFleetId, enemyFaction, WORLD_W - 1320, -1);
  return sim;
}

/**
 * Steps all ongoing Mount & Blade-style AI vs AI battles on the Galaxy Map.
 * Both sides deal real Lanchester-weighted attrition according to their live balance of power;
 * once one side's power drops to 0 (the dominant power balance % hits 100%), the battle ends.
 */
export function stepActiveAiBattles(state: CampaignState, dt: number): void {
  if (!state.activeAiBattles || state.activeAiBattles.length === 0) return;
  const remaining: ActiveAiBattle[] = [];
  const stepDt = Math.max(0, dt);

  for (const b of state.activeAiBattles) {
    const fleetA =
      (b.fleetIdA ? state.fleets.find((f) => f.id === b.fleetIdA) : undefined) ??
      (b.kind === 'sector'
        ? state.fleets.find((f) => f.faction === b.factionA && f.sectorId === b.sectorId && !f.movingToSectorId && f.ships.length > 0)
        : undefined);
    const fleetB =
      (b.fleetIdB ? state.fleets.find((f) => f.id === b.fleetIdB) : undefined) ??
      (b.kind === 'sector'
        ? state.fleets.find((f) => f.faction === b.factionB && f.sectorId === b.sectorId && !f.movingToSectorId && f.ships.length > 0)
        : undefined);
    if (fleetA && !b.fleetIdA) b.fleetIdA = fleetA.id;
    if (fleetB && !b.fleetIdB) b.fleetIdB = fleetB.id;

    const sec = state.sectors[b.sectorId];
    const hasStaticA =
      b.kind === 'sector' && sec?.owner === b.factionA && (sec.hasBase || sec.structures.includes('defense_station'));
    const hasStaticB =
      b.kind === 'sector' && sec?.owner === b.factionB && (sec.hasBase || sec.structures.includes('defense_station'));
    const hasForceA = Boolean((fleetA && fleetA.ships.length > 0) || hasStaticA);
    const hasForceB = Boolean((fleetB && fleetB.ships.length > 0) || hasStaticB);

    if (!hasForceA) b.currentPowerA = 0;
    if (!hasForceB) b.currentPowerB = 0;

    // Sub-step large dt values so attrition remains smooth and deterministic
    const subSteps = Math.max(1, Math.min(20, Math.ceil(stepDt / 0.5)));
    const subDt = stepDt / subSteps;

    // Deterministic tactical edge breaks 50/50 deadlocks using command skill, defender posture, and battle seed
    let seedHash = 0;
    for (let i = 0; i < b.id.length; i++) seedHash = (seedHash * 31 + b.id.charCodeAt(i)) | 0;
    const admA = fleetA ? getFleetAdmiralIds(fleetA).length : 0;
    const admB = fleetB ? getFleetAdmiralIds(fleetB).length : 0;
    const seedTilt = ((Math.abs(seedHash) % 11) - 5) * 0.008; // -0.04..+0.04
    const commandTilt = (admA - admB) * 0.024 + (hasStaticA ? 0.02 : 0) - (hasStaticB ? 0.02 : 0) + seedTilt;
    const tieBreakerBias = commandTilt >= 0 ? Math.max(0.032, commandTilt) : Math.min(-0.032, commandTilt);

    for (let s = 0; s < subSteps; s++) {
      if (b.currentPowerA <= 0.5 || b.currentPowerB <= 0.5) break;
      b.elapsedSec += subDt;

      const totalNow = Math.max(1, b.currentPowerA + b.currentPowerB);
      const shareA = b.currentPowerA / totalNow;
      const shareB = b.currentPowerB / totalNow;
      const swing =
        Math.sin(b.elapsedSec * 1.15 + b.initialPowerA * 0.17) * 0.036 +
        Math.cos(b.elapsedSec * 2.35 + b.initialPowerB * 0.11) * 0.018;
      // Add escalating tactical edge + stalemate breaker when battle stays near 50/50
      const deadlockBoost = Math.abs(shareA - shareB) < 0.1 ? tieBreakerBias * (1 + b.elapsedSec * 0.09) : tieBreakerBias * 0.35;
      const effA = Math.max(0.04, shareA + swing + deadlockBoost);
      const effB = Math.max(0.04, shareB - swing - deadlockBoost);

      const escalation = 1 + Math.min(1.8, Math.max(0, b.elapsedSec - 3.0) * 0.085);
      const rate = 0.072 * escalation;
      const lossB = b.currentPowerA * rate * (0.65 + effA * 2.15) * subDt;
      const lossA = b.currentPowerB * rate * (0.65 + effB * 2.15) * subDt;
      b.currentPowerA = Math.max(0, b.currentPowerA - lossA);
      b.currentPowerB = Math.max(0, b.currentPowerB - lossB);
    }

    const nextTotal = b.currentPowerA + b.currentPowerB;
    const domShare = nextTotal > 0 ? Math.max(b.currentPowerA, b.currentPowerB) / nextTotal : 1;
    b.progress = Math.max(0, Math.min(100, Math.round(domShare * 100)));

    if (b.progress >= 100 || b.currentPowerA <= 0.5 || b.currentPowerB <= 0.5 || (!hasForceA || !hasForceB)) {
      const aWon = hasForceA && (!hasForceB || b.currentPowerA >= b.currentPowerB);
      if (aWon) {
        b.currentPowerB = 0;
        b.progress = 100;
      } else {
        b.currentPowerA = 0;
        b.progress = 100;
      }
      const winFac = aWon ? b.factionA : b.factionB;
      const loseFac = aWon ? b.factionB : b.factionA;
      const winInit = Math.max(1, aWon ? b.initialPowerA : b.initialPowerB);
      const winRem = Math.max(0, aWon ? b.currentPowerA : b.currentPowerB);
      const lossFrac = Math.max(0, Math.min(0.82, 1 - winRem / winInit));

      const winFleet = aWon ? fleetA : fleetB;
      const loseFleet = aWon ? fleetB : fleetA;

      if (winFleet && winFleet.ships.length > 0) {
        const keep = Math.max(1, Math.round(winFleet.ships.length * (1 - lossFrac)));
        // Preserve Command Ships when slicing losses unless attrition is severe
        const ordered = [
          ...winFleet.ships.filter((s) => Boolean(UNITS[s.unitId]?.isCommandShip)),
          ...winFleet.ships.filter((s) => !UNITS[s.unitId]?.isCommandShip),
        ];
        winFleet.ships = ordered.slice(0, keep).map((s) => ({
          ...s,
          hullRatio: Math.max(0.24, s.hullRatio * (1 - lossFrac * 0.45)),
          armorRatio: Math.max(0.15, s.armorRatio * (1 - lossFrac * 0.55)),
        }));
        const oldWinAdms = getFleetAdmiralIds(winFleet);
        const liveCmdAdms = new Set(
          winFleet.ships
            .filter((s) => s.admiralId && UNITS[s.unitId]?.isCommandShip)
            .map((s) => s.admiralId!)
        );
        const survivingWinAdms = oldWinAdms.filter((id) => liveCmdAdms.has(id));
        const fallenWinAdms = oldWinAdms.filter((id) => !liveCmdAdms.has(id));
        if (fallenWinAdms.length > 0 && state.hiredAdmirals?.[winFac]) {
          state.hiredAdmirals[winFac] = state.hiredAdmirals[winFac].filter((id) => !fallenWinAdms.includes(id));
        }
        syncFleetAdmiralFields(winFleet, survivingWinAdms);
        if (winFleet.delegated && survivingWinAdms.length === 0) {
          winFleet.delegated = false;
        }
      }
      if (loseFleet) {
        const fallenLoseAdms = getFleetAdmiralIds(loseFleet);
        if (fallenLoseAdms.length > 0 && state.hiredAdmirals?.[loseFac]) {
          state.hiredAdmirals[loseFac] = state.hiredAdmirals[loseFac].filter((id) => !fallenLoseAdms.includes(id));
        }
        state.fleets = state.fleets.filter((f) => f.id !== loseFleet.id);
      }

      if (b.kind === 'sector' && sec) {
        if (sec.capturingFaction === loseFac) {
          sec.capturingFaction = null;
          sec.captureProgress = 0;
        }
        if (sec.owner === loseFac) {
          sec.structures = sec.structures.filter((st) => st !== 'defense_station');
          sec.defenseStationLevel = 0;
          if (sec.hasBase) {
            const baseDamage = lossFrac < 0.25 ? 1.0 : 0.55;
            sec.baseHpRatio = Math.max(0, sec.baseHpRatio - baseDamage);
            if (sec.baseHpRatio <= 0.05) {
              sec.hasBase = false;
              sec.baseUnitId = null;
            }
          }
          // After clearing defenders, surviving winner captures normally
        }
      }

      pushAlert(
        state,
        'info',
        `${FACTIONS[winFac].shortName} defeated ${FACTIONS[loseFac].shortName} at ${b.label}!`,
        { sectorId: b.sectorId, ttl: 9 }
      );
    } else {
      remaining.push(b);
    }
  }
  state.activeAiBattles = remaining;
}

/**
 * Finds the next hyperlane hop from `fromSectorId` toward `toSectorId` using BFS.
 */
export function findNextHopToSector(
  state: CampaignState,
  faction: FactionId,
  fromSectorId: string,
  toSectorId: string
): string | null {
  if (fromSectorId === toSectorId) return null;
  const visited = new Set<string>([fromSectorId]);
  const queue: { id: string; firstHop: string }[] = [];
  const startDef = SECTOR_BY_ID[fromSectorId];
  if (!startDef) return null;

  for (const nb of startDef.neighbors) {
    if (!canMoveFleetAlongLane(state, faction, fromSectorId, nb).allowed) continue;
    if (nb === toSectorId) return nb;
    visited.add(nb);
    queue.push({ id: nb, firstHop: nb });
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curDef = SECTOR_BY_ID[cur.id];
    if (!curDef) continue;
    for (const nb of curDef.neighbors) {
      if (visited.has(nb)) continue;
      if (nb === toSectorId) return cur.firstHop;
      if (state.sectors[nb]?.owner === faction || state.sectors[nb]?.exploredBy?.[faction]) {
        visited.add(nb);
        queue.push({ id: nb, firstHop: cur.firstHop });
      }
    }
  }
  return null;
}

/**
 * Dispatches a player fleet along the hyperlane network toward an ongoing AI vs AI battle
 * so the player genuinely intervenes by reinforcing the sector (no teleporting).
 */
export function dispatchFleetToAiBattle(
  state: CampaignState,
  battleId: string,
  preferredFleetId?: string | null
): { error: string | null; fleetId?: string; nextHopName?: string; arrived?: boolean } {
  const b = (state.activeAiBattles ?? []).find((x) => x.id === battleId);
  if (!b) return { error: 'That battle has already ended.' };

  const pf = state.playerFaction;
  const targetSectorId = b.sectorId;
  const eligible = state.fleets.filter(
    (f) => f.faction === pf && !f.delegated && !f.movingToSectorId && f.ships.length > 0
  );
  if (eligible.length === 0) {
    return { error: 'No available manual fleet to send.' };
  }

  // If a manual player fleet is already at the battle sector, join immediately!
  const onSite =
    (preferredFleetId ? eligible.find((f) => f.id === preferredFleetId && f.sectorId === targetSectorId) : null) ??
    eligible.find((f) => f.sectorId === targetSectorId);
  if (onSite) {
    state.selectedFleetId = onSite.id;
    const err = joinAiBattle(state, battleId);
    return { error: err, fleetId: onSite.id, arrived: true };
  }

  // Otherwise choose preferred fleet if valid, else closest eligible fleet
  const preferred = preferredFleetId ? eligible.find((f) => f.id === preferredFleetId) : null;
  const chosen =
    preferred ??
    [...eligible].sort(
      (a, bF) =>
        getSectorDistance(a.sectorId, targetSectorId) - getSectorDistance(bF.sectorId, targetSectorId)
    )[0];

  const nextHop = findNextHopToSector(state, pf, chosen.sectorId, targetSectorId);
  if (!nextHop) {
    return { error: 'No open hyperlane route to that battle from your available fleets.' };
  }
  const err = moveFleetToSector(state, chosen.id, nextHop);
  if (err) return { error: err };
  state.selectedFleetId = chosen.id;
  return {
    error: null,
    fleetId: chosen.id,
    nextHopName: SECTOR_BY_ID[nextHop]?.name ?? nextHop,
    arrived: false,
  };
}

/**
 * Lets the player intervene in an ongoing Mount & Blade AI vs AI battle
 * ONLY once a manual player fleet is actually present in the battle sector.
 */
export function joinAiBattle(state: CampaignState, battleId: string): string | null {
  const b = (state.activeAiBattles ?? []).find((x) => x.id === battleId);
  if (!b) return 'That battle has already ended.';

  const hasFleetOnSite = state.fleets.some(
    (f) => f.faction === state.playerFaction && f.sectorId === b.sectorId && !f.movingToSectorId && f.ships.length > 0 && !f.delegated
  );
  if (!hasFleetOnSite) {
    return `Send a fleet to ${b.label} first to intervene.`;
  }

  state.pendingBattleAiBattleId = b.id;
  if (b.hasPlayerSide) {
    if (b.kind === 'deep_space' && b.fleetIdA && b.fleetIdB) {
      state.pendingBattleKind = 'deep_space';
      state.pendingBattleFleetIds = [b.fleetIdA, b.fleetIdB];
      state.pendingBattleEnemyFaction = b.factionB;
      state.pendingBattleSectorId = b.sectorId;
      state.pendingBattleName = `Intervening · ${b.label}`;
    } else {
      state.pendingBattleKind = 'sector';
      state.pendingBattleEnemyFaction = b.factionB;
      state.pendingBattleSectorId = b.sectorId;
      state.pendingBattleName = `Intervening · ${b.label}`;
    }
    return null;
  }

  // Enemy AI vs Enemy AI -> Player reinforces into a 1v1v1 battle on a bigger map!
  state.pendingBattleKind = 'three_way';
  state.pendingBattleSectorId = b.sectorId;
  state.pendingBattleEnemyFaction = b.factionA;
  state.pendingBattleFleetIds = b.fleetIdA && b.fleetIdB ? [b.fleetIdA, b.fleetIdB] : null;
  state.pendingBattleName = `3-Way Intervention · ${b.label}`;
  return null;
}

/**
 * Builds a true 1v1v1 three-way battle on a larger tactical map (6800 × 4400)
 * when the player intervenes in an Enemy AI vs Enemy AI clash.
 */
export function buildThreeWayBattle(state: CampaignState, battle: ActiveAiBattle): BattleSimulation {
  const pf = state.playerFaction;
  const facA = battle.factionA;
  const facB = battle.factionB;

  const fleetA =
    (battle.fleetIdA ? state.fleets.find((f) => f.id === battle.fleetIdA) : undefined) ??
    state.fleets.find((f) => f.faction === facA && f.sectorId === battle.sectorId && !f.movingToSectorId && f.ships.length > 0) ??
    null;
  const fleetB =
    (battle.fleetIdB ? state.fleets.find((f) => f.id === battle.fleetIdB) : undefined) ??
    state.fleets.find((f) => f.faction === facB && f.sectorId === battle.sectorId && !f.movingToSectorId && f.ships.length > 0) ??
    null;
  const playerFleetsAtSector = state.fleets.filter(
    (f) => f.faction === pf && f.sectorId === battle.sectorId && !f.movingToSectorId && f.ships.length > 0
  );
  const selectedPFleet =
    playerFleetsAtSector[0] ??
    state.fleets.find((f) => f.id === state.selectedFleetId && f.faction === pf && f.ships.length > 0) ??
    state.fleets.find((f) => f.faction === pf && !f.movingToSectorId && f.ships.length > 0) ??
    null;
  const playerAdmIds =
    playerFleetsAtSector.length > 0
      ? Array.from(new Set(playerFleetsAtSector.flatMap((f) => getFleetAdmiralIds(f))))
      : selectedPFleet
        ? getFleetAdmiralIds(selectedPFleet)
        : [];

  const sim = new BattleSimulation({
    playerFaction: pf,
    enemyFaction: facA,
    thirdFaction: facB,
    isThreeWay: true,
    worldW: 6800,
    worldH: 4400,
    difficulty: state.difficulty,
    sectorId: battle.kind === 'sector' ? battle.sectorId : null,
    sectorName: `3-Way Battle · ${battle.label}`,
    planetHue: SECTOR_BY_ID[battle.sectorId]?.planetHue ?? 268,
    nebulaTint: 'rgba(110, 62, 168, 0.14)',
    isDeepSpace: battle.kind === 'deep_space',
    playerBonus: getResearchBonus(state, pf),
    enemyBonus: getResearchBonus(state, facA),
    thirdBonus: getResearchBonus(state, facB),
    playerAdmiralIds: playerAdmIds,
    enemyAdmiralIds: fleetA ? getFleetAdmiralIds(fleetA) : [],
    maxActiveWarshipsPerSide: DEFAULT_BATTLE_SIZE,
  });
  sim.battleKind = 'fleet';
  sim.credits[pf] = state.credits[pf];
  sim.credits[facA] = state.credits[facA];
  sim.credits[facB] = state.credits[facB];

  const spawnTriangle = (
    faction: FactionId,
    ships: FleetComposition[],
    cx: number,
    cy: number,
    facingAngle: number,
    isPlayerSide: boolean
  ) => {
    let spawnedWarships = 0;
    ships.forEach((sc, idx) => {
      const def = UNITS[sc.unitId];
      if (!def) return;
      if (!def.isStarfighter && spawnedWarships >= sim.maxActiveWarshipsPerSide) {
        sim.enqueueReserveShip(faction, {
          unitId: sc.unitId,
          campaignShipId: sc.id,
          hullRatio: sc.hullRatio,
          armorRatio: sc.armorRatio,
          shieldRatio: sc.shieldRatio,
          subsystemEngine: sc.subsystemEngine,
          subsystemWeapon: sc.subsystemWeapon,
          admiralId: sc.admiralId ?? null,
        });
        return;
      }
      if (!def.isStarfighter) spawnedWarships++;
      const row = idx % 5;
      const col = Math.floor(idx / 5);
      const sx = cx + Math.cos(facingAngle + Math.PI / 2) * (row - 2) * 235 - Math.cos(facingAngle) * col * 210;
      const sy = cy + Math.sin(facingAngle + Math.PI / 2) * (row - 2) * 235 - Math.sin(facingAngle) * col * 210;
      const ent = sim.spawnShip(sc.unitId, faction, sx, sy, facingAngle, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
        admiralId: sc.admiralId ?? null,
      });
      if (ent && isPlayerSide && idx === 0) ent.selected = true;
    });
  };

  const w = sim.worldW;
  const h = sim.worldH;
  const pShips: FleetComposition[] =
    playerFleetsAtSector.length > 0
      ? playerFleetsAtSector.flatMap((f) => f.ships)
      : selectedPFleet && selectedPFleet.ships.length > 0
        ? selectedPFleet.ships
        : FACTIONS[pf].campaignStartFleet.slice(0, 5).map((e) => ({
            id: uid('vw'),
            unitId: e.unitId,
            hullRatio: 1,
            armorRatio: 1,
            shieldRatio: 1,
            subsystemEngine: 100,
            subsystemWeapon: 100,
          }));
  const aShips = fleetA?.ships ?? [];
  const bShips = fleetB?.ships ?? [];

  spawnTriangle(pf, pShips, 1280, h * 0.72, -0.42, true);
  spawnTriangle(facA, aShips, w * 0.56, 980, Math.PI * 0.65, false);
  spawnTriangle(facB, bShips, w - 1220, h * 0.74, Math.PI + 0.38, false);

  return sim;
}

export function applyBattleResultToCampaign(state: CampaignState, sectorId: string, summary: BattleSummary): void {
  const joinedAiBattle =
    state.pendingBattleAiBattleId && state.activeAiBattles
      ? state.activeAiBattles.find((b) => b.id === state.pendingBattleAiBattleId) ?? null
      : null;

  // Remove linked live AI battle if the player intervened in one
  if (state.pendingBattleAiBattleId && state.activeAiBattles) {
    state.activeAiBattles = state.activeAiBattles.filter((b) => b.id !== state.pendingBattleAiBattleId);
    state.pendingBattleAiBattleId = null;
  }

  const resolveSurvivingAdmirals = (
    faction: FactionId,
    oldAdmiralIds: string[],
    survivingShips: FleetComposition[],
  ): string[] => {
    const survivedAdmIds = new Set<string>();
    for (const s of survivingShips) {
      if (s.admiralId && UNITS[s.unitId]?.isCommandShip) {
        survivedAdmIds.add(s.admiralId);
      }
    }
    const fallen = oldAdmiralIds.filter((id) => !survivedAdmIds.has(id));
    if (fallen.length > 0 && state.hiredAdmirals?.[faction]) {
      state.hiredAdmirals[faction] = state.hiredAdmirals[faction].filter((id) => !fallen.includes(id));
      for (const fid of fallen) {
        const adm = getAdmiralProfile(fid);
        if (adm && faction === state.playerFaction) {
          pushAlert(state, 'siege_started', `${adm.name}'s Command Ship was destroyed — Admiral lost in action!`, {
            sectorId,
            ttl: 12,
          });
        }
      }
    }
    return oldAdmiralIds.filter((id) => survivedAdmIds.has(id));
  };

  if (state.pendingBattleKind === 'three_way') {
    const pf = state.playerFaction;
    const sec = state.sectors[sectorId];
    const participantFactions: FactionId[] = [pf];
    if (joinedAiBattle) {
      if (!participantFactions.includes(joinedAiBattle.factionA)) participantFactions.push(joinedAiBattle.factionA);
      if (!participantFactions.includes(joinedAiBattle.factionB)) participantFactions.push(joinedAiBattle.factionB);
    } else if (state.pendingBattleEnemyFaction && !participantFactions.includes(state.pendingBattleEnemyFaction)) {
      participantFactions.push(state.pendingBattleEnemyFaction);
    }
    for (const f of state.fleets) {
      if (f.sectorId === sectorId && !f.movingToSectorId && !participantFactions.includes(f.faction)) {
        participantFactions.push(f.faction);
      }
    }

    const battleFleetIds = new Set<string>(state.pendingBattleFleetIds ?? []);
    if (joinedAiBattle?.fleetIdA) battleFleetIds.add(joinedAiBattle.fleetIdA);
    if (joinedAiBattle?.fleetIdB) battleFleetIds.add(joinedAiBattle.fleetIdB);

    for (const fac of participantFactions) {
      const surviving = summary.survivingByFaction?.[fac] ?? (fac === pf ? summary.survivingPlayerShips : undefined);
      if (!surviving) continue;
      const oldFleets = state.fleets.filter(
        (f) =>
          f.faction === fac &&
          ((f.sectorId === sectorId && !f.movingToSectorId) || battleFleetIds.has(f.id))
      );
      if (oldFleets.length === 0 && surviving.length === 0) continue;
      const oldAdmIds = Array.from(new Set(oldFleets.flatMap((f) => getFleetAdmiralIds(f))));
      const returnSectorId = oldFleets[0]?.originSectorId ?? oldFleets[0]?.sectorId ?? sectorId;
      const removeIds = new Set(oldFleets.map((f) => f.id));
      state.fleets = state.fleets.filter((f) => !removeIds.has(f.id));
      const survAdms = resolveSurvivingAdmirals(fac, oldAdmIds, surviving);
      const wasDelegated = fac === pf && oldFleets.some((f) => f.delegated) && survAdms.length > 0;
      if (surviving.length > 0) {
        state.fleets.push({
          id: uid('flt_3w'),
          faction: fac,
          sectorId: returnSectorId,
          ships: surviving,
          originSectorId: null,
          movingToSectorId: null,
          travelProgress: 0,
          travelDuration: 6.0,
          patrolMoonId: null,
          admiralId: survAdms[0] ?? null,
          admiralIds: survAdms,
          ...(wasDelegated ? { delegated: true } : {}),
        });
      }
    }

    if (sec && summary.winner === pf && sec.owner !== pf) {
      sec.owner = pf;
      sec.captureProgress = 0;
      sec.capturingFaction = null;
      sec.hasBase = false;
      sec.baseUnitId = null;
      sec.structures = sec.structures.filter((st) => st !== 'defense_station');
      sec.defenseStationLevel = 0;
      transferPlanetMoons(state, sectorId, pf);
    } else if (sec && summary.winner !== sec.owner && sec.owner !== null) {
      sec.structures = sec.structures.filter((st) => st !== 'defense_station');
      sec.defenseStationLevel = 0;
      if (sec.hasBase) {
        sec.hasBase = false;
        sec.baseUnitId = null;
      }
    }
    if (summary.winner === pf) state.battlesWon++;
    state.shipsLost += summary.shipsLost[pf];
    state.enemiesDestroyed += summary.shipsDestroyed[pf];
    state.pendingBattleSectorId = null;
    state.pendingBattleKind = null;
    state.pendingBattleFleetIds = null;
    state.pendingBattleEnemyFaction = null;
    state.pendingBattleName = null;
    state.winner = checkCampaignWinner(state);
    saveCampaignToStorage(state);
    return;
  }
  const playerFaction = state.playerFaction;
  const isDeepSpace = state.pendingBattleKind === 'deep_space' && Boolean(state.pendingBattleFleetIds);
  const sec = state.sectors[sectorId];
  const inferredEnemy =
    state.pendingBattleEnemyFaction && state.pendingBattleEnemyFaction !== playerFaction
      ? state.pendingBattleEnemyFaction
      : isDeepSpace && state.pendingBattleFleetIds
        ? state.fleets.find((f) => f.id === state.pendingBattleFleetIds![1])?.faction
        : state.fleets.find((f) => f.sectorId === sectorId && !f.movingToSectorId && f.faction !== playerFaction)?.faction ??
          (sec?.owner && sec.owner !== playerFaction ? sec.owner : undefined);
  const enemyFaction: FactionId =
    inferredEnemy ?? (summary.winner !== playerFaction ? summary.winner : playerFaction === 'thanaric' ? 'vanati' : 'thanaric');

  if (isDeepSpace && state.pendingBattleFleetIds) {
    const [pId, eId] = state.pendingBattleFleetIds;
    const pFleetOld = state.fleets.find((f) => f.id === pId);
    const eFleetOld = state.fleets.find((f) => f.id === eId);
    const pReturnSec = pFleetOld?.originSectorId ?? pFleetOld?.sectorId ?? sectorId;
    const eReturnSec = eFleetOld?.originSectorId ?? eFleetOld?.sectorId ?? sectorId;
    const pOldAdmIds = pFleetOld ? getFleetAdmiralIds(pFleetOld) : [];
    const eOldAdmIds = eFleetOld ? getFleetAdmiralIds(eFleetOld) : [];
    state.fleets = state.fleets.filter((f) => f.id !== pId && f.id !== eId);

    const pSurvAdms = resolveSurvivingAdmirals(playerFaction, pOldAdmIds, summary.survivingPlayerShips);
    const eSurvAdms = resolveSurvivingAdmirals(enemyFaction, eOldAdmIds, summary.survivingEnemyShips);

    if (summary.survivingPlayerShips.length > 0) {
      state.fleets.push({
        id: uid('flt_p'),
        faction: playerFaction,
        sectorId: pReturnSec,
        ships: summary.survivingPlayerShips,
        originSectorId: null,
        movingToSectorId: null,
        travelProgress: 0,
        travelDuration: 6.0,
        patrolMoonId: null,
        admiralId: pSurvAdms[0] ?? null,
        admiralIds: pSurvAdms,
        isStandingArmy: Boolean(pFleetOld?.isStandingArmy),
        name: pFleetOld?.name,
      });
    }
    if (summary.survivingEnemyShips.length > 0) {
      state.fleets.push({
        id: uid('flt_e'),
        faction: enemyFaction,
        sectorId: eReturnSec,
        ships: summary.survivingEnemyShips,
        originSectorId: null,
        movingToSectorId: null,
        travelProgress: 0,
        travelDuration: 6.0,
        patrolMoonId: null,
        admiralId: eSurvAdms[0] ?? null,
        admiralIds: eSurvAdms,
      });
    }
    if (summary.winner === playerFaction) state.battlesWon++;
    state.shipsLost += summary.shipsLost[playerFaction];
    state.enemiesDestroyed += summary.shipsDestroyed[playerFaction];
    state.pendingBattleSectorId = null;
    state.pendingBattleKind = null;
    state.pendingBattleFleetIds = null;
    state.pendingBattleEnemyFaction = null;
    state.pendingBattleName = null;
    state.winner = checkCampaignWinner(state);
    saveCampaignToStorage(state);
    return;
  }

  const oldPlayerFleets = state.fleets.filter(
    (f) => f.sectorId === sectorId && !f.movingToSectorId && f.faction === playerFaction
  );
  const oldEnemyFleets = state.fleets.filter(
    (f) => f.sectorId === sectorId && !f.movingToSectorId && f.faction === enemyFaction
  );
  const pOldAdmIds = Array.from(new Set(oldPlayerFleets.flatMap((f) => getFleetAdmiralIds(f))));
  const eOldAdmIds = Array.from(new Set(oldEnemyFleets.flatMap((f) => getFleetAdmiralIds(f))));

  state.fleets = state.fleets.filter(
    (f) => !(f.sectorId === sectorId && !f.movingToSectorId && (f.faction === playerFaction || f.faction === enemyFaction))
  );

  const pSurvAdms = resolveSurvivingAdmirals(playerFaction, pOldAdmIds, summary.survivingPlayerShips);
  const eSurvAdms = resolveSurvivingAdmirals(enemyFaction, eOldAdmIds, summary.survivingEnemyShips);

  const pWasDelegated = oldPlayerFleets.length > 0 && oldPlayerFleets.every((f) => f.delegated) && pSurvAdms.length > 0;
  if (summary.survivingPlayerShips.length > 0) {
    // Do NOT auto-combine separate player fleets after a battle; restore each surviving ship to its original fleet when possible.
    if (oldPlayerFleets.length > 1) {
      const shipById = new Map(summary.survivingPlayerShips.map((s) => [s.id, s]));
      const claimed = new Set<string>();
      for (const oldF of oldPlayerFleets) {
        const shipsForF: FleetComposition[] = [];
        for (const orig of oldF.ships) {
          const surv = shipById.get(orig.id);
          if (surv && !claimed.has(surv.id)) {
            shipsForF.push(surv);
            claimed.add(surv.id);
          }
        }
        if (shipsForF.length > 0) {
          const oldAdms = resolveSurvivingAdmirals(playerFaction, getFleetAdmiralIds(oldF), shipsForF);
          state.fleets.push({
            ...oldF,
            ships: shipsForF,
            movingToSectorId: null,
            travelProgress: 0,
            admiralId: oldAdms[0] ?? null,
            admiralIds: oldAdms,
          });
        }
      }
      const leftover = summary.survivingPlayerShips.filter((s) => !claimed.has(s.id));
      if (leftover.length > 0) {
        const target = state.fleets.find((f) => f.sectorId === sectorId && f.faction === playerFaction && !f.isStandingArmy);
        if (target) {
          target.ships.push(...leftover);
        } else {
          state.fleets.push({
            id: uid('flt_p'),
            faction: playerFaction,
            sectorId,
            ships: leftover,
            originSectorId: null,
            movingToSectorId: null,
            travelProgress: 0,
            travelDuration: 6.0,
            patrolMoonId: null,
            admiralId: pSurvAdms[0] ?? null,
            admiralIds: pSurvAdms,
          });
        }
      }
    } else {
      const single = oldPlayerFleets[0];
      state.fleets.push({
        id: single?.id ?? uid('flt_p'),
        faction: playerFaction,
        sectorId,
        ships: summary.survivingPlayerShips,
        originSectorId: null,
        movingToSectorId: null,
        travelProgress: 0,
        travelDuration: 6.0,
        patrolMoonId: null,
        admiralId: pSurvAdms[0] ?? null,
        admiralIds: pSurvAdms,
        delegated: pWasDelegated,
        isStandingArmy: Boolean(single?.isStandingArmy),
        name: single?.name,
      });
    }
  }
  if (summary.survivingEnemyShips.length > 0) {
    state.fleets.push({
      id: uid('flt_e'),
      faction: enemyFaction,
      sectorId,
      ships: summary.survivingEnemyShips,
      originSectorId: null,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6.0,
      patrolMoonId: null,
      admiralId: eSurvAdms[0] ?? null,
      admiralIds: eSurvAdms,
    });
  }

  if (sec.hasBase) {
    if (sec.owner === playerFaction) {
      sec.baseHpRatio = summary.playerBaseHpRatio;
      if (summary.playerBaseHpRatio <= 0.01) {
        sec.hasBase = false;
        sec.owner = enemyFaction;
        transferPlanetMoons(state, sectorId, enemyFaction);
      }
    } else if (sec.owner === enemyFaction) {
      sec.baseHpRatio = summary.enemyBaseHpRatio;
      if (summary.enemyBaseHpRatio <= 0.01) {
        sec.hasBase = false;
        sec.owner = playerFaction;
        transferPlanetMoons(state, sectorId, playerFaction);
      }
    }
  }

  if (summary.winner === playerFaction) {
    state.battlesWon++;
    if (sec.owner !== playerFaction) {
      sec.owner = playerFaction;
      sec.captureProgress = 0;
      sec.capturingFaction = null;
      sec.structures = sec.structures.filter((st) => st !== 'defense_station');
      sec.defenseStationLevel = 0;
      for (const nb of SECTOR_BY_ID[sectorId].neighbors) {
        state.sectors[nb].exploredBy[playerFaction] = true;
      }
      transferPlanetMoons(state, sectorId, playerFaction);
    }
  }

  state.shipsLost += summary.shipsLost[playerFaction];
  state.enemiesDestroyed += summary.shipsDestroyed[playerFaction];
  state.pendingBattleSectorId = null;
  state.pendingBattleKind = null;
  state.pendingBattleFleetIds = null;
  state.pendingBattleEnemyFaction = null;
  state.pendingBattleName = null;
  state.winner = checkCampaignWinner(state);
  saveCampaignToStorage(state);
}
