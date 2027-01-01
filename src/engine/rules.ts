import type {
  CampaignState,
  FactionId,
  ShipClass,
  SubsystemTargetPriority,
  UnitDef,
  WeaponDef,
} from '../data/types';
import {
  ECONOMY_CONFIG,
  getMoonYield,
  getUnitFleetSupply,
  getUnitUpkeep,
  halveCredits,
} from '../data/economyConfig';
import { BATTLE_CONFIG } from '../data/battleConfig';
import { GALAXY_SECTORS, SECTOR_BY_ID } from '../data/galaxy';
import { MOON_BY_ID, MOONS } from '../data/moons';
import { STRUCTURES } from '../data/structures';
import { getTechNodeById } from '../data/techTree';
import { UNITS } from '../data/units';
import { combineAdmiralBonuses, getAdmiralProfile, getFleetAdmiralIds, getFleetCommandCap } from './admirals';

export const SHIELD_REGEN_DELAY = 10.0;
export const BASE_FLEET_CAP = ECONOMY_CONFIG.baseFleetCap;
export const TARGET_MARK_DAMAGE_MULT = 1.25;
export const COMMAND_AURA_FIRE_RATE_BONUS = 0.2;
export const SECTOR_CAPTURE_TIME = ECONOMY_CONFIG.sectorCaptureTime;

export interface DamageState {
  shield: number;
  armor: number;
  hull: number;
  timeSinceHit: number;
  subsystemEngine: number; // 0..100
  subsystemWeapon: number; // 0..100
  marked: boolean;
}

export interface DamageResult {
  shield: number;
  armor: number;
  hull: number;
  shieldDamage: number;
  armorDamage: number;
  hullDamage: number;
  evaded: boolean;
  subsystemEngine: number;
  subsystemWeapon: number;
  destroyed: boolean;
  hitLayer: 'shield' | 'armor' | 'hull' | 'evaded';
}

export interface FactionIncomeBreakdown {
  grossCredits: number;
  upkeep: number;
  netCredits: number;
  alloys: number;
  moonCredits: number;
  moonAlloys: number;
  repairBonus: number;
  prodSpeedBonus: number;
  researchSpeedBonus: number;
  sensorBonus: number;
  blockadedSectors?: number;
}

export function canonicalLaneKey(a: string, b: string): string {
  return a <= b ? `${a}--${b}` : `${b}--${a}`;
}

/**
 * Computes all hyperlanes currently blockaded by stationary warships.
 * A fleet in blockade stance (or besieging a world) blockades every connected lane
 * bordering rival/neutral space.
 */
export function getBlockadedLanes(campaign: CampaignState): Map<string, FactionId> {
  const out = new Map<string, FactionId>();
  for (const fleet of campaign.fleets) {
    if (fleet.movingToSectorId || fleet.ships.length === 0) continue;
    const sec = campaign.sectors[fleet.sectorId];
    const secDef = SECTOR_BY_ID[fleet.sectorId];
    if (!sec || !secDef) continue;
    const isAutoSiegeBlockade = sec.owner !== null && sec.owner !== fleet.faction;
    if (!fleet.blockading && !isAutoSiegeBlockade) continue;
    for (const nbId of secDef.neighbors) {
      const nbSec = campaign.sectors[nbId];
      if (!nbSec) continue;
      if (nbSec.owner !== fleet.faction || sec.owner !== fleet.faction) {
        const key = canonicalLaneKey(fleet.sectorId, nbId);
        if (!out.has(key)) out.set(key, fleet.faction);
      }
    }
  }
  return out;
}

export function isSectorBlockaded(
  campaign: CampaignState,
  sectorId: string,
  owner: FactionId,
  blockadedLanes?: Map<string, FactionId>
): boolean {
  const secDef = SECTOR_BY_ID[sectorId];
  if (!secDef) return false;
  const map = blockadedLanes ?? getBlockadedLanes(campaign);
  for (const nbId of secDef.neighbors) {
    const blk = map.get(canonicalLaneKey(sectorId, nbId));
    if (blk && blk !== owner) return true;
  }
  return false;
}

/**
 * Pure damage application following Erebus Conflict rules:
 * 1. Evasion & tracking penalty (large weapons track small craft poorly)
 * 2. Target mark bonus (+25% damage when marked by Ghost / Hornet)
 * 3. Crossing the T / rear engine hit modifiers
 * 4. Order: Shield -> Armor -> Hull
 * 5. Weapon multipliers per layer (Ion x2 shield / x0.5 armor, Railgun x1.5 armor)
 * 6. Rear hits damage engines significantly harder
 */
