import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save, Trash2, X } from 'lucide-react';
import type { FactionId, FormationParams } from '../data/types';
import {
  BUILT_IN_FORMATION_PRESETS,
  createCustomPreset,
  formatVectorMode,
  FORMATION_SHAPES,
  getDefaultFormationParams,
  loadCustomFormationPresets,
  sanitizeFormationParams,
  saveCustomFormationPresets,
  type FormationPreset,
} from '../engine/formationPresets';
import { computeFormationSlots } from '../engine/movement';
import { audio } from '../engine/audio';

interface FormationPresetMenuProps {
  open: boolean;
  playerFaction: FactionId;
  activeParams: FormationParams;
  selectedCount: number;
  onApply: (params: FormationParams) => void;
  onClose: () => void;
}

const PREVIEW_FLEET = [
  { id: 'flag', shipClass: 'capital', radius: 46, halfLength: 74, halfWidth: 28 },
  { id: 'cru_a', shipClass: 'cruiser', radius: 34, halfLength: 52, halfWidth: 20 },
  { id: 'cru_b', shipClass: 'cruiser', radius: 34, halfLength: 52, halfWidth: 20 },
  { id: 'fri_a', shipClass: 'frigate', radius: 24, halfLength: 36, halfWidth: 15 },
  { id: 'fri_b', shipClass: 'frigate', radius: 24, halfLength: 36, halfWidth: 15 },
  { id: 'cor_a', shipClass: 'corvette', radius: 19, halfLength: 26, halfWidth: 11 },
  { id: 'cor_b', shipClass: 'corvette', radius: 19, halfLength: 26, halfWidth: 11 },
];

const PREVIEW_W = 308;
const PREVIEW_H = 166;

