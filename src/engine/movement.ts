// Pure 2D naval movement, collision avoidance, formations, fire arcs, and Crossing-the-T geometry.
// Decoupled from Three.js and campaign state so it can be unit-tested directly with node:test.

import type { FactionId, FormationParams, FormationType } from '../data/types';

export type { FormationType, FormationParams };

export type ArcZone = 'bow' | 'port' | 'starboard' | 'stern';

export type WeaponArcType = 'spinal' | 'broadside' | 'turret_360' | 'dorsal' | 'aft';

export interface MovementBody {
  id: string;
  faction: FactionId;
  isFighter: boolean;
  /** Ship class rank for yield priority: larger yields to nothing, smaller yields to larger. */
  rank: number;
  x: number;
  y: number;
  /** Facing angle in radians (0 = +X, PI/2 = +Y). */
  heading: number;
  /** Scalar forward speed (ships never slide sideways). */
  speed: number;
  /** Velocity components derived from heading * speed (for fighters, may include subtle drift). */
  vx: number;
  vy: number;
  /** Half-length along heading axis. */
  halfLength: number;
  /** Half-width perpendicular to heading axis. */
  halfWidth: number;
  /** Larger safety bubble radius for early prediction. */
  safetyRadius: number;
  /** Physical mass proportional to displacement. */
  mass: number;
  maxSpeed: number;
  acceleration: number;
  deceleration: number;
  turnRate: number;
  /** Desired point (formation slot or standoff point). */
  targetX: number;
  targetY: number;
  /** Desired final heading once arrived (optional). */
  desiredHeading?: number;
  /** Altitude for starfighters passing above/below warships. */
  alt?: number;
  /** Preferred cruising altitude before warship hull-clearance swoop. */
  desiredAlt?: number;
  /** Active speed limit (e.g. slowest ship in formation). */
  speedCap?: number;
  /** Continuous forward flight flag for starfighter strafing/patrol runs (never brakes to 0). */
  keepMoving?: boolean;
  /** Optional team identifier so allied factions (e.g. 2v2) yield/deconflict cleanly as allies. */
  team?: number;
}

export function isAlliedBody(a: MovementBody, b: MovementBody): boolean {
  if (a.team !== undefined && b.team !== undefined) {
    return a.team === b.team;
  }
  return a.faction === b.faction;
}

