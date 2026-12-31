import type { FactionId, ShipClass, UnitDef } from './types';
import { FACTION_BALANCE } from './factionBalance';

/**
 * SINGLE SOURCE OF TRUTH FOR ALL EREBUS CONFLICT ECONOMY NUMBERS.
 * Tweak balance here — campaign rules, UI panels, Economy Debug Panel, and AI all read from this file.
 */
export const ECONOMY_CONFIG = {
  /** All credit income (sectors, structures, moons) is multiplied by this factor. */
  creditIncomeMultiplier: 0.5,

  /** Starting stockpiles for both factions (exact same rules for player & AI). */
  startingCredits: 720,
  startingAlloys: 240,

  /** Passive Alloy extraction per second from owned sectors by richness. */
  sectorAlloyIncome: {
    low: 1.2,
    medium: 2.2,
    high: 3.8,
  } as Record<'low' | 'medium' | 'high', number>,

  /** Structure credit (pre-halving base overridden explicitly) & alloy yields. */
  structures: {
    defense_station: { credits: 280, alloys: 45, buildTime: 18, incomeCredits: 0, incomeAlloys: 0, fleetCapBonus: 0, sensorBonus: 140, prodSpeedBonus: 0, creditCapBonus: 300, alloyCapBonus: 150 },
    orbital_shipyard: { credits: 340, alloys: 85, buildTime: 24, incomeCredits: 0, incomeAlloys: 0, fleetCapBonus: 10, sensorBonus: 0, prodSpeedBonus: 0.25, creditCapBonus: 1000, alloyCapBonus: 400 },
    sensor_array: { credits: 200, alloys: 25, buildTime: 12, incomeCredits: 0, incomeAlloys: 0, fleetCapBonus: 0, sensorBonus: 340, prodSpeedBonus: 0, creditCapBonus: 200, alloyCapBonus: 100 },
    mining_station: { credits: 240, alloys: 30, buildTime: 16, incomeCredits: 14, incomeAlloys: 2.4, fleetCapBonus: 0, sensorBonus: 0, prodSpeedBonus: 0, creditCapBonus: 600, alloyCapBonus: 350 },
    storage_vault: { credits: 220, alloys: 40, buildTime: 14, incomeCredits: 2, incomeAlloys: 0.4, fleetCapBonus: 2, sensorBonus: 0, prodSpeedBonus: 0.05, creditCapBonus: 3200, alloyCapBonus: 1100 },
    military_academy: { credits: 260, alloys: 55, buildTime: 18, incomeCredits: 0, incomeAlloys: 0, fleetCapBonus: 5, sensorBonus: 0, prodSpeedBonus: 0, creditCapBonus: 400, alloyCapBonus: 200 },
    research_lab: { credits: 290, alloys: 50, buildTime: 20, incomeCredits: 3, incomeAlloys: 0, fleetCapBonus: 0, sensorBonus: 60, prodSpeedBonus: 0, creditCapBonus: 400, alloyCapBonus: 200, researchSpeedBonus: 0.2 },
    shield_generator: { credits: 320, alloys: 65, buildTime: 22, incomeCredits: 0, incomeAlloys: 0, fleetCapBonus: 0, sensorBonus: 120, prodSpeedBonus: 0, creditCapBonus: 300, alloyCapBonus: 200, orbitalShieldBonus: 0.25 },
    trade_hub: { credits: 250, alloys: 35, buildTime: 16, incomeCredits: 6, incomeAlloys: 0, fleetCapBonus: 0, sensorBonus: 0, prodSpeedBonus: 0, creditCapBonus: 600, alloyCapBonus: 150, tradeConvoyBonus: 0.35 },
    repair_bay: { credits: 300, alloys: 70, buildTime: 20, incomeCredits: 0, incomeAlloys: 0, fleetCapBonus: 3, sensorBonus: 0, prodSpeedBonus: 0.05, creditCapBonus: 300, alloyCapBonus: 450, repairBonus: 0.45 },
  },

  /** Storage cap baseline and per-planet expansion. */
  baseCreditCap: 2500,
  baseAlloyCap: 800,
  creditCapPerSector: 1200,
  alloyCapPerSector: 400,

  /** Fleet cap sources. */
  baseFleetCap: 20,
  fleetCapPerSector: 4,

  /** Ship cost multipliers applied to base UnitDef.cost. */
  costMultipliers: {
    capital: 2.5,
    cruiser: 1.5,
    frigate: 1.0,
    corvette: 1.0,
    fighter: 1.0,
    interceptor: 1.0,
    bomber: 1.0,
    base: 1.0,
    structure: 1.0,
  } as Record<ShipClass, number>,

  /** Base Alloy (Aluminum) cost required to construct each ship class. */
  alloyCostByClass: {
    capital: 195,
    cruiser: 68,
    frigate: 28,
    corvette: 15,
    fighter: 0,
    interceptor: 0,
    bomber: 0,
    base: 0,
    structure: 0,
  } as Record<ShipClass, number>,

  /** Direct Aluminum (Alloy) market exchange & pure-alloy military purchase options. */
  alloyActions: {
    sellSmallAmount: 50,
    sellSmallCredits: 150,
    sellBulkAmount: 150,
    sellBulkCredits: 480,
    buyAmount: 50,
    buyCreditCost: 200,
    fieldRepairCost: 60,
    fortifyBaseCost: 80,
    corvetteFabricateCost: 75,
  },

  /** Specific Alloy cost overrides for flagship dreadnoughts & carriers. */
  alloyCostOverrides: {
    imperator: 340,
    xeraphen: 260,
    aurelius: 220,
    alpha: 240,
    zanshin: 250,
    revered: 190,
    victrix: 185,
    mars: 160,
    yongsa: 155,
    defiler: 140,
    // New Vanati concept fleet ships
    meridian: 330,
    orion: 280,
    altair: 255,
    zephyr: 265,
    astra: 215,
    halcyon: 195,
    solaria: 120,
    cyrus: 105,
    // New Thanaric concept fleet ships
    voran: 350,
    skaar: 295,
    krell: 245,
    gorath: 230,
    tarkan: 260,
    thorax: 190,
    valk: 125,
    morgath: 115,
    // United Federation of Xyntaria capitals
    resolute: 230,
    sovereign: 295,
    vanguard: 215,
    atlas: 180,
    // Dronos Crusaders capitals & sole carrier
    bcr_21_canoneer: 225,
    bcr_22_furnace: 235,
    bcr_23_sniper: 245,
    bcr_24_blaster: 255,
    bcr_25_launcher: 270,
    bcr_26_foundry: 285,
    drn_27_swarm: 300,
    car_28_forge: 315,
    drn_29_colossus: 335,
    drn_30_monolith: 360,
  } as Record<string, number>,

  /** Per-second credit upkeep by ship class. */
  upkeepPerSecond: {
    capital: 4.8,
    cruiser: 1.9,
    frigate: 0.75,
    corvette: 0.35,
    fighter: 0,
    interceptor: 0,
    bomber: 0,
    base: 0,
    structure: 0,
  } as Record<ShipClass, number>,

  /** Capital ship construction constraints. */
  capitalBuildTimeMin: 60,
  capitalBuildTimeMax: 150,
  maxConcurrentCapitalsPerFacility: 1,

  /** Unit IDs subject to +25% escalating cost per extra unit owned/queued. */
  escalatingUnitIds: ['aurelius', 'imperator', 'alpha', 'revered', 'meridian', 'voran', 'zephyr', 'tarkan', 'resolute', 'sovereign', 'car_28_forge', 'drn_29_colossus', 'drn_30_monolith'] as readonly string[],
  escalatingStepMultiplier: 0.25,

  /** Fleet supply overrides to ensure capital ships consume substantially more cap. */
  supplyOverrides: {
    imperator: 14,
    xeraphen: 11,
    aurelius: 11,
    alpha: 11,
    zanshin: 11,
    revered: 9,
    victrix: 9,
    mars: 8,
    yongsa: 8,
    defiler: 7,
    meridian: 14,
    orion: 12,
    altair: 11,
    zephyr: 12,
    astra: 9,
    halcyon: 10,
    solaria: 6,
    cyrus: 6,
    voran: 14,
    skaar: 12,
    krell: 10,
    gorath: 10,
    tarkan: 12,
    thorax: 9,
    valk: 6,
    morgath: 6,
    // United Federation of Xyntaria capitals
    resolute: 11,
    sovereign: 13,
    vanguard: 10,
    atlas: 8,
    // Dronos Crusaders capitals & sole carrier
    bcr_21_canoneer: 10,
    bcr_22_furnace: 10,
    bcr_23_sniper: 11,
    bcr_24_blaster: 11,
    bcr_25_launcher: 12,
    bcr_26_foundry: 12,
    drn_27_swarm: 13,
    car_28_forge: 13,
    drn_29_colossus: 14,
    drn_30_monolith: 15,
  } as Record<string, number>,

  /** Capturable Moon rules (Mount & Blade village-fief model). */
  moons: {
    captureTime: 8.0,
    unrestDuration: 45.0,
    unrestOutputMultiplier: 0.35,
    raidDuration: 6.0,
    raidCreditSteal: 135,
    raidAlloySteal: 32,
    raidIntegrityDamage: 48,
    integrityRecoveryPerSec: 1.4,
    militiaMax: 100,
    militiaRecoveryPerSec: 1.6,
    maxUpgradeLevel: 5,
    militiaUpgradeBonus: 9, // 45 / 5 per level
    upgradeCreditCost: 52, // 260 / 5 per level
    upgradeAlloyCost: 9, // 45 / 5 per level
    upgradeTime: 8, // seconds per upgrade tier
    upgradeOutputStep: 0.12, // +12% per level (+60% at Lv 5, matching old 1.6x)
    upgradeFleetCapStep: 0.10, // +10% per level (+50% at Lv 5, matching old 1.5x)
    upgradeOutputMultiplier: 1.6, // legacy maxed reference (Lv 5)
    /** Raw (pre-halving) credit yield & secondary bonuses per moon type. */
    yields: {
      mining: { credits: 11, alloys: 2.5, fleetCap: 0, repairBonus: 0, prodSpeedBonus: 0, sensorBonus: 0 },
      habitat: { credits: 4, alloys: 0, fleetCap: 7, repairBonus: 0, prodSpeedBonus: 0, sensorBonus: 0 },
      refinery: { credits: 3.5, alloys: 0.6, fleetCap: 0, repairBonus: 0.35, prodSpeedBonus: 0, sensorBonus: 0 },
      listening_post: { credits: 3, alloys: 0, fleetCap: 0, repairBonus: 0, prodSpeedBonus: 0, sensorBonus: 240 },
      shipwright: { credits: 4, alloys: 0.4, fleetCap: 0, repairBonus: 0, prodSpeedBonus: 0.22, sensorBonus: 0 },
    },
  },

  /** Sector capture timer (seconds holding undefended planet). */
  sectorCaptureTime: 12.0,

  /** Distance-based hyperlane travel time constants (in world units). */
  travelBaseSeconds: 1.7,
  travelSecondsPerWorldUnit: 0.068,
  travelMinSeconds: 3.6,
  travelMaxSeconds: 16.5,

  /** Sector Trade Convoys & Hyperlane Blockades. */
  trade: {
    convoyDispatchIntervalSec: 9.5,
    maxActiveConvoysPerFaction: 4,
    baseCreditValue: 28,
    baseAlloyValue: 5,
    richnessBonus: { low: 1.0, medium: 1.3, high: 1.7 } as Record<'low' | 'medium' | 'high', number>,
    plunderShare: 0.75,
    blockadeTradePenalty: 0.35,
    blockadeTransitSlowMult: 1.65,
  },
} as const;

