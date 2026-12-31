import type { BattleSimulation, ShipEntity } from '../engine/simulation';
import type { FormationType, FactionId } from '../data/types';
import { UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import { isAntiFighterWeapon } from '../engine/rules';

const DEFAULT_MAX_ACTIVE_WARSHIPS = 20;

export type TacticalPlan =
  | 'hold'
  | 'advance'
  | 'flank'
  | 'kite'
  | 'retreat'
  | 'defend'
  | 'recon';

export type TacticalUnitRole =
  | 'base'
  | 'command'
  | 'carrier'
  | 'artillery'
  | 'vanguard'
  | 'line'
  | 'escort'
  | 'recon';

export interface TacticalAIDebugInfo {
  personality: 'aggressive' | 'cautious';
  plan: TacticalPlan;
  formation: FormationType;
  reason: string;
  lineCount: number;
  escortCount: number;
  retreatingCount: number;
}

export interface BacklineSlot {
  id: number;
  x: number;
  y: number;
  desiredHeading: number;
}

export interface BattlePostureInput {
  myPower: number;
  hostilePower: number;
  defeatOdds: number;
  difficulty: 'easy' | 'normal' | 'hard';
  personality: 'aggressive' | 'cautious';
  hasBase: boolean;
  baseUnderThreat: boolean;
  hasCarriers: boolean;
  avgHpFrac: number;
  visibleHostileCount: number;
  unidentifiedHostileCount: number;
  openZoneCount: number;
}

export interface BattlePostureDecision {
  plan: TacticalPlan;
  formation: FormationType;
  reason: string;
  wantReconWings: boolean;
  stageDistanceFromThreat: number;
}

export interface SkirmishReinforcementInput {
  deckUnitIds: string[];
  credits: number;
  myPower: number;
  hostilePower: number;
  myActiveCount: number;
  hostileCount: number;
  vanguardCount: number;
  reconCount: number;
  escortCount: number;
  vipCount: number;
  unidentifiedEnemyCount: number;
  reserveCount: number;
  maxActiveWarships?: number;
  enemyCarrierOrFighterCount?: number;
  enemyCapitalCount?: number;
}

const RECON_UNIT_IDS = new Set([
  'ghost',
  'hornet',
  'wasp',
  'spark',
  'phantom',
  'wisp',
  'seer',
  'stalker',
]);

const ESCORT_UNIT_IDS = new Set([
  'vindicator',
  'bastion',
  'aegis',
  'concrete',
  'providence',
  'sentinel',
  'halcyon',
]);

export function getShipMaxCombatRange(unitId: string): number {
  const def = UNITS[unitId];
  if (!def) return 450;
  let maxRange = 0;
  let maxRangeWithSuper = 0;
  for (let i = 0; i < def.hardpoints.length; i++) {
    const w = WEAPONS[def.hardpoints[i].weaponId];
    if (w && !isAntiFighterWeapon(w)) {
      if (w.range > maxRangeWithSuper) maxRangeWithSuper = w.range;
      if (w.kind !== 'supercannon' && w.range > maxRange) {
        maxRange = w.range;
      }
    }
  }
  if (maxRange > 0) return maxRange;
  return maxRangeWithSuper > 0 ? maxRangeWithSuper : 450;
}

export function classifyTacticalRole(
  unitId: string,
  maxWeaponRange: number,
  maxDurability: number,
): TacticalUnitRole {
  const def = UNITS[unitId];
  if (!def || def.shipClass === 'base' || def.shipClass === 'structure') return 'base';
  if (def.isCommandShip) return 'command';
  if (def.hangars.length > 0) return 'carrier';

  const isTank =
    def.shipClass === 'capital' ||
    (def.shipClass === 'cruiser' && maxDurability >= 1400);
  if (isTank) return 'vanguard';

  if (maxWeaponRange >= 920) return 'artillery';

  if (RECON_UNIT_IDS.has(unitId) || (def.shipClass === 'corvette' && def.sensorRange >= 800)) {
    return 'recon';
  }
  if (ESCORT_UNIT_IDS.has(unitId) || def.shipClass === 'corvette') {
    return 'escort';
  }
  return 'line';
}

function clampCoord(val: number, min: number, max: number): number {
  if (max <= min) return (min + max) * 0.5;
  return Math.max(min, Math.min(max, val));
}

export interface TargetPriorityCandidate {
  shield: number;
  maxShield: number;
  hull: number;
  maxHull: number;
  subsystemEngine: number;
  subsystemWeapon: number;
  speed: number;
  isCarrier: boolean;
  isCapitalOrBase: boolean;
}

/**
 * Selects optimal subsystem targeting priority based on enemy shield/armor/subsystem telemetry.
 */
export function chooseTargetPriorityForEnemy(
  target: TargetPriorityCandidate,
): 'balanced' | 'engines' | 'shields' | 'weapons' {
  if (target.maxShield > 0 && target.shield / target.maxShield > 0.35) {
    return 'shields';
  }
  if ((target.isCarrier || target.speed >= 42) && target.subsystemEngine > 42) {
    return 'engines';
  }
  if (target.isCapitalOrBase && target.subsystemWeapon > 40 && target.hull / Math.max(1, target.maxHull) > 0.3) {
    return 'weapons';
  }
  return 'balanced';
}

export interface RoleTargetCandidate {
  id: number;
  x: number;
  y: number;
  shipClass: string;
  threatRating: number;
  hpFrac: number;
  shieldFrac: number;
  hasHangars: boolean;
  isMarked: boolean;
  speed: number;
  isStarfighter: boolean;
}

/**
 * Picks role-matched target from visible hostile pool:
 * - Vanguard & Line concentrate fire on wounded, marked, or base-threatening hulls
 * - Artillery snipes high-value capitals, carriers, and bases at standoff
 * - Escorts intercept bombers, corvettes, and flanking raiders menacing friendly VIPs
 */
export function pickRoleTarget(params: {
  role: TacticalUnitRole;
  shipX: number;
  shipY: number;
  maxWeaponRange: number;
  anchorX: number;
  anchorY: number;
  vipPos?: { x: number; y: number } | null;
  candidates: RoleTargetCandidate[];
}): RoleTargetCandidate | null {
  const { role, shipX, shipY, maxWeaponRange, anchorX, anchorY, vipPos, candidates } = params;
  if (candidates.length === 0) return null;

  let best: RoleTargetCandidate | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const distFromShip = Math.hypot(c.x - shipX, c.y - shipY);
    const distFromAnchor = Math.hypot(c.x - anchorX, c.y - anchorY);
    let score = c.threatRating * 1.2;

    if (c.isMarked) score += 28;
    if (c.hpFrac < 0.45) score += 36;
    if (distFromAnchor <= 1650) score += 42;

    if (role === 'artillery') {
      if (c.isStarfighter) score -= 95;
      else if (c.shipClass === 'corvette') score -= 28;
      if (c.shipClass === 'capital') score += 46;
      else if (c.shipClass === 'base') score += 38;
      else if (c.shipClass === 'cruiser') score += 16;
      if (c.hasHangars) score += 26;
      if (distFromShip <= maxWeaponRange * 1.15) score += 22;
      else score -= (distFromShip - maxWeaponRange) * 0.03;
    } else if (role === 'escort') {
      const refX = vipPos ? vipPos.x : anchorX;
      const refY = vipPos ? vipPos.y : anchorY;
      const distToVip = Math.hypot(c.x - refX, c.y - refY);
      if (distToVip < 950) score += 72;
      else score -= distToVip * 0.035;
      if (c.shipClass === 'bomber' || c.shipClass === 'corvette' || c.shipClass === 'frigate') score += 34;
      if (c.isStarfighter) score += 14;
      score -= distFromShip * 0.02;
    } else {
      // Vanguard & Line: focus fire on frontline threats & wounded targets in weapon corridor
      if (c.isStarfighter) score -= 50;
      if (c.shipClass === 'capital') score += 24;
      else if (c.shipClass === 'cruiser') score += 14;
      if (c.hasHangars) score += 16;
      if (c.shieldFrac <= 0.15) score += 16;
      score -= distFromShip * 0.022 + distFromAnchor * 0.008;
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return best;
}

/**
 * Computes separated, staggered backline positions for all Admiral Command Ships of a faction
 * so multiple Command Ships hold distinct rear sectors instead of clumping together.
 */
export function computeCommandShipBacklineSlots(params: {
  commandShips: Array<{ id: number; x: number; y: number }>;
  anchorX: number;
  anchorY: number;
  combatCenterX: number;
  combatCenterY: number;
  threatX: number;
  threatY: number;
  hostiles?: Array<{ x: number; y: number }>;
  avoidObstacles?: Array<{ x: number; y: number; minDist?: number }>;
  worldW: number;
  worldH: number;
  minThreatStandoff?: number;
  lateralSpacing?: number;
  staggerDepth?: number;
}): Map<number, BacklineSlot> {
  const out = new Map<number, BacklineSlot>();
  const {
    commandShips,
    anchorX,
    anchorY,
    combatCenterX,
    combatCenterY,
    threatX,
    threatY,
    hostiles = [],
    avoidObstacles = [],
    worldW,
    worldH,
    minThreatStandoff = 1580,
    lateralSpacing = 440,
    staggerDepth = 160,
  } = params;

  if (commandShips.length === 0) return out;

  const sorted = [...commandShips].sort((a, b) => a.id - b.id);
  const toThreat = Math.atan2(threatY - anchorY, threatX - anchorX);
  const awayAngle = toThreat + Math.PI;
  const fwdX = Math.cos(toThreat);
  const fwdY = Math.sin(toThreat);
  const awayX = Math.cos(awayAngle);
  const awayY = Math.sin(awayAngle);
  const perpX = -fwdY;
  const perpY = fwdX;

  const combatDistFromThreat = Math.hypot(combatCenterX - threatX, combatCenterY - threatY);
  const anchorDistFromThreat = Math.hypot(anchorX - threatX, anchorY - threatY);
  // Hold behind the combat line AND maintain standoff from threat without running off the map
  const desiredThreatBackDist = Math.max(
    minThreatStandoff,
    Math.min(Math.max(anchorDistFromThreat + 260, minThreatStandoff), combatDistFromThreat + 560),
  );

  const margin = 260;
  const rawSlots: BacklineSlot[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const cs = sorted[i];
    const latIndex = i - (sorted.length - 1) * 0.5;
    const lateral = latIndex * lateralSpacing;
    const depthOffset = (i % 2 === 0 ? 0 : 1) * staggerDepth;

    let sx = threatX + awayX * (desiredThreatBackDist + depthOffset) + perpX * lateral;
    let sy = threatY + awayY * (desiredThreatBackDist + depthOffset) + perpY * lateral;

    // Pull further back along its own lane if any hostile closes within danger range
    let nearestThreatDistSq = Infinity;
    for (let hi = 0; hi < hostiles.length; hi++) {
      const h = hostiles[hi];
      const dx = h.x - cs.x;
      const dy = h.y - cs.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < nearestThreatDistSq) nearestThreatDistSq = dSq;
    }
    if (nearestThreatDistSq < 700 * 700) {
      sx = cs.x + awayX * 440 + perpX * (latIndex * 90);
      sy = cs.y + awayY * 440 + perpY * (latIndex * 90);
    }

    rawSlots.push({
      id: cs.id,
      x: clampCoord(sx, margin, worldW - margin),
      y: clampCoord(sy, margin, worldH - margin),
      desiredHeading: toThreat,
    });
  }

  // Enforce hard minimum pairwise separation AND clear nearby bases/allied Command Ships
  const minSep = Math.max(340, lateralSpacing * 0.82);
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < rawSlots.length; i++) {
      const a = rawSlots[i];
      for (let oi = 0; oi < avoidObstacles.length; oi++) {
        const ob = avoidObstacles[oi];
        const minOb = ob.minDist ?? 360;
        const dx = a.x - ob.x;
        const dy = a.y - ob.y;
        const d = Math.hypot(dx, dy);
        if (d < minOb) {
          const push = minOb - d;
          const ux = d > 1e-3 ? dx / d : awayX;
          const uy = d > 1e-3 ? dy / d : awayY;
          a.x = clampCoord(a.x + ux * push, margin, worldW - margin);
          a.y = clampCoord(a.y + uy * push, margin, worldH - margin);
        }
      }
      for (let j = i + 1; j < rawSlots.length; j++) {
        const b = rawSlots[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < minSep) {
          const push = (minSep - d) * 0.52;
          const ux = d > 1e-3 ? dx / d : perpX;
          const uy = d > 1e-3 ? dy / d : perpY;
          a.x = clampCoord(a.x - ux * push, margin, worldW - margin);
          a.y = clampCoord(a.y - uy * push, margin, worldH - margin);
          b.x = clampCoord(b.x + ux * push, margin, worldW - margin);
          b.y = clampCoord(b.y + uy * push, margin, worldH - margin);
        }
      }
    }
  }

  for (const sl of rawSlots) {
    out.set(sl.id, sl);
  }
  return out;
}

