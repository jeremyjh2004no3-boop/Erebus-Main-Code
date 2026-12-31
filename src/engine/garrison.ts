import type { FactionId } from '../data/types';

/** Maximum upgrade tier for planetary Defense Stations. */
export const MAX_DEFENSE_STATION_LEVEL = 5;

/** Allowed active-warships-per-side battle size presets. */
export const BATTLE_SIZE_OPTIONS = [10, 20, 40, 80, 100] as const;
export type BattleSizeOption = (typeof BATTLE_SIZE_OPTIONS)[number];
export const DEFAULT_BATTLE_SIZE: BattleSizeOption = 20;

export function sanitizeBattleSize(raw: unknown): BattleSizeOption {
  if (raw === 10 || raw === 20 || raw === 40 || raw === 80 || raw === 100) return raw;
  return DEFAULT_BATTLE_SIZE;
}

/**
 * Single-button speed cycle sequence requested for both Galaxy View and Battle HUD:
 * 1x -> 2x -> 4x -> 8x -> 16x -> 0.5x -> 1x
 */
export const SPEED_CYCLE_ORDER: readonly number[] = [1, 2, 4, 8, 16, 0.5];

export function getNextCycleSpeed(currentSpeed: number): number {
  const idx = SPEED_CYCLE_ORDER.findIndex((s) => Math.abs(s - currentSpeed) < 0.01);
  if (idx === -1) return 1;
  return SPEED_CYCLE_ORDER[(idx + 1) % SPEED_CYCLE_ORDER.length];
}

export function formatSpeedLabel(speed: number): string {
  return `${speed === 0.5 ? '0.5' : Math.round(speed)}x`;
}

/**
 * Upgrade cost to advance a Defense Station from (nextLevel - 1) to nextLevel (2..5).
 */
export function getDefenseStationUpgradeCost(nextLevel: number): { credits: number; alloys: number } {
  const clamped = Math.max(2, Math.min(MAX_DEFENSE_STATION_LEVEL, Math.floor(nextLevel)));
  switch (clamped) {
    case 2:
      return { credits: 140, alloys: 45 };
    case 3:
      return { credits: 240, alloys: 85 };
    case 4:
      return { credits: 380, alloys: 140 };
    case 5:
      return { credits: 560, alloys: 220 };
    default:
      return { credits: 140, alloys: 45 };
  }
}

/**
 * Returns the automatic garrison fleet unit IDs defending a planet based on
 * owning faction and Defense Station level (1..5). Level 0 yields no garrison.
 * Every unit ID matches an actual definition in src/data/units.ts,
 * src/data/xyntariaShips.ts, or src/data/dronosShips.ts.
 */
export function getDefenseStationGarrisonUnits(faction: FactionId, level: number): string[] {
  const lv = Math.max(0, Math.min(MAX_DEFENSE_STATION_LEVEL, Math.floor(level)));
  if (lv <= 0) return [];

  if (faction === 'thanaric') {
    const tiers: string[][] = [
      // Lv 1: patrol screen
      ['aquilus', 'sentinel'],
      // Lv 2: reinforced picket
      ['aquilus', 'sentinel', 'hound', 'vindicator'],
      // Lv 3: escort division
      ['aquilus', 'aquilus', 'sentinel', 'vindicator', 'lancer', 'aegis'],
      // Lv 4: sector bastion group
      ['aquilus', 'aquilus', 'vindicator', 'lancer', 'aegis', 'praetor', 'legatus'],
      // Lv 5: fortress armada
      ['aquilus', 'aquilus', 'vindicator', 'aegis', 'praetor', 'legatus', 'mars', 'victrix'],
    ];
    return [...tiers[lv - 1]];
  }

  if (faction === 'xyntaria') {
    const tiers: string[][] = [
      // Lv 1
      ['talon', 'sentry'],
      // Lv 2
      ['talon', 'sentry', 'spear', 'hawk'],
      // Lv 3
      ['talon', 'talon', 'sentry', 'hawk', 'swift', 'watcher'],
      // Lv 4
      ['talon', 'talon', 'hawk', 'watcher', 'concrete', 'providence', 'tempest'],
      // Lv 5
      ['talon', 'talon', 'watcher', 'concrete', 'providence', 'tempest', 'concord', 'atlas'],
    ];
    return [...tiers[lv - 1]];
  }

  if (faction === 'dronos') {
    const tiers: string[][] = [
      // Lv 1
      ['ftr_01_scythe', 'crv_03_sentry'],
      // Lv 2
      ['ftr_01_scythe', 'crv_03_sentry', 'crv_04_striker', 'frg_05_lance'],
      // Lv 3
      ['ftr_01_scythe', 'bmb_02_torrent', 'crv_03_sentry', 'frg_05_lance', 'frg_09_volley', 'dst_14_railgun'],
      // Lv 4
      ['ftr_01_scythe', 'bmb_02_torrent', 'frg_05_lance', 'frg_09_volley', 'dst_11_barrage', 'dst_14_railgun', 'crs_16_broadside'],
      // Lv 5
      ['ftr_01_scythe', 'bmb_02_torrent', 'frg_05_lance', 'dst_14_railgun', 'crs_16_broadside', 'crs_19_siege', 'bcr_21_canoneer'],
    ];
    return [...tiers[lv - 1]];
  }

  // vanati
  const tiers: string[][] = [
    // Lv 1
    ['wasp', 'lynx'],
    // Lv 2
    ['wasp', 'lynx', 'hornet', 'ghost'],
    // Lv 3
    ['wasp', 'wasp', 'lynx', 'hornet', 'ghost', 'striker'],
    // Lv 4
    ['wasp', 'wasp', 'hornet', 'ghost', 'striker', 'falk', 'bastion'],
    // Lv 5
    ['wasp', 'wasp', 'ghost', 'striker', 'falk', 'bastion', 'defiler', 'yongsa'],
  ];
  return [...tiers[lv - 1]];
}

export function getDefenseStationGarrisonLabel(level: number): string {
  const lv = Math.max(0, Math.min(MAX_DEFENSE_STATION_LEVEL, Math.floor(level)));
  switch (lv) {
    case 1:
      return 'Patrol Picket';
    case 2:
      return 'Sector Guard';
    case 3:
      return 'Escort Division';
    case 4:
      return 'Bastion Flotilla';
    case 5:
      return 'Citadel Armada';
    default:
      return 'No Garrison';
  }
}

export function getDefenseStationGarrisonSummary(faction: FactionId, level: number): { unitId: string; count: number }[] {
  const units = getDefenseStationGarrisonUnits(faction, level);
  const map = new Map<string, number>();
  for (const unitId of units) {
    map.set(unitId, (map.get(unitId) ?? 0) + 1);
  }
  return Array.from(map.entries()).map(([unitId, count]) => ({ unitId, count }));
}
