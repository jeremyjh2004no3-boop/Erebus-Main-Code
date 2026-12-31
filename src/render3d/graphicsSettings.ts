/**
 * Adjustable AAA post-processing & visual feel settings.
 * Persisted to localStorage and broadcast live to active 3D renderers.
 */

export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'cinematic';
export type AntiAliasingMode = 'none' | 'fxaa';

export interface GraphicsSettings {
  preset: GraphicsPresetId;
  /** Selective HDR Bloom (only pixels brighter than threshold bloom). */
  bloomEnabled: boolean;
  bloomStrength: number; // 0 .. 0.65
  bloomRadius: number; // 0.05 .. 0.6
  bloomThreshold: number; // 0.85 .. 1.45 (default 1.05 = tight HDR only)
  /** Post-process anti-aliasing pass. */
  antiAliasing: AntiAliasingMode;
  /** ACES Filmic exposure multiplier. */
  exposure: number; // 0.75 .. 1.35
  /** Single-pass Color Grading controls. */
  contrast: number; // 0.85 .. 1.30
  saturation: number; // 0.75 .. 1.40
  /** Color warmth tint (-0.15 cool blue .. +0.15 warm amber). */
  temperature: number;
  /** Subtle radial chromatic aberration at screen edges. */
  chromaticAberration: number; // 0 .. 0.006
  /** Subtle edge vignette darkening. */
  vignette: number; // 0 .. 0.75
  /** Optional subtle film grain texture. */
  filmGrain: number; // 0 .. 0.10
  /** Screen shake intensity multiplier. */
  screenShake: number; // 0 .. 1.5
  /** Camera wheel zoom sensitivity multiplier across battle and galaxy views. */
  scrollSensitivity: number; // 0.5 .. 3.5
}

export const DEFAULT_SCROLL_SENSITIVITY = 1.8;

export const GRAPHICS_PRESETS: Record<GraphicsPresetId, GraphicsSettings> = {
  low: {
    preset: 'low',
    bloomEnabled: false,
    bloomStrength: 0.0,
    bloomRadius: 0.2,
    bloomThreshold: 1.12,
    antiAliasing: 'none',
    exposure: 1.02,
    contrast: 1.02,
    saturation: 1.0,
    temperature: 0.0,
    chromaticAberration: 0.0,
    vignette: 0.0,
    filmGrain: 0.0,
    screenShake: 0.7,
    scrollSensitivity: DEFAULT_SCROLL_SENSITIVITY,
  },
  medium: {
    preset: 'medium',
    bloomEnabled: true,
    bloomStrength: 0.18,
    bloomRadius: 0.22,
    bloomThreshold: 1.08,
    antiAliasing: 'none',
    exposure: 1.03,
    contrast: 1.04,
    saturation: 1.05,
    temperature: 0.01,
    chromaticAberration: 0.0,
    vignette: 0.16,
    filmGrain: 0.0,
    screenShake: 0.9,
    scrollSensitivity: DEFAULT_SCROLL_SENSITIVITY,
  },
  high: {
    preset: 'high',
    bloomEnabled: true,
    bloomStrength: 0.22,
    bloomRadius: 0.24,
    bloomThreshold: 1.05,
    antiAliasing: 'fxaa',
    exposure: 1.04,
    contrast: 1.06,
    saturation: 1.08,
    temperature: 0.02,
    chromaticAberration: 0.0012,
    vignette: 0.22,
    filmGrain: 0.015,
    screenShake: 1.0,
    scrollSensitivity: DEFAULT_SCROLL_SENSITIVITY,
  },
  cinematic: {
    preset: 'cinematic',
    bloomEnabled: true,
    bloomStrength: 0.30,
    bloomRadius: 0.28,
    bloomThreshold: 1.05,
    antiAliasing: 'fxaa',
    exposure: 1.06,
    contrast: 1.11,
    saturation: 1.14,
    temperature: 0.03,
    chromaticAberration: 0.0022,
    vignette: 0.34,
    filmGrain: 0.028,
    screenShake: 1.15,
    scrollSensitivity: DEFAULT_SCROLL_SENSITIVITY,
  },
};

export interface GraphicsLodProfile {
  maxParticles: number;
  maxSmoke: number;
  maxDebris: number;
  particleCullDist: number;
  smokeCullDist: number;
  debrisCullDist: number;
  fighterCullDist: number;
  trailCullDist: number;
  projectileCullDist: number;
  backgroundUpdateStride: number;
  particleStrideFar: number;
  shipDetailDist: number;
  afterburnerDist: number;
  shieldRippleDist: number;
  chargeGlowDist: number;
  damageScorchEnabled: boolean;
  fighterTrailsEnabled: boolean;
  maxTrailQuads: number;
  trailStepAdd: number;
  lighting: {
    hemiIntensity: number;
    keyIntensity: number;
    rimIntensity: number;
    envIntensity: number;
    rimEnabled: boolean;
    shadowsAllowed: boolean;
    galaxyStarLightIntensity: number;
    galaxyKeyIntensity: number;
    galaxyRimIntensity: number;
  };
}