/**
 * Evaluates overarching tactical posture: when to recon, defend base, kite/withdraw,
 * stage a coherent line, or strike/flank in force.
 */
export function evaluateBattlePosture(input: BattlePostureInput): BattlePostureDecision {
  const {
    myPower,
    hostilePower,
    defeatOdds,
    difficulty,
    personality,
    hasBase,
    baseUnderThreat,
    hasCarriers,
    avgHpFrac,
    visibleHostileCount,
    unidentifiedHostileCount,
    openZoneCount,
  } = input;

  const powerRatio = myPower / Math.max(1, hostilePower);

  // Overwhelming defeat without a home base (only when not playing Domination zones) -> coordinated withdrawal
  if (difficulty !== 'easy' && defeatOdds >= 0.8 && !hasBase && openZoneCount === 0) {
    return {
      plan: 'retreat',
      formation: 'screen',
      reason: `Overwhelming defeat odds (${Math.round(defeatOdds * 100)}%) — withdrawing`,
      wantReconWings: false,
      stageDistanceFromThreat: 1600,
    };
  }

  // Hostile spearhead threatening home base -> pull battleline back to shield station
  if (baseUnderThreat && hasBase) {
    return {
      plan: 'defend',
      formation: 'screen',
      reason: 'Defending home base perimeter against incoming strike',
      wantReconWings: unidentifiedHostileCount > 0,
      stageDistanceFromThreat: 780,
    };
  }

  // Limited intelligence / cloaked contacts -> launch recon before blind charge
  if (
    visibleHostileCount === 0 ||
    (unidentifiedHostileCount >= Math.max(2, Math.ceil(visibleHostileCount * 0.5)) && powerRatio < 1.3)
  ) {
    return {
      plan: 'recon',
      formation: 'screen',
      reason:
        openZoneCount > 0
          ? 'Deploying recon wings & skirmishers to locate threats and contest zones'
          : 'Deploying recon wings ahead of staged battleline',
      wantReconWings: true,
      stageDistanceFromThreat: 1180,
    };
  }

  // Noticeably outnumbered -> kite/defend at standoff rather than feeding ships piecemeal
  if (powerRatio < 0.78) {
    return {
      plan: 'kite',
      formation: 'screen',
      reason: 'Outnumbered — holding defensive standoff and bleeder kite line',
      wantReconWings: unidentifiedHostileCount > 0,
      stageDistanceFromThreat: 1160,
    };
  }

  // Carrier fleet under cautious doctrine or moderate hull wear -> screen carriers
  if (hasCarriers && (avgHpFrac < 0.72 || personality === 'cautious')) {
    const kite = powerRatio < 0.92;
    return {
      plan: kite ? 'kite' : 'hold',
      formation: 'screen',
      reason: kite ? 'Screening carriers & kiting threat' : 'Holding carrier screen line',
      wantReconWings: false,
      stageDistanceFromThreat: kite ? 1120 : 940,
    };
  }

  // Superior power & aggressive doctrine -> coordinated flanking strike
  if (powerRatio >= 1.15 && personality === 'aggressive') {
    return {
      plan: 'flank',
      formation: difficulty === 'hard' ? 'wedge' : 'pincer',
      reason: 'Decisive advantage — pressing coordinated flanking strike',
      wantReconWings: false,
      stageDistanceFromThreat: 620,
    };
  }

  if (powerRatio >= 0.92 || personality === 'aggressive') {
    return {
      plan: 'advance',
      formation: 'line_of_battle',
      reason: 'Coordinated layered Line of Battle advance',
      wantReconWings: false,
      stageDistanceFromThreat: 680,
    };
  }

  return {
    plan: 'hold',
    formation: 'line_of_battle',
    reason: 'Staging cohesive battle line before engagement',
    wantReconWings: unidentifiedHostileCount > 0,
    stageDistanceFromThreat: 920,
  };
}

