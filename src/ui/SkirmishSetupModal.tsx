import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ListPlus, Minus, Plus, RotateCcw, Search, Swords, Trash2, UserCheck, X } from 'lucide-react';
import type { Difficulty, FactionId, ShipClass, UnitDef } from '../data/types';
import { FACTIONS } from '../data/factions';
import { PORTRAITS, ROLE_LABELS, type PortraitEntry, type PortraitRole } from '../data/portraits';
import {
  buildSkirmishPreset,
  clampFleetCount,
  clampLoadout,
  computeSkirmishFleetTotals,
  DEFAULT_SKIRMISH_CREDITS,
  fleetEntriesToMap,
  getDefaultOpponentFaction,
  getDefaultTierAdmirals,
  getSkirmishRoster,
  getThirdFaction,
  mapToFleetEntries,
  MAX_COUNT_PER_UNIT,
  MAX_LOADOUT_TYPES,
  resizeMultiSkirmishConfig,
  SKIRMISH_ADMIRAL_TIERS,
  SKIRMISH_CREDIT_OPTIONS,
  type MultiSkirmishConfig,
  type SkirmishPresetId,
  type SkirmishSlotConfig,
} from '../data/skirmishPresets';
import { WEAPONS, getWeaponTag } from '../data/weapons';
import { getCachedShipThumbnail, requestShipThumbnail } from '../render3d/shipThumbnailCache';
import { audio } from '../engine/audio';

interface SkirmishSetupProps {
  playerFaction: FactionId;
  difficulty: Difficulty;
  config: MultiSkirmishConfig;
  onPlayerFactionChange: (f: FactionId) => void;
  onDifficultyChange: (d: Difficulty) => void;
  onConfigChange: (next: MultiSkirmishConfig) => void;
  onLaunch: () => void;
  onBack: () => void;
}

const ROLE_TABS: Array<{ id: 'all' | PortraitRole; label: string }> = [
  { id: 'all', label: 'All (50)' },
  { id: 'command', label: 'Command' },
  { id: 'gov', label: 'Council' },
  { id: 'admin', label: 'Admin' },
  { id: 'pilot', label: 'Pilots' },
  { id: 'soldier', label: 'Infantry' },
];


function findPortrait(faction: FactionId, id: string): PortraitEntry {
  return (
    PORTRAITS.find((p) => p.id === id && p.faction === faction) ??
    PORTRAITS.find((p) => p.faction === faction && p.role === 'command') ??
    PORTRAITS[0]
  );
}

/**
 * 3D isometric ship thumbnail rendered lazily via the shared offscreen WebGLRenderer cache.
 */
function Ship3DThumbnail({ unit }: { unit: UnitDef }) {
  const [url, setUrl] = useState<string | null>(() => getCachedShipThumbnail(unit.id, unit.faction));

  useEffect(() => {
    let alive = true;
    const hit = getCachedShipThumbnail(unit.id, unit.faction);
    if (hit) {
      setUrl(hit);
      return;
    }
    requestShipThumbnail(unit.id, unit.faction).then((rendered) => {
      if (alive && rendered) setUrl(rendered);
    });
    return () => {
      alive = false;
    };
  }, [unit.id, unit.faction]);

  if (url) {
    return (
      <img
        src={url}
        alt={`${unit.name} 3D model`}
        className="w-[84px] h-[48px] object-contain block shrink-0"
        draggable={false}
      />
    );
  }

  return (
    <div
      className="w-[84px] h-[48px] flex items-center justify-center shrink-0 text-[9px] font-mono-hud uppercase text-slate-600"
      aria-label={`Loading ${unit.name} 3D preview`}
    >
      3D...
    </div>
  );
}

function computeUnitDps(unit: UnitDef): number {
  let sum = 0;
  for (const hp of unit.hardpoints) {
    const w = WEAPONS[hp.weaponId];
    if (!w) continue;
    sum += (w.damage * (w.burstCount || 1)) / Math.max(0.1, w.cooldown);
  }
  return Math.round(sum);
}

const CLASS_LABEL: Record<ShipClass, string> = {
  capital: 'CAP',
  cruiser: 'CRU',
  frigate: 'FRG',
  corvette: 'COR',
  fighter: 'FTR',
  interceptor: 'INT',
  bomber: 'BMB',
  base: 'BAS',
  structure: 'STR',
};

