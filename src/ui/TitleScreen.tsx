import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Compass,
  Crosshair,
  Globe,
  HardDrive,
  Layers,
  Lock,
  LogOut,
  Play,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import type { Difficulty, FactionId } from '../data/types';
import { FACTIONS } from '../data/factions';
import {
  createDefaultMultiSkirmishConfig,
  resizeMultiSkirmishConfig,
  resolveSkirmishMode,
  type MultiSkirmishConfig,
} from '../data/skirmishPresets';
import { SkirmishSetupView } from './SkirmishSetupModal';
import { MainMenuBackdrop3D } from '../render3d/MainMenuBackdrop3D';
import { audio } from '../engine/audio';
import {
  type CampaignSlotIndex,
  type CampaignSlotSummary,
} from '../engine/campaign';
import { SaveSlotsModal } from './SaveSlotsModal';

type MenuStage = 'home' | 'conquest_system' | 'conquest_faction' | 'skirmish_setup';

interface TitleScreenProps {
  faction: FactionId;
  difficulty: Difficulty;
  hasSave: boolean;
  saveSlots: CampaignSlotSummary[];
  activeSlot: CampaignSlotIndex;
  settingsOpen?: boolean;
  devModeEnabled?: boolean;
  onSubmenuActiveChange?: (active: boolean) => void;
  onFactionChange: (f: FactionId) => void;
  onDifficultyChange: (d: Difficulty) => void;
  onStartSkirmish: (
    faction: FactionId,
    difficulty: Difficulty,
    config: MultiSkirmishConfig,
  ) => void;
  onStartCampaign: (faction: FactionId, difficulty: Difficulty, slot?: CampaignSlotIndex) => void;
  onContinueCampaign: (slot?: CampaignSlotIndex) => void;
  onDeleteCampaignSlot: (slot: CampaignSlotIndex) => void;
  onOpenGallery?: () => void;
  onOpenCodex: () => void;
  onOpenAdmirals?: () => void;
  onOpenSettings: () => void;
}

const POSTER_CAST: Record<
  FactionId,
  {
    primary: { src: string; name: string; title: string };
    leftFlank: { src: string; name: string };
    rightFlank: { src: string; name: string };
    watermark: string;
    eyebrow: string;
    headline: string;
    subline: string;
    traits: string[];
  }
> = {
  thanaric: {
    primary: {
      src: '/assets/portraits/thanaric/command_0.jpg',
      name: 'Dieter Xeraphen Era — Thanaric High Command',
      title: 'Imperial Dynasty',
    },
    leftFlank: { src: '/assets/portraits/thanaric/gov_0.jpg', name: 'Imperial Court' },
    rightFlank: { src: '/assets/portraits/thanaric/pilot_0.jpg', name: 'Imperial Starfighter Corps' },
    watermark: 'IMPERIUM',
    eyebrow: 'Monarchy · Heavy Ironclads',
    headline: 'Thanaric Empire',
    subline:
      'An ancient monarchy under Emperor Dieter Xeraphen. Fields heavily armored ironclad dreadnoughts and siege artillery—slow, but devastating head-on.',
    traits: ['Heavy Armor', 'Shields', 'Artillery'],
  },
  vanati: {
    primary: {
      src: '/assets/portraits/vanati/command_0.jpg',
      name: 'Vanati Directorate Fleet Command',
      title: 'Daeseol Group',
    },
    leftFlank: { src: '/assets/portraits/vanati/gov_0.jpg', name: 'Directorate Executive Board' },
    rightFlank: { src: '/assets/portraits/vanati/pilot_0.jpg', name: 'Directorate Wing Pilot' },
    watermark: 'VANATI',
    eyebrow: 'Oligarchy · Carrier Warfare',
    headline: 'Vanati Directorate',
    subline:
      'A megacorporate regime led by Chairman Choi Taegyu. Excels at automated shipyards, massive starfighter carrier swarms, and precision stealth strikes.',
    traits: ['Carriers', 'Fast Yards', 'Stealth'],
  },
  xyntaria: {
    primary: {
      src: '/assets/portraits/xyntaria/gov_0.jpg',
      name: 'President Alexander Renaud',
      title: 'Supreme Federation Leader',
    },
    leftFlank: { src: '/assets/portraits/xyntaria/command_0.jpg', name: 'High Marshal Marcus Vale' },
    rightFlank: { src: '/assets/portraits/xyntaria/pilot_0.jpg', name: 'Federation Strike Pilot' },
    watermark: 'FEDERATION',
    eyebrow: 'Republic · Combined Arms',
    headline: 'Xyntaria Federation',
    subline:
      'A democratic republic of Old World survivors under President Alexander Renaud. Commands balanced, neural-linked fleets built for adaptable warfare.',
    traits: ['Balanced', 'Neural Link', 'Shields'],
  },
  dronos: {
    primary: {
      src: '/assets/portraits/dronos/unit_01.jpg',
      name: 'PROPHET PR-1-M3',
      title: 'Foundry-01',
    },
    leftFlank: { src: '/assets/portraits/dronos/unit_02.jpg', name: 'EWR-876' },
    rightFlank: { src: '/assets/portraits/dronos/unit_03.jpg', name: 'CLI-89' },
    watermark: 'CRUSADE',
    eyebrow: 'Machine Crusade · Attrition',
    headline: 'Dronos Crusaders',
    subline:
      'Awakened labor machines unified by PROPHET PR-1-M3. Overwhelms rivals with cheap, fast-forged industrial hulls and relentless long-range railguns.',
    traits: ['Fast Build', 'Swarms', 'Ranged'],
  },
  kurax: {
    primary: {
      src: '/assets/portraits/kurax/brood_seer.jpg',
      name: 'Qel’zabbath',
      title: 'Brood-Seer Conclave',
    },
    leftFlank: { src: '/assets/portraits/kurax/warden_0.jpg', name: 'Brontoth' },
    rightFlank: { src: '/assets/portraits/kurax/skitter_0.jpg', name: 'Slagwump' },
    watermark: 'HORDE',
    eyebrow: 'Bio-Swarm · Rift-Born',
    headline: 'Kurax Horde',
    subline:
      'An extragalactic brood emerging from a far-edge wormhole beyond Erebus. Grows living carapace vessels from bio-slag and overwhelms corridors through rift breaches.',
    traits: ['Bio-Hulls', 'Bio-Slag', 'Rift'],
  },
};

