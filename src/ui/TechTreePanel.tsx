import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, FlaskConical, Lock, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { CampaignState, FactionId, TechNodeDef } from '../data/types';
import { areTechPrereqsMet, TECH_TREE } from '../data/techTree';
import { UNITS } from '../data/units';
import { FACTIONS } from '../data/factions';
import { ADMIRAL_HIERARCHY } from '../engine/admirals';
import { queueResearch, saveCampaignToStorage } from '../engine/campaign';
import { audio } from '../engine/audio';
import {
  buildHexPoints,
  buildSectorWedgePath,
  computeTechConstellationLayout,
  TECH_BRANCH_META,
  TECH_BRANCH_ORDER,
  TECH_CANVAS_SIZE,
  TECH_CENTER,
  TECH_LABEL_RADIUS,
  TECH_SECTOR_HALF_DEG,
  TECH_TIER_RADII,
} from './techTreeLayout';

interface TechTreePanelProps {
  campaign: CampaignState;
  onNotify: (msg: string | null) => void;
  onCampaignChange: () => void;
  onClose: () => void;
}

function formatEffectBadges(eff: TechNodeDef['effect']): string[] {
  const out: string[] = [];
  if (eff.shieldBonus) out.push(`+${Math.round(eff.shieldBonus * 100)}% Shield`);
  if (eff.armorBonus) out.push(`+${Math.round(eff.armorBonus * 100)}% Armor`);
  if (eff.weaponDamageBonus) out.push(`+${Math.round(eff.weaponDamageBonus * 100)}% Wpn Dmg`);
  if (eff.fighterSpeedBonus) out.push(`+${Math.round(eff.fighterSpeedBonus * 100)}% Wing Spd`);
  if (eff.buildSpeedBonus) out.push(`+${Math.round(eff.buildSpeedBonus * 100)}% Build Spd`);
  if (eff.sensorBonus) out.push(`+${Math.round(eff.sensorBonus * 100)}% Sensor`);
  if (eff.creditCapBonus) out.push(`+${eff.creditCapBonus} Cr Cap`);
  if (eff.alloyCapBonus) out.push(`+${eff.alloyCapBonus} Al Cap`);
  if (eff.fleetCapBonus) out.push(`+${eff.fleetCapBonus} Fleet Cap`);
  if (eff.repairBonus) out.push(`+${Math.round(eff.repairBonus * 100)}% Repair`);
  if (eff.upkeepReduction) out.push(`-${Math.round(eff.upkeepReduction * 100)}% Upkeep`);
  return out;
}

function factionColor(f: FactionId): string {
  if (f === 'thanaric') return '#f59e0b';
  if (f === 'xyntaria') return '#34d399';
  if (f === 'dronos') return '#f97316';
  if (f === 'kurax') return '#c084fc';
  return '#38bdf8';
}

const DEFAULT_ZOOM = 0.5;
const MIN_ZOOM = 0.28;
const MAX_ZOOM = 1.45;

