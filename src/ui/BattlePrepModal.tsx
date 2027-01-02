import { useEffect, useState } from 'react';
import { Shield, Swords, RotateCcw, Crosshair } from 'lucide-react';
import type { CampaignState, FactionId, FleetComposition } from '../data/types';
import { FACTIONS } from '../data/factions';
import { SECTOR_BY_ID } from '../data/galaxy';
import { UNITS } from '../data/units';
import { pickPortrait } from '../data/portraits';
import { getAdmiralProfile, getFleetAdmiralIds } from '../engine/admirals';
import {
  BATTLE_SIZE_OPTIONS,
  getDefenseStationGarrisonLabel,
  getDefenseStationGarrisonUnits,
  sanitizeBattleSize,
  type BattleSizeOption,
} from '../engine/garrison';
import { loadGameSettings, patchGameSettings } from '../engine/gameSettings';
import { getCachedShipThumbnail, subscribeShipThumbnail } from '../render3d/shipThumbnailCache';
import { audio } from '../engine/audio';

interface BattlePrepModalProps {
  campaign: CampaignState;
  sectorId: string;
  onEnterBattle: () => void;
  onAutoResolve?: () => void;
  onWithdraw: () => void;
}

interface ForceRow {
  unitId: string;
  name: string;
  shipClass: string;
  count: number;
  threat: number;
  avgHull: number;
  isGarrison?: boolean;
}

function summarizeForce(ships: FleetComposition[], garrisonUnitIds: string[] = []) {
  const counts = new Map<string, ForceRow>();
  let totalThreat = 0;
  let totalWarships = 0;

  for (const sc of ships) {
    const def = UNITS[sc.unitId];
    if (!def) continue;
    const hpW = 0.5 + 0.5 * Math.max(0, Math.min(1, sc.hullRatio));
    const thr = def.threatRating * hpW;
    totalThreat += thr;
    if (!def.isStarfighter && def.shipClass !== 'base' && def.shipClass !== 'structure') {
      totalWarships++;
    }
    const prev = counts.get(sc.unitId);
    if (prev) {
      prev.avgHull = (prev.avgHull * prev.count + sc.hullRatio) / (prev.count + 1);
      prev.count++;
      prev.threat += thr;
    } else {
      counts.set(sc.unitId, {
        unitId: sc.unitId,
        name: def.name,
        shipClass: def.shipClass,
        count: 1,
        threat: thr,
        avgHull: sc.hullRatio,
      });
    }
  }

  for (const gId of garrisonUnitIds) {
    const def = UNITS[gId];
    if (!def) continue;
    const thr = def.threatRating;
    totalThreat += thr;
    if (!def.isStarfighter && def.shipClass !== 'base' && def.shipClass !== 'structure') {
      totalWarships++;
    }
    const key = `${gId}__gar`;
    const prev = counts.get(key);
    if (prev) {
      prev.count++;
      prev.threat += thr;
    } else {
      counts.set(key, {
        unitId: gId,
        name: def.name,
        shipClass: def.shipClass,
        count: 1,
        threat: thr,
        avgHull: 1,
        isGarrison: true,
      });
    }
  }

  const order: Record<string, number> = {
    base: 0,
    structure: 1,
    capital: 2,
    cruiser: 3,
    frigate: 4,
    corvette: 5,
    fighter: 6,
    interceptor: 7,
    bomber: 8,
  };
  return {
    rows: Array.from(counts.values()).sort(
      (a, b) => (order[a.shipClass] ?? 9) - (order[b.shipClass] ?? 9) || b.threat - a.threat
    ),
    totalShips: ships.length + garrisonUnitIds.length,
    totalWarships,
    totalThreat: Math.round(totalThreat),
  };
}

