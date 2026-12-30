import type { FactionId, ShipClass } from '../data/types';
import { UNITS } from '../data/units';

export interface GalaxyFleetShipPlacement {
  unitId: string;
  shipClass: ShipClass;
  x: number;
  y: number;
  z: number;
  /** Target world-space length of this hull on the galaxy map. */
  targetLength: number;
  /** Approximate horizontal collision radius for spacing checks. */
  footprintRadius: number;
  /** Subtle uniform scale accent (flagship stands slightly prouder). */
  scaleBoost: number;
}

export interface GalaxyFleetLayout {
  placements: GalaxyFleetShipPlacement[];
  totalCount: number;
  displayCount: number;
  overflowCount: number;
  formationRadius: number;
  /** Deterministic sorted composition signature for rebuild detection. */
  compositionKey: string;
  /** True when the fleet has at least one capital warship. */
  hasCapital: boolean;
}

/** Max individual ship models rendered inside a single galaxy map fleet cluster. */
export const MAX_MAP_FLEET_MODELS = 28;

const CLASS_PRIORITY: Record<ShipClass, number> = {
  capital: 0,
  base: 0,
  structure: 1,
  cruiser: 2,
  frigate: 3,
  corvette: 4,
  bomber: 5,
  fighter: 6,
  interceptor: 7,
};

const CLASS_MAP_LENGTH: Record<ShipClass, number> = {
  base: 4.8,
  capital: 4.15,
  structure: 3.0,
  cruiser: 2.85,
  frigate: 2.05,
  corvette: 1.48,
  bomber: 1.02,
  fighter: 0.94,
  interceptor: 0.88,
};

/** Class reference lengths (post-scale) used to give heavier capitals subtly larger presence. */
const CLASS_REF_LENGTH: Partial<Record<ShipClass, number>> = {
  capital: 400,
  cruiser: 170,
  frigate: 124,
  corvette: 82,
};

export function getMapShipTargetLength(unitId: string, fallbackClass: ShipClass = 'frigate'): number {
  const def = UNITS[unitId];
  const shipClass = def?.shipClass ?? fallbackClass;
  const base = CLASS_MAP_LENGTH[shipClass] ?? 2.0;
  if (!def) return base;
  const ref = CLASS_REF_LENGTH[shipClass];
  if (!ref) return base;
  const ratio = Math.max(0.88, Math.min(1.18, def.length / ref));
  return Math.round(base * ratio * 100) / 100;
}

export function getFleetCompositionKey(ships: ReadonlyArray<{ unitId: string }>): string {
  const counts = new Map<string, number>();
  for (const s of ships) {
    counts.set(s.unitId, (counts.get(s.unitId) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, n]) => `${id}:${n}`)
    .join(',');
}

/** Fallback representative ships if a caller only supplies a numeric ship count. */
export function buildFallbackFleetList(faction: FactionId, count: number): Array<{ unitId: string }> {
  const roster =
    faction === 'thanaric'
      ? { cap: 'mars', cap2: 'imperator', cru: 'legatus', frig: 'vindicator', corv: 'sentinel', ftr: 'piercer' }
      : faction === 'xyntaria'
      ? { cap: 'sovereign', cap2: 'resolute', cru: 'concord', frig: 'concrete', corv: 'sentry', ftr: 'talon' }
      : faction === 'dronos'
      ? { cap: 'drn_29_colossus', cap2: 'car_28_forge', cru: 'crs_16_broadside', frig: 'frg_05_lance', corv: 'crv_03_sentry', ftr: 'ftr_01_scythe' }
      : { cap: 'defiler', cap2: 'alpha', cru: 'falk', frig: 'bastion', corv: 'wasp', ftr: 'lynx' };

  const out: Array<{ unitId: string }> = [];
  const n = Math.max(1, Math.floor(count));
  for (let i = 0; i < n; i++) {
    if (i === 0 && n >= 4) out.push({ unitId: roster.cap });
    else if (i === 1 && n >= 8) out.push({ unitId: roster.cap2 });
    else if (i % 4 === 0 && n >= 3) out.push({ unitId: roster.cru });
    else if (i % 3 === 1) out.push({ unitId: roster.frig });
    else if (i % 3 === 2) out.push({ unitId: roster.corv });
    else out.push({ unitId: roster.ftr });
  }
  return out;
}

