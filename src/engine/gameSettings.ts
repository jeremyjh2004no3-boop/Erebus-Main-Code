/**
 * Unified PC Game Settings store for Erebus Conflict.
 * Covers Audio channels, Camera/Controls, Gameplay/HUD, Accessibility,
 * and extra Graphics options (complementing render3d/graphicsSettings.ts).
 * Every option is persisted to localStorage and broadcast live to active systems.
 */

export type HealthBarsMode = 'always' | 'damaged' | 'selected' | 'off';
export type FpsCapOption = 0 | 30 | 60 | 120;
export type DefaultBattleSpeed = 1 | 2 | 3;
export type BattleSizeOption = 10 | 20 | 40 | 80 | 100;

export type SoundtrackIntensityPresetId = 'balanced' | 'war_horns' | 'deep_space' | 'cinematic' | 'custom';

export interface GameSettings {
  // Audio
  masterVolume: number; // 0 .. 1
  musicVolume: number; // 0 .. 1
  musicMuted: boolean;
  sfxVolume: number; // 0 .. 1
  alertVolume: number; // 0 .. 1
  uiVolume: number; // 0 .. 1
  spatialAudio: boolean;
  muteOnBlur: boolean;
  // Soundtrack Intensity Controller (combat horns vs. ambient space drone)
  soundtrackPreset: SoundtrackIntensityPresetId;
  hornDroneBalance: number; // -1 (ambient drone) .. +1 (combat horns)
  combatHornsGain: number; // 0 .. 1.5
  combatHornsFreq: number; // 650 .. 2600 Hz
  ambientDroneGain: number; // 0 .. 1.5
  ambientDroneCutoff: number; // 80 .. 360 Hz
  dynamicIntensityEnabled: boolean;

  // Extra Graphics & Display
  resolutionScale: number; // 0.65 .. 1.5
  shadowsEnabled: boolean;
  starfieldDensity: number; // 0.5 .. 1.5
  tacticalGridVisible: boolean;
  fpsCap: FpsCapOption;

  // Camera & Controls
  invertZoom: boolean;
  cameraPanSpeed: number; // 0.5 .. 2.5
  cameraOrbitSensitivity: number; // 0.4 .. 2.5
  invertOrbitX: boolean;
  invertOrbitY: boolean;
  edgeScrolling: boolean;
  battleFov: number; // 34 .. 68

  // Gameplay & HUD
  healthBarsMode: HealthBarsMode;
  showTacticalArcs: boolean;
  showAdmiralBanners: boolean;
  showOrderLines: boolean;
  hudScale: number; // 0.8 .. 1.25
  commsDurationScale: number; // 0.6 .. 2.0
  defaultBattleSpeed: DefaultBattleSpeed;
  battleSize: BattleSizeOption;
  autoPauseOnBattleStart: boolean;
  pauseOnBlur: boolean;
  showFpsCounter: boolean;

  // Accessibility
  reducedMotion: boolean;
  highContrastHud: boolean;
  fontScale: number; // 0.9 .. 1.2
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  // Audio
  masterVolume: 0.85,
  musicVolume: 0.24,
  musicMuted: false,
  sfxVolume: 0.85,
  alertVolume: 0.9,
  uiVolume: 0.75,
  spatialAudio: true,
  muteOnBlur: false,
  soundtrackPreset: 'balanced',
  hornDroneBalance: 0,
  combatHornsGain: 1.0,
  combatHornsFreq: 1250,
  ambientDroneGain: 1.0,
  ambientDroneCutoff: 190,
  dynamicIntensityEnabled: true,

  // Extra Graphics & Display
  resolutionScale: 1.0,
  shadowsEnabled: true,
  starfieldDensity: 1.0,
  tacticalGridVisible: true,
  fpsCap: 0,

  // Camera & Controls
  invertZoom: false,
  cameraPanSpeed: 1.0,
  cameraOrbitSensitivity: 1.0,
  invertOrbitX: false,
  invertOrbitY: false,
  edgeScrolling: false,
  battleFov: 44,

  // Gameplay & HUD
  healthBarsMode: 'damaged',
  showTacticalArcs: true,
  showAdmiralBanners: true,
  showOrderLines: true,
  hudScale: 1.0,
  commsDurationScale: 1.0,
  defaultBattleSpeed: 1,
  battleSize: 20,
  autoPauseOnBattleStart: false,
  pauseOnBlur: false,
  showFpsCounter: false,