export interface FleetSlot {
  id: string;
  x: number;
  y: number;
  heading: number;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function dist2D(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Class rank & mass table for naval displacement and right-of-way.
 * Higher rank has right-of-way; lower rank gives way.
 */
export function shipClassRank(shipClass: string): number {
  switch (shipClass) {
    case 'capital':
      return 6;
    case 'carrier':
      return 5;
    case 'cruiser':
      return 4;
    case 'destroyer':
      return 3;
    case 'frigate':
      return 2;
    case 'corvette':
      return 1;
    default:
      return 0; // starfighters
  }
}

export function shipHullDimensions(radius: number, shipClass: string): {
  halfLength: number;
  halfWidth: number;
  safetyRadius: number;
  mass: number;
} {
  // Warships are elongated hull footprints (capsule/OBB), not tiny circles.
  const isFighter = shipClass === 'fighter' || shipClass === 'interceptor' || shipClass === 'bomber';
  if (isFighter) {
    return {
      halfLength: Math.max(4, radius * 1.15),
      halfWidth: Math.max(3, radius * 0.8),
      safetyRadius: radius * 2.2,
      mass: 1,
    };
  }
  const lengthMul =
    shipClass === 'capital' ? 1.85 :
    shipClass === 'carrier' ? 1.75 :
    shipClass === 'cruiser' ? 1.65 :
    shipClass === 'destroyer' ? 1.55 :
    shipClass === 'frigate' ? 1.45 :
    1.35;
  const widthMul =
    shipClass === 'capital' ? 0.68 :
    shipClass === 'carrier' ? 0.72 :
    shipClass === 'cruiser' ? 0.60 :
    shipClass === 'destroyer' ? 0.54 :
    shipClass === 'frigate' ? 0.52 :
    0.50;
  const halfLength = radius * lengthMul;
  const halfWidth = radius * widthMul;
  const safetyMul =
    shipClass === 'capital' ? 2.55 :
    shipClass === 'carrier' ? 2.65 :
    shipClass === 'cruiser' ? 2.4 :
    2.25;
  const mass = Math.max(4, Math.pow(radius / 10, 2.6) * (shipClass === 'capital' ? 3.2 : 1.5));
  return {
    halfLength,
    halfWidth,
    safetyRadius: Math.max(halfLength * 1.28, radius * safetyMul),
    mass,
  };
}

/**
 * Braking distance required to stop cleanly from `speed` with `deceleration`.
 */
export function computeBrakingDistance(speed: number, deceleration: number): number {
  if (deceleration <= 0) return speed * 4;
  return (speed * speed) / (2 * deceleration);
}

/**
 * Oriented Bounding Box (OBB) overlap test using Separating Axis Theorem (SAT).
 * Returns minimum translation vector (MTV) pointing from B to A, or null if separated.
 */
export function testObbOverlap(
  ax: number, ay: number, aHeading: number, aHalfLen: number, aHalfWid: number,
  bx: number, by: number, bHeading: number, bHalfLen: number, bHalfWid: number,
  padding = 0,
): { nx: number; ny: number; depth: number } | null {
  const halfPad = padding * 0.5;
  const aL = aHalfLen + halfPad;
  const aW = aHalfWid + halfPad;
  const bL = bHalfLen + halfPad;
  const bW = bHalfWid + halfPad;

  const ac = Math.cos(aHeading), as = Math.sin(aHeading);
  const bc = Math.cos(bHeading), bs = Math.sin(bHeading);
  const dx = ax - bx;
  const dy = ay - by;

  let minOverlap = Infinity;
  let bestAxisX = 1;
  let bestAxisY = 0;

  // Axis 0: A forward (ac, as)
  let aProj = aL;
  let bProj = bL * Math.abs(bc * ac + bs * as) + bW * Math.abs(-bs * ac + bc * as);
  let overlap = aProj + bProj - Math.abs(dx * ac + dy * as);
  if (overlap <= 0) return null;
  minOverlap = overlap;
  bestAxisX = ac;
  bestAxisY = as;

  // Axis 1: A starboard (-as, ac)
  aProj = aW;
  bProj = bL * Math.abs(-bc * as + bs * ac) + bW * Math.abs(bs * as + bc * ac);
  overlap = aProj + bProj - Math.abs(-dx * as + dy * ac);
  if (overlap <= 0) return null;
  if (overlap < minOverlap) {
    minOverlap = overlap;
    bestAxisX = -as;
    bestAxisY = ac;
  }

  // Axis 2: B forward (bc, bs)
  aProj = aL * Math.abs(ac * bc + as * bs) + aW * Math.abs(-as * bc + ac * bs);
  bProj = bL;
  overlap = aProj + bProj - Math.abs(dx * bc + dy * bs);
  if (overlap <= 0) return null;
  if (overlap < minOverlap) {
    minOverlap = overlap;
    bestAxisX = bc;
    bestAxisY = bs;
  }

  // Axis 3: B starboard (-bs, bc)
  aProj = aL * Math.abs(-ac * bs + as * bc) + aW * Math.abs(as * bs + ac * bc);
  bProj = bW;
  overlap = aProj + bProj - Math.abs(-dx * bs + dy * bc);
  if (overlap <= 0) return null;
  if (overlap < minOverlap) {
    minOverlap = overlap;
    bestAxisX = -bs;
    bestAxisY = bc;
  }

  // Ensure MTV points from B -> A
  if (dx * bestAxisX + dy * bestAxisY < 0) {
    bestAxisX = -bestAxisX;
    bestAxisY = -bestAxisY;
  }

  // Deterministic tie-breaker when centers coincide
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) {
    bestAxisX = -as;
    bestAxisY = ac;
  }

  return { nx: bestAxisX, ny: bestAxisY, depth: minOverlap };
}

/**
 * Computes conservative circular radius for fast broad-phase rejection.
 */
export function hullBoundingRadius(b: { halfLength: number; halfWidth: number }): number {
  return Math.hypot(b.halfLength, b.halfWidth);
}

/**
 * Closest Point of Approach (CPA) between two moving bodies within `horizon` seconds.
 * Returns { t, dist } where `t` is in [0, horizon].
 */
export function predictCPA(
  ax: number, ay: number, avx: number, avy: number,
  bx: number, by: number, bvx: number, bvy: number,
  horizon = 5.5,
): { t: number; dist: number; sepX: number; sepY: number } {
  const rx = ax - bx;
  const ry = ay - by;
  const rvx = avx - bvx;
  const rvy = avy - bvy;
  const rv2 = rvx * rvx + rvy * rvy;
  let t = 0;
  if (rv2 > 1e-4) {
    t = clamp(-(rx * rvx + ry * rvy) / rv2, 0, horizon);
  }
  const sepX = rx + rvx * t;
  const sepY = ry + rvy * t;
  return { t, dist: Math.hypot(sepX, sepY), sepX, sepY };
}

/**
 * Assigns each ship in a group its own non-overlapping formation slot at (destX, destY)
 * facing `heading`. Uses actual hull sizes so giant capitals never crowd each other.
 */
export function computeFormationSlots(
  ships: Array<{ id: string; shipClass: string; radius: number; halfLength?: number; halfWidth?: number }>,
  destX: number,
  destY: number,
  heading: number,
  formation: FormationType,
  extraSpacingOrParams: number | Partial<FormationParams> = 1.0,
): FleetSlot[] {
  const custom = typeof extraSpacingOrParams === 'object' ? extraSpacingOrParams : undefined;
  const extraSpacing =
    typeof extraSpacingOrParams === 'number'
      ? extraSpacingOrParams
      : clamp(custom?.spacing ?? 1.0, 0.7, 2.2);
  const staggerDepth = clamp(custom?.staggerDepth ?? 0, -1.5, 1.5);
  const vectorAngleDeg = clamp(custom?.vectorAngleDeg ?? 0, -45, 45);
  const finalize = (rawSlots: FleetSlot[]): FleetSlot[] =>
    applyFormationVectors(rawSlots, destX, destY, heading, staggerDepth, vectorAngleDeg, extraSpacing);
  if (ships.length === 0) return [];
  if (ships.length === 1) {
    return [{ id: ships[0].id, x: destX, y: destY, heading }];
  }

  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  // Starboard (right) vector
  const rx = -fy;
  const ry = fx;

  const sorted = [...ships].sort((a, b) => {
    const rDiff = shipClassRank(b.shipClass) - shipClassRank(a.shipClass);
    if (rDiff !== 0) return rDiff;
    return b.radius - a.radius;
  });

  const getDims = (s: { shipClass: string; radius: number; halfLength?: number; halfWidth?: number }) => {
    if (s.halfLength && s.halfWidth) return { halfLength: s.halfLength, halfWidth: s.halfWidth };
    return shipHullDimensions(s.radius, s.shipClass);
  };

  const slots: FleetSlot[] = [];

  if (formation === 'line_of_battle') {
    // Broadside naval line: ships deployed abreast (perpendicular to heading? No, in naval
    // Line of Battle facing the target, ships stand abeam along the flank line perpendicular to
    // the advance so ALL broadsides clear forward—or in classic column perpendicular to threat.
    // We place heavy ships center, lighter ships extending both flanks along a wide line,
    // second row behind if > 7 ships.
    const maxPerRow = 7;
    const rows: typeof sorted[] = [];
    for (let i = 0; i < sorted.length; i += maxPerRow) {
      rows.push(sorted.slice(i, i + maxPerRow));
    }
    let rowOffset = 0;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const maxLen = Math.max(...row.map((s) => getDims(s).halfLength * 2));
      if (r > 0) rowOffset -= (maxLen + 115) * extraSpacing;
      // Place ships center-out: 0, +1, -1, +2, -2...
      const stepWidths = row.map((s) => Math.max(getDims(s).halfLength * 2.2, s.radius * 4.4) * extraSpacing);
      const totalSpan = stepWidths.reduce((sum, w) => sum + w, 0) + Math.max(0, row.length - 1) * 44 * extraSpacing;
      let cursor = -totalSpan * 0.5;
      // Alternate so largest are near center
      const ordered = new Array<typeof sorted[number]>(row.length);
      let left = Math.floor((row.length - 1) / 2);
      let right = left + 1;
      for (let i = 0; i < row.length; i++) {
        if (i % 2 === 0 && left >= 0) ordered[left--] = row[i];
        else if (right < row.length) ordered[right++] = row[i];
        else ordered[left--] = row[i];
      }
      for (let i = 0; i < ordered.length; i++) {
        const s = ordered[i];
        const w = Math.max(getDims(s).halfLength * 2.2, s.radius * 4.4) * extraSpacing;
        const lateral = cursor + w * 0.5;
        cursor += w + 44 * extraSpacing;
        // Gentle crescent curve toward the front so end ships don't mask each other
        const curve = Math.abs(lateral) * 0.06;
        const forward = rowOffset + curve;
        slots.push({
          id: s.id,
          x: destX + fx * forward + rx * lateral,
          y: destY + fy * forward + ry * lateral,
          heading,
        });
      }
    }
    return finalize(slots);
  }

