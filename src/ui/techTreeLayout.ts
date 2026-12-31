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

export const TECH_CANVAS_SIZE = 2800;
export const TECH_CENTER = TECH_CANVAS_SIZE / 2;

export const TECH_TIER_RADII = [360, 620, 880, 1120] as const;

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

/**
 * Computes a collision-free hexagonal constellation layout for a faction's tech tree.
 * Every branch occupies its own 72-degree sector with generous radial spacing and
 * a deterministic AABB separation pass so neither hex nodes nor wrapped labels overlap.
 */
export function computeTechConstellationLayout(allNodes: TechNodeDef[]): TechConstellationLayout {
  const nodes: PositionedTechNode[] = [];
  const map = new Map<string, PositionedTechNode>();
  const clusterHexes: TechClusterHex[] = [];

  // 72° per branch sector -> keep initial spread inside ±29° leaving wide cross-branch corridors
  const maxSectorSpreadDeg = 58;

  for (const branch of TECH_BRANCH_ORDER) {
    const meta = TECH_BRANCH_META[branch];
    const baseRad = (meta.angleDeg * Math.PI) / 180;
    const bNodes = allNodes.filter((n) => n.branch === branch);

    clusterHexes.push({
      x: TECH_CENTER + Math.cos(baseRad) * 620,
      y: TECH_CENTER + Math.sin(baseRad) * 620,
      r: 175,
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
      // Compute comfortable angular step based on node count, bounded strictly within sector
      const minArcPerNode = TECH_NODE_BOX_W + 18;
      const desiredSpreadDeg = ((tierNodes.length - 1) * minArcPerNode / baseRadius) * (180 / Math.PI);
      const spreadRad = (Math.min(maxSectorSpreadDeg, Math.max(0, desiredSpreadDeg)) * Math.PI) / 180;

      tierNodes.forEach((node, idx) => {
        const t = tierNodes.length === 1 ? 0 : idx / (tierNodes.length - 1) - 0.5;
        const angle = baseRad + t * spreadRad;
        // Stagger odd nodes radially whenever a tier has 3+ nodes for crisp vertical clearance
        const stagger = tierNodes.length >= 3 && idx % 2 === 1 ? 78 : 0;
        const r = baseRadius + stagger;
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

  // Deterministic AABB relaxation pass: separate any overlapping node+label boxes AND
  // keep a clear moat around the central faction nexus hexagon.
  const minNexusClearanceX = 148;
  const minNexusClearanceY = 128;
  const marginX = TECH_NODE_BOX_W * 0.65;
  const marginY = TECH_NODE_BOX_H * 0.75;
  const pad = 10;

  for (let iter = 0; iter < 120; iter++) {
    let moved = false;

    // 1. Keep clear of the central nexus hex
    for (const p of nodes) {
      const dx = p.x - TECH_CENTER;
      const dy = getBoxCenterY(p.y) - TECH_CENTER;
      if (Math.abs(dx) < minNexusClearanceX && Math.abs(dy) < minNexusClearanceY) {
        const dist = Math.hypot(dx, dy) || 1;
        const push = 10;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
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

    // 3. Clamp inside canvas bounds (keeping outer edge clean for branch titles)
    for (const p of nodes) {
      p.x = Math.max(marginX, Math.min(TECH_CANVAS_SIZE - marginX, p.x));
      p.y = Math.max(marginY, Math.min(TECH_CANVAS_SIZE - marginY - 36, p.y));
    }

    if (!moved) break;
  }

  return { positioned: nodes, posById: map, clusterHexes };
}
