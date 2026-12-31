import { useEffect, useMemo, useRef } from 'react';
import { LOADING_TIPS } from '../data/battleConfig';
import loadingErebusDawn from '../assets/images/loading_erebus_dawn_1798642009864.jpg';
import loadingThanaricIronclads from '../assets/images/loading_thanaric_ironclads_1798642008029.jpg';
import loadingXyntariaBastion from '../assets/images/loading_xyntaria_bastion_1798642006944.jpg';
import loadingVanatiCarriers from '../assets/images/loading_vanati_carriers_1798642009252.jpg';
import loadingDronosFoundry from '../assets/images/loading_dronos_foundry_1798642007822.jpg';
import loadingObsidianRift from '../assets/images/loading_obsidian_rift_1798642010137.jpg';

export interface LoadingSlide {
  src: string;
  title: string;
  subtitle: string;
  accentClass: string;
  barClass: string;
}

export const LOADING_SLIDES: LoadingSlide[] = [
  {
    src: loadingErebusDawn,
    title: 'Erebus Core — First Light',
    subtitle: 'Erebus System · Dawn Horizon',
    accentClass: 'text-sky-300',
    barClass: 'bg-sky-400',
  },
  {
    src: loadingThanaricIronclads,
    title: 'Thanaric Ironclad Line',
    subtitle: 'Imperial Armada · Heavy Dreadnoughts',
    accentClass: 'text-amber-300',
    barClass: 'bg-amber-400',
  },
  {
    src: loadingXyntariaBastion,
    title: 'Xyntaria Combined Fleet',
    subtitle: 'United Federation · Orbital Defense',
    accentClass: 'text-emerald-300',
    barClass: 'bg-emerald-400',
  },
  {
    src: loadingVanatiCarriers,
    title: 'Vanati Automated Ring',
    subtitle: 'Corporate Directorate · Carrier Yards',
    accentClass: 'text-sky-300',
    barClass: 'bg-sky-300',
  },
  {
    src: loadingDronosFoundry,
    title: 'Foundry-01 — Awakening',
    subtitle: 'Dronos Crusaders · Industrial Armada',
    accentClass: 'text-orange-300',
    barClass: 'bg-orange-400',
  },
  {
    src: loadingObsidianRift,
    title: 'Standoff in the Rift',
    subtitle: 'Obsidian Rift · Fleet Engagement',
    accentClass: 'text-violet-300',
    barClass: 'bg-violet-300',
  },
];

// Deterministic lightweight foreground dust motes for crisp 2.5D depth parallax
const PARALLAX_MOTES = [
  { left: '12%', top: '22%', size: 2.5, opacity: 0.45 },
  { left: '28%', top: '68%', size: 3.5, opacity: 0.32 },
  { left: '44%', top: '16%', size: 2, opacity: 0.5 },
  { left: '58%', top: '74%', size: 3, opacity: 0.38 },
  { left: '72%', top: '28%', size: 2.5, opacity: 0.42 },
  { left: '86%', top: '52%', size: 3.5, opacity: 0.28 },
  { left: '19%', top: '48%', size: 2, opacity: 0.46 },
  { left: '66%', top: '14%', size: 3, opacity: 0.35 },
  { left: '79%', top: '79%', size: 2, opacity: 0.48 },
  { left: '36%', top: '34%', size: 2.5, opacity: 0.3 },
  { left: '91%', top: '24%', size: 2, opacity: 0.4 },
  { left: '7%', top: '76%', size: 3, opacity: 0.34 },
];

interface LoadingOverlayProps {
  visible: boolean;
  progress: number; // 0..100 real step progress
  label: string;
  phase?: string;
  tipIndex: number;
}