  if (formation === 'wedge') {
    // Tip-forward assault chevron for punching through enemy lines
    let row = 0;
    let placed = 0;
    while (placed < sorted.length) {
      const countInRow = Math.min(sorted.length - placed, row === 0 ? 1 : row + 1);
      const rowShips = sorted.slice(placed, placed + countInRow);
      const rowBack = -row * 145 * extraSpacing;
      const spreadStep = Math.max(125, ...rowShips.map((s) => s.radius * 4.2)) * extraSpacing;
      const startLat = -((countInRow - 1) * spreadStep) * 0.5;
      for (let i = 0; i < rowShips.length; i++) {
        const s = rowShips[i];
        const lat = startLat + i * spreadStep;
        slots.push({
          id: s.id,
          x: destX + fx * rowBack + rx * lat,
          y: destY + fy * rowBack + ry * lat,
          heading,
        });
      }
      placed += countInRow;
      row++;
    }
    return finalize(slots);
  }

  if (formation === 'echelon') {
    // Stepped diagonal echelon line allowing clear cascading fire arcs
    const stepLat = Math.max(130, ...sorted.map((s) => getDims(s).halfLength * 1.9)) * extraSpacing;
    const stepBack = Math.max(105, ...sorted.map((s) => getDims(s).halfLength * 1.25)) * extraSpacing;
    const mid = (sorted.length - 1) * 0.5;
    for (let i = 0; i < sorted.length; i++) {
      const idx = i - mid;
      const forward = -idx * stepBack;
      const lateral = idx * stepLat;
      slots.push({
        id: sorted[i].id,
        x: destX + fx * forward + rx * lateral,
        y: destY + fy * forward + ry * lateral,
        heading,
      });
    }
    return finalize(slots);
  }

  if (formation === 'pincer') {
    // Twin forward-swept flanking wings with heavy reserve anchor behind center
    const coreCount = Math.min(2, Math.max(0, Math.floor(sorted.length / 5)));
    const core = sorted.slice(0, coreCount);
    const wings = sorted.slice(coreCount);
    const coreSpacing = Math.max(165, ...core.map((s) => getDims(s).halfLength * 2.4)) * extraSpacing;
    for (let i = 0; i < core.length; i++) {
      const lat = (i - (core.length - 1) * 0.5) * coreSpacing;
      slots.push({
        id: core[i].id,
        x: destX + fx * (-135 * extraSpacing) + rx * lat,
        y: destY + fy * (-135 * extraSpacing) + ry * lat,
        heading,
      });
    }
    const wingGap = Math.max(220, core.length * 90 + 185) * extraSpacing;
    for (let i = 0; i < wings.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rank = Math.floor(i / 2);
      const halfLen = getDims(wings[i]).halfLength;
      const forward = (145 - rank * Math.max(115, halfLen * 1.9)) * extraSpacing;
      const lateral = side * (wingGap + rank * Math.max(95, halfLen * 1.5) * extraSpacing);
      slots.push({
        id: wings[i].id,
        x: destX + fx * forward + rx * lateral,
        y: destY + fy * forward + ry * lateral,
        heading,
      });
    }
    return finalize(slots);
  }

  // 'screen': Carriers & heavy capitals sit in the protected core; escorts form a protective ring outside.
  const core = sorted.filter((s) => s.shipClass === 'carrier' || s.shipClass === 'capital');
  const escorts = sorted.filter((s) => s.shipClass !== 'carrier' && s.shipClass !== 'capital');

  if (core.length === 0) {
    // No capitals/carriers — put biggest in center and rest in ring
    core.push(escorts.shift()!);
  }

  const coreStep = Math.max(165, ...core.map((s) => getDims(s).halfLength * 2.8)) * extraSpacing;
  for (let i = 0; i < core.length; i++) {
    const lat = (i - (core.length - 1) * 0.5) * coreStep;
    const forward = core[i].shipClass === 'carrier' ? -60 * extraSpacing : 0;
    slots.push({
      id: core[i].id,
      x: destX + fx * forward + rx * lat,
      y: destY + fy * forward + ry * lat,
      heading,
    });
  }

