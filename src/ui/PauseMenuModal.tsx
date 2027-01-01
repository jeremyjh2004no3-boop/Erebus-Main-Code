import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  Camera,
  CheckCircle2,
  Coins,
  Eye,
  Gamepad2,
  HardDrive,
  HelpCircle,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  Music,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Settings,
  Shield,
  SkipForward,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_SCROLL_SENSITIVITY,
  GRAPHICS_PRESETS,
  GRAPHICS_PRESET_META,
  getDefaultGraphicsPresetId,
  loadGraphicsSettings,
  saveGraphicsSettings,
  type GraphicsPresetId,
  type GraphicsSettings,
} from '../render3d/graphicsSettings';
import {
  ACCESSIBILITY_DEFAULTS,
  AUDIO_DEFAULTS,
  CAMERA_DEFAULTS,
  DEFAULT_GAME_SETTINGS,
  EXTRA_GRAPHICS_DEFAULTS,
  GAMEPLAY_DEFAULTS,
  SOUNDTRACK_INTENSITY_PRESETS,
  loadGameSettings,
  patchGameSettings,
  resetGameSettings,
  type BattleSizeOption,
  type DefaultBattleSpeed,
  type FpsCapOption,
  type GameSettings,
  type HealthBarsMode,
} from '../engine/gameSettings';
import { audio } from '../engine/audio';
import type { CampaignState, FactionId } from '../data/types';
import type { BattleSimulation } from '../engine/simulation';
import { DebugPanel } from './DebugPanel';
import { EconomyDebugPanel } from './EconomyDebugPanel';
import { SoundtrackIntensityModal } from './SoundtrackIntensityModal';

export type PauseTab = 'menu' | 'settings' | 'help' | 'dev';
type SettingsCategory = 'audio' | 'graphics' | 'camera' | 'gameplay' | 'accessibility' | 'system';

export interface PauseMenuSettingsProps {
  muted: boolean;
  onToggleMute: () => void;
  graphicsPreset: GraphicsPresetId;
  onChangeGraphicsPreset: (p: GraphicsPresetId) => void;
  cameraMode: '3d' | 'topdown';
  onToggleCameraMode?: () => void;
  killCamEnabled: boolean;
  onToggleKillCam?: () => void;
  commsEnabled: boolean;
  onToggleComms: () => void;
  sensorsEnabled: boolean;
  onToggleSensors: () => void;
  devModeEnabled: boolean;
  onToggleDevMode: () => void;
  scrollSensitivity: number;
  onChangeScrollSensitivity: (val: number) => void;
}

interface PauseMenuModalProps {
  open: boolean;
  context: 'title' | 'galaxy' | 'battle';
  initialTab?: PauseTab;
  onClose: () => void;
  onReturnToTitle?: () => void;
  returnLabel?: string;
  settings: PauseMenuSettingsProps;
  // Optional Battle hooks
  sim?: BattleSimulation | null;
  playerFaction?: FactionId;
  onForceRefresh?: () => void;
  onSpawnUnit?: (unitId: string, faction: FactionId) => void;
  onRechargeShields?: () => void;
  onInstantBattleWin?: () => void;
  onTriggerKillCamReset?: () => void;
  debugOverlayOpen?: boolean;
  onToggleDebugOverlay?: () => void;
  // Optional Galaxy hooks
  campaign?: CampaignState | null;
  onGrantResources?: () => void;
  onRevealAllFog?: () => void;
  onForceSaveCampaign?: () => void;
  onOpenSaveSlots?: () => void;
}

interface SliderCardProps {
  id?: string;
  testId?: string;
  valueTestId?: string;
  label: string;
  description?: string;
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  format: (v: number) => string;
  minLabel?: string;
  maxLabel?: string;
  onChange: (val: number) => void;
  onReset?: () => void;
}

