import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, RotateCcw, Scale, Shuffle, Swords } from 'lucide-react';
import type { Difficulty, FactionId, ShipClass, UnitDef } from '../data/types';
import { FACTIONS, getAiFactionIds, getPlayableFactionIds } from '../data/factions';
import { PORTRAITS, type PortraitEntry } from '../data/portraits';
import {
  buildSkirmishPreset,
  clampFleetCount,
  clampLoadout,
  computeSkirmishFleetTotals,
  DEFAULT_DOMINATION_SCORE_LIMIT,
  DEFAULT_SKIRMISH_CREDITS,
  DOMINATION_SCORE_OPTIONS,
  fleetEntriesToMap,
  getDefaultOpponentFaction,
  getDefaultTierAdmirals,
  getFourthFaction,
  getRemainingFactions,
  getSkirmishRoster,
  getThirdFaction,
  mapToFleetEntries,
  MAX_COUNT_PER_UNIT,
  MAX_LOADOUT_TYPES,
  resizeMultiSkirmishConfig,
  resolveSkirmishMode,
  SKIRMISH_CREDIT_OPTIONS,
  type DominationScoreLimit,
  type MultiSkirmishConfig,
  type SkirmishMode,
  type SkirmishPresetId,
  type SkirmishSlotConfig,
} from '../data/skirmishPresets';
import { WEAPONS } from '../data/weapons';
import { getCachedShipThumbnail, requestShipThumbnail } from '../render3d/shipThumbnailCache';
import { ShipClassDecal } from './ShipClassDecal';
import { audio } from '../engine/audio';

interface SkirmishSetupProps {
  playerFaction: FactionId;
  difficulty: Difficulty;
  config: MultiSkirmishConfig;
  devModeEnabled?: boolean;
  onPlayerFactionChange: (f: FactionId) => void;
  onDifficultyChange: (d: Difficulty) => void;
  onConfigChange: (next: MultiSkirmishConfig) => void;
  onLaunch: () => void;
  onBack: () => void;
}

type SlotKey = 'ally0' | 'ally1' | 'enemy0' | 'enemy1' | 'third' | 'fourth';

const PRESET_OPTIONS: Array<{ id: SkirmishPresetId; label: string }> = [
  { id: 'balanced', label: 'Balanced Fleet' },
  { id: 'capital_duel', label: 'Heavy Capitals' },
  { id: 'swarm', label: 'Swarm' },
  { id: 'artillery', label: 'Long-Range Siege' },
  { id: 'spec_ops', label: 'Stealth Ops' },
  { id: 'clear', label: 'Empty (Build Manually)' },
];

const RANDOM_PRESETS: SkirmishPresetId[] = ['balanced', 'capital_duel', 'swarm', 'artillery', 'spec_ops'];

const CLASS_NAMES: Record<ShipClass, string> = {
  capital: 'Capital',
  cruiser: 'Cruiser',
  frigate: 'Frigate',
  corvette: 'Corvette',
  fighter: 'Fighter',
  interceptor: 'Interceptor',
  bomber: 'Bomber',
  base: 'Base',
  structure: 'Structure',
};

function findPortrait(faction: FactionId, id: string): PortraitEntry {
  return (
    PORTRAITS.find((p) => p.id === id && p.faction === faction) ??
    PORTRAITS.find((p) => p.faction === faction && p.role === 'command') ??
    PORTRAITS[0]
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
        alt={`${unit.name} preview`}
        className="w-[62px] h-[36px] object-contain block shrink-0"
        draggable={false}
      />
    );
  }

  return (
    <div
      className="w-[62px] h-[36px] flex items-center justify-center shrink-0 text-[9px] font-mono-hud uppercase text-slate-600"
      aria-label={`Loading ${unit.name} preview`}
    >
      {CLASS_NAMES[unit.shipClass].slice(0, 3)}
    </div>
  );
}

