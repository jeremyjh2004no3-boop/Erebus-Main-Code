import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Hand,
  Map as MapIcon,
  Menu,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { formatSpeedLabel, getNextCycleSpeed } from '../engine/garrison';
import type {
  FactionId,
  FormationParams,
  FormationType,
  KillFeedEntry,
  OrderType,
  SubsystemTargetPriority,
} from '../data/types';
import { BATTLE_CONFIG } from '../data/battleConfig';
import type { DirectorHudState, DirectorMode, KillCamHudState } from '../render3d/BattleRenderer3D';
import { DIRECTOR_MODES } from '../render3d/cinematicDirector';
import { UNITS } from '../data/units';
import { WEAPONS, getWeaponTag } from '../data/weapons';
import { renderShipPreview } from '../render/shipSprites';
import type { CommsMessage } from '../engine/comms';
import { getAdmiralProfile } from '../engine/admirals';
import type { BattleAdmiralStatus, CaptureZone } from '../engine/simulation';
import {
  filterReinforcementDeck,
  orderBattleAdmirals,
  type BattleRosterUnitGroup,
  type ReinforcementFilterMode,
} from '../engine/battleFleetHud';
import type { DominationHudState } from '../engine/domination';
import { FACTIONS } from '../data/factions';
import { useAnimatedPresence } from './AnimatedPresence';
import { CommsBanner } from './CommsBanner';
import { FormationPresetMenu } from './FormationPresetMenu';
import { ShipThumbnailCard } from './ShipThumbnailCard';
import { audio } from '../engine/audio';

export interface SelectedUnitSnapshot {
  id: number;
  unitId: string;
  faction: FactionId;
  shield: number;
  maxShield: number;
  armor: number;
  maxArmor: number;
  hull: number;
  maxHull: number;
  subsystemEngine: number;
  subsystemWeapon: number;
  order: OrderType;
  cloaked: boolean;
  marked: boolean;
  slowed: boolean;
  boarded: boolean;
  commandBuffed: boolean;
  fightersRecalled: boolean;
  hasHangars: boolean;
  activeFighters: number;
  maxFighters: number;
  dockedFighters: number;
  ammo: number;
  maxAmmo: number;
  forwardBarrierHp?: number;
  maxForwardBarrierHp?: number;
  forwardBarrierCooldown?: number;
  reconMode?: boolean;
  inNebula?: 'sensor_cloud' | 'ion_storm' | null;
  inAsteroidBelt?: boolean;
}

export interface BattleHUDSnapshot {
  sectorName: string;
  credits: number;
  playerShipCount: number;
  enemyShipCount: number;
  playerFighterCount: number;
  enemyFighterCount: number;
  selectedCount: number;
  primarySelected: SelectedUnitSnapshot | null;
  paused: boolean;
  speed: number;
  revealAll: boolean;
  activeOrderMode: OrderType | null;
  assignedGroups: number[];
  elapsed: number;
  activeFormation: FormationType;
  activeFormationParams: FormationParams;
  targetPriority: SubsystemTargetPriority;
  killFeed: KillFeedEntry[];
  damageDealtByFaction: Record<FactionId, number>;
  enemyFaction: FactionId;
  playerAdmiralId?: string | null;
  playerAdmiralIds?: string[];
  playerMorale?: number;
  playerAdmiralAlive?: boolean;
  canAutoResolve?: boolean;
  autoResolveFavored?: FactionId | null;
  autoResolveRatio?: number;
  autoResolveCooldownRemaining?: number;
  killCam?: KillCamHudState | null;
  director?: DirectorHudState | null;
  isSkirmishLoadoutBattle?: boolean;
  skirmishLoadout?: string[];
  captureZones?: CaptureZone[];
  domination?: DominationHudState | null;
  battleAdmirals?: BattleAdmiralStatus[];
  selectedDelegatedCount?: number;
  playerReserveCount?: number;
  enemyReserveCount?: number;
  rearWaveTimer?: number;
  maxActiveWarships?: number;
  selectedUnitGroups?: BattleRosterUnitGroup[];
  activeUnitGroups?: BattleRosterUnitGroup[];
  selectedAdmiralIds?: string[];
  isCampaignBattle?: boolean;
  attackerFaction?: FactionId | null;
  defenderFaction?: FactionId | null;
  battleTimeLimitSec?: number | null;
}

interface BattleHUDProps {
  snap: BattleHUDSnapshot;
  playerFaction: FactionId;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onMinimapInteract: (normX: number, normY: number, isRightClick: boolean) => void;
  onSetOrderMode: (mode: OrderType) => void;
  onQuickOrder: (order: OrderType) => void;
  onSetFormation: (formation: FormationType) => void;
  onSetFormationPreset: (params: FormationParams) => void;
  onSetTargetPriority: (priority: SubsystemTargetPriority) => void;
  formationMenuOpen: boolean;
  onToggleFormationMenu: () => void;
  onCloseFormationMenu: () => void;
  onToggleFighters: () => void;
  onTogglePause: () => void;
  onSetSpeed: (s: number) => void;
  onCancelKillCam: () => void;
  commsMessage: CommsMessage | null;
  commsEnabled: boolean;
  onDismissComms: () => void;
  onAutoResolve?: () => void;
  onRecallGroup: (num: number) => void;
  onOpenPauseMenu: () => void;
  onSummonReinforcement?: (unitId: string) => void;
  onDelegateSelected?: (admiralId: string) => void;
  onReclaimSelected?: () => void;
  onToggleFighterRecon?: () => void;
  touchDragMode?: 'pan' | 'select';
  onToggleTouchDragMode?: () => void;
  onSelectAllUnits?: () => void;
  onSelectOnScreen?: () => void;
  onSelectUnitType?: (unitId: string, shiftKey: boolean) => void;
  onSelectAdmiralForce?: (admiralId: string, shiftKey: boolean, focusCamera?: boolean) => void;
  onDeselectAll?: () => void;
  onToggleDirector?: () => void;
  onSetDirectorMode?: (mode: DirectorMode) => void;
  onCycleDirectorNext?: () => void;
  onFocusPoint?: (x: number, y: number) => void;
}

function UnitInfoPortrait({ unitId }: { unitId: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const def = UNITS[unitId];
    if (!c || !def) return;
    renderShipPreview(c, def, -0.35, 1.05);
  }, [unitId]);
  return <canvas ref={ref} style={{ width: '100%', height: '54px' }} className="block" />;
}

function formatDamageNum(val: number): string {
  if (val >= 10000) return `${(val / 1000).toFixed(1)}k`;
  return Math.round(val).toLocaleString();
}

function factionTextClass(f: FactionId): string {
  if (f === 'thanaric') return 'text-amber-300';
  if (f === 'xyntaria') return 'text-emerald-300';
  if (f === 'dronos') return 'text-orange-400';
  if (f === 'kurax') return 'text-purple-300';
  return 'text-sky-300';
}

function factionBarClass(f: FactionId): string {
  if (f === 'thanaric') return 'bg-amber-400';
  if (f === 'xyntaria') return 'bg-emerald-400';
  if (f === 'dronos') return 'bg-orange-500';
  if (f === 'kurax') return 'bg-purple-400';
  return 'bg-sky-400';
}

