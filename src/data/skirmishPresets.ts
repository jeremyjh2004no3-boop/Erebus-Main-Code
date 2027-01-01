import { FACTIONS } from './factions';
import { PORTRAITS, type PortraitRole } from './portraits';
import type { FactionId, ShipClass, UnitDef } from './types';
import { getFactionUnits, UNITS } from './units';

export const SKIRMISH_ADMIRAL_TIERS: PortraitRole[] = ['soldier', 'pilot', 'admin', 'command', 'gov'];

export function getDefaultTierAdmirals(faction: FactionId, index = 0): Record<PortraitRole, string> {
  const out = {} as Record<PortraitRole, string>;
  for (const role of SKIRMISH_ADMIRAL_TIERS) {
    const matches = PORTRAITS.filter((p) => p.faction === faction && p.role === role);
    out[role] = matches[index % Math.max(1, matches.length)]?.id ?? `${faction}_${role}_0`;
  }
  return out;
}

export function getSlotAdmiralIds(
  slot: Pick<SkirmishSlotConfig, 'faction' | 'avatarId' | 'tierAdmirals'>,
  index = 0,
): string[] {
  const defaults = getDefaultTierAdmirals(slot.faction, index);
  const picked = slot.tierAdmirals;
  const ids: string[] = [];
  for (const role of SKIRMISH_ADMIRAL_TIERS) {
    const candidate = picked?.[role] ?? defaults[role];
    if (candidate && !ids.includes(candidate)) ids.push(candidate);
  }
  return ids;
}

export interface SkirmishFleetEntry {
  unitId: string;
  count: number;
}

export type CustomSkirmishFleets = Record<FactionId, SkirmishFleetEntry[]>;

export type SkirmishPresetId = 'balanced' | 'capital_duel' | 'swarm' | 'artillery' | 'spec_ops' | 'clear';

export const MAX_COUNT_PER_UNIT = 10;
export const MAX_LOADOUT_TYPES = 10;
export const DEFAULT_SKIRMISH_CREDITS = 2400;
export const SKIRMISH_CREDIT_OPTIONS = [750, 1500, 2400, 3600, 5000, 8000] as const;
export type DominationScoreLimit = 100 | 200 | 300 | 400 | 500;
export const DOMINATION_SCORE_OPTIONS: readonly DominationScoreLimit[] = [100, 200, 300, 400, 500] as const;
export const DEFAULT_DOMINATION_SCORE_LIMIT: DominationScoreLimit = 200;

export function normalizeDominationScoreLimit(raw?: number): DominationScoreLimit {
  if (raw === 100 || raw === 200 || raw === 300 || raw === 400 || raw === 500) return raw;
  return DEFAULT_DOMINATION_SCORE_LIMIT;
}

export function clampLoadout(unitIds: string[], faction: FactionId): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of unitIds) {
    if (out.length >= MAX_LOADOUT_TYPES) break;
    if (seen.has(id)) continue;
    const def = UNITS[id];
    if (!def || def.faction !== faction || def.shipClass === 'base' || def.shipClass === 'structure') continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function getSlotLoadout(slot: Pick<SkirmishSlotConfig, 'faction' | 'fleet' | 'loadout'>): string[] {
  const explicit = slot.loadout ? clampLoadout(slot.loadout, slot.faction) : [];
  if (explicit.length > 0) return explicit;
  const fromFleet = clampLoadout(slot.fleet.map((e) => e.unitId), slot.faction);
  if (fromFleet.length > 0) return fromFleet;
  return clampLoadout(
    getSkirmishRoster(slot.faction).map((u) => u.id),
    slot.faction,
  );
}

const CLASS_ORDER: Record<ShipClass, number> = {
  capital: 0,
  cruiser: 1,
  frigate: 2,
  corvette: 3,
  fighter: 4,
  interceptor: 5,
  bomber: 6,
  base: 7,
  structure: 8,
};

export function clampFleetCount(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_COUNT_PER_UNIT, Math.floor(n)));
}

/** Playable ship roster selectable in Skirmish Mode (excludes static orbital bases/structures). */
export function getSkirmishRoster(faction: FactionId): UnitDef[] {
  return getFactionUnits(faction, false)
    .filter((u) => u.shipClass !== 'base' && u.shipClass !== 'structure')
    .sort((a, b) => CLASS_ORDER[a.shipClass] - CLASS_ORDER[b.shipClass] || b.cost - a.cost);
}