function getFactionTheme(f: FactionId) {
  if (f === 'thanaric') {
    return {
      borderTone: 'border-amber-500/45',
      topRim: 'bg-gradient-to-r from-transparent via-amber-400/75 to-transparent',
      accentText: 'text-amber-300',
      badgeBg: 'bg-red-950/80 border-amber-400/50 text-amber-200',
      headerBg: 'bg-gradient-to-r from-[#2c1110]/95 via-[#150c12]/85 to-transparent',
      rowBg: 'bg-[#211011]/55',
      barFill: 'bg-gradient-to-r from-red-600 to-amber-400',
      primaryCta: 'hud-btn-primary-thanaric',
      radialRgb: 'rgba(185,28,28,0.16)',
      toneHz: 520,
    };
  }
  if (f === 'xyntaria') {
    return {
      borderTone: 'border-emerald-400/45',
      topRim: 'bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent',
      accentText: 'text-emerald-300',
      badgeBg: 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200',
      headerBg: 'bg-gradient-to-r from-[#0e3220]/95 via-[#091912]/85 to-transparent',
      rowBg: 'bg-[#0a2316]/60',
      barFill: 'bg-gradient-to-r from-emerald-700 to-emerald-400',
      primaryCta: 'hud-btn-primary-xyntaria',
      radialRgb: 'rgba(22,163,74,0.18)',
      toneHz: 600,
    };
  }
  if (f === 'dronos') {
    return {
      borderTone: 'border-orange-400/45',
      topRim: 'bg-gradient-to-r from-transparent via-orange-400/75 to-transparent',
      accentText: 'text-orange-300',
      badgeBg: 'bg-orange-950/80 border-orange-400/50 text-orange-200',
      headerBg: 'bg-gradient-to-r from-[#3a1a0d]/95 via-[#1a0f0a]/85 to-transparent',
      rowBg: 'bg-[#2a150b]/60',
      barFill: 'bg-gradient-to-r from-orange-700 to-orange-400',
      primaryCta: 'hud-btn-primary-dronos',
      radialRgb: 'rgba(234,108,36,0.20)',
      toneHz: 460,
    };
  }
  if (f === 'kurax') {
    return {
      borderTone: 'border-purple-400/45',
      topRim: 'bg-gradient-to-r from-transparent via-purple-400/75 to-transparent',
      accentText: 'text-purple-300',
      badgeBg: 'bg-purple-950/80 border-purple-400/50 text-purple-200',
      headerBg: 'bg-gradient-to-r from-[#2c1147]/95 via-[#140821]/85 to-transparent',
      rowBg: 'bg-[#1d0b2e]/60',
      barFill: 'bg-gradient-to-r from-purple-700 to-purple-400',
      primaryCta: 'hud-btn-primary-kurax',
      radialRgb: 'rgba(168,85,247,0.20)',
      toneHz: 410,
    };
  }
  return {
    borderTone: 'border-sky-400/45',
    topRim: 'bg-gradient-to-r from-transparent via-sky-400/75 to-transparent',
    accentText: 'text-sky-300',
    badgeBg: 'bg-sky-950/80 border-sky-400/50 text-sky-200',
    headerBg: 'bg-gradient-to-r from-[#0c2338]/95 via-[#0a1322]/85 to-transparent',
    rowBg: 'bg-[#0c1e30]/55',
    barFill: 'bg-gradient-to-r from-sky-600 to-cyan-300',
    primaryCta: 'hud-btn-primary-vanati',
    radialRgb: 'rgba(14,165,233,0.16)',
    toneHz: 680,
  };
}

/**
 * Rebuilt Skirmish Mode setup screen.
 * Supports 1v1, 2v2 Alliance (all 4 distinct factions), 1v1v1, and 1v1v1v1 (all 4 distinct factions).
 * Hard constraint: EXACTLY 5 <button> elements total (Back, Balance, Randomize, Reset, Launch Battle).
 */
