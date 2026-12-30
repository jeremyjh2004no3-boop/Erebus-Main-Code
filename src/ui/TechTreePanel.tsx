import { useMemo, useState } from 'react';
import { CheckCircle2, FlaskConical, Lock, X } from 'lucide-react';
import type { CampaignState, TechNodeDef } from '../data/types';
import { areTechPrereqsMet, TECH_TREE } from '../data/techTree';
import { UNITS } from '../data/units';
import { FACTIONS } from '../data/factions';
import { ADMIRAL_HIERARCHY } from '../engine/admirals';
import { queueResearch, saveCampaignToStorage } from '../engine/campaign';
import { audio } from '../engine/audio';

interface TechTreePanelProps {
  campaign: CampaignState;
  onNotify: (msg: string | null) => void;
  onCampaignChange: () => void;
  onClose: () => void;
}

type BranchKey = 'all' | TechNodeDef['branch'];

const BRANCH_META: Record<TechNodeDef['branch'], { label: string; accent: string }> = {
  hull: { label: 'Hull & Keels', accent: 'text-amber-300 border-amber-500/50 bg-amber-950/30' },
  command: { label: 'Fleet Command', accent: 'text-sky-300 border-sky-500/50 bg-sky-950/30' },
  ordnance: { label: 'Ordnance & Wings', accent: 'text-rose-300 border-rose-500/50 bg-rose-950/30' },
  logistics: { label: 'Logistics & Caps', accent: 'text-emerald-300 border-emerald-500/50 bg-emerald-950/30' },
  systems: { label: 'Sensors & Systems', accent: 'text-violet-300 border-violet-500/50 bg-violet-950/30' },
};

const BRANCH_ORDER: TechNodeDef['branch'][] = ['hull', 'command', 'ordnance', 'logistics', 'systems'];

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

