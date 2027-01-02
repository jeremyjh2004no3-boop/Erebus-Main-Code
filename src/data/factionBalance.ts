import type { FactionId } from './types';

export interface FactionBalanceProfile {
  id: FactionId;
  /** Applied to unit credit cost (bases/command ships remain 0). */
  costMult: number;
  /** Applied to unit alloy cost in economyConfig. */
  alloyMult: number;
  /** Applied to per-second credit upkeep in economyConfig. */
  upkeepMult: number;
  /** Applied to fleet supply consumed (controls quantity per fleet cap). */
  supplyMult: number;
  /** Applied to unit base buildTime before faction shipyard speed bonus. */
  buildTimeMult: number;
  /** Applied to ship movement speed. */
  speedMult: number;
  /** Applied to ship turn rate. */
  turnRateMult: number;
  /** Applied to shields and shield regen rate (0 stays 0). */
  shieldMult: number;
  /** Applied to armor plating. */
  armorMult: number;
  /** Applied to hull points. */
  hullMult: number;
  /** Applied to visual & collision hull scale for non-starfighters. */
  sizeMult: number;
  /** Weapon damage multiplier for warships/bases/structures. */
  warshipDamageMult: number;
  /** Weapon damage multiplier for starfighters/interceptors/bombers. */
  starfighterDamageMult: number;
  /** Hangar rebuild timer multiplier (lower = faster replacements). */
  hangarRebuildTimeMult: number;
  /** Hangar rebuild cost multiplier. */
  hangarRebuildCostMult: number;
  /** Extra fighters per squadron for fleet carriers (hangars with squadronSize >= 3). */
  hangarSquadronBonus: number;
  /** Extra squadrons added to Vanati dedicated fleet carriers? (kept declarative). */
  carrierExtraSquadron: boolean;
}

/**
 * SINGLE SOURCE OF TRUTH FOR FACTION COMBAT & ECONOMY DOCTRINE BALANCE.
 *
 * - Thanaric: Big, bulky hulls with highest HP, firepower, cost, and supply; slowest speed.
 * - Xyntaria: Full versatility baseline — well-rounded across durability, speed, firepower, and cost.
 * - Vanati:   Starfighter & carrier specialist — lighter warship hulls/guns compensated by massive,
 *             rapid-rebuilding strike-craft swarms and agile mobility.
 * - Dronos:   Pure quantity — cheapest, fastest to build, quick-moving ships with low per-ship
 *             durability and modest individual firepower, winning through massed numbers.
 * - Kurax:    Extragalactic bio-horror — calcified basalt-bone armor and massive living hulls
 *             with lower shields, rapid growth/rebuild times, and devastating corrosive/rift weapons.
 */
export const FACTION_BALANCE: Record<FactionId, FactionBalanceProfile> = {
  thanaric: {
    id: 'thanaric',
    costMult: 1.15,
    alloyMult: 1.18,
    upkeepMult: 1.15,
    supplyMult: 1.15,
    buildTimeMult: 1.12,
    speedMult: 0.78,
    turnRateMult: 0.80,
    shieldMult: 1.12,
    armorMult: 1.38,
    hullMult: 1.34,
    sizeMult: 1.12,
    warshipDamageMult: 1.26,
    starfighterDamageMult: 1.05,
    hangarRebuildTimeMult: 1.12,
    hangarRebuildCostMult: 1.05,
    hangarSquadronBonus: 0,
    carrierExtraSquadron: false,
  },
  xyntaria: {
    id: 'xyntaria',
    costMult: 1.0,
    alloyMult: 1.0,
    upkeepMult: 1.0,
    supplyMult: 1.0,
    buildTimeMult: 1.0,
    speedMult: 1.0,
    turnRateMult: 1.0,
    shieldMult: 1.08,
    armorMult: 1.05,
    hullMult: 1.05,
    sizeMult: 1.0,
    warshipDamageMult: 1.10,
    starfighterDamageMult: 1.08,
    hangarRebuildTimeMult: 1.0,
    hangarRebuildCostMult: 1.0,
    hangarSquadronBonus: 0,
    carrierExtraSquadron: false,
  },
  vanati: {
    id: 'vanati',
    costMult: 0.96,
    alloyMult: 0.94,
    upkeepMult: 0.94,
    supplyMult: 0.95,
    buildTimeMult: 0.92,
    speedMult: 1.12,
    turnRateMult: 1.16,
    shieldMult: 1.06,
    armorMult: 0.84,
    hullMult: 0.88,
    sizeMult: 0.94,
    warshipDamageMult: 0.94,
    starfighterDamageMult: 1.34,
    hangarRebuildTimeMult: 0.62,
    hangarRebuildCostMult: 0.68,
    hangarSquadronBonus: 1,
    carrierExtraSquadron: true,
  },
  dronos: {
    id: 'dronos',
    costMult: 0.62,
    alloyMult: 0.60,
    upkeepMult: 0.60,
    supplyMult: 0.60,
    buildTimeMult: 0.68,
    speedMult: 1.24,
    turnRateMult: 1.22,
    shieldMult: 0.50,
    armorMult: 0.62,
    hullMult: 0.56,
    sizeMult: 0.88,
    warshipDamageMult: 0.78,
    starfighterDamageMult: 0.82,
    hangarRebuildTimeMult: 0.85,
    hangarRebuildCostMult: 0.78,
    hangarSquadronBonus: 0,
    carrierExtraSquadron: false,
  },
  kurax: {
    id: 'kurax',
    costMult: 1.06,
    alloyMult: 0.96,
    upkeepMult: 0.98,
    supplyMult: 1.0,
    buildTimeMult: 0.88,
    speedMult: 0.96,
    turnRateMult: 1.04,
    shieldMult: 0.94,
    armorMult: 1.24,
    hullMult: 1.22,
    sizeMult: 1.04,
    warshipDamageMult: 1.18,
    starfighterDamageMult: 1.18,
    hangarRebuildTimeMult: 0.74,
    hangarRebuildCostMult: 0.78,
    hangarSquadronBonus: 0,
    carrierExtraSquadron: false,
  },
};

export function getFactionWeaponDamageMult(faction: FactionId, isStarfighter: boolean): number {
  const p = FACTION_BALANCE[faction];
  return isStarfighter ? p.starfighterDamageMult : p.warshipDamageMult;
}