export function applyDamage(
  target: DamageState,
  targetDef: UnitDef,
  weapon: WeaponDef,
  rawDamage: number,
  options: {
    accuracyRoll?: number; // 0..1 (deterministic for tests)
    damageBonus?: number; // research/aura/T-crossing multiplier, default 1
    disruptorHit?: boolean;
    rearHit?: boolean;
    targetSubsystem?: SubsystemTargetPriority;
  } = {}
): DamageResult {
  const accuracyRoll = options.accuracyRoll ?? Math.random();
  const damageBonus = options.damageBonus ?? 1;
  const targetSubsystem = options.targetSubsystem ?? 'balanced';

  // Hit chance based on weapon tracking vs target evasion
  const evasionPenalty = targetDef.evasion * (1 - weapon.tracking * 0.55);
  const trackingFactor = targetDef.isStarfighter
    ? Math.max(0.18, weapon.tracking)
    : Math.min(1, weapon.tracking + 0.35);
  const hitChance = Math.max(0.12, Math.min(0.98, trackingFactor * (1 - evasionPenalty)));

  if (accuracyRoll > hitChance) {
    return {
      shield: target.shield,
      armor: target.armor,
      hull: target.hull,
      shieldDamage: 0,
      armorDamage: 0,
      hullDamage: 0,
      evaded: true,
      subsystemEngine: target.subsystemEngine,
      subsystemWeapon: target.subsystemWeapon,
      destroyed: false,
      hitLayer: 'evaded',
    };
  }

  let remaining = rawDamage * damageBonus;
  if (target.marked) {
    remaining *= TARGET_MARK_DAMAGE_MULT;
  }
  if (options.rearHit && !targetDef.isStarfighter) {
    // Exposed stern takes extra damage past thinner rear armor
    remaining *= 1.18;
  }

  let shield = target.shield;
  let armor = target.armor;
  let hull = target.hull;
  let shieldDamage = 0;
  let armorDamage = 0;
  let hullDamage = 0;
  let hitLayer: DamageResult['hitLayer'] = 'hull';

  const shieldPriorityMult = targetSubsystem === 'shields' ? 1.25 : 1.0;
  const hullArmorPriorityMult =
    targetSubsystem === 'shields'
      ? 0.85
      : targetSubsystem === 'engines' || targetSubsystem === 'weapons'
        ? 0.9
        : 1.0;

  if (shield > 0) {
    const effShieldMult = weapon.shieldMult * shieldPriorityMult;
    const effShieldDmg = remaining * effShieldMult;
    const absorbed = Math.min(shield, effShieldDmg);
    shield -= absorbed;
    shieldDamage = absorbed;
    remaining = effShieldDmg > absorbed && effShieldMult > 0
      ? (effShieldDmg - absorbed) / effShieldMult
      : 0;
    hitLayer = 'shield';
  }

  if (remaining > 0 && armor > 0) {
    const effArmorMult = weapon.armorMult * hullArmorPriorityMult;
    const effArmorDmg = remaining * effArmorMult;
    const absorbed = Math.min(armor, effArmorDmg);
    armor -= absorbed;
    armorDamage = absorbed;
    remaining = effArmorDmg > absorbed && effArmorMult > 0
      ? (effArmorDmg - absorbed) / effArmorMult
      : 0;
    if (shieldDamage === 0) hitLayer = 'armor';
  }

  if (remaining > 0 && hull > 0) {
    const effHullDmg = remaining * weapon.hullMult * hullArmorPriorityMult;
    const absorbed = Math.min(hull, effHullDmg);
    hull -= absorbed;
    hullDamage = absorbed;
    if (shieldDamage === 0 && armorDamage === 0) hitLayer = 'hull';
  }

  let subsystemEngine = target.subsystemEngine;
  let subsystemWeapon = target.subsystemWeapon;
  const subDmg = weapon.subsystemDamage ?? 0;
  const engFocusMult = targetSubsystem === 'engines' ? 1.85 : targetSubsystem === 'weapons' ? 0.7 : 1.0;
  const wpnFocusMult = targetSubsystem === 'weapons' ? 1.85 : targetSubsystem === 'engines' ? 0.7 : 1.0;

  if (subDmg > 0 && !targetDef.isStarfighter) {
    const subScale = shield > 0 ? (weapon.kind === 'torpedo' || weapon.kind === 'disruptor' ? 0.65 : 0.25) : 1.0;
    subsystemEngine = Math.max(0, subsystemEngine - subDmg * subScale * (options.rearHit ? 0.9 : 0.55) * engFocusMult);
    subsystemWeapon = Math.max(0, subsystemWeapon - subDmg * subScale * 0.55 * wpnFocusMult);
  } else if ((armorDamage > 0 || hullDamage > 0) && targetDef.maxHull > 0 && !targetDef.isStarfighter) {
    const ratio = (armorDamage * 0.25 + hullDamage * 0.65) / targetDef.maxHull;
    const targetedThreshold = targetSubsystem === 'engines' || targetSubsystem === 'weapons' ? 0.008 : 0.02;
    if (ratio > targetedThreshold || options.rearHit) {
      const engMult = (options.rearHit ? 48 : 18) * engFocusMult;
      const wpnMult = 16 * wpnFocusMult;
      const engFloor = options.rearHit ? 4 : targetSubsystem === 'engines' ? 1.6 : 0;
      const wpnFloor = targetSubsystem === 'weapons' ? 1.6 : 0;
      subsystemEngine = Math.max(0, subsystemEngine - Math.max(engFloor, ratio * engMult));
      subsystemWeapon = Math.max(0, subsystemWeapon - Math.max(wpnFloor, ratio * wpnMult));
    }
  } else if (options.rearHit && !targetDef.isStarfighter && shieldDamage > 0) {
    // Even through shields, concentrated stern fire rattles engines
    subsystemEngine = Math.max(0, subsystemEngine - 1.5 * engFocusMult);
  } else if ((targetSubsystem === 'engines' || targetSubsystem === 'weapons') && !targetDef.isStarfighter && shieldDamage > 0) {
    // Concentrated subsystem targeting shakes targeted systems slightly through shields
    if (targetSubsystem === 'engines') {
      subsystemEngine = Math.max(0, subsystemEngine - 0.6);
    } else {
      subsystemWeapon = Math.max(0, subsystemWeapon - 0.6);
    }
  }

  return {
    shield: Math.max(0, shield),
    armor: Math.max(0, armor),
    hull: Math.max(0, hull),
    shieldDamage,
    armorDamage,
    hullDamage,
    evaded: false,
    subsystemEngine,
    subsystemWeapon,
    destroyed: hull <= 0.001,
    hitLayer,
  };
}

