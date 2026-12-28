import type {
  CampaignAlert,
  CampaignState,
  Difficulty,
  FactionId,
  FleetComposition,
  MoonState,
  SectorState,
  StrategicFleet,
  StructureDef,
} from '../data/types';
import {
  computeTravelDurationFromDistance,
  ECONOMY_CONFIG,
  getUnitBuildTime,
  getUnitEffectiveCost,
  isCapitalShip,
} from '../data/economyConfig';
import { FACTION_IDS, FACTIONS } from '../data/factions';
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
  };
}
import {
  areSectorsConnected,
  calculateFleetSupplyUsed,
  calculateFactionIncomeBreakdown,
  calculateFactionStorageCaps,
  canMoveFleetAlongLane,
  checkCampaignWinner,
  computeFleetSiegeSpeedMult,
  computeSectorVisibility,
  computeSiegeDurationSec,
  countOwnedAndQueuedUnit,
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
  syncFleetAdmiralFields,
} from './admirals';
import { audio } from './audio';
import { BattleSimulation, WORLD_H, WORLD_W, type BattleResearchBonus, type BattleSummary } from './simulation';

const STORAGE_KEY = 'erebus_conflict_campaign_save_v1';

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
    const owner: FactionId | null = isThanaricHome
      ? 'thanaric'
      : isVanatiHome
        ? 'vanati'
        : isXyntariaHome
          ? 'xyntaria'
          : null;
    sectors[s.id] = {
      id: s.id,
      owner,
      exploredBy: {
        thanaric: isThanaricHome || SECTOR_BY_ID['thanaric_prime'].neighbors.includes(s.id),
        vanati: isVanatiHome || SECTOR_BY_ID['vanati_prime'].neighbors.includes(s.id),
        xyntaria: isXyntariaHome || (SECTOR_BY_ID['xyntaria_prime']?.neighbors.includes(s.id) ?? false),
      },
      structures: isThanaricHome || isVanatiHome || isXyntariaHome ? ['mining_station'] : [],
      captureProgress: 0,
      capturingFaction: null,
      hasBase: isThanaricHome || isVanatiHome || isXyntariaHome,
      baseUnitId: isThanaricHome
        ? 'thanaric_base'
        : isVanatiHome
          ? 'vanati_base'
          : isXyntariaHome
            ? 'xyntaria_base'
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
  ];

  const homeSectorId =
    playerFaction === 'thanaric'
      ? 'thanaric_prime'
      : playerFaction === 'xyntaria'
        ? 'xyntaria_prime'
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
    },
  };
}

export function saveCampaignToStorage(state: CampaignState): void {
  try {
    state.autosaveTimestamp = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota failures
  }
}

/**
 * Gracefully migrates older saves so every new field (moons, alloys, alerts, speed, paused flags)
 * is backfilled without breaking or wiping existing progress.
 */
