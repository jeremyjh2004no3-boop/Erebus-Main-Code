import { useEffect } from 'react';
import { ShieldAlert, Swords, RotateCcw } from 'lucide-react';
import type { CampaignState, FactionId, FleetComposition } from '../data/types';
import { FACTIONS } from '../data/factions';
import { SECTOR_BY_ID } from '../data/galaxy';
import { UNITS } from '../data/units';
import { getAdmiralProfile, getFleetAdmiralIds } from '../engine/admirals';
import { audio } from '../engine/audio';

interface BattlePrepModalProps {
  campaign: CampaignState;
  sectorId: string;
  onEnterBattle: () => void;
  onWithdraw: () => void;
}

function summarizeShips(ships: FleetComposition[]) {
  const counts = new Map<string, { unitId: string; name: string; shipClass: string; count: number; threat: number }>();
  let totalThreat = 0;
  for (const sc of ships) {
    const def = UNITS[sc.unitId];
    if (!def) continue;
    const hpW = 0.5 + 0.5 * Math.max(0, Math.min(1, sc.hullRatio));
    const thr = def.threatRating * hpW;
    totalThreat += thr;
    const prev = counts.get(sc.unitId);
    if (prev) {
      prev.count++;
      prev.threat += thr;
    } else {
      counts.set(sc.unitId, {
        unitId: sc.unitId,
        name: def.name,
        shipClass: def.shipClass,
        count: 1,
        threat: thr,
      });
    }
  }
  const order: Record<string, number> = {
    capital: 0,
    cruiser: 1,
    frigate: 2,
    corvette: 3,
    fighter: 4,
    interceptor: 5,
    bomber: 6,
    base: 7,
    structure: 8,
  };
  return {
    rows: Array.from(counts.values()).sort((a, b) => (order[a.shipClass] ?? 9) - (order[b.shipClass] ?? 9) || b.threat - a.threat),
    totalShips: ships.length,
    totalThreat: Math.round(totalThreat),
  };
}

function factionBarBg(f: FactionId): string {
  if (f === 'thanaric') return 'bg-red-500';
  if (f === 'xyntaria') return 'bg-emerald-500';
  if (f === 'dronos') return 'bg-orange-500';
  return 'bg-sky-500';
}

function factionText(f: FactionId): string {
  if (f === 'thanaric') return 'text-amber-300';
  if (f === 'xyntaria') return 'text-emerald-300';
  if (f === 'dronos') return 'text-orange-300';
  return 'text-sky-300';
}