export interface LayeredFormationShip {
  id: number;
  unitId: string;
  role: TacticalUnitRole;
  radius: number;
  maxWeaponRange: number;
  hpFrac: number;
  shieldFrac: number;
  hasShields: boolean;
  x?: number;
  y?: number;
}

export interface LayeredOrderAssignment {
  id: number;
  order: 'attack' | 'defend' | 'move' | 'escort' | 'retreat';
  orderX: number;
  orderY: number;
  orderTargetId: number | null;
  desiredHeading?: number;
  isDisengaging: boolean;
}

/**
 * Computes coherent multi-echelon battle positions along the real engagement vector:
 * - Vanguard (First Line tanks) leads in front
 * - Line cruisers/frigates stagger behind vanguard firing gaps
 * - Artillery sits at long-range standoff behind Line and kites if rushed
 * - Carriers hold deep rear launching air cover and kite away from closing threats
 * - Recon & agile skirmishers contest open capture zones
 * - Battered warships with depleted shields pull back to regenerate safely
 * - Final pairwise + obstacle separation ensures friendly/allied ships never get overlapping slots
 */
export function computeLayeredFormationAssignments(params: {
  ships: LayeredFormationShip[];
  anchorX: number;
  anchorY: number;
  threatX: number;
  threatY: number;
  focusTargetId: number | null;
  openZones: Array<{ x: number; y: number }>;
  posture: BattlePostureDecision;
  vipId: number | null;
  worldW: number;
  worldH: number;
  avoidObstacles?: Array<{ x: number; y: number; minDist?: number }>;
  hostiles?: Array<{ x: number; y: number }>;
  targetByShipId?: Map<number, number>;
}): Map<number, LayeredOrderAssignment> {
  const {
    ships,
    anchorX,
    anchorY,
    threatX,
    threatY,
    focusTargetId,
    openZones,
    posture,
    vipId,
    worldW,
    worldH,
    avoidObstacles = [],
    hostiles = [],
    targetByShipId,
  } = params;

  const out = new Map<number, LayeredOrderAssignment>();
  const margin = 260;

  const engageAngle = Math.atan2(threatY - anchorY, threatX - anchorX);
  const fwdX = Math.cos(engageAngle);
  const fwdY = Math.sin(engageAngle);
  const perpX = -fwdY;
  const perpY = fwdX;

  const distAnchorToThreat = Math.hypot(threatX - anchorX, threatY - anchorY);

  // Stage center sits either defending near anchor or at planned standoff from threat
  const stageFromThreat =
    posture.plan === 'defend'
      ? Math.max(460, distAnchorToThreat - 640)
      : Math.min(Math.max(480, posture.stageDistanceFromThreat), Math.max(480, distAnchorToThreat - 220));

  const stageX = clampCoord(threatX - fwdX * stageFromThreat, margin + 120, worldW - margin - 120);
  const stageY = clampCoord(threatY - fwdY * stageFromThreat, margin + 120, worldH - margin - 120);

  const vanguard: LayeredFormationShip[] = [];
  const line: LayeredFormationShip[] = [];
  const artillery: LayeredFormationShip[] = [];
  const carriers: LayeredFormationShip[] = [];
  const escorts: LayeredFormationShip[] = [];
  const recons: LayeredFormationShip[] = [];

  for (const s of ships) {
    if (s.role === 'base' || s.role === 'command') continue;

    // Smart ship-level tactical withdrawal: heavily battered ships with depleted shields step behind the line to recover
    const needsRecovery =
      s.role !== 'carrier' &&
      posture.plan !== 'defend' &&
      ((s.hasShields && s.shieldFrac < 0.14 && s.hpFrac < 0.45) || (!s.hasShields && s.hpFrac < 0.3));
    if (needsRecovery) {
      const idx = out.size;
      const lat = ((idx % 5) - 2) * 230;
      const rx = clampCoord(stageX - fwdX * 820 + perpX * lat, margin, worldW - margin);
      const ry = clampCoord(stageY - fwdY * 820 + perpY * lat, margin, worldH - margin);
      out.set(s.id, {
        id: s.id,
        order: 'defend',
        orderX: rx,
        orderY: ry,
        orderTargetId: null,
        desiredHeading: engageAngle,
        isDisengaging: true,
      });
      continue;
    }

    switch (s.role) {
      case 'vanguard':
        vanguard.push(s);
        break;
      case 'line':
        line.push(s);
        break;
      case 'artillery':
        artillery.push(s);
        break;
      case 'carrier':
        carriers.push(s);
        break;
      case 'escort':
        escorts.push(s);
        break;
      case 'recon':
        recons.push(s);
        break;
    }
  }

  const getShipTarget = (id: number): number | null => targetByShipId?.get(id) ?? focusTargetId;

  const findNearestHostile = (sx: number, sy: number): { dx: number; dy: number; dist: number } | null => {
    let bestSq = Infinity;
    let bx = 0;
    let by = 0;
    for (let hi = 0; hi < hostiles.length; hi++) {
      const h = hostiles[hi];
      const dx = sx - h.x;
      const dy = sy - h.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestSq) {
        bestSq = dSq;
        bx = dx;
        by = dy;
      }
    }
    if (!Number.isFinite(bestSq)) return null;
    return { dx: bx, dy: by, dist: Math.sqrt(bestSq) };
  };

  // Capture Zone contester promotion: assign agile craft & available line cruisers/frigates to flip Domination flags
  const zoneContesterIds = new Set<number>();
  if (openZones.length > 0 && posture.plan !== 'defend') {
    const agilePool: LayeredFormationShip[] = [
      ...recons.filter((s) => s.hpFrac > 0.4),
      ...escorts.filter((s) => s.hpFrac > 0.48),
      ...(recons.length + escorts.length < openZones.length
        ? line.filter((s) => s.hpFrac > 0.48 && s.radius <= 36)
        : []),
      ...(recons.length + escorts.length === 0 && line.length <= 1
        ? vanguard.filter((s) => s.hpFrac > 0.55)
        : []),
    ];
    const maxZoneRunners = Math.min(openZones.length, 3);
    const assignedZones: Array<{ x: number; y: number }> = [];
    for (let zi = 0; zi < maxZoneRunners && agilePool.length > 0; zi++) {
      const z = openZones[zi % openZones.length];
      let bestIdx = 0;
      let bestD = Infinity;
      for (let ai = 0; ai < agilePool.length; ai++) {
        const cand = agilePool[ai];
        const d = cand.x !== undefined && cand.y !== undefined ? Math.hypot(cand.x - z.x, cand.y - z.y) : ai * 10;
        if (d < bestD) {
          bestD = d;
          bestIdx = ai;
        }
      }
      const chosen = agilePool.splice(bestIdx, 1)[0];
      zoneContesterIds.add(chosen.id);
      const dupCount = assignedZones.filter((az) => Math.hypot(az.x - z.x, az.y - z.y) < 40).length;
      assignedZones.push(z);
      const latSpread = dupCount > 0 ? (dupCount % 2 === 0 ? -1 : 1) * 140 : 0;
      out.set(chosen.id, {
        id: chosen.id,
        order: 'move',
        orderX: clampCoord(z.x + perpX * latSpread, margin, worldW - margin),
        orderY: clampCoord(z.y + perpY * latSpread, margin, worldH - margin),
        orderTargetId: null,
        isDisengaging: false,
      });
    }
  }

  const placeLineRow = (
    group: LayeredFormationShip[],
    forwardOffset: number,
    baseSpacing: number,
    staggerHalfStep: boolean,
    isFlankable: boolean,
  ) => {
    const sorted = [...group].filter((s) => !zoneContesterIds.has(s.id)).sort((a, b) => a.id - b.id);
    const n = sorted.length;
    for (let i = 0; i < n; i++) {
      const sh = sorted[i];
      const latIndex = i - (n - 1) * 0.5 + (staggerHalfStep ? 0.5 : 0);
      let lateral = latIndex * baseSpacing;
      let fwd = forwardOffset - Math.abs(latIndex) * (posture.formation === 'wedge' ? 95 : 18);

      if (isFlankable && posture.plan === 'flank') {
        const wingSign = i % 2 === 0 ? -1 : 1;
        lateral = wingSign * (520 + Math.floor(i / 2) * 210);
        fwd = forwardOffset + 90;
      }

      const tx = clampCoord(stageX + fwdX * fwd + perpX * lateral, margin, worldW - margin);
      const ty = clampCoord(stageY + fwdY * fwd + perpY * lateral, margin, worldH - margin);
      const tgt = getShipTarget(sh.id);
      out.set(sh.id, {
        id: sh.id,
        order: tgt !== null ? 'attack' : 'defend',
        orderX: tx,
        orderY: ty,
        orderTargetId: tgt,
        desiredHeading: engageAngle,
        isDisengaging: false,
      });
    }
  };

  // First Line: Vanguard armored tanks push forward (+260 from stage center)
  placeLineRow(vanguard, 260, 235, false, false);

  // Second Line: Medium cruisers/frigates stagger into firing gaps (-70 behind vanguard)
  placeLineRow(line, -70, 215, vanguard.length > 0 && line.length > 0, true);

  // Third Line: Artillery holds optimal long-range standoff behind Line, kiting if rushed
  const artSorted = [...artillery].sort((a, b) => a.id - b.id);
  for (let i = 0; i < artSorted.length; i++) {
    const sh = artSorted[i];
    const lat = (i - (artSorted.length - 1) * 0.5) * 245;
    const standDist = Math.max(400, sh.maxWeaponRange * 0.85 - stageFromThreat);
    let tx = clampCoord(stageX - fwdX * standDist + perpX * lat, margin, worldW - margin);
    let ty = clampCoord(stageY - fwdY * standDist + perpY * lat, margin, worldH - margin);
    let kiteOrder: 'attack' | 'defend' = getShipTarget(sh.id) !== null ? 'attack' : 'defend';
    if (sh.x !== undefined && sh.y !== undefined) {
      const threatNear = findNearestHostile(sh.x, sh.y);
      if (threatNear && threatNear.dist < 470 && threatNear.dist > 1) {
        const pullBack = 520 - threatNear.dist;
        tx = clampCoord(sh.x + (threatNear.dx / threatNear.dist) * (pullBack + 240) + perpX * (lat * 0.25), margin, worldW - margin);
        ty = clampCoord(sh.y + (threatNear.dy / threatNear.dist) * (pullBack + 240) + perpY * (lat * 0.25), margin, worldH - margin);
        kiteOrder = 'defend';
      }
    }
    const tgt = getShipTarget(sh.id);
    out.set(sh.id, {
      id: sh.id,
      order: kiteOrder,
      orderX: tx,
      orderY: ty,
      orderTargetId: kiteOrder === 'defend' ? null : tgt,
      desiredHeading: engageAngle,
      isDisengaging: kiteOrder === 'defend' && sh.hpFrac < 0.45,
    });
  }

  // Deep Rear: Carriers hold deep standoff well behind artillery, spread laterally, and actively kite approaching threats
  const carSorted = [...carriers].sort((a, b) => a.id - b.id);
  for (let i = 0; i < carSorted.length; i++) {
    const sh = carSorted[i];
    const lat = (i - (carSorted.length - 1) * 0.5) * 345;
    const back = 960 + (i % 2) * 160;
    let tx = clampCoord(stageX - fwdX * back + perpX * lat, margin, worldW - margin);
    let ty = clampCoord(stageY - fwdY * back + perpY * lat, margin, worldH - margin);
    if (sh.x !== undefined && sh.y !== undefined) {
      const threatNear = findNearestHostile(sh.x, sh.y);
      if (threatNear && threatNear.dist < 820 && threatNear.dist > 1) {
        tx = clampCoord(sh.x + (threatNear.dx / threatNear.dist) * 620 + perpX * ((i % 2 === 0 ? -1 : 1) * 140), margin, worldW - margin);
        ty = clampCoord(sh.y + (threatNear.dy / threatNear.dist) * 620 + perpY * ((i % 2 === 0 ? -1 : 1) * 140), margin, worldH - margin);
      }
    }
    out.set(sh.id, {
      id: sh.id,
      order: 'defend',
      orderX: tx,
      orderY: ty,
      orderTargetId: null,
      desiredHeading: engageAngle,
      isDisengaging: false,
    });
  }

  // Remaining Recon ships sweep forward flanks
  const recSorted = [...recons].filter((s) => !zoneContesterIds.has(s.id)).sort((a, b) => a.id - b.id);
  for (let i = 0; i < recSorted.length; i++) {
    const sh = recSorted[i];
    const side = i % 2 === 0 ? -1 : 1;
    const lat = side * (580 + Math.floor(i / 2) * 240);
    const fwd = posture.plan === 'recon' ? 320 : 120;
    out.set(sh.id, {
      id: sh.id,
      order: 'move',
      orderX: clampCoord(stageX + fwdX * fwd + perpX * lat, margin, worldW - margin),
      orderY: clampCoord(stageY + fwdY * fwd + perpY * lat, margin, worldH - margin),
      orderTargetId: null,
      isDisengaging: false,
    });
  }

  // Escorts: screen VIPs when defending/kiting/screening, or intercept flankers/raiders
  const escSorted = [...escorts].filter((s) => !zoneContesterIds.has(s.id)).sort((a, b) => a.id - b.id);
  const remainingLine: LayeredFormationShip[] = [];
  for (let i = 0; i < escSorted.length; i++) {
    const sh = escSorted[i];
    if (vipId !== null && (posture.formation === 'screen' || i % 2 === 0)) {
      out.set(sh.id, {
        id: sh.id,
        order: 'escort',
        orderX: stageX,
        orderY: stageY,
        orderTargetId: vipId,
        isDisengaging: false,
      });
    } else {
      remainingLine.push(sh);
    }
  }
  if (remainingLine.length > 0) {
    placeLineRow(remainingLine, -140, 210, false, true);
  }

  // Final multi-pass pairwise slot separation + obstacle clearance so no two ships share overlapping slots
  const radiusById = new Map<number, number>();
  for (const s of ships) radiusById.set(s.id, s.radius);
  const positioned = Array.from(out.values()).filter((o) => o.order !== 'escort');
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < positioned.length; i++) {
      const a = positioned[i];
      const radA = radiusById.get(a.id) ?? 26;
      for (let oi = 0; oi < avoidObstacles.length; oi++) {
        const ob = avoidObstacles[oi];
        const minOb = (ob.minDist ?? 260) + radA * 1.4;
        const dx = a.orderX - ob.x;
        const dy = a.orderY - ob.y;
        const d = Math.hypot(dx, dy);
        if (d < minOb) {
          const push = minOb - d;
          const ux = d > 1e-3 ? dx / d : -fwdX;
          const uy = d > 1e-3 ? dy / d : -fwdY;
          a.orderX = clampCoord(a.orderX + ux * push, margin, worldW - margin);
          a.orderY = clampCoord(a.orderY + uy * push, margin, worldH - margin);
        }
      }
      for (let j = i + 1; j < positioned.length; j++) {
        const b = positioned[j];
        const radB = radiusById.get(b.id) ?? 26;
        const minSep = Math.max(155, (radA + radB) * 2.4 + 68);
        const dx = b.orderX - a.orderX;
        const dy = b.orderY - a.orderY;
        const d = Math.hypot(dx, dy);
        if (d < minSep) {
          const push = (minSep - d) * 0.52;
          const ux = d > 1e-3 ? dx / d : perpX;
          const uy = d > 1e-3 ? dy / d : perpY;
          a.orderX = clampCoord(a.orderX - ux * push, margin, worldW - margin);
          a.orderY = clampCoord(a.orderY - uy * push, margin, worldH - margin);
          b.orderX = clampCoord(b.orderX + ux * push, margin, worldW - margin);
          b.orderY = clampCoord(b.orderY + uy * push, margin, worldH - margin);
        }
      }
    }
  }

  return out;
}