export function isCapitalShip(unit: UnitDef): boolean {
  return unit.shipClass === 'capital';
}

export function isEscalatingUnit(unitId: string): boolean {
  return ECONOMY_CONFIG.escalatingUnitIds.includes(unitId);
}

export function getUnitFleetSupply(unit: UnitDef): number {
  const raw = ECONOMY_CONFIG.supplyOverrides[unit.id] ?? unit.fleetSupply;
  if (raw <= 0) return 0;
  // supplyOverrides are unscaled raw capital values; scale them by faction supplyMult.
  if (ECONOMY_CONFIG.supplyOverrides[unit.id] !== undefined) {
    return Math.max(1, Math.round(raw * FACTION_BALANCE[unit.faction].supplyMult));
  }
  // unit.fleetSupply is already scaled once in units.ts.
  return raw;
}

export function getUnitUpkeep(unit: UnitDef): number {
  const base = ECONOMY_CONFIG.upkeepPerSecond[unit.shipClass] ?? 0;
  if (base <= 0) return 0;
  const flagshipMult = unit.id === 'imperator' || unit.id === 'alpha' || unit.id === 'voran' || unit.id === 'meridian' ? 1.25 : 1;
  return Number((base * flagshipMult * FACTION_BALANCE[unit.faction].upkeepMult).toFixed(2));
}