export const GRAPHICS_LOD_PROFILES: Record<GraphicsPresetId, GraphicsLodProfile> = {
  low: {
    maxParticles: 180,
    maxSmoke: 90,
    maxDebris: 40,
    particleCullDist: 1900,
    smokeCullDist: 1500,
    debrisCullDist: 1700,
    fighterCullDist: 1650,
    trailCullDist: 1900,
    projectileCullDist: 2100,
    backgroundUpdateStride: 4,
    particleStrideFar: 3,
    shipDetailDist: 980,
    afterburnerDist: 1050,
    shieldRippleDist: 1450,
    chargeGlowDist: 1450,
    damageScorchEnabled: false,
    fighterTrailsEnabled: false,
    maxTrailQuads: 850,
    trailStepAdd: 2,
    lighting: {
      hemiIntensity: 0.92,
      keyIntensity: 1.48,
      rimIntensity: 0.0,
      envIntensity: 0.1,
      rimEnabled: false,
      shadowsAllowed: false,
      galaxyStarLightIntensity: 2.6,
      galaxyKeyIntensity: 1.0,
      galaxyRimIntensity: 0.0,
    },
  },
  medium: {
    maxParticles: 480,
    maxSmoke: 260,
    maxDebris: 95,
    particleCullDist: 3100,
    smokeCullDist: 2500,
    debrisCullDist: 2700,
    fighterCullDist: 2800,
    trailCullDist: 3200,
    projectileCullDist: 3400,
    backgroundUpdateStride: 2,
    particleStrideFar: 2,
    shipDetailDist: 1950,
    afterburnerDist: 2150,
    shieldRippleDist: 2650,
    chargeGlowDist: 2450,
    damageScorchEnabled: true,
    fighterTrailsEnabled: true,
    maxTrailQuads: 1900,
    trailStepAdd: 1,
    lighting: {
      hemiIntensity: 0.72,
      keyIntensity: 1.76,
      rimIntensity: 0.56,
      envIntensity: 0.2,
      rimEnabled: true,
      shadowsAllowed: false,
      galaxyStarLightIntensity: 2.95,
      galaxyKeyIntensity: 1.02,
      galaxyRimIntensity: 0.34,
    },
  },
  high: {
    maxParticles: 920,
    maxSmoke: 560,
    maxDebris: 160,
    particleCullDist: 4600,
    smokeCullDist: 3900,
    debrisCullDist: 4100,
    fighterCullDist: 4400,
    trailCullDist: 4800,
    projectileCullDist: 5000,
    backgroundUpdateStride: 1,
    particleStrideFar: 1,
    shipDetailDist: 3100,
    afterburnerDist: 3500,
    shieldRippleDist: 4100,
    chargeGlowDist: 3800,
    damageScorchEnabled: true,
    fighterTrailsEnabled: true,
    maxTrailQuads: 3400,
    trailStepAdd: 0,
    lighting: {
      hemiIntensity: 0.66,
      keyIntensity: 1.88,
      rimIntensity: 0.76,
      envIntensity: 0.26,
      rimEnabled: true,
      shadowsAllowed: true,
      galaxyStarLightIntensity: 3.2,
      galaxyKeyIntensity: 1.05,
      galaxyRimIntensity: 0.48,
    },
  },
  cinematic: {
    maxParticles: 1150,
    maxSmoke: 950,
    maxDebris: 200,
    particleCullDist: 6500,
    smokeCullDist: 5600,
    debrisCullDist: 5900,
    fighterCullDist: 6200,
    trailCullDist: 6800,
    projectileCullDist: 7000,
    backgroundUpdateStride: 1,
    particleStrideFar: 1,
    shipDetailDist: 4800,
    afterburnerDist: 5200,
    shieldRippleDist: 6000,
    chargeGlowDist: 5400,
    damageScorchEnabled: true,
    fighterTrailsEnabled: true,
    maxTrailQuads: 3800,
    trailStepAdd: 0,
    lighting: {
      hemiIntensity: 0.62,
      keyIntensity: 2.02,
      rimIntensity: 0.92,
      envIntensity: 0.32,
      rimEnabled: true,
      shadowsAllowed: true,
      galaxyStarLightIntensity: 3.6,
      galaxyKeyIntensity: 1.12,
      galaxyRimIntensity: 0.62,
    },
  },
};

export interface GraphicsPresetDisplayMeta {
  label: string;
  summary: string;
  resolutionScale: number;
  shadowsEnabled: boolean;
  starfieldDensity: number;
}