function getFactionTheme(f: FactionId) {
  if (f === 'thanaric') {
    return {
      borderTone: 'border-amber-500/45',
      modalBorder: 'border-amber-500/60',
      topRim: 'bg-gradient-to-r from-transparent via-amber-400/70 to-transparent',
      accentText: 'text-amber-300',
      badgeBg: 'bg-red-950/75 border-amber-400/50 text-amber-200',
      activeTab: 'bg-red-950/80 border-amber-400 text-amber-100 font-bold',
      activeBtn: 'bg-red-950/85 border-amber-400 text-amber-100',
      doneBtn: 'border-amber-500/50 text-amber-200 hover:bg-red-950/60',
      headerBg: 'bg-gradient-to-r from-[#2c1110]/90 via-[#150c12]/80 to-transparent',
      rowBg: 'bg-[#211011]/55',
      plusBtn: 'border-amber-500/50 bg-red-950/70 text-amber-100 hover:border-amber-300',
      pickRowActive: 'border-amber-400/60 bg-[#241011]/80',
      avatarSelected: 'border-amber-400 bg-red-950/50',
      emptyBtn: 'bg-red-950/75 border-amber-400/70 text-amber-100 hover:bg-red-900/70',
      barFrom: 'from-red-600 to-amber-400',
      barTo: 'from-red-600 to-amber-400',
      primaryCta: 'hud-btn-primary-thanaric',
      radialRgb: 'rgba(185,28,28,0.16)',
      toneHz: 520,
    };
  }
  if (f === 'xyntaria') {
    return {
      borderTone: 'border-emerald-400/45',
      modalBorder: 'border-emerald-400/60',
      topRim: 'bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent',
      accentText: 'text-emerald-300',
      badgeBg: 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200',
      activeTab: 'bg-emerald-950/85 border-emerald-400 text-emerald-100 font-bold',
      activeBtn: 'bg-emerald-950/85 border-emerald-400 text-emerald-100',
      doneBtn: 'border-emerald-400/50 text-emerald-200 hover:bg-emerald-950/60',
      headerBg: 'bg-gradient-to-r from-[#0e3220]/90 via-[#091912]/80 to-transparent',
      rowBg: 'bg-[#0a2316]/60',
      plusBtn: 'border-emerald-400/50 bg-emerald-950/75 text-emerald-100 hover:border-emerald-200',
      pickRowActive: 'border-emerald-400/60 bg-[#0b2718]/80',
      avatarSelected: 'border-emerald-400 bg-emerald-950/50',
      emptyBtn: 'bg-emerald-950/80 border-emerald-400/70 text-emerald-100 hover:bg-emerald-900/70',
      barFrom: 'from-emerald-700 to-emerald-400',
      barTo: 'from-emerald-700 to-emerald-400',
      primaryCta: 'hud-btn-primary-xyntaria',
      radialRgb: 'rgba(22,163,74,0.18)',
      toneHz: 600,
    };
  }
  if (f === 'dronos') {
    return {
      borderTone: 'border-orange-400/45',
      modalBorder: 'border-orange-400/60',
      topRim: 'bg-gradient-to-r from-transparent via-orange-400/70 to-transparent',
      accentText: 'text-orange-300',
      badgeBg: 'bg-orange-950/80 border-orange-400/50 text-orange-200',
      activeTab: 'bg-orange-950/85 border-orange-400 text-orange-100 font-bold',
      activeBtn: 'bg-orange-950/85 border-orange-400 text-orange-100',
      doneBtn: 'border-orange-400/50 text-orange-200 hover:bg-orange-950/60',
      headerBg: 'bg-gradient-to-r from-[#3a1a0d]/90 via-[#1a0f0a]/80 to-transparent',
      rowBg: 'bg-[#2a150b]/60',
      plusBtn: 'border-orange-400/50 bg-orange-950/75 text-orange-100 hover:border-orange-200',
      pickRowActive: 'border-orange-400/60 bg-[#32190d]/80',
      avatarSelected: 'border-orange-400 bg-orange-950/50',
      emptyBtn: 'bg-orange-950/80 border-orange-400/70 text-orange-100 hover:bg-orange-900/70',
      barFrom: 'from-orange-700 to-orange-400',
      barTo: 'from-orange-700 to-orange-400',
      primaryCta: 'hud-btn-primary-dronos',
      radialRgb: 'rgba(234,108,36,0.20)',
      toneHz: 460,
    };
  }
  return {
    borderTone: 'border-sky-400/45',
    modalBorder: 'border-sky-400/60',
    topRim: 'bg-gradient-to-r from-transparent via-sky-400/70 to-transparent',
    accentText: 'text-sky-300',
    badgeBg: 'bg-sky-950/75 border-sky-400/50 text-sky-200',
    activeTab: 'bg-sky-950/80 border-sky-400 text-sky-100 font-bold',
    activeBtn: 'bg-sky-950/85 border-sky-400 text-sky-100',
    doneBtn: 'border-sky-400/50 text-sky-200 hover:bg-sky-950/60',
    headerBg: 'bg-gradient-to-r from-[#0c2338]/90 via-[#0a1322]/80 to-transparent',
    rowBg: 'bg-[#0c1e30]/55',
    plusBtn: 'border-sky-400/50 bg-sky-950/70 text-sky-100 hover:border-sky-200',
    pickRowActive: 'border-sky-400/60 bg-[#0c1f33]/80',
    avatarSelected: 'border-sky-400 bg-sky-950/50',
    emptyBtn: 'bg-sky-950/75 border-sky-400/70 text-sky-100 hover:bg-sky-900/70',
    barFrom: 'from-sky-600 to-cyan-300',
    barTo: 'from-sky-600 to-cyan-300',
    primaryCta: 'hud-btn-primary-vanati',
    radialRgb: 'rgba(14,165,233,0.16)',
    toneHz: 680,
  };
}