export function BattleHUD({
  snap,
  playerFaction,
  minimapRef,
  onMinimapInteract,
  onSetOrderMode,
  onQuickOrder,
  onSetFormation,
  onSetFormationPreset,
  onSetTargetPriority,
  formationMenuOpen,
  onToggleFormationMenu,
  onCloseFormationMenu,
  onToggleFighters,
  onTogglePause,
  onSetSpeed,
  onCancelKillCam,
  commsMessage,
  commsEnabled,
  onDismissComms,
  onAutoResolve,
  onRecallGroup,
  onOpenPauseMenu,
  onSummonReinforcement,
  onDelegateSelected,
  onReclaimSelected,
  onToggleFighterRecon,
  touchDragMode = 'pan',
  onToggleTouchDragMode,
  onSelectAllUnits,
  onSelectOnScreen,
  onSelectUnitType,
  onSelectAdmiralForce,
  onDeselectAll,
  onToggleDirector,
  onSetDirectorMode,
  onCycleDirectorNext,
  onFocusPoint,
}: BattleHUDProps) {
  const [isCompactViewport, setIsCompactViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [feedExpanded, setFeedExpanded] = useState(
    () => !(typeof window !== 'undefined' && window.innerWidth < 768)
  );
  const [reinforceExpanded, setReinforceExpanded] = useState(
    () => !(typeof window !== 'undefined' && window.innerWidth < 768)
  );
  const [reinforceFilter, setReinforceFilter] = useState<ReinforcementFilterMode>('all');
  const [mobileMinimapOpen, setMobileMinimapOpen] = useState(false);
  const [mobileUnitPanelOpen, setMobileUnitPanelOpen] = useState(false);
  const [mobileFleetOpen, setMobileFleetOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const compact = window.innerWidth < 768;
      setIsCompactViewport(compact);
      if (compact) {
        setFeedExpanded(false);
        setReinforceExpanded(false);
      } else {
        setMobileMinimapOpen(false);
        setMobileUnitPanelOpen(false);
        setMobileFleetOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const closeOtherMobilePanels = (
    keep?: 'feed' | 'reinforce' | 'minimap' | 'unit' | 'fleet' | 'formation'
  ) => {
    if (!isCompactViewport) return;
    if (keep !== 'feed') setFeedExpanded(false);
    if (keep !== 'reinforce') setReinforceExpanded(false);
    if (keep !== 'minimap') setMobileMinimapOpen(false);
    if (keep !== 'unit') setMobileUnitPanelOpen(false);
    if (keep !== 'fleet') setMobileFleetOpen(false);
    if (keep !== 'formation' && formationMenuOpen) onCloseFormationMenu();
  };
  const primary = snap.primarySelected;
  const primaryDef = primary ? UNITS[primary.unitId] : null;
  const hasCountdown = Boolean(snap.isCampaignBattle && snap.battleTimeLimitSec && snap.battleTimeLimitSec > 0);
  const displaySec = hasCountdown ? Math.max(0, snap.battleTimeLimitSec! - snap.elapsed) : snap.elapsed;
  const mins = Math.floor(displaySec / 60);
  const secs = Math.floor(displaySec % 60).toString().padStart(2, '0');
  const isPlayerDefender = Boolean(snap.defenderFaction && snap.defenderFaction === playerFaction);
  const timerUrgent = hasCountdown && displaySec <= 120;
  const timerWarn = hasCountdown && displaySec <= 300 && displaySec > 120;
  const factionAccent = FACTIONS[playerFaction]?.accentColor ?? '#38bdf8';

  const handleMinimapMouse = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    onMinimapInteract(nx, ny, e.button === 2);
  };

  const handleMinimapTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (touch.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (touch.clientY - rect.top) / Math.max(1, rect.height)));
    onMinimapInteract(nx, ny, false);
  };

  const killCamActive = Boolean(snap.killCam?.active);
  const scanClass =
    playerFaction === 'thanaric'
      ? 'hud-scan-thanaric'
      : playerFaction === 'xyntaria'
        ? 'hud-scan-xyntaria'
        : playerFaction === 'dronos'
          ? 'hud-scan-dronos'
          : playerFaction === 'kurax'
            ? 'hud-scan-kurax'
            : 'hud-scan-vanati';
  const commsAnim = useAnimatedPresence(commsEnabled ? commsMessage : null, 220);
  const killCamAnim = useAnimatedPresence(killCamActive && snap.killCam ? snap.killCam : null, 240);
  const admiral = getAdmiralProfile(snap.playerAdmiralId);
  const admiralCount = snap.playerAdmiralIds?.length ?? (admiral ? 1 : 0);
  const alliedDmg = snap.damageDealtByFaction?.[playerFaction] ?? 0;
  const hostileDmg = snap.damageDealtByFaction?.[snap.enemyFaction] ?? 0;
  const totalDmg = Math.max(1, alliedDmg + hostileDmg);
  const alliedSharePct = alliedDmg + hostileDmg > 0 ? Math.round((alliedDmg / totalDmg) * 100) : 50;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3">
      {/* Contextual Portrait Comms Transmission — anchored above mobile touch bar on portrait (< md) and below fleet bar on desktop */}
      {commsAnim.rendered && (
        <div
          className={`fixed bottom-[70px] left-2 right-2 md:bottom-auto md:top-[68px] md:left-3 md:right-auto max-w-[calc(100vw-16px)] z-30 pointer-events-none ${
            mobileFleetOpen || formationMenuOpen || mobileMinimapOpen || mobileUnitPanelOpen
              ? 'hidden md:block'
              : ''
          } ${commsAnim.exiting ? 'anim-exit-left' : ''}`}
        >
          <CommsBanner message={commsAnim.rendered} onDismiss={onDismissComms} />
        </div>
      )}

      {/* Cinematic Letterbox Bars & Kill Camera Banner */}
      {killCamAnim.rendered && (
        <>
          <div
            className={`fixed top-0 inset-x-0 h-[10vh] max-h-20 bg-gradient-to-b from-black/95 via-black/85 to-transparent pointer-events-none z-30 ${
              killCamAnim.exiting ? 'anim-exit-top' : 'anim-enter-top'
            }`}
          />
          <div
            className={`fixed bottom-0 inset-x-0 h-[12vh] max-h-24 bg-gradient-to-t from-black/95 via-black/85 to-transparent pointer-events-none z-30 ${
              killCamAnim.exiting ? 'anim-exit-bottom' : 'anim-enter-bottom'
            }`}
          />
          <div
            data-testid="kill-cam-banner"
            className={`fixed bottom-4 md:bottom-7 left-1/2 -translate-x-1/2 max-w-[calc(100vw-24px)] z-40 pointer-events-auto flex items-center gap-2.5 sm:gap-4 border border-slate-600/80 bg-[#050911]/92 px-3 sm:px-5 py-2 sm:py-2.5 shadow-2xl hud-scan-panel ${
              killCamAnim.rendered.faction === 'thanaric'
                ? 'hud-scan-thanaric'
                : killCamAnim.rendered.faction === 'xyntaria'
                  ? 'hud-scan-xyntaria'
                  : killCamAnim.rendered.faction === 'dronos'
                    ? 'hud-scan-dronos'
                    : killCamAnim.rendered.faction === 'kurax'
                      ? 'hud-scan-kurax'
                      : 'hud-scan-vanati'
            } ${killCamAnim.exiting ? 'anim-exit-bottom' : 'anim-enter-bottom'}`}
          >
            <div
              className={`w-1 h-9 shrink-0 ${
                killCamAnim.rendered.faction === 'thanaric'
                  ? 'bg-amber-400'
                  : killCamAnim.rendered.faction === 'xyntaria'
                    ? 'bg-emerald-400'
                    : killCamAnim.rendered.faction === 'dronos'
                      ? 'bg-orange-400'
                      : killCamAnim.rendered.faction === 'kurax'
                        ? 'bg-purple-400'
                        : 'bg-sky-400'
              }`}
            />
            <div>
              <div
                className={`text-[10px] font-mono-hud uppercase tracking-[0.26em] font-semibold ${
                  killCamAnim.rendered.faction === 'thanaric'
                    ? 'text-amber-300'
                    : killCamAnim.rendered.faction === 'xyntaria'
                      ? 'text-emerald-300'
                      : killCamAnim.rendered.faction === 'dronos'
                        ? 'text-orange-300'
                        : killCamAnim.rendered.faction === 'kurax'
                          ? 'text-purple-300'
                          : 'text-sky-300'
                }`}
              >
                {killCamAnim.rendered.label}
              </div>
              <div className="text-base font-bold uppercase tracking-[0.08em] text-slate-50 leading-tight">
                {killCamAnim.rendered.unitName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                audio.playUiClick();
                onCancelKillCam();
              }}
              className="ml-2 px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border border-slate-600 text-slate-200 hover:border-slate-300 hover:text-white cursor-pointer"
            >
              [ESC] Return
            </button>
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-800">
              <div
                className={`h-full ${
                  killCamAnim.rendered.faction === 'thanaric'
                    ? 'bg-amber-400'
                    : killCamAnim.rendered.faction === 'xyntaria'
                      ? 'bg-emerald-400'
                      : killCamAnim.rendered.faction === 'dronos'
                        ? 'bg-orange-400'
                        : killCamAnim.rendered.faction === 'kurax'
                          ? 'bg-purple-400'
                          : 'bg-sky-400'
                }`}
                style={{ width: `${Math.round(killCamAnim.rendered.progress * 100)}%` }}
              />
            </div>
          </div>
        </>
      )}

      {/* TOP BAR */}
      <div className={`flex flex-col md:flex-row items-stretch md:items-start justify-between gap-2 md:gap-3 transition-opacity duration-300 ${killCamActive ? 'opacity-25' : 'opacity-100'}`}>
        {/* Top-left fleet & resource readout */}
        <div className={`hud-panel hud-scan-panel ${scanClass} anim-enter-top px-2.5 sm:px-3 py-1.5 flex flex-wrap lg:flex-nowrap items-center gap-x-2.5 gap-y-1 sm:gap-x-3.5 pointer-events-auto`}>
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 flex items-center gap-1.5">
              <span>{snap.sectorName}</span>
              {hasCountdown && (
                <span
                  data-testid="battle-role-badge"
                  className={`px-1 py-px text-[8.5px] font-mono-hud font-bold border leading-tight ${
                    isPlayerDefender
                      ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200'
                      : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
                  }`}
                >
                  {isPlayerDefender ? 'DEFEND' : 'ATTACK'}
                </span>
              )}
            </div>
            <div
              data-testid="battle-timer-readout"
              className={`text-sm font-semibold font-mono-hud tabular-nums ${
                timerUrgent ? 'text-red-400 animate-pulse' : timerWarn ? 'text-amber-300' : 'text-slate-100'
              }`}
              title={
                hasCountdown
                  ? isPlayerDefender
                    ? 'Hold position until the timer reaches 0:00 (or destroy all attackers)'
                    : 'Defeat all enemy ships before the timer reaches 0:00'
                  : 'Battle elapsed time'
              }
            >
              {mins}:{secs}
              {hasCountdown && (
                <span className="ml-1.5 text-[9.5px] font-normal text-slate-400">
                  {isPlayerDefender ? 'HOLD' : 'LEFT'}
                </span>
              )}
            </div>
          </div>
          {!snap.isCampaignBattle && (
            <>
              <div className="hidden sm:block h-6 w-px bg-slate-700/70" />
              <div data-testid="battle-credits-readout">
                <div className="text-[10px] uppercase tracking-[0.16em] text-slate-400">Credits</div>
                <div className="text-sm font-semibold text-amber-300 font-mono-hud">
                  {Math.floor(snap.credits)}
                </div>
              </div>
            </>
          )}
          <div className="hidden sm:block h-6 w-px bg-slate-700/70" />
          <div className="flex items-center gap-3 sm:gap-4 text-xs font-mono-hud flex-wrap">
            <div>
              <span className="text-slate-400 mr-1.5">Allied</span>
              <span
                className={
                  playerFaction === 'thanaric'
                    ? 'text-amber-300 font-semibold'
                    : playerFaction === 'xyntaria'
                      ? 'text-emerald-300 font-semibold'
                      : playerFaction === 'dronos'
                        ? 'text-orange-300 font-semibold'
                        : playerFaction === 'kurax'
                          ? 'text-purple-300 font-semibold'
                          : 'text-sky-300 font-semibold'
                }
              >
                {snap.playerShipCount}
                {snap.maxActiveWarships ? `/${snap.maxActiveWarships}` : ''}
              </span>
              <span className="text-slate-500 text-[11px] ml-1">+{snap.playerFighterCount}</span>
            </div>
            <div>
              <span className="text-slate-400 mr-1.5">Hostile</span>
              <span className={playerFaction === 'thanaric' ? 'text-sky-300 font-semibold' : 'text-red-400 font-semibold'}>
                {snap.enemyShipCount}
                {snap.maxActiveWarships ? `/${snap.maxActiveWarships}` : ''}
              </span>
              <span className="text-slate-500 text-[11px] ml-1">+{snap.enemyFighterCount}</span>
            </div>
            {((snap.playerReserveCount ?? 0) > 0 || (snap.enemyReserveCount ?? 0) > 0) && (() => {
              const wt = Math.max(0, Math.ceil(snap.rearWaveTimer ?? 0));
              const wm = Math.floor(wt / 60);
              const ws = (wt % 60).toString().padStart(2, '0');
              return (
                <div
                  data-testid="reserve-wave-readout"
                  className="pl-3 border-l border-slate-700/70 text-[11px] flex items-center gap-1.5"
                  title="Rear reinforcement queue: warships deploy from the rear spawn edge as casualties open slots or when the wave timer completes"
                >
                  <span className="text-slate-400">Reserves</span>
                  <span className="text-amber-300 font-semibold">{snap.playerReserveCount ?? 0}</span>
                  {(snap.enemyReserveCount ?? 0) > 0 && (
                    <span className="text-red-400/90">/{snap.enemyReserveCount}</span>
                  )}
                  <span className="text-sky-300">· Wave {wm}:{ws}</span>
                </div>
              );
            })()}
          </div>
          {admiral && (
            <>
              <div className="hidden sm:block h-6 w-px bg-slate-700/70" />
              <div
                className={`hidden sm:flex items-center gap-2 ${snap.playerAdmiralAlive === false ? 'opacity-50 grayscale' : ''}`}
                title={`${admiral.name} (${admiral.rankLabel}): ${admiral.perkLabels.join(', ')}${snap.playerAdmiralAlive === false ? ' — Command Ship Lost' : ''}`}
              >
                <div className="relative shrink-0">
                  <img
                    src={admiral.src}
                    alt={admiral.name}
                    className="w-7 h-7 object-cover object-top border border-slate-500 bg-slate-900"
                    style={{ borderColor: snap.playerAdmiralAlive === false ? '#64748b' : admiral.accentColor }}
                  />
                  {admiralCount > 1 && (
                    <span className="absolute -bottom-1 -right-1 px-1 text-[8px] font-mono-hud font-bold bg-slate-950 border border-slate-500 text-amber-300 leading-tight">
                      +{admiralCount - 1}
                    </span>
                  )}
                </div>
                <div className="leading-tight">
                  <div className="text-[10px] font-semibold text-slate-100 max-w-[110px] truncate">{admiral.name}</div>
                  <div className={`text-[9px] font-mono-hud max-w-[110px] truncate ${snap.playerAdmiralAlive === false ? 'text-red-400' : 'text-emerald-300/90'}`}>
                    {snap.playerAdmiralAlive === false ? 'FLAG FALLEN' : admiral.rankLabel}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Top-center Domination Scoreboard & Capture Flag Strip + Auto-Director Banner */}
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          {snap.captureZones && snap.captureZones.length > 0 && (
            <div
              data-testid="capture-zones-hud"
              className={`hud-panel hud-scan-panel ${scanClass} anim-enter-top px-2.5 py-1 flex flex-col items-center gap-1 pointer-events-auto shrink-0 min-w-[236px]`}
            >
              {/* CoD Domination Score Counters toward 100 / 200 / 300 / 400 / 500 */}
              {snap.domination?.enabled && snap.domination.entries.length > 0 && (
                <div data-testid="domination-scoreboard" className="w-full flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-3 text-[10px] font-mono-hud uppercase tracking-wider">
                    <span className="text-slate-400 font-semibold">Domination</span>
                    <span className="text-amber-300 font-bold tabular-nums">
                      Goal {snap.domination.scoreLimit}
                    </span>
                  </div>
                  <div
                    className={`grid gap-1.5 ${
                      snap.domination.entries.length >= 4
                        ? 'grid-cols-2 sm:grid-cols-4'
                        : snap.domination.entries.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2'
                    }`}
                  >
                    {snap.domination.entries.map((entry) => {
                      const pct = Math.min(100, Math.max(0, (entry.score / Math.max(1, snap.domination!.scoreLimit)) * 100));
                      const fillColor = entry.isPlayerSide
                        ? 'bg-sky-400'
                        : entry.faction === 'thanaric'
                          ? 'bg-red-500'
                          : entry.faction === 'xyntaria'
                            ? 'bg-emerald-400'
                            : entry.faction === 'dronos'
                              ? 'bg-orange-400'
                              : entry.faction === 'kurax'
                                ? 'bg-purple-400'
                                : 'bg-rose-400';
                      const scoreTextColor = entry.isPlayerSide
                        ? 'text-sky-200'
                        : entry.faction === 'thanaric'
                          ? 'text-red-300'
                          : entry.faction === 'xyntaria'
                            ? 'text-emerald-300'
                            : entry.faction === 'dronos'
                              ? 'text-orange-300'
                              : entry.faction === 'kurax'
                                ? 'text-purple-300'
                                : 'text-rose-300';
                      return (
                        <div
                          key={entry.key}
                          className={`px-2 py-0.5 border ${
                            entry.isPlayerSide
                              ? 'border-sky-500/45 bg-sky-950/35'
                              : 'border-slate-700/70 bg-slate-950/55'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2 font-mono-hud">
                            <span className="text-[9px] uppercase tracking-wider text-slate-300 truncate max-w-[78px]">
                              {entry.label}
                            </span>
                            <div className="flex items-baseline gap-1 shrink-0">
                              <span className={`text-sm font-bold leading-none tabular-nums ${scoreTextColor}`}>
                                {entry.score}
                              </span>
                              {entry.ratePerSec > 0 && (
                                <span className="text-[9px] text-emerald-300 tabular-nums">+{entry.ratePerSec}</span>
                              )}
                            </div>
                          </div>
                          <div className="mt-1 h-1 w-full bg-slate-900/90 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${fillColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Clickable Flag Nodes (A / B / C / D) */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                {snap.captureZones.map((z) => {
                  const isAllied =
                    z.owner !== null &&
                    (z.owner === playerFaction ||
                      (snap.domination?.entries.some((e) => e.isPlayerSide && e.faction === z.owner) ?? false));
                  const isEnemy = z.owner !== null && !isAllied;
                  const capFaction = z.owner ?? z.capturingFaction ?? null;
                  const isAlliedCapping = capFaction === playerFaction;
                  const pctVal = Math.round(Math.min(100, Math.abs(z.progress)));
                  const tone = z.contested
                    ? 'border-amber-400/90 bg-amber-950/70 text-amber-200'
                    : isAllied
                      ? 'border-sky-400/85 bg-sky-950/75 text-sky-100'
                      : isEnemy
                        ? 'border-red-400/85 bg-red-950/70 text-red-100'
                        : isAlliedCapping && pctVal > 0
                          ? 'border-sky-500/60 bg-slate-900/85 text-sky-200'
                          : capFaction && pctVal > 0
                            ? 'border-red-500/55 bg-slate-900/85 text-red-200'
                            : 'border-slate-600/80 bg-slate-900/80 text-slate-300';
                  const barTone = z.contested
                    ? 'bg-amber-400'
                    : isAllied || (isAlliedCapping && !isEnemy)
                      ? 'bg-sky-400'
                      : isEnemy || capFaction
                        ? 'bg-red-400'
                        : 'bg-slate-500';
                  const ownerName = z.owner ? FACTIONS[z.owner].shortName : 'Neutral';
                  return (
                    <button
                      key={z.id}
                      type="button"
                      data-testid={`domination-flag-${z.id}`}
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        audio.playUiClick(700);
                        onFocusPoint?.(z.x, z.y);
                      }}
                      title={`${z.label} Flag (${z.contested ? 'Contested' : ownerName}, ${pctVal}%) — Click to focus camera`}
                      className={`relative px-2.5 pt-1 pb-1.5 text-[10px] font-mono-hud font-bold border flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition-colors ${tone}`}
                    >
                      <span className="text-[11px] leading-none">{z.label[0]}</span>
                      <span className="text-[9px] font-normal opacity-90 tabular-nums">
                        {z.contested ? 'CONTEST' : z.owner ? 'HELD' : `${pctVal}%`}
                      </span>
                      <span
                        className={`absolute left-0 bottom-0 h-[2px] transition-all duration-200 ${barTone}`}
                        style={{ width: `${z.owner ? 100 : pctVal}%` }}
                      />
                    </button>
                  );
                })}
                {snap.domination && snap.domination.playerRespawnSec > 0 && (
                  <span
                    data-testid="domination-respawn-timer"
                    className="px-2 py-0.5 text-[10px] font-mono-hud uppercase tracking-wider border border-sky-400/60 bg-sky-950/75 text-sky-200 tabular-nums"
                  >
                    Warp Respawn {snap.domination.playerRespawnSec}s
                  </span>
                )}
              </div>

              {snap.domination?.banner && (
                <div
                  data-testid="domination-banner"
                  className={`px-2.5 py-0.5 text-[10px] font-mono-hud font-bold uppercase tracking-[0.16em] border ${
                    snap.domination.banner.tone === 'allied'
                      ? 'border-sky-400/75 bg-sky-950/80 text-sky-200'
                      : snap.domination.banner.tone === 'hostile'
                        ? 'border-red-400/75 bg-red-950/80 text-red-200'
                        : 'border-amber-400/75 bg-amber-950/80 text-amber-200'
                  }`}
                >
                  {snap.domination.banner.text}
                </div>
              )}
            </div>
          )}

          {snap.director?.active && !killCamActive && (
            <div
              data-testid="cinematic-director-banner"
              className={`hud-panel hud-scan-panel ${scanClass} px-2.5 py-1 bg-[#050911]/92 border border-sky-500/60 flex flex-wrap items-center justify-center gap-2 pointer-events-auto max-w-[calc(100vw-24px)]`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  snap.director.status === 'combat' ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400'
                }`}
              />
              <span className="text-[10px] font-mono-hud uppercase tracking-[0.16em] text-sky-300 font-semibold shrink-0">
                Director
              </span>
              <span
                data-testid="director-shot-badge"
                className="px-1.5 py-0.5 text-[9px] font-mono-hud font-bold uppercase tracking-[0.14em] border border-sky-400/50 bg-sky-950/75 text-sky-200 shrink-0"
              >
                {snap.director.shotLabel}
              </span>
              <span className="text-[11px] text-slate-100 font-medium truncate max-w-[190px] sm:max-w-[270px]">
                {snap.director.engagementLabel}
              </span>
              {onSetDirectorMode && (
                <select
                  aria-label="Director camera mode"
                  data-testid="director-mode-select"
                  value={snap.director.mode}
                  onChange={(e) => {
                    audio.playUiClick(700);
                    onSetDirectorMode(e.target.value as DirectorMode);
                    e.currentTarget.blur();
                  }}
                  className="bg-slate-950/95 border border-slate-600/80 hover:border-sky-400/80 text-[10px] font-mono-hud uppercase tracking-wider text-slate-100 px-1.5 py-0.5 cursor-pointer shrink-0 focus:outline-none focus:border-sky-400"
                >
                  {DIRECTOR_MODES.map((m) => (
                    <option key={m.id} value={m.id} title={m.description}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
              {onCycleDirectorNext && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="director-next-btn"
                  title="Cut to next cinematic engagement"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    audio.playUiClick(680);
                    onCycleDirectorNext();
                  }}
                  className="px-1.5 py-0.5 text-[10px] font-mono-hud uppercase tracking-wider border border-slate-600/80 bg-slate-900/90 text-slate-200 hover:border-sky-400 hover:text-white cursor-pointer flex items-center gap-1 shrink-0"
                >
                  <SkipForward className="w-3 h-3" />
                  <span>Next</span>
                </button>
              )}
              {onToggleDirector && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="director-exit-btn"
                  aria-label="Exit Auto-Director"
                  title="Exit Auto-Director (C or move camera)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    audio.playUiClick(520);
                    onToggleDirector();
                  }}
                  className="p-0.5 text-slate-400 hover:text-white border border-transparent hover:border-slate-600 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Top-right utility, speed controls, & Live Combat Feed */}
        <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end justify-between gap-1.5 md:gap-2">
          <div className={`hud-panel hud-scan-panel ${scanClass} anim-enter-top px-1.5 py-1 flex flex-wrap items-center justify-end gap-1 pointer-events-auto`} style={{ animationDelay: '70ms' }}>
            <button
              type="button"
              tabIndex={-1}
              aria-label={snap.paused ? 'Resume battle' : 'Pause battle'}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className={`p-1.5 cursor-pointer border ${
                snap.paused ? 'bg-amber-500/20 border-amber-400/70 text-amber-200' : 'border-transparent text-slate-300 hover:bg-slate-800'
              }`}
              title="Pause (Space)"
            >
              {snap.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="battle-speed-cycle-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                const next = getNextCycleSpeed(snap.speed);
                audio.playUiClick(580 + Math.min(800, next * 40));
                onSetSpeed(next);
              }}
              className={`px-2.5 py-1 text-[11px] font-mono-hud font-semibold cursor-pointer border min-w-[44px] text-center ${
                !snap.paused
                  ? 'bg-slate-200 text-slate-950 border-white'
                  : 'border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Cycle speed: 1x → 2x → 4x → 8x → 16x → 0.5x"
            >
              {formatSpeedLabel(snap.speed)}
            </button>
            {onAutoResolve && (snap.canAutoResolve || (snap.autoResolveCooldownRemaining ?? 0) > 0) && (
              <>
                <div className="h-4 w-px bg-slate-700/70 mx-0.5" />
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!snap.canAutoResolve}
                  data-testid="battle-autoresolve-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    audio.playUiClick(720);
                    onAutoResolve();
                  }}
                  className={`px-2 py-1 text-[11px] uppercase tracking-wider flex items-center gap-1 border whitespace-nowrap ${
                    snap.canAutoResolve
                      ? 'cursor-pointer border-amber-400/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70'
                      : 'cursor-not-allowed border-slate-700/70 bg-slate-900/60 text-slate-500'
                  }`}
                  title={
                    snap.canAutoResolve
                      ? `Auto-resolve one-sided battle (${(snap.autoResolveRatio ?? 1).toFixed(2)}x power advantage)`
                      : `Auto-Resolve unlocks after 60s of battle (${snap.autoResolveCooldownRemaining ?? 60}s remaining)`
                  }
                >
                  <Zap className="w-3 h-3" />
                  {snap.canAutoResolve
                    ? 'Auto-Resolve'
                    : `Auto (${snap.autoResolveCooldownRemaining ?? 60}s)`}
                </button>
              </>
            )}
            <div className="h-4 w-px bg-slate-700/70 mx-0.5" />
            {onToggleDirector && (
              <button
                type="button"
                tabIndex={-1}
                aria-pressed={Boolean(snap.director?.active)}
                data-testid="toggle-cinematic-director-btn"
                title="Cinematic Auto-Director Camera (C) — smoothly glides between active capital ship engagements"
                onClick={(e) => {
                  e.currentTarget.blur();
                  audio.playUiClick(snap.director?.active ? 520 : 720);
                  onToggleDirector();
                }}
                className={`px-2 py-1 text-[11px] uppercase tracking-wider flex items-center gap-1 border cursor-pointer whitespace-nowrap transition-colors ${
                  snap.director?.active
                    ? 'bg-sky-700/80 border-sky-300 text-white font-semibold'
                    : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Director</span>
                <span className="hidden xl:inline text-[9px] font-mono-hud opacity-75">[C]</span>
              </button>
            )}
            <button
              type="button"
              tabIndex={-1}
              data-testid="open-pause-menu-btn"
              aria-label="Open pause menu"
              title="Menu · Hotkeys: C Auto-Director"
              onClick={(e) => {
                e.currentTarget.blur();
                audio.playUiClick();
                onOpenPauseMenu();
              }}
              className="px-2.5 py-1 text-[11px] uppercase tracking-wider flex items-center gap-1.5 text-slate-100 hover:text-white bg-slate-800/80 hover:bg-slate-700 border border-slate-600/80 cursor-pointer whitespace-nowrap"
            >
              <Menu className="w-3.5 h-3.5" />
              Pause
            </button>
          </div>

          {/* Live Fleet Damage & Combat Kill Feed */}
          <div
            data-testid="combat-telemetry-panel"
            className={`hud-panel hud-scan-panel ${scanClass} w-full sm:w-[222px] md:w-[238px] px-2.5 py-1.5 pointer-events-auto`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 font-mono-hud text-[10px]">
                <span className="uppercase tracking-[0.14em] text-slate-400">Dmg</span>
                <span className={`${factionTextClass(playerFaction)} font-semibold`} data-testid="allied-damage-readout">
                  {formatDamageNum(alliedDmg)}
                </span>
                <span className="text-slate-600">/</span>
                <span className={`${factionTextClass(snap.enemyFaction)} font-semibold`} data-testid="hostile-damage-readout">
                  {formatDamageNum(hostileDmg)}
                </span>
              </div>
              <button
                type="button"
                aria-label="Toggle kill feed"
                onClick={() => {
                  audio.playUiClick();
                  setFeedExpanded((v) => {
                    const next = !v;
                    if (next) closeOtherMobilePanels('feed');
                    return next;
                  });
                }}
                className="text-slate-400 hover:text-slate-100 cursor-pointer p-0.5 flex items-center gap-1 text-[10px] uppercase tracking-wider"
              >
                <span>Feed</span>
                {feedExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
            <div className="mt-1.5 h-1.5 bg-slate-900 border border-slate-800 flex overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${factionBarClass(playerFaction)}`}
                style={{ width: `${alliedSharePct}%` }}
              />
              <div
                className={`h-full transition-all duration-300 ${factionBarClass(snap.enemyFaction)} opacity-75`}
                style={{ width: `${100 - alliedSharePct}%` }}
              />
            </div>

            {feedExpanded && (
              <div className="mt-2 pt-1.5 border-t border-slate-800/90 space-y-1" data-testid="live-kill-feed">
                {snap.killFeed && snap.killFeed.length > 0 ? (
                  snap.killFeed.slice(0, 3).map((kf) => {
                    const kDef = UNITS[kf.killerUnitId];
                    const vDef = UNITS[kf.victimUnitId];
                    const km = Math.floor(kf.timestamp / 60);
                    const ks = Math.floor(kf.timestamp % 60).toString().padStart(2, '0');
                    return (
                      <div key={kf.id} className="flex items-center justify-between gap-1.5 text-[10px] leading-tight">
                        <div className="min-w-0 truncate">
                          <span className={`${factionTextClass(kf.killerFaction)} font-medium`}>
                            {kDef?.name ?? kf.killerUnitId}
                          </span>
                          <span className="text-slate-500 mx-1">destroyed</span>
                          <span className={`${kf.admiralName ? 'text-amber-300 font-bold' : `${factionTextClass(kf.victimFaction)} font-medium`}`}>
                            {kf.admiralName ?? vDef?.name ?? kf.victimUnitId}
                          </span>
                        </div>
                        <span className="font-mono-hud text-[9px] text-slate-500 shrink-0">{km}:{ks}</span>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-[10px] text-slate-500 italic">Awaiting first warship kill...</div>
                )}
              </div>
            )}
          </div>

          {/* Right-Side Skirmish Reinforcements Deck (Ship Thumbnails + Bottom-Right Prices + Filter Dropdown) */}
          {snap.isSkirmishLoadoutBattle && snap.skirmishLoadout && snap.skirmishLoadout.length > 0 && onSummonReinforcement && (() => {
            const filteredLoadout = filterReinforcementDeck(snap.skirmishLoadout, reinforceFilter, snap.credits);
            return (
              <div
                data-testid="skirmish-reinforcements-panel"
                className={`hud-panel hud-scan-panel ${scanClass} w-full sm:w-[276px] md:w-[292px] pointer-events-auto`}
              >
                <div className="px-2 py-1 flex items-center justify-between gap-2 border-b border-slate-800/80">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="toggle-reinforcements-btn"
                    aria-expanded={reinforceExpanded}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      audio.playUiClick();
                      setReinforceExpanded((v) => {
                        const next = !v;
                        if (next) closeOtherMobilePanels('reinforce');
                        return next;
                      });
                    }}
                    className="flex items-center gap-1.5 min-w-0 text-[10px] font-mono-hud uppercase tracking-wider text-slate-200 hover:text-white cursor-pointer"
                  >
                    {reinforceExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    )}
                    <span className="font-semibold whitespace-nowrap">Reinforce ({snap.skirmishLoadout.length})</span>
                    <span className="text-amber-300 font-bold tabular-nums whitespace-nowrap shrink-0">
                      · {Math.floor(snap.credits)}cr
                    </span>
                  </button>

                  <select
                    data-testid="reinforcements-filter-select"
                    aria-label="Filter reinforcement ship classes"
                    value={reinforceFilter}
                    onChange={(e) => {
                      audio.playUiClick(620);
                      setReinforceFilter(e.target.value as ReinforcementFilterMode);
                      closeOtherMobilePanels('reinforce');
                      setReinforceExpanded(true);
                    }}
                    className="bg-[#070d18] border border-slate-700/85 hover:border-sky-400/80 text-[9.5px] font-mono-hud uppercase tracking-wider text-slate-200 px-1.5 py-0.5 focus:outline-none focus:border-sky-400 cursor-pointer shrink-0"
                  >
                    <option value="all">All</option>
                    <option value="affordable">Affordable</option>
                    <option value="capital">Capitals</option>
                    <option value="cruiser">Cruisers</option>
                    <option value="escort">Escorts</option>
                  </select>
                </div>

                {reinforceExpanded && (
                  <div className="p-1.5 space-y-1">
                    {(snap.playerReserveCount ?? 0) > 0 && (
                      <div className="px-1 text-[9px] font-mono-hud uppercase tracking-wider text-sky-300 flex items-center justify-between">
                        <span>Rear Reserve Queue</span>
                        <span className="tabular-nums font-semibold">{snap.playerReserveCount} queued</span>
                      </div>
                    )}
                    {filteredLoadout.length > 0 ? (
                      <div
                        data-testid="skirmish-reinforcements-grid"
                        className="grid grid-cols-4 gap-1 max-h-[136px] overflow-y-auto hud-scroll pr-0.5"
                      >
                        {filteredLoadout.map((uid, idx) => {
                          const def = UNITS[uid];
                          if (!def) return null;
                          const canAfford = snap.credits >= def.cost;
                          return (
                            <ShipThumbnailCard
                              key={`${uid}-${idx}`}
                              size="sm"
                              unitId={uid}
                              name={def.name}
                              classLabel={def.shipClass}
                              accentColor={factionAccent}
                              priceCr={def.cost}
                              disabled={!canAfford}
                              testId={`reinforce-btn-${uid}`}
                              title={`Warp in ${def.name} (${def.shipClass}) for ${def.cost} Credits`}
                              onClick={() => onSummonReinforcement(uid)}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="py-3 text-center text-[10px] font-mono-hud text-slate-500">
                        No hulls match filter
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* BOTTOM DOCK */}
      <div className={`flex flex-col-reverse md:flex-row items-stretch md:items-end justify-between gap-2 md:gap-2.5 transition-opacity duration-300 ${killCamActive ? 'opacity-15 pointer-events-none' : 'opacity-100'}`}>
        {/* Mobile Quick Touch Tactical Bar (hidden on md+ desktop) */}
        <div
          data-testid="mobile-battle-touch-bar"
          className="md:hidden flex flex-col gap-1.5 pointer-events-auto w-full relative"
        >
          {formationMenuOpen && (
            <div className="mb-1 flex justify-center">
              <FormationPresetMenu
                open={formationMenuOpen}
                playerFaction={playerFaction}
                activeParams={snap.activeFormationParams}
                selectedCount={snap.selectedCount}
                onApply={(params) => {
                  onSetFormationPreset(params);
                  onCloseFormationMenu();
                }}
                onClose={onCloseFormationMenu}
              />
            </div>
          )}

          {mobileFleetOpen && (() => {
            const orderedAdmirals = orderBattleAdmirals(snap.battleAdmirals ?? []);
            const mainAdmiralEntry = orderedAdmirals[0] ?? null;
            const secondaryAdmiralEntries = orderedAdmirals.slice(1);
            const mainAdmiralProfile = mainAdmiralEntry
              ? getAdmiralProfile(mainAdmiralEntry.admiralId)
              : getAdmiralProfile(snap.playerAdmiralId);
            const selectedAdmSet = new Set(snap.selectedAdmiralIds ?? []);
            const hasSelection = snap.selectedCount > 0;
            const rosterGroups = hasSelection ? (snap.selectedUnitGroups ?? []) : (snap.activeUnitGroups ?? []);
            const targetPriorityCycle: SubsystemTargetPriority[] = ['balanced', 'engines', 'weapons', 'shields'];
            const nextPriority =
              targetPriorityCycle[(targetPriorityCycle.indexOf(snap.targetPriority) + 1) % targetPriorityCycle.length];
            const cmdUsed = orderedAdmirals.reduce((sum, a) => sum + a.usedPoints, 0);
            const cmdCap = orderedAdmirals.reduce((sum, a) => sum + (a.alive ? a.commandCap : 0), 0);

            return (
              <div
                data-testid="mobile-fleet-drawer"
                className={`hud-panel hud-scan-panel ${scanClass} border border-slate-600/90 bg-[#080e19]/96 p-2 shadow-2xl space-y-2 max-h-[42dvh] overflow-y-auto hud-scroll`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] font-mono-hud uppercase tracking-wider text-amber-300 flex items-center gap-2 flex-wrap">
                    <span>
                      {hasSelection ? `Fleet · ${snap.selectedCount} Selected` : `Active Fleet · ${snap.playerShipCount} Ships`}
                    </span>
                    {cmdCap > 0 && <span className="text-sky-300 tabular-nums">Cmd {cmdUsed}/{cmdCap}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    {hasSelection && onDeselectAll && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playUiClick();
                          onDeselectAll();
                        }}
                        className="hud-btn px-2 py-0.5 text-[9.5px] font-mono-hud uppercase cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Close mobile fleet drawer"
                      onClick={() => setMobileFleetOpen(false)}
                      className="p-1 text-slate-400 hover:text-white border border-slate-700 bg-slate-900/90 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-end gap-2 overflow-x-auto hud-scroll pb-0.5">
                  {mainAdmiralProfile && (
                    <button
                      type="button"
                      onClick={(e) => {
                        audio.playUiClick(600);
                        if (mainAdmiralEntry && onSelectAdmiralForce) {
                          onSelectAdmiralForce(mainAdmiralEntry.admiralId, e.shiftKey, false);
                        }
                      }}
                      className={`relative w-[58px] h-[72px] shrink-0 border-2 bg-slate-950 overflow-hidden cursor-pointer ${
                        mainAdmiralEntry && !mainAdmiralEntry.alive ? 'opacity-50 grayscale' : ''
                      } ${
                        mainAdmiralEntry && selectedAdmSet.has(mainAdmiralEntry.admiralId)
                          ? 'shadow-[0_0_0_1px_rgba(56,189,248,0.65)] brightness-110'
                          : ''
                      }`}
                      style={{
                        borderColor:
                          mainAdmiralEntry && !mainAdmiralEntry.alive ? '#64748b' : mainAdmiralProfile.accentColor,
                      }}
                    >
                      <img
                        src={mainAdmiralProfile.src}
                        alt={mainAdmiralProfile.name}
                        draggable={false}
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-0.5 pt-2 pb-0.5 text-center">
                        <div className="text-[7px] font-mono-hud font-bold uppercase" style={{ color: mainAdmiralProfile.accentColor }}>
                          {mainAdmiralEntry && !mainAdmiralEntry.alive ? 'Fallen' : 'Flagship'}
                        </div>
                        <div className="text-[8px] font-semibold text-slate-100 truncate">
                          {mainAdmiralProfile.name.split(' ').slice(-1)[0]}
                        </div>
                      </div>
                    </button>
                  )}

                  {secondaryAdmiralEntries.map((adm) => {
                    const prof = getAdmiralProfile(adm.admiralId);
                    if (!prof) return null;
                    const isAdmSelected = selectedAdmSet.has(adm.admiralId);
                    return (
                      <button
                        key={adm.admiralId}
                        type="button"
                        onClick={(e) => {
                          audio.playUiClick(600);
                          onSelectAdmiralForce?.(adm.admiralId, e.shiftKey, false);
                        }}
                        className={`relative w-[46px] h-[58px] shrink-0 border bg-slate-950 overflow-hidden cursor-pointer ${
                          !adm.alive ? 'opacity-45 grayscale' : ''
                        } ${isAdmSelected ? 'shadow-[0_0_0_1px_rgba(56,189,248,0.65)] brightness-110' : ''}`}
                        style={{ borderColor: adm.alive ? prof.accentColor : '#64748b' }}
                      >
                        <img src={prof.src} alt={prof.name} draggable={false} className="w-full h-full object-cover object-top" />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-0.5 pt-1.5 pb-0.5 text-center">
                          <div className="text-[7px] font-mono-hud text-slate-200 truncate">
                            {prof.name.split(' ').slice(-1)[0]}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  <div className="self-stretch w-px bg-slate-700/80 my-1 shrink-0" />

                  <div className="flex items-end gap-1.5 min-w-0">
                    {rosterGroups.length > 0 ? (
                      rosterGroups.map((grp) => (
                        <ShipThumbnailCard
                          key={grp.unitId}
                          unitId={grp.unitId}
                          name={grp.name}
                          classLabel={grp.shipClass}
                          count={grp.count}
                          avgHullPct={grp.avgHullPct}
                          accentColor={factionAccent}
                          active={hasSelection}
                          muted={!hasSelection}
                          onClick={(e) => {
                            audio.playUiClick(640);
                            onSelectUnitType?.(grp.unitId, e.shiftKey);
                          }}
                        />
                      ))
                    ) : (
                      <div className="h-[58px] flex items-center px-2 text-[10px] font-mono-hud text-slate-500">
                        No active warships
                      </div>
                    )}
                  </div>
                </div>

                {hasSelection && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playUiClick();
                        closeOtherMobilePanels('formation');
                        onToggleFormationMenu();
                      }}
                      className="hud-btn px-2 py-1 text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span className="capitalize">{snap.activeFormation.replace(/_/g, ' ')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.playUiClick(620);
                        onSetTargetPriority(nextPriority);
                      }}
                      className="hud-btn px-2 py-1 text-[10px] font-mono-hud uppercase tracking-wider cursor-pointer"
                    >
                      Focus: <span className="text-amber-300 font-semibold">{snap.targetPriority}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {snap.activeOrderMode && (
            <div className="hud-panel px-2.5 py-1.5 flex items-center justify-between gap-2 border border-sky-400/70 bg-sky-950/80 text-[11px] font-mono-hud text-sky-100">
              <span>Tap space or enemy to {snap.activeOrderMode.toUpperCase()}</span>
              <button
                type="button"
                onClick={() => onSetOrderMode(snap.activeOrderMode!)}
                className="px-2 py-0.5 border border-sky-300/60 bg-slate-900/80 text-[10px] uppercase cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
          <div className={`hud-panel hud-scan-panel ${scanClass} p-1.5 flex items-center gap-1.5 overflow-x-auto hud-scroll`}>
            {onToggleTouchDragMode && (
              <button
                type="button"
                data-testid="mobile-touch-mode-btn"
                onClick={() => {
                  audio.playUiClick();
                  onToggleTouchDragMode();
                }}
                className={`min-h-[38px] px-2.5 py-1.5 text-[10px] font-mono-hud uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ${
                  touchDragMode === 'select'
                    ? 'bg-sky-600/35 border-sky-400 text-sky-100 font-bold'
                    : 'bg-slate-900/80 border-slate-700 text-slate-200'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                {touchDragMode === 'select' ? 'Box Sel' : 'Pan Map'}
              </button>
            )}
            <button
              type="button"
              data-testid="mobile-fleet-btn"
              onClick={() => {
                audio.playUiClick();
                setMobileFleetOpen((v) => {
                  const next = !v;
                  if (next) closeOtherMobilePanels('fleet');
                  return next;
                });
              }}
              className={`min-h-[38px] px-2.5 py-1.5 text-[10px] font-mono-hud uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ${
                mobileFleetOpen ? 'bg-amber-600/35 border-amber-400 text-amber-100 font-bold' : 'hud-btn'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Fleet
            </button>
            {onSelectOnScreen && (
              <button
                type="button"
                onClick={() => {
                  audio.playUiClick();
                  onSelectOnScreen();
                }}
                className="hud-btn min-h-[38px] px-2.5 py-1.5 text-[10px] font-mono-hud uppercase tracking-wider shrink-0 cursor-pointer"
              >
                Screen
              </button>
            )}
            {onSelectAllUnits && (
              <button
                type="button"
                onClick={() => {
                  audio.playUiClick();
                  onSelectAllUnits();
                }}
                className="hud-btn min-h-[38px] px-2.5 py-1.5 text-[10px] font-mono-hud uppercase tracking-wider shrink-0 cursor-pointer"
              >
                All
              </button>
            )}
            {snap.selectedCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    onSetOrderMode('move');
                  }}
                  className={`min-h-[38px] px-2.5 py-1.5 text-[10px] uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ${
                    snap.activeOrderMode === 'move' ? 'bg-sky-700/70 border-sky-300 text-white font-bold' : 'hud-btn'
                  }`}
                >
                  <Navigation className="w-3 h-3" />
                  Move
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    onSetOrderMode('attack');
                  }}
                  className={`min-h-[38px] px-2.5 py-1.5 text-[10px] uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ${
                    snap.activeOrderMode === 'attack' ? 'bg-red-800/70 border-red-400 text-white font-bold' : 'hud-btn'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  Attack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    onQuickOrder('defend');
                  }}
                  className="hud-btn min-h-[38px] px-2.5 py-1.5 text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Shield className="w-3 h-3" />
                  Defend
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    onQuickOrder('retreat');
                  }}
                  className="hud-btn min-h-[38px] px-2.5 py-1.5 text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retreat
                </button>
                <button
                  type="button"
                  data-testid="mobile-form-btn"
                  onClick={() => {
                    audio.playUiClick();
                    if (!formationMenuOpen) closeOtherMobilePanels('formation');
                    onToggleFormationMenu();
                  }}
                  className={`min-h-[38px] px-2.5 py-1.5 text-[10px] uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ${
                    formationMenuOpen ? 'bg-amber-600/35 border-amber-400 text-amber-100' : 'hud-btn'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Form
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                audio.playUiClick();
                setMobileMinimapOpen((v) => {
                  const next = !v;
                  if (next) closeOtherMobilePanels('minimap');
                  return next;
                });
              }}
              className={`min-h-[38px] px-2.5 py-1.5 text-[10px] font-mono-hud uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ml-auto ${
                mobileMinimapOpen ? 'bg-sky-700/50 border-sky-400 text-white' : 'hud-btn'
              }`}
            >
              <MapIcon className="w-3 h-3" />
              Map
            </button>
            <button
              type="button"
              onClick={() => {
                audio.playUiClick();
                setMobileUnitPanelOpen((v) => {
                  const next = !v;
                  if (next) closeOtherMobilePanels('unit');
                  return next;
                });
              }}
              className={`min-h-[38px] px-2.5 py-1.5 text-[10px] font-mono-hud uppercase tracking-wider border flex items-center gap-1 shrink-0 cursor-pointer ${
                mobileUnitPanelOpen ? 'bg-amber-700/50 border-amber-400 text-white' : 'hud-btn'
              }`}
            >
              <Users className="w-3 h-3" />
              {snap.selectedCount > 0 ? `Unit (${snap.selectedCount})` : 'Unit/AI'}
            </button>
          </div>
        </div>

        {/* Bottom-left Minimap */}
        <div
          className={`${mobileMinimapOpen ? 'block' : 'hidden'} md:block hud-panel hud-scan-panel hud-scan-vertical ${scanClass} anim-enter-left p-1.5 pointer-events-auto shrink-0 self-start md:self-auto`}
          style={{ animationDelay: '110ms' }}
        >
          <canvas
            ref={minimapRef}
            width={176}
            height={112}
            onMouseDown={handleMinimapMouse}
            onTouchStart={handleMinimapTouch}
            onContextMenu={(e) => e.preventDefault()}
            className="block cursor-crosshair border border-slate-800 touch-none"
            aria-label="Tactical minimap"
          />
          <div className="flex items-center justify-between mt-1 px-0.5 text-[10px] text-slate-400">
            <span>Map</span>
            <span>Groups:</span>
            <div className="flex gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onRecallGroup(n)}
                  className={`w-4 h-4 text-[9px] font-mono-hud cursor-pointer border ${
                    snap.assignedGroups.includes(n)
                      ? 'bg-slate-700 border-slate-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
                  title={`Group ${n} (Ctrl+${n} to assign, Shift+${n} to recall)`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom-center Galaxy-Map-Style Fleet Selection & Command Dock */}
        {(() => {
          const orderedAdmirals = orderBattleAdmirals(snap.battleAdmirals ?? []);
          const mainAdmiralEntry = orderedAdmirals[0] ?? null;
          const secondaryAdmiralEntries = orderedAdmirals.slice(1);
          const mainAdmiralProfile = mainAdmiralEntry
            ? getAdmiralProfile(mainAdmiralEntry.admiralId)
            : getAdmiralProfile(snap.playerAdmiralId);
          const selectedAdmSet = new Set(snap.selectedAdmiralIds ?? []);
          const hasSelection = snap.selectedCount > 0;
          const rosterGroups = hasSelection ? (snap.selectedUnitGroups ?? []) : (snap.activeUnitGroups ?? []);
          const targetPriorityCycle: SubsystemTargetPriority[] = ['balanced', 'engines', 'weapons', 'shields'];
          const nextPriority =
            targetPriorityCycle[(targetPriorityCycle.indexOf(snap.targetPriority) + 1) % targetPriorityCycle.length];
          const cmdUsed = orderedAdmirals.reduce((sum, a) => sum + a.usedPoints, 0);
          const cmdCap = orderedAdmirals.reduce((sum, a) => sum + (a.alive ? a.commandCap : 0), 0);

          return (
            <div
              data-testid="battle-fleet-dock"
              className="hidden md:flex relative flex-col items-center pointer-events-none flex-1 min-w-0 max-w-[740px] mx-auto"
            >
              {formationMenuOpen && (
                <div className="absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 z-30">
                  <FormationPresetMenu
                    open={formationMenuOpen}
                    playerFaction={playerFaction}
                    activeParams={snap.activeFormationParams}
                    selectedCount={snap.selectedCount}
                    onApply={(params) => {
                      onSetFormationPreset(params);
                      onCloseFormationMenu();
                    }}
                    onClose={onCloseFormationMenu}
                  />
                </div>
              )}

              <div
                className={`w-full hud-panel hud-scan-panel ${scanClass} anim-enter-bottom border border-slate-600/90 bg-[#080e19]/95 p-2 shadow-2xl pointer-events-auto`}
                style={{ animationDelay: '90ms' }}
              >
                {/* Header + Sub-tabs + Quick Select / Deselect */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-hud uppercase tracking-wider text-amber-300 flex items-center gap-2 flex-wrap">
                      <span>
                        {hasSelection
                          ? `Fleet · ${snap.selectedCount} Selected`
                          : `Active Fleet · ${snap.playerShipCount} Ships`}
                      </span>
                      {cmdCap > 0 && (
                        <span className="text-sky-300 tabular-nums">
                          Cmd {cmdUsed}/{cmdCap}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {hasSelection && primaryDef
                        ? `${primaryDef.name} · Order: ${(primary?.order ?? 'idle').toUpperCase()}${
                            rosterGroups.length > 1 ? ` · ${rosterGroups.length} Hull Classes` : ''
                          }`
                        : 'Click an Admiral or hull thumbnail to select · Click empty space to clear'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                    {hasSelection && onDeselectAll && (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label="Deselect fleet"
                        data-testid="fleet-dock-clear-btn"
                        title="Clear selection"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          audio.playUiClick();
                          onDeselectAll();
                        }}
                        className="hud-btn p-1 cursor-pointer ml-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Unified Visual Roster Strip (Flagship Admiral -> Secondary Admirals -> Ship Unit Cards) + Orders Row */}
                <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 space-y-1.5">
                    <div className="flex items-end gap-2 overflow-x-auto hud-scroll pb-0.5">
                      {/* Main Fleet Admiral (far left, slightly larger to emphasize flagship authority) */}
                      {mainAdmiralProfile ? (
                        <button
                          type="button"
                          tabIndex={-1}
                          data-testid={`fleet-admiral-card-${mainAdmiralProfile.id}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            audio.playUiClick(600);
                            if (mainAdmiralEntry && onSelectAdmiralForce) {
                              onSelectAdmiralForce(mainAdmiralEntry.admiralId, e.shiftKey, false);
                            }
                          }}
                          onDoubleClick={() => {
                            if (mainAdmiralEntry && onSelectAdmiralForce) {
                              onSelectAdmiralForce(mainAdmiralEntry.admiralId, false, true);
                            }
                          }}
                          title={`Main Admiral: ${mainAdmiralProfile.name} (${mainAdmiralProfile.rankLabel}) — Click to select flagship force, double-click to focus camera`}
                          className={`relative w-[66px] h-[82px] shrink-0 border-2 bg-slate-950 overflow-hidden cursor-pointer group transition-all ${
                            mainAdmiralEntry && !mainAdmiralEntry.alive ? 'opacity-50 grayscale' : ''
                          } ${
                            mainAdmiralEntry && selectedAdmSet.has(mainAdmiralEntry.admiralId)
                              ? 'shadow-[0_0_0_1px_rgba(56,189,248,0.6)] brightness-110'
                              : ''
                          }`}
                          style={{
                            borderColor:
                              mainAdmiralEntry && !mainAdmiralEntry.alive ? '#64748b' : mainAdmiralProfile.accentColor,
                          }}
                        >
                          <img
                            src={mainAdmiralProfile.src}
                            alt={mainAdmiralProfile.name}
                            draggable={false}
                            className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-1 pt-3 pb-0.5 text-center">
                            <div
                              className="text-[7.5px] font-mono-hud font-bold uppercase tracking-widest leading-none"
                              style={{ color: mainAdmiralProfile.accentColor }}
                            >
                              {mainAdmiralEntry && !mainAdmiralEntry.alive ? 'Fallen' : 'Flagship'}
                            </div>
                            <div className="text-[8.5px] font-semibold text-slate-100 truncate leading-tight mt-0.5">
                              {mainAdmiralProfile.name.split(' ').slice(-1)[0]}
                            </div>
                          </div>
                        </button>
                      ) : (
                        <div
                          title="No Admiral attached to this battle force"
                          className="w-[66px] h-[82px] shrink-0 border border-dashed border-slate-600/60 bg-slate-950/60 flex flex-col items-center justify-center gap-1 px-1 text-center"
                        >
                          <Users className="w-4 h-4 text-slate-500" />
                          <span className="text-[8px] font-mono-hud uppercase tracking-wider text-slate-400 leading-tight">
                            No Adm
                          </span>
                        </div>
                      )}

                      {/* Secondary Admirals (slightly smaller than Main Admiral) */}
                      {secondaryAdmiralEntries.map((adm) => {
                        const prof = getAdmiralProfile(adm.admiralId);
                        if (!prof) return null;
                        const isAdmSelected = selectedAdmSet.has(adm.admiralId);
                        return (
                          <button
                            key={adm.admiralId}
                            type="button"
                            tabIndex={-1}
                            data-testid={`fleet-admiral-card-${adm.admiralId}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              audio.playUiClick(600);
                              onSelectAdmiralForce?.(adm.admiralId, e.shiftKey, false);
                            }}
                            onDoubleClick={() => onSelectAdmiralForce?.(adm.admiralId, false, true)}
                            title={`Secondary Admiral: ${prof.name} (${prof.rankLabel}) — Click to select detachment, double-click to focus`}
                            className={`relative w-[48px] h-[60px] shrink-0 border bg-slate-950 overflow-hidden cursor-pointer group transition-all ${
                              !adm.alive ? 'opacity-45 grayscale' : ''
                            } ${
                              isAdmSelected ? 'shadow-[0_0_0_1px_rgba(56,189,248,0.65)] brightness-110' : ''
                            }`}
                            style={{ borderColor: adm.alive ? prof.accentColor : '#64748b' }}
                          >
                            <img
                              src={prof.src}
                              alt={prof.name}
                              draggable={false}
                              className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-0.5 pt-2 pb-0.5 text-center">
                              <div className="text-[7.5px] font-mono-hud text-slate-200 truncate leading-tight">
                                {prof.name.split(' ').slice(-1)[0]}
                              </div>
                            </div>
                          </button>
                        );
                      })}

                      {/* Vertical Hairline Divider between Admirals and Ship Cards */}
                      <div className="self-stretch w-px bg-slate-700/80 my-1 shrink-0" />

                      {/* Ship Unit Thumbnail Cards (Selected hulls, or Active Fleet hulls when 0 selected) */}
                      <div className="flex items-end gap-1.5 min-w-0">
                        {rosterGroups.length > 0 ? (
                          rosterGroups.map((grp) => (
                            <ShipThumbnailCard
                              key={grp.unitId}
                              unitId={grp.unitId}
                              name={grp.name}
                              classLabel={grp.shipClass}
                              count={grp.count}
                              avgHullPct={grp.avgHullPct}
                              accentColor={factionAccent}
                              active={hasSelection}
                              muted={!hasSelection}
                              testId={`fleet-unit-card-${grp.unitId}`}
                              title={
                                hasSelection
                                  ? `${grp.name} (×${grp.count}) · Click to isolate hull type · Shift+Click to toggle`
                                  : `${grp.name} (×${grp.count}) · Click to select all ${grp.name}s`
                              }
                              onClick={(e) => {
                                audio.playUiClick(640);
                                onSelectUnitType?.(grp.unitId, e.shiftKey);
                              }}
                            />
                          ))
                        ) : (
                          <div className="h-[62px] flex items-center px-2 text-[10px] font-mono-hud text-slate-500">
                            No active warships
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Row: Tactical Orders + Formation + Priority Focus + Quick Select */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {hasSelection && (
                        <>
                          <OrderBtn
                            label="Move"
                            hotkey="M"
                            icon={<Navigation className="w-3 h-3" />}
                            active={snap.activeOrderMode === 'move'}
                            onClick={() => onSetOrderMode('move')}
                          />
                          <OrderBtn
                            label="Attack"
                            hotkey="A"
                            icon={<Crosshair className="w-3 h-3" />}
                            active={snap.activeOrderMode === 'attack'}
                            onClick={() => onSetOrderMode('attack')}
                          />
                          <OrderBtn
                            label="Defend"
                            icon={<Shield className="w-3 h-3" />}
                            active={primary?.order === 'defend'}
                            onClick={() => onQuickOrder('defend')}
                          />
                          <OrderBtn
                            label="Retreat"
                            icon={<RotateCcw className="w-3 h-3" />}
                            active={primary?.order === 'retreat'}
                            onClick={() => onQuickOrder('retreat')}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              audio.playUiClick();
                              onToggleFormationMenu();
                            }}
                            title="Open formation presets"
                            className={`px-2 py-1 text-[11px] uppercase tracking-wider flex items-center gap-1 border cursor-pointer whitespace-nowrap transition-colors ${
                              formationMenuOpen
                                ? 'bg-amber-600/35 border-amber-400 text-amber-100 font-semibold'
                                : 'hud-btn'
                            }`}
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span className="capitalize">{snap.activeFormation.replace(/_/g, ' ')}</span>
                          </button>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              audio.playUiClick(620);
                              onSetTargetPriority(nextPriority);
                            }}
                            title="Cycle subsystem targeting priority"
                            className="hud-btn px-2 py-1 text-[10px] font-mono-hud uppercase tracking-wider cursor-pointer whitespace-nowrap"
                          >
                            Focus: <span className="text-amber-300 font-semibold">{snap.targetPriority}</span>
                          </button>
                        </>
                      )}
                      <div className="flex items-center gap-1 ml-auto">
                        {onSelectOnScreen && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              audio.playUiClick(620);
                              onSelectOnScreen();
                            }}
                            className="hud-btn px-2 py-1 text-[10px] font-mono-hud uppercase tracking-wider cursor-pointer"
                            title="Select all warships currently on screen [F]"
                          >
                            Screen [F]
                          </button>
                        )}
                        {onSelectAllUnits && (
                          <button
                            type="button"
                            tabIndex={-1}
                            data-testid="fleet-dock-select-all-btn"
                            onClick={(e) => {
                              e.currentTarget.blur();
                              audio.playUiClick(620);
                              onSelectAllUnits();
                            }}
                            className="hud-btn px-2 py-1 text-[10px] font-mono-hud uppercase tracking-wider cursor-pointer"
                            title="Select entire fleet [G]"
                          >
                            All [G]
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
              </div>
            </div>
          );
        })()}

        {/* Bottom-right Unit Info & Delegation Panel */}
        <div
          className={`${mobileUnitPanelOpen ? 'block' : 'hidden'} md:block hud-panel hud-scan-panel ${scanClass} anim-enter-right w-full md:w-[292px] max-h-[42dvh] ${
            snap.isSkirmishLoadoutBattle && snap.skirmishLoadout && snap.skirmishLoadout.length > 0
              ? 'md:max-h-[calc(100vh-380px)]'
              : 'md:max-h-[calc(100vh-180px)]'
          } overflow-y-auto hud-scroll p-2 md:p-2.5 pointer-events-auto shrink-0 relative`}
          style={{ animationDelay: '120ms' }}
        >
          <button
            type="button"
            aria-label="Close unit telemetry panel"
            onClick={() => setMobileUnitPanelOpen(false)}
            className="md:hidden absolute top-2 right-2 p-1 text-slate-400 hover:text-white bg-slate-900/90 border border-slate-700 cursor-pointer z-10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          {primary && primaryDef ? (
            <div className="space-y-1.5">
              <div className="flex gap-2 items-center">
                <div className="w-[76px] shrink-0 bg-[#070c14] border border-slate-800">
                  <UnitInfoPortrait unitId={primary.unitId} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    {primaryDef.shipClass}
                    {snap.selectedCount > 1 ? ` · +${snap.selectedCount - 1} more` : ''}
                  </div>
                  <div className="text-sm font-bold text-slate-50 truncate">{primaryDef.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{primaryDef.role}</div>
                  <div className="text-[10px] uppercase tracking-wider text-sky-300/90 mt-0.5">
                    Order: {primary.order}
                  </div>
                </div>
              </div>

              {/* Shield / Armor / Hull / Forward Barrier bars */}
              <div className="space-y-1 font-mono-hud text-[11px]">
                {primary.maxShield > 0 && (
                  <StatBar
                    label="SHD"
                    value={primary.shield}
                    max={primary.maxShield}
                    barColor={
                      playerFaction === 'thanaric'
                        ? 'bg-amber-400'
                        : playerFaction === 'xyntaria'
                          ? 'bg-emerald-400'
                          : playerFaction === 'dronos'
                            ? 'bg-orange-400'
                            : playerFaction === 'kurax'
                              ? 'bg-purple-400'
                              : 'bg-sky-400'
                    }
                  />
                )}
                {primary.maxForwardBarrierHp && primary.maxForwardBarrierHp > 0 ? (
                  <StatBar
                    label={primary.forwardBarrierCooldown && primary.forwardBarrierCooldown > 0 ? 'REBT' : 'FWD'}
                    value={primary.forwardBarrierHp ?? 0}
                    max={primary.maxForwardBarrierHp}
                    barColor={
                      primary.forwardBarrierCooldown && primary.forwardBarrierCooldown > 0
                        ? 'bg-slate-600'
                        : 'bg-teal-300'
                    }
                  />
                ) : null}
                <StatBar label="ARM" value={primary.armor} max={primary.maxArmor} barColor="bg-yellow-500" />
                <StatBar label="HUL" value={primary.hull} max={primary.maxHull} barColor="bg-emerald-400" />
              </div>

              {/* Subsystems & Ammo */}
              {!primaryDef.isStarfighter && (
                <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-800/80 text-[10px] font-mono-hud">
                  <div>
                    <span className="text-slate-500 uppercase">Eng </span>
                    <span className={primary.subsystemEngine < 50 ? 'text-red-400 font-semibold' : 'text-slate-200'}>
                      {Math.round(primary.subsystemEngine)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase">Wpn </span>
                    <span className={primary.subsystemWeapon < 50 ? 'text-red-400 font-semibold' : 'text-slate-200'}>
                      {Math.round(primary.subsystemWeapon)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase">Ammo </span>
                    <span className={primary.ammo < 1 ? 'text-red-400 font-semibold' : 'text-cyan-200'}>
                      {Math.floor(primary.ammo)}/{primary.maxAmmo}
                    </span>
                  </div>
                </div>
              )}
              {(primary.subsystemEngine <= 0 || primary.subsystemWeapon <= 0) && (
                <div className="flex gap-2 text-[10px] uppercase tracking-wider font-bold text-red-400">
                  {primary.subsystemEngine <= 0 && <span>Engines Disabled</span>}
                  {primary.subsystemWeapon <= 0 && <span>Weapons Disabled</span>}
                </div>
              )}

              {primary.hasHangars && (
                <div className="text-[11px] flex items-center justify-between gap-2 text-slate-300 border-t border-slate-800/80 pt-1.5 font-mono-hud">
                  <span className="text-slate-400">
                    {primary.activeFighters} active · {primary.dockedFighters}/{primary.maxFighters}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playUiClick();
                        onToggleFighters();
                      }}
                      className="hud-btn px-1.5 py-0.5 text-[9px] uppercase tracking-wider cursor-pointer"
                    >
                      {primary.fightersRecalled ? 'Launch' : 'Recall'}
                    </button>
                    {onToggleFighterRecon && (
                      <button
                        type="button"
                        data-testid="toggle-fighter-recon-btn"
                        onClick={() => {
                          audio.playUiClick(640);
                          onToggleFighterRecon();
                        }}
                        className={`px-1.5 py-0.5 text-[9px] uppercase tracking-wider border cursor-pointer ${
                          primary.reconMode
                            ? 'bg-sky-900/80 border-sky-400 text-sky-100 font-semibold'
                            : 'hud-btn text-slate-300'
                        }`}
                        title="Toggle Wing Doctrine: Patrol Mother Ship vs Recon Mode (detect & report contacts without attacking)"
                      >
                        {primary.reconMode ? 'Recon (No Fire)' : 'Patrol Mother'}
                      </button>
                    )}
                  </div>
                </div>
              )}
              {primaryDef.isStarfighter && onToggleFighterRecon && (
                <div className="flex items-center justify-between border-t border-slate-800/80 pt-1.5 text-[10px] font-mono-hud">
                  <span className="text-slate-400 uppercase tracking-wider">Wing Doctrine</span>
                  <button
                    type="button"
                    data-testid="toggle-fighter-recon-btn"
                    onClick={() => {
                      audio.playUiClick(640);
                      onToggleFighterRecon();
                    }}
                    title="Patrol Mother Ship or enter Recon Mode (detect & report contacts without attacking)"
                    className={`px-2 py-0.5 text-[10px] uppercase tracking-wider border cursor-pointer ${
                      primary.reconMode
                        ? 'bg-sky-900/80 border-sky-400 text-sky-100 font-semibold'
                        : 'hud-btn text-slate-300'
                    }`}
                  >
                    {primary.reconMode ? 'Recon (No Fire)' : 'Patrol Mother'}
                  </button>
                </div>
              )}

              {/* Active Statuses */}
              {(primary.cloaked || primary.marked || primary.slowed || primary.boarded || primary.commandBuffed || primary.inNebula || primary.inAsteroidBelt) && (
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] uppercase tracking-wider border-t border-slate-800/80 pt-1.5">
                  {primary.cloaked && <span className="text-indigo-300">Cloaked</span>}
                  {primary.commandBuffed && <span className="text-amber-300">Command Buff</span>}
                  {primary.inNebula === 'sensor_cloud' && <span className="text-sky-300">Nebula Conceal</span>}
                  {primary.inNebula === 'ion_storm' && <span className="text-purple-300">Ion Storm (-50% Shd)</span>}
                  {primary.inAsteroidBelt && <span className="text-slate-300">Asteroid Cover</span>}
                  {primary.marked && <span className="text-red-400">Marked +25%</span>}
                  {primary.slowed && <span className="text-orange-300">Slowed</span>}
                  {primary.boarded && (
                    <span className="text-red-300 flex items-center gap-0.5">
                      <ShieldAlert className="w-3 h-3" /> Boarded
                    </span>
                  )}
                </div>
              )}

              {/* Compact Weapon & Ability Summary */}
              {primaryDef.abilities.length > 0 && (
                <div className="text-[11px] text-slate-300 border-t border-slate-800/80 pt-1.5 leading-snug">
                  <span className="text-amber-300 font-medium">{primaryDef.abilities[0].name}:</span>{' '}
                  <span className="text-slate-400">{primaryDef.abilities[0].description}</span>
                </div>
              )}
              {primaryDef.hardpoints.length > 0 && (
                <div className="border-t border-slate-800/80 pt-1.5 space-y-1">
                  <div className="flex flex-wrap gap-1">
                    {Array.from(new Set(primaryDef.hardpoints.map((h) => h.weaponId))).map((wid) => {
                      const w = WEAPONS[wid];
                      if (!w) return null;
                      const tag = getWeaponTag(w);
                      return (
                        <span
                          key={wid}
                          title={`${w.name} — DMG ${w.damage}${w.burstCount > 1 ? `×${w.burstCount}` : ''}, RNG ${w.range}`}
                          className={`px-1 py-0.5 text-[9px] font-mono-hud uppercase tracking-wider border ${tag.className}`}
                        >
                          {tag.label}{w.chargeTime ? '⚡' : ''}
                        </span>
                      );
                    })}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {Array.from(new Set(primaryDef.hardpoints.map((h) => WEAPONS[h.weaponId]?.name))).join(' · ')}
                  </div>
                </div>
              )}
              {/* Compact Battle Admiral Sub-Commander Delegation */}
              {snap.battleAdmirals && snap.battleAdmirals.length > 0 && onDelegateSelected && (
                <div className="border-t border-slate-700/80 pt-1.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider text-slate-200 font-semibold">
                    <span>Delegate ({snap.selectedCount})</span>
                    {(snap.selectedDelegatedCount ?? 0) > 0 && onReclaimSelected ? (
                      <button
                        type="button"
                        data-testid="reclaim-delegation-btn"
                        onClick={() => {
                          audio.playUiClick(460);
                          onReclaimSelected();
                        }}
                        className="text-amber-300 hover:text-amber-100 underline cursor-pointer text-[9.5px]"
                      >
                        Reclaim ({snap.selectedDelegatedCount})
                      </button>
                    ) : snap.battleAdmirals.filter((a) => a.alive).length > 1 ? (
                      <span className="text-[9px] text-cyan-300/80 font-normal">Auto-Overflow</span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {snap.battleAdmirals.map((adm) => {
                      const pct = Math.min(100, Math.round((adm.usedPoints / Math.max(1, adm.commandCap)) * 100));
                      const hasOverflow = snap.battleAdmirals!.filter((a) => a.alive).length > 1;
                      return (
                        <button
                          key={adm.admiralId}
                          type="button"
                          disabled={!adm.alive}
                          data-testid={`delegate-to-${adm.admiralId}`}
                          onClick={() => {
                            if (!adm.alive) return;
                            audio.playOrderConfirm();
                            onDelegateSelected(adm.admiralId);
                          }}
                          title={
                            adm.alive
                              ? `Delegate selected ships to ${adm.name} (${adm.rankLabel}) — ${adm.usedPoints}/${adm.commandCap} command pts${hasOverflow ? ' (excess points overflow to other Admirals)' : ''}`
                              : `${adm.name} command ship lost`
                          }
                          className={`group px-2 py-1 text-left font-mono-hud border bg-slate-900/90 text-slate-100 transition-colors space-y-0.5 ${
                            adm.alive ? 'hover:bg-slate-800/95 cursor-pointer' : 'opacity-45 cursor-not-allowed'
                          }`}
                          style={{ borderColor: adm.accentColor }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold truncate">{adm.name.split(' ').pop()}</span>
                            <span className="text-[9px] text-slate-300 shrink-0 font-semibold">
                              {adm.usedPoints}/{adm.commandCap}
                            </span>
                          </div>
                          <div className="text-[8px] uppercase tracking-wider text-slate-400 truncate">
                            {adm.alive ? adm.rankLabel : 'Fallen'}
                          </div>
                          <div className="h-1 w-full bg-slate-950 overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: adm.accentColor }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-5 text-center text-xs text-slate-500">
              Select a warship or drag a fleet to view telemetry and issue orders.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function OrderBtn({
  label,
  hotkey,
  icon,
  active,
  onClick,
}: {
  label: string;
  hotkey?: string;
  icon?: React.ReactNode;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        audio.playUiClick();
        onClick();
      }}
      className={`px-2 py-1 text-[11px] uppercase tracking-wider flex items-center gap-1 border cursor-pointer whitespace-nowrap transition-colors ${
        active
          ? 'bg-sky-900/70 border-sky-400 text-sky-100 font-semibold'
          : 'hud-btn'
      }`}
    >
      {icon}
      <span>{label}</span>
      {hotkey && <span className="text-[10px] text-slate-400 font-mono-hud">[{hotkey}]</span>}
    </button>
  );
}

function StatBar({
  label,
  value,
  max,
  barColor,
}: {
  label: string;
  value: number;
  max: number;
  barColor: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <span className="w-7 text-[10px] text-slate-400">{label}</span>
      <div className="flex-1 h-1.5 bg-slate-900 border border-slate-800 overflow-hidden">
        <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right text-[10px] text-slate-300">{Math.round(value)}</span>
    </div>
  );
}