export function FormationPresetMenu({
  open,
  playerFaction,
  activeParams,
  selectedCount,
  onApply,
  onClose,
}: FormationPresetMenuProps) {
  const [customPresets, setCustomPresets] = useState<FormationPreset[]>(() =>
    loadCustomFormationPresets()
  );
  const [draft, setDraft] = useState<FormationParams>(() => sanitizeFormationParams(activeParams));
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(sanitizeFormationParams(activeParams));
    setSaveNotice(null);
    // Sync strictly when the dialog opens so periodic HUD snapshots never overwrite in-progress edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const accentHex =
    playerFaction === 'thanaric'
      ? '#f59e0b'
      : playerFaction === 'xyntaria'
        ? '#10b981'
        : playerFaction === 'dronos'
          ? '#f97316'
          : playerFaction === 'kurax'
            ? '#c084fc'
            : '#38bdf8';

  const allPresets = useMemo(
    () => [...BUILT_IN_FORMATION_PRESETS, ...customPresets],
    [customPresets]
  );

  // Live SVG projection of actual computeFormationSlots geometry (facing UP: -PI/2)
  const preview = useMemo(() => {
    const raw = computeFormationSlots(
      PREVIEW_FLEET,
      0,
      0,
      -Math.PI / 2,
      draft.baseShape,
      draft
    );
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const sl of raw) {
      if (sl.x < minX) minX = sl.x;
      if (sl.x > maxX) maxX = sl.x;
      if (sl.y < minY) minY = sl.y;
      if (sl.y > maxY) maxY = sl.y;
    }
    const padWorld = 185;
    const worldW = Math.max(680, maxX - minX + padWorld * 2);
    const worldH = Math.max(420, maxY - minY + padWorld * 2);
    const scale = Math.min((PREVIEW_W - 28) / worldW, (PREVIEW_H - 28) / worldH);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;

    const classById = new Map(PREVIEW_FLEET.map((s) => [s.id, s.shipClass]));

    return raw.map((sl) => {
      const sx = PREVIEW_W * 0.5 + (sl.x - cx) * scale;
      const sy = PREVIEW_H * 0.54 + (sl.y - cy) * scale;
      const shipClass = classById.get(sl.id) ?? 'frigate';
      const len = shipClass === 'capital' ? 14 : shipClass === 'cruiser' ? 11 : shipClass === 'frigate' ? 9 : 7;
      const wid = shipClass === 'capital' ? 5.5 : shipClass === 'cruiser' ? 4.4 : 3.5;
      const deg = (sl.heading * 180) / Math.PI;
      const vecLen = 19 + (shipClass === 'capital' ? 4 : 0);
      const ex = sx + Math.cos(sl.heading) * vecLen;
      const ey = sy + Math.sin(sl.heading) * vecLen;
      return { id: sl.id, sx, sy, ex, ey, len, wid, deg, shipClass };
    });
  }, [draft]);

  if (!open) return null;

  const updateDraft = (patch: Partial<FormationParams>) => {
    setSelectedPresetId(null);
    setSaveNotice(null);
    setDraft((cur) => sanitizeFormationParams({ ...cur, ...patch }));
  };

  const handleSelectPreset = (preset: FormationPreset) => {
    audio.playUiClick(620);
    setSelectedPresetId(preset.id);
    setDraft(sanitizeFormationParams(preset.params));
    setSaveNotice(null);
  };

  const handleSavePreset = (e?: React.FormEvent) => {
    e?.preventDefault();
    const label = newName.trim();
    if (!label) {
      setSaveNotice('Enter a name first.');
      return;
    }
    const existing = customPresets.find(
      (p) => p.name.toLowerCase() === label.toLowerCase()
    );
    const saved = createCustomPreset(label, draft, existing?.id);
    const next = existing
      ? customPresets.map((p) => (p.id === existing.id ? saved : p))
      : [...customPresets, saved];
    setCustomPresets(next);
    saveCustomFormationPresets(next);
    setSelectedPresetId(saved.id);
    setNewName('');
    setSaveNotice(existing ? `Updated "${saved.name}".` : `Saved "${saved.name}".`);
    audio.playUiClick(760);
  };

  const handleDeletePreset = (id: string) => {
    audio.playUiClick(420);
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    saveCustomFormationPresets(next);
    if (selectedPresetId === id) setSelectedPresetId(null);
    setSaveNotice('Preset removed.');
  };

  const handleReset = () => {
    audio.playUiClick(520);
    setSelectedPresetId(null);
    setDraft(getDefaultFormationParams(draft.baseShape));
    setSaveNotice(null);
  };

  const handleApply = () => {
    audio.playUiClick(700);
    onApply(sanitizeFormationParams(draft));
  };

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

  return (
    <div
      role="dialog"
      aria-label="Formation Presets"
      data-testid="formation-preset-menu"
      className={`hud-panel hud-scan-panel ${scanClass} anim-enter-bottom pointer-events-auto flex flex-col max-h-[58dvh] md:max-h-none w-[668px] max-w-[calc(100vw-16px)] border border-slate-700/90 bg-[#070d18]/95 text-slate-100 shadow-2xl`}
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-800/90">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-50">
            Formation Presets
          </h2>
          <p className="text-[11px] text-slate-400">
            Customize fleet spacing, stagger depth, and attack vectors
            {selectedCount > 0 ? ` · ${selectedCount} selected` : ' · applies to next order'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close formation presets"
          className="p-1.5 text-slate-400 hover:text-white border border-transparent hover:border-slate-700 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto hud-scroll md:overflow-visible grid grid-cols-1 md:grid-cols-[260px_1fr] divide-y md:divide-y-0 md:divide-x divide-slate-800/90">
        {/* Left: Saved & built-in presets */}
        <div className="p-3 flex flex-col gap-2.5 min-h-0">
          <div className="text-[11px] font-medium text-slate-400">Saved Maneuvers</div>
          <div className="flex flex-col gap-1 max-h-[278px] overflow-y-auto pr-0.5">
            {allPresets.map((preset) => {
              const isSelected = selectedPresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`flex items-center gap-1 border transition-colors ${
                    isSelected
                      ? 'bg-slate-800/90 border-slate-500 text-white'
                      : 'bg-slate-900/55 border-slate-800/80 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="flex-1 text-left px-2.5 py-1.5 cursor-pointer min-w-0"
                  >
                    <div className="text-xs font-medium truncate">{preset.name}</div>
                    <div className="text-[10px] text-slate-400 whitespace-nowrap font-mono tabular-nums">
                      {preset.params.spacing.toFixed(2)}× · stg {preset.params.staggerDepth >= 0 ? '+' : ''}
                      {preset.params.staggerDepth.toFixed(1)} · {preset.params.vectorAngleDeg >= 0 ? '+' : ''}
                      {preset.params.vectorAngleDeg}°
                    </div>
                  </button>
                  {!preset.builtIn && (
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="px-2 py-2 text-slate-500 hover:text-red-400 cursor-pointer shrink-0"
                      title="Delete custom preset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSavePreset} className="pt-2 border-t border-slate-800/80 space-y-1.5">
            <label htmlFor="formation-preset-name" className="block text-[11px] font-medium text-slate-400">
              Save Current as Preset
            </label>
            <div className="flex gap-1.5">
              <input
                id="formation-preset-name"
                type="text"
                value={newName}
                maxLength={32}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setSaveNotice(null);
                }}
                placeholder="e.g. Hammer Flank"
                className="flex-1 min-w-0 bg-slate-950/90 border border-slate-700/80 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-slate-400"
              />
              <button
                type="submit"
                className="px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3 h-3" />
                Save
              </button>
            </div>
            {saveNotice && (
              <div className="text-[11px] text-slate-300" role="status">
                {saveNotice}
              </div>
            )}
          </form>
        </div>

        {/* Right: Live preview diagram + sliders */}
        <div className="p-3.5 flex flex-col gap-3">
          {/* Vector preview SVG */}
          <div className="relative border border-slate-800 bg-[#040912]">
            <svg
              viewBox={`0 0 ${PREVIEW_W} ${PREVIEW_H}`}
              className="w-full h-[150px] block"
              aria-label="Formation spacing and attack vector preview"
            >
              {/* Subtle tactical grid */}
              <defs>
                <pattern id="fmt-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
                </pattern>
                <marker
                  id="fmt-arrow"
                  viewBox="0 0 6 6"
                  refX="5"
                  refY="3"
                  markerWidth="4.5"
                  markerHeight="4.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 6 3 L 0 6 z" fill={accentHex} />
                </marker>
              </defs>
              <rect width={PREVIEW_W} height={PREVIEW_H} fill="url(#fmt-grid)" />
              <line
                x1={PREVIEW_W * 0.5}
                y1={8}
                x2={PREVIEW_W * 0.5}
                y2={PREVIEW_H - 8}
                stroke="rgba(148,163,184,0.16)"
                strokeDasharray="3 4"
              />
              <line
                x1={10}
                y1={PREVIEW_H * 0.54}
                x2={PREVIEW_W - 10}
                y2={PREVIEW_H * 0.54}
                stroke="rgba(148,163,184,0.16)"
                strokeDasharray="3 4"
              />

              {/* Attack vectors + ship chevrons */}
              {preview.map((ship) => (
                <g key={ship.id}>
                  <line
                    x1={ship.sx}
                    y1={ship.sy}
                    x2={ship.ex}
                    y2={ship.ey}
                    stroke={accentHex}
                    strokeOpacity={0.78}
                    strokeWidth={ship.shipClass === 'capital' ? 1.6 : 1.15}
                    markerEnd="url(#fmt-arrow)"
                  />
                  <g transform={`translate(${ship.sx}, ${ship.sy}) rotate(${ship.deg})`}>
                    <polygon
                      points={`${ship.len},0 ${-ship.len * 0.72},${-ship.wid} ${-ship.len * 0.42},0 ${-ship.len * 0.72},${ship.wid}`}
                      fill={ship.shipClass === 'capital' ? accentHex : '#cbd5e1'}
                      fillOpacity={ship.shipClass === 'capital' ? 0.95 : 0.85}
                      stroke="#020617"
                      strokeWidth="0.9"
                    />
                  </g>
                </g>
              ))}
            </svg>
            <div className="flex items-center justify-between px-2.5 py-1 border-t border-slate-800/80 text-[10px] text-slate-400 font-mono tabular-nums">
              <span>Advance Up ↑</span>
              <span>
                {draft.spacing.toFixed(2)}× gap · {formatVectorMode(draft.vectorAngleDeg)}
              </span>
            </div>
          </div>

          {/* Base Shape segmented buttons */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-slate-400">Base Shape</div>
            <div className="grid grid-cols-5 gap-1">
              {FORMATION_SHAPES.map((shape) => {
                const active = draft.baseShape === shape.id;
                return (
                  <button
                    key={shape.id}
                    type="button"
                    onClick={() => {
                      audio.playUiClick(580);
                      updateDraft({ baseShape: shape.id });
                    }}
                    className={`px-2 py-1.5 text-[11px] border cursor-pointer whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-slate-200 text-slate-950 border-white font-semibold'
                        : 'bg-slate-900/70 text-slate-300 border-slate-700/80 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    {shape.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-2.5">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <label htmlFor="fmt-spacing" className="text-slate-300 font-medium">
                  Hull Spacing
                </label>
                <span className="font-mono tabular-nums text-slate-100">
                  {draft.spacing.toFixed(2)}×
                </span>
              </div>
              <input
                id="fmt-spacing"
                type="range"
                min={0.7}
                max={2.2}
                step={0.05}
                value={draft.spacing}
                onChange={(e) => updateDraft({ spacing: Number(e.target.value) })}
                className="w-full accent-slate-200 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <label htmlFor="fmt-stagger" className="text-slate-300 font-medium">
                  Stagger Depth
                </label>
                <span className="font-mono tabular-nums text-slate-100">
                  {draft.staggerDepth >= 0 ? '+' : ''}
                  {draft.staggerDepth.toFixed(2)}
                </span>
              </div>
              <input
                id="fmt-stagger"
                type="range"
                min={-1.5}
                max={1.5}
                step={0.05}
                value={draft.staggerDepth}
                onChange={(e) => updateDraft({ staggerDepth: Number(e.target.value) })}
                className="w-full accent-slate-200 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <label htmlFor="fmt-vector" className="text-slate-300 font-medium">
                  Attack Vector Angle
                </label>
                <span className="font-mono tabular-nums text-slate-100">
                  {formatVectorMode(draft.vectorAngleDeg)}
                </span>
              </div>
              <input
                id="fmt-vector"
                type="range"
                min={-45}
                max={45}
                step={1}
                value={draft.vectorAngleDeg}
                onChange={(e) => updateDraft({ vectorAngleDeg: Number(e.target.value) })}
                className="w-full accent-slate-200 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                <span>Converge (-45°)</span>
                <span>Parallel (0°)</span>
                <span>Spread (+45°)</span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-slate-100 hover:bg-white border border-white cursor-pointer whitespace-nowrap"
              >
                Apply to Fleet
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
