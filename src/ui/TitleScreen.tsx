import { useCallback, useEffect, useRef, useState } from 'react';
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
    subline: 'United Federation of Xyntaria — Neural-linked crews, emerald bio-shields, and asymmetric warships.',
    traits: ['Shield Walls', 'Neural Visors', 'Balanced Arms'],
  },
};

function useMouseParallaxCssVars() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ nx: 0, ny: 0 });
  const currentRef = useRef({ nx: 0, ny: 0 });
  const rafRef = useRef<number | null>(null);

  const step = useCallback(() => {
    const t = targetRef.current;
    const c = currentRef.current;
    c.nx += (t.nx - c.nx) * 0.14;
    c.ny += (t.ny - c.ny) * 0.14;

    const el = hostRef.current;
    if (el) {
      el.style.setProperty('--mx', c.nx.toFixed(4));
      el.style.setProperty('--my', c.ny.toFixed(4));
    }

    if (Math.abs(t.nx - c.nx) > 0.002 || Math.abs(t.ny - c.ny) > 0.002) {
      rafRef.current = requestAnimationFrame(step);
    } else {
      rafRef.current = null;
    }
  }, []);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      targetRef.current.nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      targetRef.current.ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(step);
      }
    },
    [step],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return { hostRef, onMouseMove };
}