export function BattlePrepModal({ campaign, sectorId, onEnterBattle, onWithdraw }: BattlePrepModalProps) {
  const pf = campaign.playerFaction;
  const sec = campaign.sectors[sectorId];
  const secDef = SECTOR_BY_ID[sectorId];
  const isDeepSpace = campaign.pendingBattleKind === 'deep_space' && Boolean(campaign.pendingBattleFleetIds);
  const isThreeWay = campaign.pendingBattleKind === 'three_way';
  const isDefensive = !isDeepSpace && !isThreeWay && sec?.owner === pf;
  const canWithdraw = !isThreeWay && !isDefensive;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (canWithdraw) {
        audio.playUiClick(420);
        onWithdraw();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [canWithdraw, onWithdraw]);

  const playerFleet =
    (isDeepSpace && campaign.pendingBattleFleetIds
      ? campaign.fleets.find((f) => f.id === campaign.pendingBattleFleetIds![0])
      : campaign.fleets.find((f) => f.faction === pf && f.sectorId === sectorId && !f.movingToSectorId)) ??
    campaign.fleets.find((f) => f.faction === pf && f.id === campaign.selectedFleetId) ??
    null;

  const enemyFleet =
    (isDeepSpace && campaign.pendingBattleFleetIds
      ? campaign.fleets.find((f) => f.id === campaign.pendingBattleFleetIds![1])
      : campaign.fleets.find((f) => f.faction !== pf && f.sectorId === sectorId && !f.movingToSectorId)) ??
    null;

  const enemyFaction: FactionId =
    campaign.pendingBattleEnemyFaction ??
    enemyFleet?.faction ??
    (sec?.owner && sec.owner !== pf ? sec.owner : pf === 'thanaric' ? 'vanati' : 'thanaric');

  const playerSummary = summarizeShips(playerFleet?.ships ?? []);
  const enemyShips: FleetComposition[] = [...(enemyFleet?.ships ?? [])];
  if (!isDeepSpace && sec?.hasBase && sec.baseUnitId && sec.owner === enemyFaction) {
    enemyShips.unshift({
      id: 'base',
      unitId: sec.baseUnitId,
      hullRatio: sec.baseHpRatio ?? 1,
      armorRatio: 1,
      shieldRatio: 1,
      subsystemEngine: 100,
      subsystemWeapon: 100,
    });
  }
  const enemySummary = summarizeShips(enemyShips);

  const totalPower = Math.max(1, playerSummary.totalThreat + enemySummary.totalThreat);
  const pPct = Math.max(5, Math.min(95, Math.round((playerSummary.totalThreat / totalPower) * 100)));
  const ePct = 100 - pPct;

  const playerAdmNames = (playerFleet ? getFleetAdmiralIds(playerFleet) : [])
    .map((id) => getAdmiralProfile(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const enemyAdmNames = (enemyFleet ? getFleetAdmiralIds(enemyFleet) : [])
    .map((id) => getAdmiralProfile(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const title = campaign.pendingBattleName ?? secDef?.name ?? sectorId;

  return (
    <div
      data-testid="battle-prep-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2.5 sm:p-4"
    >
      <div className="w-full max-w-[780px] bg-[#070d18]/98 border border-amber-400/60 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-slate-800 bg-gradient-to-r from-[#1c1010]/90 via-[#0b1322]/90 to-[#0c1b2d]/90 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <ShieldAlert className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono-hud uppercase tracking-[0.18em] sm:tracking-[0.22em] text-amber-300/90 truncate">
                {isThreeWay
                  ? 'Three-Way Engagement · Expanded Arena'
                  : isDeepSpace
                    ? 'Deep-Space Intercept · Battle Prep'
                    : 'Fleet Contact · Battle Preparation'}
              </div>
              <h2 className="text-base sm:text-xl font-bold uppercase tracking-wider text-slate-50 leading-tight truncate">
                {title}
              </h2>
            </div>
          </div>
          <div className="text-right font-mono-hud text-[10px] text-slate-400 ml-auto">
            <div>Auto-Resolve</div>
            <div className="text-slate-300">Unlocks at 60s</div>
          </div>
        </div>

        {/* Power Balance Bar */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-slate-800/80 bg-[#050911]">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs font-mono-hud uppercase tracking-wider mb-1.5">
            <span className={`font-bold ${factionText(pf)}`}>
              {FACTIONS[pf].shortName} · {playerSummary.totalShips} ships · {pPct}%
            </span>
            <span className={`font-bold ${factionText(enemyFaction)}`}>
              {FACTIONS[enemyFaction].shortName} · {enemySummary.totalShips} ships · {ePct}%
            </span>
          </div>
          <div className="h-3 w-full bg-slate-900 border border-slate-700 flex overflow-hidden">
            <div className={`h-full transition-all ${factionBarBg(pf)}`} style={{ width: `${pPct}%` }} />
            <div className={`h-full transition-all ${factionBarBg(enemyFaction)}`} style={{ width: `${ePct}%` }} />
          </div>
        </div>

        {/* Fleet Manifests */}
        <div className="flex-1 min-h-0 overflow-y-auto hud-scroll grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-800">
          {/* Player Side */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className={`text-xs font-bold uppercase tracking-wider ${factionText(pf)}`}>
                {FACTIONS[pf].name}
              </div>
              <div className="text-[10px] font-mono-hud text-slate-400">
                Power {playerSummary.totalThreat}
              </div>
            </div>
            {playerAdmNames.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {playerAdmNames.map((a) => (
                  <span
                    key={a.id}
                    className="px-2 py-0.5 text-[10px] font-mono-hud border bg-slate-900/90 text-slate-100"
                    style={{ borderColor: a.accentColor }}
                  >
                    {a.name} · {a.rankLabel}
                  </span>
                ))}
              </div>
            )}
            <div className="space-y-1">
              {playerSummary.rows.length === 0 ? (
                <div className="text-xs text-slate-500 py-3">Garrison / Vanguard detachment</div>
              ) : (
                playerSummary.rows.map((r) => (
                  <div
                    key={r.unitId}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-slate-900/60 border border-slate-800/80 text-xs"
                  >
                    <div className="truncate">
                      <span className="font-mono-hud text-[9px] uppercase text-slate-400 mr-2">{r.shipClass}</span>
                      <span className="text-slate-100 font-medium">{r.name}</span>
                    </div>
                    <span className="font-mono-hud font-bold text-slate-200 ml-2">×{r.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Enemy Side */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className={`text-xs font-bold uppercase tracking-wider ${factionText(enemyFaction)}`}>
                {FACTIONS[enemyFaction].name}
              </div>
              <div className="text-[10px] font-mono-hud text-slate-400">
                Power {enemySummary.totalThreat}
              </div>
            </div>
            {enemyAdmNames.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {enemyAdmNames.map((a) => (
                  <span
                    key={a.id}
                    className="px-2 py-0.5 text-[10px] font-mono-hud border bg-slate-900/90 text-slate-100"
                    style={{ borderColor: a.accentColor }}
                  >
                    {a.name} · {a.rankLabel}
                  </span>
                ))}
              </div>
            )}
            <div className="space-y-1">
              {enemySummary.rows.length === 0 ? (
                <div className="text-xs text-slate-500 py-3">Hostile planetary patrol</div>
              ) : (
                enemySummary.rows.map((r) => (
                  <div
                    key={r.unitId}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-slate-900/60 border border-slate-800/80 text-xs"
                  >
                    <div className="truncate">
                      <span className="font-mono-hud text-[9px] uppercase text-slate-400 mr-2">{r.shipClass}</span>
                      <span className="text-slate-100 font-medium">{r.name}</span>
                    </div>
                    <span className="font-mono-hud font-bold text-slate-200 ml-2">×{r.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-t border-slate-800 bg-[#050911] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="text-[11px] text-slate-400">
            Deploy tanks forward, keep Command Ships &amp; Carriers rear, and commit wings to combat or recon.
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {canWithdraw && (
              <button
                type="button"
                data-testid="battle-prep-withdraw-btn"
                onClick={() => {
                  audio.playUiClick(420);
                  onWithdraw();
                }}
                className="hud-btn px-3.5 sm:px-4 py-2.5 sm:py-2 text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Withdraw
              </button>
            )}
            <button
              type="button"
              data-testid="battle-prep-enter-btn"
              onClick={() => {
                audio.unlock();
                audio.playOrderConfirm();
                onEnterBattle();
              }}
              className="flex-1 sm:flex-initial justify-center px-5 sm:px-6 py-2.5 sm:py-2 text-xs font-bold uppercase tracking-[0.14em] bg-amber-500/25 border border-amber-400 text-amber-100 hover:bg-amber-500/40 flex items-center gap-2 cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              Enter Battle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