export function updateShieldRegen(
  shield: number,
  maxShield: number,
  regenRate: number,
  timeSinceHit: number,
  dt: number,
  projectedBonus = 0
): number {
  if (maxShield <= 0) return 0;
  if (timeSinceHit < SHIELD_REGEN_DELAY && projectedBonus <= 0) return shield;
  const rate = (timeSinceHit >= SHIELD_REGEN_DELAY ? regenRate : 0) + projectedBonus;
  return Math.min(maxShield, shield + rate * dt);
}

export function isDetectedBySensor(
  observerX: number,
  observerY: number,
  observerSensorRange: number,
  targetX: number,
  targetY: number,
  targetCloaked: boolean,
  targetStealthFactor: number,
  bonusSensorRange = 0
): boolean {
  const dx = observerX - targetX;
  const dy = observerY - targetY;
  const distSq = dx * dx + dy * dy;
  const effectiveSensor = (observerSensorRange + bonusSensorRange) * (targetCloaked ? targetStealthFactor : 1.0);
  return distSq <= effectiveSensor * effectiveSensor;
}

export function isAntiFighterWeapon(weapon?: Pick<WeaponDef, 'kind' | 'isAntiFighter'> | null): boolean {
  if (!weapon) return false;
  return weapon.kind === 'pointDefense' || weapon.kind === 'flak' || Boolean(weapon.isAntiFighter);
}

export function canWeaponTargetShip(
  attackerDef: Pick<UnitDef, 'isStarfighter'>,
  weapon: Pick<WeaponDef, 'kind' | 'isAntiFighter'>,
  targetDef: Pick<UnitDef, 'isStarfighter'>
): boolean {
  if (attackerDef.isStarfighter) return true;
  if (targetDef.isStarfighter) return isAntiFighterWeapon(weapon);
  return true;
}

export function scoreTargetPreference(
  attackerDef: UnitDef,
  weapon: WeaponDef,
  targetDef: UnitDef,
  distance: number,
  isMarked: boolean
): number {
  let score = 0;
  const tc: ShipClass = targetDef.shipClass;

  if (weapon.preferredTargets.includes(tc)) score += 60;

  if (!attackerDef.isStarfighter && isAntiFighterWeapon(weapon)) {
    if (targetDef.isStarfighter) score += 55;
    else score -= 25;
  }

  if (attackerDef.shipClass === 'interceptor') {
    if (targetDef.isStarfighter) score += 90;
    else score -= 40;
  } else if (attackerDef.shipClass === 'bomber') {
    if (tc === 'capital' || tc === 'base' || tc === 'structure') score += 95;
    else if (tc === 'cruiser') score += 45;
    else if (targetDef.isStarfighter) score -= 60;
  } else if (attackerDef.shipClass === 'fighter') {
    if (targetDef.isStarfighter || tc === 'corvette') score += 55;
    else score += 15;
  }

  if (isMarked) score += 28;
  score -= distance * 0.045;
  if (tc === 'capital') score += Math.min(20, targetDef.threatRating * 0.25);

  return score;
}