function factionTheme(f: FactionId) {
  if (f === 'thanaric') {
    return {
      text: 'text-amber-200',
      border: 'border-amber-500/70',
      ring: 'border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.45)]',
      bar: 'bg-gradient-to-r from-red-700 via-red-500 to-amber-500',
      banner: 'bg-red-950/60 border-amber-500/50',
      accentHex: '#f59e0b',
    };
  }
  if (f === 'xyntaria') {
    return {
      text: 'text-emerald-200',
      border: 'border-emerald-500/70',
      ring: 'border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.4)]',
      bar: 'bg-gradient-to-r from-emerald-800 via-emerald-500 to-teal-400',
      banner: 'bg-emerald-950/60 border-emerald-500/50',
      accentHex: '#34d399',
    };
  }
  if (f === 'dronos') {
    return {
      text: 'text-orange-200',
      border: 'border-orange-500/75',
      ring: 'border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.5)]',
      bar: 'bg-gradient-to-r from-orange-800 via-orange-500 to-amber-400',
      banner: 'bg-orange-950/60 border-orange-500/50',
      accentHex: '#f97316',
    };
  }
  if (f === 'kurax') {
    return {
      text: 'text-purple-200',
      border: 'border-purple-500/75',
      ring: 'border-purple-400 shadow-[0_0_24px_rgba(168,85,247,0.5)]',
      bar: 'bg-gradient-to-r from-purple-800 via-purple-500 to-fuchsia-400',
      banner: 'bg-purple-950/60 border-purple-500/50',
      accentHex: '#c084fc',
    };
  }
  return {
    text: 'text-sky-200',
    border: 'border-sky-500/70',
    ring: 'border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.45)]',
    bar: 'bg-gradient-to-r from-sky-800 via-sky-500 to-cyan-300',
    banner: 'bg-sky-950/60 border-sky-500/50',
    accentHex: '#38bdf8',
  };
}

