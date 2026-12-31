import { useEffect, useState } from 'react';
import { getCachedShipThumbnail, subscribeShipThumbnail } from '../render3d/shipThumbnailCache';

interface ShipThumbnailCardProps {
  unitId: string;
  name: string;
  classLabel: string;
  accentColor: string;
  /** Optional ship count badge (top-right, used in Fleet Selection strips) */
  count?: number;
  /** Optional average hull percentage bar (bottom strip, used in Fleet Selection strips) */
  avgHullPct?: number;
  /** Optional credit cost displayed small at bottom-right of portrait (used in Skirmish Reinforcements) */
  priceCr?: number;
  /** Active / highlighted state for selected cards */
  active?: boolean;
  /** Muted state (e.g. unaffordable reinforcement or unselected preview card) */
  muted?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  title?: string;
  testId?: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function ShipThumbnailCard({
  unitId,
  name,
  classLabel,
  accentColor,
  count,
  avgHullPct,
  priceCr,
  active = false,
  muted = false,
  disabled = false,
  size = 'md',
  title,
  testId,
  onClick,
}: ShipThumbnailCardProps) {
  const [src, setSrc] = useState<string | null>(() => getCachedShipThumbnail(unitId));

  useEffect(() => {
    const cached = getCachedShipThumbnail(unitId);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(null);
    return subscribeShipThumbnail(unitId, (url) => setSrc(url), false);
  }, [unitId]);

  const hullColor =
    avgHullPct === undefined
      ? 'bg-emerald-400'
      : avgHullPct >= 75
        ? 'bg-emerald-400'
        : avgHullPct >= 40
          ? 'bg-amber-400'
          : 'bg-rose-500';

  const dims = size === 'sm' ? 'w-full h-[58px]' : 'w-[62px] h-[62px] shrink-0';
  const isPriceCard = priceCr !== undefined;

  return (
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      data-testid={testId}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick?.(e);
      }}
      title={title}
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 44%, ${accentColor}26 0%, rgba(7,13,24,0.97) 78%)`,
      }}
      className={`relative ${dims} border overflow-hidden flex flex-col justify-between text-left select-none transition-all group ${
        disabled
          ? 'border-slate-800/90 opacity-50 cursor-not-allowed'
          : active
            ? 'border-sky-400 shadow-[0_0_0_1px_rgba(56,189,248,0.45)] cursor-pointer hover:brightness-110'
            : muted
              ? 'border-slate-700/75 opacity-80 hover:opacity-100 hover:border-sky-400/75 cursor-pointer'
              : 'border-slate-700/85 hover:border-sky-400/85 cursor-pointer hover:brightness-110'
      }`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          draggable={false}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-contain block transition-transform duration-150 ${
            disabled ? '' : 'group-hover:scale-105'
          } ${isPriceCard ? 'p-1 pb-2.5' : 'p-0.5'}`}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-2 text-[9px] font-mono-hud uppercase tracking-wider text-slate-500">
          {classLabel.slice(0, 3)}
        </div>
      )}

      {isPriceCard ? (
        <>
          {/* Compact ship name across top edge */}
          <div className="relative z-10 w-full bg-gradient-to-b from-slate-950/90 via-slate-950/55 to-transparent px-1 pt-0.5 pb-1">
            <div className="text-[7.5px] font-mono-hud uppercase tracking-tight text-slate-200 truncate leading-none">
              {name}
            </div>
          </div>

          {/* Small credit price tucked into bottom-right corner of the thumbnail portrait */}
          <div className="relative z-10 w-full flex items-end justify-end p-0.5 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent">
            <span
              className={`px-1 py-px text-[8.5px] font-mono-hud font-bold leading-none tabular-nums border ${
                disabled
                  ? 'bg-slate-950/90 border-slate-800 text-slate-500'
                  : 'bg-[#050a14]/92 border-amber-500/45 text-amber-300'
              }`}
            >
              {priceCr}
            </span>
          </div>
        </>
      ) : (
        <>
          {/* Top-right Ship Count Badge */}
          <div className="relative z-10 self-end m-0.5 px-1 py-px bg-slate-950/90 border border-slate-600/80 text-[9.5px] font-mono-hud font-bold leading-none text-amber-200 tabular-nums">
            ×{count ?? 1}
          </div>

          {/* Bottom Name & Avg Hull Bar */}
          <div className="relative z-10 w-full bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent pt-2">
            <div className="px-1 pb-0.5 text-[8px] font-mono-hud uppercase tracking-tight text-slate-200 truncate text-center leading-tight">
              {name}
            </div>
            {avgHullPct !== undefined && (
              <div className="h-[2px] w-full bg-slate-800/90">
                <div
                  className={`h-full ${hullColor}`}
                  style={{ width: `${Math.max(4, Math.min(100, avgHullPct))}%` }}
                />
              </div>
            )}
          </div>
        </>
      )}
    </button>
  );
}
