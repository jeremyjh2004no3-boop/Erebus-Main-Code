import type { FactionId } from '../data/types';
import type { BattleSummary } from '../engine/simulation';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';

interface GameOverModalProps {
  winner: FactionId;
  playerFaction: FactionId;
  duration: number;
  destroyed: number;
  lost: number;
  summary?: BattleSummary | null;
  isCampaignBattle?: boolean;
  isCampaignEnd?: boolean;
  onPrimaryAction: () => void;
  onReturnTitle: () => void;
}

function factionAccentText(f: FactionId): string {
  if (f === 'thanaric') return 'text-amber-300';
  if (f === 'xyntaria') return 'text-emerald-300';
  if (f === 'dronos') return 'text-orange-400';
  if (f === 'kurax') return 'text-purple-300';
  return 'text-sky-300';
}

function factionDotBg(f: FactionId): string {
  if (f === 'thanaric') return 'bg-amber-400';
  if (f === 'xyntaria') return 'bg-emerald-400';
  if (f === 'dronos') return 'bg-orange-500';
  if (f === 'kurax') return 'bg-purple-400';
  return 'bg-sky-400';
}

export function GameOverModal({
  winner,
  playerFaction,
  duration,
  destroyed,
  lost,
  summary,
  isCampaignBattle,
  isCampaignEnd,
  onPrimaryAction,
  onReturnTitle,
}: GameOverModalProps) {
  const victory = winner === playerFaction;
  const mins = Math.floor(duration / 60);
  const secs = Math.floor(duration % 60).toString().padStart(2, '0');

  const alliedDamage = summary?.damageDealtByFaction?.[playerFaction] ?? 0;
  const enemyFactionEntry = summary
    ? (Object.keys(summary.damageDealtByFaction) as FactionId[]).find(
        (f) => f !== playerFaction && (summary.damageDealtByFaction[f] > 0 || summary.casualties.some((c) => c.faction === f))
      )
    : undefined;
  const hostileDamage = enemyFactionEntry ? summary?.damageDealtByFaction?.[enemyFactionEntry] ?? 0 : 0;

  const alliedCasualties = summary?.casualties.filter((c) => c.faction === playerFaction) ?? [];
  const hostileCasualties = summary?.casualties.filter((c) => c.faction !== playerFaction) ?? [];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2.5 sm:p-4">
      <div className="hud-panel-strong max-w-xl w-full p-4 sm:p-6 text-center max-h-[92dvh] overflow-y-auto hud-scroll">
        <div
          className={`text-xs uppercase tracking-[0.26em] mb-1 ${
            victory ? 'text-emerald-300' : 'text-red-400'
          }`}
        >
          {isCampaignEnd ? 'Galactic War Concluded' : isCampaignBattle ? 'Sector Engagement Complete' : 'Skirmish Complete'}
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold uppercase tracking-wider text-slate-50">
          {victory ? 'Victory' : 'Defeat'}
        </h2>

        <div className={`grid ${summary ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-3 my-4 sm:my-5 py-3.5 border-y border-slate-800 font-mono-hud`}>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Duration</div>
            <div className="text-lg font-semibold text-slate-100">{mins}:{secs}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Destroyed</div>
            <div className="text-lg font-semibold text-emerald-300">{destroyed}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Lost</div>
            <div className="text-lg font-semibold text-red-300">{lost}</div>
          </div>
          {summary && (
            <div>
              <div className="text-[10px] uppercase text-slate-400">Damage Dealt</div>
              <div className={`text-sm font-semibold mt-0.5 ${factionAccentText(playerFaction)}`}>
                {alliedDamage.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">vs {hostileDamage.toLocaleString()}</div>
            </div>
          )}
        </div>

        {summary?.dominationSummary && (
          <div className="mb-4 px-3 py-2 border border-sky-500/35 bg-slate-900/70" data-testid="gameover-domination-scores">
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.2em] text-slate-400 mb-1.5">
              Domination Final Score · Target {summary.dominationSummary.scoreLimit}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 font-mono-hud text-xs">
              {summary.dominationSummary.entries.map((entry) => (
                <div
                  key={entry.key}
                  className={`px-2.5 py-1 border ${
                    entry.isPlayerSide ? 'border-sky-500/50 bg-sky-950/40' : 'border-slate-700 bg-slate-950/60'
                  }`}
                >
                  <span className="text-slate-300 mr-2">{entry.label}:</span>
                  <span className={`font-bold tabular-nums ${entry.isPlayerSide ? 'text-sky-200' : factionAccentText(entry.faction)}`}>
                    {entry.score}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Post-Battle MVP Warships & Casualty Breakdown */}
        {summary && (
          <div className="text-left space-y-4 mb-6" data-testid="post-battle-report">
            <div>
              <div className="text-[10px] font-mono-hud uppercase tracking-[0.2em] text-slate-400 mb-2">
                MVP Warships
              </div>
              {summary.mvpShips.length > 0 ? (
                <div className="space-y-1.5">
                  {summary.mvpShips.map((m, idx) => {
                    const uDef = UNITS[m.unitId];
                    const facName = FACTIONS[m.faction].shortName;
                    return (
                      <div
                        key={`${m.shipId}_${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-2.5 py-1.5 border border-slate-800 bg-slate-900/65 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-hud text-[10px] text-slate-500 w-4">#{idx + 1}</span>
                          <span className={`w-1.5 h-1.5 shrink-0 ${factionDotBg(m.faction)}`} />
                          <span className="font-semibold text-slate-100 truncate">{uDef?.name ?? m.unitId}</span>
                          <span className={`text-[10px] uppercase tracking-wider shrink-0 ${factionAccentText(m.faction)}`}>
                            {facName}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono-hud text-[11px] shrink-0">
                          <span className="text-slate-200">{m.damageDealt.toLocaleString()} dmg</span>
                          <span className="text-amber-300">{m.kills} {m.kills === 1 ? 'kill' : 'kills'}</span>
                          <span className={`text-[10px] uppercase ${m.survived ? 'text-emerald-400' : 'text-red-400'}`}>
                            {m.survived ? 'Active' : 'Lost'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-500 px-2.5 py-2 border border-slate-800/80 bg-slate-900/40">
                  No direct warship damage logged.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                <div className="text-[10px] font-mono-hud uppercase tracking-wider text-red-300/90 mb-1.5">
                  Allied Losses
                </div>
                {alliedCasualties.length > 0 ? (
                  <div className="space-y-1 text-xs">
                    {alliedCasualties.map((c) => (
                      <div key={c.unitId} className="flex items-center justify-between gap-2 text-slate-200">
                        <span className="truncate">{UNITS[c.unitId]?.name ?? c.unitId}</span>
                        <span className="font-mono-hud text-red-300">×{c.count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500">No warship losses</div>
                )}
              </div>

              <div className="border border-slate-800 bg-slate-900/50 p-2.5">
                <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-300/90 mb-1.5">
                  Hostile Losses
                </div>
                {hostileCasualties.length > 0 ? (
                  <div className="space-y-1 text-xs">
                    {hostileCasualties.map((c) => (
                      <div key={`${c.faction}_${c.unitId}`} className="flex items-center justify-between gap-2 text-slate-200">
                        <span className="truncate">{UNITS[c.unitId]?.name ?? c.unitId}</span>
                        <span className="font-mono-hud text-emerald-300">×{c.count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500">No enemy hulls lost</div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPrimaryAction}
            className={`px-5 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
              playerFaction === 'thanaric'
                ? 'hud-btn-primary-thanaric'
                : playerFaction === 'xyntaria'
                  ? 'hud-btn-primary-xyntaria'
                  : playerFaction === 'dronos'
                    ? 'hud-btn-primary-dronos'
                    : playerFaction === 'kurax'
                      ? 'hud-btn-primary-kurax'
                      : 'hud-btn-primary-vanati'
            }`}
          >
            {isCampaignEnd
              ? 'New Campaign'
              : isCampaignBattle
                ? 'Return to Galaxy Map'
                : 'Play Again'}
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="hud-btn px-4 py-2.5 text-xs font-medium uppercase tracking-wider cursor-pointer"
          >
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
