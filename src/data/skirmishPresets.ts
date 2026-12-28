import { FACTIONS } from './factions';
import type { FactionId, ShipClass, UnitDef } from './types';
import { getFactionUnits, UNITS } from './units';

export interface SkirmishFleetEntry {
  unitId: string;
  count: number;
}

export type CustomSkirmishFleets = Record<FactionId, SkirmishFleetEntry[]>;

export type SkirmishPresetId = 'balanced' | 'capital_duel' | 'swarm' | 'clear';

export const MAX_COUNT_PER_UNIT = 10;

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

export interface SkirmishSlotConfig {
  id: string;
  label: string;
  isPlayer: boolean;
  faction: FactionId;
  avatarId: string;
  preset: SkirmishPresetId;
  fleet: SkirmishFleetEntry[];
}

export interface MultiSkirmishConfig {
  teamSize: SkirmishTeamSize;
  allies: SkirmishSlotConfig[];
  enemies: SkirmishSlotConfig[];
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
};

export function getDefaultOpponentFaction(playerFaction: FactionId): FactionId {
  if (playerFaction === 'thanaric') return 'vanati';
  if (playerFaction === 'xyntaria') return 'thanaric';
  return 'thanaric';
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
    allies.push({
      id: `ally_${i}`,
      label: i === 0 ? 'You (Cmdr 1)' : `Allied AI ${i + 1}`,
      isPlayer: i === 0,
      faction: playerFaction,
      avatarId: i === 0 && playerAvatar ? playerAvatar : DEFAULT_ALLY_AVATARS[playerFaction][i % 6],
      preset: allyPreset,
      fleet: buildSkirmishPreset(playerFaction, allyPreset),
    });
    enemies.push({
      id: `enemy_${i}`,
      label: i === 0 ? 'Enemy Cmdr 1' : `Enemy AI ${i + 1}`,
      isPlayer: false,
      faction: enemyFaction,
      avatarId: i === 0 && enemyAvatar ? enemyAvatar : DEFAULT_ALLY_AVATARS[enemyFaction][i % 6],
      preset: enemyPreset,
      fleet: buildSkirmishPreset(enemyFaction, enemyPreset),
    });
  }
  return { teamSize, allies, enemies };
}

export function resizeMultiSkirmishConfig(
  prev: MultiSkirmishConfig,
  nextSize: SkirmishTeamSize,
  playerFaction: FactionId,
  enemyFactionOverride?: FactionId,
): MultiSkirmishConfig {
  const enemyFaction: FactionId = enemyFactionOverride ?? prev.enemies[0]?.faction ?? getDefaultOpponentFaction(playerFaction);
  const fresh = createDefaultMultiSkirmishConfig(playerFaction, nextSize, undefined, undefined, enemyFaction);
  const allies = fresh.allies.map((slot, i) =>
    prev.allies[i]
      ? {
          ...prev.allies[i],
          isPlayer: i === 0,
          faction: playerFaction,
          label: i === 0 ? 'You (Cmdr 1)' : `Allied AI ${i + 1}`,
        }
      : slot,
  );
  const enemies = fresh.enemies.map((slot, i) =>
    prev.enemies[i]
      ? {
          ...prev.enemies[i],
          faction: enemyFaction,
          label: i === 0 ? 'Enemy Cmdr 1' : `Enemy AI ${i + 1}`,
          fleet: prev.enemies[i].faction === enemyFaction ? prev.enemies[i].fleet : buildSkirmishPreset(enemyFaction, prev.enemies[i].preset),
          avatarId: prev.enemies[i].faction === enemyFaction ? prev.enemies[i].avatarId : DEFAULT_ALLY_AVATARS[enemyFaction][i % 6],
        }
      : slot,
  );
  return { teamSize: nextSize, allies, enemies };
}

