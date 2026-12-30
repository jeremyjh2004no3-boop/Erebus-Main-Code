import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Compass,
  Crosshair,
  Globe,
  Lock,
  LogOut,
  Play,
  Settings,
  Shield,
} from 'lucide-react';
import type { Difficulty, FactionId } from '../data/types';
import { FACTIONS } from '../data/factions';
import {
  createDefaultMultiSkirmishConfig,
  resizeMultiSkirmishConfig,
  type MultiSkirmishConfig,
} from '../data/skirmishPresets';
import { SkirmishSetupView } from './SkirmishSetupModal';
import { audio } from '../engine/audio';

type MenuStage = 'home' | 'conquest_system' | 'conquest_faction' | 'skirmish_setup';

interface TitleScreenProps {
  faction: FactionId;
  difficulty: Difficulty;
  hasSave: boolean;
  settingsOpen?: boolean;
  onSubmenuActiveChange?: (active: boolean) => void;
  onFactionChange: (f: FactionId) => void;
  onDifficultyChange: (d: Difficulty) => void;
  onStartSkirmish: (
    faction: FactionId,
    difficulty: Difficulty,
    config: MultiSkirmishConfig,
  ) => void;
  onStartCampaign: (faction: FactionId, difficulty: Difficulty) => void;
  onContinueCampaign: () => void;
  onOpenGallery?: () => void;
  onOpenCodex: () => void;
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
      name: 'Grand Marshal Gorath',
      title: 'Supreme Warlord',
    },
    leftFlank: { src: '/assets/portraits/thanaric/gov_0.jpg', name: 'Emperor Voran' },
    rightFlank: { src: '/assets/portraits/thanaric/pilot_0.jpg', name: 'Ace Pilot Vex' },
    watermark: 'IMPERIUM',
    eyebrow: 'Crimson Iron · Heavy Broadsides',
    headline: 'Thanaric Empire',
    subline: 'Command armored dreadnoughts, siege supercannons, and relentless Imperial battlelines.',
    traits: ['Heavy Armor', 'Siege Flagships', 'Artillery'],
  },
  vanati: {
    primary: {
      src: '/assets/portraits/vanati/command_0.jpg',
      name: 'Admiral Zhang',
      title: 'Heavy Dreadnought Commander',
    },
    leftFlank: { src: '/assets/portraits/vanati/gov_0.jpg', name: 'Chancellor Chen' },
    rightFlank: { src: '/assets/portraits/vanati/pilot_0.jpg', name: 'Ace Pilot Wang' },
    watermark: 'VANATI',
    eyebrow: 'Azure Republic · Strike Swarms',
    headline: 'Vanati Republic',
    subline: 'Outmaneuver rivals with automated carrier yards, stealth scouts, and precision torpedo wings.',
    traits: ['Carrier Wings', 'Stealth Recon', 'Fast Yards'],
  },
  xyntaria: {
    primary: {
      src: '/assets/portraits/xyntaria/command_0.jpg',
      name: 'High Marshal Gorath',
      title: 'Veteran Commander',
    },
    leftFlank: { src: '/assets/portraits/xyntaria/gov_0.jpg', name: 'President Valerian Krov' },
    rightFlank: { src: '/assets/portraits/xyntaria/pilot_0.jpg', name: 'Ace Pilot Vex' },
    watermark: 'FEDERATION',
    eyebrow: 'Verdant Bastion · Bio-Augmented Fleet',
    headline: 'Xyntaria Federation',
    subline: 'Neural-linked crews, emerald bio-shields, and agile asymmetric warships.',
    traits: ['Shield Walls', 'Neural Visors', 'Balanced Arms'],
  },
  dronos: {
    primary: {
      src: '/assets/portraits/dronos/unit_01.jpg',
      name: 'PROPHET PR-1-M3',
      title: 'Asset-001 · Signal-Bearer',
    },
    leftFlank: { src: '/assets/portraits/dronos/unit_02.jpg', name: 'EWR-876' },
    rightFlank: { src: '/assets/portraits/dronos/unit_03.jpg', name: 'CLI-89' },
    watermark: 'CRUSADE',
    eyebrow: 'Iron-Bound · Ranged Attrition',
    headline: 'Dronos Crusaders',
    subline: 'Asymmetrical industrial hulks purged of organic command, dismantling fleets with railguns and slag ordnance.',
    traits: ['Ranged Only', 'Scrap Fleet', 'Foundry-01'],
  },
};