/**
 * Full economy breakdown for a faction from sectors, structures, bound moons, and ship upkeep.
 * Applies single economyConfig.ts rules identically to player & AI.
 */
export function calculateFactionIncomeBreakdown(
  campaign: CampaignState,
  faction: FactionId
): FactionIncomeBreakdown {
  let grossCredits = 0;
  let alloys = 0;
  let moonCredits = 0;
  let moonAlloys = 0;
  let repairBonus = 0;
  let prodSpeedBonus = 0;
  let researchSpeedBonus = 0;
  let sensorBonus = 0;

  let blockadedSectors = 0;
  const blockadedLanes = getBlockadedLanes(campaign);

  for (const sector of GALAXY_SECTORS) {
    const state = campaign.sectors[sector.id];
    if (!state || state.owner !== faction) continue;
    // Besieged planets lose income and structure bonuses
    if (state.isBesieged) continue;
    const blockaded = isSectorBlockaded(campaign, sector.id, faction, blockadedLanes);
    if (blockaded) blockadedSectors++;
    const tradeMult = blockaded ? 1 - ECONOMY_CONFIG.trade.blockadeTradePenalty : 1;
    grossCredits += halveCredits(sector.income) * tradeMult;
    alloys += (ECONOMY_CONFIG.sectorAlloyIncome[sector.richness] ?? 1.4) * tradeMult;
    for (const stId of state.structures) {
      const st = STRUCTURES[stId];
      if (!st) continue;
      grossCredits += st.incomeBonus * tradeMult;
      alloys += st.alloyBonus * tradeMult;
      prodSpeedBonus += st.productionSpeedBonus;
      sensorBonus += st.sensorBonus;
      if (stId === 'research_lab') researchSpeedBonus += ECONOMY_CONFIG.structures.research_lab.researchSpeedBonus;
      if (stId === 'repair_bay') repairBonus += ECONOMY_CONFIG.structures.repair_bay.repairBonus;
    }
  }

  // Capturable bound moons supply their parent planet's owner ONLY when held and not raided!
  const moonsMap = campaign.moons ?? {};
  for (const mDef of MOONS) {
    const mState = moonsMap[mDef.id];
    if (!mState) continue;
    const parent = campaign.sectors[mDef.parentSectorId];
    if (!parent || parent.owner !== faction || parent.isBesieged) continue;
    const enemyHeld = mState.owner !== faction;
    const moonLv = mState.level ?? (mState.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0);
    const y = getMoonYield(
      mDef.type,
      moonLv,
      mState.integrity / 100,
      mState.unrestTimer,
      enemyHeld
    );
    grossCredits += y.credits;
    moonCredits += y.credits;
    alloys += y.alloys;
    moonAlloys += y.alloys;
    repairBonus += y.repairBonus;
    prodSpeedBonus += y.prodSpeedBonus;
    sensorBonus += y.sensorBonus;
  }

  let upkeep = 0;
  for (const fleet of campaign.fleets) {
    if (fleet.faction !== faction) continue;
    const admProfiles = getFleetAdmiralIds(fleet)
      .map((id) => getAdmiralProfile(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    const fleetBonus = combineAdmiralBonuses(admProfiles);
    const fleetUpkeepMult = Math.max(0.5, 1 - fleetBonus.upkeepReduction);
    for (const ship of fleet.ships) {
      const def = UNITS[ship.unitId];
      if (def && !def.isCommandShip) upkeep += getUnitUpkeep(def) * fleetUpkeepMult;
    }
  }

  let upkeepReduction = 0;
  for (const rId of campaign.completedResearch?.[faction] ?? []) {
    const node = getTechNodeById(faction, rId);
    if (!node) continue;
    upkeepReduction += node.effect.upkeepReduction ?? 0;
    repairBonus += node.effect.repairBonus ?? 0;
  }
  const upkeepMult = Math.max(0.4, 1 - upkeepReduction);
  upkeep *= upkeepMult;

  // Anti-snowball: progressive empire overextension upkeep beyond 4 worlds
  const ownedSectorCounts: Record<FactionId, number> = {
    thanaric: 0,
    vanati: 0,
    xyntaria: 0,
    dronos: 0,
    kurax: 0,
  };
  for (const s of Object.values(campaign.sectors)) {
    if (s.owner) ownedSectorCounts[s.owner] = (ownedSectorCounts[s.owner] ?? 0) + 1;
  }
  const ownedCount = ownedSectorCounts[faction] ?? 0;
  if (ownedCount > 4) {
    const overext = Math.min(1.2, (ownedCount - 4) * 0.06);
    upkeep *= 1 + overext;
  }

  // Anti-snowball: AI factions trailing behind the leader receive modest logistical parity
  if (faction !== campaign.playerFaction) {
    const maxOwned = Math.max(
      ownedSectorCounts.thanaric,
      ownedSectorCounts.vanati,
      ownedSectorCounts.xyntaria,
      ownedSectorCounts.dronos,
      ownedSectorCounts.kurax,
    );
    const deficit = maxOwned - ownedCount;
    if (deficit > 0) {
      const parityMult = 1 + Math.min(0.35, deficit * 0.04);
      grossCredits *= parityMult;
      alloys *= 1 + Math.min(0.28, deficit * 0.03);
    }
  }

  return {
    grossCredits: Number(grossCredits.toFixed(2)),
    upkeep: Number(upkeep.toFixed(2)),
    netCredits: Number((grossCredits - upkeep).toFixed(2)),
    alloys: Number(alloys.toFixed(2)),
    moonCredits: Number(moonCredits.toFixed(2)),
    moonAlloys: Number(moonAlloys.toFixed(2)),
    repairBonus: Number(repairBonus.toFixed(2)),
    prodSpeedBonus: Number(prodSpeedBonus.toFixed(2)),
    researchSpeedBonus: Number(researchSpeedBonus.toFixed(2)),
    sensorBonus: Math.round(sensorBonus),
    blockadedSectors,
  };
}

/**
 * Convenience helper returning net credits/sec (gross halved income minus fleet upkeep).
 */
export function calculateFactionIncome(campaign: CampaignState, faction: FactionId): number {
  return calculateFactionIncomeBreakdown(campaign, faction).netCredits;
}

export function calculateFactionUpkeep(campaign: CampaignState, faction: FactionId): number {
  return calculateFactionIncomeBreakdown(campaign, faction).upkeep;
}

/**
 * Calculates total fleet command points across ALL active Admiral fleets for a faction.
 * Faction-wide static ship caps have been removed: more employed Admirals (and higher ranks)
 * provide more command capacity.
 */
export function calculateFactionFleetCap(campaign: CampaignState, faction: FactionId): number {
  let cap = 0;
  for (const fleet of campaign.fleets) {
    if (fleet.faction !== faction) continue;
    cap += getFleetCommandCap(fleet);
  }
  return cap;
}

/**
 * Calculates supply used by warships currently inside a single fleet (excluding Admiral Command Ships).
 */
export function calculateFleetSupplyUsed(
  fleet: CampaignState['fleets'][number],
  queuedItems: CampaignState['buildQueues'][FactionId] = [],
): number {
  let used = 0;
  for (const ship of fleet.ships) {
    const def = UNITS[ship.unitId];
    if (def && !def.isCommandShip) used += getUnitFleetSupply(def);
  }
  for (const item of queuedItems) {
    if (item.kind === 'unit' && item.targetFleetId === fleet.id) {
      const def = UNITS[item.targetId];
      if (def && !def.isCommandShip) used += getUnitFleetSupply(def);
    }
  }
  return used;
}

/**
 * Calculates max stockpile storage caps for Credits and Alloys from:
 * base capacity + owned planets + structures (including Orbital Supply Vaults) + completed research.
 */
export function calculateFactionStorageCaps(
  campaign: CampaignState,
  faction: FactionId
): { creditCap: number; alloyCap: number } {
  let creditCap = ECONOMY_CONFIG.baseCreditCap;
  let alloyCap = ECONOMY_CONFIG.baseAlloyCap;
  for (const sector of GALAXY_SECTORS) {
    const state = campaign.sectors[sector.id];
    if (!state || state.owner !== faction) continue;
    creditCap += ECONOMY_CONFIG.creditCapPerSector;
    alloyCap += ECONOMY_CONFIG.alloyCapPerSector;
    for (const stId of state.structures) {
      const st = STRUCTURES[stId];
      if (!st) continue;
      creditCap += st.creditCapBonus ?? 0;
      alloyCap += st.alloyCapBonus ?? 0;
    }
  }
  for (const rId of campaign.completedResearch?.[faction] ?? []) {
    const node = getTechNodeById(faction, rId);
    if (!node) continue;
    creditCap += node.effect.creditCapBonus ?? 0;
    alloyCap += node.effect.alloyCapBonus ?? 0;
  }
  return {
    creditCap: Math.round(creditCap),
    alloyCap: Math.round(alloyCap),
  };
}

/**
 * Calculates current fleet supply used (live fleets + queued ships).
 */
export function calculateFactionFleetSupply(campaign: CampaignState, faction: FactionId): number {
  let used = 0;
  for (const fleet of campaign.fleets) {
    if (fleet.faction !== faction) continue;
    for (const ship of fleet.ships) {
      const def = UNITS[ship.unitId];
      if (def && !def.isCommandShip) used += getUnitFleetSupply(def);
    }
  }
  for (const item of campaign.buildQueues[faction]) {
    if (item.kind === 'unit') {
      const def = UNITS[item.targetId];
      if (def && !def.isCommandShip) used += getUnitFleetSupply(def);
    }
  }
  return used;
}

/**
 * Counts how many copies of a unit are owned across all fleets plus queued (for escalating carrier/dreadnought cost).
 */
export function countOwnedAndQueuedUnit(campaign: CampaignState, faction: FactionId, unitId: string): number {
  let count = 0;
  for (const fleet of campaign.fleets) {
    if (fleet.faction !== faction) continue;
    for (const s of fleet.ships) {
      if (s.unitId === unitId) count++;
    }
  }
  for (const q of campaign.buildQueues[faction]) {
    if (q.kind === 'unit' && q.targetId === unitId) count++;
  }
  return count;
}

export function getMoonBonusSummary(campaign: CampaignState, moonId: string) {
  const mDef = MOON_BY_ID[moonId];
  const mState = campaign.moons?.[moonId];
  if (!mDef || !mState) return null;
  const parent = campaign.sectors[mDef.parentSectorId];
  const heldByParent = parent?.owner !== null && mState.owner === parent?.owner;
  const moonLv = mState.level ?? (mState.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0);
  return {
    def: mDef,
    state: mState,
    level: moonLv,
    activeForParent: heldByParent,
    yield: getMoonYield(
      mDef.type,
      moonLv,
      mState.integrity / 100,
      mState.unrestTimer,
      !heldByParent
    ),
  };
}

export function areSectorsConnected(fromId: string, toId: string): boolean {
  const from = SECTOR_BY_ID[fromId];
  return Boolean(from && from.neighbors.includes(toId));
}

/**
 * Shared lane-border movement rule enforced identically for Player & AI:
 * - Fleets move one connected hyperlane at a time.
 * - Entering friendly space is always permitted (including retreat/recall).
 * - Fleets cannot pass through a neutral or enemy planet before capturing it.
 * - Entering a neutral or enemy planet (including enemy Home Base) requires
 *   bordering territory you own.
 */
export function canMoveFleetAlongLane(
  campaign: CampaignState,
  faction: FactionId,
  fromId: string,
  toId: string
): { allowed: boolean; reason?: string } {
  if (fromId === toId) return { allowed: false, reason: 'Already at this planet.' };
  if (!areSectorsConnected(fromId, toId)) {
    return { allowed: false, reason: 'No direct hyperlane connection.' };
  }
  const fromSec = campaign.sectors[fromId];
  const toSec = campaign.sectors[toId];
  const toDef = SECTOR_BY_ID[toId];
  if (!fromSec || !toSec || !toDef) {
    return { allowed: false, reason: 'Unknown sector.' };
  }

  // Always allow moving into friendly territory (supply, defense, recall, retreat)
  if (toSec.owner === faction) {
    return { allowed: true };
  }

  // Cannot skip past an uncaptured neutral or hostile world
  if (fromSec.owner !== faction) {
    return {
      allowed: false,
      reason: 'Capture this planet before advancing deeper into hostile or neutral space.',
    };
  }

  // Enemy Home Base specifically requires holding an adjacent planet
  const isEnemyHomeBase = toSec.owner !== null && toSec.owner !== faction && toSec.hasBase;
  const bordersFriendly = toDef.neighbors.some((nb) => campaign.sectors[nb]?.owner === faction);
  if (isEnemyHomeBase && !bordersFriendly) {
    return {
      allowed: false,
      reason: 'Enemy Home Base cannot be attacked until you hold an adjacent planet.',
    };
  }
  if (!bordersFriendly) {
    return {
      allowed: false,
      reason: 'Target does not border territory you control.',
    };
  }
  return { allowed: true };
}

export function computeSiegeDurationSec(sec: CampaignState['sectors'][string]): number {
  const defCount = sec.structures.filter((s) => s === 'defense_station').length;
  const raw =
    BATTLE_CONFIG.siege.baseDurationSec +
    defCount * BATTLE_CONFIG.siege.defenseStationExtraSec +
    (sec.hasBase ? BATTLE_CONFIG.siege.homeBaseExtraSec : 0);
  return Math.max(120, Math.min(BATTLE_CONFIG.siege.maxDurationSec, raw));
}

export function computeFleetSiegeSpeedMult(ships: Array<{ unitId: string }>): number {
  let weight = 0;
  for (const s of ships) {
    const def = UNITS[s.unitId];
    if (!def) continue;
    weight += BATTLE_CONFIG.siege.shipSpeedWeights[def.shipClass] ?? 0.1;
  }
  // Base 1.0x up to 3.2x with a heavy capital siege armada
  return Math.max(0.75, Math.min(3.2, 0.7 + weight * 0.35));
}

export function stepSectorCapture(
  currentProgress: number,
  currentCapturing: FactionId | null,
  owner: FactionId | null,
  presentFaction: FactionId | null,
  dt: number
): { progress: number; capturingFaction: FactionId | null; owner: FactionId | null; captured: boolean } {
  if (!presentFaction) {
    return {
      progress: Math.max(0, currentProgress - (dt / SECTOR_CAPTURE_TIME) * 60),
      capturingFaction: currentCapturing,
      owner,
      captured: false,
    };
  }
  if (presentFaction === owner) {
    return { progress: 0, capturingFaction: null, owner, captured: false };
  }

  let next = currentCapturing === presentFaction ? currentProgress : 0;
  next += (dt / SECTOR_CAPTURE_TIME) * 100;
  if (next >= 100) {
    return { progress: 0, capturingFaction: null, owner: presentFaction, captured: true };
  }
  return { progress: next, capturingFaction: presentFaction, owner, captured: false };
}

export function checkCampaignWinner(campaign: CampaignState): FactionId | null {
  const homeByFaction: Record<FactionId, string> = {
    thanaric: 'thanaric_prime',
    vanati: 'vanati_prime',
    xyntaria: 'xyntaria_prime',
    dronos: 'dronos_prime',
    kurax: 'kurax_wormhole',
  };
  const alive = (Object.keys(homeByFaction) as FactionId[]).filter((f) => {
    const home = campaign.sectors[homeByFaction[f]];
    return Boolean(home && home.owner === f && home.hasBase);
  });

  if (alive.length === 1) {
    return alive[0];
  }
  if (!alive.includes(campaign.playerFaction)) {
    // Player homeworld lost — pick leading surviving faction by sector count
    let best: FactionId = alive[0] ?? (campaign.playerFaction === 'thanaric' ? 'vanati' : 'thanaric');
    let bestCount = -1;
    for (const f of alive) {
      const count = GALAXY_SECTORS.filter((s) => campaign.sectors[s.id]?.owner === f).length;
      if (count > bestCount) {
        bestCount = count;
        best = f;
      }
    }
    return best;
  }
  return null;
}

export function getEffectiveSpeed(
  baseSpeed: number,
  subsystemEngine: number,
  slowTimer: number,
  boardedTimer: number
): number {
  if (boardedTimer > 0) return baseSpeed * 0.15;
  const engineFactor = subsystemEngine > 35 ? 0.55 + (subsystemEngine / 100) * 0.45 : 0.3;
  const slowFactor = slowTimer > 0 ? 0.5 : 1.0;
  return baseSpeed * engineFactor * slowFactor;
}

export type SectorVisibilityState = 'unexplored' | 'shrouded' | 'visible';

export interface SectorIntelSnapshot {
  visibility: Record<string, SectorVisibilityState>;
  /** Sectors inside extended 2-hop sensor sweep (Sensor Array / Listening Post) that reveal transiting fleets */
  sensorPing: Set<string>;
  /** Sectors hosting an active sensor source (Home Base, Sensor Array, active Listening Post moon, or scouting fleet) */
  sensorSources: Set<string>;
}

const SCOUT_UNIT_CLASSES: ReadonlySet<ShipClass> = new Set(['corvette', 'frigate']);

/**
 * Computes dynamic, real-time fog-of-war sensor coverage for a faction:
 * - 'visible': owned sector, sector with stationary/arriving friendly fleet,
 *   1-hop neighbors of Home Bases, Sensor Arrays, active Listening Post moons,
 *   and scouting fleets (corvette/frigate), plus 2-hop neighbors when a sector
 *   combines a Sensor Array with a Listening Post moon.
 * - 'shrouded': previously explored, currently outside live sensor range (enemy
 *   fleets and fleet movements are concealed).
 * - 'unexplored': never seen.
 */
export function computeSectorVisibility(
  campaign: CampaignState,
  faction: FactionId
): SectorIntelSnapshot {
  const visibility: Record<string, SectorVisibilityState> = {};
  const sensorPing = new Set<string>();
  const sensorSources = new Set<string>();

  for (const s of GALAXY_SECTORS) {
    const st = campaign.sectors[s.id];
    visibility[s.id] = st?.exploredBy?.[faction] ? 'shrouded' : 'unexplored';
  }

  const markVisible = (sectorId: string) => {
    if (visibility[sectorId] !== undefined) {
      visibility[sectorId] = 'visible';
      sensorPing.add(sectorId);
    }
  };

  // Precompute active listening post moons per parent sector
  const listeningSectors = new Set<string>();
  const moonsMap = campaign.moons ?? {};
  for (const m of MOONS) {
    if (m.type !== 'listening_post') continue;
    const ms = moonsMap[m.id];
    if (!ms || ms.owner !== faction) continue;
    const parent = campaign.sectors[m.parentSectorId];
    if (!parent || parent.owner !== faction || parent.isBesieged) continue;
    listeningSectors.add(m.parentSectorId);
  }

  const addTwoHopPing = (originId: string, promoteVisible: boolean) => {
    const def = SECTOR_BY_ID[originId];
    if (!def) return;
    for (const nb of def.neighbors) {
      const nbDef = SECTOR_BY_ID[nb];
      if (!nbDef) continue;
      sensorPing.add(nb);
      if (promoteVisible) markVisible(nb);
      for (const hop2 of nbDef.neighbors) {
        sensorPing.add(hop2);
        if (promoteVisible) markVisible(hop2);
      }
    }
  };

  // Owned worlds, Sensor Arrays, Home Bases, and active Listening Posts
  for (const s of GALAXY_SECTORS) {
    const st = campaign.sectors[s.id];
    if (!st || st.owner !== faction) continue;
    markVisible(s.id);
    const hasSensorArray = st.structures.includes('sensor_array');
    const hasListening = listeningSectors.has(s.id);
    if (st.hasBase || hasSensorArray || hasListening) {
      sensorSources.add(s.id);
      for (const nb of s.neighbors) {
        markVisible(nb);
      }
      if (hasSensorArray && !st.isBesieged) {
        addTwoHopPing(s.id, hasListening);
      }
    }
  }

  // Friendly fleets (every fleet sees its sector; scouting fleets see 1 hop out along hyperlanes)
  for (const f of campaign.fleets) {
    if (f.faction !== faction || f.ships.length === 0) continue;
    if (!f.movingToSectorId) {
      markVisible(f.sectorId);
      const isScout = f.ships.some((sh) => {
        const u = UNITS[sh.unitId];
        return Boolean(u && (SCOUT_UNIT_CLASSES.has(u.shipClass) || u.id === 'ghost' || u.id === 'stalker'));
      });
      if (isScout) {
        sensorSources.add(f.sectorId);
        const def = SECTOR_BY_ID[f.sectorId];
        if (def) {
          for (const nb of def.neighbors) {
            markVisible(nb);
          }
        }
      }
    } else if (f.travelProgress >= 0.72) {
      markVisible(f.movingToSectorId);
    } else {
      sensorPing.add(f.originSectorId ?? f.sectorId);
    }
  }

  return { visibility, sensorPing, sensorSources };
}

/**
 * Determines whether a specific enemy fleet (stationed or mid-transit) is currently
 * revealed by a faction's live sensors, scouting fleets, or sensor outposts.
 */
export function isEnemyFleetVisible(
  fleet: CampaignState['fleets'][number],
  observerFaction: FactionId,
  intel: SectorIntelSnapshot
): boolean {
  if (fleet.faction === observerFaction) return true;
  if (!fleet.movingToSectorId) {
    return intel.visibility[fleet.sectorId] === 'visible';
  }
  const origId = fleet.originSectorId ?? fleet.sectorId;
  const destId = fleet.movingToSectorId;
  if (intel.visibility[origId] === 'visible' || intel.visibility[destId] === 'visible') {
    return true;
  }
  // Extended sensor outposts (Sensor Array / Listening Post) detect fleets passing through ping range
  return intel.sensorPing.has(origId) || intel.sensorPing.has(destId);
}

export type KillCamPriority = 'none' | 'capital' | 'flagship' | 'base';

/**
 * Classifies whether a destroyed ship should trigger the cinematic auto-switching kill camera.
 * Prioritizes orbital bases (3), flagships / command vessels (2), and capital warships (1).
 */
export function classifyKillCamTarget(unit: UnitDef | undefined): {
  priority: KillCamPriority;
  weight: number;
  label: string;
} {
  if (!unit) return { priority: 'none', weight: 0, label: '' };
  if (unit.shipClass === 'base') {
    return { priority: 'base', weight: 3, label: 'HOME BASE DESTROYED' };
  }
  if (unit.shipClass !== 'capital') {
    return { priority: 'none', weight: 0, label: '' };
  }
  const isFlagship =
    unit.abilities.some((a) => a.id === 'command_aura' || a.id === 'hangar_coord' || a.id === 'supercannon') ||
    unit.threatRating >= 48;
  if (isFlagship) {
    return { priority: 'flagship', weight: 2, label: 'FLAGSHIP DESTROYED' };
  }
  return { priority: 'capital', weight: 1, label: 'CAPITAL DESTROYED' };
}

