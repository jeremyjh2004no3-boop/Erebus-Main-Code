import type { TechNodeDef } from '../data/types';

export const TECH_BRANCH_META: Record<
  TechNodeDef['branch'],
  { label: string; color: string; glow: string; angleDeg: number }
> = {
  hull: { label: 'Hull & Keels', color: '#f59e0b', glow: 'rgba(245,158,11,0.45)', angleDeg: -90 },
  command: { label: 'Fleet Command', color: '#38bdf8', glow: 'rgba(56,189,248,0.45)', angleDeg: -18 },
  ordnance: { label: 'Ordnance & Wings', color: '#f43f5e', glow: 'rgba(244,63,94,0.45)', angleDeg: 54 },
  logistics: { label: 'Logistics & Caps', color: '#10b981', glow: 'rgba(16,185,129,0.45)', angleDeg: 126 },
  systems: { label: 'Sensors & Systems', color: '#a855f7', glow: 'rgba(168,85,247,0.45)', angleDeg: 198 },
};

export const TECH_BRANCH_ORDER: TechNodeDef['branch'][] = [
  'hull',
  'command',
  'ordnance',
  'logistics',
  'systems',
];

export const TECH_CANVAS_SIZE = 2760;
export const TECH_CENTER = TECH_CANVAS_SIZE / 2;

export const TECH_TIER_RADII = [360, 610, 860, 1110] as const;
export const TECH_LABEL_RADIUS = 1310;
export const TECH_SECTOR_HALF_DEG = 36;

/** Outer box reserved for each hex node + its full wrapped 2-line label beneath it. */
export const TECH_NODE_BOX_W = 148;
export const TECH_NODE_BOX_H = 104;
export const TECH_NODE_BOX_CENTER_OFFSET_Y = 22;

export interface PositionedTechNode {
  node: TechNodeDef;
  x: number;
  y: number;
  isKeystone: boolean;
}

export interface TechClusterHex {
  branch: TechNodeDef['branch'];
  x: number;
  y: number;
  r: number;
  color: string;
  label: string;
  angleDeg: number;
}

export interface TechConstellationLayout {
  positioned: PositionedTechNode[];
  posById: Map<string, PositionedTechNode>;
  clusterHexes: TechClusterHex[];
}