export function fleetEntriesToMap(entries: SkirmishFleetEntry[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const e of entries) {
    if (!UNITS[e.unitId]) continue;
    map[e.unitId] = clampFleetCount((map[e.unitId] ?? 0) + e.count);
  }
  return map;
}

export function mapToFleetEntries(map: Record<string, number>): SkirmishFleetEntry[] {
  const out: SkirmishFleetEntry[] = [];
  for (const [unitId, rawCount] of Object.entries(map)) {
    const count = clampFleetCount(rawCount);
    if (count > 0 && UNITS[unitId]) {
      out.push({ unitId, count });
    }
  }
  return out;
}

export function getDefaultSkirmishFleet(faction: FactionId): SkirmishFleetEntry[] {
  return FACTIONS[faction].skirmishFleet.map((e) => ({ unitId: e.unitId, count: e.count }));
}

export function getDefaultCustomSkirmishFleets(): CustomSkirmishFleets {
  return {
    thanaric: getDefaultSkirmishFleet('thanaric'),
    vanati: getDefaultSkirmishFleet('vanati'),
    xyntaria: getDefaultSkirmishFleet('xyntaria'),
    dronos: getDefaultSkirmishFleet('dronos'),
    kurax: getDefaultSkirmishFleet('kurax'),
  };
}

export function buildSkirmishPreset(faction: FactionId, preset: SkirmishPresetId): SkirmishFleetEntry[] {
  if (preset === 'clear') return [];
  if (preset === 'balanced') return getDefaultSkirmishFleet(faction);

  const roster = getSkirmishRoster(faction);
  const byClass = (cls: ShipClass) => roster.filter((u) => u.shipClass === cls);

  if (preset === 'capital_duel') {
    const caps = byClass('capital');
    const cruisers = byClass('cruiser');
    const entries: SkirmishFleetEntry[] = [];
    if (caps[0]) entries.push({ unitId: caps[0].id, count: 1 });
    if (caps[1]) entries.push({ unitId: caps[1].id, count: 1 });
    if (caps[2]) entries.push({ unitId: caps[2].id, count: 1 });
    if (cruisers[0]) entries.push({ unitId: cruisers[0].id, count: 2 });
    return entries;
  }

  if (preset === 'artillery') {
    const caps = byClass('capital').sort((a, b) => b.sensorRange - a.sensorRange);
    const cruisers = byClass('cruiser').sort((a, b) => b.cost - a.cost);
    const frigates = byClass('frigate').sort((a, b) => b.cost - a.cost);
    const entries: SkirmishFleetEntry[] = [];
    if (caps[0]) entries.push({ unitId: caps[0].id, count: 1 });
    if (cruisers[0]) entries.push({ unitId: cruisers[0].id, count: 2 });
    if (cruisers[1]) entries.push({ unitId: cruisers[1].id, count: 1 });
    if (frigates[0]) entries.push({ unitId: frigates[0].id, count: 2 });
    return entries;
  }

  if (preset === 'spec_ops') {
    const stealth = roster.filter((u) => u.cloaked && u.shipClass !== 'capital');
    const frigates = byClass('frigate');
    const corvettes = byClass('corvette').sort((a, b) => b.speed - a.speed);
    const interceptors = byClass('interceptor');
    const bombers = byClass('bomber');
    const entries: SkirmishFleetEntry[] = [];
    if (stealth[0]) entries.push({ unitId: stealth[0].id, count: 2 });
    else if (frigates[0]) entries.push({ unitId: frigates[0].id, count: 2 });
    if (corvettes[0]) entries.push({ unitId: corvettes[0].id, count: 3 });
    if (corvettes[1]) entries.push({ unitId: corvettes[1].id, count: 2 });
    if (interceptors[0]) entries.push({ unitId: interceptors[0].id, count: 4 });
    if (bombers[0]) entries.push({ unitId: bombers[0].id, count: 3 });
    return entries;
  }

  // 'swarm' preset: agile cruisers, frigates, corvettes, and strike craft
  const entries: SkirmishFleetEntry[] = [];
  const cruisers = byClass('cruiser');
  const frigates = byClass('frigate');
  const corvettes = byClass('corvette');
  const fighters = byClass('fighter');
  const bombers = byClass('bomber');
  if (cruisers[0]) entries.push({ unitId: cruisers[0].id, count: 1 });
  if (frigates[0]) entries.push({ unitId: frigates[0].id, count: 3 });
  if (corvettes[0]) entries.push({ unitId: corvettes[0].id, count: 4 });
  if (fighters[0]) entries.push({ unitId: fighters[0].id, count: 4 });
  if (bombers[0]) entries.push({ unitId: bombers[0].id, count: 3 });
  return entries;
}