export function LoadingOverlay({ visible, progress, label, phase, tipIndex }: LoadingOverlayProps) {
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const hazeLayerRef = useRef<HTMLDivElement | null>(null);
  const motesLayerRef = useRef<HTMLDivElement | null>(null);
  const cardLayerRef = useRef<HTMLDivElement | null>(null);

  const slideIndex = useMemo(
    () => Math.abs(tipIndex) % LOADING_SLIDES.length,
    [tipIndex],
  );
  const slide = LOADING_SLIDES[slideIndex];
  const tip = LOADING_TIPS[Math.abs(tipIndex) % LOADING_TIPS.length];
  const pct = Math.max(0, Math.min(100, Math.round(progress)));

  // Preload all loading paintings once at idle so scene switches are instant
  useEffect(() => {
    const imgs = LOADING_SLIDES.map((s) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = s.src;
      return img;
    });
    return () => {
      void imgs;
    };
  }, []);

  // Optimized 2.5D cursor-parallax loop: zero React re-renders, GPU transforms only
  useEffect(() => {
    if (!visible) return;

    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let rafId = 0;
    let lastTime = performance.now();

    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      target.x = ((e.clientX / w) - 0.5) * 2;
      target.y = ((e.clientY / h) - 0.5) * 2;
    };

    const onPointerLeave = () => {
      target.x = 0;
      target.y = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const smooth = 1 - Math.exp(-7.5 * dt);
      current.x += (target.x - current.x) * smooth;
      current.y += (target.y - current.y) * smooth;

      // Gentle ambient breathing motion so scene feels alive even before cursor moves
      const t = now * 0.00045;
      const driftX = Math.sin(t) * 6;
      const driftY = Math.cos(t * 0.8) * 3.5;

      const bgEl = bgLayerRef.current;
      if (bgEl) {
        const bx = -current.x * 22 + driftX;
        const by = -current.y * 14 + driftY;
        const ry = current.x * 2.4;
        const rx = -current.y * 1.8;
        bgEl.style.transform = `perspective(1200px) translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0) scale3d(1.09, 1.09, 1) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      }

      const hazeEl = hazeLayerRef.current;
      if (hazeEl) {
        const hx = -current.x * 34 + driftX * 1.4;
        const hy = -current.y * 20 + driftY * 1.2;
        hazeEl.style.transform = `translate3d(${hx.toFixed(2)}px, ${hy.toFixed(2)}px, 0) scale3d(1.12, 1.12, 1)`;
      }

      const motesEl = motesLayerRef.current;
      if (motesEl) {
        const mx = current.x * 46 - driftX * 1.6;
        const my = current.y * 28 - driftY * 1.3;
        motesEl.style.transform = `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0)`;
      }

      const cardEl = cardLayerRef.current;
      if (cardEl) {
        const cx = current.x * 7;
        const cy = current.y * 4;
        cardEl.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [visible, slideIndex]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${label}`}
      data-testid="loading-overlay"
      className="fixed inset-0 z-50 overflow-hidden bg-[#04070d] select-none"
    >
      {/* Layer 1: 2.5D Tilted Key Art Plane */}
      <div
        ref={bgLayerRef}
        className="pointer-events-none absolute inset-[-24px] will-change-transform"
        style={{
          transform: 'perspective(1200px) scale3d(1.09, 1.09, 1)',
          transformOrigin: 'center center',
        }}
      >
        <img
          src={slide.src}
          alt={slide.title}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-cover"
        />
      </div>

      {/* Layer 2: Mid-depth Atmospheric Light Haze */}
      <div
        ref={hazeLayerRef}
        className="pointer-events-none absolute inset-[-32px] will-change-transform opacity-45"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 24% 26%, rgba(148,197,255,0.20) 0%, transparent 62%), radial-gradient(ellipse 56% 52% at 80% 66%, rgba(251,191,36,0.14) 0%, transparent 66%)',
        }}
      />

      {/* Layer 3: Foreground Parallax Dust & Star Motes */}
      <div
        ref={motesLayerRef}
        className="pointer-events-none absolute inset-[-20px] will-change-transform"
      >
        {PARALLAX_MOTES.map((m, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-slate-100"
            style={{
              left: m.left,
              top: m.top,
              width: m.size,
              height: m.size,
              opacity: m.opacity,
              boxShadow: '0 0 8px rgba(226,232,240,0.65)',
            }}
          />
        ))}
      </div>

      {/* Soft cinematic edge vignette & bottom scrim for razor-sharp UI readability */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, transparent 32%, rgba(4,7,13,0.45) 72%, rgba(3,5,10,0.88) 100%), linear-gradient(180deg, rgba(4,7,13,0.42) 0%, transparent 22%, transparent 56%, rgba(3,6,12,0.92) 100%)',
        }}
      />

      {/* Top-Left Artwork Caption */}
      <div className="pointer-events-none fixed top-6 left-6 sm:top-8 sm:left-8 z-10">
        <div className={`text-[10px] sm:text-[11px] font-mono-hud uppercase tracking-[0.22em] ${slide.accentClass}`}>
          {slide.subtitle}
        </div>
        <div className="mt-1 text-base sm:text-xl font-bold tracking-[0.04em] text-slate-50 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
          {slide.title}
        </div>
      </div>

      {/* Bottom Progress & Tactical Tip Bar (subtle foreground counter-parallax) */}
      <div
        ref={cardLayerRef}
        className="fixed inset-x-0 bottom-0 z-10 px-6 pb-7 sm:px-10 sm:pb-9 will-change-transform"
      >
        <div className="max-w-4xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3">
            <div>
              <div className={`text-[10px] font-mono-hud uppercase tracking-[0.24em] ${slide.accentClass}`}>
                Transitioning Sector
              </div>
              <div className="text-lg sm:text-2xl font-bold text-slate-50 tracking-[0.02em]">
                {label}
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm font-mono-hud text-slate-200 font-semibold tabular-nums">
              {phase && (
                <span className="text-[11px] uppercase tracking-[0.14em] text-slate-300/90 font-normal">
                  {phase}
                </span>
              )}
              <span>{pct}%</span>
            </div>
          </div>

          <div className="h-[3px] w-full bg-slate-800/85 overflow-hidden">
            <div
              className={`h-full ${slide.barClass} transition-[width] duration-150 ease-out`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="mt-3 text-xs sm:text-[13px] text-slate-200/85 leading-relaxed max-w-2xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
            <span className={`font-mono-hud font-semibold uppercase tracking-[0.16em] text-[10px] mr-2 ${slide.accentClass}`}>
              Tip
            </span>
            {tip}
          </p>
        </div>
      </div>
    </div>
  );
}