function hasAnyOverlap(px: number, pz: number, r: number, padding: number, placed: GalaxyFleetShipPlacement[]): boolean {
  for (const other of placed) {
    const minDist = r + other.footprintRadius + padding;
    if (Math.hypot(px - other.x, pz - other.z) < minDist - 1e-3) return true;
  }
  return false;
}

function resolveCollision(
  x: number,
  y: number,
  z: number,
  r: number,
  placed: GalaxyFleetShipPlacement[]
): { x: number; y: number; z: number } {
  let px = x;
  let pz = z;
  const padding = 0.28;
  const preferredSide = z === 0 ? (placed.length % 2 === 0 ? 1 : -1) : Math.sign(z);

  for (let iter = 0; iter < 64; iter++) {
    let shiftX = 0;
    let shiftZ = 0;
    let anyHit = false;

    for (const other of placed) {
      const dx = px - other.x;
      const dz = pz - other.z;
      const dist = Math.hypot(dx, dz);
      const minDist = r + other.footprintRadius + padding;
      if (dist < minDist) {
        anyHit = true;
        const overlap = minDist - dist + 0.06;
        if (dist < 1e-4) {
          shiftZ += overlap * preferredSide;
          shiftX -= overlap * 0.45;
        } else {
          shiftX += (dx / dist) * overlap;
          shiftZ += (dz / dist) * overlap;
        }
      }
    }

    if (!anyHit) return { x: px, y, z: pz };
    // Clamp step length to avoid ping-pong oscillation between neighboring hulls
    const shiftMag = Math.hypot(shiftX, shiftZ);
    const stepCap = 2.4;
    if (shiftMag > stepCap) {
      const s = stepCap / shiftMag;
      shiftX *= s;
      shiftZ *= s;
    }
    px += shiftX;
    pz += shiftZ;
  }

  // Deterministic outward spiral fallback guarantees zero overlap even in ultra-dense armadas
  if (hasAnyOverlap(px, pz, r, padding, placed)) {
    const baseAngle = Math.atan2(z || preferredSide, x - 0.5);
    for (let ring = 1; ring <= 24; ring++) {
      const rad = ring * 1.15;
      for (let s = 0; s < 16; s++) {
        const a = baseAngle + (s / 16) * Math.PI * 2;
        const cx = x + Math.cos(a) * rad;
        const cz = z + Math.sin(a) * rad;
        if (!hasAnyOverlap(cx, cz, r, padding, placed)) {
          return { x: cx, y, z: cz };
        }
      }
    }
  }
  return { x: px, y, z: pz };
}