  // Accessibility
  reducedMotion: false,
  highContrastHud: false,
  fontScale: 1.0,
};

export const SOUNDTRACK_INTENSITY_DEFAULTS = {
  soundtrackPreset: DEFAULT_GAME_SETTINGS.soundtrackPreset,
  hornDroneBalance: DEFAULT_GAME_SETTINGS.hornDroneBalance,
  combatHornsGain: DEFAULT_GAME_SETTINGS.combatHornsGain,
  combatHornsFreq: DEFAULT_GAME_SETTINGS.combatHornsFreq,
  ambientDroneGain: DEFAULT_GAME_SETTINGS.ambientDroneGain,
  ambientDroneCutoff: DEFAULT_GAME_SETTINGS.ambientDroneCutoff,
  dynamicIntensityEnabled: DEFAULT_GAME_SETTINGS.dynamicIntensityEnabled,
} as const;

export const SOUNDTRACK_INTENSITY_PRESETS: Record<
  Exclude<SoundtrackIntensityPresetId, 'custom'>,
  {
    label: string;
    description: string;
    hornDroneBalance: number;
    combatHornsGain: number;
    combatHornsFreq: number;
    ambientDroneGain: number;
    ambientDroneCutoff: number;
    dynamicIntensityEnabled: boolean;
  }
> = {
  balanced: {
    label: 'Balanced',
    description: 'Even brass presence and warm sub-space drone bed.',
    hornDroneBalance: 0,
    combatHornsGain: 1.0,
    combatHornsFreq: 1250,
    ambientDroneGain: 1.0,
    ambientDroneCutoff: 190,
    dynamicIntensityEnabled: true,
  },
  war_horns: {
    label: 'War Horns',
    description: 'Punchy aggressive brass swells over tight low-end.',
    hornDroneBalance: 0.65,
    combatHornsGain: 1.38,
    combatHornsFreq: 1480,
    ambientDroneGain: 0.62,
    ambientDroneCutoff: 140,
    dynamicIntensityEnabled: true,
  },
  deep_space: {
    label: 'Deep Space',
    description: 'Heavy cavernous drone resonance with softened horns.',
    hornDroneBalance: -0.68,
    combatHornsGain: 0.6,
    combatHornsFreq: 960,
    ambientDroneGain: 1.4,
    ambientDroneCutoff: 250,
    dynamicIntensityEnabled: false,
  },
  cinematic: {
    label: 'Cinematic',
    description: 'Wide low sub-bass with crisp, soaring combat brass.',
    hornDroneBalance: 0.25,
    combatHornsGain: 1.24,
    combatHornsFreq: 1360,
    ambientDroneGain: 1.22,
    ambientDroneCutoff: 210,
    dynamicIntensityEnabled: true,
  },
};

export const AUDIO_DEFAULTS = {
  masterVolume: DEFAULT_GAME_SETTINGS.masterVolume,
  musicVolume: DEFAULT_GAME_SETTINGS.musicVolume,
  musicMuted: DEFAULT_GAME_SETTINGS.musicMuted,
  sfxVolume: DEFAULT_GAME_SETTINGS.sfxVolume,
  alertVolume: DEFAULT_GAME_SETTINGS.alertVolume,
  uiVolume: DEFAULT_GAME_SETTINGS.uiVolume,
  spatialAudio: DEFAULT_GAME_SETTINGS.spatialAudio,
  muteOnBlur: DEFAULT_GAME_SETTINGS.muteOnBlur,
  ...SOUNDTRACK_INTENSITY_DEFAULTS,
} as const;

export const EXTRA_GRAPHICS_DEFAULTS = {
  resolutionScale: DEFAULT_GAME_SETTINGS.resolutionScale,
  shadowsEnabled: DEFAULT_GAME_SETTINGS.shadowsEnabled,
  starfieldDensity: DEFAULT_GAME_SETTINGS.starfieldDensity,
  tacticalGridVisible: DEFAULT_GAME_SETTINGS.tacticalGridVisible,
  fpsCap: DEFAULT_GAME_SETTINGS.fpsCap,
} as const;