/**
 * Calculates effective Credits + Alloys cost applying:
 * - Capital 2.5x / Cruiser 1.5x / smaller 1.0x multipliers
 * - +25% escalating cost per extra carrier or dreadnought already owned or queued
 */
export function getUnitEffectiveCost(
  unit: UnitDef,
  existingOwnedAndQueuedCount = 0,
): { credits: number; alloys: number; escalationMult: number } {
  const classMult = ECONOMY_CONFIG.costMultipliers[unit.shipClass] ?? 1;
  const escalationMult = isEscalatingUnit(unit.id)
    ? 1 + Math.max(0, existingOwnedAndQueuedCount) * ECONOMY_CONFIG.escalatingStepMultiplier
    : 1;
  const credits = Math.round(unit.cost * classMult * escalationMult);
  const rawAlloys = ECONOMY_CONFIG.alloyCostOverrides[unit.id] ?? ECONOMY_CONFIG.alloyCostByClass[unit.shipClass] ?? 0;
  const alloys = Math.round(rawAlloys * FACTION_BALANCE[unit.faction].alloyMult * escalationMult);
  return { credits, alloys, escalationMult };
}

/**
 * Calculates build time:
 * - Capital ships strictly take between 60 and 150 seconds (before shipyard speed bonuses).
 */