export function TitleScreen({
  faction,
  difficulty,
  hasSave,
  settingsOpen = false,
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
  const [skirmishConfig, setSkirmishConfig] = useState<MultiSkirmishConfig>(() =>
    createDefaultMultiSkirmishConfig(faction, 1),
  );

  const { hostRef, onMouseMove } = useMouseParallaxCssVars();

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
  // STAGE 1.5: GALACTIC CONQUEST — 3 SOLAR SYSTEM SELECTOR
  // ============================================================================
  if (stage === 'conquest_system') {
    const systems: Array<{
      id: 'erebus' | 'gautalos' | 'unknown';
      name: string;
      eyebrow: string;
      subline: string;
      status: string;
      playable: boolean;
      tags: string[];
      watermark: string;
      radial: string;
      orbColor: string;
      ringColor: string;
      accentClass: string;
      badgeClass: string;
      glowShadow: string;
    }> = [
      {
        id: 'erebus',
        name: 'Erebus Solar System',
        eyebrow: 'Active Theater · Main Battle Zone',
        subline: 'Forty-seven contested worlds across the Obsidian Rift. Three rival empires fight for industrial dominance.',
        status: 'ACTIVE WAR',
        playable: true,
        tags: ['47 Sectors', '3 Factions', 'Playable Now'],
        watermark: 'EREBUS',
        radial: 'radial-gradient(ellipse at 50% 34%, rgba(245,158,11,0.34) 0%, rgba(14,76,122,0.58) 46%, #050810 92%)',
        orbColor: 'radial-gradient(circle at 35% 32%, #fde68a 0%, #f59e0b 32%, #b45309 68%, #1e1005 100%)',
        ringColor: 'rgba(251,191,36,0.55)',
        accentClass: 'text-amber-300',
        badgeClass: 'border-amber-400/70 bg-amber-950/65 text-amber-200',
        glowShadow: '0 0 70px rgba(245,158,11,0.35)',
      },
      {
        id: 'gautalos',
        name: 'Gautalos Solar System',
        eyebrow: 'Outer Frontier · Survey Pending',
        subline: 'Resource-rich binary expanse slated for future expansion. New factions and theaters are being charted.',
        status: 'COMING SOON',
        playable: false,
        tags: ['Binary Star', 'Locked Theater', 'Future Update'],
        watermark: 'GAUTALOS',
        radial: 'radial-gradient(ellipse at 50% 34%, rgba(56,189,248,0.22) 0%, rgba(15,35,62,0.55) 48%, #04070e 92%)',
        orbColor: 'radial-gradient(circle at 35% 32%, #bae6fd 0%, #38bdf8 34%, #0c4a6e 72%, #041321 100%)',
        ringColor: 'rgba(56,189,248,0.38)',
        accentClass: 'text-sky-300',
        badgeClass: 'border-sky-400/45 bg-sky-950/55 text-sky-200',
        glowShadow: '0 0 55px rgba(56,189,248,0.22)',
      },
      {
        id: 'unknown',
        name: 'Unknown Solar System',
        eyebrow: 'Deep Space · Signal Lost',
        subline: 'Navigational beacons cease beyond the rift threshold. No reconnaissance data available yet.',
        status: 'UNCHARTED',
        playable: false,
        tags: ['No Telemetry', 'Locked', 'Classified'],
        watermark: 'UNKNOWN',
        radial: 'radial-gradient(ellipse at 50% 34%, rgba(139,92,246,0.22) 0%, rgba(28,18,48,0.52) 48%, #04050b 92%)',
        orbColor: 'radial-gradient(circle at 35% 32%, #cbd5e1 0%, #475569 30%, #1e1b4b 72%, #05050a 100%)',
        ringColor: 'rgba(167,139,250,0.3)',
        accentClass: 'text-purple-300',
        badgeClass: 'border-purple-400/40 bg-purple-950/50 text-purple-200',
        glowShadow: '0 0 50px rgba(139,92,246,0.2)',
      },
    ];

    return (
      <div
        ref={hostRef}
        className="fixed inset-0 z-30 flex flex-col bg-[#04070d] overflow-hidden"
        onMouseMove={onMouseMove}
      >
        <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden hud-scroll pt-16 pb-6 md:pt-0 md:pb-0">
          {systems.map((sys) => {
            const isHovered = hoveredSystem === sys.id;
            const otherHovered = hoveredSystem !== null && hoveredSystem !== sys.id;
            return (
              <div
                key={sys.id}
                role="button"
                tabIndex={sys.playable ? 0 : -1}
                aria-disabled={!sys.playable}
                data-testid={`select-system-${sys.id}`}
                onMouseEnter={() => {
                  setHoveredSystem(sys.id);
                  if (sys.playable) audio.playUiClick(580);
                }}
                onMouseLeave={() => setHoveredSystem(null)}
                onClick={() => {
                  if (!sys.playable) {
                    audio.playUiClick(300);
                    return;
                  }
                  audio.unlock();
                  audio.playOrderConfirm();
                  setStage('conquest_faction');
                }}
                onKeyDown={(e) => {
                  if (!sys.playable) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    audio.unlock();
                    audio.playOrderConfirm();
                    setStage('conquest_faction');
                  }
                }}
                style={{
                  flexGrow: isHovered ? (sys.playable ? 1.14 : 1.04) : otherHovered ? 0.94 : 1,
                  transition: 'flex-grow 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
                  opacity: sys.playable ? (otherHovered ? 0.72 : 1) : isHovered ? 0.82 : 0.62,
                }}
                className={`relative min-h-[380px] sm:min-h-[420px] md:min-h-0 md:h-full shrink-0 md:shrink md:basis-0 min-w-0 overflow-hidden isolate select-none focus:outline-none group ${
                  sys.playable ? 'cursor-pointer' : 'cursor-not-allowed'
                }`}
              >
                {/* Backdrop */}
                <div className="absolute inset-0" style={{ background: sys.radial }} />

                {/* Subtle grid lines */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px)',
                    backgroundSize: '48px 48px',
                  }}
                />

                {/* Watermark */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-[13%] text-center font-black uppercase tracking-[0.22em] text-[34px] sm:text-[48px] xl:text-[64px] leading-none whitespace-nowrap overflow-hidden text-white/[0.06]"
                  style={{
                    transform: 'translate3d(calc(var(--mx, 0) * -5px), calc(var(--my, 0) * -3px), 0)',
                  }}
                >
                  {sys.watermark}
                </div>

                {/* Stylized Solar System Orbital Emblem */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-[18%]">
                  <div
                    className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center transition-transform duration-500 group-hover:scale-105"
                    style={{
                      transform: 'translate3d(calc(var(--mx, 0) * 6px), calc(var(--my, 0) * 4px), 0)',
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
                    {/* Central Star */}
                    <div
                      className="w-20 h-20 rounded-full"
                      style={{
                        background: sys.orbColor,
                        boxShadow: sys.glowShadow,
                      }}
                    />
                    {/* Orbiting node dots */}
                    <div
                      className="absolute top-3 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-slate-200/80 shadow"
                    />
                    <div
                      className="absolute bottom-8 right-6 w-2.5 h-2.5 rounded-full bg-slate-300/70 shadow"
                    />
                    {sys.id === 'unknown' && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-4xl font-mono-hud font-black text-slate-100/80 drop-shadow-lg">?</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Scrim */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%]"
                  style={{
                    background:
                      'linear-gradient(180deg, transparent 0%, rgba(5,8,15,0.84) 44%, rgba(5,8,15,0.98) 100%)',
                  }}
                />

                {/* Info & CTA */}
                <div className="absolute inset-x-0 bottom-6 md:bottom-[64px] flex flex-col items-center text-center px-5 z-10">
                  <span
                    className={`mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-mono-hud uppercase tracking-[0.2em] border ${sys.badgeClass}`}
                  >
                    {sys.playable ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {sys.status}
                  </span>
                  <div className={`text-[10px] font-mono-hud uppercase tracking-[0.2em] mb-1 ${sys.accentClass}`}>
                    {sys.eyebrow}
                  </div>
                  <h2 className="text-xl sm:text-2xl xl:text-[27px] font-black uppercase tracking-[0.06em] text-slate-50 leading-tight">
                    {sys.name}
                  </h2>
                  <p className="mt-2 text-xs text-slate-300/90 max-w-xs leading-relaxed">
                    {sys.subline}
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[10px] font-mono-hud uppercase tracking-wider">
                    {sys.tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 border border-slate-700/80 bg-slate-950/65 text-slate-200"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  {sys.playable ? (
                    <div className="mt-4 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] flex items-center gap-2 hud-btn-primary-thanaric transition-transform duration-200 group-hover:scale-105">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Enter Erebus Theater
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  ) : (
                    <div className="mt-4 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] flex items-center gap-2 border border-slate-700 bg-slate-900/70 text-slate-400">
                      <Lock className="w-3.5 h-3.5" />
                      {sys.id === 'gautalos' ? 'Sector Locked — Coming Soon' : 'No Data Available'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Column Dividers */}
          <div className="hidden md:block absolute top-0 bottom-0 left-1/3 -translate-x-1/2 w-[1px] bg-gradient-to-b from-transparent via-amber-400/55 to-transparent pointer-events-none z-20" />
          <div className="hidden md:block absolute top-0 bottom-0 left-2/3 -translate-x-1/2 w-[1px] bg-gradient-to-b from-transparent via-sky-400/40 to-transparent pointer-events-none z-20" />
        </div>

        {/* Top Header Overlay */}
        <div className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#04070d]/95 via-[#04070d]/70 to-transparent md:bg-none pointer-events-none">
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              setStage('home');
            }}
            className="pointer-events-auto hud-btn px-3 sm:px-3.5 py-2 text-xs font-medium uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <div className="text-center">
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.24em] sm:tracking-[0.32em] text-slate-300/85">
              Galactic Conquest
            </div>
            <div className="text-sm sm:text-lg font-bold uppercase tracking-[0.14em] sm:tracking-[0.18em] text-slate-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              Select Solar System
            </div>
          </div>

          <div className="w-12 sm:w-[82px]" />
        </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 2: SPLIT FACTION POSTER SELECT (strictly clipped — zero spill!)
  // ============================================================================
  if (stage === 'conquest_faction') {
    const renderPosterSide = (side: FactionId) => {
      const isThanaric = side === 'thanaric';
      const isXyntaria = side === 'xyntaria';
      const cast = POSTER_CAST[side];
      const isHovered = hoveredSide === side;
      const otherHovered = hoveredSide !== null && hoveredSide !== side;

      return (
        <div
          key={side}
          role="button"
          tabIndex={0}
          data-testid={`select-faction-${side}`}
          onMouseEnter={() => {
            setHoveredSide(side);
            onFactionChange(side);
            audio.playUiClick(isThanaric ? 480 : isXyntaria ? 570 : 660);
          }}
          onMouseLeave={() => setHoveredSide(null)}
          onClick={() => handleEnterConquestFaction(side)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleEnterConquestFaction(side);
            }
          }}
          style={{
            flexGrow: isHovered ? 1.12 : otherHovered ? 0.94 : 1,
            transition: 'flex-grow 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
            opacity: otherHovered ? 0.56 : 1,
          }}
          className="relative min-h-[410px] sm:min-h-[450px] md:min-h-0 md:h-full shrink-0 md:shrink md:basis-0 min-w-0 overflow-hidden isolate cursor-pointer group select-none focus:outline-none"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0"
            style={{
              background: isThanaric
                ? 'radial-gradient(ellipse at 50% 34%, rgba(201,59,46,0.52) 0%, rgba(78,19,16,0.74) 50%, #070408 94%)'
                : isXyntaria
                  ? 'radial-gradient(ellipse at 50% 34%, rgba(22,163,74,0.48) 0%, rgba(16,64,40,0.78) 50%, #040a07 94%)'
                  : 'radial-gradient(ellipse at 50% 34%, rgba(56,189,248,0.44) 0%, rgba(12,56,94,0.74) 50%, #040810 94%)',
            }}
          />

          {/* Mouse spotlight clipped strictly inside column */}
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300"
            style={{
              opacity: isHovered ? 0.85 : 0.3,
              background: isThanaric
                ? 'radial-gradient(circle 280px at 50% 38%, rgba(245,176,75,0.28), transparent 72%)'
                : isXyntaria
                  ? 'radial-gradient(circle 280px at 50% 38%, rgba(52,211,153,0.32), transparent 72%)'
                  : 'radial-gradient(circle 280px at 50% 38%, rgba(125,211,252,0.3), transparent 72%)',
            }}
          />

          {/* Watermark bounded inside panel */}
          <div
            className="pointer-events-none absolute inset-x-0 top-[11%] text-center font-black uppercase tracking-[0.2em] text-[34px] sm:text-[48px] xl:text-[62px] leading-none whitespace-nowrap overflow-hidden"
            style={{
              transform: 'translate3d(calc(var(--mx, 0) * -5px), calc(var(--my, 0) * -3px), 0)',
              color: isThanaric
                ? 'rgba(255,190,110,0.08)'
                : isXyntaria
                  ? 'rgba(52,211,153,0.09)'
                  : 'rgba(125,211,252,0.08)',
            }}
          >
            {cast.watermark}
          </div>

          {/* Upscaled Hero + Flank Leader Portrait Collage — bounded strictly within this column */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden flex items-start justify-center pt-[12%]">
            <div className="relative w-full max-w-[440px] h-[60%] mx-auto overflow-hidden">
              {/* Left Flank */}
              <div
                className="absolute top-[16%] left-[2%] w-[34%] aspect-[3/4] overflow-hidden opacity-60 group-hover:opacity-85 transition-opacity duration-300"
                style={{
                  transform: 'translate3d(calc(var(--mx, 0) * 5px), calc(var(--my, 0) * 3px), 0)',
                  maskImage: 'radial-gradient(ellipse 50% 52% at 50% 44%, black 34%, transparent 96%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 50% 52% at 50% 44%, black 34%, transparent 96%)',
                }}
              >
                <img
                  src={cast.leftFlank.src}
                  alt={cast.leftFlank.name}
                  className="w-full h-full object-cover object-top"
                  decoding="async"
                  draggable={false}
                />
              </div>

              {/* Right Flank */}
              <div
                className="absolute top-[16%] right-[2%] w-[34%] aspect-[3/4] overflow-hidden opacity-60 group-hover:opacity-85 transition-opacity duration-300"
                style={{
                  transform: 'translate3d(calc(var(--mx, 0) * 6px), calc(var(--my, 0) * 3px), 0)',
                  maskImage: 'radial-gradient(ellipse 50% 52% at 50% 44%, black 34%, transparent 96%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 50% 52% at 50% 44%, black 34%, transparent 96%)',
                }}
              >
                <img
                  src={cast.rightFlank.src}
                  alt={cast.rightFlank.name}
                  className="w-full h-full object-cover object-top"
                  decoding="async"
                  draggable={false}
                />
              </div>

              {/* Center Upscaled Hero Portrait */}
              <div
                className="absolute top-0 left-1/2 w-[56%] max-w-[290px] aspect-[3/4] overflow-hidden"
                style={{
                  transform: isHovered
                    ? 'translate3d(calc(-50% + var(--mx, 0) * 7px), calc(var(--my, 0) * 5px), 0) scale(1.03)'
                    : 'translate3d(calc(-50% + var(--mx, 0) * 7px), calc(var(--my, 0) * 5px), 0)',
                  maskImage: 'radial-gradient(ellipse 50% 54% at 50% 42%, black 46%, transparent 98%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 50% 54% at 50% 42%, black 46%, transparent 98%)',
                }}
              >
                <img
                  src={cast.primary.src}
                  alt={cast.primary.name}
                  className="w-full h-full object-cover object-top"
                  decoding="async"
                  draggable={false}
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: isThanaric
                      ? 'linear-gradient(180deg, rgba(245,166,75,0.05) 0%, transparent 50%, rgba(160,32,26,0.42) 100%)'
                      : isXyntaria
                        ? 'linear-gradient(180deg, rgba(52,211,153,0.08) 0%, transparent 50%, rgba(20,83,45,0.48) 100%)'
                        : 'linear-gradient(180deg, rgba(125,211,252,0.08) 0%, transparent 50%, rgba(14,76,122,0.42) 100%)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Bottom Scrim */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%]"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, rgba(5,8,15,0.8) 44%, rgba(5,8,15,0.97) 100%)',
            }}
          />

          {/* Strictly contained lower billing & CTA */}
          <div className="absolute inset-x-0 bottom-6 md:bottom-[74px] flex flex-col items-center text-center px-4 z-10 overflow-hidden">
            <div
              className={`text-[10px] font-mono-hud uppercase tracking-[0.2em] mb-1 max-w-full truncate ${
                isThanaric ? 'text-amber-300' : isXyntaria ? 'text-emerald-300' : 'text-sky-300'
              }`}
            >
              {cast.eyebrow}
            </div>
            <h2
              className="text-xl sm:text-2xl xl:text-[28px] font-black uppercase tracking-[0.05em] text-slate-50 leading-tight max-w-full truncate"
              style={{
                textShadow: isThanaric
                  ? '0 4px 20px rgba(201,59,46,0.5)'
                  : isXyntaria
                    ? '0 4px 20px rgba(34,197,94,0.45)'
                    : '0 4px 20px rgba(56,189,248,0.45)',
              }}
            >
              {cast.headline}
            </h2>
            <div className="mt-1 text-[11px] font-mono-hud uppercase tracking-[0.12em] text-slate-300/90 max-w-full truncate">
              {cast.primary.name} · {cast.primary.title}
            </div>
            <p className="mt-2 text-xs text-slate-300/90 max-w-xs leading-relaxed line-clamp-2">
              {cast.subline}
            </p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 text-[10px] font-mono-hud uppercase tracking-wider text-slate-200 max-w-full">
              {cast.traits.map((t) => (
                <span
                  key={t}
                  className={`px-2 py-0.5 border ${
                    isThanaric
                      ? 'border-amber-500/35 bg-red-950/50 text-amber-100'
                      : isXyntaria
                        ? 'border-emerald-400/40 bg-emerald-950/55 text-emerald-100'
                        : 'border-sky-400/35 bg-sky-950/50 text-sky-100'
                  }`}
                >
                  {t}
                </span>
              ))}
            </div>

            <div
              className={`mt-4 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] flex items-center gap-2 transition-transform duration-200 group-hover:scale-105 ${
                isThanaric
                  ? 'hud-btn-primary-thanaric'
                  : isXyntaria
                    ? 'hud-btn-primary-xyntaria'
                    : 'hud-btn-primary-vanati'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Command {FACTIONS[side].shortName}
              <ChevronRight className="w-4 h-4" />
            </div>
          </div>
        </div>
      );
    };

    return (
      <div
        ref={hostRef}
        className="fixed inset-0 z-30 flex flex-col bg-[#04070d] overflow-hidden"
        onMouseMove={onMouseMove}
      >
        <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden hud-scroll pt-16 pb-20 md:pt-0 md:pb-0">
          {renderPosterSide('thanaric')}

          {/* Divider 1 (Thanaric | Xyntaria) */}
          <div className="hidden md:block absolute top-0 bottom-0 left-1/3 -translate-x-1/2 w-[2px] pointer-events-none z-20">
            <div
              className="w-full h-full"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(228,180,79,0.85) 28%, rgba(255,255,255,0.9) 50%, rgba(52,211,153,0.85) 72%, transparent 100%)',
                boxShadow: '0 0 16px rgba(228,180,79,0.4), 0 0 16px rgba(52,211,153,0.4)',
              }}
            />
          </div>

          {renderPosterSide('xyntaria')}

          {/* Divider 2 (Xyntaria | Vanati) */}
          <div className="hidden md:block absolute top-0 bottom-0 left-2/3 -translate-x-1/2 w-[2px] pointer-events-none z-20">
            <div
              className="w-full h-full"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(52,211,153,0.85) 28%, rgba(255,255,255,0.9) 50%, rgba(56,189,248,0.85) 72%, transparent 100%)',
                boxShadow: '0 0 16px rgba(52,211,153,0.4), 0 0 16px rgba(56,189,248,0.4)',
              }}
            />
          </div>

          {renderPosterSide('vanati')}
        </div>

        {/* Top Overlay Header */}
        <div className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#04070d]/95 via-[#04070d]/70 to-transparent md:bg-none pointer-events-none">
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              setStage('conquest_system');
            }}
            className="pointer-events-auto hud-btn px-3 sm:px-3.5 py-2 text-xs font-medium uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <div className="text-center">
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.24em] sm:tracking-[0.32em] text-slate-300/85">
              Galactic Conquest
            </div>
            <div className="text-sm sm:text-lg font-bold uppercase tracking-[0.14em] sm:tracking-[0.18em] text-slate-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              Choose Your Allegiance
            </div>
          </div>

          <div className="w-12 sm:w-[82px]" />
        </div>

        {/* Bottom Difficulty Bar */}
        <div className="fixed bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-16px)] sm:w-auto z-30 flex flex-wrap items-center justify-center gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#060a14]/95 border border-slate-700/75">
          <Shield className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
          <span className="text-[10px] font-mono-hud uppercase tracking-[0.18em] text-slate-400 mr-1">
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
              className={`px-3 py-1 text-[11px] uppercase tracking-wider border cursor-pointer transition-colors ${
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
      ref={hostRef}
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
          Three powers locked in war across forty-seven star sectors. Command the line or launch a custom naval clash.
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