function assignSymmetricRow(
  items: Array<{ unitId: string; shipClass: ShipClass; len: number; rad: number; boost: number }>,
  baseX: number,
  baseY: number,
  stepZ: number,
  sweepX: number,
  yAlt: number,
  placed: GalaxyFleetShipPlacement[],
  centerOccupied: boolean
): void {
  if (items.length === 0) return;

  // Group into ranks when a class has many ships so wings stay crisp & compact
  let idx = 0;
  let rank = 0;
  while (idx < items.length) {
    const maxPerRank = centerOccupied ? 4 : 5;
    const rankItems = items.slice(idx, idx + maxPerRank);
    const rankX = baseX - rank * Math.max(2.2, stepZ * 0.92);
    const rankY = baseY + (rank % 2 === 1 ? -0.42 : 0.0);

    for (let j = 0; j < rankItems.length; j++) {
      const item = rankItems[j];
      let z = 0;
      let backX = 0;
      if (centerOccupied) {
        const pair = Math.floor(j / 2) + 1;
        const side = j % 2 === 0 ? 1 : -1;
        z = side * (pair * stepZ);
        backX = -pair * sweepX;
      } else if (j === 0) {
        z = 0;
        backX = 0;
      } else {
        const pair = Math.floor((j - 1) / 2) + 1;
        const side = (j - 1) % 2 === 0 ? 1 : -1;
        z = side * (pair * stepZ);
        backX = -pair * sweepX;
      }
      const y = rankY + (j % 2 === 0 ? yAlt : -yAlt * 0.85);
      const pos = resolveCollision(rankX + backX, y, z, item.rad, placed);
      placed.push({
        unitId: item.unitId,
        shipClass: item.shipClass,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        targetLength: item.len,
        footprintRadius: item.rad,
        scaleBoost: item.boost,
      });
    }
    idx += rankItems.length;
    rank++;
  }
}

/**
 * Computes a deterministic 3D naval wedge/echelon formation facing +X for the galaxy map.
 * Displays every actual ship up to MAX_MAP_FLEET_MODELS, prioritizing heavier warships first.
 */