function ShipUnitCard({ row, faction }: { row: ForceRow; faction: FactionId }) {
  const [src, setSrc] = useState<string | null>(() => getCachedShipThumbnail(row.unitId));
  useEffect(() => {
    setSrc(getCachedShipThumbnail(row.unitId));
    return subscribeShipThumbnail(row.unitId, (url) => setSrc(url), false);
  }, [row.unitId]);

  const theme = factionTheme(faction);
  const hullPct = Math.max(8, Math.min(100, Math.round(row.avgHull * 100)));

  return (
    <div
      className={`relative flex flex-col overflow-hidden bg-[#0a101d] border ${
        row.isGarrison ? 'border-amber-400/70' : theme.border
      } shadow-md`}
      title={`${row.name} ×${row.count}${row.isGarrison ? ' (Planetary Garrison)' : ''}`}
    >
      <div className="relative h-14 sm:h-16 bg-[#050810] flex items-center justify-center overflow-hidden">
        {src ? (
          <img
            src={src}
            alt={row.name}
            className="w-full h-full object-contain p-0.5"
            draggable={false}
          />
        ) : (
          <span className="text-[9px] font-mono-hud uppercase tracking-wider text-slate-500">
            {row.shipClass.slice(0, 4)}
          </span>
        )}
        <span className="absolute top-0.5 left-0.5 px-1 py-0.2 bg-black/80 text-[8px] font-mono-hud uppercase text-slate-300 leading-tight">
          {row.isGarrison ? 'GAR' : row.shipClass.slice(0, 3)}
        </span>
        <span className="absolute bottom-0.5 right-0.5 px-1.5 py-0.2 bg-black/90 border border-slate-600/80 text-[10px] font-mono-hud font-bold text-amber-200 leading-tight">
          ×{row.count}
        </span>
      </div>
      <div className="px-1.5 py-1 bg-[#080d18] border-t border-slate-800">
        <div className="text-[9.5px] font-semibold text-slate-100 truncate leading-tight">
          {row.name}
        </div>
        <div className="mt-1 h-1 w-full bg-slate-900 overflow-hidden">
          <div
            className={`h-full ${hullPct > 60 ? 'bg-emerald-400' : hullPct > 30 ? 'bg-amber-400' : 'bg-red-500'}`}
            style={{ width: `${hullPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function BattlePrepModal({ campaign, sectorId, onEnterBattle, onAutoResolve, onWithdraw }: BattlePrepModalProps) {
  const [battleSize, setBattleSize] = useState<BattleSizeOption>(() =>
    sanitizeBattleSize(loadGameSettings().battleSize)
  );
  const pf = campaign.playerFaction;
  const sec = campaign.sectors[sectorId];
  const secDef = SECTOR_BY_ID[sectorId];
  const isDeepSpace = campaign.pendingBattleKind === 'deep_space' && Boolean(campaign.pendingBattleFleetIds);
  const isThreeWay = campaign.pendingBattleKind === 'three_way';
  const isDefensive = !isDeepSpace && !isThreeWay && sec?.owner === pf;
  const canWithdraw = !isThreeWay && !isDefensive;
  const playerRoleLabel = isThreeWay ? 'Intervening' : isDefensive ? 'Defender' : 'Attacker';
  const enemyRoleLabel = isThreeWay ? 'Hostile' : isDefensive ? 'Attacker' : 'Defender';
  const canPreviewAutoResolve = Boolean(onAutoResolve && !isThreeWay);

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

  const playerFleets =
    isDeepSpace && campaign.pendingBattleFleetIds
      ? campaign.fleets.filter((f) => f.id === campaign.pendingBattleFleetIds![0])
      : campaign.fleets.filter((f) => f.faction === pf && f.sectorId === sectorId && !f.movingToSectorId);

  const enemyFleets =
    isDeepSpace && campaign.pendingBattleFleetIds
      ? campaign.fleets.filter((f) => f.id === campaign.pendingBattleFleetIds![1])
      : campaign.fleets.filter((f) => f.faction !== pf && f.sectorId === sectorId && !f.movingToSectorId);

  const enemyFaction: FactionId =
    campaign.pendingBattleEnemyFaction ??
    enemyFleets[0]?.faction ??
    (sec?.owner && sec.owner !== pf ? sec.owner : pf === 'thanaric' ? 'vanati' : 'thanaric');

  const hasDefStation = !isDeepSpace && Boolean(sec?.structures.includes('defense_station'));
  const defLevel = hasDefStation ? Math.max(1, sec?.defenseStationLevel ?? 1) : 0;

  const playerGarrison = isDefensive && defLevel > 0 ? getDefenseStationGarrisonUnits(pf, defLevel) : [];
  const enemyGarrison =
    !isDeepSpace && sec?.owner === enemyFaction && defLevel > 0
      ? getDefenseStationGarrisonUnits(enemyFaction, defLevel)
      : [];

  const playerShips: FleetComposition[] = playerFleets.flatMap((f) => f.ships);
  const enemyShips: FleetComposition[] = enemyFleets.flatMap((f) => f.ships);

  if (!isDeepSpace && sec?.hasBase && sec.baseUnitId) {
    const baseComp: FleetComposition = {
      id: 'base',
      unitId: sec.baseUnitId,
      hullRatio: sec.baseHpRatio ?? 1,
      armorRatio: 1,
      shieldRatio: 1,
      subsystemEngine: 100,
      subsystemWeapon: 100,
    };
    if (sec.owner === pf) playerShips.unshift(baseComp);
    else if (sec.owner === enemyFaction) enemyShips.unshift(baseComp);
  }

  const playerSummary = summarizeForce(playerShips, playerGarrison);
  const enemySummary = summarizeForce(enemyShips, enemyGarrison);

  const playerDeployed = Math.min(battleSize, playerSummary.totalWarships);
  const playerReinforcing = Math.max(0, playerSummary.totalWarships - battleSize);
  const enemyDeployed = Math.min(battleSize, enemySummary.totalWarships);
  const enemyReinforcing = Math.max(0, enemySummary.totalWarships - battleSize);

  const totalPower = Math.max(1, playerSummary.totalThreat + enemySummary.totalThreat);
  const pPct = Math.max(5, Math.min(95, Math.round((playerSummary.totalThreat / totalPower) * 100)));
  const ePct = 100 - pPct;

  const playerAdms = Array.from(new Set(playerFleets.flatMap((f) => getFleetAdmiralIds(f))))
    .map((id) => getAdmiralProfile(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const enemyAdms = Array.from(new Set(enemyFleets.flatMap((f) => getFleetAdmiralIds(f))))
    .map((id) => getAdmiralProfile(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const hashRng = (seed: string) => {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const v = ((h >>> 0) % 10000) / 10000;
    return () => v;
  };
  const pPortrait = pickPortrait(pf, 'command', hashRng(`${sectorId}_p_${playerAdms[0]?.id ?? 'cmd'}`));
  const ePortrait = pickPortrait(enemyFaction, 'command', hashRng(`${sectorId}_e_${enemyAdms[0]?.id ?? 'cmd'}`));

  const pTheme = factionTheme(pf);
  const eTheme = factionTheme(enemyFaction);
  const title = campaign.pendingBattleName ?? secDef?.name ?? sectorId;

  const handleSizeChange = (next: BattleSizeOption) => {
    setBattleSize(next);
    patchGameSettings({ battleSize: next });
    audio.playUiClick(540);
  };

  return (
    <div
      data-testid="battle-prep-modal"
      className="fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto lg:overflow-hidden bg-[#050811]"
    >
      {/* Dramatic orbital horizon backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 34%, hsla(${secDef?.planetHue ?? 205}, 62%, 28%, 0.42) 0%, rgba(5,8,17,0.78) 44%, rgba(4,6,12,0.97) 100%)`,
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/95 via-[#060a14]/75 to-transparent" />

      {/* Top Battle Header */}
      <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-4 pb-2 border-b border-slate-700/60 bg-black/55">
        <div className="flex items-center gap-3 min-w-0">
          <Crosshair className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.24em] text-amber-300/90">
              {isThreeWay
                ? 'Three-Way Engagement'
                : isDeepSpace
                  ? 'Deep-Space Intercept'
                  : isDefensive
                    ? 'Planetary Defense'
                    : 'Planetary Assault'}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold uppercase tracking-[0.14em] text-slate-50 leading-tight truncate">
              {title}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {defLevel > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 border border-amber-400/60 bg-amber-950/50 text-[10px] font-mono-hud uppercase tracking-wider text-amber-200">
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              Garrison Lv {defLevel}/5 · {getDefenseStationGarrisonLabel(defLevel)}
            </div>
          )}
          <label className="hidden sm:flex items-center gap-2 text-[10px] font-mono-hud uppercase tracking-wider text-slate-300">
            Battle Size
            <select
              data-testid="battle-prep-size-select"
              value={battleSize}
              onChange={(e) => handleSizeChange(sanitizeBattleSize(Number(e.target.value)))}
              className="bg-[#091120] border border-slate-600 text-slate-100 px-2 py-1 text-xs font-mono-hud cursor-pointer focus:outline-none focus:border-amber-400"
            >
              {BATTLE_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}v{opt} ({opt * 2} total)
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Central Battlefield Flanking Admiral Portraits (Total War style) */}
      <div className="relative z-10 flex-1 flex items-center justify-between px-4 sm:px-14 py-3 lg:py-0 min-h-0 shrink-0 lg:shrink">
        {/* Player Admiral Medallion */}
        <div className="flex flex-col items-center gap-2">
          <div className={`w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 overflow-hidden bg-slate-900 ${pTheme.ring}`}>
            <img
              src={pPortrait.src}
              alt={playerAdms[0]?.name ?? FACTIONS[pf].name}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="text-center">
            <div className="mb-1 flex justify-center">
              <span
                data-testid="battle-prep-player-role"
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[9.5px] font-mono-hud font-bold uppercase tracking-[0.18em] border ${
                  isDefensive
                    ? 'border-emerald-400/80 bg-emerald-950/70 text-emerald-200'
                    : 'border-amber-400/80 bg-amber-950/70 text-amber-200'
                }`}
              >
                {isDefensive ? <Shield className="w-2.5 h-2.5" /> : <Swords className="w-2.5 h-2.5" />}
                {playerRoleLabel}
              </span>
            </div>
            <div className={`text-xs sm:text-sm font-bold uppercase tracking-wider ${pTheme.text}`}>
              {FACTIONS[pf].name}
            </div>
            <div className="text-[10px] font-mono-hud text-slate-300">
              {playerAdms[0] ? `${playerAdms[0].name} · ${playerAdms[0].rankLabel}` : 'Fleet Commander'}
            </div>
            {playerAdms.length > 1 && (
              <div className="text-[9px] font-mono-hud text-amber-300/90">
                +{playerAdms.length - 1} supporting admiral{playerAdms.length > 2 ? 's' : ''}
              </div>
            )}
          </div>
        </div>

        {/* Center VS Crest */}
        <div className="hidden md:flex flex-col items-center text-center max-w-md px-6">
          <div className="w-16 h-16 rounded-full border-2 border-amber-400/70 bg-black/70 flex items-center justify-center shadow-[0_0_32px_rgba(245,158,11,0.3)] mb-3">
            <Swords className="w-7 h-7 text-amber-300" />
          </div>
          <div className="text-xs font-mono-hud uppercase tracking-[0.22em] text-slate-300 mb-1">
            Balance of Power
          </div>
          <div className="w-64 h-3.5 bg-slate-900 border border-amber-400/50 flex overflow-hidden shadow-inner">
            <div className={`h-full transition-all duration-300 ${pTheme.bar}`} style={{ width: `${pPct}%` }} />
            <div className={`h-full transition-all duration-300 ${eTheme.bar}`} style={{ width: `${ePct}%` }} />
          </div>
          <div className="w-64 flex justify-between mt-1 text-[11px] font-mono-hud">
            <span className={pTheme.text}>{pPct}% · {playerSummary.totalThreat} PWR</span>
            <span className={eTheme.text}>{enemySummary.totalThreat} PWR · {ePct}%</span>
          </div>
          <p className="mt-3 text-[11px] text-slate-400 leading-snug">
            {secDef?.description ?? 'Commit your line ships forward, protect command vessels, and exploit flank arcs.'}
          </p>
        </div>

        {/* Enemy Admiral Medallion */}
        <div className="flex flex-col items-center gap-2">
          <div className={`w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 overflow-hidden bg-slate-900 ${eTheme.ring}`}>
            <img
              src={ePortrait.src}
              alt={enemyAdms[0]?.name ?? FACTIONS[enemyFaction].name}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="text-center">
            <div className="mb-1 flex justify-center">
              <span
                data-testid="battle-prep-enemy-role"
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[9.5px] font-mono-hud font-bold uppercase tracking-[0.18em] border ${
                  !isThreeWay && !isDefensive
                    ? 'border-emerald-400/80 bg-emerald-950/70 text-emerald-200'
                    : 'border-red-400/80 bg-red-950/70 text-red-200'
                }`}
              >
                {!isThreeWay && !isDefensive ? <Shield className="w-2.5 h-2.5" /> : <Swords className="w-2.5 h-2.5" />}
                {enemyRoleLabel}
              </span>
            </div>
            <div className={`text-xs sm:text-sm font-bold uppercase tracking-wider ${eTheme.text}`}>
              {FACTIONS[enemyFaction].name}
            </div>
            <div className="text-[10px] font-mono-hud text-slate-300">
              {enemyAdms[0] ? `${enemyAdms[0].name} · ${enemyAdms[0].rankLabel}` : 'Enemy Commander'}
            </div>
            {enemyGarrison.length > 0 && (
              <div className="text-[9px] font-mono-hud text-amber-300/90">
                Includes Lv {defLevel} Garrison ({enemyGarrison.length} hulls)
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Total War Deployment Deck: Your Forces | Center Actions | Enemy Forces */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1fr_280px_1fr] gap-2.5 px-3 sm:px-6 pb-4 sm:pb-5 lg:max-h-[44dvh]">
        {/* Your Forces Card Grid */}
        <div className={`flex flex-col border ${pTheme.border} bg-[#060b16]/95 overflow-hidden`}>
          <div className={`flex items-center justify-between px-3 py-1.5 border-b ${pTheme.banner}`}>
            <span className={`text-xs font-bold uppercase tracking-wider ${pTheme.text}`}>
              Your Forces · {playerRoleLabel}
            </span>
            <span className="text-[10px] font-mono-hud text-slate-200">
              Deployed {playerDeployed} · Reinforcing {playerReinforcing}
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto hud-scroll p-2 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 content-start">
            {playerSummary.rows.length === 0 ? (
              <div className="col-span-full text-xs text-slate-500 text-center py-4">
                Local garrison &amp; vanguard detachment
              </div>
            ) : (
              playerSummary.rows.map((r) => (
                <ShipUnitCard key={`${r.unitId}_${r.isGarrison ? 'g' : 'f'}`} row={r} faction={pf} />
              ))
            )}
          </div>
        </div>

        {/* Center Command Box */}
        <div className="order-first lg:order-none flex flex-col justify-between gap-2.5 border border-amber-400/60 bg-[#080e1a]/95 p-3">
          <div className="space-y-2 text-center">
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.2em] text-amber-300">
              Battle Deployment
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono-hud text-slate-300 border-y border-slate-800 py-1.5">
              <span>{playerSummary.totalShips} hulls</span>
              <span className="text-amber-300 font-bold">{battleSize}v{battleSize} Cap</span>
              <span>{enemySummary.totalShips} hulls</span>
            </div>
            <div className="sm:hidden">
              <select
                value={battleSize}
                onChange={(e) => handleSizeChange(sanitizeBattleSize(Number(e.target.value)))}
                className="w-full bg-[#091120] border border-slate-600 text-slate-100 px-2 py-1 text-xs font-mono-hud"
              >
                {BATTLE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    Battle Size: {opt} per side ({opt * 2} total)
                  </option>
                ))}
              </select>
            </div>
            <div
              data-testid="battle-prep-objective"
              className={`text-[10px] font-mono-hud leading-snug px-2 py-1.5 border ${
                isThreeWay
                  ? 'border-purple-500/45 bg-purple-950/30 text-purple-200'
                  : isDefensive
                    ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200'
                    : 'border-amber-500/45 bg-amber-950/30 text-amber-200'
              }`}
            >
              {isThreeWay
                ? 'Eliminate all rival factions to seize the sector.'
                : isDefensive
                  ? 'DEFEND: Hold position for 20:00 or destroy all attackers.'
                  : 'ATTACK: Defeat every enemy ship within 20:00.'}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="battle-prep-enter-btn"
              onClick={() => {
                audio.unlock();
                audio.playOrderConfirm();
                onEnterBattle();
              }}
              className="w-full py-2.5 px-4 text-xs font-bold uppercase tracking-[0.16em] bg-amber-500/30 border border-amber-400 text-amber-50 hover:bg-amber-500/45 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              Enter Battle
            </button>
            {canPreviewAutoResolve && (
              <button
                type="button"
                data-testid="battle-prep-autoresolve-btn"
                onClick={() => {
                  audio.unlock();
                  audio.playUiClick(720);
                  onAutoResolve?.();
                }}
                className="w-full py-2 px-4 text-[11px] font-bold uppercase tracking-[0.14em] border border-sky-400/75 bg-sky-950/60 hover:bg-sky-900/75 text-sky-100 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Auto-Resolve
              </button>
            )}
            {canWithdraw && (
              <button
                type="button"
                data-testid="battle-prep-withdraw-btn"
                onClick={() => {
                  audio.playUiClick(420);
                  onWithdraw();
                }}
                className="hud-btn w-full py-2 px-4 text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Withdraw
              </button>
            )}
          </div>
        </div>

        {/* Enemy Forces Card Grid */}
        <div className={`flex flex-col border ${eTheme.border} bg-[#060b16]/95 overflow-hidden`}>
          <div className={`flex items-center justify-between px-3 py-1.5 border-b ${eTheme.banner}`}>
            <span className={`text-xs font-bold uppercase tracking-wider ${eTheme.text}`}>
              Enemy Forces · {enemyRoleLabel}
            </span>
            <span className="text-[10px] font-mono-hud text-slate-200">
              Deployed {enemyDeployed} · Reinforcing {enemyReinforcing}
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto hud-scroll p-2 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5 content-start">
            {enemySummary.rows.length === 0 ? (
              <div className="col-span-full text-xs text-slate-500 text-center py-4">
                Hostile orbital defense detachment
              </div>
            ) : (
              enemySummary.rows.map((r) => (
                <ShipUnitCard key={`${r.unitId}_${r.isGarrison ? 'g' : 'f'}`} row={r} faction={enemyFaction} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