export interface FleetTotals {
  totalShips: number;
  capitalShips: number;
  starfighters: number;
  totalCost: number;
  totalSupply: number;
  threatScore: number;
}

export function computeSkirmishFleetTotals(entries: SkirmishFleetEntry[]): FleetTotals {
  let totalShips = 0;
  let capitalShips = 0;
  let starfighters = 0;
  let totalCost = 0;
  let totalSupply = 0;
  let threatScore = 0;
  for (const e of entries) {
    const def = UNITS[e.unitId];
    const count = clampFleetCount(e.count);
    if (!def || count <= 0) continue;
    totalShips += count;
    if (def.shipClass === 'capital') capitalShips += count;
    if (def.isStarfighter) starfighters += count;
    totalCost += def.cost * count;
    totalSupply += def.fleetSupply * count;
    threatScore += def.threatRating * count;
  }
  return { totalShips, capitalShips, starfighters, totalCost, totalSupply, threatScore };
}

export function sanitizeSkirmishFleet(
  faction: FactionId,
  entries: SkirmishFleetEntry[] | undefined,
): SkirmishFleetEntry[] {
  if (!entries) return getDefaultSkirmishFleet(faction);
  const out: SkirmishFleetEntry[] = [];
  for (const e of entries) {
    const def = UNITS[e.unitId];
    const count = clampFleetCount(e.count);
    if (!def || def.faction !== faction || def.shipClass === 'base' || def.shipClass === 'structure') continue;
    if (count > 0) out.push({ unitId: e.unitId, count });
  }
  return out;
}

export type SkirmishTeamSize = 1 | 2 | 3 | 4 | 5 | 6;
export type SkirmishMode = '1v1' | '2v2' | '1v1v1' | '1v1v1v1';

export interface SkirmishSlotConfig {
  id: string;
  label: string;
  isPlayer: boolean;
  faction: FactionId;
  avatarId: string;
  preset: SkirmishPresetId;
  fleet: SkirmishFleetEntry[];
  /** Up to 10 unique ship classes chosen for in-battle credit reinforcements. */
  loadout?: string[];
  /** 5 selected Admirals — 1 from each hierarchy tier (soldier, pilot, admin, command, gov). */
  tierAdmirals?: Record<PortraitRole, string>;
}

export interface MultiSkirmishConfig {
  teamSize: SkirmishTeamSize;
  mode?: SkirmishMode;
  allies: SkirmishSlotConfig[];
  enemies: SkirmishSlotConfig[];
  /** True for 1v1v1 free-for-all Skirmish featuring 3 distinct factions simultaneously. */
  isThreeWay?: boolean;
  /** True for 1v1v1v1 free-for-all Skirmish featuring all 4 distinct factions simultaneously. */
  isFourWay?: boolean;
  /** Third AI-controlled rival faction slot used in 1v1v1 and 1v1v1v1. */
  thirdFactionSlot?: SkirmishSlotConfig;
  /** Fourth AI-controlled rival faction slot used in 1v1v1v1. */
  fourthFactionSlot?: SkirmishSlotConfig;
  /** Credits awarded to each faction at battle start for reinforcement warp-ins. */
  startingCredits?: number;
  /** Toggle for the central capture zones (Domination mode) in Skirmish mode. */
  captureZonesEnabled?: boolean;
  /** Target score limit (100/200/300/400/500) when Domination capture zones are active. */
  dominationScoreLimit?: DominationScoreLimit;
}

const DEFAULT_ALLY_AVATARS: Record<FactionId, string[]> = {
  thanaric: [
    'thanaric_command_0',
    'thanaric_command_1',
    'thanaric_command_2',
    'thanaric_command_3',
    'thanaric_command_4',
    'thanaric_command_5',
  ],
  vanati: [
    'vanati_command_2',
    'vanati_command_0',
    'vanati_command_1',
    'vanati_command_3',
    'vanati_command_4',
    'vanati_command_5',
  ],
  xyntaria: [
    'xyntaria_command_0',
    'xyntaria_command_1',
    'xyntaria_command_2',
    'xyntaria_command_3',
    'xyntaria_command_4',
    'xyntaria_command_5',
  ],
  dronos: [
    'dronos_command_0',
    'dronos_command_1',
    'dronos_command_2',
    'dronos_command_3',
    'dronos_command_4',
    'dronos_command_5',
  ],
  kurax: [
    'kurax_command_0',
    'kurax_command_1',
    'kurax_command_2',
    'kurax_command_3',
    'kurax_command_4',
    'kurax_command_5',
  ],
};

