export type SettingsSearchCategory =
  | 'audio'
  | 'graphics'
  | 'camera'
  | 'gameplay'
  | 'accessibility'
  | 'system';

export interface SettingsSearchEntry {
  id: string;
  category: SettingsSearchCategory;
  label: string;
  keywords: string;
}

export const SETTINGS_SEARCH_ENTRIES: readonly SettingsSearchEntry[] = [
  // Audio
  { id: 'master-mute', category: 'audio', label: 'Master Audio', keywords: 'mute sound volume silence audio' },
  { id: 'soundtrack', category: 'audio', label: 'Now Playing Soundtrack', keywords: 'music track song skip play' },
  { id: 'intensity', category: 'audio', label: 'Battle Soundtrack Intensity Controller', keywords: 'eq horns drone dynamic music intensity' },
  { id: 'master-vol', category: 'audio', label: 'Master Volume', keywords: 'ceiling loudness volume audio' },
  { id: 'music-vol', category: 'audio', label: 'Soundtrack Music Volume', keywords: 'music orchestral volume' },
  { id: 'sfx-vol', category: 'audio', label: 'Weapons & Combat SFX', keywords: 'sfx cannons lasers explosions volume' },
  { id: 'alert-vol', category: 'audio', label: 'Tactical Alerts & Alarms', keywords: 'alerts alarms horns warnings volume' },
  { id: 'ui-vol', category: 'audio', label: 'Interface & UI Sounds', keywords: 'ui click buttons chimes volume' },
  { id: 'spatial-audio', category: 'audio', label: 'Spatial Stereo Audio', keywords: 'stereo pan 3d audio speakers' },
  { id: 'mute-blur', category: 'audio', label: 'Mute in Background', keywords: 'background focus tab mute' },

  // Graphics
  { id: 'gfx-preset', category: 'graphics', label: '3D Graphics Quality Preset', keywords: 'low medium high cinematic quality fullscreen' },
  { id: 'res-scale', category: 'graphics', label: 'Render Resolution Scale', keywords: 'resolution sharpness fps scale 3d' },
  { id: 'fps-cap', category: 'graphics', label: 'Frame Rate Limit', keywords: 'fps cap 30 60 120 unlimited frame rate' },
  { id: 'starfield', category: 'graphics', label: 'Starfield Density', keywords: 'stars background density' },
  { id: 'shadows', category: 'graphics', label: 'Dynamic Shadow Maps', keywords: 'shadows lighting quality' },
  { id: 'tactical-grid', category: 'graphics', label: 'Tactical Grid Plane', keywords: 'grid sector boundary lines' },
  { id: 'bloom', category: 'graphics', label: 'Selective HDR Bloom', keywords: 'bloom glow radius threshold engines explosions' },
  { id: 'aa', category: 'graphics', label: 'Anti-Aliasing', keywords: 'fxaa anti aliasing jagged edges' },
  { id: 'color-lens', category: 'graphics', label: 'Color Grading & Lens Effects', keywords: 'exposure contrast saturation temperature chromatic aberration vignette film grain' },

  // Camera & Input
  { id: 'zoom-sens', category: 'camera', label: 'Scroll Zoom Sensitivity', keywords: 'scroll wheel zoom speed sensitivity' },
  { id: 'pan-speed', category: 'camera', label: 'Camera Pan Speed', keywords: 'wasd arrows pan movement speed' },
  { id: 'orbit-sens', category: 'camera', label: 'Orbit Rotation Sensitivity', keywords: 'right drag orbit rotate camera' },
  { id: 'fov', category: 'camera', label: 'Battle Field of View (FOV)', keywords: 'fov field of view camera angle' },
  { id: 'shake', category: 'camera', label: 'Impact Screen Shake', keywords: 'camera shake trauma impact explosions' },
  { id: 'invert-zoom', category: 'camera', label: 'Invert Zoom Direction', keywords: 'invert reverse wheel zoom' },
  { id: 'edge-scroll', category: 'camera', label: 'Edge Scrolling', keywords: 'edge screen pan cursor' },
  { id: 'invert-orbit', category: 'camera', label: 'Invert Orbit X/Y Axis', keywords: 'invert flip orbit drag axis' },
  { id: 'cam-mode', category: 'camera', label: 'Battle Camera Mode & Kill Cam', keywords: '3d topdown kill cam cinematic' },

  // Gameplay & HUD
  { id: 'health-bars', category: 'gameplay', label: 'Ship Health Bars', keywords: 'hull armor shield hp bars' },
  { id: 'battle-speed', category: 'gameplay', label: 'Default Battle Speed', keywords: '1x 2x 3x speed simulation' },
  { id: 'battle-size', category: 'gameplay', label: 'Battle Size (Per Side)', keywords: 'fleet size ship limit cap 10 20 40 80 100' },
  { id: 'hud-scale', category: 'gameplay', label: 'Battle HUD Scale', keywords: 'hud ui size scale interface' },
  { id: 'comms-dur', category: 'gameplay', label: 'Radio Comms & Portrait Comms', keywords: 'comms radio portraits banter duration' },
  { id: 'overlays', category: 'gameplay', label: 'Sensors, Fire Arcs, Admiral Banners & Order Lines', keywords: 'sensors arcs range banners order lines' },
  { id: 'auto-pause', category: 'gameplay', label: 'Auto-Pause Battle Start & Background', keywords: 'pause start tab focus' },
  { id: 'fps-counter', category: 'gameplay', label: 'Show FPS Counter', keywords: 'fps counter telemetry frame rate' },

  // Accessibility
  { id: 'reduced-motion', category: 'accessibility', label: 'Reduced Motion', keywords: 'reduced motion shake animations comfort' },
  { id: 'high-contrast', category: 'accessibility', label: 'High-Contrast HUD', keywords: 'high contrast borders opaque readability' },
  { id: 'font-scale', category: 'accessibility', label: 'Interface Text Scale', keywords: 'font text size scale larger readability' },
  { id: 'a11y-comms', category: 'accessibility', label: 'Comms Display Duration', keywords: 'comms reading duration accessibility' },

  // System & Dev
  { id: 'reset-all', category: 'system', label: 'Reset All Settings', keywords: 'factory defaults reset clear restore' },
  { id: 'economy-ledger', category: 'system', label: 'Economy Ledger', keywords: 'credits income upkeep moons ledger' },
  { id: 'dev-mode', category: 'system', label: 'Enable Dev Mode', keywords: 'dev developer mode kurax admirals spawn fog cheats telemetry' },
];

export function doesSettingMatch(
  query: string,
  title: string,
  description = '',
  extraKeywords = '',
): boolean {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = `${title} ${description} ${extraKeywords}`.toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export function getMatchingCategories(query: string): Set<SettingsSearchCategory> {
  const trimmed = query.trim();
  if (!trimmed) {
    return new Set(['audio', 'graphics', 'camera', 'gameplay', 'accessibility', 'system']);
  }
  const matched = new Set<SettingsSearchCategory>();
  for (const entry of SETTINGS_SEARCH_ENTRIES) {
    if (doesSettingMatch(trimmed, entry.label, '', entry.keywords)) {
      matched.add(entry.category);
    }
  }
  return matched;
}