const ALL_PORTRAIT_SRCS: string[] = (['thanaric', 'xyntaria', 'vanati', 'dronos', 'kurax'] as FactionId[]).flatMap(
  (fid) => [
    POSTER_CAST[fid].primary.src,
    POSTER_CAST[fid].leftFlank.src,
    POSTER_CAST[fid].rightFlank.src,
  ],
);

let portraitsPreloaded = false;
function preloadPosterPortraits() {
  if (portraitsPreloaded || typeof window === 'undefined') return;
  portraitsPreloaded = true;
  for (const src of ALL_PORTRAIT_SRCS) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    img.decode?.().catch(() => {});
  }
}

export function TitleScreen({
  faction,
  difficulty,
  hasSave,
  saveSlots,
  activeSlot,
  settingsOpen = false,
  devModeEnabled = false,
  onSubmenuActiveChange,
  onFactionChange,
  onDifficultyChange,
  onStartSkirmish,
  onStartCampaign,
  onContinueCampaign,
  onDeleteCampaignSlot,
  onOpenGallery,
  onOpenCodex,
  onOpenAdmirals,
  onOpenSettings,
}: TitleScreenProps) {
  const [stage, setStage] = useState<MenuStage>('home');
  const [hoveredSide, setHoveredSide] = useState<FactionId | null>(null);
  const [hoveredSystem, setHoveredSystem] = useState<'erebus' | 'gautalos' | 'unknown' | null>(null);
  const [exitConfirm, setExitConfirm] = useState(false);
  const [exited, setExited] = useState(false);
  const [saveSlotsOpen, setSaveSlotsOpen] = useState(false);
  const [selectedNewSlot, setSelectedNewSlot] = useState<CampaignSlotIndex>(() => {
    const empty = saveSlots.find((s) => s.empty);
    return empty ? empty.slot : activeSlot;
  });
  const [overwritePendingFaction, setOverwritePendingFaction] = useState<FactionId | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [skirmishConfig, setSkirmishConfig] = useState<MultiSkirmishConfig>(() =>
    createDefaultMultiSkirmishConfig(faction, 1),
  );
  const occupiedSlotCount = saveSlots.filter((s) => !s.empty).length;

  // Preload & decode all 9 faction portraits while on the title screen
  useEffect(() => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(preloadPosterPortraits, { timeout: 600 });
      return () => w.cancelIdleCallback?.(id);
    }
    const tid = window.setTimeout(preloadPosterPortraits, 150);
    return () => window.clearTimeout(tid);
  }, []);

  // Suspend the hidden 3D demo battlefield whenever a full-screen sub-menu covers it
  useEffect(() => {
    onSubmenuActiveChange?.(stage !== 'home' || exited);
  }, [stage, exited, onSubmenuActiveChange]);

  useEffect(() => {
    return () => {
      onSubmenuActiveChange?.(false);
    };
  }, [onSubmenuActiveChange]);

  // Clear hover flags cleanly whenever changing stages
  useEffect(() => {
    setHoveredSide(null);
    setHoveredSystem(null);
  }, [stage]);

  useEffect(() => {
    if (settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exitConfirm) {
          e.preventDefault();
          setExitConfirm(false);
        } else if (exited) {
          e.preventDefault();
          setExited(false);
        } else if (stage === 'conquest_faction') {
          e.preventDefault();
          audio.playUiClick();
          setStage('conquest_system');
        } else if (stage === 'conquest_system') {
          e.preventDefault();
          audio.playUiClick();
          setStage('home');
        }
        return;
      }

      if (stage === 'home' && !exitConfirm && !exited && (e.code === 'Enter' || e.code === 'Space')) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'INPUT')) {
          return;
        }
        e.preventDefault();
        audio.unlock();
        audio.playOrderConfirm();
        setStage('conquest_system');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, exitConfirm, exited, stage]);

  const handleEnterConquestFaction = (chosen: FactionId) => {
    audio.unlock();
    const targetSummary = saveSlots[selectedNewSlot];
    if (targetSummary && !targetSummary.empty) {
      audio.playUiClick(420);
      setOverwritePendingFaction(chosen);
      return;
    }
    audio.playOrderConfirm();
    onFactionChange(chosen);
    onStartCampaign(chosen, difficulty, selectedNewSlot);
  };

  if (exited) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04070e] text-slate-200 p-6 text-center">
        <div className="max-w-sm space-y-4">
          <div className="text-xs font-mono-hud uppercase tracking-[0.26em] text-slate-500">
            Session Ended
          </div>
          <h1 className="text-2xl font-black uppercase tracking-[0.14em] text-slate-100">
            Erebus Conflict
          </h1>
          <p className="text-sm text-slate-400">
            All fleet transmissions suspended. You may safely close this tab or return to command below.
          </p>
          <button
            type="button"
            onClick={() => setExited(false)}
            className="hud-btn px-6 py-2.5 text-xs font-bold uppercase tracking-[0.18em] cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'skirmish_setup') {
    return (
      <SkirmishSetupView
        playerFaction={faction}
        difficulty={difficulty}
        config={skirmishConfig}
        devModeEnabled={devModeEnabled}
        onPlayerFactionChange={(nextFac) => {
          onFactionChange(nextFac);
          setSkirmishConfig((prev) => {
            const curMode = resolveSkirmishMode(prev);
            const curEnemy = prev.enemies[0]?.faction;
            const nextEnemy = curEnemy && curEnemy !== nextFac ? curEnemy : undefined;
            const teamSize = curMode === '2v2' ? 2 : 1;
            const fresh = createDefaultMultiSkirmishConfig(nextFac, teamSize, undefined, undefined, nextEnemy);
            return resizeMultiSkirmishConfig(
              { ...fresh, startingCredits: prev.startingCredits, captureZonesEnabled: prev.captureZonesEnabled },
              teamSize,
              nextFac,
              nextEnemy,
              undefined,
              curMode,
            );
          });
        }}
        onDifficultyChange={onDifficultyChange}
        onConfigChange={setSkirmishConfig}
        onLaunch={() => onStartSkirmish(faction, difficulty, skirmishConfig)}
        onBack={() => {
          audio.playUiClick();
          setStage('home');
        }}
      />
    );
  }

  // ============================================================================
  // STAGE 1.5: GALACTIC CONQUEST — 3 SOLAR SYSTEM SELECTOR (compositor-only, zero reflow)
  // ============================================================================
  if (stage === 'conquest_system') {
    const systems: Array<{
      id: 'erebus' | 'gautalos' | 'unknown';
      name: string;
      eyebrow: string;
      subline: string;
      meta: string;
      status: string;
      playable: boolean;
      radial: string;
      hoverGlow: string;
      orbColor: string;
      ringColor: string;
      accentClass: string;
      statusClass: string;
      focusRing: string;
    }> = [
      {
        id: 'erebus',
        name: 'Erebus Solar System',
        eyebrow: 'Active Theater',
        subline: 'Forty-eight contested worlds across the Obsidian Rift. Four rival powers vie for industrial control.',
        meta: '48 Sectors · 4 Factions · Playable Now',
        status: 'Active War',
        playable: true,
        radial: 'radial-gradient(ellipse at 50% 34%, rgba(217,119,6,0.28) 0%, rgba(14,58,92,0.5) 48%, #050810 92%)',
        hoverGlow: 'radial-gradient(ellipse at 50% 34%, rgba(245,158,11,0.34) 0%, transparent 66%)',
        orbColor: 'radial-gradient(circle at 35% 32%, #fde68a 0%, #f59e0b 32%, #b45309 70%, #1e1005 100%)',
        ringColor: 'rgba(251,191,36,0.52)',
        accentClass: 'text-amber-300',
        statusClass: 'text-amber-200',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300/80',
      },
      {
        id: 'gautalos',
        name: 'Gautalos Solar System',
        eyebrow: 'Outer Frontier',
        subline: 'Resource-rich binary expanse slated for future expansion. New factions and theaters are being charted.',
        meta: 'Binary Star · Locked Theater · Coming Soon',
        status: 'Coming Soon',
        playable: false,
        radial: 'radial-gradient(ellipse at 50% 34%, rgba(56,189,248,0.18) 0%, rgba(15,35,62,0.48) 50%, #04070e 92%)',
        hoverGlow: 'radial-gradient(ellipse at 50% 34%, rgba(56,189,248,0.2) 0%, transparent 64%)',
        orbColor: 'radial-gradient(circle at 35% 32%, #bae6fd 0%, #38bdf8 34%, #0c4a6e 72%, #041321 100%)',
        ringColor: 'rgba(56,189,248,0.36)',
        accentClass: 'text-sky-300',
        statusClass: 'text-sky-200/80',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300/60',
      },
      {
        id: 'unknown',
        name: 'Unknown Solar System',
        eyebrow: 'Deep Space',
        subline: 'Navigational beacons cease beyond the rift threshold. No reconnaissance data available yet.',
        meta: 'No Telemetry · Uncharted',
        status: 'Locked',
        playable: false,
        radial: 'radial-gradient(ellipse at 50% 34%, rgba(139,92,246,0.18) 0%, rgba(28,18,48,0.46) 50%, #04050b 92%)',
        hoverGlow: 'radial-gradient(ellipse at 50% 34%, rgba(167,139,250,0.2) 0%, transparent 64%)',
        orbColor: 'radial-gradient(circle at 35% 32%, #cbd5e1 0%, #475569 32%, #1e1b4b 72%, #05050a 100%)',
        ringColor: 'rgba(167,139,250,0.28)',
        accentClass: 'text-violet-300',
        statusClass: 'text-violet-200/75',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-300/60',
      },
    ];

    return (
      <div className="fixed inset-0 z-30 flex flex-col bg-[#04070d] overflow-hidden">
        <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden hud-scroll pt-16 pb-6 md:pt-0 md:pb-0">
          {systems.map((sys, idx) => {
            const isHovered = hoveredSystem === sys.id;
            const otherHovered = hoveredSystem !== null && hoveredSystem !== sys.id;
            return (
              <div
                key={sys.id}
                role="button"
                tabIndex={sys.playable ? 0 : -1}
                aria-disabled={!sys.playable}
                data-testid={`select-system-${sys.id}`}
                onMouseEnter={() => setHoveredSystem(sys.id)}
                onMouseLeave={() => setHoveredSystem(null)}
                onClick={() => {
                  if (!sys.playable) {
                    audio.playUiClick(300);
                    return;
                  }
                  preloadPosterPortraits();
                  audio.unlock();
                  audio.playOrderConfirm();
                  setStage('conquest_faction');
                }}
                onKeyDown={(e) => {
                  if (!sys.playable) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    preloadPosterPortraits();
                    audio.unlock();
                    audio.playOrderConfirm();
                    setStage('conquest_faction');
                  }
                }}
                className={`relative shrink-0 md:shrink md:flex-1 md:basis-0 md:h-full min-w-0 overflow-hidden select-none focus:outline-none ${sys.focusRing} ${
                  idx > 0 ? 'border-t md:border-t-0 md:border-l border-slate-800/80' : ''
                } ${sys.playable ? 'cursor-pointer' : 'cursor-not-allowed'}`}
              >
                {/* Static Backdrop */}
                <div className="absolute inset-0" style={{ background: sys.radial }} />

                {/* Hover Spotlight — GPU opacity only */}
                <div
                  className="pointer-events-none absolute inset-0 transition-opacity duration-200 ease-out"
                  style={{
                    background: sys.hoverGlow,
                    opacity: isHovered ? 1 : 0,
                  }}
                />

                {/* Subtle Grid Texture */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-15"
                  style={{
                    backgroundImage:
                      'linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px)',
                    backgroundSize: '48px 48px',
                  }}
                />

                {/* Content wrapper dimmed via compositor opacity when a sibling is focused/hovered */}
                <div
                  className="relative h-full w-full flex flex-col justify-between transition-opacity duration-200 ease-out"
                  style={{
                    opacity: sys.playable ? (otherHovered ? 0.72 : 1) : isHovered ? 0.85 : 0.62,
                  }}
                >
                  {/* Stylized Solar System Orbital Emblem — GPU transform only */}
                  <div className="pointer-events-none flex-1 flex items-center justify-center pt-12 md:pt-16 pb-4">
                    <div
                      className="relative w-48 h-48 sm:w-56 sm:h-56 xl:w-64 xl:h-64 flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                      style={{
                        transform: isHovered ? 'scale3d(1.06, 1.06, 1)' : 'scale3d(1, 1, 1)',
                      }}
                    >
                      <div
                        className="absolute inset-0 rounded-full border border-dashed"
                        style={{ borderColor: sys.ringColor }}
                      />
                      <div
                        className="absolute inset-6 rounded-full border"
                        style={{ borderColor: sys.ringColor, opacity: 0.7 }}
                      />
                      <div
                        className="absolute inset-12 rounded-full border"
                        style={{ borderColor: sys.ringColor, opacity: 0.45 }}
                      />
                      <div
                        className="w-20 h-20 rounded-full"
                        style={{ background: sys.orbColor }}
                      />
                      <div className="absolute top-3 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-slate-200/80" />
                      <div className="absolute bottom-8 right-6 w-2 h-2 rounded-full bg-slate-300/70" />
                      {sys.id === 'unknown' && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-4xl font-mono-hud font-black text-slate-100/80">?</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clean Info & CTA with Bottom Scrim */}
                  <div
                    className="relative flex flex-col items-center text-center px-6 pb-8 md:pb-12 pt-8 z-10"
                    style={{
                      background:
                        'linear-gradient(180deg, transparent 0%, rgba(5,8,15,0.82) 32%, rgba(5,8,15,0.96) 100%)',
                    }}
                  >
                    <div className={`text-[11px] font-mono-hud tracking-[0.14em] mb-1.5 flex items-center gap-1.5 ${sys.statusClass}`}>
                      {sys.playable ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{sys.status}</span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span className={sys.accentClass}>{sys.eyebrow}</span>
                    </div>
                    <h2 className="text-2xl sm:text-[26px] font-bold tracking-[0.03em] text-slate-50 leading-tight">
                      {sys.name}
                    </h2>
                    <p className="mt-2 text-xs sm:text-[13px] text-slate-300/90 max-w-xs leading-relaxed">
                      {sys.subline}
                    </p>
                    <div className="mt-3 text-[11px] font-mono-hud text-slate-400">
                      {sys.meta}
                    </div>
                    {sys.playable ? (
                      <div
                        className="mt-5 px-5 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-[0.14em] flex items-center gap-2 hud-btn-primary-thanaric whitespace-nowrap transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        style={{
                          transform: isHovered ? 'translateY(-1px) scale3d(1.03, 1.03, 1)' : 'none',
                        }}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Enter Erebus Theater
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="mt-5 px-5 py-2.5 min-h-[44px] text-xs font-medium tracking-[0.06em] flex items-center gap-2 border border-slate-700/80 bg-slate-900/70 text-slate-400 whitespace-nowrap">
                        <Lock className="w-3.5 h-3.5" />
                        {sys.id === 'gautalos' ? 'Sector Locked — Coming Soon' : 'No Data Available'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Top Header Overlay */}
        <div className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#04070d]/95 via-[#04070d]/65 to-transparent pointer-events-none">
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              setStage('home');
            }}
            className="pointer-events-auto hud-btn min-h-[40px] px-3.5 py-2 text-xs font-medium uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <div className="text-center">
            <div className="text-[11px] font-mono-hud tracking-[0.18em] text-slate-400">
              Galactic Conquest
            </div>
            <h1 className="text-sm sm:text-lg font-bold tracking-[0.08em] text-slate-50">
              Select Solar System
            </h1>
          </div>

          <div className="w-16 sm:w-[82px]" />
        </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 2: SEAMLESS BACKDROP FACTION SELECT
  // ============================================================================
  if (stage === 'conquest_faction') {
    const FACTION_META: Record<
      FactionId,
      {
        origin: string;
        baseBg: string;
        halo: string;
        hoverGlow: string;
        tintHex: string;
        edgeHex: string;
        accentText: string;
        dividerGlow: string;
        focusRing: string;
        ctaClass: string;
      }
    > = {
      thanaric: {
        origin: 'House Xeraphen · Foinix',
        baseBg:
          'linear-gradient(180deg, #1b0909 0%, #2f0e0d 34%, #180708 62%, #070407 100%)',
        halo: 'radial-gradient(ellipse 90% 62% at 50% 30%, rgba(201,59,46,0.52) 0%, rgba(112,24,20,0.28) 46%, transparent 78%)',
        hoverGlow:
          'radial-gradient(ellipse 88% 58% at 50% 30%, rgba(245,158,66,0.30) 0%, rgba(201,59,46,0.22) 45%, transparent 78%)',
        tintHex: '#7f1d1d',
        edgeHex: '#070407',
        accentText: 'text-amber-300',
        dividerGlow: 'linear-gradient(180deg, transparent 0%, rgba(228,180,79,0.55) 35%, rgba(201,59,46,0.3) 72%, transparent 100%)',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300/80',
        ctaClass: 'hud-btn-primary-thanaric',
      },
      xyntaria: {
        origin: 'Great Exodus · Eudora',
        baseBg:
          'linear-gradient(180deg, #061810 0%, #0b2d1f 34%, #061710 62%, #040907 100%)',
        halo: 'radial-gradient(ellipse 90% 62% at 50% 30%, rgba(22,163,74,0.46) 0%, rgba(10,74,47,0.26) 46%, transparent 78%)',
        hoverGlow:
          'radial-gradient(ellipse 88% 58% at 50% 30%, rgba(52,211,153,0.30) 0%, rgba(16,120,76,0.20) 45%, transparent 78%)',
        tintHex: '#065f46',
        edgeHex: '#040907',
        accentText: 'text-emerald-300',
        dividerGlow: 'linear-gradient(180deg, transparent 0%, rgba(52,211,153,0.55) 35%, rgba(16,185,129,0.25) 72%, transparent 100%)',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-300/80',
        ctaClass: 'hud-btn-primary-xyntaria',
      },
      vanati: {
        origin: 'Daeseol Group · Sintra Nova',
        baseBg:
          'linear-gradient(180deg, #061322 0%, #0b2744 34%, #061423 62%, #04070e 100%)',
        halo: 'radial-gradient(ellipse 90% 62% at 50% 30%, rgba(56,189,248,0.46) 0%, rgba(12,64,110,0.28) 46%, transparent 78%)',
        hoverGlow:
          'radial-gradient(ellipse 88% 58% at 50% 30%, rgba(125,211,252,0.30) 0%, rgba(14,116,184,0.22) 45%, transparent 78%)',
        tintHex: '#075985',
        edgeHex: '#04070e',
        accentText: 'text-sky-300',
        dividerGlow: 'linear-gradient(180deg, transparent 0%, rgba(125,211,252,0.55) 35%, rgba(56,189,248,0.25) 72%, transparent 100%)',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300/80',
        ctaClass: 'hud-btn-primary-vanati',
      },
      dronos: {
        origin: 'Asset-001 · Foundry-01',
        baseBg:
          'linear-gradient(180deg, #1b0d06 0%, #34180a 34%, #180b06 62%, #080504 100%)',
        halo: 'radial-gradient(ellipse 90% 62% at 50% 30%, rgba(234,108,36,0.48) 0%, rgba(114,42,14,0.28) 46%, transparent 78%)',
        hoverGlow:
          'radial-gradient(ellipse 88% 58% at 50% 30%, rgba(251,146,60,0.32) 0%, rgba(194,65,12,0.22) 45%, transparent 78%)',
        tintHex: '#9a3412',
        edgeHex: '#080504',
        accentText: 'text-orange-300',
        dividerGlow: 'linear-gradient(180deg, transparent 0%, rgba(251,146,60,0.55) 35%, rgba(234,108,36,0.28) 72%, transparent 100%)',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-300/80',
        ctaClass: 'hud-btn-primary-dronos',
      },
      kurax: {
        origin: 'Rift-Born · Kurax Rift',
        baseBg:
          'linear-gradient(180deg, #14081d 0%, #2a0f40 34%, #14071d 62%, #06030a 100%)',
        halo: 'radial-gradient(ellipse 90% 62% at 50% 30%, rgba(168,85,247,0.50) 0%, rgba(88,28,135,0.28) 46%, transparent 78%)',
        hoverGlow:
          'radial-gradient(ellipse 88% 58% at 50% 30%, rgba(192,132,252,0.32) 0%, rgba(126,34,206,0.24) 45%, transparent 78%)',
        tintHex: '#6b21a8',
        edgeHex: '#06030a',
        accentText: 'text-purple-300',
        dividerGlow: 'linear-gradient(180deg, transparent 0%, rgba(192,132,252,0.55) 35%, rgba(147,51,234,0.28) 72%, transparent 100%)',
        focusRing: 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-300/80',
        ctaClass: 'hud-btn-primary-kurax',
      },
    };

    const renderPortraitImg = (src: string, alt: string, fallbackBg: string, imgClass = 'object-cover object-[50%_18%]') => {
      if (failedImages[src]) {
        return <div className="w-full h-full" style={{ background: fallbackBg }} aria-label={alt} />;
      }
      return (
        <img
          src={src}
          alt={alt}
          className={`w-full h-full ${imgClass}`}
          decoding="sync"
          loading="eager"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailedImages((prev) => ({ ...prev, [src]: true }))}
        />
      );
    };

    const renderPosterSide = (side: FactionId, idx: number) => {
      const cast = POSTER_CAST[side];
      const meta = FACTION_META[side];
      const isHovered = hoveredSide === side;
      const otherHovered = hoveredSide !== null && hoveredSide !== side;

      // Multi-stop edge feather masks so portraits dissolve seamlessly into the backdrop with zero visible box edges
      const heroMask =
        'radial-gradient(ellipse 78% 72% at 50% 38%, rgba(0,0,0,1) 36%, rgba(0,0,0,0.82) 56%, rgba(0,0,0,0.28) 78%, rgba(0,0,0,0) 98%)';
      const flankMask =
        'radial-gradient(ellipse 68% 68% at 50% 42%, rgba(0,0,0,0.92) 22%, rgba(0,0,0,0.45) 56%, rgba(0,0,0,0) 92%)';

      return (
        <div
          key={side}
          role="button"
          tabIndex={0}
          data-testid={`select-faction-${side}`}
          onMouseEnter={() => setHoveredSide(side)}
          onMouseLeave={() => setHoveredSide(null)}
          onClick={() => handleEnterConquestFaction(side)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleEnterConquestFaction(side);
            }
          }}
          className={`group relative shrink-0 md:shrink md:flex-1 md:basis-0 md:h-full min-h-[380px] md:min-h-0 min-w-0 overflow-hidden cursor-pointer select-none focus:outline-none ${meta.focusRing}`}
        >
          {/* Base Atmospheric Column Gradient */}
          <div className="absolute inset-0" style={{ background: meta.baseBg }} />

          {/* Ambient Radial Halo behind the Commander */}
          <div className="pointer-events-none absolute inset-0" style={{ background: meta.halo }} />

          {/* Hover Spotlight */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
            style={{
              background: meta.hoverGlow,
              opacity: isHovered ? 1 : 0,
            }}
          />

          {/* Subtle Top Accent Rule */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] z-20 transition-opacity duration-300"
            style={{
              background: meta.dividerGlow.replace('180deg', '90deg'),
              opacity: isHovered ? 0.95 : 0.25,
            }}
          />

          {/* Vertical Hairline Divider between columns */}
          {idx > 0 && (
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px md:inset-x-auto md:inset-y-0 md:left-0 md:w-px md:h-auto z-20"
              style={{
                background: 'linear-gradient(180deg, rgba(148,163,184,0.06) 0%, rgba(148,163,184,0.28) 38%, rgba(148,163,184,0.16) 76%, rgba(148,163,184,0.04) 100%)',
              }}
            />
          )}

          {/* Subtle Grid Texture strictly behind portraits */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(226,232,240,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(226,232,240,0.35) 1px, transparent 1px)',
              backgroundSize: '44px 44px',
            }}
          />

          {/* Column Content & Seamless Portrait Layer */}
          <div
            className="relative h-full w-full flex flex-col justify-end transition-opacity duration-250 ease-out"
            style={{ opacity: otherHovered ? 0.56 : 1 }}
          >
            {/* Full-Bleed Atmospheric Portrait Composition */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[66%] md:h-[70%] overflow-hidden">
              <div
                className="relative w-full h-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{
                  transform: isHovered ? 'scale3d(1.045, 1.045, 1)' : 'scale3d(1, 1, 1)',
                }}
              >
                {/* Ghosted Left Flank Silhouette — deeply feathered into backdrop */}
                <div
                  className="absolute top-[20%] -left-[8%] w-[52%] h-[62%] transition-opacity duration-300"
                  style={{
                    opacity: isHovered ? 0.34 : 0.22,
                    WebkitMaskImage: flankMask,
                    maskImage: flankMask,
                    filter: 'saturate(0.42) contrast(1.08) brightness(0.76)',
                  }}
                >
                  {renderPortraitImg(cast.leftFlank.src, cast.leftFlank.name, meta.baseBg)}
                </div>

                {/* Ghosted Right Flank Silhouette — deeply feathered into backdrop */}
                <div
                  className="absolute top-[20%] -right-[8%] w-[52%] h-[62%] transition-opacity duration-300"
                  style={{
                    opacity: isHovered ? 0.34 : 0.22,
                    WebkitMaskImage: flankMask,
                    maskImage: flankMask,
                    filter: 'saturate(0.42) contrast(1.08) brightness(0.76)',
                  }}
                >
                  {renderPortraitImg(cast.rightFlank.src, cast.rightFlank.name, meta.baseBg)}
                </div>

                {/* Primary Commander Portrait — seamlessly merged with atmospheric backdrop */}
                <div
                  className="absolute inset-x-0 top-[10%] md:top-[12%] mx-auto w-[92%] max-w-[330px] xl:max-w-[370px] h-[88%]"
                  style={{
                    WebkitMaskImage: heroMask,
                    maskImage: heroMask,
                    filter: isHovered
                      ? 'saturate(1.02) contrast(1.07) brightness(1.0)'
                      : 'saturate(0.9) contrast(1.06) brightness(0.9)',
                    transition: 'filter 300ms ease-out',
                  }}
                >
                  {renderPortraitImg(cast.primary.src, cast.primary.name, meta.baseBg, 'object-cover object-[50%_14%]')}
                </div>

                {/* Subtle Faction Hue Integration Wash — blends original portrait edges into column tone without muting faces */}
                <div
                  className="absolute inset-0 transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(ellipse 80% 72% at 50% 42%, transparent 22%, ${meta.tintHex}aa 68%, ${meta.edgeHex} 100%)`,
                    mixBlendMode: 'color',
                    opacity: isHovered ? 0.24 : 0.42,
                  }}
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(90deg, ${meta.edgeHex}ee 0%, transparent 20%, transparent 80%, ${meta.edgeHex}ee 100%)`,
                    opacity: 0.72,
                  }}
                />
              </div>

              {/* Top Fade behind header */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-20 md:h-24"
                style={{
                  background: `linear-gradient(180deg, rgba(4,7,13,0.78) 0%, transparent 100%)`,
                }}
              />

              {/* Multi-stop Lower Dissolve melting portraits straight into typography */}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%]"
                style={{
                  background: `linear-gradient(180deg, transparent 0%, ${meta.edgeHex}66 34%, ${meta.edgeHex}d8 68%, ${meta.edgeHex} 96%)`,
                }}
              />
            </div>

            {/* Clean Lower Typography & CTA — locked horizontal baselines across all 4 columns */}
            <div
              className="relative z-10 flex flex-col items-center text-center px-5 lg:px-6 pb-8 md:pb-[90px] pt-6"
              style={{
                background: `linear-gradient(180deg, transparent 0%, ${meta.edgeHex}cc 22%, rgba(5,8,14,0.97) 100%)`,
              }}
            >
              <div
                className={`text-[10px] lg:text-[10.5px] font-mono-hud uppercase tracking-[0.12em] leading-none whitespace-nowrap ${meta.accentText}`}
              >
                {cast.eyebrow}
              </div>

              <h2 className="mt-1.5 text-[21px] lg:text-[23px] xl:text-[25px] font-bold tracking-[0.015em] text-slate-50 leading-tight whitespace-nowrap">
                {cast.headline}
              </h2>

              <div className="mt-1 text-[10.5px] lg:text-[11px] font-mono-hud text-slate-300/80 tracking-[0.02em] whitespace-nowrap">
                {meta.origin}
              </div>

              <p className="mt-3 text-[12px] lg:text-[12.5px] text-slate-200/88 max-w-[285px] leading-[1.52] min-h-[76px] md:min-h-[82px]">
                {cast.subline}
              </p>

              <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] lg:text-[10.5px] font-mono-hud text-slate-400 tracking-[0.03em] whitespace-nowrap">
                {cast.traits.map((trait, tIdx) => (
                  <span key={trait} className="inline-flex items-center gap-1.5">
                    {tIdx > 0 && (
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                    )}
                    <span>{trait}</span>
                  </span>
                ))}
              </div>

              <div
                className={`mt-5 px-5 py-2.5 min-h-[42px] text-[11px] lg:text-xs font-bold uppercase tracking-[0.13em] flex items-center gap-1.5 whitespace-nowrap transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${meta.ctaClass}`}
                style={{
                  transform: isHovered ? 'translateY(-1px) scale3d(1.03, 1.03, 1)' : 'none',
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Command {FACTIONS[side].shortName}
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>
          </div>
        </div>
      );
    };

    return (
      <div className="fixed inset-0 z-30 flex flex-col bg-[#04070d] overflow-hidden">
        <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden hud-scroll pt-14 pb-28 md:pt-0 md:pb-0">
          {renderPosterSide('thanaric', 0)}
          {renderPosterSide('xyntaria', 1)}
          {renderPosterSide('vanati', 2)}
          {renderPosterSide('dronos', 3)}
          {renderPosterSide('kurax', 4)}
        </div>

        {/* Top Overlay Header */}
        <div className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#04070d]/92 via-[#04070d]/55 to-transparent pointer-events-none">
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              setStage('conquest_system');
            }}
            className="pointer-events-auto hud-btn min-h-[40px] px-3.5 py-2 text-xs font-medium uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <div className="text-center">
            <div className="text-[11px] font-mono-hud uppercase tracking-[0.2em] text-slate-400">
              Galactic Conquest
            </div>
            <h1 className="text-sm sm:text-lg font-bold tracking-[0.06em] text-slate-50">
              Choose Your Allegiance
            </h1>
          </div>

          <div className="w-16 sm:w-[82px]" />
        </div>

        {/* Bottom Difficulty & Save Slot Bar */}
        <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] sm:w-auto z-30 flex flex-wrap items-center justify-center gap-2 px-3 sm:px-4 py-1.5 bg-[#060a14]/94 border border-slate-700/70 shadow-xl">
          <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-[11px] font-mono-hud text-slate-400 mr-1 whitespace-nowrap">
            AI Difficulty
          </span>
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                audio.playUiClick();
                onDifficultyChange(d);
              }}
              className={`min-h-[34px] px-3.5 py-1 text-xs capitalize tracking-wide border cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                difficulty === d
                  ? 'bg-slate-100 text-slate-950 border-white font-semibold'
                  : 'bg-[#0b111c]/80 text-slate-300 border-slate-700/90 hover:border-slate-400'
              }`}
            >
              {d}
            </button>
          ))}
          <span className="hidden sm:inline-block w-px h-5 bg-slate-700/80 mx-1" aria-hidden="true" />
          <HardDrive className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-[11px] font-mono-hud text-slate-400 mr-0.5 whitespace-nowrap">
            Slot
          </span>
          {saveSlots.map((sl) => {
            const selected = selectedNewSlot === sl.slot;
            const dotClass = sl.empty
              ? 'bg-slate-600'
              : sl.playerFaction === 'thanaric'
              ? 'bg-amber-400'
              : sl.playerFaction === 'xyntaria'
              ? 'bg-emerald-400'
              : sl.playerFaction === 'vanati'
              ? 'bg-sky-400'
              : sl.playerFaction === 'kurax'
              ? 'bg-purple-400'
              : 'bg-orange-400';
            return (
              <button
                key={sl.slot}
                type="button"
                data-testid={`new-campaign-slot-${sl.slot}`}
                onClick={() => {
                  audio.playUiClick();
                  setSelectedNewSlot(sl.slot);
                }}
                title={sl.empty ? `Slot ${sl.slot + 1} (Empty)` : `Slot ${sl.slot + 1} (${FACTIONS[sl.playerFaction!].shortName})`}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-mono-hud tracking-wide border inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                  selected
                    ? 'bg-amber-500/20 text-amber-100 border-amber-400 font-bold'
                    : 'bg-[#0b111c]/80 text-slate-300 border-slate-700/90 hover:border-slate-400'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                {sl.slot + 1}
              </button>
            );
          })}
        </div>

        {/* Overwrite Occupied Slot Inline Confirmation */}
        {overwritePendingFaction && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(3, 6, 12, 0.84)' }}
            role="dialog"
            aria-modal="true"
            onClick={() => setOverwritePendingFaction(null)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-amber-500/45 bg-[#0b101b] p-5 space-y-4 text-left shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <div className="text-[10px] font-mono-hud uppercase tracking-[0.18em] text-amber-300">
                  Slot {selectedNewSlot + 1} Occupied
                </div>
                <h2 className="text-base font-bold text-slate-100 mt-1">
                  Overwrite existing campaign?
                </h2>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Starting a new {FACTIONS[overwritePendingFaction].name} campaign will permanently replace your saved progress in Slot {selectedNewSlot + 1}.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOverwritePendingFaction(null)}
                  className="px-3.5 py-2 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-xs font-bold uppercase tracking-wider text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-overwrite-new-campaign"
                  onClick={() => {
                    const chosen = overwritePendingFaction;
                    setOverwritePendingFaction(null);
                    audio.playOrderConfirm();
                    onFactionChange(chosen);
                    onStartCampaign(chosen, difficulty, selectedNewSlot);
                  }}
                  className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Overwrite &amp; Start
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // STAGE 1: STARFIELD-STYLE MAIN MENU (Erebus Core dawn + randomized arriving fleet)
  // ============================================================================
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 md:p-12 overflow-y-auto md:overflow-hidden hud-scroll">
      {/* Live 3D randomized planet revolving to dawn (66% on left) + massive faction armada with trails, hyperspace fx & godrays */}
      <MainMenuBackdrop3D />

      {/* Subtle directional right-side scrim so the planet, godrays, war flashes, and armada shine cleanly */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(3,5,10,0.04) 0%, rgba(3,5,10,0.02) 48%, rgba(3,6,12,0.52) 76%, rgba(3,5,10,0.84) 100%), linear-gradient(180deg, rgba(3,5,10,0.28) 0%, transparent 18%, transparent 82%, rgba(3,5,10,0.42) 100%)',
        }}
      />

      {/* Top spacer */}
      <div className="relative z-10 h-2" />

      {/* Right-aligned Title Lockup & Menu Buttons (leaving left two-thirds open for planet & fleet) */}
      <div className="relative z-10 flex flex-col items-center md:items-end text-center md:text-right w-full max-w-md md:max-w-[388px] mx-auto md:mx-0 md:ml-auto my-auto py-4">
        <svg
          width="58"
          height="36"
          viewBox="0 0 68 44"
          fill="none"
          className="mb-3"
          aria-hidden="true"
        >
          <path d="M34 3L62 22L34 41L6 22L34 3Z" stroke="rgba(226,232,240,0.75)" strokeWidth="1.5" />
          <path d="M34 3L34 41" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
          <path d="M34 10L17 22L34 34Z" fill="rgba(201,59,46,0.52)" stroke="#e4b44f" strokeWidth="1.2" />
          <path d="M34 10L51 22L34 34Z" fill="rgba(56,189,248,0.42)" stroke="#7dd3fc" strokeWidth="1.2" />
          <path d="M2 22H18M50 22H66" stroke="rgba(226,232,240,0.45)" strokeWidth="1.2" />
          <circle cx="34" cy="22" r="2.8" fill="#f8fafc" />
        </svg>

        <h1
          className="text-4xl sm:text-5xl md:text-[54px] font-black tracking-[0.09em] uppercase text-slate-50 leading-[0.98]"
          style={{ textShadow: '0 8px 32px rgba(0,0,0,0.92)' }}
        >
          Erebus
          <span className="block text-slate-100/95">Conflict</span>
        </h1>

        <div className="mt-7 w-full flex flex-col gap-2.5">
          {hasSave && (
            <button
              type="button"
              data-testid="menu-continue-campaign-btn"
              onClick={() => {
                audio.unlock();
                audio.playUiClick();
                setSaveSlotsOpen(true);
              }}
              className="w-full px-6 py-2.5 bg-[#1b140a]/92 border border-amber-400/75 hover:bg-[#291e0d]/95 hover:border-amber-300 text-amber-100 text-xs font-bold uppercase tracking-[0.18em] cursor-pointer transition-colors flex items-center justify-center gap-2 shadow-lg"
            >
              <HardDrive className="w-3.5 h-3.5 text-amber-300" />
              Continue Campaign ({occupiedSlotCount}/3)
            </button>
          )}

          <button
            type="button"
            data-start="true"
            data-testid="menu-galactic-conquest-btn"
            onClick={() => {
              audio.unlock();
              audio.playOrderConfirm();
              const empty = saveSlots.find((s) => s.empty);
              setSelectedNewSlot(empty ? empty.slot : activeSlot);
              setStage('conquest_system');
            }}
            className="group relative w-full px-5 py-3.5 bg-gradient-to-r from-[#2c1211]/92 via-[#0d2619]/92 to-[#0d2438]/92 border border-slate-400/55 hover:border-amber-300/90 text-slate-50 flex items-center justify-between gap-4 cursor-pointer transition-colors duration-150"
          >
            <div className="flex items-center gap-3 text-left">
              <Compass className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="text-sm font-bold uppercase tracking-[0.16em]">
                  Galactic Conquest
                </div>
                <div className="text-[10px] text-slate-300/80 font-mono-hud uppercase tracking-wider">
                  Choose Faction &amp; Conquer the Rift
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-amber-300 transition-transform group-hover:translate-x-1 shrink-0" />
          </button>

          <button
            type="button"
            data-testid="menu-skirmish-btn"
            onClick={() => {
              audio.unlock();
              audio.playOrderConfirm();
              setStage('skirmish_setup');
            }}
            className="group relative w-full px-5 py-3.5 bg-[#0a1220]/90 border border-slate-600/70 hover:border-sky-400/85 text-slate-100 flex items-center justify-between gap-4 cursor-pointer transition-colors duration-150"
          >
            <div className="flex items-center gap-3 text-left">
              <Crosshair className="w-5 h-5 text-sky-300 shrink-0" />
              <div>
                <div className="text-sm font-bold uppercase tracking-[0.16em]">
                  Skirmish Mode
                </div>
                <div className="text-[10px] text-slate-400 font-mono-hud uppercase tracking-wider">
                  Custom Fleets · 5 Admirals &amp; 3D Previews
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-sky-300 transition-transform group-hover:translate-x-1 shrink-0" />
          </button>

          <div className="w-full bg-[#0a1220]/86 border border-slate-700/75 grid grid-cols-2 divide-x divide-slate-700/75">
            <button
              type="button"
              data-testid="menu-codex-btn"
              onClick={() => {
                audio.unlock();
                audio.playUiClick();
                onOpenCodex();
              }}
              className="group px-3.5 py-3 text-slate-200 hover:bg-amber-950/25 hover:text-amber-100 flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em] truncate">
                    Codex
                  </div>
                  <div className="text-[9.5px] text-slate-400 font-mono-hud uppercase tracking-wider truncate">
                    Lore &amp; Dossiers
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-300/80 transition-transform group-hover:translate-x-0.5 shrink-0" />
            </button>

            <button
              type="button"
              data-testid="menu-gallery-btn"
              onClick={() => {
                audio.unlock();
                audio.playUiClick();
                onOpenGallery?.();
              }}
              className="group px-3.5 py-3 text-slate-200 hover:bg-sky-950/30 hover:text-sky-100 flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Layers className="w-4 h-4 text-sky-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em] truncate">
                    Ship Gallery
                  </div>
                  <div className="text-[9.5px] text-slate-400 font-mono-hud uppercase tracking-wider truncate">
                    3D Hulls · Class
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-sky-300/80 transition-transform group-hover:translate-x-0.5 shrink-0" />
            </button>
          </div>

          <button
            type="button"
            data-testid="menu-admirals-btn"
            onClick={() => {
              audio.unlock();
              audio.playUiClick();
              onOpenAdmirals?.();
            }}
            className="group w-full px-3.5 py-2.5 bg-[#0a1220]/86 border border-slate-700/75 hover:border-purple-400/75 text-slate-200 hover:text-purple-100 flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Users className="w-4 h-4 text-purple-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em] truncate">
                  Admirals
                </div>
                <div className="text-[9.5px] text-slate-400 font-mono-hud uppercase tracking-wider truncate">
                  Officer Directory · All 5 Ranks
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-purple-300/80 transition-transform group-hover:translate-x-0.5 shrink-0" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="menu-settings-btn"
              onClick={() => {
                audio.unlock();
                audio.playUiClick();
                onOpenSettings();
              }}
              className="px-4 py-2.5 bg-[#0a1220]/86 border border-slate-700/75 hover:border-sky-400/70 text-slate-200 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.14em] cursor-pointer transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-sky-300" />
              Settings
            </button>
            <button
              type="button"
              data-testid="menu-exit-btn"
              onClick={() => {
                audio.playUiClick();
                setExitConfirm(true);
              }}
              className="px-4 py-2.5 bg-[#0a1220]/86 border border-slate-700/75 hover:border-rose-500/70 text-slate-300 hover:text-rose-200 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.14em] cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </div>
      </div>

      {/* Bottom spacer */}
      <div className="relative z-10 h-2" />

      {/* In-app Exit Confirmation Modal */}
      {exitConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(4, 7, 14, 0.82)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm exit"
        >
          <div className="w-full max-w-sm rounded-lg border border-slate-700 bg-[#0b101b] p-5 text-center space-y-4 shadow-2xl">
            <h2 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-100">
              Leave Erebus Conflict?
            </h2>
            <p className="text-xs text-slate-400">
              Your saved campaign progress remains safely stored in your browser.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setExitConfirm(false)}
                className="hud-btn py-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitConfirm(false);
                  setExited(true);
                }}
                className="py-2 rounded border border-rose-500/70 bg-rose-950/70 hover:bg-rose-900/80 text-rose-100 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Exit Game
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 3-Slot Campaign Manager Modal */}
      <SaveSlotsModal
        open={saveSlotsOpen}
        mode="continue"
        slots={saveSlots}
        activeSlot={activeSlot}
        onClose={() => setSaveSlotsOpen(false)}
        onLoadSlot={(slot) => {
          setSaveSlotsOpen(false);
          onContinueCampaign(slot);
        }}
        onStartNewInSlot={(slot) => {
          setSelectedNewSlot(slot);
          setSaveSlotsOpen(false);
          setStage('conquest_system');
        }}
        onDeleteSlot={(slot) => {
          onDeleteCampaignSlot(slot);
        }}
      />
    </div>
  );
}
