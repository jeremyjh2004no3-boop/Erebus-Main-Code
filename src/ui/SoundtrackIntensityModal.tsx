import React, { useEffect, useMemo, useState } from 'react';
import { Activity, RotateCcw, Sliders, Volume2, X } from 'lucide-react';
import {
  SOUNDTRACK_INTENSITY_DEFAULTS,
  SOUNDTRACK_INTENSITY_PRESETS,
  type GameSettings,
  type SoundtrackIntensityPresetId,
} from '../engine/gameSettings';
import { audio } from '../engine/audio';

interface SoundtrackIntensityModalProps {
  open: boolean;
  gs: GameSettings;
  onUpdateGs: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}

const PRESET_ORDER: Array<Exclude<SoundtrackIntensityPresetId, 'custom'>> = [
  'balanced',
  'war_horns',
  'deep_space',
  'cinematic',
];

const FREQ_MIN = 20;
const FREQ_MAX = 12000;
const DB_MIN = -12;
const DB_MAX = 12;

function freqToX(freq: number, width: number): number {
  const norm = (Math.log10(freq) - Math.log10(FREQ_MIN)) / (Math.log10(FREQ_MAX) - Math.log10(FREQ_MIN));
  return Math.max(0, Math.min(width, norm * width));
}

function dbToY(db: number, height: number): number {
  const clamped = Math.max(DB_MIN, Math.min(DB_MAX, db));
  return height * (1 - (clamped - DB_MIN) / (DB_MAX - DB_MIN));
}

/** Smooth low-shelf approximation in dB matching Web Audio lowshelf filter shape. */
function lowShelfDbAt(freq: number, cutoffHz: number, gainDb: number): number {
  const ratio = Math.pow(freq / Math.max(20, cutoffHz), 2.1);
  return gainDb / (1 + ratio);
}

/** Smooth peaking EQ approximation in dB matching Q ~ 0.9. */
function peakingDbAt(freq: number, centerHz: number, gainDb: number, q = 0.9): number {
  const octaves = Math.log2(freq / Math.max(20, centerHz));
  const width = 1.05 / Math.max(0.3, q);
  return gainDb * Math.exp(-Math.pow(octaves / width, 2));
}