  // Place escorts on concentric forward-biased rings around the core
  const baseRadius = Math.max(230, core.length * 95 + 140) * extraSpacing;
  let ring = 0;
  let idx = 0;
  while (idx < escorts.length) {
    const radius = baseRadius + ring * 145 * extraSpacing;
    const circumference = 2 * Math.PI * radius;
    const avgSpace = 135 * extraSpacing;
    const maxOnRing = Math.max(6, Math.floor(circumference / avgSpace));
    const count = Math.min(escorts.length - idx, maxOnRing);
    for (let i = 0; i < count; i++) {
      // Bias slightly forward (angle centered around 0 = bow)
      const angle = (i / count) * Math.PI * 2;
      const localF = Math.cos(angle) * radius;
      const localR = Math.sin(angle) * radius;
      slots.push({
        id: escorts[idx++].id,
        x: destX + fx * localF + rx * localR,
        y: destY + fy * localF + ry * localR,
        heading,
      });
    }
    ring++;
  }
  return finalize(slots);
}

/**
 * Applies alternating forward/aft stagger depth and converging/fanning attack vector headings
 * relative to fleet center without shrinking safe clearances between hulls.
 */
function applyFormationVectors(
  slots: FleetSlot[],
  destX: number,
  destY: number,
  heading: number,
  staggerDepth: number,
  vectorAngleDeg: number,
  spacing: number,
): FleetSlot[] {
  if (slots.length <= 1 || (Math.abs(staggerDepth) < 1e-3 && Math.abs(vectorAngleDeg) < 1e-3)) {
    return slots;
  }
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  const rx = -fy;
  const ry = fx;

  let maxAbsLat = 1;
  const lats = slots.map((s) => {
    const dx = s.x - destX;
    const dy = s.y - destY;
    const lat = dx * rx + dy * ry;
    if (Math.abs(lat) > maxAbsLat) maxAbsLat = Math.abs(lat);
    return lat;
  });

  // Sort indices laterally so alternating stagger cleanly offsets neighboring hulls
  const ordered = slots.map((_, i) => i).sort((a, b) => lats[a] - lats[b]);
  const parity = new Array<number>(slots.length).fill(0);
  ordered.forEach((slotIdx, orderPos) => {
    parity[slotIdx] = orderPos % 2 === 0 ? 1 : -1;
  });

  const vectorRad = (vectorAngleDeg * Math.PI) / 180;
  const staggerAmp = 92 * spacing * staggerDepth;

  return slots.map((s, i) => {
    const latNorm = clamp(lats[i] / maxAbsLat, -1, 1);
    const staggerShift = parity[i] * staggerAmp;
    // Negative vectorAngle converges wings inward; positive fans outward.
    // Outer ships also advance/sweep proportionally along heading to form true attack vectors.
    const vectorSweep = -Math.abs(latNorm) * Math.sin(vectorRad) * 185 * spacing;
    const forwardShift = staggerShift + vectorSweep;
    const headingOffset = latNorm * vectorRad;
    return {
      id: s.id,
      x: s.x + fx * forwardShift,
      y: s.y + fy * forwardShift,
      heading: normalizeAngle(s.heading + headingOffset),
    };
  });
}

/**
 * Returns the slowest ship's maxSpeed so a fleet moves cohesively as a formation.
 */
export function computeFleetSpeedCap(ships: Array<{ maxSpeed: number; isFighter?: boolean }>): number {
  const warships = ships.filter((s) => !s.isFighter);
  if (warships.length === 0) return Infinity;
  let minSpeed = Infinity;
  for (const w of warships) {
    if (w.maxSpeed < minSpeed) minSpeed = w.maxSpeed;
  }
  return minSpeed;
}

/**
 * Single simulation step for a MovementBody with:
 * - Multi-second predictive CPA collision avoidance (smaller ships yield to larger ships)
 * - Mass, acceleration, braking distance, turn rate (no instant turns or sideways sliding)
 * - Smooth arrival and optional final alignment
 */
