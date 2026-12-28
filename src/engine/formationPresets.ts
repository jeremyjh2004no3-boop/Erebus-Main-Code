import type { FormationParams, FormationType } from '../data/types';
import { clamp } from './movement';

export interface FormationPreset {
  id: string;
  name: string;
  description: string;
  params: FormationParams;
  builtIn?: boolean;
}

export const FORMATION_SHAPES: Array<{ id: FormationType; label: string }> = [
  { id: 'line_of_battle', label: 'Line' },
  { id: 'wedge', label: 'Wedge' },
  { id: 'screen', label: 'Screen' },
  { id: 'echelon', label: 'Echelon' },
  { id: 'pincer', label: 'Pincer' },
];

export const BUILT_IN_FORMATION_PRESETS: FormationPreset[] = [
  {
    id: 'builtin_line',
    name: 'Line of Battle',
    description: 'Broadside naval line with balanced hull spacing.',
    builtIn: true,
    params: {
      baseShape: 'line_of_battle',
      spacing: 1.15,
      staggerDepth: 0,
      vectorAngleDeg: 0,
    },
  },
  {
    id: 'builtin_wedge',
    name: 'Spearhead Wedge',
    description: 'Forward-leaning chevron built to pierce heavy lines.',
    builtIn: true,
    params: {
      baseShape: 'wedge',
      spacing: 1.15,
      staggerDepth: 0.35,
      vectorAngleDeg: -12,
    },
  },
  {
    id: 'builtin_screen',
    name: 'Escort Screen',
    description: 'Protective escort ring around carriers and capitals.',
    builtIn: true,
    params: {
      baseShape: 'screen',
      spacing: 1.2,
      staggerDepth: 0,
      vectorAngleDeg: 0,
    },
  },
  {
    id: 'builtin_echelon',
    name: 'Staggered Echelon',
    description: 'Stepped diagonal firing lanes with inward flank vectors.',
    builtIn: true,
    params: {
      baseShape: 'echelon',
      spacing: 1.2,
      staggerDepth: 0.75,
      vectorAngleDeg: -18,
    },
  },
  {
    id: 'builtin_pincer',
    name: 'Pincer Envelope',
    description: 'Twin wide flanking wings converging on the center.',
    builtIn: true,
    params: {
      baseShape: 'pincer',
      spacing: 1.4,
      staggerDepth: 0.6,
      vectorAngleDeg: -30,
    },
  },
  {
    id: 'builtin_flak_spread',
    name: 'Loose Flak Spread',
    description: 'Wide alternating dispersion to minimize splash damage.',
    builtIn: true,
    params: {
      baseShape: 'line_of_battle',
      spacing: 1.85,
      staggerDepth: -0.6,
      vectorAngleDeg: 18,
    },
  },
];

const STORAGE_KEY = 'starfleet_formation_presets_v1';

export function getDefaultFormationParams(shape: FormationType = 'line_of_battle'): FormationParams {
  const match = BUILT_IN_FORMATION_PRESETS.find((p) => p.params.baseShape === shape);
  return match
    ? { ...match.params }
    : { baseShape: shape, spacing: 1.15, staggerDepth: 0, vectorAngleDeg: 0 };
}

export function sanitizeFormationParams(raw: Partial<FormationParams>): FormationParams {
  const validShapes: FormationType[] = ['line_of_battle', 'wedge', 'screen', 'echelon', 'pincer'];
  const baseShape = raw.baseShape && validShapes.includes(raw.baseShape) ? raw.baseShape : 'line_of_battle';
  const spacing = Number.isFinite(raw.spacing) ? clamp(Number(raw.spacing), 0.7, 2.2) : 1.15;
  const staggerDepth = Number.isFinite(raw.staggerDepth) ? clamp(Number(raw.staggerDepth), -1.5, 1.5) : 0;
  const vectorAngleDeg = Number.isFinite(raw.vectorAngleDeg) ? clamp(Number(raw.vectorAngleDeg), -45, 45) : 0;
  return {
    baseShape,
    spacing: Math.round(spacing * 100) / 100,
    staggerDepth: Math.round(staggerDepth * 100) / 100,
    vectorAngleDeg: Math.round(vectorAngleDeg),
  };
}

export function createCustomPreset(name: string, params: FormationParams, existingId?: string): FormationPreset {
  const trimmed = name.trim().slice(0, 32) || 'Custom Formation';
  const clean = sanitizeFormationParams(params);
  const shapeLabel = FORMATION_SHAPES.find((s) => s.id === clean.baseShape)?.label ?? 'Line';
  return {
    id: existingId ?? `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    description: `${shapeLabel} · ${clean.spacing.toFixed(2)}× gap · ${clean.vectorAngleDeg >= 0 ? '+' : ''}${clean.vectorAngleDeg}° vector`,
    params: clean,
    builtIn: false,
  };
}

export function formatVectorMode(angleDeg: number): string {
  if (angleDeg <= -5) return `Converge ${Math.abs(angleDeg)}°`;
  if (angleDeg >= 5) return `Spread ${angleDeg}°`;
  return 'Parallel 0°';
}

export function loadCustomFormationPresets(): FormationPreset[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string' && item.params)
      .map((item) => ({
        id: item.id,
        name: String(item.name).slice(0, 32),
        description: typeof item.description === 'string' ? item.description : '',
        params: sanitizeFormationParams(item.params),
        builtIn: false,
      }));
  } catch {
    return [];
  }
}

export function saveCustomFormationPresets(presets: FormationPreset[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = presets.filter((p) => !p.builtIn);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}
