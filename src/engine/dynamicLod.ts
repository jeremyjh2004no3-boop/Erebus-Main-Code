/**
 * Dynamic level-of-detail (LOD) scaling for particle emitters and debris simulation
 * driven by the active on-screen warship count during fleet engagements.
 */

export type DynamicFxLodTier = 'full' | 'high' | 'medium' | 'low' | 'extreme';

export interface DynamicFxLodState {
  onScreenWarships: number;
  tier: DynamicFxLodTier;
  /** Multiplier applied to emitted particle counts (0.16 .. 1.0). */
  particleEmitScale: number;
  /** Multiplier applied to emitted continuous smoke / damage plume counts (0.12 .. 1.0). */
  smokeEmitScale: number;
  /** Multiplier applied to emitted hull debris counts (0.18 .. 1.0). */
  debrisEmitScale: number;
  /** Multiplier applied to rendered particle & smoke instance budgets (0.24 .. 1.0). */
  particleBudgetScale: number;
  /** Multiplier applied to active debris simulation cap & rendered debris budget (0.22 .. 1.0). */
  debrisBudgetScale: number;
  /** Multiplier applied to newly emitted particle lifetimes (0.5 .. 1.0). */
  particleLifeScale: number;
  /** Multiplier applied to newly emitted debris lifetimes (0.42 .. 1.0). */
  debrisLifeScale: number;
  /** Multiplier applied to FX camera cull distances (0.54 .. 1.0). */
  cullDistScale: number;
  /** Continuous emitter tick divider (1, 2, or 3). */
  emitterStride: number;
  /** Render-side particle sampling stride for non-hero bursts (1 or 2). */
  renderStride: number;
}

const DEFAULT_FULL_LOD: DynamicFxLodState = {
  onScreenWarships: 0,
  tier: 'full',
  particleEmitScale: 1.0,
  smokeEmitScale: 1.0,
  debrisEmitScale: 1.0,
  particleBudgetScale: 1.0,
  debrisBudgetScale: 1.0,
  particleLifeScale: 1.0,
  debrisLifeScale: 1.0,
  cullDistScale: 1.0,
  emitterStride: 1,
  renderStride: 1,
};

export const FULL_DYNAMIC_FX_LOD: DynamicFxLodState = Object.freeze({ ...DEFAULT_FULL_LOD });

interface Breakpoint {
  ships: number;
  particleEmitScale: number;
  smokeEmitScale: number;
  debrisEmitScale: number;
  particleBudgetScale: number;
  debrisBudgetScale: number;
  particleLifeScale: number;
  debrisLifeScale: number;
  cullDistScale: number;
}

const LOD_CURVE: readonly Breakpoint[] = [
  { ships: 14, particleEmitScale: 1.0, smokeEmitScale: 1.0, debrisEmitScale: 1.0, particleBudgetScale: 1.0, debrisBudgetScale: 1.0, particleLifeScale: 1.0, debrisLifeScale: 1.0, cullDistScale: 1.0 },
  { ships: 26, particleEmitScale: 0.78, smokeEmitScale: 0.72, debrisEmitScale: 0.78, particleBudgetScale: 0.85, debrisBudgetScale: 0.82, particleLifeScale: 0.9, debrisLifeScale: 0.88, cullDistScale: 0.9 },
  { ships: 42, particleEmitScale: 0.52, smokeEmitScale: 0.45, debrisEmitScale: 0.52, particleBudgetScale: 0.62, debrisBudgetScale: 0.58, particleLifeScale: 0.78, debrisLifeScale: 0.72, cullDistScale: 0.78 },
  { ships: 64, particleEmitScale: 0.3, smokeEmitScale: 0.24, debrisEmitScale: 0.32, particleBudgetScale: 0.38, debrisBudgetScale: 0.36, particleLifeScale: 0.62, debrisLifeScale: 0.55, cullDistScale: 0.65 },
  { ships: 88, particleEmitScale: 0.16, smokeEmitScale: 0.12, debrisEmitScale: 0.18, particleBudgetScale: 0.24, debrisBudgetScale: 0.22, particleLifeScale: 0.5, debrisLifeScale: 0.42, cullDistScale: 0.54 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function classifyTier(count: number): DynamicFxLodTier {
  if (count <= 14) return 'full';
  if (count <= 26) return 'high';
  if (count <= 42) return 'medium';
  if (count <= 64) return 'low';
  return 'extreme';
}

/**
 * Computes smooth dynamic FX LOD parameters from the number of active on-screen warships.
 */
export function computeDynamicFxLod(onScreenWarships: number): DynamicFxLodState {
  const n = Number.isFinite(onScreenWarships) ? Math.max(0, Math.floor(onScreenWarships)) : 0;
  const tier = classifyTier(n);
  if (n <= LOD_CURVE[0].ships) {
    return { ...DEFAULT_FULL_LOD, onScreenWarships: n, tier };
  }
  const last = LOD_CURVE[LOD_CURVE.length - 1];
  if (n >= last.ships) {
    return {
      onScreenWarships: n,
      tier,
      particleEmitScale: last.particleEmitScale,
      smokeEmitScale: last.smokeEmitScale,
      debrisEmitScale: last.debrisEmitScale,
      particleBudgetScale: last.particleBudgetScale,
      debrisBudgetScale: last.debrisBudgetScale,
      particleLifeScale: last.particleLifeScale,
      debrisLifeScale: last.debrisLifeScale,
      cullDistScale: last.cullDistScale,
      emitterStride: 3,
      renderStride: 2,
    };
  }

  let lo = LOD_CURVE[0];
  let hi = last;
  for (let i = 0; i < LOD_CURVE.length - 1; i++) {
    if (n >= LOD_CURVE[i].ships && n <= LOD_CURVE[i + 1].ships) {
      lo = LOD_CURVE[i];
      hi = LOD_CURVE[i + 1];
      break;
    }
  }
  const t = (n - lo.ships) / Math.max(1, hi.ships - lo.ships);

  return {
    onScreenWarships: n,
    tier,
    particleEmitScale: lerp(lo.particleEmitScale, hi.particleEmitScale, t),
    smokeEmitScale: lerp(lo.smokeEmitScale, hi.smokeEmitScale, t),
    debrisEmitScale: lerp(lo.debrisEmitScale, hi.debrisEmitScale, t),
    particleBudgetScale: lerp(lo.particleBudgetScale, hi.particleBudgetScale, t),
    debrisBudgetScale: lerp(lo.debrisBudgetScale, hi.debrisBudgetScale, t),
    particleLifeScale: lerp(lo.particleLifeScale, hi.particleLifeScale, t),
    debrisLifeScale: lerp(lo.debrisLifeScale, hi.debrisLifeScale, t),
    cullDistScale: lerp(lo.cullDistScale, hi.cullDistScale, t),
    emitterStride: n > 64 ? 3 : n > 26 ? 2 : 1,
    renderStride: n > 42 ? 2 : 1,
  };
}

/**
 * Scales an emission count by a dynamic LOD multiplier with safe clamping.
 */
export function scaleEmitCount(baseCount: number, scale: number, minWhenPositive = 0): number {
  if (!Number.isFinite(baseCount) || baseCount <= 0) return 0;
  const s = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
  const raw = Math.round(baseCount * s);
  return Math.max(minWhenPositive, Math.min(Math.round(baseCount), raw));
}