export function stepMovementBody(
  body: MovementBody,
  neighbors: MovementBody[],
  dt: number,
  worldW: number,
  worldH: number,
): void {
  const dtx = Math.min(0.05, Math.max(0.001, dt));

  const toTx = body.targetX - body.x;
  const toTy = body.targetY - body.y;
  const distToTarget = Math.hypot(toTx, toTy);
  const arrivalRadius = Math.max(18, body.halfLength * 0.45);

  let desiredDirX = distToTarget > 1 ? toTx / distToTarget : Math.cos(body.heading);
  let desiredDirY = distToTarget > 1 ? toTy / distToTarget : Math.sin(body.heading);
  let desiredSpeed = Math.min(body.maxSpeed, body.speedCap ?? body.maxSpeed);

  const brakeDist = body.keepMoving ? 0 : computeBrakingDistance(body.speed, body.deceleration);

  // Braking profile so heavy ships decelerate early before reaching their slot;
  // fixed-wing starfighters on active combat runs maintain continuous forward flight.
  if (!body.keepMoving) {
    if (distToTarget < arrivalRadius) {
      desiredSpeed = 0;
    } else if (distToTarget < brakeDist + arrivalRadius * 1.8) {
      const t = clamp((distToTarget - arrivalRadius) / Math.max(1, brakeDist + arrivalRadius * 1.2), 0, 1);
      desiredSpeed *= Math.max(0.08, Math.sqrt(t));
    }
  }

  // Predictive CPA collision avoidance (warships vs warships; fighters fly above/below warships)
  let avoidX = 0;
  let avoidY = 0;
  let slowFactor = 1.0;
  let hasCloseEncroachment = false;

  const horizon = body.isFighter ? 2.2 : 6.5;
  const bodyBoundRadius = Math.hypot(body.halfLength, body.halfWidth);
  const headCos = Math.cos(body.heading);
  const headSin = Math.sin(body.heading);
  const starX = -headSin;
  const starY = headCos;
  const bodyAlt = body.alt ?? 24;
  const neighborCount = neighbors.length;

  for (let ni = 0; ni < neighborCount; ni++) {
    const other = neighbors[ni];
    if (other.id === body.id) continue;

    // Starfighters may pass above or below warships — avoid only other fighters at same altitude,
    // while adjusting altitude cleanly over warship hulls.
    if (body.isFighter !== other.isFighter) continue;
    if (body.isFighter) {
      const altDiff = Math.abs(bodyAlt - (other.alt ?? 24));
      if (altDiff > 16) continue;
    }

    const allied = isAlliedBody(body, other);
    const combinedSafety = body.isFighter
      ? body.safetyRadius + other.safetyRadius
      : body.safetyRadius + other.safetyRadius * 0.92;
    const maxCheck = combinedSafety + (body.maxSpeed + other.maxSpeed) * horizon * 0.75;
    const dx = body.x - other.x;
    const dy = body.y - other.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxCheck * maxCheck) {
      continue;
    }
    const currentDist = Math.sqrt(distSq);

    // Determine right-of-way: smaller ships yield strongly to larger ships.
    let yieldWeight = 0.5;
    if (body.rank < other.rank) {
      yieldWeight = 0.95; // Give way aggressively
    } else if (body.rank > other.rank) {
      yieldWeight = allied ? 0.14 : 0.22; // Capitals hold course mostly
    } else if (body.id > other.id) {
      // Deterministic starboard rule break for equal ranks to prevent deadlocks
      yieldWeight = 0.65;
    } else {
      yieldWeight = 0.35;
    }

    // Inline CPA calculation to avoid per-pair object allocation
    const rvx = body.vx - other.vx;
    const rvy = body.vy - other.vy;
    const rv2 = rvx * rvx + rvy * rvy;
    let cpaT = 0;
    if (rv2 > 1e-4) {
      cpaT = clamp(-(dx * rvx + dy * rvy) / rv2, 0, horizon);
    }
    const sepX = dx + rvx * cpaT;
    const sepY = dy + rvy * cpaT;
    const cpaDist = Math.hypot(sepX, sepY);

    const otherBoundRadius = Math.hypot(other.halfLength, other.halfWidth);
    const sumBound = bodyBoundRadius + otherBoundRadius;
    const clearance = Math.max(
      combinedSafety * 0.85,
      sumBound + (body.isFighter ? 8 : 34),
    );

    // Exact OBB half-extent of `other` projected onto `body`'s forward & lateral axes
    const otherC = Math.cos(other.heading);
    const otherS = Math.sin(other.heading);
    const otherProjFwd =
      other.halfLength * Math.abs(otherC * headCos + otherS * headSin) +
      other.halfWidth * Math.abs(-otherS * headCos + otherC * headSin);
    const otherProjLat =
      other.halfLength * Math.abs(otherC * starX + otherS * starY) +
      other.halfWidth * Math.abs(-otherS * starX + otherC * starY);

    // Forward-corridor allied anti-ramming check: detect allied hulls blocking the bow lane,
    // steer smoothly around the clear flank, and brake cleanly only while bow remains blocked.
    if (!body.isFighter && !other.isFighter && allied) {
      const fwdDist = (-dx) * headCos + (-dy) * headSin;
      const latSigned = (-dx) * starX + (-dy) * starY;
      const laneHalfWidth = body.halfWidth + otherProjLat + 14;
      const corridorWidth = laneHalfWidth + 18;
      const minClearFwd = body.halfLength + otherProjFwd + 16;
      const corridorLookahead = minClearFwd + 64 + brakeDist;
      if (fwdDist > -body.halfLength * 0.15 && fwdDist < corridorLookahead && Math.abs(latSigned) < corridorWidth) {
        const otherFwdSpeed = other.vx * headCos + other.vy * headSin;
        const otherSlower = otherFwdSpeed < body.speed * 0.92 + 4;
        const otherStopped = other.speed < 3;
        if (otherSlower && (body.rank <= other.rank || otherStopped || fwdDist < minClearFwd + 18)) {
          const detourSide = Math.abs(latSigned) < 6 ? 1 : (latSigned >= 0 ? -1 : 1);
          const corridorUrgency = clamp(1 - (fwdDist - minClearFwd) / Math.max(42, corridorLookahead - minClearFwd), 0.25, 1.0);
          avoidX += starX * detourSide * corridorUrgency * 2.8;
          avoidY += starY * detourSide * corridorUrgency * 2.8;

          if (Math.abs(latSigned) < laneHalfWidth) {
            const bowGap = Math.max(0, fwdDist - minClearFwd);
            if (bowGap <= 8) {
              slowFactor = 0;
            } else {
              slowFactor = Math.min(slowFactor, clamp(bowGap / Math.max(24, brakeDist + 28), 0.18, 1));
            }
          }
        }
      }
    }

    if (cpaDist < clearance) {
      const urgency = clamp(1 - cpaDist / clearance, 0, 1);
      const timeFactor = clamp(1 - cpaT / (horizon + 0.5), 0.2, 1);
      const strength = urgency * (0.45 + 0.85 * timeFactor) * yieldWeight;

      // Steer perpendicularly to the right (starboard pass) when approaching head-on
      let sx = sepX;
      let sy = sepY;
      const sl = Math.hypot(sx, sy);
      if (sl < 1) {
        // Head-on dead center — deterministic starboard turn (-sin(heading), cos(heading))
        sx = starX;
        sy = starY;
      } else {
        sx /= sl;
        sy /= sl;
      }

      // Add subtle lateral starboard bias to resolve head-on symmetry cleanly
      const isAhead = (-dx) * headCos + (-dy) * headSin > 0;
      if (isAhead) {
        const bias = 0.48;
        avoidX += (sx + starX * bias) * strength * 2.2;
        avoidY += (sy + starY * bias) * strength * 2.2;

        // If smaller ship is heading straight into a larger ship ahead, throttle down early!
        const latSignedCpa = (-dx) * starX + (-dy) * starY;
        const inLaneCpa = Math.abs(latSignedCpa) < body.halfWidth + otherProjLat + 14;
        if (currentDist < clearance * 1.15 && (body.rank <= other.rank || currentDist < clearance * 0.78)) {
          const floorSpeed = allied && inLaneCpa && currentDist < body.halfLength + otherProjFwd + 18 ? 0 : 0.22;
          slowFactor = Math.min(slowFactor, clamp(1 - strength * 1.15, floorSpeed, 1));
        }
      } else {
        avoidX += sx * strength * 1.4;
        avoidY += sy * strength * 1.4;
      }
    }

    // Close-range static cushion so hulls repel softly before ever touching
    const minHard = sumBound + (body.isFighter ? 6 : 26);
    if (currentDist < minHard && currentDist > 0.01) {
      const tightEncroachDist = body.isFighter
        ? sumBound + 4
        : body.halfWidth + other.halfWidth + (allied ? 22 : Math.max(body.halfLength, other.halfLength) * 0.5 + 16);
      if (currentDist < tightEncroachDist) {
        hasCloseEncroachment = true;
      }
      const push = clamp((minHard - currentDist) / minHard, 0, 1) * yieldWeight * 2.6;
      avoidX += (dx / currentDist) * push;
      avoidY += (dy / currentDist) * push;
      const fwdDistHard = (-dx) * headCos + (-dy) * headSin;
      const latHard = (-dx) * starX + (-dy) * starY;
      const inBowLane = fwdDistHard > body.halfLength * 0.3 && Math.abs(latHard) < body.halfWidth + otherProjLat + 12;
      if (allied && !body.isFighter && inBowLane && (body.rank <= other.rank || other.speed < 3)) {
        slowFactor = 0;
      } else if (body.rank < other.rank) {
        slowFactor = Math.min(slowFactor, 0.22);
      }
    }
  }

  // Combine goal steering with predictive avoidance
  const avoidLen = Math.hypot(avoidX, avoidY);
  const atTarget = !body.keepMoving && distToTarget <= arrivalRadius;
  const steerX = desiredDirX * (distToTarget > arrivalRadius ? 1 : 0) + avoidX;
  const steerY = desiredDirY * (distToTarget > arrivalRadius ? 1 : 0) + avoidY;
  const steerLen = Math.hypot(steerX, steerY);

  let targetHeading = body.heading;
  if (atTarget && (!hasCloseEncroachment || avoidLen < 0.25)) {
    if (body.desiredHeading !== undefined) {
      targetHeading = body.desiredHeading;
    }
  } else if (steerLen > 0.04) {
    targetHeading = Math.atan2(steerY, steerX);
  }

  // Turn rate constraint — NO instant turns
  const angleDiff = normalizeAngle(targetHeading - body.heading);
  const maxTurn = body.turnRate * dtx;
  body.heading = normalizeAngle(body.heading + clamp(angleDiff, -maxTurn, maxTurn));

  // Forward thrust only (no sideways sliding for warships!)
  const headingAlignment = Math.cos(Math.abs(angleDiff));
  if (body.keepMoving) {
    // Strike craft scream down strafing runs at full speed and carve hard through turnaround turns
    const fighterThrottle = clamp(0.76 + 0.24 * Math.max(0, headingAlignment), 0.76, 1.0);
    desiredSpeed *= fighterThrottle * slowFactor;
  } else if (distToTarget > arrivalRadius) {
    // Warships throttle back when making sharp turns so turning circle looks realistic
    const turnThrottle = body.isFighter ? 0.85 : clamp(0.28 + headingAlignment * 0.72, 0.25, 1.0);
    desiredSpeed *= turnThrottle * slowFactor;
  } else if (hasCloseEncroachment && avoidLen > 0.45) {
    // Only ease aside slightly if another hull actively encroaches inside tight clearance
    desiredSpeed = Math.min(body.maxSpeed * 0.24, avoidLen * body.maxSpeed * 0.16);
  }

  // Apply acceleration / deceleration limits
  if (body.speed < desiredSpeed) {
    body.speed = Math.min(desiredSpeed, body.speed + body.acceleration * dtx);
  } else {
    body.speed = Math.max(desiredSpeed, body.speed - body.deceleration * dtx);
  }

  // Velocity strictly aligned with heading (zero sideways slip!)
  body.vx = Math.cos(body.heading) * body.speed;
  body.vy = Math.sin(body.heading) * body.speed;

  body.x += body.vx * dtx;
  body.y += body.vy * dtx;

  // Starfighter vertical altitude clearance over warships
  if (body.isFighter) {
    let desiredAlt = body.desiredAlt ?? 26;
    for (let ni = 0; ni < neighborCount; ni++) {
      const other = neighbors[ni];
      if (other.isFighter) continue;
      const dx = body.x - other.x;
      const dy = body.y - other.y;
      const clearanceR = Math.hypot(other.halfLength, other.halfWidth) + 42;
      if (dx * dx + dy * dy < clearanceR * clearanceR) {
        // Alternate flying high vs diving low based on ship id hash
        const high = (body.id.charCodeAt(body.id.length - 1) % 2) === 0;
        desiredAlt = high ? 62 : -22;
        break;
      }
    }
    const currentAlt = body.alt ?? 26;
    body.alt = currentAlt + (desiredAlt - currentAlt) * Math.min(1, dtx * 3.5);
  }

  // Soft boundary clamp with heading reflection inside arena
  const margin = Math.max(90, body.halfLength + 30);
  body.x = clamp(body.x, margin, worldW - margin);
  body.y = clamp(body.y, margin, worldH - margin);
}

