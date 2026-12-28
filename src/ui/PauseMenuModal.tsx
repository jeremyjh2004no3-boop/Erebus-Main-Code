import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Coins,
  Eye,
  HelpCircle,
  MessageSquare,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_SCROLL_SENSITIVITY, type GraphicsPresetId } from '../render3d/graphicsSettings';
import type { FactionId } from '../data/types';
import { DebugPanel } from './DebugPanel';
import { EconomyDebugPanel } from './EconomyDebugPanel';
import type { CampaignState } from '../data/types';
import type { BattleSimulation } from '../engine/simulation';

export type PauseTab = 'menu' | 'settings' | 'help' | 'dev';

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
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  open,
  context,
  initialTab,
  onClose,
  onReturnToTitle,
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
}) => {
  const defaultTab: PauseTab = context === 'title' ? 'settings' : initialTab ?? 'menu';
  const [tab, setTab] = useState<PauseTab>(defaultTab);
  const [economyOpen, setEconomyOpen] = useState(false);

  React.useEffect(() => {
    if (open) {
      setTab(context === 'title' ? 'settings' : initialTab ?? 'menu');
    }
  }, [open, context, initialTab]);

  if (!open) return null;

  const isTitle = context === 'title';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(4, 7, 14, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isTitle ? 'Settings' : 'Pause Menu'}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-slate-700/80 bg-[#0b101b] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0f1625]">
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
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-slate-800 bg-[#0a0f19] overflow-x-auto">
          {!isTitle && (
            <button
              type="button"
              onClick={() => setTab('menu')}
              className={`px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                tab === 'menu' ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Pause Menu
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              tab === 'settings' ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40' : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" /> Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('help')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              tab === 'help' ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40' : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" /> Help & Controls
          </button>
          {settings.devModeEnabled && (
            <button
              type="button"
              onClick={() => setTab('dev')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                tab === 'dev' ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40' : 'text-rose-300/80 hover:text-rose-200 border border-transparent'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" /> Dev Mode
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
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
                <HelpCircle className="w-4 h-4 text-sky-400" /> Controls & Tutorial
              </button>
              {settings.devModeEnabled && (
                <button
                  type="button"
                  onClick={() => setTab('dev')}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-rose-500/50 bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
                >
                  <Wrench className="w-4 h-4" /> Dev Mode & Spawn Ship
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
              {onReturnToTitle && (
                <button
                  type="button"
                  onClick={onReturnToTitle}
                  className="flex items-center justify-center gap-2 py-2.5 mt-2 rounded-lg border border-slate-700/80 bg-slate-900 hover:bg-rose-950/60 hover:border-rose-600/60 text-slate-300 hover:text-rose-200 font-bold uppercase tracking-[0.16em] text-xs cursor-pointer transition-colors"
                >
                  Return to Main Menu
                </button>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-4">
              {/* Audio */}
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {settings.muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-emerald-400" />}
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-100">Master Audio</div>
                    <div className="text-[11px] text-slate-400">Toggle weapon SFX, alarms, and ambient score.</div>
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

              {/* Graphics Quality */}
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-100">
                  <Sparkles className="w-4 h-4 text-sky-400" /> 3D Graphics Quality
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['low', 'medium', 'high', 'cinematic'] as GraphicsPresetId[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => settings.onChangeGraphicsPreset(p)}
                      className={`py-2 rounded-md text-[11px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                        settings.graphicsPreset === p
                          ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Scroll Sensitivity */}
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Sliders className="w-4 h-4 text-sky-400" />
                    <div>
                      <label
                        htmlFor="settings-scroll-sensitivity"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-100"
                      >
                        Scroll Zoom Sensitivity
                      </label>
                      <div className="text-[11px] text-slate-400">
                        Adjust mouse wheel zoom speed in tactical battles and the galaxy map.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      data-testid="scroll-sensitivity-value"
                      className="text-xs font-mono font-bold tabular-nums text-sky-300 w-12 text-right"
                    >
                      {Math.round(settings.scrollSensitivity * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => settings.onChangeScrollSensitivity(DEFAULT_SCROLL_SENSITIVITY)}
                      className="px-2 py-1 rounded border border-slate-700 bg-slate-900 text-[10px] uppercase tracking-wider text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <input
                  id="settings-scroll-sensitivity"
                  data-testid="scroll-sensitivity-slider"
                  type="range"
                  min={0.5}
                  max={3.5}
                  step={0.1}
                  value={settings.scrollSensitivity}
                  onChange={(e) => settings.onChangeScrollSensitivity(parseFloat(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                  <span>50%</span>
                  <span>Default ({Math.round(DEFAULT_SCROLL_SENSITIVITY * 100)}%)</span>
                  <span>350%</span>
                </div>
              </div>

              {/* Display & Tactical Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {settings.onToggleCameraMode && (
                  <button
                    type="button"
                    onClick={settings.onToggleCameraMode}
                    className="rounded-lg border border-slate-800 bg-[#0f1625]/70 hover:border-sky-500/40 p-3.5 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Camera className="w-4 h-4 text-sky-400" />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">Battle Camera</div>
                        <div className="text-[10px] text-slate-400">Perspective 3D vs Top-Down</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-sky-300 uppercase">
                      {settings.cameraMode === '3d' ? '3D' : 'Top'}
                    </span>
                  </button>
                )}

                {settings.onToggleKillCam && (
                  <button
                    type="button"
                    onClick={settings.onToggleKillCam}
                    className="rounded-lg border border-slate-800 bg-[#0f1625]/70 hover:border-amber-500/40 p-3.5 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Eye className="w-4 h-4 text-amber-400" />
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">Kill Cam</div>
                        <div className="text-[10px] text-slate-400">Auto-focus capital destruction</div>
                      </div>
                    </div>
                    <span className={`text-[11px] font-mono font-bold uppercase ${settings.killCamEnabled ? 'text-amber-300' : 'text-slate-500'}`}>
                      {settings.killCamEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={settings.onToggleComms}
                  className="rounded-lg border border-slate-800 bg-[#0f1625]/70 hover:border-sky-500/40 p-3.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="w-4 h-4 text-sky-400" />
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">Portrait Comms</div>
                      <div className="text-[10px] text-slate-400">Show commander radio banter</div>
                    </div>
                  </div>
                  <span className={`text-[11px] font-mono font-bold uppercase ${settings.commsEnabled ? 'text-emerald-300' : 'text-slate-500'}`}>
                    {settings.commsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={settings.onToggleSensors}
                  className="rounded-lg border border-slate-800 bg-[#0f1625]/70 hover:border-sky-500/40 p-3.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Radar className="w-4 h-4 text-sky-400" />
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">Sensor Overlay</div>
                      <div className="text-[10px] text-slate-400">Show sensor coverage rings</div>
                    </div>
                  </div>
                  <span className={`text-[11px] font-mono font-bold uppercase ${settings.sensorsEnabled ? 'text-emerald-300' : 'text-slate-500'}`}>
                    {settings.sensorsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* Campaign Economy Ledger shortcut moved from Galaxy top bar */}
              {campaign && (
                <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Coins className="w-4 h-4 text-amber-400" />
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-100">Economy Ledger</div>
                        <div className="text-[11px] text-slate-400">Inspect income, upkeep, moon yields, and cap projections.</div>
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
                    <div className="text-[11px] text-slate-400">Unlocks Spawn Ship menu, fog reveal, resource grants, and telemetry tools.</div>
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

          {tab === 'help' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">Tactical Battle Controls</h3>
                <ul className="space-y-1.5 text-slate-300">
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">LMB / Drag</span> Select ship or box-select fleet</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">RMB</span> Move / Attack target order</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">F</span> Select all your ships currently on screen</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">G</span> Select all player ships in battle</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Esc</span> Deselect units, close modals, or open Pause Menu</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">WASD / Arrows</span> Pan camera · Wheel zoom · Right-drag orbit</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Space</span> Pause / Resume battle clock</li>
                </ul>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1625]/70 p-4 space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">Galactic Campaign Guide</h3>
                <ul className="space-y-1.5 text-slate-300">
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">LMB Planet</span> Open planet overview on the left side</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">RMB Connected</span> Dispatch selected fleet along hyperlane</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Mid-Route</span> Head-on fleet collisions trigger Deep Space Battles</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Caps</span> Expand Credit & Alloy storage via planets, Supply Vaults & tech</li>
                  <li><span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded mr-1.5">Esc</span> Deselect fleet/planet, or open Pause Menu</li>
                </ul>
              </div>
            </div>
          )}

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
    </div>
  );
};