/**
 * Smart Skirmish economy selector with reserve preservation and role counter-buying.
 */
export function chooseSkirmishReinforcement(input: SkirmishReinforcementInput): string | null {
  const {
    deckUnitIds,
    credits,
    myPower,
    hostilePower,
    myActiveCount,
    hostileCount,
    vanguardCount,
    reconCount,
    escortCount,
    vipCount,
    unidentifiedEnemyCount,
    reserveCount,
    maxActiveWarships = DEFAULT_MAX_ACTIVE_WARSHIPS,
    enemyCarrierOrFighterCount = 0,
    enemyCapitalCount = 0,
  } = input;

  if (deckUnitIds.length === 0) return null;
  if (reserveCount >= 6) return null;

  const powerRatio = myPower / Math.max(1, hostilePower);
  const behind = powerRatio < 0.85 || myActiveCount + 2 < hostileCount;
  const comfortableLead = powerRatio >= 1.25 && myActiveCount >= hostileCount;
  const atCap = myActiveCount >= maxActiveWarships;

  // Economic preservation: hold emergency credits when leading or capped instead of bleeding dry
  const reserveBuffer = behind ? 0 : atCap ? 520 : comfortableLead || myActiveCount >= maxActiveWarships - 3 ? 380 : 140;

  const needRecon = reconCount === 0 && unidentifiedEnemyCount > 0;
  const needVanguard = vanguardCount < Math.max(1, Math.floor(myActiveCount / 4));
  const needEscort = vipCount > 0 && escortCount < vipCount;
  const heavyEnemyAir = enemyCarrierOrFighterCount >= 2;
  const heavyEnemyCapitals = enemyCapitalCount >= 2;

  let bestId: string | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < deckUnitIds.length; i++) {
    const uid = deckUnitIds[i];
    const def = UNITS[uid];
    if (!def || def.shipClass === 'base' || def.shipClass === 'structure') continue;
    if (credits < def.cost + reserveBuffer) continue;
    if (atCap && def.shipClass !== 'capital' && def.shipClass !== 'cruiser') continue;

    const maxRange = getShipMaxCombatRange(uid);
    const maxDur = def.maxShield + def.maxArmor + def.maxHull;
    const role = classifyTacticalRole(uid, maxRange, maxDur);
    const hasAntiAir = def.hardpoints.some((hp) => {
      const w = WEAPONS[hp.weaponId];
      return w && isAntiFighterWeapon(w);
    });

    let score = def.threatRating * 1.15;
    if (needRecon && role === 'recon') score += 52;
    if (needVanguard && role === 'vanguard') score += 62;
    if (needEscort && role === 'escort') score += 45;
    if (heavyEnemyAir && (role === 'escort' || hasAntiAir)) score += 42;
    if (heavyEnemyCapitals && (role === 'vanguard' || role === 'artillery')) score += 32;
    if (credits >= 900 && (def.shipClass === 'capital' || def.shipClass === 'cruiser')) score += 28;
    if (comfortableLead && def.shipClass === 'corvette') score -= 24; // preserve slots & credits for heavy hulls

    // Slight cost-efficiency tie-breaker
    score += def.threatRating / Math.max(60, def.cost) * 18;

    if (score > bestScore) {
      bestScore = score;
      bestId = uid;
    }
  }

  return bestId;
}