/**
 * Last-resort deadlock-free OBB hull separation so warships NEVER intersect,
 * weighted inversely by mass so corvettes shift out of the way of dreadnoughts,
 * and giving stationary/anchored ships heavy resistance against being pushed by moving ships.
 */
export function resolveHullSeparations(bodies: MovementBody[], padding = 10): void {
  const n = bodies.length;
  if (n <= 1) return;
  const bounds = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    bounds[i] = b.isFighter ? -1 : Math.hypot(b.halfLength, b.halfWidth) + padding;
  }
  for (let pass = 0; pass < 3; pass++) {
    let anyOverlap = false;
    for (let i = 0; i < n; i++) {
      const aBound = bounds[i];
      if (aBound < 0) continue;
      const a = bodies[i];
      for (let j = i + 1; j < n; j++) {
        const bBound = bounds[j];
        if (bBound < 0) continue;
        const b = bodies[j];
        const maxR = aBound + bBound;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy > maxR * maxR) continue;

        const hit = testObbOverlap(
          a.x, a.y, a.heading, a.halfLength, a.halfWidth,
          b.x, b.y, b.heading, b.halfLength, b.halfWidth,
          padding,
        );
        if (!hit) continue;
        anyOverlap = true;

        const aParked = !a.isFighter && a.speed < 2.2 && Math.hypot(a.targetX - a.x, a.targetY - a.y) <= Math.max(26, a.halfLength * 0.65);
        const bParked = !b.isFighter && b.speed < 2.2 && Math.hypot(b.targetX - b.x, b.targetY - b.y) <= Math.max(26, b.halfLength * 0.65);
        const allied = isAlliedBody(a, b);
        const effMassA = Math.max(1, a.mass) * (aParked && !bParked ? 6.0 : 1.0);
        const effMassB = Math.max(1, b.mass) * (bParked && !aParked ? 6.0 : 1.0);

        const invA = 1 / effMassA;
        const invB = 1 / effMassB;
        const invSum = invA + invB;
        const pushA = hit.depth * (invA / invSum);
        const pushB = hit.depth * (invB / invSum);

        a.x += hit.nx * pushA;
        a.y += hit.ny * pushA;
        b.x -= hit.nx * pushB;
        b.y -= hit.ny * pushB;

        if (allied) {
          if (bParked && !aParked && a.vx * hit.nx + a.vy * hit.ny < 0) {
            a.speed *= 0.45;
          } else if (aParked && !bParked && b.vx * hit.nx + b.vy * hit.ny > 0) {
            b.speed *= 0.45;
          }
        }
      }
    }
    if (!anyOverlap) break;
  }
}