export function getDefaultOpponentFaction(playerFaction: FactionId): FactionId {
  if (playerFaction === 'thanaric') return 'vanati';
  if (playerFaction === 'xyntaria') return 'thanaric';
  if (playerFaction === 'dronos') return 'xyntaria';
  if (playerFaction === 'kurax') return 'thanaric';
  return 'thanaric';
}

export function getRemainingFactions(exclude: FactionId[]): FactionId[] {
  const all: FactionId[] = ['thanaric', 'xyntaria', 'vanati', 'dronos'];
  return all.filter((f) => !exclude.includes(f));
}

export function getThirdFaction(a: FactionId, b: FactionId): FactionId {
  return getRemainingFactions([a, b])[0] ?? 'dronos';
}

export function getFourthFaction(a: FactionId, b: FactionId, c: FactionId): FactionId {
  return getRemainingFactions([a, b, c])[0] ?? 'dronos';
}

export function resolveSkirmishMode(config: MultiSkirmishConfig): SkirmishMode {
  if (config.mode) return config.mode;
  if (config.isFourWay) return '1v1v1v1';
  if (config.isThreeWay) return '1v1v1';
  if (config.teamSize === 2) return '2v2';
  return '1v1';
}

export function createDefaultThirdFactionSlot(
  faction: FactionId,
  preset: SkirmishPresetId = 'balanced',
): SkirmishSlotConfig {
  const fleet = buildSkirmishPreset(faction, preset);
  return {
    id: 'third_0',
    label: 'Rival AI 2',
    isPlayer: false,
    faction,
    avatarId: DEFAULT_ALLY_AVATARS[faction][0],
    preset,
    fleet,
    loadout: clampLoadout(fleet.map((e) => e.unitId), faction),
    tierAdmirals: getDefaultTierAdmirals(faction, 0),
  };
}

export function createDefaultFourthFactionSlot(
  faction: FactionId,
  preset: SkirmishPresetId = 'balanced',
): SkirmishSlotConfig {
  const fleet = buildSkirmishPreset(faction, preset);
  return {
    id: 'fourth_0',
    label: 'Rival AI 3',
    isPlayer: false,
    faction,
    avatarId: DEFAULT_ALLY_AVATARS[faction][0],
    preset,
    fleet,
    loadout: clampLoadout(fleet.map((e) => e.unitId), faction),
    tierAdmirals: getDefaultTierAdmirals(faction, 1),
  };
}

export function createDefaultMultiSkirmishConfig(
  playerFaction: FactionId,
  teamSize: SkirmishTeamSize = 1,
  playerAvatar?: string,
  enemyAvatar?: string,
  enemyFactionOverride?: FactionId,
): MultiSkirmishConfig {
  const enemyFaction: FactionId = enemyFactionOverride ?? getDefaultOpponentFaction(playerFaction);
  const defaultPresets: SkirmishPresetId[] = ['balanced', 'capital_duel', 'swarm', 'balanced', 'capital_duel', 'swarm'];
  const allies: SkirmishSlotConfig[] = [];
  const enemies: SkirmishSlotConfig[] = [];
  for (let i = 0; i < teamSize; i++) {
    const allyPreset = defaultPresets[i % defaultPresets.length];
    const enemyPreset = defaultPresets[i % defaultPresets.length];
    const allyFleet = buildSkirmishPreset(playerFaction, allyPreset);
    const enemyFleet = buildSkirmishPreset(enemyFaction, enemyPreset);
    allies.push({
      id: `ally_${i}`,
      label: i === 0 ? 'You (Cmdr 1)' : `Allied AI ${i + 1}`,
      isPlayer: i === 0,
      faction: playerFaction,
      avatarId: i === 0 && playerAvatar ? playerAvatar : DEFAULT_ALLY_AVATARS[playerFaction][i % 6],
      preset: allyPreset,
      fleet: allyFleet,
      loadout: clampLoadout(allyFleet.map((e) => e.unitId), playerFaction),
      tierAdmirals: getDefaultTierAdmirals(playerFaction, i),
    });
    enemies.push({
      id: `enemy_${i}`,
      label: i === 0 ? 'Enemy Cmdr 1' : `Enemy AI ${i + 1}`,
      isPlayer: false,
      faction: enemyFaction,
      avatarId: i === 0 && enemyAvatar ? enemyAvatar : DEFAULT_ALLY_AVATARS[enemyFaction][i % 6],
      preset: enemyPreset,
      fleet: enemyFleet,
      loadout: clampLoadout(enemyFleet.map((e) => e.unitId), enemyFaction),
      tierAdmirals: getDefaultTierAdmirals(enemyFaction, i),
    });
  }
  return {
    teamSize,
    allies,
    enemies,
    startingCredits: DEFAULT_SKIRMISH_CREDITS,
    captureZonesEnabled: true,
    dominationScoreLimit: DEFAULT_DOMINATION_SCORE_LIMIT,
  };
}

