import React, { useEffect, useState } from 'react';
import { Radio, ShieldAlert, X } from 'lucide-react';
import type { CommsMessage } from '../engine/comms';

interface CommsBannerProps {
  message: CommsMessage | null;
  onDismiss: () => void;
  className?: string;
}

export const CommsBanner: React.FC<CommsBannerProps> = ({
  message,
  onDismiss,
  className = '',
}) => {
  const [progress, setProgress] = useState(1);

  useEffect(() => {
    if (!message) {
      setProgress(0);
      return;
    }

    let elapsedMs = 0;
    let lastTs = performance.now();
    let rafId = 0;
    const tick = (ts: number) => {
      const dtMs = Math.max(0, Math.min(100, ts - lastTs));
      lastTs = ts;
      elapsedMs += dtMs;
      const remaining = Math.max(0, 1 - elapsedMs / message.durationMs);
      setProgress(remaining);
      if (remaining <= 0) {
        onDismiss();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [message?.id, message?.durationMs, onDismiss]);

  if (!message) return null;

  const isThanaric = message.faction === 'thanaric';
  const isXyntaria = message.faction === 'xyntaria';
  const isDronos = message.faction === 'dronos';
  const isKurax = message.faction === 'kurax';
  const accentBorder = message.isHostile
    ? isThanaric
      ? 'border-red-500/80'
      : isXyntaria
        ? 'border-emerald-500/80'
        : isDronos
          ? 'border-orange-500/80'
          : isKurax
            ? 'border-purple-500/80'
            : 'border-amber-400/80'
    : isThanaric
      ? 'border-red-500/65'
      : isXyntaria
        ? 'border-emerald-400/75'
        : isDronos
          ? 'border-orange-400/75'
          : isKurax
            ? 'border-purple-400/75'
            : 'border-sky-400/70';

  const stripeColor = message.isHostile
    ? isThanaric
      ? 'bg-red-500'
      : isXyntaria
        ? 'bg-emerald-400'
        : isDronos
          ? 'bg-orange-500'
          : isKurax
            ? 'bg-purple-500'
            : 'bg-amber-400'
    : isThanaric
      ? 'bg-amber-400'
      : isXyntaria
        ? 'bg-emerald-400'
        : isDronos
          ? 'bg-orange-400'
          : isKurax
            ? 'bg-purple-400'
            : 'bg-sky-400';

  const eyebrowColor = message.isHostile
    ? isThanaric
      ? 'text-red-300'
      : isXyntaria
        ? 'text-emerald-300'
        : isDronos
          ? 'text-orange-300'
          : isKurax
            ? 'text-purple-300'
            : 'text-amber-300'
    : isThanaric
      ? 'text-amber-300'
      : isXyntaria
        ? 'text-emerald-300'
        : isDronos
          ? 'text-orange-300'
          : isKurax
            ? 'text-purple-300'
            : 'text-sky-300';

  const frameBorder = isThanaric
    ? 'border-red-500/50'
    : isXyntaria
      ? 'border-emerald-400/55'
      : isDronos
        ? 'border-orange-400/55'
        : isKurax
          ? 'border-purple-400/55'
          : 'border-sky-400/50';
  const glowStyle = message.isHostile
    ? isThanaric
      ? 'shadow-[0_12px_32px_rgba(127,29,29,0.55)]'
      : isXyntaria
        ? 'shadow-[0_12px_32px_rgba(6,78,59,0.55)]'
        : isDronos
          ? 'shadow-[0_12px_32px_rgba(154,52,18,0.55)]'
          : isKurax
            ? 'shadow-[0_12px_32px_rgba(88,28,135,0.58)]'
            : 'shadow-[0_12px_32px_rgba(120,53,15,0.45)]'
    : isThanaric
      ? 'shadow-[0_10px_28px_rgba(15,23,42,0.75)]'
      : isXyntaria
        ? 'shadow-[0_10px_28px_rgba(6,78,59,0.5)]'
        : isDronos
          ? 'shadow-[0_10px_28px_rgba(154,52,18,0.48)]'
          : isKurax
            ? 'shadow-[0_10px_28px_rgba(88,28,135,0.52)]'
            : 'shadow-[0_10px_28px_rgba(8,47,73,0.55)]';

  const scanTint = message.isHostile
    ? 'hud-scan-hostile'
    : isThanaric
      ? 'hud-scan-thanaric'
      : isXyntaria
        ? 'hud-scan-xyntaria'
        : isDronos
          ? 'hud-scan-dronos'
          : isKurax
            ? 'hud-scan-kurax'
            : 'hud-scan-vanati';

  return (
    <div
      data-testid="comms-banner"
      data-comms-hostile={String(message.isHostile)}
      data-comms-event={message.eventType}
      data-comms-faction={message.faction}
      data-comms-role={message.role}
      className={`pointer-events-auto relative w-[288px] max-w-[calc(100vw-24px)] sm:w-[324px] bg-slate-950/96 border ${accentBorder} ${glowStyle} hud-scan-panel ${scanTint} anim-enter-left overflow-hidden select-none transition-all duration-200 ${className}`}
    >
      {/* Top tactical bar */}
      <div className={`h-[2px] w-full ${stripeColor}`} />

      <div className="flex items-stretch gap-2.5 p-2 pr-1.5">
        {/* Character portrait */}
        <div
          className={`relative shrink-0 w-[52px] h-[56px] sm:w-[56px] sm:h-[60px] bg-slate-900 border ${frameBorder} overflow-hidden`}
        >
          <img
            src={message.avatarSrc}
            alt={message.speakerName}
            className="w-full h-full object-cover object-top scale-100"
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.45) 3px)',
            }}
          />
          <div
            className={`pointer-events-none absolute bottom-0 inset-x-0 h-[2px] ${stripeColor}`}
          />
        </div>

        {/* Transmission copy */}
        <div className="min-w-0 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <div className={`flex items-center gap-1 text-[8.5px] font-mono uppercase tracking-[0.14em] ${eyebrowColor} truncate`}>
                {message.isHostile ? (
                  <ShieldAlert className="w-2.5 h-2.5 shrink-0 animate-pulse" />
                ) : (
                  <Radio className="w-2.5 h-2.5 shrink-0" />
                )}
                <span className="truncate">{message.channelLabel}</span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                title="Dismiss transmission"
                className="text-slate-400 hover:text-white p-0.5 -mr-0.5 -mt-0.5 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div className="mt-0.5 min-w-0">
              <div className="text-[11px] font-semibold tracking-wide text-slate-50 leading-tight truncate">
                {message.speakerName}
              </div>
              <div className="text-[8.5px] text-slate-400 leading-tight truncate">
                {message.speakerTitle}
              </div>
            </div>
          </div>

          <p className="mt-1 text-[10.5px] leading-[1.3] text-slate-200 font-normal">
            “{message.text}”
          </p>
        </div>
      </div>

      {/* Auto-dismiss timer bar */}
      <div className="h-[2px] w-full bg-slate-800/80">
        <div
          className={`h-full ${stripeColor} transition-none`}
          style={{ width: `${Math.round(progress * 1000) / 10}%` }}
        />
      </div>
    </div>
  );
};