/**
 * Classifies the relative bearing of a target or attacker relative to a ship's heading.
 */
export function getArcZone(shipHeading: number, angleToPoint: number): ArcZone {
  const rel = normalizeAngle(angleToPoint - shipHeading);
  const absRel = Math.abs(rel);
  if (absRel <= (40 * Math.PI) / 180) return 'bow';
  if (absRel >= (140 * Math.PI) / 180) return 'stern';
  return rel > 0 ? 'starboard' : 'port';
}

/**
 * Determines whether a weapon mounted with `arcType` can engage a target at `angleToTarget`
 * from a ship facing `shipHeading`. Includes turret blind spots directly aft for spinal/dorsal mounts.
 */
export function canFireInArc(
  shipHeading: number,
  angleToTarget: number,
  arcType: WeaponArcType,
): boolean {
  const rel = Math.abs(normalizeAngle(angleToTarget - shipHeading));
  const deg = (rel * 180) / Math.PI;
  switch (arcType) {
    case 'spinal':
      return deg <= 28; // Narrow forward spinal cannon cone
    case 'broadside':
      return deg >= 35 && deg <= 145; // Port & starboard broadside arcs (dead zones bow & stern)
    case 'dorsal':
      return deg <= 152; // Turret blind spot directly behind engines (28 deg aft cone)
    case 'aft':
      return deg >= 120; // Rear defense / chase guns
    case 'turret_360':
    default:
      return true;
  }
}

/**
 * Returns true when an incoming shot strikes the ship's vulnerable rear engine arc.
 */
export function isRearEngineHit(defenderHeading: number, attackerX: number, attackerY: number, defenderX: number, defenderY: number): boolean {
  const incomingAngle = Math.atan2(attackerY - defenderY, attackerX - defenderX);
  return getArcZone(defenderHeading, incomingAngle) === 'stern';
}

/**
 * Detects "Crossing the T": evaluates whether `ship`'s broadside faces an enemy line
 * while the enemy is oriented bow-on/stern-on toward `ship`.
 * Returns bonus multiplier (>1 when ship crosses enemy T, <1 when enemy crosses ship's T).
 */
export function evaluateCrossingTheT(
  attackerX: number, attackerY: number, attackerHeading: number,
  targetX: number, targetY: number, targetHeading: number,
): { crossing: boolean; crossed: boolean; damageMultiplier: number } {
  const toTarget = Math.atan2(targetY - attackerY, targetX - attackerX);
  const toAttacker = Math.atan2(attackerY - targetY, attackerX - targetX);

  const atkZone = getArcZone(attackerHeading, toTarget);
  const tgtZone = getArcZone(targetHeading, toAttacker);

  const atkBroadside = atkZone === 'port' || atkZone === 'starboard';
  const tgtEndOn = tgtZone === 'bow' || tgtZone === 'stern';
  const tgtBroadside = tgtZone === 'port' || tgtZone === 'starboard';
  const atkEndOn = atkZone === 'bow' || atkZone === 'stern';

  if (atkBroadside && tgtEndOn) {
    return { crossing: true, crossed: false, damageMultiplier: tgtZone === 'stern' ? 1.55 : 1.32 };
  }
  if (atkEndOn && tgtBroadside) {
    return { crossing: false, crossed: true, damageMultiplier: 0.78 };
  }
  return { crossing: false, crossed: false, damageMultiplier: 1.0 };
}