export function SkirmishSetupView({
  playerFaction,
  difficulty,
  config,
  onPlayerFactionChange,
  onDifficultyChange,
  onConfigChange,
  onLaunch,
  onBack,
}: SkirmishSetupProps) {
  const [allySlotIdx, setAllySlotIdx] = useState(0);
  const [enemySlotIdx, setEnemySlotIdx] = useState(0);
  type ColumnSide = 'allies' | 'enemies' | 'third';
  const [columnTab, setColumnTab] = useState<Record<ColumnSide, 'roster' | 'pick'>>({
    allies: 'roster',
    enemies: 'roster',
    third: 'roster',
  });
  const [shipSearch, setShipSearch] = useState<Record<ColumnSide, string>>({
    allies: '',
    enemies: '',
    third: '',
  });
  const [classFilter, setClassFilter] = useState<Record<ColumnSide, 'all' | ShipClass>>({
    allies: 'all',
    enemies: 'all',
    third: 'all',
  });
  const [pickerTarget, setPickerTarget] = useState<{
    side: ColumnSide;
    index: number;
    faction: FactionId;
    tierRole?: PortraitRole;
  } | null>(null);
  const [pickerRole, setPickerRole] = useState<'all' | PortraitRole>('all');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pickerTarget) {
        e.preventDefault();
        e.stopPropagation();
        setPickerTarget(null);
      } else {
        e.preventDefault();
        e.stopPropagation();
        audio.playUiClick();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pickerTarget, onBack]);

  const isThreeWay = Boolean(config.isThreeWay && config.thirdFactionSlot);
  const enemyFaction: FactionId =
    config.enemies[0]?.faction && config.enemies[0].faction !== playerFaction
      ? config.enemies[0].faction
      : getDefaultOpponentFaction(playerFaction);
  const thirdFaction: FactionId =
    config.thirdFactionSlot?.faction ?? getThirdFaction(playerFaction, enemyFaction);
  const playerTheme = getFactionTheme(playerFaction);
  const enemyTheme = getFactionTheme(enemyFaction);
  const thirdTheme = getFactionTheme(thirdFaction);

  const safeAllyIdx = Math.min(allySlotIdx, Math.max(0, config.allies.length - 1));
  const safeEnemyIdx = Math.min(enemySlotIdx, Math.max(0, config.enemies.length - 1));

  const allyCombinedTotals = useMemo(() => {
    return config.allies.reduce(
      (acc, sl) => {
        const t = computeSkirmishFleetTotals(sl.fleet);
        return {
          totalShips: acc.totalShips + t.totalShips,
          capitalShips: acc.capitalShips + t.capitalShips,
          totalSupply: acc.totalSupply + t.totalSupply,
          totalCost: acc.totalCost + t.totalCost,
          threatScore: acc.threatScore + t.threatScore,
        };
      },
      { totalShips: 0, capitalShips: 0, totalSupply: 0, totalCost: 0, threatScore: 0 },
    );
  }, [config.allies]);

  const enemyCombinedTotals = useMemo(() => {
    return config.enemies.reduce(
      (acc, sl) => {
        const t = computeSkirmishFleetTotals(sl.fleet);
        return {
          totalShips: acc.totalShips + t.totalShips,
          capitalShips: acc.capitalShips + t.capitalShips,
          totalSupply: acc.totalSupply + t.totalSupply,
          totalCost: acc.totalCost + t.totalCost,
          threatScore: acc.threatScore + t.threatScore,
        };
      },
      { totalShips: 0, capitalShips: 0, totalSupply: 0, totalCost: 0, threatScore: 0 },
    );
  }, [config.enemies]);

  const thirdTotals = useMemo(() => {
    if (!isThreeWay || !config.thirdFactionSlot) {
      return { totalShips: 0, capitalShips: 0, totalSupply: 0, totalCost: 0, threatScore: 0 };
    }
    return computeSkirmishFleetTotals(config.thirdFactionSlot.fleet);
  }, [isThreeWay, config.thirdFactionSlot]);

  const totalPower = Math.max(
    1,
    allyCombinedTotals.threatScore + enemyCombinedTotals.threatScore + (isThreeWay ? thirdTotals.threatScore : 0),
  );
  const playerSharePct = Math.round((allyCombinedTotals.threatScore / totalPower) * 100);
  const enemySharePct = isThreeWay
    ? Math.round((enemyCombinedTotals.threatScore / totalPower) * 100)
    : 100 - playerSharePct;
  const thirdSharePct = isThreeWay ? Math.max(0, 100 - playerSharePct - enemySharePct) : 0;
  const canLaunch =
    allyCombinedTotals.totalShips > 0 &&
    enemyCombinedTotals.totalShips > 0 &&
    (!isThreeWay || thirdTotals.totalShips > 0);

  const pickerPortraits = useMemo(() => {
    if (!pickerTarget) return [];
    return PORTRAITS.filter(
      (p) => p.faction === pickerTarget.faction && (pickerRole === 'all' || p.role === pickerRole),
    );
  }, [pickerTarget, pickerRole]);

  const getSideSlot = (side: ColumnSide, index: number): SkirmishSlotConfig | undefined => {
    if (side === 'third') return config.thirdFactionSlot;
    return config[side][index] ?? config[side][0];
  };

  const mutateSlot = (
    side: ColumnSide,
    index: number,
    updater: (slot: SkirmishSlotConfig) => SkirmishSlotConfig,
  ) => {
    if (side === 'third') {
      if (!config.thirdFactionSlot) return;
      onConfigChange({
        ...config,
        thirdFactionSlot: updater(config.thirdFactionSlot),
      });
      return;
    }
    onConfigChange({
      ...config,
      [side]: config[side].map((sl, i) => (i === index ? updater(sl) : sl)),
    });
  };

  const updateUnitCount = (side: ColumnSide, index: number, unitId: string, delta: number) => {
    mutateSlot(side, index, (slot) => {
      const map = fleetEntriesToMap(slot.fleet);
      const currentTypes = Object.keys(map).filter((k) => (map[k] ?? 0) > 0);
      const alreadyInLoadout = (map[unitId] ?? 0) > 0;
      if (delta > 0 && !alreadyInLoadout && currentTypes.length >= MAX_LOADOUT_TYPES) {
        return slot;
      }
      const nextVal = clampFleetCount((map[unitId] ?? 0) + delta);
      if (nextVal <= 0) delete map[unitId];
      else map[unitId] = nextVal;
      const nextFleet = mapToFleetEntries(map);
      return {
        ...slot,
        fleet: nextFleet,
        loadout: clampLoadout(nextFleet.map((e) => e.unitId), slot.faction),
      };
    });
  };

  const applyPreset = (side: ColumnSide, index: number, preset: SkirmishPresetId) => {
    mutateSlot(side, index, (slot) => {
      const nextFleet = buildSkirmishPreset(slot.faction, preset);
      return {
        ...slot,
        preset,
        fleet: nextFleet,
        loadout: clampLoadout(nextFleet.map((e) => e.unitId), slot.faction),
      };
    });
  };

  const renderColumn = (side: ColumnSide, slotIdx: number, _setSlotIdx: (n: number) => void) => {
    const slot = getSideSlot(side, slotIdx);
    if (!slot) return null;
    const sideFaction = slot.faction;
    const theme = getFactionTheme(sideFaction);
    const isAllied = side === 'allies';
    const isEnemyCol = side === 'enemies';
    const isThirdCol = side === 'third';
    const roster = getSkirmishRoster(sideFaction);
    const counts = fleetEntriesToMap(slot.fleet);
    const selectedRoster = roster.filter((u) => (counts[u.id] ?? 0) > 0);
    const activeTab = columnTab[side];
    const searchQuery = shipSearch[side].trim().toLowerCase();
    const activeClass = classFilter[side];
    const filteredNames = roster.filter((u) => {
      if (activeClass !== 'all' && u.shipClass !== activeClass) return false;
      if (searchQuery && !u.name.toLowerCase().includes(searchQuery)) return false;
      return true;
    });
    const availableClasses = Array.from(new Set(roster.map((u) => u.shipClass)));
    const slotTotals = computeSkirmishFleetTotals(slot.fleet);
    const teamTotals = isAllied ? allyCombinedTotals : isEnemyCol ? enemyCombinedTotals : thirdTotals;
    const leader = findPortrait(sideFaction, slot.avatarId);
    const { borderTone, topRim, accentText, badgeBg } = theme;

    return (
      <section
        data-testid={isAllied ? 'skirmish-player-column' : isEnemyCol ? 'skirmish-enemy-column' : 'skirmish-third-column'}
        className={`relative flex flex-col min-h-[380px] lg:min-h-0 bg-[#070c16]/94 border ${borderTone} overflow-hidden`}
      >
        <div className={`h-[1px] w-full shrink-0 ${topRim}`} />

        {/* Column Header with Avatar Picker */}
        <div className={`flex items-center gap-2.5 sm:gap-3 px-2.5 sm:px-3.5 py-2 sm:py-2.5 border-b border-slate-800/90 ${theme.headerBg}`}>
          <button
            type="button"
            data-testid={`skirmish-avatar-btn-${isAllied ? 'player' : isEnemyCol ? 'enemy' : 'third'}`}
            onClick={() => {
              audio.playUiClick(620);
              setPickerRole('all');
              setPickerTarget({ side, index: slotIdx, faction: sideFaction });
            }}
            title={`Choose ${slot.label} avatar (cosmetic)`}
            className={`group relative w-14 h-14 shrink-0 overflow-hidden border ${borderTone} bg-slate-900 cursor-pointer focus:outline-none hover:border-white transition-colors`}
          >
            <img
              src={leader.src}
              alt={leader.name}
              className="w-full h-full object-cover object-top"
              decoding="async"
              draggable={false}
            />
            <div className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-[8px] font-mono-hud uppercase tracking-wider text-slate-200 group-hover:text-white">
              Avatar
            </div>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[9px] font-mono-hud uppercase tracking-[0.16em] px-1.5 py-0.5 border ${badgeBg}`}>
                {slot.label}
              </span>
              <button
                type="button"
                onClick={() => {
                  audio.playUiClick(620);
                  setPickerRole('all');
                  setPickerTarget({ side, index: slotIdx, faction: sideFaction });
                }}
                className="text-[10px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer truncate"
              >
                <UserCheck className="w-3 h-3 shrink-0 opacity-75" />
                <span className="truncate">{leader.name}</span>
              </button>
            </div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-50 truncate mt-0.5">
              {FACTIONS[sideFaction].name}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {leader.title} · {ROLE_LABELS[leader.role]}
            </div>
          </div>

          <div className="text-right font-mono-hud shrink-0">
            <div className={`text-lg font-bold leading-none ${accentText}`}>{slotTotals.totalShips}</div>
            <div className="text-[9px] text-slate-400 uppercase mt-0.5">ships</div>
          </div>
        </div>

        {/* 5-Tier Command Staff (1 Admiral per hierarchy tier — each spawns their Command Ship!) */}
        <div
          data-testid={`skirmish-admirals-${side}-${slotIdx}`}
          className={`px-2.5 py-1.5 border-b border-slate-800/80 bg-[#050911]/95 shrink-0 ${
            isThreeWay ? 'grid grid-cols-5 gap-1' : 'flex items-center gap-1.5 overflow-x-auto'
          }`}
        >
          {!isThreeWay && (
            <span className="text-[8px] font-mono-hud uppercase tracking-[0.14em] text-slate-500 shrink-0 mr-0.5">
              5 Staff<br />Ships
            </span>
          )}
          {SKIRMISH_ADMIRAL_TIERS.map((tier) => {
            const tierDefaults = getDefaultTierAdmirals(sideFaction, slotIdx);
            const pickedId = slot.tierAdmirals?.[tier] ?? tierDefaults[tier];
            const adm = findPortrait(sideFaction, pickedId);
            return (
              <button
                key={tier}
                type="button"
                data-testid={`skirmish-tier-${side}-${slotIdx}-${tier}`}
                title={`${ROLE_LABELS[tier]}: ${adm.name} — deploys Command Ship`}
                onClick={() => {
                  audio.playUiClick(620);
                  setPickerRole(tier);
                  setPickerTarget({ side, index: slotIdx, faction: sideFaction, tierRole: tier });
                }}
                className={`group flex items-center gap-1 border ${borderTone} bg-[#080e1a] hover:border-white cursor-pointer transition-colors min-w-0 ${
                  isThreeWay ? 'px-1 py-1 flex-col text-center' : 'px-1.5 py-1 shrink-0'
                }`}
              >
                <img
                  src={adm.src}
                  alt={adm.name}
                  className={`${isThreeWay ? 'w-5 h-5' : 'w-6 h-6'} object-cover object-top border border-slate-700 shrink-0`}
                  decoding="async"
                  draggable={false}
                />
                <div className={`${isThreeWay ? 'text-center w-full' : 'text-left'} leading-none min-w-0`}>
                  <div className="text-[7px] font-mono-hud uppercase tracking-wider text-slate-400 truncate">
                    {tier === 'gov' ? 'Council' : tier === 'soldier' ? 'Infantry' : tier === 'pilot' ? 'Pilot' : tier === 'admin' ? 'Admin' : 'Cmd'}
                  </div>
                  <div className={`text-[9px] text-slate-100 font-medium truncate ${isThreeWay ? 'max-w-full' : 'max-w-[66px]'}`}>
                    {adm.name.split(' ')[0]}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Rival Faction Switcher inside Enemy Column */}
        {isEnemyCol && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-800/80 bg-[#050911] flex-wrap">
            <span className="text-[9px] font-mono-hud uppercase tracking-[0.16em] text-slate-500 mr-1">
              {isThreeWay ? 'Rival 1' : 'Rival'}
            </span>
            {(['thanaric', 'xyntaria', 'vanati', 'dronos'] as FactionId[]).map((fid) => {
              const ft = getFactionTheme(fid);
              const isSelectedEnemy = sideFaction === fid;
              const isPlayerFac = fid === playerFaction;
              return (
                <button
                  key={fid}
                  type="button"
                  disabled={isPlayerFac}
                  data-testid={`skirmish-enemy-faction-${fid}`}
                  onClick={() => {
                    audio.playUiClick(ft.toneHz);
                    onConfigChange(resizeMultiSkirmishConfig(config, 1, playerFaction, fid, isThreeWay));
                  }}
                  className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-colors ${
                    isSelectedEnemy ? ft.activeBtn : 'hud-btn text-slate-400'
                  }`}
                >
                  {FACTIONS[fid].shortName}
                </button>
              );
            })}
          </div>
        )}

        {/* Third Faction indicator in 1v1v1 mode */}
        {isThirdCol && (
          <div className="flex items-center justify-between gap-1.5 px-3 py-1.5 border-b border-slate-800/80 bg-[#050911]">
            <span className="text-[9px] font-mono-hud uppercase tracking-[0.16em] text-slate-400">
              Rival 2 · Tri-Power Free-For-All
            </span>
            <span className={`px-2 py-0.5 text-[9px] font-mono-hud uppercase tracking-wider border ${theme.badgeBg}`}>
              Hostile to All
            </span>
          </div>
        )}

        {/* Presets Bar */}
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-800/80 bg-[#060a12]/90 flex-wrap">
          <span className="text-[9px] font-mono-hud uppercase tracking-[0.16em] text-slate-500 mr-1">
            Preset
          </span>
          {(
            [
              ['balanced', 'Balanced'],
              ['capital_duel', 'Capitals'],
              ['swarm', 'Swarm'],
              ['artillery', 'Siege'],
              ['spec_ops', 'Spec-Ops'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                audio.playUiClick();
                applyPreset(side, slotIdx, id);
              }}
              className={`px-2 py-1 text-[10px] uppercase tracking-wider border cursor-pointer ${
                slot.preset === id
                  ? 'border-sky-400/70 bg-sky-950/50 text-sky-100'
                  : 'hud-btn'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              audio.playUiClick(360);
              applyPreset(side, slotIdx, 'clear');
            }}
            className="ml-auto px-2 py-1 text-[10px] uppercase tracking-wider flex items-center gap-1 border border-slate-700/70 text-slate-400 hover:text-red-300 hover:border-red-500/60 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Clear
          </button>
        </div>

        {/* Roster vs Text-Only Name Picker Tabs */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/90 bg-[#050911]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid={`skirmish-tab-roster-${side}`}
              onClick={() => {
                audio.playUiClick(580);
                setColumnTab((prev) => ({ ...prev, [side]: 'roster' }));
              }}
              className={`px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border cursor-pointer transition-colors ${
                activeTab === 'roster'
                  ? theme.activeTab
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              Loadout ({selectedRoster.length}/{MAX_LOADOUT_TYPES})
            </button>
            <button
              type="button"
              data-testid={`skirmish-tab-pick-${side}`}
              onClick={() => {
                audio.playUiClick(640);
                setColumnTab((prev) => ({ ...prev, [side]: 'pick' }));
              }}
              className={`flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border cursor-pointer transition-colors ${
                activeTab === 'pick'
                  ? theme.activeTab
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <ListPlus className="w-3 h-3" />
              Add Ships ({roster.length})
            </button>
          </div>
          {activeTab === 'pick' && (
            <button
              type="button"
              onClick={() => {
                audio.playUiClick(620);
                setColumnTab((prev) => ({ ...prev, [side]: 'roster' }));
              }}
              className={`text-[10px] font-mono-hud uppercase tracking-wider px-2 py-0.5 border cursor-pointer ${theme.doneBtn}`}
            >
              Done
            </button>
          )}
        </div>

        {activeTab === 'roster' ? (
          /* Main Roster Tab: Renders 3D models ONLY for ships currently chosen in this slot */
          <div
            data-testid={`skirmish-roster-list-${side}`}
            className="flex-1 min-h-0 overflow-y-auto hud-scroll divide-y divide-slate-800/65"
          >
            {selectedRoster.length === 0 ? (
              <div className="h-full min-h-[180px] flex flex-col items-center justify-center gap-3 px-6 text-center text-slate-400">
                <div className="text-xs uppercase tracking-wider text-slate-300 font-semibold">
                  No ships assigned to {slot.label}
                </div>
                <p className="text-[11px] text-slate-500 max-w-xs">
                  Pick ships by name first — their 3D models will appear here once added to your roster.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    audio.playUiClick(640);
                    setColumnTab((prev) => ({ ...prev, [side]: 'pick' }));
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider border cursor-pointer ${theme.emptyBtn}`}
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  Select Ships by Name
                </button>
              </div>
            ) : (
              selectedRoster.map((unit) => {
                const count = counts[unit.id] ?? 0;
                const uniqueWeapons = Array.from(new Set(unit.hardpoints.map((h) => h.weaponId))).slice(0, 3);
                return (
                  <div
                    key={unit.id}
                    data-testid={`skirmish-unit-${isAllied ? 'player' : isEnemyCol ? 'enemy' : 'third'}-${unit.id}`}
                    className={`flex items-center gap-2.5 px-3 py-1.5 transition-colors ${theme.rowBg}`}
                  >
                    <div className="bg-[#050911] border border-slate-800/90 rounded overflow-hidden shrink-0">
                      <Ship3DThumbnail unit={unit} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[9px] font-mono-hud px-1 py-0.5 border border-slate-700/80 text-slate-300 shrink-0 ${
                            unit.shipClass === 'capital' ? 'border-amber-400/50 text-amber-200' : ''
                          }`}
                        >
                          {CLASS_LABEL[unit.shipClass]}
                        </span>
                        <span className="text-[12px] font-semibold text-slate-100 truncate">
                          {unit.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[10px] font-mono-hud text-slate-400">
                          {unit.cost} cr · {unit.fleetSupply} sup
                        </span>
                        <span className="text-[9px] font-mono-hud text-slate-500">
                          {unit.maxShield + unit.maxArmor + unit.maxHull} EHP · {computeUnitDps(unit)} DPS · {unit.speed} SPD
                        </span>
                        {uniqueWeapons.map((wid) => {
                          const w = WEAPONS[wid];
                          if (!w) return null;
                          const tag = getWeaponTag(w);
                          return (
                            <span
                              key={wid}
                              className={`text-[8px] font-mono-hud px-1 border ${tag.className}`}
                            >
                              {tag.label}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Remove ${unit.name}`}
                        onClick={() => {
                          audio.playUiClick(460);
                          updateUnitCount(side, slotIdx, unit.id, -1);
                        }}
                        className="w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center border border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-400 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className={`w-6 text-center text-xs font-mono-hud font-bold ${accentText}`}>
                        {count}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add ${unit.name}`}
                        disabled={count >= MAX_COUNT_PER_UNIT}
                        onClick={() => {
                          audio.playUiClick(680);
                          updateUnitCount(side, slotIdx, unit.id, 1);
                        }}
                        className={`w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${theme.plusBtn}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Clear ${unit.name} from roster`}
                        onClick={() => {
                          audio.playUiClick(360);
                          updateUnitCount(side, slotIdx, unit.id, -count);
                        }}
                        className="w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center border border-slate-800 bg-slate-950/70 text-slate-500 hover:text-red-300 hover:border-red-500/50 cursor-pointer ml-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Text-Only Name Picker Tab: ZERO 3D models rendered here */
          <div
            data-testid={`skirmish-name-picker-${side}`}
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            <div className="px-3 py-2 border-b border-slate-800/75 bg-[#060b14] space-y-1.5 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={shipSearch[side]}
                  onChange={(e) => setShipSearch((prev) => ({ ...prev, [side]: e.target.value }))}
                  placeholder={`Search ${FACTIONS[sideFaction].shortName} ship names...`}
                  className="w-full pl-8 pr-7 py-1.5 bg-[#04070e] border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                {shipSearch[side] && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setShipSearch((prev) => ({ ...prev, [side]: '' }))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setClassFilter((prev) => ({ ...prev, [side]: 'all' }))}
                  className={`px-1.5 py-0.5 text-[9px] font-mono-hud uppercase border cursor-pointer ${
                    activeClass === 'all'
                      ? theme.activeBtn
                      : 'border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All
                </button>
                {availableClasses.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setClassFilter((prev) => ({ ...prev, [side]: cls }))}
                    className={`px-1.5 py-0.5 text-[9px] font-mono-hud uppercase border cursor-pointer ${
                      activeClass === cls
                        ? theme.activeBtn
                        : 'border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {CLASS_LABEL[cls]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto hud-scroll p-2">
              {filteredNames.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-8">
                  No ships match "{shipSearch[side]}".
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredNames.map((unit) => {
                    const count = counts[unit.id] ?? 0;
                    const maxed = count >= MAX_COUNT_PER_UNIT;
                    const loadoutFull = count === 0 && selectedRoster.length >= MAX_LOADOUT_TYPES;
                    return (
                      <div
                        key={unit.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 border transition-colors ${
                          count > 0
                            ? theme.pickRowActive
                            : loadoutFull
                              ? 'border-slate-800/50 bg-[#04070d]/70 opacity-50'
                              : 'border-slate-800/80 bg-[#060b14]/90 hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={maxed || loadoutFull}
                          title={loadoutFull ? `Loadout full (${MAX_LOADOUT_TYPES}/${MAX_LOADOUT_TYPES} ship classes). Remove a class first.` : `Add ${unit.name} (${unit.cost} cr)`}
                          data-testid={`skirmish-pick-name-${isAllied ? 'player' : isEnemyCol ? 'enemy' : 'third'}-${unit.id}`}
                          onClick={() => {
                            audio.playUiClick(680);
                            updateUnitCount(side, slotIdx, unit.id, 1);
                          }}
                          className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <span
                            className={`text-[8px] font-mono-hud px-1 py-0.5 border shrink-0 ${
                              unit.shipClass === 'capital'
                                ? 'border-amber-400/50 text-amber-200'
                                : 'border-slate-700 text-slate-400'
                            }`}
                          >
                            {CLASS_LABEL[unit.shipClass]}
                          </span>
                          <span className="text-[12px] font-medium text-slate-100 truncate">
                            {unit.name}
                          </span>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {count > 0 ? (
                            <>
                              <button
                                type="button"
                                aria-label={`Remove one ${unit.name}`}
                                onClick={() => {
                                  audio.playUiClick(460);
                                  updateUnitCount(side, slotIdx, unit.id, -1);
                                }}
                                className="w-5 h-5 flex items-center justify-center border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-400 cursor-pointer"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <span className={`inline-flex items-center gap-0.5 text-[10px] font-mono-hud font-bold min-w-[24px] justify-center ${accentText}`}>
                                <Check className="w-2.5 h-2.5" />
                                {count}
                              </span>
                            </>
                          ) : (
                            <span className="text-[10px] font-mono-hud text-slate-500">
                              {unit.cost} cr
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Column Footer Summary */}
        <div
          className="flex items-center justify-between px-3.5 py-2 border-t border-slate-800/90 bg-[#050911]/95 text-[10px] font-mono-hud"
          title={`Slot starting fleet: ${slotTotals.totalShips} ships (${slotTotals.capitalShips} capitals), ${slotTotals.totalCost.toLocaleString()} cr`}
        >
          <div className="text-slate-400">
            Deck <span className={selectedRoster.length >= MAX_LOADOUT_TYPES ? 'text-amber-300 font-bold' : 'text-slate-100 font-semibold'}>{selectedRoster.length}/{MAX_LOADOUT_TYPES}</span> · Team{' '}
            <span className="text-slate-100 font-semibold">{teamTotals.totalShips} ships</span>
          </div>
          <div className={`font-semibold ${accentText}`}>Start {teamTotals.totalCost.toLocaleString()} cr</div>
        </div>
      </section>
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#05080f]/95 text-slate-100 p-2.5 sm:p-4 md:p-5 overflow-y-auto lg:overflow-hidden hud-scroll">
      {/* Subtle atmosphere */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isThreeWay
            ? `radial-gradient(circle at 15% 55%, ${playerTheme.radialRgb}, transparent 40%), radial-gradient(circle at 50% 25%, ${thirdTheme.radialRgb}, transparent 42%), radial-gradient(circle at 85% 55%, ${enemyTheme.radialRgb}, transparent 40%)`
            : `radial-gradient(circle at 18% 50%, ${playerTheme.radialRgb}, transparent 44%), radial-gradient(circle at 82% 50%, ${enemyTheme.radialRgb}, transparent 44%)`,
        }}
      />

      {/* Top Header Bar */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-slate-800/90">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              onBack();
            }}
            className="hud-btn px-3 py-1.5 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div>
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.22em] text-slate-400">
              Custom Naval Engagement · On-Demand 3D Roster
            </div>
            <h2 className="text-xl md:text-2xl font-bold uppercase tracking-[0.08em] text-slate-50 leading-none">
              Skirmish Mode
            </h2>
          </div>
        </div>

        {/* Faction + AI */}
        <div className="flex flex-wrap items-center gap-2.5">

          <div className="flex items-center gap-1">
            {(['thanaric', 'xyntaria', 'vanati', 'dronos'] as FactionId[]).map((fid) => {
              const ft = getFactionTheme(fid);
              return (
                <button
                  key={fid}
                  type="button"
                  data-testid={`skirmish-faction-${fid}`}
                  onClick={() => {
                    audio.playUiClick(ft.toneHz);
                    onPlayerFactionChange(fid);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider border cursor-pointer transition-colors ${
                    playerFaction === fid ? ft.activeBtn : 'hud-btn text-slate-400'
                  }`}
                >
                  {FACTIONS[fid].shortName}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1" title="Skirmish format: 1v1 duel or 1v1v1 tri-power free-for-all">
            <button
              type="button"
              data-testid="skirmish-mode-1v1"
              onClick={() => {
                audio.playUiClick(600);
                setAllySlotIdx(0);
                setEnemySlotIdx(0);
                onConfigChange(resizeMultiSkirmishConfig(config, 1, playerFaction, enemyFaction, false));
              }}
              className={`px-2.5 py-1 text-[10px] font-mono-hud uppercase border cursor-pointer transition-colors ${
                !isThreeWay
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-bold'
                  : 'hud-btn text-slate-400'
              }`}
            >
              1v1
            </button>
            <button
              type="button"
              data-testid="skirmish-mode-1v1v1"
              onClick={() => {
                audio.playUiClick(660);
                setAllySlotIdx(0);
                setEnemySlotIdx(0);
                onConfigChange(resizeMultiSkirmishConfig(config, 1, playerFaction, enemyFaction, true));
              }}
              className={`px-2.5 py-1 text-[10px] font-mono-hud uppercase border cursor-pointer transition-colors ${
                isThreeWay
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-bold'
                  : 'hud-btn text-slate-400'
              }`}
            >
              1v1v1
            </button>
          </div>

          <div className="flex items-center gap-1">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  audio.playUiClick();
                  onDifficultyChange(d);
                }}
                className={`px-2 py-1 text-[10px] uppercase tracking-wider border cursor-pointer ${
                  difficulty === d
                    ? 'bg-slate-200 text-slate-950 border-white font-semibold'
                    : 'hud-btn text-slate-300'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Fleet Builder Grid (2 columns for 1v1, 3 columns for 1v1v1) */}
      <main
        className={`relative z-10 flex-1 lg:min-h-0 grid grid-cols-1 gap-3.5 w-full mx-auto ${
          isThreeWay ? 'lg:grid-cols-3 max-w-[1680px]' : 'lg:grid-cols-2 max-w-[1440px]'
        }`}
      >
        {renderColumn('allies', safeAllyIdx, setAllySlotIdx)}
        {renderColumn('enemies', safeEnemyIdx, setEnemySlotIdx)}
        {isThreeWay && renderColumn('third', 0, () => {})}
      </main>

      {/* Bottom Balance Bar & Launch CTA */}
      <footer
        className={`relative z-10 mt-3 pt-3 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-3 sm:gap-4 w-full mx-auto ${
          isThreeWay ? 'max-w-[1680px]' : 'max-w-[1440px]'
        }`}
      >
        <div className="flex-1 min-w-[200px]">
          <div className="flex flex-wrap justify-between gap-x-2 text-[10px] font-mono-hud uppercase tracking-wider mb-1">
            <span className={playerTheme.accentText}>
              {FACTIONS[playerFaction].shortName} ({allyCombinedTotals.totalShips}) · {playerSharePct}%
            </span>
            {isThreeWay && (
              <span className={thirdTheme.accentText}>
                {FACTIONS[thirdFaction].shortName} ({thirdTotals.totalShips}) · {thirdSharePct}%
              </span>
            )}
            <span className={enemyTheme.accentText}>
              {FACTIONS[enemyFaction].shortName} ({enemyCombinedTotals.totalShips}) · {enemySharePct}%
            </span>
          </div>
          <div className="h-2 w-full bg-slate-900 border border-slate-700/80 flex overflow-hidden" data-testid="skirmish-power-bar">
            <div
              className={`h-full transition-all duration-300 bg-gradient-to-r ${playerTheme.barFrom}`}
              style={{ width: `${playerSharePct}%` }}
            />
            {isThreeWay && (
              <div
                className={`h-full transition-all duration-300 bg-gradient-to-r ${thirdTheme.barFrom}`}
                style={{ width: `${thirdSharePct}%` }}
              />
            )}
            <div
              className={`h-full transition-all duration-300 bg-gradient-to-l ${enemyTheme.barTo}`}
              style={{ width: `${enemySharePct}%` }}
            />
          </div>
        </div>

        {/* Reinforcement Credits + Capture Zones toggle */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1 flex-wrap" title="Starting reinforcement credits for summoning ships from your 10-ship loadout during battle">
            <span className="text-[9px] font-mono-hud uppercase tracking-wider text-slate-400 mr-0.5">Reserve Cr</span>
            {SKIRMISH_CREDIT_OPTIONS.map((cr) => {
              const cur = config.startingCredits ?? DEFAULT_SKIRMISH_CREDITS;
              return (
                <button
                  key={cr}
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    onConfigChange({ ...config, startingCredits: cr });
                  }}
                  className={`px-2 py-1 text-[10px] font-mono-hud border cursor-pointer ${
                    cur === cr
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-bold'
                      : 'hud-btn text-slate-300'
                  }`}
                >
                  {cr}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="skirmish-capture-zones-toggle"
            onClick={() => {
              audio.playUiClick();
              onConfigChange({ ...config, captureZonesEnabled: !(config.captureZonesEnabled ?? true) });
            }}
            className={`px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border cursor-pointer ${
              (config.captureZonesEnabled ?? true)
                ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-200 font-semibold'
                : 'hud-btn text-slate-400'
            }`}
          >
            3 Zones: {(config.captureZonesEnabled ?? true) ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto shrink-0">
          {!canLaunch && (
            <span className="text-[11px] text-amber-300">Add at least 1 ship to each team</span>
          )}
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              onConfigChange(resizeMultiSkirmishConfig(
                { ...config, allies: [], enemies: [], thirdFactionSlot: undefined },
                1,
                playerFaction,
                enemyFaction,
                isThreeWay,
              ));
            }}
            className="hud-btn px-3 py-2.5 text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All
          </button>
          <button
            type="button"
            data-testid="launch-skirmish-btn"
            disabled={!canLaunch}
            onClick={() => {
              audio.unlock();
              audio.playOrderConfirm();
              onLaunch();
            }}
            className={`flex-1 sm:flex-initial justify-center px-5 sm:px-7 py-2.5 text-sm font-bold uppercase tracking-[0.12em] flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${playerTheme.primaryCta}`}
          >
            <Swords className="w-4 h-4" />
            Launch Skirmish
          </button>
        </div>
      </footer>

      {/* 50-Portrait Cosmetic Commander Avatar Picker Modal */}
      {pickerTarget && (() => {
        const pickerTheme = getFactionTheme(pickerTarget.faction);
        return (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPickerTarget(null)}
        >
          <div
            data-testid="skirmish-avatar-picker-modal"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[920px] max-h-[82vh] flex flex-col bg-[#070d18] border ${pickerTheme.modalBorder} shadow-2xl overflow-hidden anim-enter-modal`}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div>
                <div className="text-[10px] font-mono-hud uppercase tracking-[0.2em] text-slate-400">
                  {pickerTarget.tierRole
                    ? `${ROLE_LABELS[pickerTarget.tierRole]} Command Ship Admiral`
                    : 'Cosmetic Commander Portrait'}
                </div>
                <h3 className="text-base font-bold uppercase tracking-wider text-slate-50">
                  {FACTIONS[pickerTarget.faction].name} —{' '}
                  {pickerTarget.tierRole
                    ? `Select ${ROLE_LABELS[pickerTarget.tierRole]} (10 Available)`
                    : 'Select Avatar (50 Available)'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close avatar picker"
                onClick={() => setPickerTarget(null)}
                className="hud-btn p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!pickerTarget.tierRole && (
            <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-800/80 bg-[#050911] flex-wrap">
              {ROLE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    setPickerRole(tab.id);
                  }}
                  className={`px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border cursor-pointer ${
                    pickerRole === tab.id ? pickerTheme.activeBtn : 'hud-btn text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto hud-scroll p-3">
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                {pickerPortraits.map((p) => {
                  const targetSlot = getSideSlot(pickerTarget.side, pickerTarget.index);
                  const selected = pickerTarget.tierRole
                    ? (targetSlot?.tierAdmirals?.[pickerTarget.tierRole] ?? getDefaultTierAdmirals(pickerTarget.faction, pickerTarget.index)[pickerTarget.tierRole]) === p.id
                    : targetSlot?.avatarId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`pick-avatar-${p.id}`}
                      onClick={() => {
                        audio.playUiClick(pickerTheme.toneHz);
                        if (pickerTarget.tierRole) {
                          const roleKey = pickerTarget.tierRole;
                          mutateSlot(pickerTarget.side, pickerTarget.index, (s) => ({
                            ...s,
                            tierAdmirals: {
                              ...getDefaultTierAdmirals(s.faction, pickerTarget.index),
                              ...(s.tierAdmirals ?? {}),
                              [roleKey]: p.id,
                            },
                          }));
                        } else {
                          mutateSlot(pickerTarget.side, pickerTarget.index, (s) => ({ ...s, avatarId: p.id }));
                        }
                        setPickerTarget(null);
                      }}
                      className={`group flex flex-col shrink-0 overflow-hidden border text-left transition-colors cursor-pointer ${
                        selected
                          ? pickerTheme.avatarSelected
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-500'
                      }`}
                    >
                      <div className="relative aspect-[11/12] w-full shrink-0 overflow-hidden bg-slate-900">
                        <img
                          src={p.src}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-top"
                          draggable={false}
                        />
                      </div>
                      <div className="px-1.5 py-1.5 bg-[#050a14]">
                        <div className="text-[10px] font-semibold text-slate-100 truncate leading-tight">
                          {p.name}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate leading-tight">
                          {ROLE_LABELS[p.role]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