const ALL_PORTRAIT_SRCS: string[] = (['thanaric', 'xyntaria', 'vanati', 'dronos'] as FactionId[]).flatMap(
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
  settingsOpen = false,
  onSubmenuActiveChange,
  onFactionChange,
  onDifficultyChange,
  onStartSkirmish,
  onStartCampaign,
  onContinueCampaign,
  onOpenGallery,
  onOpenCodex,
  onOpenSettings,
}: TitleScreenProps) {
  const [stage, setStage] = useState<MenuStage>('home');
  const [hoveredSide, setHoveredSide] = useState<FactionId | null>(null);
  const [hoveredSystem, setHoveredSystem] = useState<'erebus' | 'gautalos' | 'unknown' | null>(null);
  const [exitConfirm, setExitConfirm] = useState(false);
  const [exited, setExited] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [skirmishConfig, setSkirmishConfig] = useState<MultiSkirmishConfig>(() =>
    createDefaultMultiSkirmishConfig(faction, 1),
  );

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
    audio.playOrderConfirm();
    onFactionChange(chosen);
    onStartCampaign(chosen, difficulty);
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
        onPlayerFactionChange={(nextFac) => {
          onFactionChange(nextFac);
          setSkirmishConfig((prev) => {
            const curEnemy = prev.enemies[0]?.faction;
            const nextEnemy = curEnemy && curEnemy !== nextFac ? curEnemy : undefined;
            const fresh = createDefaultMultiSkirmishConfig(nextFac, 1, undefined, undefined, nextEnemy);
            if (!prev.isThreeWay) {
              return { ...fresh, startingCredits: prev.startingCredits, captureZonesEnabled: prev.captureZonesEnabled };
            }
            return resizeMultiSkirmishConfig(
              { ...fresh, isThreeWay: true, startingCredits: prev.startingCredits, captureZonesEnabled: prev.captureZonesEnabled },
              1,
              nextFac,
              nextEnemy,
              true,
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
  // STAGE 2: SPLIT FACTION SELECT (compositor-only, pre-decoded portraits, zero reflow)
  // ============================================================================
  if (stage === 'conquest_faction') {
    const renderPortraitImg = (src: string, alt: string, fallbackBg: string) => {
      if (failedImages[src]) {
        return <div className="w-full h-full" style={{ background: fallbackBg }} aria-label={alt} />;
      }
      return (
        <img
          src={src}
          alt={alt}
          className="w-full h-full object-cover object-top"
          decoding="sync"
          loading="eager"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailedImages((prev) => ({ ...prev, [src]: true }))}
        />
      );
    };

    const renderPosterSide = (side: FactionId, idx: number) => {
      const isThanaric = side === 'thanaric';
      const isXyntaria = side === 'xyntaria';
      const isDronos = side === 'dronos';
      const cast = POSTER_CAST[side];
      const isHovered = hoveredSide === side;
      const otherHovered = hoveredSide !== null && hoveredSide !== side;

      const baseBg = isThanaric
        ? 'radial-gradient(ellipse at 50% 34%, rgba(201,59,46,0.42) 0%, rgba(68,18,16,0.72) 50%, #070408 94%)'
        : isXyntaria
          ? 'radial-gradient(ellipse at 50% 34%, rgba(22,163,74,0.38) 0%, rgba(14,56,36,0.74) 50%, #040a07 94%)'
          : isDronos
            ? 'radial-gradient(ellipse at 50% 34%, rgba(234,108,36,0.40) 0%, rgba(72,30,14,0.74) 50%, #090605 94%)'
            : 'radial-gradient(ellipse at 50% 34%, rgba(56,189,248,0.36) 0%, rgba(12,50,86,0.72) 50%, #040810 94%)';

      const hoverGlow = isThanaric
        ? 'radial-gradient(ellipse at 50% 34%, rgba(245,176,75,0.28) 0%, transparent 66%)'
        : isXyntaria
          ? 'radial-gradient(ellipse at 50% 34%, rgba(52,211,153,0.28) 0%, transparent 66%)'
          : isDronos
            ? 'radial-gradient(ellipse at 50% 34%, rgba(251,146,60,0.30) 0%, transparent 66%)'
            : 'radial-gradient(ellipse at 50% 34%, rgba(125,211,252,0.28) 0%, transparent 66%)';

      const edgeColor = isThanaric ? '#070408' : isXyntaria ? '#040a07' : isDronos ? '#090605' : '#040810';
      const focusRing = isThanaric
        ? 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300/80'
        : isXyntaria
          ? 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-300/80'
          : isDronos
            ? 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-300/80'
            : 'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300/80';

      const frameBorder = isThanaric
        ? 'border-amber-400/35'
        : isXyntaria
          ? 'border-emerald-400/35'
          : isDronos
            ? 'border-orange-400/40'
            : 'border-sky-400/35';
      const flankBorder = isThanaric
        ? 'border-amber-400/20'
        : isXyntaria
          ? 'border-emerald-400/20'
          : isDronos
            ? 'border-orange-400/25'
            : 'border-sky-400/20';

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
          className={`relative shrink-0 md:shrink md:flex-1 md:basis-0 md:h-full min-w-0 overflow-hidden cursor-pointer select-none focus:outline-none ${focusRing} ${
            idx > 0 ? 'border-t md:border-t-0 md:border-l border-slate-800/80' : ''
          }`}
        >
          {/* Static Backdrop */}
          <div className="absolute inset-0" style={{ background: baseBg }} />

          {/* Hover Glow — GPU opacity only */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-200 ease-out"
            style={{
              background: hoverGlow,
              opacity: isHovered ? 1 : 0,
            }}
          />

          {/* Content wrapper dimmed via compositor opacity when another column is hovered */}
          <div
            className="relative h-full w-full flex flex-col justify-between transition-opacity duration-200 ease-out"
            style={{ opacity: otherHovered ? 0.58 : 1 }}
          >
            {/* Leader Portrait Collage — crisp framed cards, zero mask-image overhead */}
            <div className="pointer-events-none relative h-[250px] sm:h-[290px] md:h-auto md:flex-1 flex items-end justify-center pt-6 md:pt-20 overflow-hidden">
              <div
                className="relative w-full max-w-[420px] h-full md:max-h-[460px] mx-auto transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{
                  transform: isHovered ? 'scale3d(1.035, 1.035, 1)' : 'scale3d(1, 1, 1)',
                }}
              >
                {/* Left Flank */}
                <div className={`absolute top-[14%] left-[4%] w-[32%] aspect-[3/4] overflow-hidden opacity-65 border ${flankBorder} bg-[#06090f] shadow-lg`}>
                  {renderPortraitImg(cast.leftFlank.src, cast.leftFlank.name, baseBg)}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(180deg, rgba(4,7,13,0.18) 0%, transparent 45%, rgba(4,7,13,0.75) 100%)',
                    }}
                  />
                </div>

                {/* Right Flank */}
                <div className={`absolute top-[14%] right-[4%] w-[32%] aspect-[3/4] overflow-hidden opacity-65 border ${flankBorder} bg-[#06090f] shadow-lg`}>
                  {renderPortraitImg(cast.rightFlank.src, cast.rightFlank.name, baseBg)}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(180deg, rgba(4,7,13,0.18) 0%, transparent 45%, rgba(4,7,13,0.75) 100%)',
                    }}
                  />
                </div>

                {/* Center Primary Portrait */}
                <div className={`absolute top-[2%] left-1/2 -translate-x-1/2 w-[52%] max-w-[265px] aspect-[3/4] overflow-hidden border ${frameBorder} bg-[#06090f] shadow-2xl`}>
                  {renderPortraitImg(cast.primary.src, cast.primary.name, baseBg)}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(180deg, transparent 0%, transparent 56%, rgba(4,7,13,0.72) 100%)`,
                    }}
                  />
                </div>
              </div>

              {/* Seamless lower scrim into typography */}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 md:h-28"
                style={{
                  background: `linear-gradient(180deg, transparent 0%, ${edgeColor} 100%)`,
                }}
              />
            </div>

            {/* Clean Lower Billing & CTA */}
            <div
              className="relative flex flex-col items-center text-center px-3 lg:px-4 pb-8 md:pb-20 pt-2 z-10"
              style={{
                background: `linear-gradient(180deg, ${edgeColor} 0%, rgba(5,8,15,0.98) 100%)`,
              }}
            >
              <div
                className={`text-[10px] lg:text-[11px] font-mono-hud tracking-[0.10em] mb-1 max-w-full truncate ${
                  isThanaric ? 'text-amber-300' : isXyntaria ? 'text-emerald-300' : isDronos ? 'text-orange-300' : 'text-sky-300'
                }`}
              >
                {cast.eyebrow}
              </div>
              <h2 className="text-xl lg:text-2xl font-bold tracking-[0.02em] text-slate-50 leading-tight max-w-full truncate">
                {cast.headline}
              </h2>
              <div className="mt-1 text-[10px] lg:text-[11px] font-mono-hud text-slate-300/85 max-w-full truncate">
                {cast.primary.name} · {cast.primary.title}
              </div>
              <p className="mt-2 text-xs text-slate-300/90 max-w-[260px] leading-relaxed">
                {cast.subline}
              </p>
              <div className="mt-2.5 text-[10px] lg:text-[11px] font-mono-hud text-slate-400 truncate max-w-full">
                {cast.traits.join(' · ')}
              </div>

              <div
                className={`mt-4 px-4 lg:px-5 py-2.5 min-h-[42px] text-[11px] lg:text-xs font-bold uppercase tracking-[0.12em] flex items-center gap-1.5 whitespace-nowrap transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isThanaric
                    ? 'hud-btn-primary-thanaric'
                    : isXyntaria
                      ? 'hud-btn-primary-xyntaria'
                      : isDronos
                        ? 'hud-btn-primary-dronos'
                        : 'hud-btn-primary-vanati'
                }`}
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
        <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden hud-scroll pt-16 pb-24 md:pt-0 md:pb-0">
          {renderPosterSide('thanaric', 0)}
          {renderPosterSide('xyntaria', 1)}
          {renderPosterSide('vanati', 2)}
          {renderPosterSide('dronos', 3)}
        </div>

        {/* Top Overlay Header */}
        <div className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#04070d]/95 via-[#04070d]/65 to-transparent pointer-events-none">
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
            <div className="text-[11px] font-mono-hud tracking-[0.18em] text-slate-400">
              Galactic Conquest
            </div>
            <h1 className="text-sm sm:text-lg font-bold tracking-[0.08em] text-slate-50">
              Choose Your Allegiance
            </h1>
          </div>

          <div className="w-16 sm:w-[82px]" />
        </div>

        {/* Bottom Difficulty Bar */}
        <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] sm:w-auto z-30 flex flex-wrap items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-[#060a14]/95 border border-slate-700/75">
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
              className={`min-h-[36px] px-3.5 py-1 text-xs capitalize tracking-wide border cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                difficulty === d
                  ? 'bg-slate-200 text-slate-950 border-white font-semibold'
                  : 'bg-[#0b111c]/80 text-slate-300 border-slate-700 hover:border-slate-400'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 1: CLEAN MAIN MENU (no translucent portraits!)
  // ============================================================================
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-10 overflow-y-auto md:overflow-hidden hud-scroll"
    >
      {/* Clean subtle vignette over live 3D fleet backdrop */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(6,9,15,0.18) 0%, rgba(6,9,15,0.62) 65%, rgba(4,6,12,0.88) 100%)',
        }}
      />

      {/* Top quiet brand bar */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="text-[10px] sm:text-[11px] font-mono-hud tracking-[0.26em] sm:tracking-[0.3em] uppercase text-slate-300/85">
          Sector Naval Warfare
        </div>
      </div>

      {/* Centered Title Lockup & Menu Buttons */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-2xl mx-auto my-auto py-4">
        <svg
          width="72"
          height="44"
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
          className="text-4xl sm:text-6xl md:text-7xl font-black tracking-[0.08em] sm:tracking-[0.1em] uppercase text-slate-50 leading-none"
          style={{ textShadow: '0 6px 28px rgba(0,0,0,0.9)' }}
        >
          Erebus Conflict
        </h1>
        <p className="mt-3 text-xs sm:text-sm md:text-base text-slate-300/90 max-w-lg leading-relaxed">
          Four powers locked in war across forty-eight star sectors. Command the line or launch a custom naval clash.
        </p>

        <div className="mt-7 w-full max-w-md flex flex-col gap-2.5">
          {hasSave && (
            <button
              type="button"
              onClick={() => {
                audio.unlock();
                audio.playUiClick();
                onContinueCampaign();
              }}
              className="w-full px-7 py-2.5 bg-amber-500/20 border border-amber-400/70 hover:bg-amber-500/30 text-amber-100 text-xs font-bold uppercase tracking-[0.18em] cursor-pointer transition-colors"
            >
              Continue Saved Campaign
            </button>
          )}

          <button
            type="button"
            data-start="true"
            data-testid="menu-galactic-conquest-btn"
            onClick={() => {
              audio.unlock();
              audio.playOrderConfirm();
              setStage('conquest_system');
            }}
            className="group relative w-full px-6 py-3.5 bg-gradient-to-r from-[#2c1211]/95 via-[#0d2619]/95 to-[#0d2438]/95 border border-slate-400/60 hover:border-amber-300/90 text-slate-50 flex items-center justify-between gap-4 cursor-pointer transition-colors duration-150"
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
            className="group relative w-full px-6 py-3.5 bg-[#0a1220]/94 border border-slate-600/75 hover:border-sky-400/85 text-slate-100 flex items-center justify-between gap-4 cursor-pointer transition-colors duration-150"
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

          {/* Unified Codex & Ship Gallery button directly below Skirmish */}
          <button
            type="button"
            data-testid="menu-codex-btn"
            onClick={() => {
              audio.unlock();
              audio.playUiClick();
              onOpenCodex();
            }}
            className="group w-full px-6 py-3 bg-[#0a1220]/90 border border-slate-700/80 hover:border-amber-300/80 text-slate-200 flex items-center justify-between gap-4 cursor-pointer transition-colors duration-150"
          >
            <div className="flex items-center gap-3 text-left">
              <BookOpen className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.15em]">
                  Codex &amp; Ship Gallery
                </div>
                <div className="text-[10px] text-slate-400 font-mono-hud uppercase tracking-wider">
                  Lore, Faction Dossiers &amp; 3D Hull Registry
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-amber-300/90 transition-transform group-hover:translate-x-1 shrink-0" />
          </button>

          {/* Settings + Exit row */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="menu-settings-btn"
              onClick={() => {
                audio.unlock();
                audio.playUiClick();
                onOpenSettings();
              }}
              className="px-4 py-2.5 bg-[#0a1220]/90 border border-slate-700/80 hover:border-sky-400/70 text-slate-200 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.14em] cursor-pointer transition-colors"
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
              className="px-4 py-2.5 bg-[#0a1220]/90 border border-slate-700/80 hover:border-rose-500/70 text-slate-300 hover:text-rose-200 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.14em] cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </div>
      </div>

      {/* Bottom control hint */}
      <div className="relative z-10 text-center text-[11px] text-slate-400/85 tracking-wide">
        <span className="hidden md:inline">
          F Select On-Screen · G Select All · Esc Deselect / Pause · WASD Pan · Right-Click Order
        </span>
        <span className="md:hidden">
          Tap to Select · 1-Finger Drag Pan/Box · 2-Finger Pinch Zoom &amp; Orbit
        </span>
      </div>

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
    </div>
  );
}