export function loadCampaignFromStorage(): CampaignState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const legacyTag = 'van' + 'tex';
    const migratedRaw = raw.includes(legacyTag)
      ? raw.replace(new RegExp(`"${legacyTag}(_[a-z0-9_]+)?"`, 'gi'), (m) =>
          m.replace(new RegExp(legacyTag, 'gi'), 'vanati')
        )
      : raw;
    const parsed = JSON.parse(migratedRaw) as CampaignState;
    if (!parsed || !parsed.sectors || !parsed.fleets) return null;

    for (const s of GALAXY_SECTORS) {
      if (!parsed.sectors[s.id]) {
        const exploredByT = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'thanaric');
        const exploredByV = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'vanati');
        const exploredByX = s.neighbors.some((nb) => parsed.sectors[nb]?.owner === 'xyntaria');
        parsed.sectors[s.id] = {
          id: s.id,
          owner: null,
          exploredBy: { thanaric: exploredByT, vanati: exploredByV, xyntaria: exploredByX },
          structures: [],
          captureProgress: 0,
          capturingFaction: null,
          hasBase: false,
          baseUnitId: null,
          baseHpRatio: 1,
        };
      } else {
        if (!parsed.sectors[s.id].exploredBy) {
          parsed.sectors[s.id].exploredBy = { thanaric: false, vanati: false, xyntaria: false };
        } else if (parsed.sectors[s.id].exploredBy.xyntaria === undefined) {
          parsed.sectors[s.id].exploredBy.xyntaria = false;
        }
      }
    }

    if (!parsed.credits) parsed.credits = makeFactionRecord(() => ECONOMY_CONFIG.startingCredits);
    if (!parsed.alloys) parsed.alloys = makeFactionRecord(() => ECONOMY_CONFIG.startingAlloys);
    if (!parsed.buildQueues) parsed.buildQueues = makeFactionRecord(() => []);
    if (!parsed.constructionPaused) parsed.constructionPaused = makeFactionRecord(() => false);
    if (!parsed.completedResearch) parsed.completedResearch = makeFactionRecord(() => []);
    for (const f of FACTION_IDS) {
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
      }
    }
    if (typeof parsed.speed !== 'number') parsed.speed = 1;
    if (!Array.isArray(parsed.alerts)) parsed.alerts = [];
    if (parsed.selectedMoonId === undefined) parsed.selectedMoonId = null;
    if (parsed.pendingBattleEnemyFaction === undefined) parsed.pendingBattleEnemyFaction = null;
    if (!parsed.aiPersonality) parsed.aiPersonality = parsed.difficulty === 'hard' ? 'aggressive' : Math.random() < 0.85 ? 'aggressive' : 'cautious';
    if (!parsed.cameraState) parsed.cameraState = null;

    if (!parsed.hiredAdmirals) {
      parsed.hiredAdmirals = makeFactionRecord(() => []);
    }
    for (const f of FACTION_IDS) {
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

export function clearCampaignSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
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
  if (!sec.hasBase && !sec.structures.includes('orbital_shipyard')) {
    return { error: 'Requires Home Base or Orbital Shipyard.' };
  }

  if (state.credits[faction] < profile.hireCost) {
    return { error: `Need ${profile.hireCost} Credits to employ ${profile.name}.` };
  }

  state.credits[faction] -= profile.hireCost;
  state.hiredAdmirals[faction].push(admiralId);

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
): { fleet: StrategicFleet | null; hasAnyAdmiralFleet: boolean } {
  const stationed = state.fleets.filter(
    (f) => f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId && getFleetAdmiralIds(f).length > 0
  );
  if (stationed.length === 0) return { fleet: null, hasAnyAdmiralFleet: false };

  const q = state.buildQueues[faction] ?? [];
  if (preferredFleetId) {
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
  const { fleet: hostFleet, hasAnyAdmiralFleet } = findAvailableAdmiralFleet(
    state,
    faction,
    sectorId,
    unitSupply,
    targetFleetId,
  );
  if (!hasAnyAdmiralFleet) {
    return 'Employ an Admiral at this world first to command new ships.';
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
  if (mState.upgraded) return 'Moon already upgraded.';
  if (state.buildQueues[faction].some((q) => q.kind === 'moon_upgrade' && q.moonId === moonId)) {
    return 'Upgrade already queued.';
  }
  const cCost = ECONOMY_CONFIG.moons.upgradeCreditCost;
  const aCost = ECONOMY_CONFIG.moons.upgradeAlloyCost;
  if (state.credits[faction] < cCost) return `Need ${cCost} Credits.`;
  if ((state.alloys?.[faction] ?? 0) < aCost) return `Need ${aCost} Alloys.`;

  state.credits[faction] -= cCost;
  state.alloys[faction] = (state.alloys[faction] ?? 0) - aCost;
  state.buildQueues[faction].push({
    id: uid('mq'),
    kind: 'moon_upgrade',
    targetId: moonId,
    label: `Upgrade ${mDef.name}`,
    remainingTime: 22,
    totalTime: 22,
    cost: cCost,
    alloyCost: aCost,
    sectorId: mDef.parentSectorId,
    moonId,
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
  fleet.patrolMoonId = moonId;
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
  return null;
}

export function assignFleetPatrolMoon(state: CampaignState, fleetId: string, moonId: string | null): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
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
  selectedShipIds?: string[]
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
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
  dispatchFleet.originSectorId = dispatchFleet.sectorId;
  dispatchFleet.movingToSectorId = targetSectorId;
  dispatchFleet.travelProgress = 0;
  dispatchFleet.travelDuration = computeTravelDurationFromDistance(dist);
  dispatchFleet.patrolMoonId = null;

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
  const stationary = state.fleets.filter((f) => f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId);
  if (stationary.length <= 1) return 'Need at least two friendly fleets orbiting this planet to combine.';
  const primary =
    (primaryFleetId ? stationary.find((f) => f.id === primaryFleetId) : undefined) ?? stationary[0];
  const mergedAdmIds = [...getFleetAdmiralIds(primary)];

  for (const other of stationary) {
    if (other.id === primary.id) continue;
    primary.ships.push(...other.ships);
    for (const aid of getFleetAdmiralIds(other)) {
      if (!mergedAdmIds.includes(aid)) mergedAdmIds.push(aid);
    }
    // Re-point any queued units targeting the merged fleet
    for (const item of state.buildQueues[faction] ?? []) {
      if (item.targetFleetId === other.id) item.targetFleetId = primary.id;
    }
    state.fleets = state.fleets.filter((f) => f.id !== other.id);
  }
  syncFleetAdmiralFields(primary, mergedAdmIds);
  if (faction === state.playerFaction) {
    state.selectedFleetId = primary.id;
  }
  return null;
}

export function splitAdmiralFromFleet(
  state: CampaignState,
  fleetId: string,
  admiralId: string,
  shipIdsToMove?: string[],
): { error: string | null; fleetId?: string } {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return { error: 'Fleet not found.' };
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
  for (const faction of FACTION_IDS) {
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
    if (sec && sec.owner === fleet.faction && (sec.hasBase || sec.structures.includes('orbital_shipyard'))) {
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
  for (const faction of FACTION_IDS) {
    if (state.constructionPaused[faction]) continue;
    const q = state.buildQueues[faction] ?? [];
    if (q.length === 0) continue;
    const activeKinds = new Set<string>();
    const activeCapFacilities = new Set<string>();
    const remaining = [];
    for (const item of q) {
      const isCapUnit = item.kind === 'unit' && UNITS[item.targetId] && isCapitalShip(UNITS[item.targetId]);
      const itemSec = item.sectorId ? state.sectors[item.sectorId] : null;
      const blockedBySiege = Boolean(itemSec?.isBesieged && (item.kind === 'unit' || item.kind === 'structure'));
      const slotKey = isCapUnit ? `cap:${item.sectorId}` : item.kind;
      const canTick =
        !blockedBySiege &&
        (isCapUnit ? !activeCapFacilities.has(slotKey) : !activeKinds.has(item.kind));

      if (canTick) {
        if (isCapUnit) activeCapFacilities.add(slotKey);
        else activeKinds.add(item.kind);

        item.remainingTime -= dt;
        if (item.remainingTime <= 0) {
          if (item.kind === 'unit') {
            let fleet =
              (item.targetFleetId
                ? state.fleets.find(
                    (f) =>
                      f.id === item.targetFleetId &&
                      f.faction === faction &&
                      f.sectorId === item.sectorId &&
                      !f.movingToSectorId
                  )
                : undefined) ??
              state.fleets.find(
                (f) =>
                  f.faction === faction &&
                  f.sectorId === item.sectorId &&
                  !f.movingToSectorId &&
                  getFleetAdmiralIds(f).length > 0
              ) ??
              state.fleets.find(
                (f) => f.faction === faction && f.sectorId === item.sectorId && !f.movingToSectorId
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
            const sec = state.sectors[item.sectorId];
            if (sec && sec.owner === faction) {
              sec.structures.push(item.targetId as StructureDef['id']);
              if (item.targetId === 'sensor_array') {
                for (const nb of SECTOR_BY_ID[item.sectorId].neighbors) {
                  state.sectors[nb].exploredBy[faction] = true;
                }
              }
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
              ms.upgraded = true;
              ms.militia = Math.min(
                ECONOMY_CONFIG.moons.militiaMax + ECONOMY_CONFIG.moons.militiaUpgradeBonus,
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

  // Advance moving fleets
  for (const fleet of state.fleets) {
    if (!fleet.movingToSectorId) continue;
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
      mergeFleetsInSector(state, fleet.faction, fleet.sectorId);
    }
  }

  // Detect mid-route head-on fleet intercepts on the same hyperlane -> Deep Space Battle (or AI-vs-AI resolve)
  const fleetPowerCalc = (fleet: StrategicFleet) =>
    fleet.ships.reduce((acc, s) => {
      const u = UNITS[s.unitId];
      return acc + (u ? u.threatRating * (0.4 + 0.6 * s.hullRatio) : 0);
    }, 0);

  const movingFleets = state.fleets.filter((f) => f.movingToSectorId && f.ships.length > 0);
  const eliminatedFleetIds = new Set<string>();
  for (let i = 0; i < movingFleets.length; i++) {
    const a = movingFleets[i];
    if (eliminatedFleetIds.has(a.id)) continue;
    const aOrig = a.originSectorId ?? a.sectorId;
    const aDest = a.movingToSectorId!;
    for (let j = i + 1; j < movingFleets.length; j++) {
      const b = movingFleets[j];
      if (eliminatedFleetIds.has(b.id) || a.faction === b.faction) continue;
      const bOrig = b.originSectorId ?? b.sectorId;
      const bDest = b.movingToSectorId!;
      if (aOrig === bDest && aDest === bOrig && a.travelProgress + b.travelProgress >= 0.92) {
        if (a.faction === state.playerFaction || b.faction === state.playerFaction) {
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
        // AI-vs-AI mid-route deep-space clash
        const powA = Math.max(1, fleetPowerCalc(a));
        const powB = Math.max(1, fleetPowerCalc(b));
        const winner = powA >= powB ? a : b;
        const loser = powA >= powB ? b : a;
        const winPow = Math.max(powA, powB);
        const losePow = Math.min(powA, powB);
        const lossFrac = Math.min(0.7, (losePow / winPow) * 0.55);
        const keepCount = Math.max(1, Math.round(winner.ships.length * (1 - lossFrac)));
        winner.ships = winner.ships.slice(0, keepCount).map((s) => ({
          ...s,
          hullRatio: Math.max(0.28, s.hullRatio * (1 - lossFrac * 0.45)),
          armorRatio: Math.max(0.15, s.armorRatio * (1 - lossFrac * 0.55)),
        }));
        eliminatedFleetIds.add(loser.id);
      }
    }
  }
  if (eliminatedFleetIds.size > 0) {
    state.fleets = state.fleets.filter((f) => !eliminatedFleetIds.has(f.id));
  }

  // Keep permanent exploration memory updated whenever live sensors/scouts illuminate a sector
  for (const faction of FACTION_IDS) {
    const intel = computeSectorVisibility(state, faction);
    for (const s of GALAXY_SECTORS) {
      if (intel.visibility[s.id] === 'visible' && state.sectors[s.id]) {
        state.sectors[s.id].exploredBy[faction] = true;
      }
    }
  }

  // Step moons: unrest decay, integrity/militia recovery, raids, and captures
  for (const mDef of MOONS) {
    const ms = state.moons[mDef.id];
    if (!ms) continue;
    if (ms.unrestTimer > 0) ms.unrestTimer = Math.max(0, ms.unrestTimer - dt);

    const maxMilitia =
      ECONOMY_CONFIG.moons.militiaMax + (ms.upgraded ? ECONOMY_CONFIG.moons.militiaUpgradeBonus : 0);

    if (ms.raidedBy) {
      const raiderFleet = state.fleets.find(
        (f) => f.faction === ms.raidedBy && f.sectorId === mDef.parentSectorId && !f.movingToSectorId && f.ships.length > 0
      );
      if (!raiderFleet) {
        ms.raidedBy = null;
        ms.raidTimer = 0;
      } else {
        ms.raidTimer -= dt;
        // Militia fights raiders slowly
        ms.militia = Math.max(0, ms.militia - dt * 16);
        if (ms.raidTimer <= 0) {
          const victim = ms.owner;
          const stealCreds = ECONOMY_CONFIG.moons.raidCreditSteal;
          const stealAlloys = ECONOMY_CONFIG.moons.raidAlloySteal;
          const raiderCaps = calculateFactionStorageCaps(state, ms.raidedBy);
          if (victim) {
            const actualC = Math.min(state.credits[victim], stealCreds);
            const actualA = Math.min(state.alloys[victim], stealAlloys);
            state.credits[victim] -= actualC;
            state.alloys[victim] -= actualA;
            state.credits[ms.raidedBy] = Math.min(raiderCaps.creditCap, state.credits[ms.raidedBy] + actualC);
            state.alloys[ms.raidedBy] = Math.min(raiderCaps.alloyCap, state.alloys[ms.raidedBy] + actualA);
          } else {
            state.credits[ms.raidedBy] = Math.min(raiderCaps.creditCap, state.credits[ms.raidedBy] + Math.round(stealCreds * 0.5));
            state.alloys[ms.raidedBy] = Math.min(raiderCaps.alloyCap, state.alloys[ms.raidedBy] + Math.round(stealAlloys * 0.5));
          }
          ms.integrity = Math.max(20, ms.integrity - ECONOMY_CONFIG.moons.raidIntegrityDamage);
          ms.raidedBy = null;
          ms.raidTimer = 0;
        }
      }
    } else {
      ms.integrity = Math.min(100, ms.integrity + ECONOMY_CONFIG.moons.integrityRecoveryPerSec * dt);
      ms.militia = Math.min(maxMilitia, ms.militia + ECONOMY_CONFIG.moons.militiaRecoveryPerSec * dt);
    }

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
    const fleetByFaction: Record<FactionId, StrategicFleet | undefined> = {
      thanaric: state.fleets.find((f) => f.faction === 'thanaric' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
      vanati: state.fleets.find((f) => f.faction === 'vanati' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
      xyntaria: state.fleets.find((f) => f.faction === 'xyntaria' && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0),
    };

    const presentFactions = FACTION_IDS.filter((f) => {
      const hasStatic = sec.owner === f && (sec.hasBase || sec.structures.includes('defense_station'));
      return Boolean(fleetByFaction[f]) || hasStatic;
    });

    if (presentFactions.length >= 2) {
      if (presentFactions.includes(state.playerFaction)) {
        const enemyFac =
          presentFactions.find((f) => f !== state.playerFaction && Boolean(fleetByFaction[f])) ??
          presentFactions.find((f) => f !== state.playerFaction)!;
        state.pendingBattleSectorId = secDef.id;
        state.pendingBattleKind = 'sector';
        state.pendingBattleEnemyFaction = enemyFac;
        state.pendingBattleName = secDef.name;
        return { autoSaved: false };
      }

      // AI-vs-AI conflict in this sector: resolve via power-weighted attrition
      const powerForSide = (f: FactionId) => {
        const fl = fleetByFaction[f];
        const fPow = fl ? fleetPowerCalc(fl) : 0;
        const defBonus =
          sec.owner === f
            ? (sec.hasBase ? 135 * sec.baseHpRatio : 0) +
              sec.structures.filter((st) => st === 'defense_station').length * 42
            : 0;
        return Math.max(1, fPow + defBonus);
      };
      const sorted = [...presentFactions].sort((a, b) => powerForSide(b) - powerForSide(a));
      const winFac = sorted[0];
      const loseFac = sorted[1];
      const winPow = powerForSide(winFac);
      const losePow = powerForSide(loseFac);
      const lossFrac = Math.min(0.68, (losePow / winPow) * 0.52);

      const winFleet = fleetByFaction[winFac];
      if (winFleet && winFleet.ships.length > 0) {
        const keep = Math.max(1, Math.round(winFleet.ships.length * (1 - lossFrac)));
        winFleet.ships = winFleet.ships.slice(0, keep).map((s) => ({
          ...s,
          hullRatio: Math.max(0.28, s.hullRatio * (1 - lossFrac * 0.45)),
          armorRatio: Math.max(0.18, s.armorRatio * (1 - lossFrac * 0.55)),
        }));
      }
      const loseFleet = fleetByFaction[loseFac];
      if (loseFleet) {
        state.fleets = state.fleets.filter((f) => f.id !== loseFleet.id);
      }
      if (sec.owner === loseFac) {
        sec.structures = sec.structures.filter((st) => st !== 'defense_station');
        if (sec.hasBase) {
          sec.baseHpRatio = Math.max(0, sec.baseHpRatio - 0.35);
          if (sec.baseHpRatio <= 0.05) {
            sec.hasBase = false;
            sec.baseUnitId = null;
            sec.owner = winFac;
            transferPlanetMoons(state, secDef.id, winFac);
          }
        }
      }
      continue;
    }

    const solo: FactionId | null = FACTION_IDS.find((f) => Boolean(fleetByFaction[f])) ?? null;
    const soloFleet = solo ? fleetByFaction[solo] : undefined;

    // NEUTRAL PLANETS: brief hold capture, NO siege
    if (sec.owner === null) {
      sec.isBesieged = false;
      sec.siegeProgress = 0;
      sec.siegeFaction = null;
      const cap = stepSectorCapture(
        sec.captureProgress,
        sec.capturingFaction,
        sec.owner,
        solo,
        dt * (12 / Math.max(8, BATTLE_CONFIG.siege.neutralCaptureTime))
      );
      sec.captureProgress = cap.progress;
      sec.capturingFaction = cap.capturingFaction;
      if (cap.captured && cap.owner) {
        sec.owner = cap.owner;
        sec.structures = [];
        sec.exploredBy[cap.owner] = true;
        for (const nb of secDef.neighbors) state.sectors[nb].exploredBy[cap.owner] = true;
        transferPlanetMoons(state, secDef.id, cap.owner);
      }
      continue;
    }

    // HOSTILE PLANETS: require a planetary siege (2-6 min map time; heavy warships speed it up)
    if (solo && solo !== sec.owner && soloFleet) {
      const wasBesieged = Boolean(sec.isBesieged);
      sec.isBesieged = true;
      sec.siegeFaction = solo;
      sec.siegeDurationSec = computeSiegeDurationSec(sec);
      if (!wasBesieged && sec.owner === state.playerFaction) {
        pushAlert(state, 'siege_started', `${secDef.name} is under planetary siege!`, {
          sectorId: secDef.id,
          ttl: 18,
        });
        audio.playSiegeAlarm();
      }
      const speedMult = computeFleetSiegeSpeedMult(soloFleet.ships);
      const rate = (100 / Math.max(60, sec.siegeDurationSec)) * speedMult;
      sec.siegeProgress = Math.min(100, (sec.siegeProgress ?? 0) + rate * dt);
      sec.captureProgress = sec.siegeProgress;
      sec.capturingFaction = solo;

      if (sec.siegeProgress >= 100) {
        const oldOwner = sec.owner;
        sec.owner = solo;
        sec.structures = [];
        sec.hasBase = false;
        sec.baseUnitId = null;
        sec.isBesieged = false;
        sec.siegeProgress = 0;
        sec.siegeFaction = null;
        sec.captureProgress = 0;
        sec.capturingFaction = null;
        sec.exploredBy[solo] = true;
        for (const nb of secDef.neighbors) state.sectors[nb].exploredBy[solo] = true;
        transferPlanetMoons(state, secDef.id, solo);
        pushAlert(
          state,
          'info',
          `${secDef.name} fell to siege (${oldOwner === state.playerFaction ? 'Lost' : 'Captured'})!`,
          { sectorId: secDef.id, ttl: 12 }
        );
      }
    } else {
      // Attacker left or defeated — siege slowly recovers
      if (sec.isBesieged && sec.owner === state.playerFaction) {
        pushAlert(state, 'siege_relieved', `Siege of ${secDef.name} broken!`, {
          sectorId: secDef.id,
          ttl: 10,
        });
      }
      sec.isBesieged = false;
      if ((sec.siegeProgress ?? 0) > 0) {
        sec.siegeProgress = Math.max(0, (sec.siegeProgress ?? 0) - BATTLE_CONFIG.siege.recoveryRatePerSec * dt);
        sec.captureProgress = sec.siegeProgress;
        if (sec.siegeProgress <= 0) {
          sec.siegeFaction = null;
          sec.capturingFaction = null;
        }
      } else {
        sec.captureProgress = 0;
        sec.capturingFaction = null;
      }
    }
  }

  state.winner = checkCampaignWinner(state);

  if (Date.now() - state.autosaveTimestamp > 6000) {
    saveCampaignToStorage(state);
    return { autoSaved: true };
  }
  return { autoSaved: false };
}

export function buildBattleForSector(state: CampaignState, sectorId: string): BattleSimulation {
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

  const playerFleetHere = state.fleets.find(
    (f) => f.faction === playerFaction && f.sectorId === sectorId && !f.movingToSectorId
  );
  const playerAdmIds = playerFleetHere ? getFleetAdmiralIds(playerFleetHere) : [];
  const enemyAdmIds = enemyFleetHere ? getFleetAdmiralIds(enemyFleetHere) : [];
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
  });
  sim.credits[playerFaction] = state.credits[playerFaction];
  sim.credits[enemyFaction] = state.credits[enemyFaction];

  const spawnFleet = (faction: FactionId, sideX: number, dir: 1 | -1) => {
    if (sec.owner === faction && sec.hasBase && sec.baseUnitId) {
      sim.spawnShip(sec.baseUnitId, faction, sideX - dir * 520, WORLD_H / 2, dir === 1 ? 0 : Math.PI, {
        hullRatio: sec.baseHpRatio,
      });
    }
    if (sec.owner === faction) {
      const defCount = sec.structures.filter((s) => s === 'defense_station').length;
      const stationUnitId =
        faction === 'thanaric'
          ? 'defense_station_thanaric'
          : faction === 'xyntaria'
            ? 'defense_station_xyntaria'
            : 'defense_station_vanati';
      for (let i = 0; i < defCount; i++) {
        sim.spawnShip(
          stationUnitId,
          faction,
          sideX - dir * 200,
          WORLD_H / 2 + (i - (defCount - 1) / 2) * 380,
          dir === 1 ? 0 : Math.PI
        );
      }
    }
    const fleet = state.fleets.find((f) => f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId);
    if (!fleet) return;
    const cmdShips = fleet.ships.filter((sc) => Boolean(UNITS[sc.unitId]?.isCommandShip));
    const lineShips = fleet.ships.filter((sc) => !UNITS[sc.unitId]?.isCommandShip);

    // Command Ships default to backline behind main line formation
    cmdShips.forEach((sc, cIdx) => {
      const sx = sideX - dir * 320;
      const sy = WORLD_H / 2 + (cIdx - (cmdShips.length - 1) / 2) * 260;
      sim.spawnShip(sc.unitId, faction, sx, sy, dir === 1 ? 0 : Math.PI, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
        admiralId: sc.admiralId ?? getFleetAdmiralIds(fleet)[cIdx] ?? null,
      });
    });

    lineShips.forEach((sc, idx) => {
      const def = UNITS[sc.unitId];
      if (!def) return;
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
          ? ['vigil', 'bastion', 'halberd', 'centurion', 'vindicator']
          : fac === 'xyntaria'
            ? ['swift', 'sentry', 'watcher', 'concrete', 'concord']
            : ['vector', 'eclipse', 'crescendo', 'aegis', 'alpha'];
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

    cmdShips.forEach((sc, cIdx) => {
      const sx = sideX - dir * 320;
      const sy = WORLD_H / 2 + (cIdx - (cmdShips.length - 1) / 2) * 260;
      sim.spawnShip(sc.unitId, faction, sx, sy, dir === 1 ? 0 : Math.PI, {
        campaignShipId: sc.id,
        hullRatio: sc.hullRatio,
        armorRatio: sc.armorRatio,
        shieldRatio: sc.shieldRatio,
        subsystemEngine: sc.subsystemEngine,
        subsystemWeapon: sc.subsystemWeapon,
        admiralId: sc.admiralId ?? getFleetAdmiralIds(fleet)[cIdx] ?? null,
      });
    });

    lineShips.forEach((sc, idx) => {
      const def = UNITS[sc.unitId];
      if (!def) return;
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

export function applyBattleResultToCampaign(state: CampaignState, sectorId: string, summary: BattleSummary): void {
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
      });
      mergeFleetsInSector(state, playerFaction, pReturnSec);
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
      mergeFleetsInSector(state, enemyFaction, eReturnSec);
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

  const oldPlayerFleet = state.fleets.find(
    (f) => f.sectorId === sectorId && !f.movingToSectorId && f.faction === playerFaction
  );
  const oldEnemyFleet = state.fleets.find(
    (f) => f.sectorId === sectorId && !f.movingToSectorId && f.faction === enemyFaction
  );
  const pOldAdmIds = oldPlayerFleet ? getFleetAdmiralIds(oldPlayerFleet) : [];
  const eOldAdmIds = oldEnemyFleet ? getFleetAdmiralIds(oldEnemyFleet) : [];

  state.fleets = state.fleets.filter(
    (f) => !(f.sectorId === sectorId && !f.movingToSectorId && (f.faction === playerFaction || f.faction === enemyFaction))
  );

  const pSurvAdms = resolveSurvivingAdmirals(playerFaction, pOldAdmIds, summary.survivingPlayerShips);
  const eSurvAdms = resolveSurvivingAdmirals(enemyFaction, eOldAdmIds, summary.survivingEnemyShips);

  if (summary.survivingPlayerShips.length > 0) {
    state.fleets.push({
      id: uid('flt_p'),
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
    });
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