export function TechTreePanel({ campaign, onNotify, onCampaignChange, onClose }: TechTreePanelProps) {
  const pf = campaign.playerFaction;
  const allNodes = TECH_TREE[pf];
  const completed = campaign.completedResearch[pf];
  const accent = factionColor(pf);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const queued = campaign.buildQueues[pf].find((q) => q.kind === 'research');
    if (queued) return queued.targetId;
    const avail = allNodes.find((n) => !completed.includes(n.id) && areTechPrereqsMet(pf, n.id, completed));
    return avail?.id ?? allNodes[0]?.id ?? null;
  });

  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [activeBranch, setActiveBranch] = useState<TechNodeDef['branch'] | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const { positioned, posById, clusterHexes } = useMemo(
    () => computeTechConstellationLayout(allNodes),
    [allNodes],
  );

  const getNodeState = (id: string) => {
    if (completed.includes(id)) return 'complete' as const;
    const queued = campaign.buildQueues[pf].find((q) => q.kind === 'research' && q.targetId === id);
    if (queued) return 'researching' as const;
    if (areTechPrereqsMet(pf, id, completed)) return 'available' as const;
    return 'locked' as const;
  };

  // Build SVG edge connections tinted by branch color so each main arm reads unmistakably
  const edges = useMemo(() => {
    const out: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      branch: TechNodeDef['branch'];
      color: string;
      status: 'complete' | 'researching' | 'available' | 'locked';
    }[] = [];

    for (const p of positioned) {
      const targetState = getNodeState(p.node.id);
      const bColor = TECH_BRANCH_META[p.node.branch].color;
      if (p.node.prereqs.length === 0) {
        out.push({
          key: `root_${p.node.id}`,
          x1: TECH_CENTER,
          y1: TECH_CENTER,
          x2: p.x,
          y2: p.y,
          branch: p.node.branch,
          color: bColor,
          status: targetState,
        });
      } else {
        for (const preId of p.node.prereqs) {
          const parent = posById.get(preId);
          if (!parent) continue;
          const parentDone = completed.includes(preId);
          out.push({
            key: `${preId}_${p.node.id}`,
            x1: parent.x,
            y1: parent.y,
            x2: p.x,
            y2: p.y,
            branch: p.node.branch,
            color: bColor,
            status: parentDone ? targetState : 'locked',
          });
        }
      }
    }
    return out;
  }, [positioned, posById, completed, campaign.buildQueues, pf]);

  const focusBranch = (branch: TechNodeDef['branch'] | null) => {
    setActiveBranch(branch);
    if (!branch) {
      setZoom(DEFAULT_ZOOM);
      setPan({ x: 0, y: 0 });
      return;
    }
    const rad = (TECH_BRANCH_META[branch].angleDeg * Math.PI) / 180;
    const focusZoom = 0.68;
    setZoom(focusZoom);
    setPan({
      x: -Math.cos(rad) * 610 * focusZoom,
      y: -Math.sin(rad) * 610 * focusZoom,
    });
  };

  const selectedPos = selectedId ? posById.get(selectedId) ?? null : null;
  const selectedNode = selectedPos?.node ?? null;
  const selectedState = selectedNode ? getNodeState(selectedNode.id) : null;
  const selectedQueue = selectedNode
    ? campaign.buildQueues[pf].find((q) => q.kind === 'research' && q.targetId === selectedNode.id)
    : null;
  const selectedCanAfford = selectedNode
    ? campaign.credits[pf] >= selectedNode.creditCost &&
      (campaign.alloys?.[pf] ?? 0) >= selectedNode.alloyCost
    : false;
  const totalDone = allNodes.filter((n) => completed.includes(n.id)).length;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((z - e.deltaY * 0.0007).toFixed(2)))));
  };

  const nexusOuterPts = buildHexPoints(58, 58, 54, true);
  const nexusInnerPts = buildHexPoints(58, 58, 46, true);

  return (
    <div
      data-testid="tech-tree-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-2 sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Tech Tree"
      onClick={onClose}
    >
      <div
        className="relative w-full h-full max-w-[1440px] max-h-[94dvh] flex flex-col border border-slate-700/80 bg-[#05080f] text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal Constellation Header */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800 bg-[#080d17]">
          <div className="flex items-center gap-3">
            <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
              <polygon points={buildHexPoints(8, 8, 7, true)} fill={accent} />
            </svg>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>
                {FACTIONS[pf].shortName} Doctrine Constellation
              </h2>
              <p className="text-[10px] font-mono-hud text-slate-400">
                {totalDone}/{allNodes.length} nodes unlocked · Drag to pan · Scroll to zoom
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="text-xs font-mono-hud flex items-center gap-2.5 border-r border-slate-700 pr-3">
              <span className="text-amber-300">{Math.floor(campaign.credits[pf])} cr</span>
              <span className="text-cyan-300">{Math.floor(campaign.alloys?.[pf] ?? 0)} al</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.1).toFixed(2))))}
                className="hud-btn p-1.5 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono-hud w-10 text-center text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.1).toFixed(2))))}
                className="hud-btn p-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom"
                onClick={() => focusBranch(null)}
                className="hud-btn p-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tech tree"
              className="hud-btn p-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pan & Zoom Hexagonal Constellation Canvas */}
        <div
          className="relative flex-1 overflow-hidden cursor-grab active:cursor-grabbing select-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(24,32,52,0.52) 0%, rgba(8,12,20,0.92) 48%, rgba(3,5,9,1) 100%)',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        >
          {/* Branch Color Legend & Quick-Focus Bar */}
          <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-24px)]">
            <button
              type="button"
              onClick={() => {
                audio.playUiClick(520);
                focusBranch(null);
              }}
              className={`px-2 py-1 text-[9.5px] font-mono-hud uppercase tracking-wider border cursor-pointer transition-colors ${
                activeBranch === null
                  ? 'border-slate-300 bg-slate-800/90 text-white font-semibold'
                  : 'border-slate-700/80 bg-[#05080f]/88 text-slate-400 hover:text-slate-200'
              }`}
            >
              All Branches
            </button>
            {TECH_BRANCH_ORDER.map((branch) => {
              const meta = TECH_BRANCH_META[branch];
              const isActive = activeBranch === branch;
              const bNodes = allNodes.filter((n) => n.branch === branch);
              const bDone = bNodes.filter((n) => completed.includes(n.id)).length;
              return (
                <button
                  key={branch}
                  type="button"
                  onClick={() => {
                    audio.playUiClick(560);
                    focusBranch(isActive ? null : branch);
                  }}
                  className="px-2 py-1 text-[9.5px] font-mono-hud uppercase tracking-wider border cursor-pointer flex items-center gap-1.5 transition-colors bg-[#05080f]/90 hover:bg-slate-900/90"
                  style={{
                    borderColor: isActive ? meta.color : `${meta.color}66`,
                    color: isActive ? '#ffffff' : meta.color,
                    backgroundColor: isActive ? `${meta.color}28` : undefined,
                  }}
                >
                  <span
                    className="w-2 h-2 inline-block shrink-0"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span>{meta.label}</span>
                  <span className="text-slate-400">{bDone}/{bNodes.length}</span>
                </button>
              );
            })}
          </div>
          {/* Transformed Hexagonal Web Layer */}
          <div
            className="absolute left-1/2 top-1/2"
            style={{
              width: TECH_CANVAS_SIZE,
              height: TECH_CANVAS_SIZE,
              transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            {/* SVG Hexagonal Grid, Tier Guides, Cluster Hexes & Prerequisite Filaments */}
            <svg width={TECH_CANVAS_SIZE} height={TECH_CANVAS_SIZE} className="absolute inset-0 pointer-events-none">
              <defs>
                <pattern
                  id="hex-constellation-bg"
                  width="64"
                  height="110.85"
                  patternUnits="userSpaceOnUse"
                >
                  <polygon
                    points="32,0 64,18.47 64,55.42 32,73.9 0,55.42 0,18.47"
                    fill="none"
                    stroke="rgba(148,163,184,0.045)"
                    strokeWidth="1"
                  />
                  <polygon
                    points="64,55.42 96,73.9 96,110.85 64,129.32 32,110.85 32,73.9"
                    fill="none"
                    stroke="rgba(148,163,184,0.045)"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>

              <rect width={TECH_CANVAS_SIZE} height={TECH_CANVAS_SIZE} fill="url(#hex-constellation-bg)" />

              {/* Color-coded 72-degree sector territories so every main branch stands apart */}
              {TECH_BRANCH_ORDER.map((branch) => {
                const meta = TECH_BRANCH_META[branch];
                const dimmed = activeBranch !== null && activeBranch !== branch;
                const fillOpacity = activeBranch === branch ? 0.1 : dimmed ? 0.018 : 0.052;
                const rad = (meta.angleDeg * Math.PI) / 180;
                const divRad = ((meta.angleDeg + TECH_SECTOR_HALF_DEG) * Math.PI) / 180;
                return (
                  <g key={`sector_${branch}`}>
                    <path
                      d={buildSectorWedgePath(TECH_CENTER, TECH_CENTER, 92, 1280, meta.angleDeg, TECH_SECTOR_HALF_DEG - 1.2)}
                      fill={meta.color}
                      fillOpacity={fillOpacity}
                      stroke={meta.color}
                      strokeOpacity={dimmed ? 0.06 : activeBranch === branch ? 0.34 : 0.16}
                      strokeWidth={1.25}
                    />
                    {/* Branch center axis spine */}
                    <line
                      x1={TECH_CENTER + Math.cos(rad) * 92}
                      y1={TECH_CENTER + Math.sin(rad) * 92}
                      x2={TECH_CENTER + Math.cos(rad) * 1190}
                      y2={TECH_CENTER + Math.sin(rad) * 1190}
                      stroke={meta.color}
                      strokeOpacity={dimmed ? 0.06 : activeBranch === branch ? 0.32 : 0.14}
                      strokeWidth={1.5}
                      strokeDasharray="6 10"
                    />
                    {/* Crisp radial divider between adjacent branches */}
                    <line
                      x1={TECH_CENTER + Math.cos(divRad) * 92}
                      y1={TECH_CENTER + Math.sin(divRad) * 92}
                      x2={TECH_CENTER + Math.cos(divRad) * 1295}
                      y2={TECH_CENTER + Math.sin(divRad) * 1295}
                      stroke="rgba(148,163,184,0.22)"
                      strokeWidth={1.25}
                      strokeDasharray="10 12"
                    />
                  </g>
                );
              })}

              {/* Concentric hexagonal tier rings */}
              {TECH_TIER_RADII.map((r) => (
                <polygon
                  key={r}
                  points={buildHexPoints(TECH_CENTER, TECH_CENTER, r, true)}
                  fill="none"
                  stroke="rgba(148,163,184,0.16)"
                  strokeWidth={1.25}
                  strokeDasharray="6 12"
                />
              ))}

              {/* Color-coded hexagonal cluster hubs centered along each branch */}
              {clusterHexes.map((hex) => {
                const dimmed = activeBranch !== null && activeBranch !== hex.branch;
                return (
                  <g key={hex.label} opacity={dimmed ? 0.28 : 1}>
                    <polygon
                      points={buildHexPoints(hex.x, hex.y, hex.r, true)}
                      fill={hex.color}
                      fillOpacity={0.045}
                      stroke={hex.color}
                      strokeOpacity={0.34}
                      strokeWidth={1.75}
                    />
                    <polygon
                      points={buildHexPoints(hex.x, hex.y, hex.r + 22, true)}
                      fill="none"
                      stroke={hex.color}
                      strokeOpacity={0.18}
                      strokeWidth={1}
                      strokeDasharray="8 10"
                    />
                  </g>
                );
              })}

              {/* Connecting edges tinted by branch color */}
              {edges.map((e) => {
                const dimmed = activeBranch !== null && activeBranch !== e.branch;
                const isLit = e.status === 'complete' || e.status === 'researching';
                const opacity = dimmed
                  ? 0.08
                  : e.status === 'complete'
                    ? 0.95
                    : e.status === 'researching'
                      ? 0.85
                      : e.status === 'available'
                        ? 0.62
                        : 0.34;
                const width = isLit ? 3 : 1.75;
                return (
                  <line
                    key={e.key}
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke={e.color}
                    strokeWidth={width}
                    strokeOpacity={opacity}
                    strokeDasharray={e.status === 'locked' ? '5 7' : e.status === 'researching' ? '8 5' : undefined}
                  />
                );
              })}
            </svg>

            {/* Color-coded Branch Title Banners anchored symmetrically around outer rim */}
            {clusterHexes.map((hex) => {
              const rad = (hex.angleDeg * Math.PI) / 180;
              const lx = TECH_CENTER + Math.cos(rad) * TECH_LABEL_RADIUS;
              const ly = TECH_CENTER + Math.sin(rad) * TECH_LABEL_RADIUS;
              const dimmed = activeBranch !== null && activeBranch !== hex.branch;
              return (
                <button
                  key={`lbl_${hex.label}`}
                  type="button"
                  onClick={() => {
                    audio.playUiClick(560);
                    focusBranch(activeBranch === hex.branch ? null : hex.branch);
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-3.5 py-1.5 bg-[#05080f]/94 border-2 text-[14px] font-bold uppercase tracking-[0.22em] whitespace-nowrap cursor-pointer transition-opacity flex items-center gap-2"
                  style={{
                    left: lx,
                    top: ly,
                    borderColor: `${hex.color}cc`,
                    color: hex.color,
                    opacity: dimmed ? 0.32 : 1,
                    boxShadow: `0 0 18px ${hex.color}26`,
                  }}
                >
                  <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: hex.color }} />
                  <span>{hex.label}</span>
                </button>
              );
            })}

            {/* Central Hexagonal Faction Nexus Core */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 w-[116px] h-[116px] flex flex-col items-center justify-center text-center pointer-events-none"
              style={{
                left: TECH_CENTER,
                top: TECH_CENTER,
                filter: `drop-shadow(0 0 22px ${accent}55)`,
              }}
            >
              <svg
                width="116"
                height="116"
                viewBox="0 0 116 116"
                className="absolute inset-0"
                aria-hidden="true"
              >
                <polygon
                  points={nexusOuterPts}
                  fill="none"
                  stroke={accent}
                  strokeOpacity={0.45}
                  strokeWidth={1.5}
                  strokeDasharray="6 5"
                />
                <polygon
                  points={nexusInnerPts}
                  fill="#090f1d"
                  stroke={accent}
                  strokeWidth={2.5}
                />
              </svg>
              <span className="relative z-10 text-[11.5px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>
                {FACTIONS[pf].shortName}
              </span>
              <span className="relative z-10 text-[10px] font-mono-hud text-slate-300 mt-0.5">
                {totalDone}/{allNodes.length}
              </span>
            </div>

            {/* Interactive Hexagonal Constellation Nodes (Color-coded by branch) */}
            {positioned.map((p) => {
              const st = getNodeState(p.node.id);
              const bColor = TECH_BRANCH_META[p.node.branch].color;
              const dimmedBranch = activeBranch !== null && activeBranch !== p.node.branch;
              const isSelected = selectedId === p.node.id;
              const isUnlocked = st === 'complete';
              const isResearching = st === 'researching';
              const isMinor = p.node.id.includes('_minor_');
              const boxSize = p.isKeystone ? 66 : isMinor ? 44 : 52;
              const half = boxSize / 2;
              const hexR = p.isKeystone ? 27 : isMinor ? 18 : 22;
              const haloR = p.isKeystone ? 32 : isMinor ? 22 : 26;

              const strokeColor = isSelected
                ? '#f8fafc'
                : isUnlocked || isResearching
                  ? bColor
                  : st === 'available'
                    ? `${bColor}dd`
                    : `${bColor}66`;

              const fillColor = isUnlocked
                ? `${bColor}38`
                : isResearching
                  ? `${bColor}22`
                  : st === 'available'
                    ? '#111a28'
                    : '#0b1019';

              const glowFilter = isSelected
                ? `drop-shadow(0 0 9px ${isUnlocked ? bColor : '#f1f5f9'})`
                : isUnlocked
                  ? `drop-shadow(0 0 10px ${bColor}77)`
                  : isResearching
                    ? `drop-shadow(0 0 8px ${bColor}66)`
                    : 'none';

              return (
                <button
                  key={p.node.id}
                  type="button"
                  data-testid={`tech-node-${p.node.id}`}
                  onClick={() => {
                    audio.playUiClick(st === 'available' ? 580 : 440);
                    setSelectedId(p.node.id);
                  }}
                  style={{
                    left: p.x,
                    top: p.y,
                    width: boxSize,
                    height: boxSize,
                  }}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center transition-all hover:scale-110 cursor-pointer focus:outline-none ${
                    dimmedBranch ? 'opacity-20' : st === 'locked' && !isSelected ? 'opacity-78' : ''
                  }`}
                  title={p.node.name}
                >
                  <svg
                    width={boxSize}
                    height={boxSize}
                    viewBox={`0 0 ${boxSize} ${boxSize}`}
                    className="absolute inset-0 overflow-visible"
                    style={{ filter: glowFilter }}
                    aria-hidden="true"
                  >
                    {(p.isKeystone || isSelected || isResearching) && (
                      <polygon
                        points={buildHexPoints(half, half, haloR, true)}
                        fill="none"
                        stroke={isSelected ? '#f8fafc' : bColor}
                        strokeOpacity={isSelected ? 0.92 : isUnlocked || isResearching ? 0.72 : 0.4}
                        strokeWidth={isSelected ? 2 : 1.35}
                        strokeDasharray={isSelected ? undefined : '4 4'}
                      />
                    )}
                    <polygon
                      points={buildHexPoints(half, half, hexR, true)}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 2.5 : isUnlocked ? 2.3 : 1.85}
                      strokeLinejoin="round"
                    />
                  </svg>

                  <span className="relative z-10 flex items-center justify-center">
                    {isUnlocked && (
                      <CheckCircle2 className={isMinor ? 'w-4 h-4' : 'w-5 h-5'} style={{ color: bColor }} />
                    )}
                    {isResearching && (
                      <FlaskConical className={isMinor ? 'w-4 h-4' : 'w-5 h-5'} style={{ color: bColor }} />
                    )}
                    {st === 'locked' && (
                      <Lock className={isMinor ? 'w-3.5 h-3.5' : 'w-4 h-4'} style={{ color: `${bColor}99` }} />
                    )}
                    {st === 'available' && (
                      <span className={`${isMinor ? 'text-[9px]' : 'text-[10.5px]'} font-mono-hud font-bold`} style={{ color: bColor }}>
                        T{p.node.tier}
                      </span>
                    )}
                  </span>

                  {/* Full unwrapped 2-line label guaranteed clear of neighbors */}
                  <span
                    className={`pointer-events-none absolute top-full mt-1.5 w-[134px] px-1.5 py-0.5 text-center text-[10px] font-medium leading-[1.18] whitespace-normal break-words border ${
                      isSelected
                        ? 'bg-[#0f172a] text-white'
                        : isUnlocked
                          ? 'bg-[#060b14]/94 text-slate-100'
                          : 'bg-[#05080f]/92 text-slate-300'
                    }`}
                    style={{
                      borderColor: isSelected ? '#f1f5f9' : isUnlocked || st === 'available' ? `${bColor}77` : `${bColor}38`,
                    }}
                  >
                    {p.node.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Floating Compact Node Inspector Card */}
          {selectedNode && selectedState && (
            <div
              data-testid="tech-inspector-card"
              className="absolute right-3 bottom-3 z-20 w-[300px] sm:w-[330px] max-w-[calc(100vw-28px)] border border-slate-700 bg-[#080e1a]/96 shadow-2xl p-3.5 space-y-2.5"
              style={
                selectedState === 'complete' || selectedState === 'researching'
                  ? { borderColor: `${accent}88` }
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div
                    className="text-[9.5px] font-mono-hud uppercase tracking-[0.18em]"
                    style={{
                      color:
                        selectedState === 'complete' || selectedState === 'researching'
                          ? accent
                          : '#94a3b8',
                    }}
                  >
                    {TECH_BRANCH_META[selectedNode.branch].label} · Tier {selectedNode.tier}
                    {selectedNode.tier === 4 ? ' Keystone' : ''}
                  </div>
                  <h3 className="text-sm font-bold text-slate-50 leading-tight mt-0.5">
                    {selectedNode.name}
                  </h3>
                </div>
                {selectedState === 'complete' && (
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: accent }} />
                )}
                {selectedState === 'researching' && (
                  <FlaskConical className="w-5 h-5 shrink-0" style={{ color: accent }} />
                )}
                {selectedState === 'locked' && (
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                )}
              </div>

              <p className="text-[11px] text-slate-300 leading-snug">{selectedNode.description}</p>

              {formatEffectBadges(selectedNode.effect).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {formatEffectBadges(selectedNode.effect).map((b) => (
                    <span
                      key={b}
                      className="px-1.5 py-0.5 bg-slate-900 border border-slate-700 text-[9.5px] font-mono-hud text-slate-200"
                      style={
                        selectedState === 'complete' || selectedState === 'researching'
                          ? { borderColor: `${accent}66`, color: accent }
                          : undefined
                      }
                    >
                      {b}
                    </span>
                  ))}
                </div>
              )}

              {selectedNode.unlocksAdmiralRole && (() => {
                const spec = ADMIRAL_HIERARCHY[selectedNode.unlocksAdmiralRole];
                return (
                  <div
                    className="px-2 py-1 border border-slate-700 bg-slate-900/70 text-[10px] font-mono-hud text-slate-200 flex items-center justify-between"
                    style={
                      selectedState === 'complete'
                        ? { borderColor: `${accent}77`, backgroundColor: `${accent}1a` }
                        : undefined
                    }
                  >
                    <span>Unlocks {spec.label}</span>
                    <span className="text-slate-400">Cap {spec.maxCommandPoints}</span>
                  </div>
                );
              })()}

              {selectedNode.unlocksUnits.length > 0 && (
                <div className="text-[10px] text-slate-300 border-t border-slate-800 pt-1.5">
                  <span className="text-slate-500 uppercase tracking-wider mr-1">Unlocks:</span>
                  {selectedNode.unlocksUnits.map((uid) => UNITS[uid]?.name ?? uid).join(', ')}
                </div>
              )}

              {selectedState === 'researching' && selectedQueue && (
                <div className="space-y-1 pt-1 border-t border-slate-800">
                  <div className="flex justify-between text-[10px] font-mono-hud" style={{ color: accent }}>
                    <span>Researching...</span>
                    <span>{Math.ceil(selectedQueue.remainingTime)}s remaining</span>
                  </div>
                  <div className="h-1.5 bg-slate-900 overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        backgroundColor: accent,
                        width: `${Math.max(
                          0,
                          Math.min(100, (1 - selectedQueue.remainingTime / selectedQueue.totalTime) * 100),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {selectedState === 'complete' && (
                <div
                  className="text-[10px] font-mono-hud uppercase tracking-wider pt-1 border-t border-slate-800"
                  style={{ color: accent }}
                >
                  Doctrine Active
                </div>
              )}

              {(selectedState === 'available' || selectedState === 'locked') && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <div className="text-[11px] font-mono-hud flex items-center gap-2">
                    <span className={campaign.credits[pf] >= selectedNode.creditCost ? 'text-amber-300' : 'text-red-400'}>
                      {selectedNode.creditCost}cr
                    </span>
                    <span
                      className={(campaign.alloys?.[pf] ?? 0) >= selectedNode.alloyCost ? 'text-cyan-300' : 'text-red-400'}
                    >
                      {selectedNode.alloyCost}al
                    </span>
                    <span className="text-slate-500">{selectedNode.researchTime}s</span>
                  </div>
                  <button
                    type="button"
                    disabled={selectedState !== 'available' || !selectedCanAfford}
                    onClick={() => {
                      const err = queueResearch(campaign, pf, selectedNode.id);
                      if (err) onNotify(err);
                      else {
                        audio.playOrderConfirm();
                        saveCampaignToStorage(campaign);
                        onNotify(`Started research: ${selectedNode.name}`);
                        onCampaignChange();
                      }
                    }}
                    className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider border border-slate-500 bg-slate-800 text-slate-100 hover:brightness-110 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    style={
                      selectedState === 'available' && selectedCanAfford
                        ? { borderColor: accent, backgroundColor: `${accent}2e`, color: '#f8fafc' }
                        : undefined
                    }
                  >
                    {selectedState === 'locked' ? 'Locked' : 'Research'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Simple Hexagonal Legend on Bottom Left */}
          <div className="hidden sm:flex absolute left-3 bottom-3 z-10 flex-wrap items-center gap-3 px-3 py-1.5 bg-black/75 border border-slate-800 text-[9.5px] font-mono-hud uppercase tracking-wider text-slate-300">
            <span className="flex items-center gap-1.5">
              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                <polygon points={buildHexPoints(6, 6, 5, true)} fill={accent} />
              </svg>
              Unlocked
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                <polygon points={buildHexPoints(6, 6, 5, true)} fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="2 1.5" />
              </svg>
              Researching
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                <polygon points={buildHexPoints(6, 6, 5, true)} fill="none" stroke="#94a3b8" strokeWidth="1.5" />
              </svg>
              Available
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                <polygon points={buildHexPoints(6, 6, 5, true)} fill="#475569" />
              </svg>
              Locked
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