/**
 * Fair Tactical Battle AI controller.
 * Manages ALL AI-controlled factions (primary rival, 3rd/4th FFA factions, 2v2 allied AI)
 * AND player fleets delegated to Admirals:
 * - Decides when to recon, defend, kite, flank, advance, or withdraw
 * - Arranges layered combat echelons instead of charging mindlessly
 * - Keeps Admiral Command Ships spaced apart in separate backline sectors
 * - Toggles AI carrier starfighter wings between Recon (No Attack) & Patrol Home Ship
 * - Preserves Skirmish Credits smartly rather than overspending blindly
 */
export class TacticalAI {
  private timer = 0;
  private personality: 'aggressive' | 'cautious' = 'cautious';
  private debugInfo: TacticalAIDebugInfo = {
    personality: 'cautious',
    plan: 'hold',
    formation: 'line_of_battle',
    reason: 'Awaiting contact',
    lineCount: 0,
    escortCount: 0,
    retreatingCount: 0,
  };

  public setPersonality(p: 'aggressive' | 'cautious'): void {
    this.personality = p;
  }

  public getDebugInfo(): TacticalAIDebugInfo {
    return this.debugInfo;
  }

  public update(sim: BattleSimulation, dt: number): void {
    if (sim.paused || sim.winner) return;
    this.timer -= dt;
    if (this.timer > 0) return;

    this.timer = sim.difficulty === 'hard' ? 1.2 : sim.difficulty === 'normal' ? 2.1 : 3.2;

    // 1. Run autonomous tactical sub-commander AI for player ships delegated to an Admiral
    this.updateDelegatedPlayerShips(sim);

    // 2. Drive every active AI faction (enemyFaction, thirdFaction, fourthFaction, and 2v2 allied AI)
    const factions = sim.getParticipatingFactions();
    for (let i = 0; i < factions.length; i++) {
      const fac = factions[i];
      if (fac === sim.playerFaction) continue;
      const info = this.updateFactionAI(sim, fac);
      if (fac === sim.enemyFaction) {
        this.debugInfo = info;
      }
    }
  }