export const CAMERA_DEFAULTS = {
  invertZoom: DEFAULT_GAME_SETTINGS.invertZoom,
  cameraPanSpeed: DEFAULT_GAME_SETTINGS.cameraPanSpeed,
  cameraOrbitSensitivity: DEFAULT_GAME_SETTINGS.cameraOrbitSensitivity,
  invertOrbitX: DEFAULT_GAME_SETTINGS.invertOrbitX,
  invertOrbitY: DEFAULT_GAME_SETTINGS.invertOrbitY,
  edgeScrolling: DEFAULT_GAME_SETTINGS.edgeScrolling,
  battleFov: DEFAULT_GAME_SETTINGS.battleFov,
} as const;

export const GAMEPLAY_DEFAULTS = {
  healthBarsMode: DEFAULT_GAME_SETTINGS.healthBarsMode,
  showTacticalArcs: DEFAULT_GAME_SETTINGS.showTacticalArcs,
  showAdmiralBanners: DEFAULT_GAME_SETTINGS.showAdmiralBanners,
  showOrderLines: DEFAULT_GAME_SETTINGS.showOrderLines,
  hudScale: DEFAULT_GAME_SETTINGS.hudScale,
  commsDurationScale: DEFAULT_GAME_SETTINGS.commsDurationScale,
  defaultBattleSpeed: DEFAULT_GAME_SETTINGS.defaultBattleSpeed,
  battleSize: DEFAULT_GAME_SETTINGS.battleSize,
  autoPauseOnBattleStart: DEFAULT_GAME_SETTINGS.autoPauseOnBattleStart,
  pauseOnBlur: DEFAULT_GAME_SETTINGS.pauseOnBlur,
  showFpsCounter: DEFAULT_GAME_SETTINGS.showFpsCounter,
} as const;

export const ACCESSIBILITY_DEFAULTS = {
  reducedMotion: DEFAULT_GAME_SETTINGS.reducedMotion,
  highContrastHud: DEFAULT_GAME_SETTINGS.highContrastHud,
  fontScale: DEFAULT_GAME_SETTINGS.fontScale,
} as const;

const STORAGE_KEY = 'erebus_game_settings_v1';