export function resizeMultiSkirmishConfig(
  prev: MultiSkirmishConfig,
  nextSize: SkirmishTeamSize,
  playerFaction: FactionId,
  enemyFactionOverride?: FactionId,
  isThreeWayOverride?: boolean,
  modeOverride?: SkirmishMode,
): MultiSkirmishConfig {
  const rawEnemy = enemyFactionOverride ?? prev.enemies[0]?.faction ?? getDefaultOpponentFaction(playerFaction);
  const enemyFaction: FactionId = rawEnemy === playerFaction ? getDefaultOpponentFaction(playerFaction) : rawEnemy;

  let mode: SkirmishMode;
  if (modeOverride) {
    mode = modeOverride;
  } else if (isThreeWayOverride !== undefined) {
    mode = isThreeWayOverride ? '1v1v1' : nextSize === 2 ? '2v2' : '1v1';
  } else {
    mode = resolveSkirmishMode(prev);
    if (nextSize === 2 && mode === '1v1') mode = '2v2';
  }

  const isThreeWay = mode === '1v1v1';
  const isFourWay = mode === '1v1v1v1';
  const effectiveSize: SkirmishTeamSize = isThreeWay || isFourWay ? 1 : mode === '2v2' ? 2 : nextSize;
  const fresh = createDefaultMultiSkirmishConfig(playerFaction, effectiveSize, undefined, undefined, enemyFaction);

  // In 2v2 mode, assign all 4 DISTINCT factions across the two alliances:
  // allies[0] = playerFaction, enemies[0] = enemyFaction,
  // allies[1] = remaining[0], enemies[1] = remaining[1].
  const remainingFor2v2 = getRemainingFactions([playerFaction, enemyFaction]);
  const desiredAllyFaction = (i: number): FactionId => {
    if (mode === '2v2' && i === 1) {
      const prevFac = prev.allies[1]?.faction;
      if (prevFac && prevFac !== playerFaction && prevFac !== enemyFaction) return prevFac;
      return remainingFor2v2[0] ?? 'xyntaria';
    }
    return playerFaction;
  };
  const desiredEnemyFaction = (i: number, takenAlly1?: FactionId): FactionId => {
    if (mode === '2v2' && i === 1) {
      const pool = getRemainingFactions([playerFaction, enemyFaction, ...(takenAlly1 ? [takenAlly1] : [])]);
      const prevFac = prev.enemies[1]?.faction;
      if (prevFac && pool.includes(prevFac)) return prevFac;
      return pool[0] ?? 'dronos';
    }
    return enemyFaction;
  };

  const ally1Fac = mode === '2v2' ? desiredAllyFaction(1) : undefined;
  const allies = fresh.allies.map((slot, i) => {
    const fac = i === 0 ? playerFaction : desiredAllyFaction(i);
    const p = prev.allies[i];
    if (!p) {
      const fleet = buildSkirmishPreset(fac, slot.preset);
      return {
        ...slot,
        faction: fac,
        avatarId: DEFAULT_ALLY_AVATARS[fac][i % 6],
        fleet,
        loadout: clampLoadout(fleet.map((e) => e.unitId), fac),
        tierAdmirals: getDefaultTierAdmirals(fac, i),
        label: i === 0 ? 'You (Cmdr 1)' : `Ally (${FACTIONS[fac].shortName})`,
      };
    }
    const sameFac = p.faction === fac;
    const fleet = sameFac ? p.fleet : buildSkirmishPreset(fac, p.preset);
    return {
      ...p,
      isPlayer: i === 0,
      faction: fac,
      label: i === 0 ? 'You (Cmdr 1)' : mode === '2v2' ? `Ally (${FACTIONS[fac].shortName})` : `Allied AI ${i + 1}`,
      fleet,
      loadout: clampLoadout(sameFac ? (p.loadout ?? fleet.map((e) => e.unitId)) : fleet.map((e) => e.unitId), fac),
      tierAdmirals: sameFac ? (p.tierAdmirals ?? getDefaultTierAdmirals(fac, i)) : getDefaultTierAdmirals(fac, i),
      avatarId: sameFac ? p.avatarId : DEFAULT_ALLY_AVATARS[fac][i % 6],
    };
  });

  const enemies = fresh.enemies.map((slot, i) => {
    const fac = i === 0 ? enemyFaction : desiredEnemyFaction(i, ally1Fac);
    const p = prev.enemies[i];
    if (!p) {
      const fleet = buildSkirmishPreset(fac, slot.preset);
      return {
        ...slot,
        faction: fac,
        avatarId: DEFAULT_ALLY_AVATARS[fac][i % 6],
        fleet,
        loadout: clampLoadout(fleet.map((e) => e.unitId), fac),
        tierAdmirals: getDefaultTierAdmirals(fac, i),
        label: i === 0 ? (isThreeWay || isFourWay ? 'Rival AI 1' : 'Enemy Cmdr 1') : `Enemy (${FACTIONS[fac].shortName})`,
      };
    }
    const sameFac = p.faction === fac;
    const fleet = sameFac ? p.fleet : buildSkirmishPreset(fac, p.preset);
    return {
      ...p,
      faction: fac,
      label: i === 0
        ? (isThreeWay || isFourWay ? 'Rival AI 1' : 'Enemy Cmdr 1')
        : mode === '2v2'
          ? `Enemy (${FACTIONS[fac].shortName})`
          : `Enemy AI ${i + 1}`,
      fleet,
      loadout: clampLoadout(sameFac ? (p.loadout ?? fleet.map((e) => e.unitId)) : fleet.map((e) => e.unitId), fac),
      tierAdmirals: sameFac ? (p.tierAdmirals ?? getDefaultTierAdmirals(fac, i)) : getDefaultTierAdmirals(fac, i),
      avatarId: sameFac ? p.avatarId : DEFAULT_ALLY_AVATARS[fac][i % 6],
    };
  });

  const prevThirdFac = prev.thirdFactionSlot?.faction;
  const thirdFaction =
    prevThirdFac && prevThirdFac !== playerFaction && prevThirdFac !== enemyFaction
      ? prevThirdFac
      : getThirdFaction(playerFaction, enemyFaction);
  const thirdFactionSlot = isThreeWay || isFourWay
    ? prev.thirdFactionSlot && prev.thirdFactionSlot.faction === thirdFaction
      ? {
          ...prev.thirdFactionSlot,
          label: 'Rival AI 2',
          loadout: clampLoadout(
            prev.thirdFactionSlot.loadout ?? prev.thirdFactionSlot.fleet.map((e) => e.unitId),
            thirdFaction,
          ),
          tierAdmirals: prev.thirdFactionSlot.tierAdmirals ?? getDefaultTierAdmirals(thirdFaction, 0),
        }
      : createDefaultThirdFactionSlot(thirdFaction, prev.thirdFactionSlot?.preset ?? 'balanced')
    : prev.thirdFactionSlot;

  const fourthFaction = getFourthFaction(playerFaction, enemyFaction, thirdFaction);
  const fourthFactionSlot = isFourWay
    ? prev.fourthFactionSlot && prev.fourthFactionSlot.faction === fourthFaction
      ? {
          ...prev.fourthFactionSlot,
          label: 'Rival AI 3',
          loadout: clampLoadout(
            prev.fourthFactionSlot.loadout ?? prev.fourthFactionSlot.fleet.map((e) => e.unitId),
            fourthFaction,
          ),
          tierAdmirals: prev.fourthFactionSlot.tierAdmirals ?? getDefaultTierAdmirals(fourthFaction, 1),
        }
      : createDefaultFourthFactionSlot(fourthFaction, prev.fourthFactionSlot?.preset ?? 'balanced')
    : prev.fourthFactionSlot;

  return {
    teamSize: effectiveSize,
    mode,
    allies,
    enemies,
    isThreeWay,
    isFourWay,
    thirdFactionSlot,
    fourthFactionSlot,
    startingCredits: prev.startingCredits ?? DEFAULT_SKIRMISH_CREDITS,
    captureZonesEnabled: prev.captureZonesEnabled ?? true,
    dominationScoreLimit: normalizeDominationScoreLimit(prev.dominationScoreLimit),
  };
}