/** Generate SVG polygon points string for a regular hexagon. */
export function buildHexPoints(cx: number, cy: number, radius: number, pointyTop = true): string {
  const pts: string[] = [];
  const startDeg = pointyTop ? -90 : 0;
  for (let i = 0; i < 6; i++) {
    const a = ((startDeg + i * 60) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * radius).toFixed(1)},${(cy + Math.sin(a) * radius).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** Generate SVG path string for a radial pie wedge sector. */
export function buildSectorWedgePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  centerAngleDeg: number,
  halfSpanDeg: number,
): string {
  const a0 = ((centerAngleDeg - halfSpanDeg) * Math.PI) / 180;
  const a1 = ((centerAngleDeg + halfSpanDeg) * Math.PI) / 180;
  const x0i = cx + Math.cos(a0) * innerR;
  const y0i = cy + Math.sin(a0) * innerR;
  const x0o = cx + Math.cos(a0) * outerR;
  const y0o = cy + Math.sin(a0) * outerR;
  const x1o = cx + Math.cos(a1) * outerR;
  const y1o = cy + Math.sin(a1) * outerR;
  const x1i = cx + Math.cos(a1) * innerR;
  const y1i = cy + Math.sin(a1) * innerR;
  return [
    `M ${x0i.toFixed(1)} ${y0i.toFixed(1)}`,
    `L ${x0o.toFixed(1)} ${y0o.toFixed(1)}`,
    `A ${outerR} ${outerR} 0 0 1 ${x1o.toFixed(1)} ${y1o.toFixed(1)}`,
    `L ${x1i.toFixed(1)} ${y1i.toFixed(1)}`,
    `A ${innerR} ${innerR} 0 0 0 ${x0i.toFixed(1)} ${y0i.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function getBoxCenterY(y: number): number {
  return y + TECH_NODE_BOX_CENTER_OFFSET_Y;
}

/** Returns true if two positioned node+label bounding boxes overlap. */
export function techNodeBoxesOverlap(
  a: { x: number; y: number },
  b: { x: number; y: number },
  pad = 0,
): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(getBoxCenterY(a.y) - getBoxCenterY(b.y));
  return dx < TECH_NODE_BOX_W + pad && dy < TECH_NODE_BOX_H + pad;
}

/** Shortest signed angle delta from `refRad` to `angleRad` in [-PI, PI]. */
function signedAngleDelta(angleRad: number, refRad: number): number {
  let d = angleRad - refRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Computes a tidy, symmetrical, collision-free hexagonal constellation layout.
 * Each of the 5 branches stays cleanly inside its own 72° wedge with mirrored tier
 * formations (spine / pair / triangle / chevron) and radial corridor clamping.
 */
export function computeTechConstellationLayout(allNodes: TechNodeDef[]): TechConstellationLayout {
  const nodes: PositionedTechNode[] = [];
  const map = new Map<string, PositionedTechNode>();
  const clusterHexes: TechClusterHex[] = [];

  // Keep initial node arcs inside ±23° so every branch leaves a crisp corridor before ±36° dividers
  const maxSectorSpreadDeg = 46;
  const clampHalfRad = ((TECH_SECTOR_HALF_DEG - 9) * Math.PI) / 180;

  for (const branch of TECH_BRANCH_ORDER) {
    const meta = TECH_BRANCH_META[branch];
    const baseRad = (meta.angleDeg * Math.PI) / 180;
    const bNodes = allNodes.filter((n) => n.branch === branch);

    clusterHexes.push({
      branch,
      x: TECH_CENTER + Math.cos(baseRad) * 610,
      y: TECH_CENTER + Math.sin(baseRad) * 610,
      r: 168,
      color: meta.color,
      label: meta.label,
      angleDeg: meta.angleDeg,
    });

    const byTier = new Map<number, TechNodeDef[]>();
    for (const n of bNodes) {
      const list = byTier.get(n.tier) ?? [];
      list.push(n);
      byTier.set(n.tier, list);
    }

    for (const tier of [1, 2, 3, 4] as const) {
      const tierNodes = (byTier.get(tier) ?? []).sort(
        (a, b) => a.creditCost - b.creditCost || a.id.localeCompare(b.id),
      );
      if (tierNodes.length === 0) continue;

      const baseRadius = TECH_TIER_RADII[tier - 1];
      const n = tierNodes.length;
      const minArcPerNode = TECH_NODE_BOX_W + 22;
      const desiredSpreadDeg = ((n - 1) * minArcPerNode / baseRadius) * (180 / Math.PI);
      const spreadRad = (Math.min(maxSectorSpreadDeg, Math.max(0, desiredSpreadDeg)) * Math.PI) / 180;

      // Symmetrical radial offset by count so every tier forms a balanced mirror image around baseRad:
      // 1 -> centered on spine
      // 2 -> mirrored pair on arc
      // 3 -> center peak slightly forward, outer pair balanced behind
      // 4 -> inner pair slightly forward, outer pair balanced behind (clean chevron)
      tierNodes.forEach((node, idx) => {
        const t = n === 1 ? 0 : idx / (n - 1) - 0.5;
        const angle = baseRad + t * spreadRad;
        let radialOffset = 0;
        if (n === 3) {
          radialOffset = idx === 1 ? 42 : -18;
        } else if (n === 4) {
          radialOffset = idx === 1 || idx === 2 ? 46 : -26;
        }
        const r = baseRadius + radialOffset;
        const p: PositionedTechNode = {
          node,
          x: TECH_CENTER + Math.cos(angle) * r,
          y: TECH_CENTER + Math.sin(angle) * r,
          isKeystone: tier >= 4,
        };
        nodes.push(p);
        map.set(node.id, p);
      });
    }
  }

  // Deterministic AABB relaxation pass with soft sector clamping so arms stay tidy & symmetrical
  const minNexusClearanceX = 152;
  const minNexusClearanceY = 132;
  const marginX = TECH_NODE_BOX_W * 0.7;
  const marginY = TECH_NODE_BOX_H * 0.85;
  const pad = 12;

  for (let iter = 0; iter < 140; iter++) {
    let moved = false;

    // 1. Keep clear of the central nexus hex
    for (const p of nodes) {
      const dx = p.x - TECH_CENTER;
      const dy = getBoxCenterY(p.y) - TECH_CENTER;
      if (Math.abs(dx) < minNexusClearanceX && Math.abs(dy) < minNexusClearanceY) {
        const dist = Math.hypot(dx, dy) || 1;
        p.x += (dx / dist) * 10;
        p.y += (dy / dist) * 10;
        moved = true;
      }
    }

    // 2. Pairwise AABB repulsion along minimum penetration axis
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = getBoxCenterY(b.y) - getBoxCenterY(a.y);
        const overlapX = TECH_NODE_BOX_W + pad - Math.abs(dx);
        const overlapY = TECH_NODE_BOX_H + pad - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          if (overlapX < overlapY * 1.15) {
            const sign = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const shift = overlapX * 0.5 + 1;
            a.x -= sign * shift;
            b.x += sign * shift;
          } else {
            const sign = dy === 0 ? (j % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const shift = overlapY * 0.5 + 1;
            a.y -= sign * shift;
            b.y += sign * shift;
          }
        }
      }
    }

    // 3. Keep every node neatly inside its branch's angular wedge & canvas bounds
    for (const p of nodes) {
      const meta = TECH_BRANCH_META[p.node.branch];
      const baseRad = (meta.angleDeg * Math.PI) / 180;
      const vx = p.x - TECH_CENTER;
      const vy = p.y - TECH_CENTER;
      const dist = Math.hypot(vx, vy);
      if (dist > 180) {
        const delta = signedAngleDelta(Math.atan2(vy, vx), baseRad);
        if (Math.abs(delta) > clampHalfRad) {
          const clampedAngle = baseRad + Math.sign(delta) * clampHalfRad;
          p.x = TECH_CENTER + Math.cos(clampedAngle) * dist;
          p.y = TECH_CENTER + Math.sin(clampedAngle) * dist;
          moved = true;
        }
      }
      p.x = Math.max(marginX, Math.min(TECH_CANVAS_SIZE - marginX, p.x));
      p.y = Math.max(marginY, Math.min(TECH_CANVAS_SIZE - marginY - 36, p.y));
    }

    if (!moved) break;
  }

  return { positioned: nodes, posById: map, clusterHexes };
}