type Listener = (settings: GameSettings) => void;
const listeners = new Set<Listener>();

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function sanitizeGameSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const d = DEFAULT_GAME_SETTINGS;
  if (!raw || typeof raw !== 'object') return { ...d };

  const healthBarsMode: HealthBarsMode =
    raw.healthBarsMode === 'always' ||
    raw.healthBarsMode === 'damaged' ||
    raw.healthBarsMode === 'selected' ||
    raw.healthBarsMode === 'off'
      ? raw.healthBarsMode
      : d.healthBarsMode;

  const fpsCap: FpsCapOption =
    raw.fpsCap === 0 || raw.fpsCap === 30 || raw.fpsCap === 60 || raw.fpsCap === 120
      ? raw.fpsCap
      : d.fpsCap;

  const defaultBattleSpeed: DefaultBattleSpeed =
    raw.defaultBattleSpeed === 1 || raw.defaultBattleSpeed === 2 || raw.defaultBattleSpeed === 3
      ? raw.defaultBattleSpeed
      : d.defaultBattleSpeed;

  const battleSize: BattleSizeOption =
    raw.battleSize === 10 ||
    raw.battleSize === 20 ||
    raw.battleSize === 40 ||
    raw.battleSize === 80 ||
    raw.battleSize === 100
      ? raw.battleSize
      : d.battleSize;

  const soundtrackPreset: SoundtrackIntensityPresetId =
    raw.soundtrackPreset === 'balanced' ||
    raw.soundtrackPreset === 'war_horns' ||
    raw.soundtrackPreset === 'deep_space' ||
    raw.soundtrackPreset === 'cinematic' ||
    raw.soundtrackPreset === 'custom'
      ? raw.soundtrackPreset
      : d.soundtrackPreset;

  return {
    masterVolume: clamp(raw.masterVolume, 0, 1, d.masterVolume),
    musicVolume: clamp(raw.musicVolume, 0, 1, d.musicVolume),
    musicMuted: bool(raw.musicMuted, d.musicMuted),
    sfxVolume: clamp(raw.sfxVolume, 0, 1, d.sfxVolume),
    alertVolume: clamp(raw.alertVolume, 0, 1, d.alertVolume),
    uiVolume: clamp(raw.uiVolume, 0, 1, d.uiVolume),
    spatialAudio: bool(raw.spatialAudio, d.spatialAudio),
    muteOnBlur: bool(raw.muteOnBlur, d.muteOnBlur),
    soundtrackPreset,
    hornDroneBalance: clamp(raw.hornDroneBalance, -1, 1, d.hornDroneBalance),
    combatHornsGain: clamp(raw.combatHornsGain, 0, 1.5, d.combatHornsGain),
    combatHornsFreq: Math.round(clamp(raw.combatHornsFreq, 650, 2600, d.combatHornsFreq)),
    ambientDroneGain: clamp(raw.ambientDroneGain, 0, 1.5, d.ambientDroneGain),
    ambientDroneCutoff: Math.round(clamp(raw.ambientDroneCutoff, 80, 360, d.ambientDroneCutoff)),
    dynamicIntensityEnabled: bool(raw.dynamicIntensityEnabled, d.dynamicIntensityEnabled),

    resolutionScale: clamp(raw.resolutionScale, 0.65, 1.5, d.resolutionScale),
    shadowsEnabled: bool(raw.shadowsEnabled, d.shadowsEnabled),
    starfieldDensity: clamp(raw.starfieldDensity, 0.5, 1.5, d.starfieldDensity),
    tacticalGridVisible: bool(raw.tacticalGridVisible, d.tacticalGridVisible),
    fpsCap,

    invertZoom: bool(raw.invertZoom, d.invertZoom),
    cameraPanSpeed: clamp(raw.cameraPanSpeed, 0.5, 2.5, d.cameraPanSpeed),
    cameraOrbitSensitivity: clamp(raw.cameraOrbitSensitivity, 0.4, 2.5, d.cameraOrbitSensitivity),
    invertOrbitX: bool(raw.invertOrbitX, d.invertOrbitX),
    invertOrbitY: bool(raw.invertOrbitY, d.invertOrbitY),
    edgeScrolling: bool(raw.edgeScrolling, d.edgeScrolling),
    battleFov: Math.round(clamp(raw.battleFov, 34, 68, d.battleFov)),

    healthBarsMode,
    showTacticalArcs: bool(raw.showTacticalArcs, d.showTacticalArcs),
    showAdmiralBanners: bool(raw.showAdmiralBanners, d.showAdmiralBanners),
    showOrderLines: bool(raw.showOrderLines, d.showOrderLines),
    hudScale: clamp(raw.hudScale, 0.8, 1.25, d.hudScale),
    commsDurationScale: clamp(raw.commsDurationScale, 0.6, 2.0, d.commsDurationScale),
    defaultBattleSpeed,
    battleSize,
    autoPauseOnBattleStart: bool(raw.autoPauseOnBattleStart, d.autoPauseOnBattleStart),
    pauseOnBlur: bool(raw.pauseOnBlur, d.pauseOnBlur),
    showFpsCounter: bool(raw.showFpsCounter, d.showFpsCounter),

    reducedMotion: bool(raw.reducedMotion, d.reducedMotion),
    highContrastHud: bool(raw.highContrastHud, d.highContrastHud),
    fontScale: clamp(raw.fontScale, 0.9, 1.2, d.fontScale),
  };
}

let cachedSettings: GameSettings | null = null;

export function loadGameSettings(): GameSettings {
  if (cachedSettings) return { ...cachedSettings };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      cachedSettings = sanitizeGameSettings(JSON.parse(saved));
      return { ...cachedSettings };
    }
  } catch {
    // ignore storage errors
  }
  cachedSettings = { ...DEFAULT_GAME_SETTINGS };
  return { ...cachedSettings };
}

export function saveGameSettings(next: GameSettings): GameSettings {
  const clean = sanitizeGameSettings(next);
  cachedSettings = clean;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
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

export function patchGameSettings(partial: Partial<GameSettings>): GameSettings {
  return saveGameSettings({ ...loadGameSettings(), ...partial });
}

export function resetGameSettings(): GameSettings {
  return saveGameSettings({ ...DEFAULT_GAME_SETTINGS });
}

export function subscribeGameSettings(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