  private updateFactionAI(sim: BattleSimulation, faction: FactionId): TacticalAIDebugInfo {
    const hostileShipsPre = sim.ships.filter(
      (s) => sim.areFactionsHostile(s.faction, faction) && s.dyingTimer <= 0,
    );
    const unidentifiedPre = hostileShipsPre.filter((s) => !sim.isShipVisibleToFaction(s, faction));

    // Skirmish Economy & Smart Reinforcement Purchase (runs first so newly spawned hulls get ordered this tick)
    if (sim.isSkirmishLoadoutBattle && !sim.isDemo && (sim.skirmishReinforceCooldown[faction] ?? 0) <= 0) {
      const myCombat = sim.ships.filter((s) => {
        if (s.faction !== faction || s.dyingTimer > 0) return false;
        const d = UNITS[s.unitId];
        return d && !d.isStarfighter && d.shipClass !== 'base' && d.shipClass !== 'structure';
      });
      const hostileCombat = hostileShipsPre.filter((s) => {
        const d = UNITS[s.unitId];
        return d && !d.isStarfighter && d.shipClass !== 'base' && d.shipClass !== 'structure';
      });
      let vanguardCount = 0;
      let reconCount = 0;
      let escortCount = 0;
      let vipCount = 0;
      for (const s of myCombat) {
        const role = classifyTacticalRole(s.unitId, getShipMaxCombatRange(s.unitId), s.maxShield + s.maxArmor + s.maxHull);
        if (role === 'vanguard') vanguardCount++;
        else if (role === 'recon') reconCount++;
        else if (role === 'escort') escortCount++;
        if (role === 'carrier' || role === 'command') vipCount++;
      }
      const myPower = sim.getFleetPower(faction);
      let hostilePow = 0;
      const countedHostileFactions = new Set<FactionId>();
      for (const h of hostileShipsPre) {
        if (!countedHostileFactions.has(h.faction)) {
          countedHostileFactions.add(h.faction);
          hostilePow += sim.getFleetPower(h.faction);
        }
      }
      const enemyCarrierOrFighterCount = hostileShipsPre.filter((s) => {
        const d = UNITS[s.unitId];
        return d && (d.hangars.length > 0 || d.isStarfighter);
      }).length;
      const enemyCapitalCount = hostileCombat.filter((s) => UNITS[s.unitId].shipClass === 'capital').length;

      const pickId = chooseSkirmishReinforcement({
        deckUnitIds: sim.skirmishLoadouts[faction] ?? [],
        credits: sim.credits[faction] ?? 0,
        myPower,
        hostilePower: Math.max(1, hostilePow),
        myActiveCount: myCombat.length,
        hostileCount: hostileCombat.length,
        vanguardCount,
        reconCount,
        escortCount,
        vipCount,
        unidentifiedEnemyCount: unidentifiedPre.length,
        reserveCount: sim.reinforcementReserves[faction]?.length ?? 0,
        enemyCarrierOrFighterCount,
        enemyCapitalCount,
      });
      if (pickId) {
        const res = sim.summonSkirmishReinforcement(faction, pickId);
        if (!res.error) {
          sim.skirmishReinforceCooldown[faction] =
            sim.difficulty === 'hard' ? 4.5 : sim.difficulty === 'normal' ? 7.5 : 11.5;
        }
      }
    }

    const myShips = sim.ships.filter((s) => s.faction === faction && s.dyingTimer <= 0);
    const hostileShips = sim.ships.filter(
      (s) => sim.areFactionsHostile(s.faction, faction) && s.dyingTimer <= 0,
    );
    const visibleHostiles = hostileShips.filter((s) => sim.isShipVisibleToFaction(s, faction));
    const unidentifiedHostiles = hostileShips.filter((s) => !sim.isShipVisibleToFaction(s, faction));

    if (myShips.length === 0 || (visibleHostiles.length === 0 && hostileShips.length === 0)) {
      return {
        personality: this.personality,
        plan: 'hold',
        formation: faction === sim.enemyFaction ? sim.enemyFormation : 'line_of_battle',
        reason: 'Scanning for contacts',
        lineCount: 0,
        escortCount: 0,
        retreatingCount: 0,
      };
    }

    const myBase = myShips.find((s) => UNITS[s.unitId].shipClass === 'base');
    const myCombatShips = myShips.filter((s) => {
      const d = UNITS[s.unitId];
      return d && !d.isStarfighter && d.shipClass !== 'base' && d.shipClass !== 'structure';
    });

    const myPower = sim.getFleetPower(faction);
    let enemyPower = 1;
    const seenHostileFactions = new Set<FactionId>();
    for (const h of hostileShips) {
      if (!seenHostileFactions.has(h.faction)) {
        seenHostileFactions.add(h.faction);
        enemyPower += sim.getFleetPower(h.faction);
      }
    }
    const defeatOdds = enemyPower / Math.max(1, myPower + enemyPower);

    const baseUnderThreat = Boolean(
      myBase &&
        visibleHostiles.some(
          (e) => (e.x - myBase.x) ** 2 + (e.y - myBase.y) ** 2 <= 1450 * 1450,
        ),
    );
    const hasCarriers = myCombatShips.some((s) => UNITS[s.unitId].hangars.length > 0 && UNITS[s.unitId].shipClass === 'capital');
    const avgHpFrac =
      myCombatShips.length > 0
        ? myCombatShips.reduce((a, s) => a + s.hull / Math.max(1, s.maxHull), 0) / myCombatShips.length
        : 1;
    const openZones = sim.captureZones.filter((z) => !z.owner || sim.areFactionsHostile(z.owner, faction));

    const posture = evaluateBattlePosture({
      myPower,
      hostilePower: enemyPower,
      defeatOdds,
      difficulty: sim.difficulty,
      personality: this.personality,
      hasBase: Boolean(myBase),
      baseUnderThreat,
      hasCarriers,
      avgHpFrac,
      visibleHostileCount: visibleHostiles.length,
      unidentifiedHostileCount: unidentifiedHostiles.length,
      openZoneCount: openZones.length,
    });

    if (faction === sim.enemyFaction) {
      sim.enemyFormation = posture.formation;
    }

    // Manage AI Carrier wings: launch recalled wings & toggle Recon (No Attack) when scouting is needed
    this.manageCarrierReconWings(sim, myShips, visibleHostiles, unidentifiedHostiles.length, posture.wantReconWings);

    // Choose focus target: prioritize nearest high-value threat
    const anchorX = myBase
      ? myBase.x
      : myCombatShips.length > 0
        ? myCombatShips.reduce((a, s) => a + s.x, 0) / myCombatShips.length
        : sim.worldW * 0.5;
    const anchorY = myBase
      ? myBase.y
      : myCombatShips.length > 0
        ? myCombatShips.reduce((a, s) => a + s.y, 0) / myCombatShips.length
        : sim.worldH * 0.5;

    const targetPool = visibleHostiles.length > 0 ? visibleHostiles : hostileShips;
    const roleCandidates: RoleTargetCandidate[] = targetPool.map((e) => {
      const d = UNITS[e.unitId];
      return {
        id: e.id,
        x: e.x,
        y: e.y,
        shipClass: d.shipClass,
        threatRating: d.threatRating,
        hpFrac: e.hull / Math.max(1, e.maxHull),
        shieldFrac: e.maxShield > 0 ? e.shield / e.maxShield : 0,
        hasHangars: d.hangars.length > 0,
        isMarked: e.markedTimer > 0,
        speed: d.speed,
        isStarfighter: d.isStarfighter,
      };
    });

    const pickedMain = pickRoleTarget({
      role: 'vanguard',
      shipX: anchorX,
      shipY: anchorY,
      maxWeaponRange: 900,
      anchorX,
      anchorY,
      candidates: roleCandidates,
    });
    const focusTarget = pickedMain ? targetPool.find((e) => e.id === pickedMain.id) ?? targetPool[0] : targetPool[0];

    const threatX = focusTarget ? focusTarget.x : sim.worldW * 0.5;
    const threatY = focusTarget ? focusTarget.y : sim.worldH * 0.5;
    const retreatAnchorX = myBase ? myBase.x : anchorX;
    const retreatAnchorY = myBase ? myBase.y : anchorY;

    let lineCount = 0;
    let escortCount = 0;
    let retreatingCount = 0;

    // Handle Full Fleet Retreat cleanly
    if (posture.plan === 'retreat') {
      for (const s of myCombatShips) {
        s.order = 'retreat';
        s.orderX = retreatAnchorX;
        s.orderY = retreatAnchorY;
        s.retreatTimer = Math.max(s.retreatTimer, 4.5);
        retreatingCount++;
      }
      return {
        personality: this.personality,
        plan: posture.plan,
        formation: posture.formation,
        reason: posture.reason,
        lineCount: 0,
        escortCount: 0,
        retreatingCount,
      };
    }

    // Separate Admiral Command Ships along wide perpendicular backline channels
    const cmdShips = myCombatShips.filter((s) => UNITS[s.unitId].isCommandShip && s.order !== 'retreat');
    const nonCmdCombat = myCombatShips.filter((s) => !UNITS[s.unitId].isCommandShip && s.order !== 'retreat');
    const combatCenterX =
      nonCmdCombat.length > 0 ? nonCmdCombat.reduce((a, s) => a + s.x, 0) / nonCmdCombat.length : anchorX;
    const combatCenterY =
      nonCmdCombat.length > 0 ? nonCmdCombat.reduce((a, s) => a + s.y, 0) / nonCmdCombat.length : anchorY;

    const alliedObstacles = sim.ships
      .filter(
        (o) =>
          o.dyingTimer <= 0 &&
          o.faction !== faction &&
          sim.areFactionsAllied(o.faction, faction) &&
          !UNITS[o.unitId].isStarfighter,
      )
      .map((o) => ({
        x: o.x,
        y: o.y,
        minDist: UNITS[o.unitId].isCommandShip || UNITS[o.unitId].shipClass === 'base' ? 380 : 210,
      }));
    if (myBase) alliedObstacles.push({ x: myBase.x, y: myBase.y, minDist: 320 });

    if (cmdShips.length > 0) {
      const cmdSlots = computeCommandShipBacklineSlots({
        commandShips: cmdShips.map((s) => ({ id: s.id, x: s.x, y: s.y })),
        anchorX,
        anchorY,
        combatCenterX,
        combatCenterY,
        threatX,
        threatY,
        hostiles: visibleHostiles.map((h) => ({ x: h.x, y: h.y })),
        avoidObstacles: alliedObstacles,
        worldW: sim.worldW,
        worldH: sim.worldH,
      });
      for (const cs of cmdShips) {
        const slot = cmdSlots.get(cs.id);
        if (!slot) continue;
        cs.order = 'defend';
        cs.orderX = slot.x;
        cs.orderY = slot.y;
        cs.desiredHeading = slot.desiredHeading;
        escortCount++;
      }
    }

    // Assign layered tactical formation slots & role-matched targets to remaining warships
    const vip =
      cmdShips[0] ??
      myCombatShips.find((s) => UNITS[s.unitId].hangars.length > 0) ??
      null;
    const vipPos = vip ? { x: vip.x, y: vip.y } : null;

    const formationObstacles = [...alliedObstacles];
    for (const cs of cmdShips) {
      formationObstacles.push({ x: cs.orderX, y: cs.orderY, minDist: 280 });
    }

    const shipById = new Map(targetPool.map((e) => [e.id, e]));
    const targetByShipId = new Map<number, number>();
    const layeredInputs: LayeredFormationShip[] = nonCmdCombat.map((s) => {
      const maxRange = getShipMaxCombatRange(s.unitId);
      const maxDur = s.maxShield + s.maxArmor + s.maxHull;
      const role = classifyTacticalRole(s.unitId, maxRange, maxDur);
      const rolePick = pickRoleTarget({
        role,
        shipX: s.x,
        shipY: s.y,
        maxWeaponRange: maxRange,
        anchorX,
        anchorY,
        vipPos,
        candidates: roleCandidates,
      });
      if (rolePick) {
        targetByShipId.set(s.id, rolePick.id);
        const tgtEntity = shipById.get(rolePick.id);
        if (tgtEntity) {
          const tgtDef = UNITS[tgtEntity.unitId];
          s.targetPriority = chooseTargetPriorityForEnemy({
            shield: tgtEntity.shield,
            maxShield: tgtEntity.maxShield,
            hull: tgtEntity.hull,
            maxHull: tgtEntity.maxHull,
            subsystemEngine: tgtEntity.subsystemEngine,
            subsystemWeapon: tgtEntity.subsystemWeapon,
            speed: tgtDef.speed,
            isCarrier: tgtDef.hangars.length > 0,
            isCapitalOrBase: tgtDef.shipClass === 'capital' || tgtDef.shipClass === 'base',
          });
        }
      }
      return {
        id: s.id,
        unitId: s.unitId,
        role,
        radius: UNITS[s.unitId].radius,
        maxWeaponRange: maxRange,
        hpFrac: s.hull / Math.max(1, s.maxHull),
        shieldFrac: s.maxShield > 0 ? s.shield / s.maxShield : 1,
        hasShields: s.maxShield > 0,
        x: s.x,
        y: s.y,
      };
    });

    const assignments = computeLayeredFormationAssignments({
      ships: layeredInputs,
      anchorX,
      anchorY,
      threatX,
      threatY,
      focusTargetId: focusTarget ? focusTarget.id : null,
      openZones: openZones.map((z) => ({ x: z.x, y: z.y })),
      posture,
      vipId: vip ? vip.id : null,
      worldW: sim.worldW,
      worldH: sim.worldH,
      avoidObstacles: formationObstacles,
      hostiles: visibleHostiles.map((h) => ({ x: h.x, y: h.y })),
      targetByShipId,
    });

    for (const s of myCombatShips) {
      if (s.order === 'retreat') {
        retreatingCount++;
        continue;
      }
      if (UNITS[s.unitId].isCommandShip) continue;
      const ord = assignments.get(s.id);
      if (!ord) continue;
      s.order = ord.order;
      s.orderX = ord.orderX;
      s.orderY = ord.orderY;
      s.orderTargetId = ord.orderTargetId;
      if (ord.desiredHeading !== undefined) s.desiredHeading = ord.desiredHeading;
      if (ord.isDisengaging || ord.order === 'escort') escortCount++;
      else lineCount++;
    }

    return {
      personality: this.personality,
      plan: posture.plan,
      formation: posture.formation,
      reason: posture.reason,
      lineCount,
      escortCount,
      retreatingCount,
    };
  }