export function getUnitBuildTime(unit: UnitDef, productionMultiplier = 1): number {
  const mult = Math.max(0.4, productionMultiplier);
  if (isCapitalShip(unit)) {
    // Map existing capital buildTime (17..36) cleanly onto 60..150s
    const norm = Math.max(0, Math.min(1, (unit.buildTime - 17) / (36 - 17)));
    const baseCapTime =
      ECONOMY_CONFIG.capitalBuildTimeMin +
      norm * (ECONOMY_CONFIG.capitalBuildTimeMax - ECONOMY_CONFIG.capitalBuildTimeMin);
    return Math.max(ECONOMY_CONFIG.capitalBuildTimeMin, Math.min(ECONOMY_CONFIG.capitalBuildTimeMax, Math.round(baseCapTime / mult)));
  }
  return Math.max(3, Math.round(unit.buildTime / mult));
}

/**
 * Helper for Economy Debug Panel: computes seconds needed to afford a credit/alloy price.
 * Returns null if net income is <= 0 when a shortage remains.
 */
export function getTimeToAfford(
  currentCredits: number,
  currentAlloys: number,
  netCreditRate: number,
  alloyRate: number,
  costCredits: number,
  costAlloys: number,
): number | null {
  const needCredits = Math.max(0, costCredits - currentCredits);
  const needAlloys = Math.max(0, costAlloys - currentAlloys);
  if (needCredits <= 0 && needAlloys <= 0) return 0;
  if (needCredits > 0 && netCreditRate <= 0.01) return null;
  if (needAlloys > 0 && alloyRate <= 0.01) return null;
  const tCred = needCredits > 0 ? needCredits / netCreditRate : 0;
  const tAlloy = needAlloys > 0 ? needAlloys / alloyRate : 0;
  return Math.max(tCred, tAlloy);
}

/**
 * Computes halved credit yield from a raw value (used for sectors, structures, and moons).
 */
export function halveCredits(raw: number): number {
  return raw * ECONOMY_CONFIG.creditIncomeMultiplier;
}

export function getMoonYield(
  moonType: keyof typeof ECONOMY_CONFIG.moons.yields,
  upgradeLevelOrBool: number | boolean,
  integrityRatio: number,
  unrestTimer: number,
  isEnemyHeld: boolean,
): { credits: number; alloys: number; fleetCap: number; repairBonus: number; prodSpeedBonus: number; sensorBonus: number } {
  if (isEnemyHeld) {
    return { credits: 0, alloys: 0, fleetCap: 0, repairBonus: 0, prodSpeedBonus: 0, sensorBonus: 0 };
  }
  const base = ECONOMY_CONFIG.moons.yields[moonType];
  const level =
    typeof upgradeLevelOrBool === 'boolean'
      ? upgradeLevelOrBool
        ? ECONOMY_CONFIG.moons.maxUpgradeLevel
        : 0
      : Math.max(0, Math.min(ECONOMY_CONFIG.moons.maxUpgradeLevel, Math.floor(upgradeLevelOrBool)));
  const upgMult = 1 + level * ECONOMY_CONFIG.moons.upgradeOutputStep;
  const fleetCapMult = 1 + level * ECONOMY_CONFIG.moons.upgradeFleetCapStep;
  const healthMult = Math.max(0.25, Math.min(1, integrityRatio));
  const unrestMult = unrestTimer > 0 ? ECONOMY_CONFIG.moons.unrestOutputMultiplier : 1;
  const factor = upgMult * healthMult * unrestMult;

  return {
    credits: halveCredits(base.credits) * factor,
    alloys: base.alloys * factor,
    fleetCap: Math.round(base.fleetCap * fleetCapMult * (unrestTimer > 0 ? 0.5 : 1)),
    repairBonus: base.repairBonus * factor,
    prodSpeedBonus: base.prodSpeedBonus * factor,
    sensorBonus: Math.round(base.sensorBonus * factor),
  };
}

export function computeTravelDurationFromDistance(worldDistance: number): number {
  const raw = ECONOMY_CONFIG.travelBaseSeconds + worldDistance * ECONOMY_CONFIG.travelSecondsPerWorldUnit;
  return Math.max(ECONOMY_CONFIG.travelMinSeconds, Math.min(ECONOMY_CONFIG.travelMaxSeconds, Number(raw.toFixed(1))));
}

export function getFactionLabelShort(faction: FactionId): string {
  if (faction === 'thanaric') return 'Thanaric';
  if (faction === 'xyntaria') return 'Xyntaria';
  if (faction === 'dronos') return 'Dronos';
  return 'Vanati';
}