export function computeGalaxyFleetLayout(ships: ReadonlyArray<{ unitId: string }>): GalaxyFleetLayout {
  const totalCount = ships.length;
  const compositionKey = getFleetCompositionKey(ships);
  if (totalCount === 0) {
    return {
      placements: [],
      totalCount: 0,
      displayCount: 0,
      overflowCount: 0,
      formationRadius: 2.0,
      compositionKey: '',
      hasCapital: false,
    };
  }

  const enriched = ships
    .map((s, origIdx) => {
      const def = UNITS[s.unitId];
      const shipClass: ShipClass = def?.shipClass ?? 'frigate';
      const len = getMapShipTargetLength(s.unitId, shipClass);
      const priority = CLASS_PRIORITY[shipClass] ?? 5;
      const threat = def?.threatRating ?? 5;
      return { unitId: s.unitId, shipClass, len, priority, threat, origIdx };
    })
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (b.threat !== a.threat) return b.threat - a.threat;
      if (a.unitId !== b.unitId) return a.unitId.localeCompare(b.unitId);
      return a.origIdx - b.origIdx;
    });

  const display = enriched.slice(0, MAX_MAP_FLEET_MODELS);
  const overflowCount = Math.max(0, totalCount - display.length);
  const hasCapital = display.some((d) => d.shipClass === 'capital' || d.shipClass === 'base');

  // Subtle armada grandeur boost when total ships overflow past MAX_MAP_FLEET_MODELS
  const overflowScale = overflowCount > 0 ? Math.min(1.16, 1 + overflowCount * 0.008) : 1.0;

  const toItem = (d: (typeof display)[number], boost: number) => {
    const finalBoost = boost * overflowScale;
    const rad = d.len * 0.52 * finalBoost;
    return { unitId: d.unitId, shipClass: d.shipClass, len: d.len, rad, boost: finalBoost };
  };

  const capitals = display.filter((d) => d.shipClass === 'capital' || d.shipClass === 'base' || d.shipClass === 'structure');
  const cruisers = display.filter((d) => d.shipClass === 'cruiser');
  const frigates = display.filter((d) => d.shipClass === 'frigate');
  const corvettes = display.filter((d) => d.shipClass === 'corvette');
  const fighters = display.filter(
    (d) => d.shipClass === 'fighter' || d.shipClass === 'interceptor' || d.shipClass === 'bomber'
  );

  const placed: GalaxyFleetShipPlacement[] = [];

  if (display.length === 1) {
    const only = display[0];
    const item = toItem(only, 1.15);
    placed.push({
      unitId: item.unitId,
      shipClass: item.shipClass,
      x: 0,
      y: 0,
      z: 0,
      targetLength: item.len,
      footprintRadius: item.rad,
      scaleBoost: item.boost,
    });
  } else {
    // 1. Flagship / Capital battle line anchoring the center-front spine
    if (capitals.length > 0) {
      const flag = toItem(capitals[0], 1.12);
      placed.push({
        unitId: flag.unitId,
        shipClass: flag.shipClass,
        x: 1.4,
        y: 0.45,
        z: 0,
        targetLength: flag.len,
        footprintRadius: flag.rad,
        scaleBoost: flag.boost,
      });
      if (capitals.length > 1) {
        const restCaps = capitals.slice(1).map((c) => toItem(c, 1.0));
        assignSymmetricRow(restCaps, -0.5, 0.2, 3.65, 1.65, 0.25, placed, true);
      }
    }

    // 2. Cruisers form commanding inner flanks (or lead line if no capitals)
    const cruiserItems = cruisers.map((c, i) => toItem(c, !hasCapital && i === 0 ? 1.08 : 1.0));
    if (cruiserItems.length > 0) {
      if (capitals.length === 0) {
        assignSymmetricRow(cruiserItems, 1.2, 0.25, 2.75, 1.2, 0.2, placed, false);
      } else {
        assignSymmetricRow(cruiserItems, -0.35, 0.05, 3.25, 1.35, 0.22, placed, true);
      }
    }

    // 3. Frigates screen the flanks and aft shoulders
    const frigItems = frigates.map((f) => toItem(f, 1.0));
    if (frigItems.length > 0) {
      const leadX = capitals.length === 0 && cruisers.length === 0 ? 1.0 : capitals.length > 0 ? 1.9 : 0.6;
      const spreadZ = capitals.length > 0 || cruisers.length > 0 ? 3.5 : 2.15;
      assignSymmetricRow(frigItems, leadX, -0.15, spreadZ, 1.15, 0.28, placed, capitals.length > 0 || cruisers.length > 0);
    }

    // 4. Corvettes form outer nimble picket arcs
    const corvItems = corvettes.map((c) => toItem(c, 1.0));
    if (corvItems.length > 0) {
      const hasLarger = capitals.length > 0 || cruisers.length > 0 || frigates.length > 0;
      const leadX = hasLarger ? 2.6 : 0.6;
      const spreadZ = hasLarger ? 2.85 : 1.6;
      assignSymmetricRow(corvItems, leadX, 0.55, spreadZ, 0.95, 0.35, placed, hasLarger);
    }

    // 5. Fighters & bombers swarm slightly above the vanguard shoulders
    const ftrItems = fighters.map((f) => toItem(f, 1.0));
    if (ftrItems.length > 0) {
      const hasLarger = capitals.length > 0 || cruisers.length > 0 || frigates.length > 0 || corvettes.length > 0;
      const leadX = hasLarger ? 3.2 : 0.4;
      const spreadZ = hasLarger ? 1.95 : 1.25;
      assignSymmetricRow(ftrItems, leadX, 1.05, spreadZ, 0.65, 0.3, placed, hasLarger);
    }
  }

  // Re-center formation horizontally around X/Z centroid so orbiting/turning pivots cleanly
  let sumX = 0;
  let sumZ = 0;
  for (const p of placed) {
    sumX += p.x;
    sumZ += p.z;
  }
  const cx = sumX / placed.length;
  const cz = sumZ / placed.length;
  let maxRadius = 0;
  for (const p of placed) {
    p.x -= cx;
    p.z -= cz;
    const edge = Math.hypot(p.x, p.z) + p.footprintRadius;
    if (edge > maxRadius) maxRadius = edge;
  }

  return {
    placements: placed,
    totalCount,
    displayCount: display.length,
    overflowCount,
    formationRadius: Math.max(2.1, Math.round(maxRadius * 100) / 100),
    compositionKey,
    hasCapital,
  };
}