export function TechTreePanel({ campaign, onNotify, onCampaignChange, onClose }: TechTreePanelProps) {
  const pf = campaign.playerFaction;
  const allNodes = TECH_TREE[pf];
  const completed = campaign.completedResearch[pf];
  const [branchFilter, setBranchFilter] = useState<BranchKey>('all');
  const [query, setQuery] = useState('');

  const filteredBranches = useMemo(
    () => (branchFilter === 'all' ? BRANCH_ORDER : [branchFilter]),
    [branchFilter]
  );

  const visibleNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNodes.filter((n) => {
      if (branchFilter !== 'all' && n.branch !== branchFilter) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        n.unlocksUnits.some((u) => (UNITS[u]?.name ?? u).toLowerCase().includes(q))
      );
    });
  }, [allNodes, branchFilter, query]);

  const getNodeState = (id: string) => {
    if (completed.includes(id)) return 'complete' as const;
    const queued = campaign.buildQueues[pf].find((q) => q.kind === 'research' && q.targetId === id);
    if (queued) return 'researching' as const;
    if (areTechPrereqsMet(pf, id, completed)) return 'available' as const;
    return 'locked' as const;
  };

  const totalDone = allNodes.filter((n) => completed.includes(n.id)).length;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Tech Tree"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1180px] max-h-[92dvh] flex flex-col border border-slate-700 bg-[#090f19] text-slate-100 shadow-2xl rounded-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-5 py-3 border-b border-slate-800 shrink-0 bg-[#0c1422]">
          <div>
            <h2
              className={`text-sm font-bold uppercase tracking-[0.16em] ${
                pf === 'thanaric'
                  ? 'text-amber-300'
                  : pf === 'xyntaria'
                    ? 'text-emerald-300'
                    : pf === 'dronos'
                      ? 'text-orange-300'
                      : 'text-sky-300'
              }`}
            >
              {FACTIONS[pf].shortName} Doctrine &amp; Tech Tree
            </h2>
            <p className="text-[11px] text-slate-400">
              {totalDone}/{allNodes.length} researched across 5 branches — unlock capital ships, Admiral ranks (Pilots → Councils), caps, and bonuses.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tech or ship..."
              className="px-2.5 py-1.5 sm:py-1 text-xs rounded border border-slate-700 bg-[#060b14] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400 flex-1 sm:flex-initial sm:w-44"
            />
            <div className="text-xs font-mono-hud flex items-center gap-2.5 sm:gap-3 sm:border-l border-slate-800 sm:pl-3">
              <span className="text-amber-300">{Math.floor(campaign.credits[pf])} cr</span>
              <span className="text-cyan-300">{Math.floor(campaign.alloys?.[pf] ?? 0)} al</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tech tree"
              className="hud-btn p-1.5 cursor-pointer ml-auto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Branch Filter Bar */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-800 bg-[#080d17] overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setBranchFilter('all')}
            className={`px-3 py-1 rounded text-[11px] font-bold uppercase tracking-wider border cursor-pointer whitespace-nowrap ${
              branchFilter === 'all'
                ? 'bg-slate-200 text-slate-950 border-white'
                : 'border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            All Branches ({allNodes.length})
          </button>
          {BRANCH_ORDER.map((b) => {
            const count = allNodes.filter((n) => n.branch === b).length;
            const done = allNodes.filter((n) => n.branch === b && completed.includes(n.id)).length;
            return (
              <button
                key={b}
                type="button"
                onClick={() => setBranchFilter(b)}
                className={`px-3 py-1 rounded text-[11px] font-bold uppercase tracking-wider border cursor-pointer whitespace-nowrap ${
                  branchFilter === b
                    ? BRANCH_META[b].accent
                    : 'border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                {BRANCH_META[b].label} <span className="opacity-75 font-mono-hud">{done}/{count}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable 5-Branch Tiered Grid */}
        <div className="flex-1 overflow-auto hud-scroll p-4 bg-[#060b14]">
          <div className={`grid gap-3 ${branchFilter === 'all' ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-5' : 'grid-cols-1'}`}>
            {filteredBranches.map((branch) => {
              const branchNodes = visibleNodes
                .filter((n) => n.branch === branch)
                .sort((a, b) => a.tier - b.tier || a.creditCost - b.creditCost);
              return (
                <div key={branch} className="flex flex-col gap-2.5 min-w-0">
                  <div className={`px-2.5 py-1.5 rounded border text-[10px] font-mono-hud uppercase tracking-[0.18em] font-bold text-center ${BRANCH_META[branch].accent}`}>
                    {BRANCH_META[branch].label}
                  </div>
                  {([1, 2, 3, 4] as const).map((tier) => {
                    const tNodes = branchNodes.filter((n) => n.tier === tier);
                    if (tNodes.length === 0) return null;
                    return (
                      <div key={`${branch}_${tier}`} className="space-y-2">
                        <div className="text-[9px] font-mono-hud uppercase tracking-[0.2em] text-slate-500 border-b border-slate-800/80 pb-0.5">
                          Tier {tier}
                        </div>
                        <div className={branchFilter === 'all' ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5'}>
                          {tNodes.map((node) => {
                            const st = getNodeState(node.id);
                            const queueItem = campaign.buildQueues[pf].find(
                              (q) => q.kind === 'research' && q.targetId === node.id
                            );
                            const canAfford =
                              campaign.credits[pf] >= node.creditCost &&
                              (campaign.alloys?.[pf] ?? 0) >= node.alloyCost;
                            const pct = queueItem
                              ? Math.max(0, Math.min(100, (1 - queueItem.remainingTime / queueItem.totalTime) * 100))
                              : 0;
                            const badges = formatEffectBadges(node.effect);

                            return (
                              <div
                                key={node.id}
                                data-testid={`tech-node-${node.id}`}
                                className={`rounded border px-2.5 py-2 flex flex-col gap-1.5 transition-colors ${
                                  st === 'complete'
                                    ? 'border-emerald-400/80 bg-[#0b1f1a]'
                                    : st === 'researching'
                                    ? 'border-sky-400 bg-[#091c2b]'
                                    : st === 'available'
                                    ? node.tier === 4
                                      ? 'border-amber-400/70 bg-[#171610]'
                                      : 'border-slate-600 bg-[#0f1726]'
                                    : 'border-slate-800 bg-[#0a0f18] opacity-75'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1.5">
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-bold text-slate-100 leading-tight">
                                      {node.name}
                                    </div>
                                    <div className="text-[9.5px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                                      {node.description}
                                    </div>
                                  </div>
                                  {st === 'complete' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                                  {st === 'researching' && <FlaskConical className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                                  {st === 'locked' && <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                                </div>

                                {badges.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {badges.map((b) => (
                                      <span key={b} className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700/80 text-[9px] font-mono-hud text-emerald-200">
                                        {b}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {node.unlocksAdmiralRole && (() => {
                                  const spec = ADMIRAL_HIERARCHY[node.unlocksAdmiralRole];
                                  return (
                                    <div className="px-1.5 py-1 rounded border border-amber-400/50 bg-amber-950/35 text-[9.5px] font-mono-hud text-amber-200 flex items-center justify-between gap-1">
                                      <span>Unlocks {spec.label}</span>
                                      <span className="text-sky-300">Cap {spec.maxCommandPoints}</span>
                                    </div>
                                  );
                                })()}

                                {node.unlocksUnits.length > 0 && (
                                  <div className="text-[9.5px] text-sky-200/90 border-t border-slate-800/80 pt-1">
                                    <span className="text-slate-500 uppercase tracking-wider mr-1">Unlocks:</span>
                                    {node.unlocksUnits.map((uid) => UNITS[uid]?.name ?? uid).join(', ')}
                                  </div>
                                )}

                                {st === 'researching' && queueItem && (
                                  <div className="space-y-0.5 pt-0.5">
                                    <div className="flex justify-between text-[9.5px] font-mono-hud text-sky-300">
                                      <span>Researching...</span>
                                      <span>{Math.ceil(queueItem.remainingTime)}s</span>
                                    </div>
                                    <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                                      <div className="h-full bg-sky-400" style={{ width: `${pct}%` }} />
                                    </div>
                                  </div>
                                )}

                                {st === 'complete' && (
                                  <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-400 pt-0.5">
                                    Completed
                                  </div>
                                )}

                                {(st === 'available' || st === 'locked') && (
                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/60">
                                    <div className="text-[10px] font-mono-hud flex items-center gap-1.5 flex-wrap">
                                      <span className={campaign.credits[pf] >= node.creditCost ? 'text-amber-300' : 'text-red-400'}>
                                        {node.creditCost}cr
                                      </span>
                                      <span className={(campaign.alloys?.[pf] ?? 0) >= node.alloyCost ? 'text-cyan-300' : 'text-red-400'}>
                                        {node.alloyCost}al
                                      </span>
                                      <span className="text-slate-500">{node.researchTime}s</span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={st !== 'available' || !canAfford}
                                      onClick={() => {
                                        const err = queueResearch(campaign, pf, node.id);
                                        if (err) onNotify(err);
                                        else {
                                          audio.playOrderConfirm();
                                          saveCampaignToStorage(campaign);
                                          onNotify(`Started research: ${node.name}`);
                                          onCampaignChange();
                                        }
                                      }}
                                      className="hud-btn px-2 py-0.5 text-[10px] uppercase tracking-wider cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                                    >
                                      Research
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {branchNodes.length === 0 && (
                    <div className="text-[11px] text-slate-500 text-center py-4 border border-dashed border-slate-800 rounded">
                      No matching techs
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