  /**
   * AI Carrier doctrine: automatically launches wings, flips fighter squadrons into
   * Recon Mode (no fire, fast sensor sweep) when intel is lacking and carrier is safe,
   * recalls wings if the carrier itself is forced to retreat, and resets to
   * Mother-Ship Patrol once hostile contacts are identified or danger closes in.
   */
  private manageCarrierReconWings(
    sim: BattleSimulation,
    friendlyShips: ShipEntity[],
    visibleHostiles: ShipEntity[],
    unidentifiedHostileCount: number,
    wantReconWings: boolean,
  ): void {
    const carriers = friendlyShips.filter(
      (s) => s.dyingTimer <= 0 && UNITS[s.unitId].hangars.length > 0,
    );
    if (carriers.length === 0) return;

    // Limit recon assignment to at most one light fighter carrier wing so bombers/interceptors still screen
    let reconCarrierAssigned = false;
    for (const carrier of carriers) {
      if (carrier.order === 'retreat') {
        if (!carrier.fightersRecalled) sim.recallAllWings(carrier);
        continue;
      }
      if (carrier.fightersRecalled) sim.launchAllWings(carrier);
      const nearestHostileSq = visibleHostiles.reduce((minSq, e) => {
        const dSq = (e.x - carrier.x) ** 2 + (e.y - carrier.y) ** 2;
        return dSq < minSq ? dSq : minSq;
      }, Infinity);
      const carrierSafe = nearestHostileSq > 1100 * 1100;
      const hasFighterWing = carrier.hangars.some((h) => UNITS[h.unitId]?.shipClass === 'fighter');
      const shouldRecon =
        !reconCarrierAssigned &&
        carrierSafe &&
        hasFighterWing &&
        (wantReconWings || (unidentifiedHostileCount > 0 && visibleHostiles.length <= 2));

      if (shouldRecon) reconCarrierAssigned = true;

      if (Boolean(carrier.reconMode) !== shouldRecon) {
        carrier.reconMode = shouldRecon;
        for (const h of carrier.hangars) {
          for (const fid of h.activeIds) {
            const f = sim.getShip(fid);
            if (!f || f.dyingTimer > 0) continue;
            f.reconMode = shouldRecon;
            if (shouldRecon) {
              f.order = 'move';
              f.orderTargetId = null;
              f.targetId = null;
            } else {
              f.order = 'escort';
              f.orderTargetId = carrier.id;
            }
          }
        }
      }
    }
  }