export interface StarfighterStrafeGoal {
  targetX: number;
  targetY: number;
  phase: 'inbound' | 'extend';
  timer: number;
  side: number;
  breakAngle: number;
}

/**
 * Drives a starfighter through continuous high-speed strafing & gun runs:
 * 1) `inbound`: lines its nose onto the target from long range and screams in firing rapid salvos.
 * 2) `extend`: once inside `breakoffDist`, peels diagonally past the hull, overshoots cleanly
 *    out to `extendDist`, then flips `side` and banks back in for the next pass — never stopping
 *    stationary at range and never orbiting tightly above hulls.
 */
export function computeStarfighterStrafeRun(params: {
  shipId: number;
  shipX: number;
  shipY: number;
  shipHeading: number;
  targetX: number;
  targetY: number;
  targetVx: number;
  targetVy: number;
  targetRadius: number;
  effectiveRange: number;
  isBomber: boolean;
  phase: 'inbound' | 'extend' | undefined;
  timer: number | undefined;
  side: number | undefined;
  breakAngle: number | undefined;
  dt: number;
  breakoffClearance: number;
  bomberBreakoffClearance: number;
  extendMargin: number;
  bomberExtendMargin: number;
  maxExtendSec: number;
  worldW: number;
  worldH: number;
}): StarfighterStrafeGoal {
  const {
    shipId,
    shipX,
    shipY,
    shipHeading,
    targetX,
    targetY,
    targetVx,
    targetVy,
    targetRadius,
    effectiveRange,
    isBomber,
    dt,
    breakoffClearance,
    bomberBreakoffClearance,
    extendMargin,
    bomberExtendMargin,
    maxExtendSec,
    worldW,
    worldH,
  } = params;

  let phase: 'inbound' | 'extend' = params.phase ?? 'inbound';
  let timer = (params.timer ?? 0) + Math.max(0, dt);
  let side: 1 | -1 = params.side === 1 || params.side === -1 ? params.side : (shipId % 2 === 0 ? 1 : -1);
  let breakAngle = params.breakAngle ?? shipHeading;

  const rawDist = Math.hypot(targetX - shipX, targetY - shipY);
  const leadTime = clamp(rawDist / 760, 0, 0.35);
  const aimX = targetX + targetVx * leadTime;
  const aimY = targetY + targetVy * leadTime;

  const dx = aimX - shipX;
  const dy = aimY - shipY;
  const dist = Math.hypot(dx, dy);
  const toTargetAngle = dist > 0.01 ? Math.atan2(dy, dx) : shipHeading;

  const minBreak = targetRadius < 20 ? 95 : targetRadius + (isBomber ? bomberBreakoffClearance : breakoffClearance);
  const breakoffDist = Math.min(minBreak, Math.max(targetRadius + 24, effectiveRange * 0.62));
  const rawExtend = targetRadius + (isBomber ? bomberBreakoffClearance + bomberExtendMargin : breakoffClearance + extendMargin);
  const maxUsefulExtend = Math.min(Math.max(breakoffDist + 165, effectiveRange * 0.96), 720);
  const extendDist = clamp(rawExtend, breakoffDist + 145, maxUsefulExtend);

  const wallPad = 150;
  const staysInsideWall = (ang: number, look: number): boolean => {
    const px = shipX + Math.cos(ang) * look;
    const py = shipY + Math.sin(ang) * look;
    return px >= wallPad && px <= worldW - wallPad && py >= wallPad && py <= worldH - wallPad;
  };

  if (phase === 'inbound') {
    const relHeading = Math.abs(normalizeAngle(shipHeading - toTargetAngle));
    const closeEnoughToBreak = dist <= breakoffDist;
    const overshotBeam = dist <= breakoffDist + 65 && relHeading > 1.35 && timer > 0.55;
    if (closeEnoughToBreak || overshotBeam) {
      const peelMag = 0.58 + (shipId % 3) * 0.08;
      let candidateAngle = normalizeAngle(toTargetAngle + side * peelMag);
      if (!staysInsideWall(candidateAngle, 420)) {
        const altAngle = normalizeAngle(toTargetAngle - side * peelMag);
        if (staysInsideWall(altAngle, 420)) {
          side = side === 1 ? -1 : 1;
          candidateAngle = altAngle;
        }
      }
      phase = 'extend';
      timer = 0;
      breakAngle = candidateAngle;
    }
  } else {
    // Gently steer back inward if about to hit arena perimeter while extending
    if (!staysInsideWall(breakAngle, 260)) {
      const toCenter = Math.atan2(worldH * 0.5 - shipY, worldW * 0.5 - shipX);
      const diff = normalizeAngle(toCenter - breakAngle);
      breakAngle = normalizeAngle(breakAngle + clamp(diff, -dt * 2.2, dt * 2.2));
    }
    const clearedExtend = dist >= extendDist && timer >= 1.05;
    const timedOut = timer >= maxExtendSec;
    if (clearedExtend || timedOut) {
      phase = 'inbound';
      timer = 0;
      side = side === 1 ? -1 : 1;
    }
  }

  let goalX: number;
  let goalY: number;
  if (phase === 'inbound') {
    // Small lateral chord offset fans squadrons across the target while keeping nose well inside the 28 deg spinal cone
    const perpAngle = toTargetAngle + side * (Math.PI * 0.5);
    const chordOffset = Math.min(dist * 0.14, targetRadius * 0.34 + 14);
    goalX = aimX + Math.cos(perpAngle) * chordOffset;
    goalY = aimY + Math.sin(perpAngle) * chordOffset;
  } else {
    goalX = shipX + Math.cos(breakAngle) * 520;
    goalY = shipY + Math.sin(breakAngle) * 520;
  }

  const margin = 110;
  goalX = clamp(goalX, margin, worldW - margin);
  goalY = clamp(goalY, margin, worldH - margin);

  return { targetX: goalX, targetY: goalY, phase, timer, side, breakAngle };
}