export function SkirmishSetupView({
  playerFaction,
  difficulty,
  config,
  devModeEnabled = false,
  onPlayerFactionChange,
  onDifficultyChange,
  onConfigChange,
  onLaunch,
  onBack,
}: SkirmishSetupProps) {
  const playerSelectableFactions = useMemo(() => getPlayableFactionIds(devModeEnabled || true), [devModeEnabled]);
  const aiSelectableFactions = useMemo(() => getAiFactionIds(), []);
  const [classFilter, setClassFilter] = useState<Record<SlotKey, 'all' | ShipClass>>({
    ally0: 'all',
    ally1: 'all',
    enemy0: 'all',
    enemy1: 'all',
    third: 'all',
    fourth: 'all',
  });
  const [searchQuery, setSearchQuery] = useState<Record<SlotKey, string>>({
    ally0: '',
    ally1: '',
    enemy0: '',
    enemy1: '',
    third: '',
    fourth: '',
  });
  const [addShipsOpen, setAddShipsOpen] = useState<Record<SlotKey, boolean>>({
    ally0: false,
    ally1: false,
    enemy0: false,
    enemy1: false,
    third: false,
    fourth: false,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      audio.playUiClick();
      onBack();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onBack]);

  const mode = resolveSkirmishMode(config);
  const isTwoVTwo = mode === '2v2';
  const isThreeWay = mode === '1v1v1';
  const isFourWay = mode === '1v1v1v1';

  const enemy0Faction: FactionId =
    config.enemies[0]?.faction &&
    config.enemies[0].faction !== playerFaction &&
    config.enemies[0].faction !== 'kurax'
      ? config.enemies[0].faction
      : getDefaultOpponentFaction(playerFaction);
  const ally1Faction: FactionId =
    isTwoVTwo && config.allies[1]?.faction && config.allies[1].faction !== 'kurax'
      ? config.allies[1].faction
      : getRemainingFactions([playerFaction, enemy0Faction])[0] ?? 'xyntaria';
  const enemy1Faction: FactionId =
    isTwoVTwo && config.enemies[1]?.faction && config.enemies[1].faction !== 'kurax'
      ? config.enemies[1].faction
      : getRemainingFactions([playerFaction, enemy0Faction, ally1Faction])[0] ?? 'dronos';
  const thirdFaction: FactionId =
    config.thirdFactionSlot?.faction && config.thirdFactionSlot.faction !== 'kurax'
      ? config.thirdFactionSlot.faction
      : getThirdFaction(playerFaction, enemy0Faction);
  const fourthFaction: FactionId =
    config.fourthFactionSlot?.faction && config.fourthFactionSlot.faction !== 'kurax'
      ? config.fourthFactionSlot.faction
      : getFourthFaction(playerFaction, enemy0Faction, thirdFaction);

  const activeSlots: Array<{ key: SlotKey; title: string; faction: FactionId; teamTag?: string }> = useMemo(() => {
    if (isTwoVTwo) {
      return [
        { key: 'ally0', title: 'Your Fleet', faction: playerFaction, teamTag: 'Alliance A' },
        { key: 'ally1', title: 'Allied Fleet', faction: ally1Faction, teamTag: 'Alliance A' },
        { key: 'enemy0', title: 'Enemy Fleet 1', faction: enemy0Faction, teamTag: 'Alliance B' },
        { key: 'enemy1', title: 'Enemy Fleet 2', faction: enemy1Faction, teamTag: 'Alliance B' },
      ];
    }
    if (isFourWay) {
      return [
        { key: 'ally0', title: 'Your Fleet', faction: playerFaction },
        { key: 'enemy0', title: 'Rival 1', faction: enemy0Faction },
        { key: 'third', title: 'Rival 2', faction: thirdFaction },
        { key: 'fourth', title: 'Rival 3', faction: fourthFaction },
      ];
    }
    if (isThreeWay) {
      return [
        { key: 'ally0', title: 'Your Fleet', faction: playerFaction },
        { key: 'enemy0', title: 'Rival 1', faction: enemy0Faction },
        { key: 'third', title: 'Rival 2', faction: thirdFaction },
      ];
    }
    return [
      { key: 'ally0', title: 'Your Fleet', faction: playerFaction },
      { key: 'enemy0', title: 'Enemy Fleet', faction: enemy0Faction },
    ];
  }, [isTwoVTwo, isFourWay, isThreeWay, playerFaction, ally1Faction, enemy0Faction, enemy1Faction, thirdFaction, fourthFaction]);

  const getSlot = (key: SlotKey): SkirmishSlotConfig | undefined => {
    switch (key) {
      case 'ally0':
        return config.allies[0];
      case 'ally1':
        return config.allies[1];
      case 'enemy0':
        return config.enemies[0];
      case 'enemy1':
        return config.enemies[1];
      case 'third':
        return config.thirdFactionSlot;
      case 'fourth':
        return config.fourthFactionSlot;
    }
  };

  const mutateSlot = (key: SlotKey, updater: (slot: SkirmishSlotConfig) => SkirmishSlotConfig) => {
    if (key === 'third') {
      if (!config.thirdFactionSlot) return;
      onConfigChange({ ...config, thirdFactionSlot: updater(config.thirdFactionSlot) });
      return;
    }
    if (key === 'fourth') {
      if (!config.fourthFactionSlot) return;
      onConfigChange({ ...config, fourthFactionSlot: updater(config.fourthFactionSlot) });
      return;
    }
    if (key === 'ally0' || key === 'ally1') {
      const idx = key === 'ally0' ? 0 : 1;
      onConfigChange({
        ...config,
        allies: config.allies.map((sl, i) => (i === idx ? updater(sl) : sl)),
      });
      return;
    }
    const idx = key === 'enemy0' ? 0 : 1;
    onConfigChange({
      ...config,
      enemies: config.enemies.map((sl, i) => (i === idx ? updater(sl) : sl)),
    });
  };

  const slotTotals = useMemo(() => {
    const out: Record<SlotKey, { totalShips: number; totalCost: number; threatScore: number }> = {
      ally0: { totalShips: 0, totalCost: 0, threatScore: 0 },
      ally1: { totalShips: 0, totalCost: 0, threatScore: 0 },
      enemy0: { totalShips: 0, totalCost: 0, threatScore: 0 },
      enemy1: { totalShips: 0, totalCost: 0, threatScore: 0 },
      third: { totalShips: 0, totalCost: 0, threatScore: 0 },
      fourth: { totalShips: 0, totalCost: 0, threatScore: 0 },
    };
    for (const s of activeSlots) {
      const slot = getSlot(s.key);
      if (slot) {
        const t = computeSkirmishFleetTotals(slot.fleet);
        out[s.key] = { totalShips: t.totalShips, totalCost: t.totalCost, threatScore: t.threatScore };
      }
    }
    return out;
  }, [activeSlots, config]);

  const totalPower = Math.max(
    1,
    activeSlots.reduce((acc, s) => acc + slotTotals[s.key].threatScore, 0),
  );

  const canLaunch = activeSlots.every((s) => slotTotals[s.key].totalShips > 0);
  const allFactionsDistinct = new Set(activeSlots.map((s) => s.faction)).size === activeSlots.length;

  const setUnitCount = (key: SlotKey, unitId: string, nextCountRaw: number) => {
    mutateSlot(key, (slot) => {
      const map = fleetEntriesToMap(slot.fleet);
      const nextCount = clampFleetCount(nextCountRaw);
      const activeCount = Object.keys(map).filter((k) => (map[k] ?? 0) > 0).length;
      const alreadyActive = (map[unitId] ?? 0) > 0;
      if (nextCount > 0 && !alreadyActive && activeCount >= MAX_LOADOUT_TYPES) {
        return slot;
      }
      if (nextCount <= 0) delete map[unitId];
      else map[unitId] = nextCount;
      const nextFleet = mapToFleetEntries(map);
      return {
        ...slot,
        fleet: nextFleet,
        loadout: clampLoadout(nextFleet.map((e) => e.unitId), slot.faction),
      };
    });
  };

  const applyPreset = (key: SlotKey, preset: SkirmishPresetId) => {
    mutateSlot(key, (slot) => {
      const nextFleet = buildSkirmishPreset(slot.faction, preset);
      return {
        ...slot,
        preset,
        fleet: nextFleet,
        loadout: clampLoadout(nextFleet.map((e) => e.unitId), slot.faction),
      };
    });
  };

  const rebuildSlotWithFaction = (slot: SkirmishSlotConfig, nextFaction: FactionId, tierIdx: number): SkirmishSlotConfig => {
    const nextFleet = buildSkirmishPreset(nextFaction, slot.preset === 'clear' ? 'balanced' : slot.preset);
    return {
      ...slot,
      faction: nextFaction,
      avatarId: findPortrait(nextFaction, '').id,
      preset: slot.preset === 'clear' ? 'balanced' : slot.preset,
      fleet: nextFleet,
      loadout: clampLoadout(nextFleet.map((e) => e.unitId), nextFaction),
      tierAdmirals: getDefaultTierAdmirals(nextFaction, tierIdx),
    };
  };

  const handleFactionChange = (key: SlotKey, nextFaction: FactionId) => {
    audio.playUiClick(getFactionTheme(nextFaction).toneHz);
    if (key === 'ally0') {
      onPlayerFactionChange(nextFaction);
      return;
    }
    if (key === 'enemy0') {
      onConfigChange(resizeMultiSkirmishConfig(config, isTwoVTwo ? 2 : 1, playerFaction, nextFaction, undefined, mode));
      return;
    }
    if (key === 'ally1') {
      const currentAlly1 = config.allies[1]?.faction;
      const swapEnemy1 = config.enemies[1]?.faction === nextFaction && currentAlly1 ? currentAlly1 : undefined;
      onConfigChange({
        ...config,
        allies: config.allies.map((sl, i) => (i === 1 ? rebuildSlotWithFaction(sl, nextFaction, 1) : sl)),
        enemies: swapEnemy1
          ? config.enemies.map((sl, i) => (i === 1 ? rebuildSlotWithFaction(sl, swapEnemy1, 1) : sl))
          : config.enemies,
      });
      return;
    }
    if (key === 'enemy1') {
      const currentEnemy1 = config.enemies[1]?.faction;
      const swapAlly1 = config.allies[1]?.faction === nextFaction && currentEnemy1 ? currentEnemy1 : undefined;
      onConfigChange({
        ...config,
        allies: swapAlly1
          ? config.allies.map((sl, i) => (i === 1 ? rebuildSlotWithFaction(sl, swapAlly1, 1) : sl))
          : config.allies,
        enemies: config.enemies.map((sl, i) => (i === 1 ? rebuildSlotWithFaction(sl, nextFaction, 1) : sl)),
      });
      return;
    }
    if (key === 'third' && config.thirdFactionSlot) {
      const currentThird = config.thirdFactionSlot.faction;
      const swapFourth = isFourWay && config.fourthFactionSlot?.faction === nextFaction;
      onConfigChange({
        ...config,
        thirdFactionSlot: rebuildSlotWithFaction(config.thirdFactionSlot, nextFaction, 2),
        fourthFactionSlot:
          swapFourth && config.fourthFactionSlot
            ? rebuildSlotWithFaction(config.fourthFactionSlot, currentThird, 3)
            : config.fourthFactionSlot,
      });
      return;
    }
    if (key === 'fourth' && config.fourthFactionSlot) {
      const currentFourth = config.fourthFactionSlot.faction;
      const swapThird = config.thirdFactionSlot?.faction === nextFaction;
      onConfigChange({
        ...config,
        thirdFactionSlot:
          swapThird && config.thirdFactionSlot
            ? rebuildSlotWithFaction(config.thirdFactionSlot, currentFourth, 2)
            : config.thirdFactionSlot,
        fourthFactionSlot: rebuildSlotWithFaction(config.fourthFactionSlot, nextFaction, 3),
      });
    }
  };

  const handleBalance = () => {
    audio.playUiClick(620);
    const rebuildBalanced = (slot: SkirmishSlotConfig): SkirmishSlotConfig => {
      const nextFleet = buildSkirmishPreset(slot.faction, 'balanced');
      return {
        ...slot,
        preset: 'balanced',
        fleet: nextFleet,
        loadout: clampLoadout(nextFleet.map((e) => e.unitId), slot.faction),
      };
    };
    onConfigChange({
      ...config,
      allies: config.allies.map(rebuildBalanced),
      enemies: config.enemies.map(rebuildBalanced),
      thirdFactionSlot: config.thirdFactionSlot ? rebuildBalanced(config.thirdFactionSlot) : undefined,
      fourthFactionSlot: config.fourthFactionSlot ? rebuildBalanced(config.fourthFactionSlot) : undefined,
    });
  };

  const handleRandomize = () => {
    audio.playUiClick(680);
    const shuffledPlayer = [...playerSelectableFactions].sort(() => Math.random() - 0.5);
    const f0 = shuffledPlayer[0];
    const shuffledAi = [...aiSelectableFactions].filter((f) => f !== f0).sort(() => Math.random() - 0.5);
    const [f1, f2, f3] = shuffledAi;
    const pickPreset = () => RANDOM_PRESETS[Math.floor(Math.random() * RANDOM_PRESETS.length)];

    onPlayerFactionChange(f0);
    const base = resizeMultiSkirmishConfig(
      { ...config, startingCredits: config.startingCredits ?? DEFAULT_SKIRMISH_CREDITS },
      isTwoVTwo ? 2 : 1,
      f0,
      f1,
      undefined,
      mode,
    );
    const applyRand = (slot: SkirmishSlotConfig, fac: FactionId, tierIdx: number): SkirmishSlotConfig => {
      const preset = pickPreset();
      const fleet = buildSkirmishPreset(fac, preset);
      return {
        ...slot,
        faction: fac,
        avatarId: findPortrait(fac, '').id,
        tierAdmirals: getDefaultTierAdmirals(fac, tierIdx),
        preset,
        fleet,
        loadout: clampLoadout(fleet.map((e) => e.unitId), fac),
      };
    };
    onConfigChange({
      ...base,
      allies: base.allies.map((sl, i) => applyRand(sl, i === 0 ? f0 : f2, i)),
      enemies: base.enemies.map((sl, i) => applyRand(sl, i === 0 ? f1 : f3, i)),
      thirdFactionSlot:
        (isThreeWay || isFourWay) && base.thirdFactionSlot
          ? applyRand(base.thirdFactionSlot, f2, 2)
          : base.thirdFactionSlot,
      fourthFactionSlot:
        isFourWay && base.fourthFactionSlot
          ? applyRand(base.fourthFactionSlot, f3, 3)
          : base.fourthFactionSlot,
    });
  };

  const handleReset = () => {
    audio.playUiClick(480);
    const defaultOpp = getDefaultOpponentFaction(playerFaction);
    onConfigChange(
      resizeMultiSkirmishConfig(
        {
          ...config,
          allies: [],
          enemies: [],
          thirdFactionSlot: undefined,
          fourthFactionSlot: undefined,
          startingCredits: DEFAULT_SKIRMISH_CREDITS,
          captureZonesEnabled: true,
          dominationScoreLimit: DEFAULT_DOMINATION_SCORE_LIMIT,
        },
        1,
        playerFaction,
        defaultOpp,
        undefined,
        '1v1',
      ),
    );
  };

  const renderFleetCard = (item: { key: SlotKey; title: string; faction: FactionId; teamTag?: string }) => {
    const { key, title, teamTag } = item;
    const slot = getSlot(key);
    if (!slot) return null;
    const fac = slot.faction;
    const theme = getFactionTheme(fac);
    const roster = getSkirmishRoster(fac);
    const counts = fleetEntriesToMap(slot.fleet);
    const activeShips = roster.filter((u) => (counts[u.id] ?? 0) > 0);
    const q = searchQuery[key].trim().toLowerCase();
    const clsFilter = classFilter[key];
    const isStrikeCraft = (cls: ShipClass) => cls === 'fighter' || cls === 'interceptor' || cls === 'bomber';
    const addableRoster = roster.filter((u) => !isStrikeCraft(u.shipClass));
    const availableShips = addableRoster.filter((u) => {
      if ((counts[u.id] ?? 0) > 0) return false;
      if (clsFilter !== 'all' && u.shipClass !== clsFilter) return false;
      if (q && !u.name.toLowerCase().includes(q)) return false;
      return true;
    });
    const availableClasses = Array.from(new Set(addableRoster.map((u) => u.shipClass)));
    const isAddOpen = addShipsOpen[key];
    const totals = computeSkirmishFleetTotals(slot.fleet);
    const leader = findPortrait(fac, slot.avatarId);
    const loadoutFull = activeShips.length >= MAX_LOADOUT_TYPES;

    const takenByOthers = new Set<FactionId>();
    for (const other of activeSlots) {
      if (other.key !== key) takenByOthers.add(other.faction);
    }

    const testId =
      key === 'ally0'
        ? 'skirmish-player-column'
        : key === 'enemy0'
          ? 'skirmish-enemy-column'
          : `skirmish-${key}-column`;

    return (
      <section
        key={key}
        data-testid={testId}
        className={`relative flex flex-col min-h-[380px] lg:min-h-0 bg-[#070c16]/95 border ${theme.borderTone} overflow-hidden`}
      >
        <div className={`h-[1px] w-full shrink-0 ${theme.topRim}`} />

        {/* Clean Header */}
        <div className={`flex items-center gap-2.5 px-3 py-2 border-b border-slate-800/90 ${theme.headerBg}`}>
          <img
            src={leader.src}
            alt={leader.name}
            className={`w-10 h-10 object-cover object-top border ${theme.borderTone} bg-slate-900 shrink-0`}
            decoding="async"
            draggable={false}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[9.5px] font-mono-hud uppercase tracking-wider px-1.5 py-0.5 border ${theme.badgeBg}`}>
                {title}
              </span>
              {teamTag && (
                <span
                  className={`text-[9px] font-mono-hud uppercase tracking-wider px-1.5 py-0.5 border ${
                    teamTag === 'Alliance A'
                      ? 'bg-sky-950/70 border-sky-400/50 text-sky-200'
                      : 'bg-rose-950/70 border-rose-400/50 text-rose-200'
                  }`}
                >
                  {teamTag}
                </span>
              )}
            </div>
            <div className="text-[13px] font-bold text-slate-50 truncate mt-0.5">
              {FACTIONS[fac].name}
            </div>
          </div>
          <div className="text-right font-mono-hud shrink-0">
            <div className={`text-base font-bold leading-none ${theme.accentText}`}>{totals.totalShips}</div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">{totals.totalCost.toLocaleString()} cr</div>
          </div>
        </div>

        {/* Two Plain-English Dropdowns: Faction & Fleet Style */}
        <div className="grid grid-cols-2 gap-2 px-3 py-2 border-b border-slate-800/80 bg-[#050911]">
          <label className="flex flex-col gap-1">
            <span className="text-[9.5px] uppercase tracking-wider text-slate-400 font-semibold leading-none">
              Faction
            </span>
            <select
              aria-label={`${title} faction`}
              data-testid={`skirmish-faction-select-${key}`}
              value={fac}
              onChange={(e) => handleFactionChange(key, e.target.value as FactionId)}
              className="w-full px-1.5 py-1 text-[11.5px] bg-[#080f1d] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              {(key === 'ally0' ? playerSelectableFactions : aiSelectableFactions).map((fid) => (
                <option key={fid} value={fid} disabled={takenByOthers.has(fid)}>
                  {FACTIONS[fid].name}{takenByOthers.has(fid) ? ' (In Use)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[9.5px] uppercase tracking-wider text-slate-400 font-semibold leading-none">
              Fleet Style
            </span>
            <select
              aria-label={`${title} fleet style`}
              data-testid={`skirmish-preset-select-${key}`}
              value={slot.preset}
              onChange={(e) => {
                audio.playUiClick();
                applyPreset(key, e.target.value as SkirmishPresetId);
              }}
              className="w-full px-1.5 py-1 text-[11.5px] bg-[#080f1d] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              {PRESET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Scrollable Ship List */}
        <div className="flex-1 min-h-0 overflow-y-auto hud-scroll">
          <div className="px-3 py-1.5 border-b border-slate-800/70 flex items-center justify-between bg-[#060b14]/90 sticky top-0 z-10">
            <span className="text-[9.5px] uppercase tracking-wider font-semibold text-slate-200">
              In Fleet ({activeShips.length}/{MAX_LOADOUT_TYPES})
            </span>
            <span className="text-[9.5px] text-slate-500">0 removes</span>
          </div>

          {activeShips.length === 0 ? (
            <div className="px-3 py-5 text-center text-[11px] text-slate-400 border-b border-slate-800/60">
              No ships yet. Pick a <span className="text-slate-200 font-semibold">Fleet Style</span> or click <span className="text-slate-200 font-semibold">+ Add Ships</span>.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/65 border-b border-slate-800">
              {activeShips.map((unit) => {
                const count = counts[unit.id] ?? 0;
                const ehp = unit.maxShield + unit.maxArmor + unit.maxHull;
                const dps = computeUnitDps(unit);
                return (
                  <div
                    key={unit.id}
                    data-testid={`skirmish-unit-${key}-${unit.id}`}
                    className={`flex items-center gap-2 px-2.5 py-1.5 ${theme.rowBg}`}
                  >
                    <div className="bg-[#050911] border border-slate-800/90 overflow-hidden shrink-0 hidden sm:block">
                      <Ship3DThumbnail unit={unit} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ShipClassDecal unit={unit} size={13} />
                        <span className="text-[11.5px] font-semibold text-slate-100 truncate">{unit.name}</span>
                      </div>
                      <div className="text-[9.5px] text-slate-400 font-mono-hud truncate">
                        {CLASS_NAMES[unit.shipClass]} · {unit.cost} cr · {ehp} HP · {dps} DPS
                      </div>
                    </div>
                    <select
                      aria-label={`Quantity of ${unit.name}`}
                      value={count}
                      onChange={(e) => {
                        audio.playUiClick(620);
                        setUnitCount(key, unit.id, Number(e.target.value));
                      }}
                      className={`w-[74px] px-1.5 py-1 text-[11px] font-mono-hud font-bold bg-[#050911] border border-slate-600 focus:outline-none focus:border-sky-400 cursor-pointer shrink-0 ${theme.accentText}`}
                    >
                      {Array.from({ length: MAX_COUNT_PER_UNIT + 1 }).map((_, n) => (
                        <option key={n} value={n}>
                          {n === 0 ? 'Remove' : `×${n}`}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsible Add More Ships Toggle & Section */}
          <div className="border-b border-slate-800/70 bg-[#050911]">
            <button
              type="button"
              data-testid={`skirmish-toggle-add-ships-${key}`}
              aria-expanded={isAddOpen}
              onClick={() => {
                audio.playUiClick();
                setAddShipsOpen((prev) => ({ ...prev, [key]: !prev[key] }));
              }}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[10px] font-mono-hud uppercase tracking-wider text-slate-200 hover:bg-slate-900/70 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <span className={theme.accentText}>{isAddOpen ? '−' : '+'}</span>
                <span>{isAddOpen ? 'Hide Add Ships' : 'Add Ships'}</span>
              </span>
              {loadoutFull ? (
                <span className="text-[9.5px] text-amber-300">Full ({MAX_LOADOUT_TYPES})</span>
              ) : (
                <span className="text-[9.5px] text-slate-500">
                  {availableShips.length} available
                </span>
              )}
            </button>

            {isAddOpen && (
              <div className="px-3 pb-2 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={searchQuery[key]}
                    onChange={(e) => setSearchQuery((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder="Search..."
                    aria-label={`Search ${title} ships`}
                    className="w-full px-1.5 py-1 text-[10.5px] bg-[#080f1d] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <select
                    aria-label={`Filter ${title} ship class`}
                    value={clsFilter}
                    onChange={(e) =>
                      setClassFilter((prev) => ({ ...prev, [key]: e.target.value as 'all' | ShipClass }))
                    }
                    className="w-full px-1.5 py-1 text-[10.5px] bg-[#080f1d] border border-slate-700 text-slate-200 focus:outline-none focus:border-sky-400 cursor-pointer"
                  >
                    <option value="all">All Classes</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {CLASS_NAMES[cls]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {isAddOpen && (
            <div className="divide-y divide-slate-800/50">
              {availableShips.length === 0 ? (
                <div className="px-3 py-3 text-center text-[10.5px] text-slate-500">
                  No matching ships.
                </div>
              ) : (
                availableShips.map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between gap-2 px-3 py-1 bg-[#060a12]/70 hover:bg-slate-900/60"
                  >
                    <div className="w-7 h-7 bg-[#050911] border border-slate-800/90 flex items-center justify-center shrink-0">
                      <ShipClassDecal unit={unit} size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-slate-200 truncate">{unit.name}</div>
                      <div className="text-[9.5px] text-slate-500 font-mono-hud truncate">
                        {CLASS_NAMES[unit.shipClass]} · {unit.cost} cr
                      </div>
                    </div>
                    <select
                      aria-label={`Add ${unit.name}`}
                      disabled={loadoutFull}
                      value={0}
                      onChange={(e) => {
                        audio.playUiClick(680);
                        setUnitCount(key, unit.id, Number(e.target.value));
                      }}
                      className="px-1.5 py-0.5 text-[10.5px] font-mono-hud bg-[#080f1d] border border-slate-700 text-slate-300 focus:outline-none focus:border-sky-400 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                    >
                      <option value={0}>Add…</option>
                      {Array.from({ length: MAX_COUNT_PER_UNIT }).map((_, idx) => (
                        <option key={idx + 1} value={idx + 1}>
                          ×{idx + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>
    );
  };

  const playerTheme = getFactionTheme(playerFaction);
  const gridColsClass =
    isFourWay || isTwoVTwo
      ? 'lg:grid-cols-2 xl:grid-cols-4 max-w-[1760px]'
      : isThreeWay
        ? 'lg:grid-cols-3 max-w-[1680px]'
        : 'lg:grid-cols-2 max-w-[1440px]';

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#05080f]/97 text-slate-100 p-3 sm:p-4 overflow-y-auto lg:overflow-hidden hud-scroll">
      {/* Subtle faction ambiance */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: activeSlots
            .map((s, idx) => {
              const xPct = activeSlots.length === 2 ? (idx === 0 ? 18 : 82) : 12 + idx * 25;
              const yPct = idx % 2 === 0 ? 45 : 60;
              return `radial-gradient(circle at ${xPct}% ${yPct}%, ${getFactionTheme(s.faction).radialRgb}, transparent 42%)`;
            })
            .join(', '),
        }}
      />

      {/* Top Bar: Button #1 (Back) + 4 Clear Dropdown Settings */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-2.5 mb-2.5 border-b border-slate-800/90 w-full mx-auto max-w-[1760px]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="skirmish-back-btn"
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
            <h2 className="text-lg md:text-xl font-bold uppercase tracking-[0.08em] text-slate-50 leading-none">
              Skirmish Setup
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {(config.captureZonesEnabled ?? true)
                ? `Domination: no rear defense stations — hold flags (${isFourWay ? 'A–D' : 'A–C'}) first to ${config.dominationScoreLimit ?? DEFAULT_DOMINATION_SCORE_LIMIT} pts.`
                : isTwoVTwo
                  ? 'All 4 distinct factions clash in a 2v2 alliance fleet battle.'
                  : isFourWay
                    ? 'All 4 distinct factions fight free-for-all across the sector.'
                    : 'Pick factions, fleet styles, and ship counts — then launch.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none">Match</span>
            <select
              aria-label="Match format"
              data-testid="skirmish-format-select"
              value={mode}
              onChange={(e) => {
                const nextMode = e.target.value as SkirmishMode;
                audio.playUiClick(nextMode === '1v1v1v1' ? 700 : nextMode === '2v2' ? 660 : nextMode === '1v1v1' ? 640 : 600);
                onConfigChange(
                  resizeMultiSkirmishConfig(
                    config,
                    nextMode === '2v2' ? 2 : 1,
                    playerFaction,
                    enemy0Faction,
                    undefined,
                    nextMode,
                  ),
                );
              }}
              className="w-full sm:w-[196px] px-2.5 py-1.5 text-xs bg-[#080f1d] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="1v1">1v1 Duel</option>
              <option value="2v2">2v2 Alliance (4 Factions)</option>
              <option value="1v1v1">1v1v1 Free-For-All</option>
              <option value="1v1v1v1">1v1v1v1 Free-For-All</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none">AI Level</span>
            <select
              aria-label="AI difficulty"
              data-testid="skirmish-difficulty-select"
              value={difficulty}
              onChange={(e) => {
                audio.playUiClick();
                onDifficultyChange(e.target.value as Difficulty);
              }}
              className="w-full sm:w-[112px] px-2.5 py-1.5 text-xs bg-[#080f1d] border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="easy">Easy</option>
              <option value="normal">Normal</option>
              <option value="hard">Hard</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none">Reinforcements</span>
            <select
              aria-label="Starting reinforcement credits"
              data-testid="skirmish-credits-select"
              value={config.startingCredits ?? DEFAULT_SKIRMISH_CREDITS}
              onChange={(e) => {
                audio.playUiClick();
                onConfigChange({ ...config, startingCredits: Number(e.target.value) });
              }}
              className="w-full sm:w-[116px] px-2.5 py-1.5 text-xs font-mono-hud bg-[#080f1d] border border-slate-700 text-amber-200 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              {SKIRMISH_CREDIT_OPTIONS.map((cr) => (
                <option key={cr} value={cr}>
                  {cr.toLocaleString()} Cr
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none">Capture Zones</span>
            <select
              aria-label="Capture zones mode"
              data-testid="skirmish-zones-select"
              value={(config.captureZonesEnabled ?? true) ? 'on' : 'off'}
              onChange={(e) => {
                audio.playUiClick();
                onConfigChange({ ...config, captureZonesEnabled: e.target.value === 'on' });
              }}
              className="w-full sm:w-[152px] px-2.5 py-1.5 text-xs bg-[#080f1d] border border-slate-700 text-emerald-200 focus:outline-none focus:border-sky-400 cursor-pointer"
            >
              <option value="on">{isFourWay ? 'Domination (4 Flags)' : 'Domination (3 Flags)'}</option>
              <option value="off">Off (Fleet Battle)</option>
            </select>
          </label>

          {(config.captureZonesEnabled ?? true) && (
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold leading-none">Score Limit</span>
              <select
                aria-label="Domination score limit"
                data-testid="skirmish-score-limit-select"
                value={config.dominationScoreLimit ?? DEFAULT_DOMINATION_SCORE_LIMIT}
                onChange={(e) => {
                  audio.playUiClick(660);
                  onConfigChange({
                    ...config,
                    dominationScoreLimit: Number(e.target.value) as DominationScoreLimit,
                  });
                }}
                className="w-full sm:w-[114px] px-2.5 py-1.5 text-xs font-mono-hud bg-[#080f1d] border border-sky-500/50 text-sky-200 focus:outline-none focus:border-sky-400 cursor-pointer"
              >
                {DOMINATION_SCORE_OPTIONS.map((pts) => (
                  <option key={pts} value={pts}>
                    {pts} pts
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </header>

      {/* Fleet Columns */}
      <main className={`relative z-10 flex-1 lg:min-h-0 grid grid-cols-1 gap-3 w-full mx-auto ${gridColsClass}`}>
        {activeSlots.map((item) => renderFleetCard(item))}
      </main>

      {/* Bottom Bar: Balance Meter + Buttons #2 (Balance), #3 (Randomize), #4 (Reset), #5 (Launch Battle) */}
      <footer className="relative z-10 mt-2.5 pt-2.5 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-3 w-full mx-auto max-w-[1760px]">
        <div className="flex-1 min-w-[220px]">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-[10.5px] font-mono-hud uppercase tracking-wider mb-1">
            {activeSlots.map((s) => {
              const t = slotTotals[s.key];
              const pct = Math.round((t.threatScore / totalPower) * 100);
              return (
                <span key={s.key} className={getFactionTheme(s.faction).accentText}>
                  {s.teamTag ? `[${s.teamTag === 'Alliance A' ? 'A' : 'B'}] ` : ''}
                  {FACTIONS[s.faction].shortName} ({t.totalShips}) · {pct}%
                </span>
              );
            })}
          </div>
          <div className="h-2 w-full bg-slate-900 border border-slate-700/80 flex overflow-hidden" data-testid="skirmish-power-bar">
            {activeSlots.map((s) => {
              const pct = Math.max(0, (slotTotals[s.key].threatScore / totalPower) * 100);
              return (
                <div
                  key={s.key}
                  className={`h-full transition-all duration-300 ${getFactionTheme(s.faction).barFill}`}
                  style={{ width: `${pct}%` }}
                />
              );
            })}
          </div>
          {(!canLaunch || !allFactionsDistinct) && (
            <div className="text-[11px] text-amber-300 mt-1">
              {!allFactionsDistinct
                ? 'All participating factions must be distinct.'
                : 'Each fleet needs at least 1 ship before launching.'}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            data-testid="skirmish-balance-btn"
            onClick={handleBalance}
            className="hud-btn px-3 py-2 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5" />
            Balance
          </button>
          <button
            type="button"
            data-testid="skirmish-randomize-btn"
            onClick={handleRandomize}
            className="hud-btn px-3 py-2 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Randomize
          </button>
          <button
            type="button"
            data-testid="skirmish-reset-btn"
            onClick={handleReset}
            className="hud-btn px-3 py-2 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            data-testid="launch-skirmish-btn"
            disabled={!canLaunch || !allFactionsDistinct}
            onClick={() => {
              audio.unlock();
              audio.playOrderConfirm();
              onLaunch();
            }}
            className={`flex-1 sm:flex-initial justify-center px-6 py-2 text-sm font-bold uppercase tracking-[0.12em] flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${playerTheme.primaryCta}`}
          >
            <Swords className="w-4 h-4" />
            Launch Battle
          </button>
        </div>
      </footer>
    </div>
  );
}