  /**
   * Commands friendly ships that the player explicitly delegated to an Admiral
   * inside the tactical battle scene, following layered defense-line doctrine:
   * tanks forward, line staggered, long-range artillery & carriers rear,
   * command ships separated in backline, allied ships deconflicted,
   * role-matched target priorities, and carrier wings toggled for recon when safe.
   */
  private updateDelegatedPlayerShips(sim: BattleSimulation): void {
    const delegated = sim.ships.filter(
      (s) => s.faction === sim.playerFaction && s.dyingTimer <= 0 && Boolean(s.delegatedAdmiralId),
    );
    if (delegated.length === 0) return;

    const hostileShips = sim.ships.filter(
      (s) => sim.areFactionsHostile(s.faction, sim.playerFaction) && s.dyingTimer <= 0,
    );
    const visibleHostiles = hostileShips.filter(
      (s) => s.detected || sim.revealAll || sim.isShipVisibleToFaction(s, sim.playerFaction),
    );
    const unidentifiedHostiles = hostileShips.filter((s) => !s.detected && !sim.revealAll);

    const openZones = sim.captureZones.filter((z) => !z.owner || sim.areFactionsHostile(z.owner, sim.playerFaction));
    const playerBase = sim.ships.find(
      (s) => s.faction === sim.playerFaction && UNITS[s.unitId].shipClass === 'base' && s.dyingTimer <= 0,
    );
    const delegatedCombat = delegated.filter((s) => {
      const def = UNITS[s.unitId];
      return def && !def.isStarfighter && def.shipClass !== 'base' && def.shipClass !== 'structure';
    });
    if (delegatedCombat.length === 0) return;

    const anchorX = playerBase
      ? playerBase.x
      : delegatedCombat.reduce((a, s) => a + s.x, 0) / delegatedCombat.length;
    const anchorY = playerBase
      ? playerBase.y
      : delegatedCombat.reduce((a, s) => a + s.y, 0) / delegatedCombat.length;

    const playerPow = sim.getFleetPower(sim.playerFaction);
    let hostilePow = 0;
    const counted = new Set<FactionId>();
    for (const h of hostileShips) {
      if (!counted.has(h.faction)) {
        counted.add(h.faction);
        hostilePow += sim.getFleetPower(h.faction);
      }
    }
    const delegatedDefeatOdds = hostilePow / Math.max(1, playerPow + hostilePow);
    const baseUnderThreat = Boolean(
      playerBase &&
        visibleHostiles.some((e) => (e.x - playerBase.x) ** 2 + (e.y - playerBase.y) ** 2 <= 1450 * 1450),
    );
    const hasCarriers = delegatedCombat.some((s) => UNITS[s.unitId].hangars.length > 0 && UNITS[s.unitId].shipClass === 'capital');
    const avgHpFrac =
      delegatedCombat.reduce((a, s) => a + s.hull / Math.max(1, s.maxHull), 0) / delegatedCombat.length;

    const posture = evaluateBattlePosture({
      myPower: playerPow,
      hostilePower: Math.max(1, hostilePow),
      defeatOdds: delegatedDefeatOdds,
      difficulty: sim.difficulty,
      personality: 'cautious',
      hasBase: Boolean(playerBase),
      baseUnderThreat,
      hasCarriers,
      avgHpFrac,
      visibleHostileCount: visibleHostiles.length,
      unidentifiedHostileCount: unidentifiedHostiles.length,
      openZoneCount: openZones.length,
    });

    this.manageCarrierReconWings(sim, delegated, visibleHostiles, unidentifiedHostiles.length, posture.wantReconWings);

    const targetPool = visibleHostiles.length > 0 ? visibleHostiles : hostileShips;
    const roleCandidates: RoleTargetCandidate[] = targetPool.map((e) => {
      const d = UNITS[e.unitId];
      return {
        id: e.id,
        x: e.x,
        y: e.y,
        shipClass: d.shipClass,
        threatRating: d.threatRating,
        hpFrac: e.hull / Math.max(1, e.maxHull),
        shieldFrac: e.maxShield > 0 ? e.shield / e.maxShield : 0,
        hasHangars: d.hangars.length > 0,
        isMarked: e.markedTimer > 0,
        speed: d.speed,
        isStarfighter: d.isStarfighter,
      };
    });
    const pickedMain = pickRoleTarget({
      role: 'vanguard',
      shipX: anchorX,
      shipY: anchorY,
      maxWeaponRange: 900,
      anchorX,
      anchorY,
      candidates: roleCandidates,
    });
    const focusTarget = pickedMain ? targetPool.find((e) => e.id === pickedMain.id) ?? targetPool[0] : null;

    if (posture.plan === 'retreat') {
      for (const s of delegatedCombat) {
        if (s.order === 'retreat') continue;
        s.order = 'retreat';
        s.orderX = s.spawnX ?? anchorX;
        s.orderY = s.spawnY ?? anchorY;
        s.retreatTimer = Math.max(s.retreatTimer, 4.0);
      }
      return;
    }

    const threatX = focusTarget ? focusTarget.x : sim.worldW * 0.5;
    const threatY = focusTarget ? focusTarget.y : sim.worldH * 0.5;

    // Include ALL living friendly & allied warships/bases in obstacle clearance so delegated fleets never stack onto player or 2v2 allied ships
    const allPlayerCmds = sim.ships.filter(
      (s) => s.faction === sim.playerFaction && s.dyingTimer <= 0 && UNITS[s.unitId].isCommandShip && s.order !== 'retreat',
    );
    const nonCmdDelegated = delegatedCombat.filter((s) => !UNITS[s.unitId].isCommandShip && s.order !== 'retreat');
    const combatCenterX =
      nonCmdDelegated.length > 0 ? nonCmdDelegated.reduce((a, s) => a + s.x, 0) / nonCmdDelegated.length : anchorX;
    const combatCenterY =
      nonCmdDelegated.length > 0 ? nonCmdDelegated.reduce((a, s) => a + s.y, 0) / nonCmdDelegated.length : anchorY;

    const alliedObstacles = sim.ships
      .filter(
        (o) =>
          o.dyingTimer <= 0 &&
          !UNITS[o.unitId].isStarfighter &&
          sim.areFactionsAllied(o.faction, sim.playerFaction) &&
          !o.delegatedAdmiralId,
      )
      .map((o) => ({
        x: o.x,
        y: o.y,
        minDist: UNITS[o.unitId].isCommandShip || UNITS[o.unitId].shipClass === 'base' ? 360 : 210,
      }));

    const cmdSlots = computeCommandShipBacklineSlots({
      commandShips: allPlayerCmds.map((s) => ({ id: s.id, x: s.x, y: s.y })),
      anchorX,
      anchorY,
      combatCenterX,
      combatCenterY,
      threatX,
      threatY,
      hostiles: visibleHostiles.map((h) => ({ x: h.x, y: h.y })),
      avoidObstacles: alliedObstacles,
      worldW: sim.worldW,
      worldH: sim.worldH,
    });

    for (const s of delegatedCombat) {
      if (s.order === 'retreat' || !UNITS[s.unitId].isCommandShip) continue;
      const slot = cmdSlots.get(s.id);
      if (!slot) continue;
      s.order = 'defend';
      s.orderX = slot.x;
      s.orderY = slot.y;
      s.desiredHeading = slot.desiredHeading;
    }

    const vip =
      allPlayerCmds[0] ??
      delegatedCombat.find((s) => UNITS[s.unitId].hangars.length > 0) ??
      null;
    const vipPos = vip ? { x: vip.x, y: vip.y } : null;

    const formationObstacles = [...alliedObstacles];
    for (const cs of allPlayerCmds) {
      const slot = cmdSlots.get(cs.id);
      if (slot) formationObstacles.push({ x: slot.x, y: slot.y, minDist: 280 });
    }

    const shipById = new Map(targetPool.map((e) => [e.id, e]));
    const targetByShipId = new Map<number, number>();
    const layeredShips: LayeredFormationShip[] = nonCmdDelegated.map((s) => {
      const maxRange = getShipMaxCombatRange(s.unitId);
      const maxDur = s.maxShield + s.maxArmor + s.maxHull;
      const role = classifyTacticalRole(s.unitId, maxRange, maxDur);
      const rolePick = pickRoleTarget({
        role,
        shipX: s.x,
        shipY: s.y,
        maxWeaponRange: maxRange,
        anchorX,
        anchorY,
        vipPos,
        candidates: roleCandidates,
      });
      if (rolePick) {
        targetByShipId.set(s.id, rolePick.id);
        const tgtEntity = shipById.get(rolePick.id);
        if (tgtEntity) {
          const tgtDef = UNITS[tgtEntity.unitId];
          s.targetPriority = chooseTargetPriorityForEnemy({
            shield: tgtEntity.shield,
            maxShield: tgtEntity.maxShield,
            hull: tgtEntity.hull,
            maxHull: tgtEntity.maxHull,
            subsystemEngine: tgtEntity.subsystemEngine,
            subsystemWeapon: tgtEntity.subsystemWeapon,
            speed: tgtDef.speed,
            isCarrier: tgtDef.hangars.length > 0,
            isCapitalOrBase: tgtDef.shipClass === 'capital' || tgtDef.shipClass === 'base',
          });
        }
      }
      return {
        id: s.id,
        unitId: s.unitId,
        role,
        radius: UNITS[s.unitId].radius,
        maxWeaponRange: maxRange,
        hpFrac: s.hull / Math.max(1, s.maxHull),
        shieldFrac: s.maxShield > 0 ? s.shield / s.maxShield : 1,
        hasShields: s.maxShield > 0,
        x: s.x,
        y: s.y,
      };
    });

    const assignments = computeLayeredFormationAssignments({
      ships: layeredShips,
      anchorX,
      anchorY,
      threatX,
      threatY,
      focusTargetId: focusTarget ? focusTarget.id : null,
      openZones: openZones.map((z) => ({ x: z.x, y: z.y })),
      posture,
      vipId: vip ? vip.id : null,
      worldW: sim.worldW,
      worldH: sim.worldH,
      avoidObstacles: formationObstacles,
      hostiles: visibleHostiles.map((h) => ({ x: h.x, y: h.y })),
      targetByShipId,
    });

    for (const s of nonCmdDelegated) {
      const ord = assignments.get(s.id);
      if (!ord) continue;
      s.order = ord.order;
      s.orderX = ord.orderX;
      s.orderY = ord.orderY;
      s.orderTargetId = ord.orderTargetId;
      if (ord.desiredHeading !== undefined) s.desiredHeading = ord.desiredHeading;
    }
  }
}