export const SoundtrackIntensityModal: React.FC<SoundtrackIntensityModalProps> = ({
  open,
  gs,
  onUpdateGs,
  onClose,
}) => {
  const [previewIntensity, setPreviewIntensity] = useState(0.5);

  useEffect(() => {
    if (!open) {
      audio.setPreviewIntensityOverride(null);
      return;
    }
    return () => {
      audio.setPreviewIntensityOverride(null);
    };
  }, [open]);

  const effectiveGainCalc = useMemo(() => {
    const intensity = previewIntensity;
    const balanceTilt = gs.hornDroneBalance;
    const dynamicMult = gs.dynamicIntensityEnabled ? 1 : 0;
    const hornDb = Math.max(
      -12,
      Math.min(10, (gs.combatHornsGain - 1) * 11 + balanceTilt * 5.5 + (intensity - 0.5) * 4.5 * dynamicMult),
    );
    const droneDb = Math.max(
      -12,
      Math.min(10, (gs.ambientDroneGain - 1) * 11 - balanceTilt * 5.5 + (0.5 - intensity) * 4.0 * dynamicMult),
    );
    return { hornDb, droneDb };
  }, [gs.ambientDroneGain, gs.combatHornsGain, gs.dynamicIntensityEnabled, gs.hornDroneBalance, previewIntensity]);

  const curveData = useMemo(() => {
    const w = 520;
    const h = 148;
    const samples = 72;
    const dronePts: string[] = [];
    const hornPts: string[] = [];
    const sumPts: string[] = [];
    const droneFillPts: string[] = [];
    const hornFillPts: string[] = [];

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const freq = FREQ_MIN * Math.pow(FREQ_MAX / FREQ_MIN, t);
      const x = freqToX(freq, w);
      const dDb = lowShelfDbAt(freq, gs.ambientDroneCutoff, effectiveGainCalc.droneDb);
      const hDb = peakingDbAt(freq, gs.combatHornsFreq, effectiveGainCalc.hornDb, 0.9);
      const sDb = Math.max(DB_MIN, Math.min(DB_MAX, dDb + hDb));

      const dy = dbToY(dDb, h);
      const hy = dbToY(hDb, h);
      const sy = dbToY(sDb, h);

      dronePts.push(`${x.toFixed(1)},${dy.toFixed(1)}`);
      hornPts.push(`${x.toFixed(1)},${hy.toFixed(1)}`);
      sumPts.push(`${x.toFixed(1)},${sy.toFixed(1)}`);
      droneFillPts.push(`${x.toFixed(1)},${dy.toFixed(1)}`);
      hornFillPts.push(`${x.toFixed(1)},${hy.toFixed(1)}`);
    }

    const baseY = dbToY(0, h).toFixed(1);
    return {
      w,
      h,
      baseY,
      dronePath: `M ${dronePts.join(' L ')}`,
      hornPath: `M ${hornPts.join(' L ')}`,
      sumPath: `M ${sumPts.join(' L ')}`,
      droneArea: `M 0,${baseY} L ${droneFillPts.join(' L ')} L ${w},${baseY} Z`,
      hornArea: `M 0,${baseY} L ${hornFillPts.join(' L ')} L ${w},${baseY} Z`,
      droneMarkerX: freqToX(gs.ambientDroneCutoff, w),
      droneMarkerY: dbToY(lowShelfDbAt(gs.ambientDroneCutoff, gs.ambientDroneCutoff, effectiveGainCalc.droneDb), h),
      hornMarkerX: freqToX(gs.combatHornsFreq, w),
      hornMarkerY: dbToY(peakingDbAt(gs.combatHornsFreq, gs.combatHornsFreq, effectiveGainCalc.hornDb, 0.9), h),
    };
  }, [effectiveGainCalc.droneDb, effectiveGainCalc.hornDb, gs.ambientDroneCutoff, gs.combatHornsFreq]);

  if (!open) return null;

  const applyPreset = (presetId: Exclude<SoundtrackIntensityPresetId, 'custom'>) => {
    const p = SOUNDTRACK_INTENSITY_PRESETS[presetId];
    audio.playUiClick(620);
    onUpdateGs({
      soundtrackPreset: presetId,
      hornDroneBalance: p.hornDroneBalance,
      combatHornsGain: p.combatHornsGain,
      combatHornsFreq: p.combatHornsFreq,
      ambientDroneGain: p.ambientDroneGain,
      ambientDroneCutoff: p.ambientDroneCutoff,
      dynamicIntensityEnabled: p.dynamicIntensityEnabled,
    });
  };

  const tweakField = (partial: Partial<GameSettings>) => {
    onUpdateGs({ ...partial, soundtrackPreset: 'custom' });
  };

  const fmtDb = (db: number) => `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
  const balanceLabel =
    Math.abs(gs.hornDroneBalance) < 0.05
      ? 'Centered'
      : gs.hornDroneBalance > 0
        ? `Horns +${Math.round(gs.hornDroneBalance * 100)}%`
        : `Drone +${Math.round(Math.abs(gs.hornDroneBalance) * 100)}%`;

  const freqTicks = [
    { f: 40, label: '40' },
    { f: 100, label: '100' },
    { f: 250, label: '250' },
    { f: 650, label: '650' },
    { f: 1250, label: '1.2k' },
    { f: 3000, label: '3k' },
    { f: 8000, label: '8k' },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(3, 6, 12, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Battle Soundtrack Intensity Controller"
      data-testid="soundtrack-intensity-modal"
      onClick={() => {
        audio.setPreviewIntensityOverride(null);
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-xl border border-sky-500/45 bg-[#070d18] text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0b1322]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-sky-300/80">
                Dual-Band Soundtrack Shaping
              </div>
              <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-50 truncate">
                Battle Soundtrack Intensity Controller
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="soundtrack-active-preset-badge"
              className={`px-2 py-0.5 rounded border text-[9px] font-mono uppercase tracking-wider ${
                gs.soundtrackPreset === 'custom'
                  ? 'border-amber-400/60 bg-amber-950/50 text-amber-200'
                  : 'border-sky-400/50 bg-sky-950/50 text-sky-200'
              }`}
            >
              {gs.soundtrackPreset === 'custom'
                ? 'Custom'
                : SOUNDTRACK_INTENSITY_PRESETS[gs.soundtrackPreset].label}
            </span>
            <button
              type="button"
              aria-label="Close soundtrack intensity controller"
              onClick={() => {
                audio.setPreviewIntensityOverride(null);
                onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="hud-scroll flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Live EQ Curve Visualizer */}
          <div className="rounded-lg border border-slate-800 bg-[#040811] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-wider">
                <span className="flex items-center gap-1.5 text-cyan-300">
                  <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" />
                  Ambient Drone ({fmtDb(effectiveGainCalc.droneDb)})
                </span>
                <span className="flex items-center gap-1.5 text-amber-300">
                  <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                  Combat Horns ({fmtDb(effectiveGainCalc.hornDb)})
                </span>
              </div>
              <span className="text-[9px] font-mono text-slate-500 uppercase tracking-wider">
                Live Dual-Band Response
              </span>
            </div>

            <svg
              viewBox={`0 0 ${curveData.w} ${curveData.h}`}
              className="w-full h-[140px] block overflow-visible"
              data-testid="soundtrack-eq-svg"
              aria-label="Dual-band frequency response curve"
            >
              {/* Grid lines */}
              {[-6, 0, 6].map((db) => {
                const y = dbToY(db, curveData.h);
                return (
                  <g key={db}>
                    <line
                      x1={0}
                      y1={y}
                      x2={curveData.w}
                      y2={y}
                      stroke={db === 0 ? '#334155' : '#1e293b'}
                      strokeDasharray={db === 0 ? undefined : '4 4'}
                      strokeWidth={db === 0 ? 1.2 : 1}
                    />
                    <text
                      x={4}
                      y={y - 3}
                      fill="#64748b"
                      fontSize={9}
                      fontFamily="monospace"
                    >
                      {db > 0 ? `+${db}` : db}dB
                    </text>
                  </g>
                );
              })}
              {freqTicks.map((tk) => {
                const x = freqToX(tk.f, curveData.w);
                return (
                  <g key={tk.f}>
                    <line x1={x} y1={0} x2={x} y2={curveData.h} stroke="#0f172a" strokeWidth={1} />
                    <text
                      x={x}
                      y={curveData.h - 3}
                      fill="#64748b"
                      fontSize={9}
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      {tk.label}
                    </text>
                  </g>
                );
              })}

              {/* Band Areas */}
              <path d={curveData.droneArea} fill="rgba(34,211,238,0.14)" />
              <path d={curveData.hornArea} fill="rgba(251,191,36,0.14)" />

              {/* Individual Curves */}
              <path d={curveData.dronePath} fill="none" stroke="#22d3ee" strokeWidth={1.75} opacity={0.9} />
              <path d={curveData.hornPath} fill="none" stroke="#fbbf24" strokeWidth={1.75} opacity={0.9} />

              {/* Combined Response */}
              <path d={curveData.sumPath} fill="none" stroke="#e2e8f0" strokeWidth={2} />

              {/* Center / Cutoff Markers */}
              <circle
                cx={curveData.droneMarkerX}
                cy={curveData.droneMarkerY}
                r={4.5}
                fill="#06b6d4"
                stroke="#ecfeff"
                strokeWidth={1.5}
              />
              <circle
                cx={curveData.hornMarkerX}
                cy={curveData.hornMarkerY}
                r={4.5}
                fill="#f59e0b"
                stroke="#fffbeb"
                strokeWidth={1.5}
              />
            </svg>
          </div>

          {/* Presets */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-400">
              Frequency Balance Presets
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESET_ORDER.map((pid) => {
                const p = SOUNDTRACK_INTENSITY_PRESETS[pid];
                const active = gs.soundtrackPreset === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    data-testid={`soundtrack-preset-${pid}`}
                    onClick={() => applyPreset(pid)}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                        : 'bg-[#0b1322] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider">{p.label}</div>
                    <div className="text-[9px] text-slate-400 mt-0.5 leading-snug">{p.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horns <-> Drone Crossfader */}
          <div className="rounded-lg border border-slate-800 bg-[#0b1322]/85 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">
                  Horns ↔ Ambient Drone Balance
                </div>
                <div className="text-[10px] text-slate-400">
                  Tilt orchestral mix between deep space sub-bass and battle brass presence.
                </div>
              </div>
              <span
                data-testid="soundtrack-balance-value"
                className="text-xs font-mono font-bold text-sky-300 tabular-nums shrink-0"
              >
                {balanceLabel}
              </span>
            </div>
            <input
              type="range"
              data-testid="soundtrack-balance-slider"
              min={-1}
              max={1}
              step={0.02}
              value={gs.hornDroneBalance}
              onChange={(e) => tweakField({ hornDroneBalance: parseFloat(e.target.value) })}
              className="aaa-slider w-full"
            />
            <div className="flex justify-between text-[9px] font-mono uppercase tracking-wider text-slate-500">
              <span className="text-cyan-400/80">Ambient Drone</span>
              <span>Neutral</span>
              <span className="text-amber-400/80">Combat Horns</span>
            </div>
          </div>

          {/* Dual-Band Detailed Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Combat Horns Band */}
            <div className="rounded-lg border border-amber-500/30 bg-[#14100b]/75 p-3 space-y-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-amber-300">
                Combat Horns Band (Peaking)
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono">
                  <span className="text-slate-300 uppercase">Horn Level</span>
                  <span className="text-amber-300 tabular-nums">{Math.round(gs.combatHornsGain * 100)}%</span>
                </div>
                <input
                  type="range"
                  data-testid="soundtrack-horns-gain-slider"
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={gs.combatHornsGain}
                  onChange={(e) => tweakField({ combatHornsGain: parseFloat(e.target.value) })}
                  className="aaa-slider w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono">
                  <span className="text-slate-300 uppercase">Presence Frequency</span>
                  <span className="text-amber-300 tabular-nums">{Math.round(gs.combatHornsFreq)} Hz</span>
                </div>
                <input
                  type="range"
                  data-testid="soundtrack-horns-freq-slider"
                  min={650}
                  max={2600}
                  step={10}
                  value={gs.combatHornsFreq}
                  onChange={(e) => tweakField({ combatHornsFreq: parseFloat(e.target.value) })}
                  className="aaa-slider w-full"
                />
              </div>
            </div>

            {/* Ambient Space Drone Band */}
            <div className="rounded-lg border border-cyan-500/30 bg-[#07131a]/75 p-3 space-y-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-cyan-300">
                Ambient Drone Band (Low-Shelf)
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono">
                  <span className="text-slate-300 uppercase">Drone Level</span>
                  <span className="text-cyan-300 tabular-nums">{Math.round(gs.ambientDroneGain * 100)}%</span>
                </div>
                <input
                  type="range"
                  data-testid="soundtrack-drone-gain-slider"
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={gs.ambientDroneGain}
                  onChange={(e) => tweakField({ ambientDroneGain: parseFloat(e.target.value) })}
                  className="aaa-slider w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono">
                  <span className="text-slate-300 uppercase">Low-Shelf Cutoff</span>
                  <span className="text-cyan-300 tabular-nums">{Math.round(gs.ambientDroneCutoff)} Hz</span>
                </div>
                <input
                  type="range"
                  data-testid="soundtrack-drone-cutoff-slider"
                  min={80}
                  max={360}
                  step={5}
                  value={gs.ambientDroneCutoff}
                  onChange={(e) => tweakField({ ambientDroneCutoff: parseFloat(e.target.value) })}
                  className="aaa-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Dynamic Combat Scaling & Live Intensity Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="soundtrack-dynamic-toggle"
              onClick={() => {
                audio.playUiClick(600);
                tweakField({ dynamicIntensityEnabled: !gs.dynamicIntensityEnabled });
              }}
              className="rounded-lg border border-slate-800 bg-[#0b1322]/85 hover:border-slate-600 p-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-100">
                    Dynamic Combat Scaling
                  </div>
                  <div className="text-[10px] text-slate-400 leading-snug">
                    Auto-swell brass during heavy salvos and restore drone in lulls.
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 px-2 py-0.5 rounded border text-[9px] font-mono font-bold uppercase ${
                  gs.dynamicIntensityEnabled
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {gs.dynamicIntensityEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <div className="rounded-lg border border-slate-800 bg-[#0b1322]/85 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-slate-200 uppercase font-bold">Live Preview Intensity</span>
                <span className="text-sky-300 tabular-nums">{Math.round(previewIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                data-testid="soundtrack-preview-slider"
                min={0}
                max={1}
                step={0.01}
                value={previewIntensity}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setPreviewIntensity(val);
                  audio.setPreviewIntensityOverride(val);
                }}
                className="aaa-slider w-full"
              />
              <div className="flex justify-between text-[9px] font-mono text-slate-500 uppercase">
                <span>Ambient Lull</span>
                <span>Fleet Clash</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#0b1322]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="soundtrack-test-horn-btn"
              onClick={() => {
                audio.unlock();
                audio.previewHornCue();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-400/60 bg-amber-950/50 hover:bg-amber-900/60 text-amber-100 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" /> Test Horn Cue
            </button>
            <button
              type="button"
              onClick={() => {
                audio.playUiClick(520);
                onUpdateGs({ ...SOUNDTRACK_INTENSITY_DEFAULTS });
                setPreviewIntensity(0.5);
                audio.setPreviewIntensityOverride(null);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-900 hover:border-slate-500 text-slate-300 hover:text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
          <button
            type="button"
            data-testid="soundtrack-done-btn"
            onClick={() => {
              audio.playUiClick(640);
              audio.setPreviewIntensityOverride(null);
              onClose();
            }}
            className="px-4 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-black uppercase tracking-[0.14em] cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