const SliderCard: React.FC<SliderCardProps> = ({
  id,
  testId,
  valueTestId,
  label,
  description,
  value,
  defaultValue,
  min,
  max,
  step,
  disabled,
  format,
  minLabel,
  maxLabel,
  onChange,
  onReset,
}) => (
  <div
    className={`rounded-lg border border-slate-800/90 bg-[#0f1625]/70 p-3.5 space-y-2 ${
      disabled ? 'opacity-50' : ''
    }`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-[11px] font-bold uppercase tracking-wider text-slate-100">
          {label}
        </label>
        {description && <div className="text-[11px] text-slate-400 leading-snug">{description}</div>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span
          data-testid={valueTestId}
          className="text-xs font-mono font-bold tabular-nums text-sky-300 min-w-[3.2rem] text-right"
        >
          {format(value)}
        </span>
        {onReset && (
          <button
            type="button"
            disabled={disabled}
            onClick={onReset}
            className="px-2 py-0.5 rounded border border-slate-700 bg-slate-900 text-[10px] uppercase tracking-wider text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer disabled:cursor-not-allowed"
          >
            Reset
          </button>
        )}
      </div>
    </div>
    <input
      id={id}
      data-testid={testId}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="aaa-slider w-full"
    />
    {(minLabel || maxLabel || defaultValue !== undefined) && (
      <div className="flex justify-between text-[10px] font-mono text-slate-500 tabular-nums">
        <span>{minLabel ?? format(min)}</span>
        {defaultValue !== undefined && <span>Default ({format(defaultValue)})</span>}
        <span>{maxLabel ?? format(max)}</span>
      </div>
    )}
  </div>
);

interface ToggleCardProps {
  icon?: React.ReactNode;
  label: string;
  description: string;
  active: boolean;
  onLabel?: string;
  offLabel?: string;
  accent?: 'emerald' | 'sky' | 'amber' | 'rose';
  onClick: () => void;
}

const ToggleCard: React.FC<ToggleCardProps> = ({
  icon,
  label,
  description,
  active,
  onLabel = 'ON',
  offLabel = 'OFF',
  accent = 'emerald',
  onClick,
}) => {
  const activeStyle =
    accent === 'amber'
      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
      : accent === 'rose'
        ? 'bg-rose-500/25 border-rose-400/60 text-rose-100'
        : accent === 'sky'
          ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
          : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200';

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-lg border border-slate-800/90 bg-[#0f1625]/70 hover:border-slate-600 p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && <span className="shrink-0">{icon}</span>}
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">{label}</div>
          <div className="text-[10px] text-slate-400 leading-snug">{description}</div>
        </div>
      </div>
      <span
        className={`shrink-0 px-2.5 py-1 rounded border text-[10px] font-mono font-bold uppercase tracking-wider ${
          active ? activeStyle : 'bg-slate-900 border-slate-700 text-slate-400'
        }`}
      >
        {active ? onLabel : offLabel}
      </span>
    </button>
  );
};

interface SegmentedCardProps<T extends string | number> {
  label: string;
  description?: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (val: T) => void;
}

function SegmentedCard<T extends string | number>({
  label,
  description,
  value,
  options,
  onChange,
}: SegmentedCardProps<T>) {
  return (
    <div className="rounded-lg border border-slate-800/90 bg-[#0f1625]/70 p-3.5 space-y-2.5">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">{label}</div>
        {description && <div className="text-[10px] text-slate-400">{description}</div>}
      </div>
      <div
        className={`grid gap-1.5 ${
          options.length <= 2
            ? 'grid-cols-2'
            : options.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {options.map((opt) => (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`py-1.5 px-2 rounded-md text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
              value === opt.value
                ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const CATEGORIES: Array<{ id: SettingsCategory; label: string; icon: React.ReactNode }> = [
  { id: 'audio', label: 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
  { id: 'graphics', label: 'Graphics', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'camera', label: 'Camera & Input', icon: <Camera className="w-3.5 h-3.5" /> },
  { id: 'gameplay', label: 'Gameplay & HUD', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
  { id: 'accessibility', label: 'Accessibility', icon: <Accessibility className="w-3.5 h-3.5" /> },
  { id: 'system', label: 'System & Dev', icon: <Monitor className="w-3.5 h-3.5" /> },
];

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  open,
  context,
  initialTab,
  onClose,
  onReturnToTitle,
  returnLabel = 'Return to Main Menu',
  settings,
  sim,
  playerFaction = 'thanaric',
  onForceRefresh,
  onSpawnUnit,
  onRechargeShields,
  onInstantBattleWin,
  onTriggerKillCamReset,
  debugOverlayOpen = false,
  onToggleDebugOverlay,
  campaign,
  onGrantResources,
  onRevealAllFog,
  onForceSaveCampaign,
  onOpenSaveSlots,
}) => {
  const defaultTab: PauseTab = context === 'title' ? 'settings' : initialTab ?? 'menu';
  const [tab, setTab] = useState<PauseTab>(defaultTab);
  const [category, setCategory] = useState<SettingsCategory>('audio');
  const [economyOpen, setEconomyOpen] = useState(false);
  const [intensityModalOpen, setIntensityModalOpen] = useState(false);
  const [gs, setGs] = useState<GameSettings>(() => loadGameSettings());
  const [gfx, setGfx] = useState<GraphicsSettings>(() => loadGraphicsSettings());
  const [trackTitle, setTrackTitle] = useState<string>(() => audio.getCurrentTrackTitle());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(context === 'title' ? 'settings' : initialTab ?? 'menu');
      setGs(loadGameSettings());
      setGfx(loadGraphicsSettings());
      setTrackTitle(audio.getCurrentTrackTitle());
      setIsFullscreen(typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false);
    } else {
      setEconomyOpen(false);
      setIntensityModalOpen(false);
    }
  }, [open, context, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (intensityModalOpen) {
        setIntensityModalOpen(false);
      } else if (economyOpen) {
        setEconomyOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, intensityModalOpen, economyOpen, onClose]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!open) return null;

  const isTitle = context === 'title';

  const updateGs = (partial: Partial<GameSettings>) => {
    const next = patchGameSettings(partial);
    setGs(next);
    audio.applySettings({
      masterVolume: next.masterVolume,
      musicVolume: next.musicVolume,
      musicMuted: next.musicMuted,
      sfxVolume: next.sfxVolume,
      alertVolume: next.alertVolume,
      uiVolume: next.uiVolume,
      spatialAudio: next.spatialAudio,
      hornDroneBalance: next.hornDroneBalance,
      combatHornsGain: next.combatHornsGain,
      combatHornsFreq: next.combatHornsFreq,
      ambientDroneGain: next.ambientDroneGain,
      ambientDroneCutoff: next.ambientDroneCutoff,
      dynamicIntensityEnabled: next.dynamicIntensityEnabled,
    });
  };

  const updateGfx = (partial: Partial<GraphicsSettings>) => {
    const next = saveGraphicsSettings({ ...gfx, ...partial });
    setGfx(next);
  };

  const flashReset = (msg: string) => {
    setResetFeedback(msg);
    window.setTimeout(() => setResetFeedback((cur) => (cur === msg ? null : cur)), 2000);
  };

  const toggleFullscreen = async () => {
    audio.playUiClick();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Browser may block fullscreen in sandboxed iframe — safe no-op
    }
  };

  const resetAllSettings = () => {
    audio.playUiClick(520);
    const nextGs = resetGameSettings();
    setGs(nextGs);
    audio.applySettings({
      masterVolume: nextGs.masterVolume,
      musicVolume: nextGs.musicVolume,
      musicMuted: nextGs.musicMuted,
      sfxVolume: nextGs.sfxVolume,
      alertVolume: nextGs.alertVolume,
      uiVolume: nextGs.uiVolume,
      spatialAudio: nextGs.spatialAudio,
      hornDroneBalance: nextGs.hornDroneBalance,
      combatHornsGain: nextGs.combatHornsGain,
      combatHornsFreq: nextGs.combatHornsFreq,
      ambientDroneGain: nextGs.ambientDroneGain,
      ambientDroneCutoff: nextGs.ambientDroneCutoff,
      dynamicIntensityEnabled: nextGs.dynamicIntensityEnabled,
    });
    const defaultPreset = getDefaultGraphicsPresetId();
    const nextGfx = saveGraphicsSettings({ ...GRAPHICS_PRESETS[defaultPreset] });
    setGfx(nextGfx);
    settings.onChangeGraphicsPreset(defaultPreset);
    settings.onChangeScrollSensitivity(DEFAULT_SCROLL_SENSITIVITY);
    if (settings.muted) settings.onToggleMute();
    if (!settings.commsEnabled) settings.onToggleComms();
    if (!settings.sensorsEnabled) settings.onToggleSensors();
    flashReset('All settings restored to defaults.');
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5"
      style={{ backgroundColor: 'rgba(4, 7, 14, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isTitle ? 'Settings' : 'Pause Menu'}
      onClick={() => {
        if (!intensityModalOpen) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-xl border border-slate-700/80 bg-[#0b101b] text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-slate-800 bg-[#0f1625]">
          <div className="flex items-center gap-2.5">
            {isTitle ? (
              <Settings className="w-4 h-4 text-sky-400" />
            ) : (
              <Pause className="w-4 h-4 text-amber-400" />
            )}
            <h2 className="text-sm font-bold tracking-[0.2em] uppercase text-slate-100">
              {isTitle ? 'Game Settings' : context === 'battle' ? 'Battle Paused' : 'Campaign Paused'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {resetFeedback && (
              <span className="text-[11px] font-mono text-emerald-300 mr-2">{resetFeedback}</span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Primary Navigation Tabs */}
        <div className="hud-scroll flex items-center gap-1 px-4 py-2 border-b border-slate-800 bg-[#0a0f19] overflow-x-auto">
          {!isTitle && (
            <button
              type="button"
              onClick={() => setTab('menu')}
              className={`px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0 ${
                tab === 'menu'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Pause Menu
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0 ${
              tab === 'settings'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" /> Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('help')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0 ${
              tab === 'help'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" /> Help &amp; Controls
          </button>
          {settings.devModeEnabled && (
            <button
              type="button"
              onClick={() => setTab('dev')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0 ${
                tab === 'dev'
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                  : 'text-rose-300/80 hover:text-rose-200 border border-transparent'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" /> Dev Mode
            </button>
          )}
        </div>

        {/* Settings Sub-Category Bar */}
        {tab === 'settings' && (
          <div className="hud-scroll flex items-center gap-1.5 px-4 py-2 border-b border-slate-800/80 bg-[#080d16] overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                data-testid={`settings-cat-${cat.id}`}
                onClick={() => {
                  audio.playUiClick(580);
                  setCategory(cat.id);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-[0.14em] border cursor-pointer transition-colors shrink-0 ${
                  category === cat.id
                    ? 'bg-sky-500/20 border-sky-400/80 text-sky-100'
                    : 'bg-[#0c1322] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                {cat.icon}
                {cat.label}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable Body with Custom Dark Scrollbar */}
        <div className="hud-scroll flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          {/* PAUSE MENU */}
          {tab === 'menu' && !isTitle && (
            <div className="max-w-sm mx-auto py-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex items-center justify-center gap-2 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-[0.18em] text-xs cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" /> Resume {context === 'battle' ? 'Battle' : 'Campaign'}
              </button>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
              >
                <Settings className="w-4 h-4 text-sky-400" /> Settings
              </button>
              <button
                type="button"
                onClick={() => setTab('help')}
                className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
              >
                <HelpCircle className="w-4 h-4 text-sky-400" /> Controls &amp; Tutorial
              </button>
              {settings.devModeEnabled && (
                <button
                  type="button"
                  onClick={() => setTab('dev')}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-rose-500/50 bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
                >
                  <Wrench className="w-4 h-4" /> Dev Mode &amp; Spawn Ship
                </button>
              )}
              {context === 'galaxy' && onForceSaveCampaign && (
                <button
                  type="button"
                  onClick={onForceSaveCampaign}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-200 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" /> Save Campaign
                </button>
              )}
              {context === 'galaxy' && onOpenSaveSlots && (
                <button
                  type="button"
                  data-testid="pause-save-slots-btn"
                  onClick={onOpenSaveSlots}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-sky-500/40 bg-sky-950/45 hover:bg-sky-900/60 text-sky-200 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
                >
                  <HardDrive className="w-4 h-4" /> Save / Load Slots
                </button>
              )}
              {onReturnToTitle && (
                <button
                  type="button"
                  onClick={onReturnToTitle}
                  className="flex items-center justify-center gap-2 py-2.5 mt-2 rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-rose-950/60 hover:border-rose-600/60 text-slate-300 hover:text-rose-200 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
                >
                  {returnLabel}
                </button>
              )}
            </div>
          )}

          {/* SETTINGS: AUDIO */}
          {tab === 'settings' && category === 'audio' && (
            <div className="space-y-3.5">
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {settings.muted ? (
                    <VolumeX className="w-5 h-5 text-slate-400" />
                  ) : (
                    <Volume2 className="w-5 h-5 text-emerald-400" />
                  )}
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-100">Master Audio</div>
                    <div className="text-[11px] text-slate-400">
                      Global mute switch for soundtrack, weapons, alerts, and UI audio.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={settings.onToggleMute}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer border ${
                    settings.muted
                      ? 'bg-slate-800 border-slate-600 text-slate-300'
                      : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                  }`}
                >
                  {settings.muted ? 'Muted' : 'Enabled'}
                </button>
              </div>

              {/* Soundtrack Now Playing Card */}
              <div className="rounded-lg border border-sky-500/25 bg-[#0c1424]/80 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Music className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-sky-300/80">
                      Now Playing
                    </div>
                    <div className="text-xs font-bold text-slate-100 truncate">{trackTitle}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateGs({ musicMuted: !gs.musicMuted })}
                    className={`px-2.5 py-1.5 rounded border text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                      gs.musicMuted
                        ? 'bg-slate-900 border-slate-700 text-slate-400'
                        : 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                    }`}
                  >
                    {gs.musicMuted ? 'Music Off' : 'Music On'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      const nextTitle = audio.skipToNextTrack();
                      setTrackTitle(nextTitle);
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-sky-400/70 text-slate-200 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> Next Track
                  </button>
                </div>
              </div>

              {/* Advanced Soundtrack Intensity Controller launcher */}
              <div className="rounded-lg border border-amber-500/30 bg-[#12110e]/85 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Sliders className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-100">
                        Battle Soundtrack Intensity Controller
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-sky-400/40 bg-sky-950/50 text-[9px] font-mono uppercase tracking-wider text-sky-200">
                        {gs.soundtrackPreset === 'custom'
                          ? 'Custom'
                          : SOUNDTRACK_INTENSITY_PRESETS[gs.soundtrackPreset].label}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Dynamically balance combat horns vs. ambient space drone frequencies with live EQ shaping.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="open-soundtrack-intensity-btn"
                  onClick={() => {
                    audio.unlock();
                    audio.playUiClick(640);
                    setIntensityModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-amber-400/60 bg-amber-950/55 hover:bg-amber-900/60 text-amber-100 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors shrink-0"
                >
                  <Sliders className="w-3.5 h-3.5" /> Intensity Controller
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SliderCard
                  label="Master Volume"
                  description="Overall volume ceiling for all channels."
                  value={gs.masterVolume}
                  defaultValue={AUDIO_DEFAULTS.masterVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={settings.muted}
                  format={pct}
                  onChange={(v) => updateGs({ masterVolume: v })}
                  onReset={() => updateGs({ masterVolume: AUDIO_DEFAULTS.masterVolume })}
                />
                <SliderCard
                  label="Soundtrack Music"
                  description="Main menu and gameplay orchestral score."
                  value={gs.musicVolume}
                  defaultValue={AUDIO_DEFAULTS.musicVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={settings.muted || gs.musicMuted}
                  format={pct}
                  onChange={(v) => updateGs({ musicVolume: v })}
                  onReset={() => updateGs({ musicVolume: AUDIO_DEFAULTS.musicVolume })}
                />
                <SliderCard
                  label="Weapons & Combat SFX"
                  description="Cannons, beams, shields, explosions, and fighters (muted on main menu)."
                  value={gs.sfxVolume}
                  defaultValue={AUDIO_DEFAULTS.sfxVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={settings.muted}
                  format={pct}
                  onChange={(v) => updateGs({ sfxVolume: v })}
                  onReset={() => updateGs({ sfxVolume: AUDIO_DEFAULTS.sfxVolume })}
                />
                <SliderCard
                  label="Tactical Alerts & Alarms"
                  description="Subsystem failures, boarding warnings, reinforcements, and siege horns."
                  value={gs.alertVolume}
                  defaultValue={AUDIO_DEFAULTS.alertVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={settings.muted}
                  format={pct}
                  onChange={(v) => updateGs({ alertVolume: v })}
                  onReset={() => updateGs({ alertVolume: AUDIO_DEFAULTS.alertVolume })}
                />
                <SliderCard
                  label="Interface & UI Sounds"
                  description="Button clicks, order confirmations, and victory chimes."
                  value={gs.uiVolume}
                  defaultValue={AUDIO_DEFAULTS.uiVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={settings.muted}
                  format={pct}
                  onChange={(v) => {
                    updateGs({ uiVolume: v });
                    audio.playUiClick(640);
                  }}
                  onReset={() => updateGs({ uiVolume: AUDIO_DEFAULTS.uiVolume })}
                />
                <div className="space-y-3">
                  <ToggleCard
                    label="Spatial Stereo Audio"
                    description="Pan weapon fire and explosions across left/right speakers."
                    active={gs.spatialAudio}
                    onClick={() => updateGs({ spatialAudio: !gs.spatialAudio })}
                  />
                  <ToggleCard
                    label="Mute in Background"
                    description="Silence audio automatically when window loses focus."
                    active={gs.muteOnBlur}
                    onClick={() => updateGs({ muteOnBlur: !gs.muteOnBlur })}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    updateGs({ ...AUDIO_DEFAULTS });
                    flashReset('Audio defaults restored.');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Audio Defaults
                </button>
              </div>
            </div>
          )}

          {/* SETTINGS: GRAPHICS */}
          {tab === 'settings' && category === 'graphics' && (
            <div className="space-y-3.5">
              {/* Quality Preset */}
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-100">
                    <Sparkles className="w-4 h-4 text-sky-400" /> 3D Graphics Quality Preset
                  </div>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-700 bg-slate-900 hover:border-sky-400/70 text-[10px] font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                    {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['low', 'medium', 'high', 'cinematic'] as GraphicsPresetId[]).map((p) => {
                    const meta = GRAPHICS_PRESET_META[p];
                    return (
                      <button
                        key={p}
                        type="button"
                        data-testid={`gfx-preset-${p}`}
                        onClick={() => {
                          audio.playUiClick(620);
                          settings.onChangeGraphicsPreset(p);
                          setGfx(loadGraphicsSettings());
                          setGs(loadGameSettings());
                        }}
                        className={`p-2 rounded-md text-left border cursor-pointer transition-colors ${
                          gfx.preset === p
                            ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="text-[11px] font-bold uppercase tracking-wider">{meta.label}</div>
                        <div className="text-[9px] text-slate-400 mt-0.5 leading-tight">{meta.summary}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rendering & Display */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SliderCard
                  label="Render Resolution Scale"
                  description="Adjust internal 3D sharpness versus frame rate."
                  value={gs.resolutionScale}
                  defaultValue={EXTRA_GRAPHICS_DEFAULTS.resolutionScale}
                  min={0.65}
                  max={1.5}
                  step={0.05}
                  format={pct}
                  onChange={(v) => updateGs({ resolutionScale: v })}
                  onReset={() => updateGs({ resolutionScale: EXTRA_GRAPHICS_DEFAULTS.resolutionScale })}
                />
                <SegmentedCard<FpsCapOption>
                  label="Frame Rate Limit"
                  description="Cap max FPS to reduce GPU heat and fan noise."
                  value={gs.fpsCap}
                  options={[
                    { value: 0, label: 'Unlimited' },
                    { value: 30, label: '30 FPS' },
                    { value: 60, label: '60 FPS' },
                    { value: 120, label: '120 FPS' },
                  ]}
                  onChange={(v) => updateGs({ fpsCap: v })}
                />
                <SliderCard
                  label="Starfield Density"
                  description="Number of background stars rendered in space."
                  value={gs.starfieldDensity}
                  defaultValue={EXTRA_GRAPHICS_DEFAULTS.starfieldDensity}
                  min={0.5}
                  max={1.5}
                  step={0.1}
                  format={pct}
                  onChange={(v) => updateGs({ starfieldDensity: v })}
                  onReset={() => updateGs({ starfieldDensity: EXTRA_GRAPHICS_DEFAULTS.starfieldDensity })}
                />
                <div className="space-y-3">
                  <ToggleCard
                    label="Dynamic Shadow Maps"
                    description="High-quality shadows across capital hulls (High preset)."
                    active={gs.shadowsEnabled}
                    onClick={() => updateGs({ shadowsEnabled: !gs.shadowsEnabled })}
                  />
                  <ToggleCard
                    label="Tactical Grid Plane"
                    description="Show subtle sector boundary and reference grid."
                    active={gs.tacticalGridVisible}
                    onClick={() => updateGs({ tacticalGridVisible: !gs.tacticalGridVisible })}
                  />
                </div>
              </div>

              {/* Post-Processing & Color Grading */}
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-300/90 pt-1">
                Post-Processing &amp; Selective HDR Bloom
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ToggleCard
                  label="Selective HDR Bloom"
                  description="Glow exclusively on engines, plasma, lasers, and explosions."
                  active={gfx.bloomEnabled}
                  onClick={() => updateGfx({ bloomEnabled: !gfx.bloomEnabled })}
                />
                <SegmentedCard<'none' | 'fxaa'>
                  label="Anti-Aliasing"
                  description="Smooth jagged ship hull edges in motion."
                  value={gfx.antiAliasing}
                  options={[
                    { value: 'none', label: 'Off' },
                    { value: 'fxaa', label: 'FXAA' },
                  ]}
                  onChange={(v) => updateGfx({ antiAliasing: v })}
                />
                <SliderCard
                  label="Bloom Intensity"
                  value={gfx.bloomStrength}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].bloomStrength}
                  min={0}
                  max={0.65}
                  step={0.01}
                  disabled={!gfx.bloomEnabled}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateGfx({ bloomStrength: v })}
                />
                <SliderCard
                  label="Bloom Tightness (Radius)"
                  value={gfx.bloomRadius}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].bloomRadius}
                  min={0.05}
                  max={0.6}
                  step={0.01}
                  disabled={!gfx.bloomEnabled}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateGfx({ bloomRadius: v })}
                />
                <SliderCard
                  label="HDR Bloom Threshold"
                  value={gfx.bloomThreshold}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].bloomThreshold}
                  min={0.85}
                  max={1.45}
                  step={0.01}
                  disabled={!gfx.bloomEnabled}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateGfx({ bloomThreshold: v })}
                />
                <SliderCard
                  label="ACES Exposure"
                  value={gfx.exposure}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].exposure}
                  min={0.75}
                  max={1.35}
                  step={0.01}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateGfx({ exposure: v })}
                />
                <SliderCard
                  label="Contrast"
                  value={gfx.contrast}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].contrast}
                  min={0.85}
                  max={1.3}
                  step={0.01}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateGfx({ contrast: v })}
                />
                <SliderCard
                  label="Saturation"
                  value={gfx.saturation}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].saturation}
                  min={0.75}
                  max={1.4}
                  step={0.01}
                  format={(v) => v.toFixed(2)}
                  onChange={(v) => updateGfx({ saturation: v })}
                />
                <SliderCard
                  label="Color Temperature"
                  value={gfx.temperature}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].temperature}
                  min={-0.15}
                  max={0.15}
                  step={0.01}
                  format={(v) => (v > 0.004 ? `Warm +${v.toFixed(2)}` : v < -0.004 ? `Cool ${v.toFixed(2)}` : 'Neutral')}
                  onChange={(v) => updateGfx({ temperature: v })}
                />
                <SliderCard
                  label="Chromatic Aberration"
                  value={gfx.chromaticAberration}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].chromaticAberration}
                  min={0}
                  max={0.006}
                  step={0.0002}
                  format={(v) => `${(v * 1000).toFixed(1)}`}
                  onChange={(v) => updateGfx({ chromaticAberration: v })}
                />
                <SliderCard
                  label="Lens Vignette"
                  value={gfx.vignette}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].vignette}
                  min={0}
                  max={0.75}
                  step={0.01}
                  format={pct}
                  onChange={(v) => updateGfx({ vignette: v })}
                />
                <SliderCard
                  label="Film Grain"
                  value={gfx.filmGrain}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].filmGrain}
                  min={0}
                  max={0.1}
                  step={0.002}
                  format={(v) => `${Math.round(v * 1000)}`}
                  onChange={(v) => updateGfx({ filmGrain: v })}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const defaultPreset = getDefaultGraphicsPresetId();
                    updateGs({ ...EXTRA_GRAPHICS_DEFAULTS });
                    settings.onChangeGraphicsPreset(defaultPreset);
                    setGfx(loadGraphicsSettings());
                    flashReset('Graphics defaults restored.');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Graphics Defaults
                </button>
              </div>
            </div>
          )}

          {/* SETTINGS: CAMERA & CONTROLS */}
          {tab === 'settings' && category === 'camera' && (
            <div className="space-y-3.5">
              <SliderCard
                id="settings-scroll-sensitivity"
                testId="scroll-sensitivity-slider"
                valueTestId="scroll-sensitivity-value"
                label="Scroll Zoom Sensitivity"
                description="Adjust mouse wheel zoom speed in tactical battles and the galaxy map."
                value={settings.scrollSensitivity}
                defaultValue={DEFAULT_SCROLL_SENSITIVITY}
                min={0.5}
                max={3.5}
                step={0.1}
                format={pct}
                minLabel="50%"
                maxLabel="350%"
                onChange={(v) => {
                  settings.onChangeScrollSensitivity(v);
                  setGfx((prev) => ({ ...prev, scrollSensitivity: v }));
                }}
                onReset={() => {
                  settings.onChangeScrollSensitivity(DEFAULT_SCROLL_SENSITIVITY);
                  setGfx((prev) => ({ ...prev, scrollSensitivity: DEFAULT_SCROLL_SENSITIVITY }));
                }}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SliderCard
                  label="Camera Pan Speed"
                  description="WASD and arrow key pan speed across battle and galaxy views."
                  value={gs.cameraPanSpeed}
                  defaultValue={CAMERA_DEFAULTS.cameraPanSpeed}
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  format={pct}
                  onChange={(v) => updateGs({ cameraPanSpeed: v })}
                  onReset={() => updateGs({ cameraPanSpeed: CAMERA_DEFAULTS.cameraPanSpeed })}
                />
                <SliderCard
                  label="Orbit Rotation Sensitivity"
                  description="Right-drag camera rotation speed in 3D space."
                  value={gs.cameraOrbitSensitivity}
                  defaultValue={CAMERA_DEFAULTS.cameraOrbitSensitivity}
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  format={pct}
                  onChange={(v) => updateGs({ cameraOrbitSensitivity: v })}
                  onReset={() => updateGs({ cameraOrbitSensitivity: CAMERA_DEFAULTS.cameraOrbitSensitivity })}
                />
                <SliderCard
                  label="Battle Field of View (FOV)"
                  description="Wider FOV reveals more of the sector; narrower adds cinematic telephoto depth."
                  value={gs.battleFov}
                  defaultValue={CAMERA_DEFAULTS.battleFov}
                  min={34}
                  max={68}
                  step={1}
                  format={(v) => `${Math.round(v)}°`}
                  onChange={(v) => updateGs({ battleFov: Math.round(v) })}
                  onReset={() => updateGs({ battleFov: CAMERA_DEFAULTS.battleFov })}
                />
                <SliderCard
                  label="Impact Screen Shake"
                  description="Camera trauma from capital detonations and supercannons."
                  value={gfx.screenShake}
                  defaultValue={GRAPHICS_PRESETS[gfx.preset].screenShake}
                  min={0}
                  max={1.5}
                  step={0.05}
                  format={pct}
                  onChange={(v) => updateGfx({ screenShake: v })}
                  onReset={() => updateGfx({ screenShake: 1.0 })}
                />

                <ToggleCard
                  label="Invert Zoom Direction"
                  description="Reverse mouse wheel zoom in/out behavior."
                  active={gs.invertZoom}
                  accent="sky"
                  onClick={() => updateGs({ invertZoom: !gs.invertZoom })}
                />
                <ToggleCard
                  label="Edge Scrolling"
                  description="Pan battle camera when cursor touches screen edges."
                  active={gs.edgeScrolling}
                  accent="sky"
                  onClick={() => updateGs({ edgeScrolling: !gs.edgeScrolling })}
                />
                <ToggleCard
                  label="Invert Orbit X-Axis"
                  description="Flip horizontal right-drag camera orbit direction."
                  active={gs.invertOrbitX}
                  accent="sky"
                  onClick={() => updateGs({ invertOrbitX: !gs.invertOrbitX })}
                />
                <ToggleCard
                  label="Invert Orbit Y-Axis"
                  description="Flip vertical right-drag camera pitch direction."
                  active={gs.invertOrbitY}
                  accent="sky"
                  onClick={() => updateGs({ invertOrbitY: !gs.invertOrbitY })}
                />

                {settings.onToggleCameraMode && (
                  <ToggleCard
                    icon={<Camera className="w-4 h-4 text-sky-400" />}
                    label="Battle Camera Mode"
                    description="Switch between angled 3D view and overhead Top-Down."
                    active={settings.cameraMode === 'topdown'}
                    onLabel="TOP"
                    offLabel="3D"
                    accent="sky"
                    onClick={settings.onToggleCameraMode}
                  />
                )}
                {settings.onToggleKillCam && (
                  <ToggleCard
                    icon={<Eye className="w-4 h-4 text-amber-400" />}
                    label="Cinematic Kill Cam"
                    description="Auto-focus dramatic capital ship destructions."
                    active={settings.killCamEnabled}
                    accent="amber"
                    onClick={settings.onToggleKillCam}
                  />
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    updateGs({ ...CAMERA_DEFAULTS });
                    settings.onChangeScrollSensitivity(DEFAULT_SCROLL_SENSITIVITY);
                    updateGfx({ screenShake: 1.0 });
                    flashReset('Camera defaults restored.');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Camera Defaults
                </button>
              </div>
            </div>
          )}

          {/* SETTINGS: GAMEPLAY & HUD */}
          {tab === 'settings' && category === 'gameplay' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SegmentedCard<HealthBarsMode>
                  label="Ship Health Bars"
                  description="Control when hull, armor, and shield micro-bars render."
                  value={gs.healthBarsMode}
                  options={[
                    { value: 'always', label: 'Always' },
                    { value: 'damaged', label: 'Smart' },
                    { value: 'selected', label: 'Selected' },
                    { value: 'off', label: 'Off' },
                  ]}
                  onChange={(v) => updateGs({ healthBarsMode: v })}
                />
                <SegmentedCard<DefaultBattleSpeed>
                  label="Default Battle Speed"
                  description="Simulation speed applied when entering new battles."
                  value={gs.defaultBattleSpeed}
                  options={[
                    { value: 1, label: '1× Normal' },
                    { value: 2, label: '2× Fast' },
                    { value: 3, label: '3× Rapid' },
                  ]}
                  onChange={(v) => updateGs({ defaultBattleSpeed: v })}
                />
                <SegmentedCard<BattleSizeOption>
                  label="Battle Size (Per Side)"
                  description="Maximum active warships per side before rear reserves reinforce (default 20 = 40 total)."
                  value={gs.battleSize}
                  options={[
                    { value: 10, label: '10' },
                    { value: 20, label: '20' },
                    { value: 40, label: '40' },
                    { value: 80, label: '80' },
                    { value: 100, label: '100' },
                  ]}
                  onChange={(v) => updateGs({ battleSize: v })}
                />
                <SliderCard
                  label="Battle HUD Scale"
                  description="Scale tactical battle interface panels and controls."
                  value={gs.hudScale}
                  defaultValue={GAMEPLAY_DEFAULTS.hudScale}
                  min={0.8}
                  max={1.25}
                  step={0.05}
                  format={pct}
                  onChange={(v) => updateGs({ hudScale: v })}
                  onReset={() => updateGs({ hudScale: GAMEPLAY_DEFAULTS.hudScale })}
                />
                <SliderCard
                  label="Radio Comms Duration"
                  description="Adjust how long commander radio portraits stay visible."
                  value={gs.commsDurationScale}
                  defaultValue={GAMEPLAY_DEFAULTS.commsDurationScale}
                  min={0.6}
                  max={2.0}
                  step={0.1}
                  format={pct}
                  onChange={(v) => updateGs({ commsDurationScale: v })}
                  onReset={() => updateGs({ commsDurationScale: GAMEPLAY_DEFAULTS.commsDurationScale })}
                />

                <ToggleCard
                  icon={<MessageSquare className="w-4 h-4 text-sky-400" />}
                  label="Portrait Comms"
                  description="Show commander radio banter and enemy taunts."
                  active={settings.commsEnabled}
                  onClick={settings.onToggleComms}
                />
                <ToggleCard
                  icon={<Radar className="w-4 h-4 text-sky-400" />}
                  label="Sensor Overlay"
                  description="Show sensor coverage rings across the galaxy map."
                  active={settings.sensorsEnabled}
                  onClick={settings.onToggleSensors}
                />
                <ToggleCard
                  label="Weapon Range & Fire Arcs"
                  description="Draw range rings and broadside cones for selected ships."
                  active={gs.showTacticalArcs}
                  onClick={() => updateGs({ showTacticalArcs: !gs.showTacticalArcs })}
                />
                <ToggleCard
                  label="Admiral Portrait Banners"
                  description="Show floating commander portraits above Command Ships."
                  active={gs.showAdmiralBanners}
                  onClick={() => updateGs({ showAdmiralBanners: !gs.showAdmiralBanners })}
                />
                <ToggleCard
                  label="3D Order Lines"
                  description="Display dashed move, attack, and escort vectors."
                  active={gs.showOrderLines}
                  onClick={() => updateGs({ showOrderLines: !gs.showOrderLines })}
                />
                <ToggleCard
                  label="Auto-Pause Battle Start"
                  description="Start tactical engagements paused for fleet deployment."
                  active={gs.autoPauseOnBattleStart}
                  accent="amber"
                  onClick={() => updateGs({ autoPauseOnBattleStart: !gs.autoPauseOnBattleStart })}
                />
                <ToggleCard
                  label="Pause in Background"
                  description="Auto-pause battles when switching browser tabs."
                  active={gs.pauseOnBlur}
                  accent="amber"
                  onClick={() => updateGs({ pauseOnBlur: !gs.pauseOnBlur })}
                />
                <ToggleCard
                  label="Show FPS Counter"
                  description="Display a compact frame-rate badge in the top corner."
                  active={gs.showFpsCounter}
                  accent="sky"
                  onClick={() => updateGs({ showFpsCounter: !gs.showFpsCounter })}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    updateGs({ ...GAMEPLAY_DEFAULTS });
                    flashReset('Gameplay defaults restored.');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Gameplay Defaults
                </button>
              </div>
            </div>
          )}

          {/* SETTINGS: ACCESSIBILITY */}
          {tab === 'settings' && category === 'accessibility' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ToggleCard
                  label="Reduced Motion"
                  description="Disables camera screen shake, HUD scanner sweeps, and panel animations."
                  active={gs.reducedMotion}
                  accent="sky"
                  onClick={() => updateGs({ reducedMotion: !gs.reducedMotion })}
                />
                <ToggleCard
                  label="High-Contrast HUD"
                  description="Opaque dark panels and sharper high-visibility borders across menus."
                  active={gs.highContrastHud}
                  accent="sky"
                  onClick={() => updateGs({ highContrastHud: !gs.highContrastHud })}
                />
                <SliderCard
                  label="Interface Text Scale"
                  description="Boost global UI text size for improved readability."
                  value={gs.fontScale}
                  defaultValue={ACCESSIBILITY_DEFAULTS.fontScale}
                  min={0.9}
                  max={1.2}
                  step={0.05}
                  format={pct}
                  onChange={(v) => updateGs({ fontScale: v })}
                  onReset={() => updateGs({ fontScale: ACCESSIBILITY_DEFAULTS.fontScale })}
                />
                <SliderCard
                  label="Comms Display Duration"
                  description="Keep radio messages on screen longer for easier reading."
                  value={gs.commsDurationScale}
                  defaultValue={DEFAULT_GAME_SETTINGS.commsDurationScale}
                  min={0.6}
                  max={2.0}
                  step={0.1}
                  format={pct}
                  onChange={(v) => updateGs({ commsDurationScale: v })}
                  onReset={() => updateGs({ commsDurationScale: DEFAULT_GAME_SETTINGS.commsDurationScale })}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    updateGs({ ...ACCESSIBILITY_DEFAULTS, commsDurationScale: DEFAULT_GAME_SETTINGS.commsDurationScale });
                    flashReset('Accessibility defaults restored.');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-[10px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Accessibility Defaults
                </button>
              </div>
            </div>
          )}

          {/* SETTINGS: SYSTEM & DEV */}
          {tab === 'settings' && category === 'system' && (
            <div className="space-y-3.5">
              {/* Reset All Card */}
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <RotateCcw className="w-5 h-5 text-sky-400" />
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Reset All Settings
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Restore Audio, Graphics, Camera, Gameplay, and Accessibility to factory defaults.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetAllSettings}
                  className="px-3.5 py-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Reset Defaults
                </button>
              </div>

              {/* Campaign Economy Ledger shortcut */}
              {campaign && (
                <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Coins className="w-4 h-4 text-amber-400" />
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-100">Economy Ledger</div>
                        <div className="text-[11px] text-slate-400">
                          Inspect income, upkeep, moon yields, and cap projections.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEconomyOpen((v) => !v)}
                      className="px-3 py-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                    >
                      {economyOpen ? 'Hide' : 'Open'}
                    </button>
                  </div>
                  {economyOpen && (
                    <div className="pt-2 border-t border-slate-800">
                      <EconomyDebugPanel campaign={campaign} onClose={() => setEconomyOpen(false)} />
                    </div>
                  )}
                </div>
              )}

              {/* Developer Mode Master Toggle */}
              <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Wrench className="w-5 h-5 text-rose-400" />
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-rose-100">Enable Dev Mode</div>
                    <div className="text-[11px] text-slate-400">
                      Unlocks secret faction <span className="text-purple-300 font-semibold">Kurax Horde</span> in Campaign &amp; Skirmish, plus Spawn Ship menu, fog reveal, resource grants, and telemetry tools.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !settings.devModeEnabled;
                    settings.onToggleDevMode();
                    if (next && !isTitle) setTab('dev');
                  }}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer border ${
                    settings.devModeEnabled
                      ? 'bg-rose-500/30 border-rose-400 text-rose-100'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                >
                  {settings.devModeEnabled ? 'Active' : 'Off'}
                </button>
              </div>
            </div>
          )}

          {/* HELP & CONTROLS */}
          {tab === 'help' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  Tactical Battle Controls
                </h3>
                <ul className="space-y-1.5 text-slate-300">
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">LMB / Drag</span>{' '}
                    Select ship or box-select fleet
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">RMB</span> Move /
                    Attack target order
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">F</span> Select all
                    your ships currently on screen
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">G</span> Select all
                    player ships in battle
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Esc</span> Deselect
                    units, close modals, or open Pause Menu
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">WASD / Arrows</span>{' '}
                    Pan camera · Wheel zoom · Right-drag orbit
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Space</span> Pause /
                    Resume battle clock
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">C</span> Toggle
                    Cinematic Auto-Director camera
                  </li>
                </ul>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
                  Galactic Campaign Guide
                </h3>
                <ul className="space-y-1.5 text-slate-300">
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">LMB Planet</span>{' '}
                    Open planet overview on the left side
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">RMB Connected</span>{' '}
                    Dispatch selected fleet along hyperlane
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Mid-Route</span>{' '}
                    Head-on fleet collisions trigger Deep Space Battles
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Caps</span> Expand
                    Credit &amp; Alloy storage via planets, Supply Vaults &amp; tech
                  </li>
                  <li>
                    <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Esc</span> Deselect
                    fleet/planet, or open Pause Menu
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* DEV MODE */}
          {tab === 'dev' && settings.devModeEnabled && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {onToggleDebugOverlay && (
                  <button
                    type="button"
                    onClick={onToggleDebugOverlay}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                      debugOverlayOpen
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Radar className="w-3.5 h-3.5" /> Telemetry
                  </button>
                )}
                {onRevealAllFog && (
                  <button
                    type="button"
                    onClick={onRevealAllFog}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-sky-500/40 bg-sky-950/50 hover:bg-sky-900/60 text-sky-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Reveal Fog
                  </button>
                )}
                {onGrantResources && (
                  <button
                    type="button"
                    onClick={onGrantResources}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-amber-500/40 bg-amber-950/50 hover:bg-amber-900/60 text-amber-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5" /> +5k Cr / +2k Al
                  </button>
                )}
                {sim && (
                  <button
                    type="button"
                    onClick={() => {
                      sim.revealAll = !sim.revealAll;
                      onForceRefresh?.();
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-purple-500/40 bg-purple-950/50 hover:bg-purple-900/60 text-purple-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" /> Toggle Sight
                  </button>
                )}
                {onTriggerKillCamReset && (
                  <button
                    type="button"
                    onClick={onTriggerKillCamReset}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-600 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset KillCam
                  </button>
                )}
                {onInstantBattleWin && (
                  <button
                    type="button"
                    onClick={() => {
                      onInstantBattleWin();
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-rose-500/50 bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" /> Instant Win
                  </button>
                )}
              </div>

              {sim && (
                <div className="rounded-lg border border-rose-500/30 bg-[#0d1320] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-rose-300 mb-2">
                    Spawn Ship Sandbox
                  </div>
                  <DebugPanel
                    revealAll={sim.revealAll}
                    onSpawnUnit={(unitId, faction) => {
                      onSpawnUnit?.(unitId, faction);
                      onForceRefresh?.();
                    }}
                    onToggleReveal={() => {
                      sim.revealAll = !sim.revealAll;
                      onForceRefresh?.();
                    }}
                    onRechargeShields={() => {
                      onRechargeShields?.();
                      onForceRefresh?.();
                    }}
                    onClose={onClose}
                    embedded={true}
                  />
                  <div className="text-[10px] text-slate-500 mt-1">
                    Active player faction: {playerFaction}
                  </div>
                </div>
              )}

              {!sim && !campaign && (
                <div className="text-xs text-slate-400 text-center py-6">
                  Enter a Battle or Galactic Campaign to access live Spawn Ship and sandbox controls.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <SoundtrackIntensityModal
        open={intensityModalOpen}
        gs={gs}
        onUpdateGs={updateGs}
        onClose={() => setIntensityModalOpen(false)}
      />
    </div>
  );
};