export const GRAPHICS_PRESET_META: Record<GraphicsPresetId, GraphicsPresetDisplayMeta> = {
  low: {
    label: 'Low',
    summary: 'Best FPS · 75% res · No shadows/bloom',
    resolutionScale: 0.75,
    shadowsEnabled: false,
    starfieldDensity: 0.5,
  },
  medium: {
    label: 'Medium',
    summary: 'Balanced · 100% res · Bloom · Soft LOD',
    resolutionScale: 1.0,
    shadowsEnabled: false,
    starfieldDensity: 0.85,
  },
  high: {
    label: 'High',
    summary: 'Sharp · Shadows · FXAA · Full FX',
    resolutionScale: 1.0,
    shadowsEnabled: true,
    starfieldDensity: 1.0,
  },
  cinematic: {
    label: 'Cinematic',
    summary: 'Ultra · 120% res · Max particles & glow',
    resolutionScale: 1.2,
    shadowsEnabled: true,
    starfieldDensity: 1.25,
  },
};

export function getLodProfile(preset: GraphicsPresetId): GraphicsLodProfile {
  return GRAPHICS_LOD_PROFILES[preset] ?? GRAPHICS_LOD_PROFILES.high;
}

const STORAGE_KEY = 'erebus_gfx_settings_v2';

type Listener = (settings: GraphicsSettings) => void;
const listeners = new Set<Listener>();

/**
 * SSR/Node-safe check for mobile, phone/tablet, or coarse-pointer touch devices.
 */
export function isMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const narrow = typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 900;
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent || '');
  return coarse || uaMobile || (narrow && ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0));
}

export function getDefaultGraphicsPresetId(): GraphicsPresetId {
  return isMobileDevice() ? 'low' : 'high';
}

function clamp(v: number, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

export function sanitizeGraphicsSettings(raw: Partial<GraphicsSettings> | null | undefined): GraphicsSettings {
  const defaultPreset = getDefaultGraphicsPresetId();
  const base = GRAPHICS_PRESETS[defaultPreset];
  if (!raw || typeof raw !== 'object') return { ...base };
  const preset: GraphicsPresetId =
    raw.preset === 'low' || raw.preset === 'medium' || raw.preset === 'high' || raw.preset === 'cinematic'
      ? raw.preset
      : defaultPreset;
  return {
    preset,
    bloomEnabled: typeof raw.bloomEnabled === 'boolean' ? raw.bloomEnabled : base.bloomEnabled,
    bloomStrength: clamp(raw.bloomStrength as number, 0, 0.65, base.bloomStrength),
    bloomRadius: clamp(raw.bloomRadius as number, 0.05, 0.6, base.bloomRadius),
    bloomThreshold: clamp(raw.bloomThreshold as number, 0.85, 1.45, base.bloomThreshold),
    antiAliasing: raw.antiAliasing === 'none' || raw.antiAliasing === 'fxaa' ? raw.antiAliasing : base.antiAliasing,
    exposure: clamp(raw.exposure as number, 0.75, 1.35, base.exposure),
    contrast: clamp(raw.contrast as number, 0.85, 1.3, base.contrast),
    saturation: clamp(raw.saturation as number, 0.75, 1.4, base.saturation),
    temperature: clamp(raw.temperature as number, -0.15, 0.15, base.temperature),
    chromaticAberration: clamp(raw.chromaticAberration as number, 0, 0.006, base.chromaticAberration),
    vignette: clamp(raw.vignette as number, 0, 0.75, base.vignette),
    filmGrain: clamp(raw.filmGrain as number, 0, 0.1, base.filmGrain),
    screenShake: clamp(raw.screenShake as number, 0, 1.5, base.screenShake),
    scrollSensitivity: clamp(raw.scrollSensitivity as number, 0.5, 3.5, base.scrollSensitivity),
  };
}

let currentSettings: GraphicsSettings | null = null;

export function loadGraphicsSettings(): GraphicsSettings {
  if (currentSettings) return { ...currentSettings };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      currentSettings = sanitizeGraphicsSettings(JSON.parse(saved));
      return { ...currentSettings };
    }
    // Migrate legacy quality key if present
    const legacy = localStorage.getItem('erebus_gfx_quality');
    if (legacy === 'low' || legacy === 'medium' || legacy === 'high') {
      currentSettings = { ...GRAPHICS_PRESETS[legacy] };
      return { ...currentSettings };
    }
  } catch {
    // ignore storage errors
  }
  currentSettings = { ...GRAPHICS_PRESETS[getDefaultGraphicsPresetId()] };
  return { ...currentSettings };
}

export function saveGraphicsSettings(next: GraphicsSettings): GraphicsSettings {
  const clean = sanitizeGraphicsSettings(next);
  currentSettings = clean;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    // Keep legacy quality key loosely synced for any readers
    const legacy = clean.preset === 'cinematic' ? 'high' : clean.preset;
    localStorage.setItem('erebus_gfx_quality', legacy);
  } catch {
    // ignore storage errors
  }
  for (const fn of listeners) {
    try {
      fn({ ...clean });
    } catch {
      // ignore listener errors
    }
  }
  return { ...clean };
}

export function subscribeGraphicsSettings(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
