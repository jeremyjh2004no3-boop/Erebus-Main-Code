/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CampaignState,
  Difficulty,
  FactionId,
  GameScreen,
  OrderType,
  SubsystemTargetPriority,
} from './data/types';
import { FACTION_IDS } from './data/factions';
import { UNITS } from './data/units';
import {
  createDefaultMultiSkirmishConfig,
  getDefaultOpponentFaction,
  resolveSkirmishMode,
  type MultiSkirmishConfig,
} from './data/skirmishPresets';
import { SECTOR_BY_ID } from './data/galaxy';
import { MOON_BY_ID } from './data/moons';
import { STRUCTURES } from './data/structures';
import { getTechNodeById } from './data/techTree';
import { BATTLE_CONFIG } from './data/battleConfig';
import { audio } from './engine/audio';
import {
  loadGameSettings,
  patchGameSettings,
  subscribeGameSettings,
  type GameSettings,
} from './engine/gameSettings';
import {
  CommsManager,
  type CommsEventType,
  type CommsMessage,
  type CommsTokens,
} from './engine/comms';
import {
  applyBattleResultToCampaign,
  buildBattleForSector,
  buildDeepSpaceBattle,
  buildThreeWayBattle,
  clearCampaignSave,
  createInitialCampaign,
  getActiveCampaignSlot,
  hasAnyCampaignSave,
  listCampaignSlots,
  loadCampaignFromStorage,
  saveCampaignToStorage,
  setActiveCampaignSlot,
  stepCampaign,
  type CampaignSlotIndex,
  type CampaignSlotSummary,
} from './engine/campaign';
import { SaveSlotsModal } from './ui/SaveSlotsModal';
import { AdmiralsMenu } from './ui/AdmiralsMenu';
import { calculateFactionStorageCaps } from './engine/rules';
import { BattleSimulation, MAX_ACTIVE_WARSHIPS_PER_SIDE, WORLD_H, WORLD_W } from './engine/simulation';
import { groupBattleRosterUnits } from './engine/battleFleetHud';
import { StrategicAI } from './ai/strategicAI';
import { TacticalAI } from './ai/tacticalAI';
import { BattleRenderer } from './render/battleRenderer';
import { BattleRenderer3D, type DirectorMode } from './render3d/BattleRenderer3D';
import {
  afterDraw,
  loadSavedQuality,
  readMemoryMB,
  saveQuality,
  type GraphicsQuality,
} from './render3d/threeCore';
import {
  DEFAULT_SCROLL_SENSITIVITY,
  GRAPHICS_PRESETS,
  GRAPHICS_PRESET_META,
  isMobileDevice,
  loadGraphicsSettings,
  saveGraphicsSettings,
  type GraphicsPresetId,
} from './render3d/graphicsSettings';
import { TitleScreen } from './ui/TitleScreen';
import { CodexScreen } from './ui/CodexScreen';
import { ShipGallery } from './ui/ShipGallery';
import type { CodexTabId } from './data/codex';
import { GalaxyView } from './ui/GalaxyView';
import { BattleHUD, type BattleHUDSnapshot } from './ui/BattleHUD';
import { BattlePrepModal } from './ui/BattlePrepModal';
import { PauseMenuModal, type PauseTab } from './ui/PauseMenuModal';
import { GameOverModal } from './ui/GameOverModal';
import { LoadingOverlay } from './ui/LoadingOverlay';
import { DebugOverlay } from './ui/DebugOverlay';
import { getDefaultFormationParams } from './engine/formationPresets';

const EMPTY_HUD: BattleHUDSnapshot = {
  sectorName: 'Erebus Skirmish Zone',
  credits: 0,
  playerShipCount: 0,
  enemyShipCount: 0,
  playerFighterCount: 0,
  enemyFighterCount: 0,
  selectedCount: 0,
  primarySelected: null,
  paused: false,
  speed: 1,
  revealAll: false,
  activeOrderMode: null,
  assignedGroups: [],
  elapsed: 0,
  activeFormation: 'line_of_battle',
  activeFormationParams: getDefaultFormationParams('line_of_battle'),
  targetPriority: 'balanced',
  killFeed: [],
  damageDealtByFaction: { thanaric: 0, vanati: 0, xyntaria: 0, dronos: 0, kurax: 0 },
  enemyFaction: 'vanati',
  playerAdmiralId: null,
  playerAdmiralIds: [],
  playerMorale: 100,
  playerAdmiralAlive: false,
  killCam: null,
  director: null,
  playerReserveCount: 0,
  enemyReserveCount: 0,
  rearWaveTimer: 0,
  maxActiveWarships: MAX_ACTIVE_WARSHIPS_PER_SIDE,
  selectedUnitGroups: [],
  activeUnitGroups: [],
  selectedAdmiralIds: [],
};

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('title');
  const [galleryInitialFilter, setGalleryInitialFilter] = useState<'all' | FactionId>('all');
  const [galleryInitialUnitId, setGalleryInitialUnitId] = useState<string | undefined>(undefined);
  const [prevScreenBeforeCodex, setPrevScreenBeforeCodex] = useState<GameScreen>('title');
  const [codexInitialTab, setCodexInitialTab] = useState<CodexTabId>('overview');
  const [faction, setFaction] = useState<FactionId>('thanaric');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [saveSlots, setSaveSlots] = useState<CampaignSlotSummary[]>(() => listCampaignSlots());
  const [activeSlot, setActiveSlot] = useState<CampaignSlotIndex>(() => getActiveCampaignSlot());
  const [saveSlotsOpen, setSaveSlotsOpen] = useState<boolean>(false);
  const [hasSave, setHasSave] = useState<boolean>(() => hasAnyCampaignSave());
  const refreshSaveSlots = useCallback(() => {
    const nextSlots = listCampaignSlots();
    setSaveSlots(nextSlots);
    setActiveSlot(getActiveCampaignSlot());
    setHasSave(nextSlots.some((s) => !s.empty));
  }, []);
  const [muted, setMuted] = useState<boolean>(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState<boolean>(false);
  const [pauseMenuTab, setPauseMenuTab] = useState<PauseTab>('menu');
  const [formationMenuOpen, setFormationMenuOpen] = useState<boolean>(false);
  const formationMenuOpenRef = useRef<boolean>(false);
  formationMenuOpenRef.current = formationMenuOpen;
  const [activeOrderMode, setActiveOrderMode] = useState<OrderType | null>(null);
  const [battleTouchMode, setBattleTouchMode] = useState<'pan' | 'select'>('pan');
  const [campaignPaused, setCampaignPaused] = useState<boolean>(false);
  const [, setCampaignTick] = useState<number>(0);
  const [hudSnap, setHudSnap] = useState<BattleHUDSnapshot>(EMPTY_HUD);
  const [battleOver, setBattleOver] = useState<boolean>(false);
  const [battlePrepSectorId, setBattlePrepSectorId] = useState<string | null>(null);
  const [campaignWinner, setCampaignWinner] = useState<FactionId | null>(null);
  const [isTopDown, setIsTopDown] = useState<boolean>(false);
  const [killCamEnabled, setKillCamEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('erebus_kill_cam_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [commsEnabled, setCommsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('erebus_comms_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [sensorsEnabled, setSensorsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('erebus_sensors_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [devModeEnabled, setDevModeEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('erebus_dev_mode_v1') === '1';
    } catch {
      return false;
    }
  });
  const [commsMessage, setCommsMessage] = useState<CommsMessage | null>(null);
  const [quality, setQuality] = useState<GraphicsQuality>(() => loadSavedQuality());
  const [graphicsPreset, setGraphicsPreset] = useState<GraphicsPresetId>(() => loadGraphicsSettings().preset);
  const [scrollSensitivity, setScrollSensitivity] = useState<number>(() => loadGraphicsSettings().scrollSensitivity);
  const [gameSettings, setGameSettings] = useState<GameSettings>(() => loadGameSettings());
  const gameSettingsRef = useRef<GameSettings>(gameSettings);
  gameSettingsRef.current = gameSettings;
  const mousePosRef = useRef<{ x: number; y: number; inside: boolean }>({ x: 0, y: 0, inside: false });
  const [loading, setLoading] = useState<{
    visible: boolean;
    progress: number;
    label: string;
    phase?: string;
    tipIndex: number;
  }>({
    visible: false,
    progress: 0,
    label: '',
    phase: undefined,
    tipIndex: 0,
  });
  const galaxyPrecompileRef = useRef<(() => void) | null>(null);
  const [showTelemetry, setShowTelemetry] = useState<boolean>(false);
  const [fps, setFps] = useState<number>(60);
  const [memoryMb, setMemoryMb] = useState<number | null>(null);
  const [sceneSwitches, setSceneSwitches] = useState<number>(0);
  const fpsFramesRef = useRef<number>(0);
  const fpsLastSampleRef = useRef<number>(performance.now());
  const tipCounterRef = useRef<number>(0);

  const battleMountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const screenRef = useRef<GameScreen>('title');
  const simRef = useRef<BattleSimulation | null>(null);
  const renderer3dRef = useRef<BattleRenderer3D | null>(null);
  const minimapRendererRef = useRef<BattleRenderer | null>(null);
  const tacticalAIRef = useRef<TacticalAI>(new TacticalAI());
  const strategicAIRef = useRef<StrategicAI>(new StrategicAI());
  const strategicAI2Ref = useRef<StrategicAI>(new StrategicAI());
  const strategicAI3Ref = useRef<StrategicAI>(new StrategicAI());
  const campaignRef = useRef<CampaignState | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ active: boolean; x1: number; y1: number; x2: number; y2: number } | null>(null);
  const rightDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const touchGestureRef = useRef<{
    mode: 'none' | 'single' | 'pinch';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    prevDist: number;
    prevMidX: number;
    prevMidY: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    prevDist: 0,
    prevMidX: 0,
    prevMidY: 0,
  });
  const battleTouchModeRef = useRef<'pan' | 'select'>('pan');
  battleTouchModeRef.current = battleTouchMode;
  const activeOrderModeRef = useRef<OrderType | null>(null);
  const campaignPausedRef = useRef<boolean>(false);
  const battlePrepSectorIdRef = useRef<string | null>(null);
  const campaignBattleContextRef = useRef<{ sectorId: string } | null>(null);
  const pauseMenuOpenRef = useRef<boolean>(false);
  const titleSubmenuOpenRef = useRef<boolean>(false);
  const devModeEnabledRef = useRef<boolean>(false);
  const dirtyRef = useRef<boolean>(true);
  const qualityRef = useRef<GraphicsQuality>(quality);
  const commsEnabledRef = useRef<boolean>(commsEnabled);
  const commsManagerRef = useRef<CommsManager>(new CommsManager());
  const skirmishAvatarsRef = useRef<Record<FactionId, string> | null>(null);
  const lastSkirmishConfigRef = useRef<MultiSkirmishConfig | null>(null);

  const battleTrackerRef = useRef<{
    simId: BattleSimulation | null;
    initPlayerHp: number;
    initEnemyHp: number;
    aliveCapitals: Map<number, { faction: FactionId; name: string }>;
    baseCriticalSent: boolean;
    firstTauntSent: boolean;
    nextTauntAtElapsed: number;
    winnerSent: boolean;
  }>({
    simId: null,
    initPlayerHp: 1,
    initEnemyHp: 1,
    aliveCapitals: new Map(),
    baseCriticalSent: false,
    firstTauntSent: false,
    nextTauntAtElapsed: 6.5,
    winnerSent: false,
  });

  const campaignTrackerRef = useRef<{
    campaignObj: CampaignState | null;
    sectorOwners: Record<string, FactionId | null>;
    sectorStructures: Record<string, number>;
    moonOwners: Record<string, FactionId | null>;
    queueUnitItems: Map<string, string>;
    completedResearchCount: number;
    seenAlertIds: Set<string>;
    upkeepPaused: boolean;
    winnerSent: boolean;
    nextTauntAt: number;
  }>({
    campaignObj: null,
    sectorOwners: {},
    sectorStructures: {},
    moonOwners: {},
    queueUnitItems: new Map(),
    completedResearchCount: 0,
    seenAlertIds: new Set(),
    upkeepPaused: false,
    winnerSent: false,
    nextTauntAt: 42,
  });

  screenRef.current = screen;
  activeOrderModeRef.current = activeOrderMode;
  campaignPausedRef.current = campaignPaused;
  battlePrepSectorIdRef.current = battlePrepSectorId;
  pauseMenuOpenRef.current = pauseMenuOpen;
  devModeEnabledRef.current = devModeEnabled;
  qualityRef.current = quality;
  commsEnabledRef.current = commsEnabled;

  const emitComms = useCallback(
    (
      eventType: CommsEventType,
      playerFaction: FactionId,
      tokens?: CommsTokens,
      enemyFactionArg?: FactionId,
    ) => {
      if (!commsEnabledRef.current) return;
      const customAvatars = skirmishAvatarsRef.current;
      const resolvedEnemyFaction: FactionId =
        enemyFactionArg ?? getDefaultOpponentFaction(playerFaction);
      let forcedPortraitId: string | null = null;
      if (customAvatars) {
        if (eventType === 'battle_start' || eventType === 'battle_victory' || eventType === 'battle_defeat') {
          forcedPortraitId = customAvatars[playerFaction] ?? null;
        } else if (eventType === 'enemy_taunt') {
          forcedPortraitId = customAvatars[resolvedEnemyFaction] ?? null;
        }
      }
      const msg = commsManagerRef.current.trigger(
        eventType,
        playerFaction,
        tokens,
        Date.now(),
        undefined,
        forcedPortraitId,
        resolvedEnemyFaction,
      );
      if (msg) setCommsMessage(msg);
    },
    [],
  );

  const dismissComms = useCallback(() => {
    commsManagerRef.current.dismiss();
    setCommsMessage(null);
  }, []);

  const toggleComms = useCallback(() => {
    setCommsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('erebus_comms_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next) {
        commsManagerRef.current.dismiss();
        setCommsMessage(null);
      }
      return next;
    });
  }, []);

  const toggleSensors = useCallback(() => {
    setSensorsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('erebus_sensors_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleDevMode = useCallback(() => {
    setDevModeEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('erebus_dev_mode_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next) setShowTelemetry(false);
      return next;
    });
  }, []);

  const handleChangeGraphicsPreset = useCallback((p: GraphicsPresetId) => {
    const cur = loadGraphicsSettings();
    saveGraphicsSettings({ ...GRAPHICS_PRESETS[p], scrollSensitivity: cur.scrollSensitivity });
    const meta = GRAPHICS_PRESET_META[p];
    patchGameSettings({
      resolutionScale: meta.resolutionScale,
      shadowsEnabled: meta.shadowsEnabled,
      starfieldDensity: meta.starfieldDensity,
    });
    setGraphicsPreset(p);
    const q: GraphicsQuality = p === 'cinematic' ? 'high' : p;
    setQuality(q);
    saveQuality(q);
    renderer3dRef.current?.setQuality(q);
    dirtyRef.current = true;
  }, []);

  const handleChangeScrollSensitivity = useCallback((val: number) => {
    const clamped = Math.max(0.5, Math.min(3.5, Number.isFinite(val) ? Number(val.toFixed(2)) : DEFAULT_SCROLL_SENSITIVITY));
    const cur = loadGraphicsSettings();
    const saved = saveGraphicsSettings({ ...cur, scrollSensitivity: clamped });
    setScrollSensitivity(saved.scrollSensitivity);
  }, []);

  const seedBattleTracker = useCallback((sim: BattleSimulation) => {
    const capitals = new Map<number, { faction: FactionId; name: string }>();
    let initPlayerHp = 0;
    let initEnemyHp = 0;
    for (const s of sim.ships) {
      const def = UNITS[s.unitId];
      if (!def) continue;
      if (def.shipClass === 'capital') {
        capitals.set(s.id, { faction: s.faction, name: def.name });
      }
      if (!def.isStarfighter && def.shipClass !== 'base') {
        const hp = s.maxHull + s.maxArmor + s.maxShield;
        if (s.faction === sim.playerFaction) initPlayerHp += hp;
        else initEnemyHp += hp;
      }
    }
    battleTrackerRef.current = {
      simId: sim,
      initPlayerHp: Math.max(1, initPlayerHp),
      initEnemyHp: Math.max(1, initEnemyHp),
      aliveCapitals: capitals,
      baseCriticalSent: false,
      firstTauntSent: false,
      nextTauntAtElapsed: 6.5,
      winnerSent: false,
    };
  }, []);

  const seedCampaignTracker = useCallback((c: CampaignState) => {
    const pf = c.playerFaction;
    const sectorOwners: Record<string, FactionId | null> = {};
    const sectorStructures: Record<string, number> = {};
    for (const [id, sec] of Object.entries(c.sectors)) {
      sectorOwners[id] = sec.owner;
      sectorStructures[id] = sec.structures.length;
    }
    const moonOwners: Record<string, FactionId | null> = {};
    for (const [id, m] of Object.entries(c.moons ?? {})) {
      moonOwners[id] = m.owner;
    }
    const queueUnitItems = new Map<string, string>();
    for (const item of c.buildQueues[pf] ?? []) {
      if (item.kind === 'unit') queueUnitItems.set(item.id, item.label);
    }
    const seenAlertIds = new Set<string>((c.alerts ?? []).map((a) => a.id));
    campaignTrackerRef.current = {
      campaignObj: c,
      sectorOwners,
      sectorStructures,
      moonOwners,
      queueUnitItems,
      completedResearchCount: c.completedResearch[pf]?.length ?? 0,
      seenAlertIds,
      upkeepPaused: Boolean(c.constructionPaused?.[pf]),
      winnerSent: Boolean(c.winner),
      nextTauntAt: (c.elapsedTime ?? 0) + 42,
    };
  }, []);

  const pushHudSnapshot = useCallback((sim: BattleSimulation) => {
    let pPrimary: (typeof sim.ships)[number] | null = null;
    let selectedCount = 0;
    let selectedDelegatedCount = 0;
    let playerShipCount = 0;
    let enemyShipCount = 0;
    let playerFighterCount = 0;
    let enemyFighterCount = 0;
    let playerAdmiralAlive = false;
    let pPower = 0;
    let ePower = 0;

    const selectedAdmiralSet = new Set<string>();
    for (let i = 0; i < sim.ships.length; i++) {
      const s = sim.ships[i];
      if (s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];
      if (!def) continue;
      const isPlayer = s.faction === sim.playerFaction;
      const hpWeight = 0.5 + 0.5 * (s.hull / Math.max(1, s.maxHull));
      const shipPow = def.threatRating * hpWeight;

      if (isPlayer) {
        pPower += shipPow;
        if (s.isCommandShip) playerAdmiralAlive = true;
        if (def.isStarfighter) playerFighterCount++;
        else playerShipCount++;
        if (s.selected && !s.isAlliedAi) {
          if (!pPrimary) pPrimary = s;
          selectedCount++;
          if (s.delegatedAdmiralId) {
            selectedDelegatedCount++;
            selectedAdmiralSet.add(s.delegatedAdmiralId);
          }
          if (s.admiralId) selectedAdmiralSet.add(s.admiralId);
        }
      } else {
        if (s.faction === sim.enemyFaction) ePower += shipPow;
        if (def.isStarfighter) enemyFighterCount++;
        else enemyShipCount++;
      }
    }

    const selectedUnitGroups = groupBattleRosterUnits(sim.ships, sim.playerFaction, { selectedOnly: true });
    const activeUnitGroups = groupBattleRosterUnits(sim.ships, sim.playerFaction, { selectedOnly: false });

    const p = pPrimary;
    let activeF = 0;
    let dockedF = 0;
    let maxF = 0;
    if (p) {
      for (let i = 0; i < p.hangars.length; i++) {
        const h = p.hangars[i];
        activeF += h.activeIds.length;
        dockedF += h.dockedCount;
        maxF += h.maxCount;
      }
    }

    const isCampaignBattle = Boolean(campaignRef.current);
    const cooldownRemaining = Math.max(0, Math.ceil(BATTLE_CONFIG.autoResolveMinElapsedSec - sim.elapsed));
    const canEvalAr = isCampaignBattle && !sim.winner && !sim.isDemo && pPower > 0 && ePower > 0;
    const arRatio = canEvalAr ? (pPower >= ePower ? pPower / ePower : ePower / pPower) : 1;
    const arFavored = canEvalAr ? (pPower >= ePower ? sim.playerFaction : sim.enemyFaction) : null;
    const canAutoResolve = Boolean(canEvalAr && cooldownRemaining <= 0 && arRatio >= BATTLE_CONFIG.autoResolveRatio);

    // Drive dynamic soundtrack intensity (combat horns vs ambient space drone) from live battle activity
    if (!sim.paused && !sim.isDemo) {
      const firingActivity =
        sim.projectiles.length / 26 +
        sim.beams.length / 6 +
        sim.rings.length / 5;
      audio.setBattleIntensity(Math.max(0.1, Math.min(1, firingActivity)));
    }

    setHudSnap({
      sectorName: sim.sectorName,
      credits: sim.credits[sim.playerFaction],
      playerShipCount,
      enemyShipCount,
      playerFighterCount,
      enemyFighterCount,
      selectedCount,
      primarySelected: p
        ? {
            id: p.id,
            unitId: p.unitId,
            faction: p.faction,
            shield: p.shield,
            maxShield: p.maxShield,
            armor: p.armor,
            maxArmor: p.maxArmor,
            hull: p.hull,
            maxHull: p.maxHull,
            subsystemEngine: p.subsystemEngine,
            subsystemWeapon: p.subsystemWeapon,
            order: p.order,
            cloaked: p.cloaked,
            marked: p.markedTimer > 0,
            slowed: p.slowTimer > 0,
            boarded: p.boardedTimer > 0,
            commandBuffed: p.commandBuffTimer > 0,
            fightersRecalled: p.fightersRecalled,
            reconMode: Boolean(p.reconMode),
            hasHangars: p.hangars.length > 0,
            activeFighters: activeF,
            maxFighters: maxF,
            dockedFighters: dockedF,
            ammo: p.ammo,
            maxAmmo: p.maxAmmo,
            forwardBarrierHp: p.forwardBarrierHp,
            maxForwardBarrierHp: p.maxForwardBarrierHp,
            forwardBarrierCooldown: p.forwardBarrierCooldown,
            inNebula: p.inNebula ?? null,
            inAsteroidBelt: Boolean(p.inAsteroidBelt),
          }
        : null,
      paused: sim.paused,
      speed: sim.speed,
      revealAll: sim.revealAll,
      activeOrderMode: activeOrderModeRef.current,
      assignedGroups: Object.keys(sim.controlGroups).map(Number),
      elapsed: sim.elapsed,
      activeFormation: sim.activeFormation,
      activeFormationParams: { ...sim.activeFormationParams },
      targetPriority: p ? p.targetPriority : sim.activeTargetPriority,
      killFeed: sim.killFeed.slice(0, 6),
      damageDealtByFaction: { ...sim.damageDealtByFaction },
      enemyFaction: sim.enemyFaction,
      playerAdmiralId: sim.playerAdmiralId,
      playerAdmiralIds: sim.playerAdmiralIds,
      playerMorale: Math.round(sim.morale[sim.playerFaction] ?? 100),
      playerAdmiralAlive,
      killCam: renderer3dRef.current?.getKillCamHudState() ?? null,
      director: renderer3dRef.current?.getDirectorHudState() ?? null,
      isSkirmishLoadoutBattle: sim.isSkirmishLoadoutBattle,
      skirmishLoadout: sim.skirmishLoadouts[sim.playerFaction] ?? [],
      captureZones: sim.captureZones.map((z) => ({ ...z })),
      domination: sim.getDominationHudState(),
      battleAdmirals: sim.getBattleAdmirals(sim.playerFaction),
      selectedDelegatedCount,
      playerReserveCount: sim.reinforcementReserves[sim.playerFaction]?.length ?? 0,
      enemyReserveCount: sim.reinforcementReserves[sim.enemyFaction]?.length ?? 0,
      rearWaveTimer: Math.max(0, Math.ceil(sim.rearWaveTimer ?? 0)),
      maxActiveWarships: MAX_ACTIVE_WARSHIPS_PER_SIDE,
      canAutoResolve,
      autoResolveFavored: arFavored,
      autoResolveRatio: arRatio,
      autoResolveCooldownRemaining: !canEvalAr ? 0 : cooldownRemaining,
      selectedUnitGroups,
      activeUnitGroups,
      selectedAdmiralIds: Array.from(selectedAdmiralSet),
      isCampaignBattle,
      attackerFaction: sim.attackerFaction,
      defenderFaction: sim.defenderFaction,
      battleTimeLimitSec: sim.battleTimeLimitSec,
    });
  }, []);

  const syncBodyState = useCallback((scr: GameScreen, paused: boolean, over: boolean) => {
    if (scr === 'title') document.body.dataset.state = 'title';
    else if (over) document.body.dataset.state = 'gameover';
    else if (paused) document.body.dataset.state = 'paused';
    else document.body.dataset.state = 'playing';
  }, []);

  const initDemoBattle = useCallback((f: FactionId) => {
    campaignBattleContextRef.current = null;
    const sim = new BattleSimulation({
      playerFaction: f,
      enemyFaction: getDefaultOpponentFaction(f),
      difficulty: 'normal',
      isDemo: true,
      planetHue: f === 'thanaric' ? 18 : f === 'xyntaria' ? 145 : f === 'dronos' ? 30 : f === 'kurax' ? 278 : 202,
      nebulaTint:
        f === 'thanaric'
          ? 'rgba(182, 56, 38, 0.16)'
          : f === 'xyntaria'
            ? 'rgba(22, 163, 74, 0.16)'
            : f === 'dronos'
              ? 'rgba(249, 115, 22, 0.18)'
              : f === 'kurax'
                ? 'rgba(168, 85, 247, 0.18)'
                : 'rgba(56, 152, 212, 0.16)',
    });
    sim.setupSkirmish();
    // Bring ships closer so live title skirmish looks cinematic immediately
    for (const s of sim.ships) {
      if (UNITS[s.unitId].shipClass === 'base') continue;
      s.x = WORLD_W / 2 + (s.x - WORLD_W / 2) * 0.26;
      s.y = WORLD_H / 2 + (s.y - WORLD_H / 2) * 0.55;
      s.order = 'attack';
      s.orderX = WORLD_W / 2;
      s.orderY = WORLD_H / 2;
    }
    simRef.current = sim;
    renderer3dRef.current?.clearDynamicShips();
    renderer3dRef.current?.setCameraPose(WORLD_W / 2 - 240, WORLD_H / 2, 1280, 0.72, -0.35);
    setIsTopDown(false);
  }, []);

  const runSceneTransition = useCallback(
    (label: string, nextScreen: GameScreen, work: (report: (pct: number, phase?: string) => void) => void) => {
      const tipIdx = tipCounterRef.current++;
      const tStart = performance.now();
      setLoading({ visible: true, progress: 12, label, phase: 'Preparing sector…', tipIndex: tipIdx });
      setSceneSwitches((n) => n + 1);
      requestAnimationFrame(() => {
        setLoading({ visible: true, progress: 38, label, phase: 'Loading entities…', tipIndex: tipIdx });
        work((pct, phase) => setLoading({ visible: true, progress: pct, label, phase, tipIndex: tipIdx }));
        setLoading({ visible: true, progress: 78, label, phase: 'Compiling shaders…', tipIndex: tipIdx });
        setScreen(nextScreen);
        // Wait one frame for the destination 3D renderer to mount, then compile shaders behind the loading art
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (nextScreen === 'battle' && renderer3dRef.current) {
              renderer3dRef.current.precompileShaders(simRef.current ?? undefined);
            } else if (nextScreen === 'galaxy' && galaxyPrecompileRef.current) {
              galaxyPrecompileRef.current();
            }
            setLoading({ visible: true, progress: 96, label, phase: 'Ready', tipIndex: tipIdx });
            const elapsed = performance.now() - tStart;
            const holdMs = Math.max(0, 680 - elapsed);
            window.setTimeout(() => {
              setLoading({ visible: false, progress: 100, label, phase: undefined, tipIndex: tipIdx });
            }, holdMs);
          });
        });
      });
    },
    []
  );

  const startSkirmish = useCallback(
    (
      f = faction,
      d = difficulty,
      config?: MultiSkirmishConfig,
    ) => {
      const cfg = config ?? createDefaultMultiSkirmishConfig(f, 1);
      lastSkirmishConfigRef.current = cfg;
      campaignBattleContextRef.current = null;
      const mode = resolveSkirmishMode(cfg);
      const isTwoVTwo = mode === '2v2';
      const isThreeWay = mode === '1v1v1';
      const isFourWay = mode === '1v1v1v1';
      const enemyFaction: FactionId =
        cfg.enemies[0]?.faction && cfg.enemies[0].faction !== f
          ? cfg.enemies[0].faction
          : getDefaultOpponentFaction(f);
      const thirdFaction =
        isThreeWay || isFourWay
          ? cfg.thirdFactionSlot?.faction ?? null
          : isTwoVTwo
            ? cfg.allies[1]?.faction ?? null
            : null;
      const fourthFaction = isFourWay
        ? cfg.fourthFactionSlot?.faction ?? null
        : isTwoVTwo
          ? cfg.enemies[1]?.faction ?? null
          : null;
      const defaultAvatar = (fac: FactionId) =>
        fac === 'thanaric'
          ? 'thanaric_command_0'
          : fac === 'xyntaria'
            ? 'xyntaria_command_0'
            : fac === 'dronos'
              ? 'dronos_command_0'
              : fac === 'kurax'
                ? 'kurax_command_0'
                : 'vanati_command_2';
      const avatarMap: Record<FactionId, string> = {
        thanaric: defaultAvatar('thanaric'),
        vanati: defaultAvatar('vanati'),
        xyntaria: defaultAvatar('xyntaria'),
        dronos: defaultAvatar('dronos'),
        kurax: defaultAvatar('kurax'),
      };
      for (const s of [...cfg.allies, ...cfg.enemies, cfg.thirdFactionSlot, cfg.fourthFactionSlot]) {
        if (s && s.avatarId) avatarMap[s.faction] = s.avatarId;
      }
      skirmishAvatarsRef.current = avatarMap;
      const sectorLabel = isFourWay
        ? 'Quad-Power Skirmish Zone'
        : isTwoVTwo
          ? 'Allied 2v2 Skirmish Zone'
          : isThreeWay
            ? 'Tri-Power Skirmish Zone'
            : 'Erebus Skirmish Zone';
      runSceneTransition(sectorLabel, 'battle', (report) => {
        const sim = new BattleSimulation({
          playerFaction: f,
          enemyFaction,
          thirdFaction,
          fourthFaction,
          isThreeWay,
          isFourWay,
          difficulty: d,
          sectorName: sectorLabel,
          isDeepSpace: false,
          playerAdmiralIds: cfg.allies.filter((a) => a.faction === f).map((a) => a.avatarId),
          enemyAdmiralIds: cfg.enemies.filter((e) => e.faction === enemyFaction).map((e) => e.avatarId),
          planetHue: f === 'thanaric' ? 18 : f === 'xyntaria' ? 145 : f === 'dronos' ? 30 : f === 'kurax' ? 278 : 204,
          nebulaTint:
            f === 'thanaric'
              ? 'rgba(182, 56, 38, 0.16)'
              : f === 'xyntaria'
                ? 'rgba(22, 163, 74, 0.16)'
                : f === 'dronos'
                  ? 'rgba(249, 115, 22, 0.18)'
                  : f === 'kurax'
                    ? 'rgba(168, 85, 247, 0.18)'
                    : 'rgba(56, 138, 198, 0.16)',
          maxActiveWarshipsPerSide: gameSettingsRef.current.battleSize,
        });
        sim.setupMultiSkirmish(cfg);
        sim.speed = gameSettingsRef.current.defaultBattleSpeed;
        sim.paused = gameSettingsRef.current.autoPauseOnBattleStart;
        report(68, 'Deploying fleets…');
        sim.onStealthDetected = (target) => {
          const def = UNITS[target.unitId];
          const r3d = renderer3dRef.current;
          const camX = r3d?.targetX ?? sim.worldW * 0.5;
          const pan = Math.max(-0.85, Math.min(0.85, (target.x - camX) / 1600));
          audio.playStealthRadarPing(pan, Boolean(def?.cloaked));
          dirtyRef.current = true;
        };
        simRef.current = sim;
        setFaction(f);
        setDifficulty(d);
        tacticalAIRef.current.setPersonality(Math.random() < 0.5 ? 'aggressive' : 'cautious');
        renderer3dRef.current?.clearDynamicShips();
        if (sim.isFourWay) {
          renderer3dRef.current?.setCameraPose(sim.worldW / 2, sim.worldH / 2, 2950, 0.88, -0.2);
        } else if (sim.isThreeWay) {
          renderer3dRef.current?.setCameraPose(sim.worldW / 2, sim.worldH / 2, 2600, 0.88, -0.2);
        } else if (sim.isTwoVTwoAlliance) {
          renderer3dRef.current?.setCameraPose(2200, WORLD_H / 2, 2200, 0.88, -0.2);
        } else {
          renderer3dRef.current?.setCameraPose(1420, WORLD_H / 2, 1650, 0.88, -0.2);
        }
        setIsTopDown(false);
        setBattleOver(false);
        setPauseMenuOpen(false);
        setActiveOrderMode(null);
        activeOrderModeRef.current = null;
        dirtyRef.current = true;
        commsManagerRef.current.reset();
        seedBattleTracker(sim);
        emitComms('battle_start', f, undefined, enemyFaction);
        pushHudSnapshot(sim);
        syncBodyState('battle', sim.paused, false);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
    },
    [emitComms, faction, difficulty, pushHudSnapshot, runSceneTransition, seedBattleTracker, syncBodyState],
  );

  const startCampaign = useCallback((
    existing?: CampaignState,
    fOverride?: FactionId,
    dOverride?: Difficulty,
    slotOverride?: CampaignSlotIndex,
  ) => {
    skirmishAvatarsRef.current = null;
    const chosenFaction = existing?.playerFaction ?? fOverride ?? faction;
    const chosenDifficulty = existing?.difficulty ?? dOverride ?? difficulty;
    const targetSlot = slotOverride !== undefined ? slotOverride : getActiveCampaignSlot();
    setActiveCampaignSlot(targetSlot);
    runSceneTransition('Erebus Star System', 'galaxy', (report) => {
      const c = existing ?? createInitialCampaign(chosenFaction, chosenDifficulty);
      campaignRef.current = c;
      report(65);
      setFaction(c.playerFaction);
      setDifficulty(c.difficulty);
      setCampaignWinner(c.winner);
      setCampaignPaused(false);
      setBattleOver(false);
      saveCampaignToStorage(c, targetSlot);
      refreshSaveSlots();
      commsManagerRef.current.reset();
      seedCampaignTracker(c);
      emitComms('campaign_started', c.playerFaction);
      syncBodyState('galaxy', false, false);
      setCampaignTick((t) => t + 1);
    });
  }, [emitComms, faction, difficulty, refreshSaveSlots, runSceneTransition, seedCampaignTracker, syncBodyState]);

  const launchCampaignBattle = useCallback((sectorId: string) => {
    setBattlePrepSectorId(null);
    const c = campaignRef.current;
    if (!c) return;
    campaignBattleContextRef.current = { sectorId };
    const isThreeWay = c.pendingBattleKind === 'three_way' && Boolean(c.pendingBattleAiBattleId);
    const threeWayBattle = isThreeWay
      ? c.activeAiBattles?.find((b) => b.id === c.pendingBattleAiBattleId) ?? null
      : null;
    const isDeepSpace = c.pendingBattleKind === 'deep_space' && Boolean(c.pendingBattleFleetIds);
    const label = isThreeWay && threeWayBattle
      ? `3-Way Clash: ${threeWayBattle.label}`
      : isDeepSpace
        ? (c.pendingBattleName ?? 'Deep Space Intercept')
        : `Orbiting ${SECTOR_BY_ID[sectorId]?.name ?? sectorId.replace(/_/g, ' ')}`;
    runSceneTransition(label, 'battle', (report) => {
      const sim = isThreeWay && threeWayBattle
        ? buildThreeWayBattle(c, threeWayBattle)
        : isDeepSpace && c.pendingBattleFleetIds
          ? buildDeepSpaceBattle(
              c,
              c.pendingBattleFleetIds[0],
              c.pendingBattleFleetIds[1],
              c.pendingBattleName ?? 'Deep Space Intercept',
            )
          : buildBattleForSector(c, sectorId, gameSettingsRef.current.battleSize);
      report(68);
      sim.speed = gameSettingsRef.current.defaultBattleSpeed;
      sim.paused = gameSettingsRef.current.autoPauseOnBattleStart;
      sim.onStealthDetected = (target) => {
        const def = UNITS[target.unitId];
        const r3d = renderer3dRef.current;
        const camX = r3d?.targetX ?? sim.worldW * 0.5;
        const pan = Math.max(-0.85, Math.min(0.85, (target.x - camX) / 1600));
        audio.playStealthRadarPing(pan, Boolean(def?.cloaked));
        dirtyRef.current = true;
      };
      simRef.current = sim;
      tacticalAIRef.current.setPersonality(c.aiPersonality ?? 'cautious');
      renderer3dRef.current?.clearDynamicShips();
      if (sim.isThreeWay) {
        renderer3dRef.current?.setCameraPose(sim.worldW / 2, sim.worldH / 2, 2600, 0.88, -0.2);
      } else {
        renderer3dRef.current?.setCameraPose(1420, sim.worldH / 2, 1650, 0.88, -0.2);
      }
      setIsTopDown(false);
      setBattleOver(false);
      setPauseMenuOpen(false);
      setActiveOrderMode(null);
      activeOrderModeRef.current = null;
      dirtyRef.current = true;
      commsManagerRef.current.reset();
      seedBattleTracker(sim);
      emitComms(
        'battle_start',
        sim.playerFaction,
        {
          planet: isThreeWay && threeWayBattle
            ? threeWayBattle.label
            : isDeepSpace
              ? (c.pendingBattleName ?? 'Deep Space')
              : SECTOR_BY_ID[sectorId]?.name,
        },
        sim.enemyFaction,
      );
      pushHudSnapshot(sim);
      syncBodyState('battle', sim.paused, false);
    });
  }, [emitComms, pushHudSnapshot, runSceneTransition, seedBattleTracker, syncBodyState]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    if (!renderer3dRef.current) return { x: WORLD_W / 2, y: WORLD_H / 2 };
    return renderer3dRef.current.screenToWorld(clientX, clientY);
  }, []);

  // Boot 3D battlefield renderer + demo battle + handle ?autostart=1
  useEffect(() => {
    minimapRendererRef.current = new BattleRenderer();
    initDemoBattle(faction);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startSkirmish(faction, difficulty);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mount / dispose BattleRenderer3D only when actively on the tactical battle screen (main menu uses its own Starfield-style 3D backdrop)
  useEffect(() => {
    const needs3d = screen === 'battle';
    if (!needs3d) {
      if (renderer3dRef.current) {
        renderer3dRef.current.dispose();
        renderer3dRef.current = null;
      }
      return;
    }
    const el = battleMountRef.current;
    if (!el || renderer3dRef.current) return;
    const r3d = new BattleRenderer3D(el, qualityRef.current);
    renderer3dRef.current = r3d;
    const sim = simRef.current;
    if (sim && screen === 'battle') {
      if (sim.isFourWay) {
        r3d.setCameraPose(sim.worldW / 2, sim.worldH / 2, 2950, 0.88, -0.2);
      } else if (sim.isThreeWay) {
        r3d.setCameraPose(sim.worldW / 2, sim.worldH / 2, 2600, 0.88, -0.2);
      } else if (sim.isTwoVTwoAlliance) {
        r3d.setCameraPose(2200, sim.worldH / 2, 2200, 0.88, -0.2);
      } else {
        r3d.setCameraPose(1420, sim.worldH / 2, 1650, 0.88, -0.2);
      }
    } else if (sim) {
      r3d.setCameraPose(WORLD_W / 2 - 240, WORLD_H / 2, 1280, 0.72, -0.35);
    }
    dirtyRef.current = true;
  }, [screen]);

  // Sync background soundtrack & silence battle SFX on non-battle menu screens
  useEffect(() => {
    audio.setBattleSfxSuppressed(screen === 'title' || screen === 'gallery' || screen === 'codex');
    if (screen === 'title') {
      audio.setMusicMode('menu');
    } else if (screen === 'galaxy') {
      audio.setMusicMode('galaxy');
    } else if (screen === 'battle') {
      audio.setMusicMode('battle');
    } else if (screen === 'codex' || screen === 'gallery') {
      audio.setMusicMode(prevScreenBeforeCodex === 'galaxy' ? 'galaxy' : 'menu');
    }
  }, [screen, prevScreenBeforeCodex]);

  // Subscribe to unified PC Game Settings (audio channels, accessibility classes, comms duration)
  useEffect(() => {
    const apply = (gs: GameSettings) => {
      setGameSettings(gs);
      audio.applySettings({
        masterVolume: gs.masterVolume,
        musicVolume: gs.musicVolume,
        musicMuted: gs.musicMuted,
        sfxVolume: gs.sfxVolume,
        alertVolume: gs.alertVolume,
        uiVolume: gs.uiVolume,
        spatialAudio: gs.spatialAudio,
        hornDroneBalance: gs.hornDroneBalance,
        combatHornsGain: gs.combatHornsGain,
        combatHornsFreq: gs.combatHornsFreq,
        ambientDroneGain: gs.ambientDroneGain,
        ambientDroneCutoff: gs.ambientDroneCutoff,
        dynamicIntensityEnabled: gs.dynamicIntensityEnabled,
      });
      commsManagerRef.current.setDurationScale(gs.commsDurationScale);
      document.body.classList.toggle('reduced-motion', gs.reducedMotion);
      document.body.classList.toggle('high-contrast-hud', gs.highContrastHud);
      document.documentElement.style.fontSize = `${Math.round(gs.fontScale * 100)}%`;
    };
    apply(loadGameSettings());
    const unsub = subscribeGameSettings(apply);
    return () => {
      unsub();
      document.body.classList.remove('reduced-motion', 'high-contrast-hud');
      document.documentElement.style.fontSize = '';
    };
  }, []);

  // Mute audio and/or auto-pause when browser window loses focus
  useEffect(() => {
    const onBlur = () => {
      const gs = gameSettingsRef.current;
      if (gs.muteOnBlur) audio.setBlurMuted(true);
      if (gs.pauseOnBlur) {
        if (screenRef.current === 'battle' && simRef.current && !simRef.current.winner && !simRef.current.paused) {
          simRef.current.paused = true;
          dirtyRef.current = true;
          pushHudSnapshot(simRef.current);
          syncBodyState('battle', true, false);
        } else if (screenRef.current === 'galaxy') {
          setCampaignPaused(true);
        }
      }
    };
    const onFocus = () => {
      audio.setBlurMuted(false);
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [pushHudSnapshot, syncBodyState]);

  useEffect(() => {
    return () => {
      renderer3dRef.current?.dispose();
      renderer3dRef.current = null;
    };
  }, []);

  // Main 60Hz requestAnimationFrame loop outside React state (with afterDraw pacing on software GL)
  useEffect(() => {
    let raf = 0;
    let disposed = false;
    let lastTime = performance.now();
    let hudTimer = 0;
    let minimapTimer = 0.1;
    let campaignUiTimer = 0;
    const timers: number[] = [];

    const scheduleNext = (didDraw3d: boolean) => {
      if (disposed) return;
      const r3d = renderer3dRef.current;
      if (didDraw3d && r3d?.isSoftwareGl) {
        afterDraw(
          (r3d as unknown as { renderer: import('three').WebGLRenderer }).renderer,
          () => {
            if (!disposed) raf = requestAnimationFrame(frame);
          },
          (id) => timers.push(id)
        );
      } else {
        raf = requestAnimationFrame(frame);
      }
    };

    const frame = (now: number) => {
      if (disposed) return;
      const cap = gameSettingsRef.current.fpsCap;
      if (cap > 0) {
        const minInterval = 1000 / cap - 1;
        if (now - lastTime < minInterval) {
          raf = requestAnimationFrame(frame);
          return;
        }
      }
      const rawDt = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
      lastTime = now;

      // Lightweight FPS & JS heap sampling (~2 Hz)
      fpsFramesRef.current++;
      const sinceSample = now - fpsLastSampleRef.current;
      if (sinceSample >= 500) {
        const sampledFps = (fpsFramesRef.current * 1000) / Math.max(1, sinceSample);
        fpsFramesRef.current = 0;
        fpsLastSampleRef.current = now;
        setFps(sampledFps);
        setMemoryMb(readMemoryMB());
      }

      const curScreen = screenRef.current;
      let drew3d = false;

      // Strategic campaign ticking when on Galaxy Map (paused during battles/prep/gallery/title/menu!)
      if (
        curScreen === 'galaxy' &&
        campaignRef.current &&
        !campaignPausedRef.current &&
        !pauseMenuOpenRef.current &&
        !battlePrepSectorIdRef.current
      ) {
        const c = campaignRef.current;
        const scaledDt = rawDt * (c.speed ?? 1);
        const rivals = FACTION_IDS.filter((fid) => fid !== c.playerFaction);
        if (rivals[0]) strategicAIRef.current.update(c, scaledDt, rivals[0]);
        if (rivals[1]) strategicAI2Ref.current.update(c, scaledDt, rivals[1]);
        if (rivals[2]) strategicAI3Ref.current.update(c, scaledDt, rivals[2]);
        strategicAIRef.current.updateDelegatedFriendlyFleets(c, scaledDt);
        const res = stepCampaign(c, scaledDt);
        if (c.pendingBattleSectorId) {
          setBattlePrepSectorId(c.pendingBattleSectorId);
          setCampaignTick((t) => t + 1);
        } else if (c.winner) {
          if (!campaignTrackerRef.current.winnerSent) {
            campaignTrackerRef.current.winnerSent = true;
            emitComms(
              c.winner === c.playerFaction ? 'campaign_victory' : 'campaign_defeat',
              c.playerFaction,
            );
          }
          setCampaignWinner(c.winner);
          setCampaignTick((t) => t + 1);
          syncBodyState('galaxy', false, true);
        } else {
          // Contextual campaign comms checks
          const tr = campaignTrackerRef.current;
          const pf = c.playerFaction;
          if (tr.campaignObj !== c) {
            seedCampaignTracker(c);
          } else {
            for (const [id, sec] of Object.entries(c.sectors)) {
              const prevOwner = tr.sectorOwners[id];
              if (prevOwner !== sec.owner) {
                const planet = SECTOR_BY_ID[id]?.name ?? id;
                if (sec.owner === pf) {
                  emitComms('sector_captured', pf, { planet });
                } else if (prevOwner === pf && sec.owner !== pf) {
                  emitComms('sector_lost', pf, { planet });
                }
                tr.sectorOwners[id] = sec.owner;
              }
              const prevStructCount = tr.sectorStructures[id] ?? 0;
              if (sec.structures.length > prevStructCount && sec.owner === pf) {
                const lastStruct = sec.structures[sec.structures.length - 1];
                emitComms('structure_built', pf, {
                  planet: SECTOR_BY_ID[id]?.name ?? id,
                  structure: STRUCTURES[lastStruct]?.name ?? 'orbital facility',
                });
              }
              tr.sectorStructures[id] = sec.structures.length;
            }

            for (const [id, m] of Object.entries(c.moons ?? {})) {
              const prevOwner = tr.moonOwners[id];
              if (prevOwner !== m.owner) {
                if (m.owner === pf && prevOwner !== undefined) {
                  emitComms('moon_captured', pf, { moon: MOON_BY_ID[id]?.name ?? id });
                }
                tr.moonOwners[id] = m.owner;
              }
            }

            const curQueueUnits = new Map<string, string>();
            for (const item of c.buildQueues[pf] ?? []) {
              if (item.kind === 'unit') curQueueUnits.set(item.id, item.label);
            }
            for (const [itemId, label] of tr.queueUnitItems.entries()) {
              if (!curQueueUnits.has(itemId)) {
                emitComms('ship_built', pf, { unit: label });
                break;
              }
            }
            tr.queueUnitItems = curQueueUnits;

            const curResearchCount = c.completedResearch[pf]?.length ?? 0;
            if (curResearchCount > tr.completedResearchCount) {
              const lastTechId = c.completedResearch[pf][curResearchCount - 1];
              const techNode = getTechNodeById(pf, lastTechId);
              emitComms('research_complete', pf, { tech: techNode?.name ?? 'fleet doctrine' });
            }
            tr.completedResearchCount = curResearchCount;

            for (const al of c.alerts ?? []) {
              if (tr.seenAlertIds.has(al.id)) continue;
              tr.seenAlertIds.add(al.id);
              const planet = al.sectorId ? SECTOR_BY_ID[al.sectorId]?.name : undefined;
              const moon = al.moonId ? MOON_BY_ID[al.moonId]?.name : undefined;
              if (al.kind === 'moon_attacked') emitComms('moon_raided', pf, { moon, planet });
              else if (al.kind === 'incoming_fleet') emitComms('incoming_enemy_fleet', pf, { planet });
              else if (al.kind === 'siege_started') emitComms('siege_started', pf, { planet });
              else if (al.kind === 'siege_relieved') emitComms('siege_relieved', pf, { planet });
            }

            const pausedByUpkeep = Boolean(c.constructionPaused?.[pf]);
            if (pausedByUpkeep && !tr.upkeepPaused) {
              emitComms('upkeep_deficit', pf);
            }
            tr.upkeepPaused = pausedByUpkeep;

            if ((c.elapsedTime ?? 0) >= tr.nextTauntAt) {
              tr.nextTauntAt = (c.elapsedTime ?? 0) + 46 + Math.random() * 24;
              const liveRivals = FACTION_IDS.filter(
                (fid) => fid !== pf && Object.values(c.sectors).some((s) => s.owner === fid),
              );
              const tauntRival =
                liveRivals[Math.floor(Math.random() * Math.max(1, liveRivals.length))] ??
                getDefaultOpponentFaction(pf);
              emitComms('enemy_campaign_taunt', pf, undefined, tauntRival);
            }
          }

          campaignUiTimer += rawDt;
          if (campaignUiTimer >= 0.25 || res.autoSaved) {
            campaignUiTimer = 0;
            setCampaignTick((t) => t + 1);
          }
        }
      }

      // Battlefield / Title demo 3D simulation
      const sim = simRef.current;
      const r3d = renderer3dRef.current;
      const shouldRunTitle3d = false;
      if (sim && r3d && (shouldRunTitle3d || curScreen === 'battle')) {
        // Camera keyboard pan & optional edge scrolling in active battle
        let cameraMoved = false;
        if (curScreen === 'battle' && !pauseMenuOpenRef.current) {
          const prevX = r3d.targetX;
          const prevZ = r3d.targetZ;
          const panSpd = Math.max(580, r3d.distance * 0.85) * gameSettingsRef.current.cameraPanSpeed * rawDt;
          let rDelta = 0;
          let fDelta = 0;
          if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) fDelta += panSpd;
          if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) fDelta -= panSpd;
          if (keysRef.current.has('ArrowLeft') || keysRef.current.has('KeyA')) rDelta -= panSpd;
          if (keysRef.current.has('ArrowRight') || keysRef.current.has('KeyD')) rDelta += panSpd;
          if (
            gameSettingsRef.current.edgeScrolling &&
            mousePosRef.current.inside &&
            !dragRef.current?.active &&
            !rightDragRef.current?.active
          ) {
            const margin = 18;
            const mx = mousePosRef.current.x;
            const my = mousePosRef.current.y;
            if (mx <= margin) rDelta -= panSpd;
            else if (mx >= window.innerWidth - margin) rDelta += panSpd;
            if (my <= margin) fDelta += panSpd;
            else if (my >= window.innerHeight - margin) fDelta -= panSpd;
          }
          if (rDelta !== 0 || fDelta !== 0) {
            if (r3d.isKillCamActive()) r3d.cancelKillCam();
            if (r3d.isDirectorEnabled()) {
              r3d.setDirectorEnabled(false);
              pushHudSnapshot(sim);
            }
            r3d.panByScreenAxes(rDelta, fDelta);
          }
          cameraMoved = r3d.targetX !== prevX || r3d.targetZ !== prevZ;
        }

        // Slow cinematic 3D orbit drift on title screen
        if (curScreen === 'title') {
          r3d.setCameraPose(
            WORLD_W / 2 - 240 + Math.sin(now * 0.00018) * 140,
            WORLD_H / 2 + Math.cos(now * 0.00014) * 70,
            1280,
            0.66,
            -0.35 + Math.sin(now * 0.0001) * 0.45
          );
          let nonFighterCount = 0;
          for (let i = 0; i < sim.ships.length; i++) {
            if (!UNITS[sim.ships[i].unitId].isStarfighter) {
              if (++nonFighterCount >= 5) break;
            }
          }
          if (nonFighterCount < 5) {
            initDemoBattle(sim.playerFaction);
          }
        }

        const killCamActive = curScreen === 'battle' && r3d.isKillCamActive();
        const directorActive = curScreen === 'battle' && r3d.isDirectorEnabled();
        const simDt = rawDt * (killCamActive ? r3d.getKillCamTimeScale() : 1);
        if (curScreen === 'battle') {
          tacticalAIRef.current.update(sim, simDt);
        }
        sim.step(simDt);

        const shouldDraw =
          curScreen === 'title' ||
          !sim.paused ||
          killCamActive ||
          directorActive ||
          dirtyRef.current ||
          cameraMoved ||
          Boolean(dragRef.current?.active) ||
          Boolean(rightDragRef.current?.active);

        if (shouldDraw) {
          const wasDirty = dirtyRef.current;
          dirtyRef.current = false;
          const drag = dragRef.current?.active
            ? { x1: dragRef.current.x1, y1: dragRef.current.y1, x2: dragRef.current.x2, y2: dragRef.current.y2 }
            : null;
          r3d.render(sim, rawDt, drag);
          drew3d = true;

          // Minimap render in battle (~15 Hz desktop, ~8 Hz mobile; immediate on camera move or dirty jump)
          const mobileDevice = isMobileDevice();
          if (curScreen === 'battle' && minimapRef.current && minimapRendererRef.current) {
            minimapTimer += rawDt;
            const minimapInterval = sim.radarPulses.length > 0 ? 0.045 : mobileDevice ? 0.12 : 0.065;
            if (cameraMoved || wasDirty || minimapTimer >= minimapInterval) {
              minimapTimer = 0;
              const mctx = minimapRef.current.getContext('2d');
              if (mctx) {
                const vp = r3d.getMinimapViewport();
                const approxZoom = (minimapRef.current.width > 0 ? window.innerWidth / Math.max(1, vp.vw) : 0.72);
                minimapRendererRef.current.renderMinimap(
                  mctx,
                  minimapRef.current.width,
                  minimapRef.current.height,
                  sim,
                  { x: vp.cx, y: vp.cy, zoom: approxZoom },
                  window.innerWidth,
                  window.innerHeight
                );
              }
            }
          }
        }

        // Throttled HUD snapshot push (~7 Hz desktop, ~4.5 Hz mobile)
        if (curScreen === 'battle') {
          hudTimer += rawDt;
          const hudInterval = isMobileDevice() ? 0.22 : 0.14;
          if (hudTimer >= hudInterval) {
            hudTimer = 0;
            pushHudSnapshot(sim);

            // Contextual battle comms & enemy taunts
            const bt = battleTrackerRef.current;
            if (bt.simId !== sim) {
              seedBattleTracker(sim);
            } else if (!sim.winner) {
              const curCapitals = new Map<number, { faction: FactionId; name: string }>();
              let pHp = 0;
              let eHp = 0;
              let baseHpRatio = 1;
              for (const s of sim.ships) {
                if (s.dyingTimer > 0) continue;
                const def = UNITS[s.unitId];
                if (!def) continue;
                if (def.shipClass === 'capital') {
                  curCapitals.set(s.id, { faction: s.faction, name: def.name });
                }
                if (def.shipClass === 'base' && s.faction === sim.playerFaction) {
                  baseHpRatio = (s.hull + s.armor + s.shield) / Math.max(1, s.maxHull + s.maxArmor + s.maxShield);
                } else if (!def.isStarfighter && def.shipClass !== 'base') {
                  const hp = s.hull + s.armor + s.shield;
                  if (s.faction === sim.playerFaction) pHp += hp;
                  else eHp += hp;
                }
              }

              // Capital ship destruction reactions
              for (const [id, info] of bt.aliveCapitals.entries()) {
                if (!curCapitals.has(id)) {
                  if (info.faction === sim.playerFaction) {
                    emitComms('player_capital_destroyed', sim.playerFaction, { unit: info.name }, sim.enemyFaction);
                  } else {
                    emitComms('enemy_capital_destroyed', sim.playerFaction, { unit: info.name }, sim.enemyFaction);
                  }
                }
              }
              bt.aliveCapitals = curCapitals;

              // Base critical warning
              if (!bt.baseCriticalSent && baseHpRatio < 0.4) {
                bt.baseCriticalSent = true;
                emitComms('base_critical', sim.playerFaction, undefined, sim.enemyFaction);
              }

              // Enemy taunts early in battle + periodically thereafter
              if (sim.elapsed >= bt.nextTauntAtElapsed) {
                bt.firstTauntSent = true;
                bt.nextTauntAtElapsed = sim.elapsed + 24 + Math.random() * 14;
                emitComms('enemy_taunt', sim.playerFaction, undefined, sim.enemyFaction);
              }

              // Contextual battle morale chatter from pilots / soldiers
              if (sim.elapsed > 11) {
                const pRatio = pHp / bt.initPlayerHp;
                const eRatio = eHp / bt.initEnemyHp;
                if (pRatio < 0.72 || pRatio < eRatio * 0.72) {
                  emitComms('player_heavy_losses', sim.playerFaction, undefined, sim.enemyFaction);
                } else if (eRatio < 0.68 || pRatio > eRatio * 1.32) {
                  emitComms('player_winning', sim.playerFaction, undefined, sim.enemyFaction);
                }
              }
            }

            if (sim.winner) {
              if (!bt.winnerSent) {
                bt.winnerSent = true;
                emitComms(
                  sim.winner === sim.playerFaction ? 'battle_victory' : 'battle_defeat',
                  sim.playerFaction,
                  undefined,
                  sim.enemyFaction,
                );
              }
              setBattleOver(true);
              syncBodyState('battle', false, true);
            }
          }
        }
      }

      scheduleNext(drew3d);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [emitComms, initDemoBattle, launchCampaignBattle, pushHudSnapshot, seedBattleTracker, syncBodyState]);

  // Global keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        Boolean(target) &&
        (target!.tagName === 'INPUT' ||
          target!.tagName === 'TEXTAREA' ||
          target!.tagName === 'SELECT' ||
          target!.isContentEditable);
      if (isTextInput && e.code !== 'Escape') return;
      keysRef.current.add(e.code);

      if (e.code === 'F3') {
        if (!devModeEnabledRef.current) return;
        e.preventDefault();
        setShowTelemetry((v) => !v);
        return;
      }

      if (e.code === 'Escape') {
        if (pauseMenuOpenRef.current) {
          // PauseMenuModal capture listener handles SoundtrackIntensityModal -> EconomyDebugPanel -> onClose
          return;
        }
        if (screenRef.current === 'galaxy') {
          if (battlePrepSectorIdRef.current || campaignRef.current?.winner) {
            // BattlePrepModal or Campaign GameOverModal owns the screen — do not stack Pause Menu.
            return;
          }
          // GalaxyView capture listener handles modals, targeting, and Planet/Fleet deselection first.
          // If Escape reached here, nothing was open to dismiss — open Pause Menu.
          e.preventDefault();
          setPauseMenuTab('menu');
          setPauseMenuOpen(true);
          return;
        }
      }

      if (screenRef.current !== 'battle') return;
      const sim = simRef.current;
      if (!sim) return;

      if (e.code === 'Space') {
        if (pauseMenuOpenRef.current) return;
        e.preventDefault();
        sim.paused = !sim.paused;
        dirtyRef.current = true;
        pushHudSnapshot(sim);
        syncBodyState('battle', sim.paused, Boolean(sim.winner));
      } else if (e.code === 'KeyF') {
        // Select all player units currently visible on screen
        if (renderer3dRef.current) {
          const ids = renderer3dRef.current.getOnScreenShipIds(sim.ships, sim.playerFaction);
          sim.selectUnitsByIds(new Set(ids));
          dirtyRef.current = true;
          pushHudSnapshot(sim);
        }
      } else if (e.code === 'KeyG') {
        // Select all player units across the battlefield
        sim.selectAllPlayerUnits();
        dirtyRef.current = true;
        pushHudSnapshot(sim);
      } else if (e.code === 'KeyK') {
        if (renderer3dRef.current) {
          const next = !renderer3dRef.current.isKillCamEnabled();
          renderer3dRef.current.setKillCamEnabled(next);
          setKillCamEnabled(next);
          dirtyRef.current = true;
          pushHudSnapshot(sim);
        }
      } else if (
        !pauseMenuOpenRef.current &&
        (e.code === 'KeyW' ||
          e.code === 'KeyA' ||
          e.code === 'KeyS' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight')
      ) {
        if (renderer3dRef.current) {
          let changed = false;
          if (renderer3dRef.current.isKillCamActive()) {
            renderer3dRef.current.cancelKillCam();
            changed = true;
          }
          if (renderer3dRef.current.isDirectorEnabled()) {
            renderer3dRef.current.setDirectorEnabled(false);
            changed = true;
          }
          if (changed) {
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }
        }
      } else if (e.code === 'KeyC') {
        if (renderer3dRef.current && !pauseMenuOpenRef.current) {
          const next = !renderer3dRef.current.isDirectorEnabled();
          renderer3dRef.current.setDirectorEnabled(next);
          if (next) setIsTopDown(false);
          dirtyRef.current = true;
          pushHudSnapshot(sim);
        }
      } else if (e.code === 'KeyT') {
        const order: SubsystemTargetPriority[] = ['balanced', 'engines', 'shields', 'weapons'];
        const cur = sim.getActiveTargetPriority();
        const next = order[(order.indexOf(cur) + 1) % order.length];
        sim.setTargetPriority(next);
        dirtyRef.current = true;
        pushHudSnapshot(sim);
      } else if (e.code === 'Escape') {
        if (sim.winner) return;
        if (formationMenuOpenRef.current) {
          setFormationMenuOpen(false);
          return;
        }
        if (renderer3dRef.current?.isKillCamActive()) {
          renderer3dRef.current.cancelKillCam();
          dirtyRef.current = true;
          pushHudSnapshot(sim);
          return;
        }
        if (activeOrderModeRef.current) {
          setActiveOrderMode(null);
          return;
        }
        if (sim.getSelectedShips().length > 0) {
          sim.deselectAll();
          dirtyRef.current = true;
          pushHudSnapshot(sim);
          return;
        }
        setPauseMenuTab('menu');
        setPauseMenuOpen(true);
      } else if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num === 0) {
          setFormationMenuOpen((v) => !v);
          return;
        }
        if (num >= 1 && num <= 9) {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            sim.saveControlGroup(num);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          } else if (e.shiftKey) {
            e.preventDefault();
            sim.recallControlGroup(num);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          } else {
            // 1-9 tactical commands (keeps WASD strictly for camera panning)
            if (num === 1) {
              if (sim.getSelectedShips().length > 0) setActiveOrderMode('move');
            } else if (num === 2) {
              if (sim.getSelectedShips().length > 0) setActiveOrderMode('attack');
            } else if (num === 3) {
              const sel = sim.getSelectedShips();
              if (sel.length > 0) {
                const avgX = sel.reduce((a, s) => a + s.x, 0) / sel.length;
                const avgY = sel.reduce((a, s) => a + s.y, 0) / sel.length;
                sim.issueOrder('defend', avgX, avgY);
                setActiveOrderMode(null);
              }
            } else if (num === 4) {
              if (sim.getSelectedShips().length > 0) setActiveOrderMode('escort');
            } else if (num === 5) {
              const base = sim.ships.find((s) => s.faction === sim.playerFaction && UNITS[s.unitId].shipClass === 'base');
              sim.issueOrder('retreat', base?.x ?? 260, base?.y ?? WORLD_H / 2);
              setActiveOrderMode(null);
            } else if (num === 6) {
              for (const s of sim.getSelectedShips()) {
                if (s.hangars.length === 0) continue;
                if (s.fightersRecalled) sim.launchAllWings(s);
                else sim.recallAllWings(s);
              }
            } else if (num === 7) {
              const sel = sim.getSelectedShips();
              sim.setFormation('line_of_battle', sel.length > 0 ? sel : undefined);
            } else if (num === 8) {
              const sel = sim.getSelectedShips();
              sim.setFormation('wedge', sel.length > 0 ? sel : undefined);
            } else if (num === 9) {
              const sel = sim.getSelectedShips();
              sim.setFormation('screen', sel.length > 0 ? sel : undefined);
            }
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const clearHeld = () => {
      keysRef.current.clear();
      dragRef.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, [pushHudSnapshot, startCampaign, syncBodyState]);

  // 3D Viewport pointer handlers (Left-drag select; Right-drag rotates camera; Quick right-click orders!)
  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (screen !== 'battle') return;
    audio.unlock();
    const sim = simRef.current;
    if (!sim) return;

    const world = screenToWorld(e.clientX, e.clientY);

    if (e.button === 0) {
      if (activeOrderMode === 'attack' || activeOrderMode === 'escort' || activeOrderMode === 'move') {
        const target = sim.ships.find(
          (s) => s.dyingTimer <= 0 && Math.hypot(s.x - world.x, s.y - world.y) <= UNITS[s.unitId].radius + 18
        );
        if (activeOrderMode === 'attack' && target && target.faction !== sim.playerFaction) {
          sim.issueOrder('attack', target.x, target.y, target.id);
        } else if (activeOrderMode === 'escort' && target && target.faction === sim.playerFaction) {
          sim.issueOrder('escort', target.x, target.y, target.id);
        } else {
          sim.issueOrder(activeOrderMode === 'attack' ? 'attack' : 'move', world.x, world.y);
        }
        setActiveOrderMode(null);
        dirtyRef.current = true;
        return;
      }

      dragRef.current = {
        active: true,
        x1: e.clientX,
        y1: e.clientY,
        x2: e.clientX,
        y2: e.clientY,
      };
    } else if (e.button === 2) {
      rightDragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    }
  };

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    mousePosRef.current = { x: e.clientX, y: e.clientY, inside: true };
    if (dragRef.current?.active) {
      dragRef.current.x2 = e.clientX;
      dragRef.current.y2 = e.clientY;
    }
    if (rightDragRef.current?.active && renderer3dRef.current) {
      const rd = rightDragRef.current;
      const dx = e.clientX - rd.lastX;
      const dy = e.clientY - rd.lastY;
      rd.lastX = e.clientX;
      rd.lastY = e.clientY;
      if (Math.hypot(e.clientX - rd.startX, e.clientY - rd.startY) > 6) {
        rd.moved = true;
        const gs = gameSettingsRef.current;
        const ox = gs.invertOrbitX ? -1 : 1;
        const oy = gs.invertOrbitY ? -1 : 1;
        const sens = gs.cameraOrbitSensitivity;
        renderer3dRef.current.cancelKillCam();
        if (renderer3dRef.current.isDirectorEnabled()) {
          renderer3dRef.current.setDirectorEnabled(false);
          if (simRef.current) pushHudSnapshot(simRef.current);
        }
        renderer3dRef.current.rotateBy(dx * 0.006 * sens * ox, dy * 0.005 * sens * oy);
        setIsTopDown(false);
        dirtyRef.current = true;
      }
    }
  };

  const handleViewportMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (screen !== 'battle') return;
    const sim = simRef.current;

    if (e.button === 2 && rightDragRef.current?.active) {
      const rd = rightDragRef.current;
      rightDragRef.current = null;
      if (!rd.moved && sim) {
        const world = screenToWorld(e.clientX, e.clientY);
        const target = sim.ships.find(
          (s) =>
            s.dyingTimer <= 0 &&
            (s.detected || sim.revealAll) &&
            Math.hypot(s.x - world.x, s.y - world.y) <= UNITS[s.unitId].radius + 18
        );
        if (target && target.faction !== sim.playerFaction) {
          sim.issueOrder('attack', target.x, target.y, target.id);
        } else {
          sim.issueOrder('move', world.x, world.y);
        }
        setActiveOrderMode(null);
        dirtyRef.current = true;
      }
      return;
    }

    if (!dragRef.current?.active || !sim) return;
    const d = dragRef.current;
    dragRef.current = null;

    const dist = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    if (dist < 6) {
      const w = screenToWorld(e.clientX, e.clientY);
      sim.selectAtPoint(w.x, w.y, e.shiftKey);
    } else {
      const p1 = screenToWorld(d.x1, d.y1);
      const p2 = screenToWorld(d.x2, d.y2);
      sim.selectInRect(p1.x, p1.y, p2.x, p2.y, e.shiftKey);
    }
    dirtyRef.current = true;
    pushHudSnapshot(sim);
  };

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (screen !== 'battle' || !renderer3dRef.current) return;
    renderer3dRef.current.cancelKillCam();
    if (renderer3dRef.current.isDirectorEnabled()) {
      renderer3dRef.current.setDirectorEnabled(false);
      if (simRef.current) pushHudSnapshot(simRef.current);
    }
    const norm = Math.max(0.45, Math.min(2.4, Math.abs(e.deltaY) / 100));
    const step = 0.22 * scrollSensitivity * norm;
    const zoomOut = gameSettingsRef.current.invertZoom ? e.deltaY < 0 : e.deltaY > 0;
    const factor = zoomOut ? 1 + step : 1 / (1 + step);
    renderer3dRef.current.zoomBy(factor);
    dirtyRef.current = true;
  };

  // Multi-touch viewport controls: 1-finger tap selects or confirms order; 1-finger drag pans or marquee-selects; 2-finger pinch zooms & orbits.
  const handleViewportTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (screen !== 'battle') return;
    audio.unlock();
    const tg = touchGestureRef.current;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      tg.mode = 'single';
      tg.startX = t.clientX;
      tg.startY = t.clientY;
      tg.lastX = t.clientX;
      tg.lastY = t.clientY;
      tg.moved = false;
      if (!activeOrderModeRef.current && battleTouchModeRef.current === 'select') {
        dragRef.current = {
          active: true,
          x1: t.clientX,
          y1: t.clientY,
          x2: t.clientX,
          y2: t.clientY,
        };
      }
    } else if (e.touches.length >= 2) {
      dragRef.current = null;
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      tg.mode = 'pinch';
      tg.moved = true;
      tg.prevDist = Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      tg.prevMidX = (t0.clientX + t1.clientX) * 0.5;
      tg.prevMidY = (t0.clientY + t1.clientY) * 0.5;
    }
  };

  const handleViewportTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (screen !== 'battle') return;
    const tg = touchGestureRef.current;
    const r3d = renderer3dRef.current;
    if (!r3d) return;

    if (e.touches.length === 1 && tg.mode === 'single') {
      const t = e.touches[0];
      const dx = t.clientX - tg.lastX;
      const dy = t.clientY - tg.lastY;
      tg.lastX = t.clientX;
      tg.lastY = t.clientY;
      if (Math.hypot(t.clientX - tg.startX, t.clientY - tg.startY) > 10) {
        tg.moved = true;
      }
      if (dragRef.current?.active && battleTouchModeRef.current === 'select' && !activeOrderModeRef.current) {
        dragRef.current.x2 = t.clientX;
        dragRef.current.y2 = t.clientY;
        dirtyRef.current = true;
      } else if (tg.moved) {
        r3d.cancelKillCam();
        if (r3d.isDirectorEnabled()) {
          r3d.setDirectorEnabled(false);
          if (simRef.current) pushHudSnapshot(simRef.current);
        }
        const panScale = Math.max(0.7, r3d.distance / Math.max(420, window.innerHeight)) * gameSettingsRef.current.cameraPanSpeed;
        r3d.panByScreenAxes(-dx * panScale, dy * panScale);
        dirtyRef.current = true;
      }
    } else if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;

      if (tg.mode !== 'pinch') {
        tg.mode = 'pinch';
        tg.prevDist = dist;
        tg.prevMidX = midX;
        tg.prevMidY = midY;
        dragRef.current = null;
        return;
      }

      r3d.cancelKillCam();
      if (r3d.isDirectorEnabled()) {
        r3d.setDirectorEnabled(false);
        if (simRef.current) pushHudSnapshot(simRef.current);
      }
      const zoomRatio = tg.prevDist / dist;
      if (Number.isFinite(zoomRatio) && Math.abs(zoomRatio - 1) > 0.002) {
        r3d.zoomBy(Math.max(0.82, Math.min(1.22, zoomRatio)));
      }
      const mdx = midX - tg.prevMidX;
      const mdy = midY - tg.prevMidY;
      if (Math.hypot(mdx, mdy) > 1.2) {
        const gs = gameSettingsRef.current;
        const ox = gs.invertOrbitX ? -1 : 1;
        const oy = gs.invertOrbitY ? -1 : 1;
        const sens = gs.cameraOrbitSensitivity;
        r3d.rotateBy(mdx * 0.0055 * sens * ox, mdy * 0.0045 * sens * oy);
        setIsTopDown(false);
      }
      tg.prevDist = dist;
      tg.prevMidX = midX;
      tg.prevMidY = midY;
      tg.moved = true;
      dirtyRef.current = true;
    }
  };

  const handleViewportTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (screen !== 'battle') return;
    const sim = simRef.current;
    const tg = touchGestureRef.current;

    if (e.touches.length > 0) {
      if (e.touches.length === 1 && tg.mode === 'pinch') {
        // Released one finger after pinch — keep mode 'none' until final lift so we don't fire an accidental tap/pan jump
        tg.mode = 'none';
      }
      return;
    }

    const d = dragRef.current;
    dragRef.current = null;

    if (tg.mode === 'single' && sim) {
      if (d?.active && battleTouchModeRef.current === 'select' && tg.moved && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) >= 14) {
        const p1 = screenToWorld(d.x1, d.y1);
        const p2 = screenToWorld(d.x2, d.y2);
        sim.selectInRect(p1.x, p1.y, p2.x, p2.y, false);
        dirtyRef.current = true;
        pushHudSnapshot(sim);
      } else if (!tg.moved) {
        const world = screenToWorld(tg.startX, tg.startY);
        const curOrder = activeOrderModeRef.current;
        if (curOrder === 'attack' || curOrder === 'escort' || curOrder === 'move') {
          const target = sim.ships.find(
            (s) => s.dyingTimer <= 0 && Math.hypot(s.x - world.x, s.y - world.y) <= UNITS[s.unitId].radius + 26
          );
          if (curOrder === 'attack' && target && target.faction !== sim.playerFaction) {
            sim.issueOrder('attack', target.x, target.y, target.id);
          } else if (curOrder === 'escort' && target && target.faction === sim.playerFaction) {
            sim.issueOrder('escort', target.x, target.y, target.id);
          } else {
            sim.issueOrder(curOrder === 'attack' ? 'attack' : 'move', world.x, world.y);
          }
          setActiveOrderMode(null);
          dirtyRef.current = true;
          pushHudSnapshot(sim);
        } else {
          sim.selectAtPoint(world.x, world.y, false);
          dirtyRef.current = true;
          pushHudSnapshot(sim);
        }
      }
    }

    tg.mode = 'none';
    tg.moved = false;
  };

  const handleViewportTouchCancel = () => {
    dragRef.current = null;
    touchGestureRef.current.mode = 'none';
    touchGestureRef.current.moved = false;
  };

  const handleMinimapInteract = (nx: number, ny: number, isRightClick: boolean) => {
    const ww = simRef.current?.worldW || WORLD_W;
    const wh = simRef.current?.worldH || WORLD_H;
    const wx = nx * ww;
    const wy = ny * wh;
    if (isRightClick && simRef.current) {
      simRef.current.issueOrder('move', wx, wy);
    } else if (renderer3dRef.current) {
      if (renderer3dRef.current.isDirectorEnabled()) {
        renderer3dRef.current.setDirectorEnabled(false);
        if (simRef.current) pushHudSnapshot(simRef.current);
      }
      renderer3dRef.current.setCameraPose(wx, wy);
    }
    dirtyRef.current = true;
  };

  const handleSpawnUnit = (unitId: string, spawnFaction: FactionId) => {
    const sim = simRef.current;
    if (!sim) return;
    const offset = spawnFaction === sim.playerFaction ? -140 : 140;
    const cx = renderer3dRef.current?.targetX ?? WORLD_W / 2;
    const cz = renderer3dRef.current?.targetZ ?? WORLD_H / 2;
    const sx = Math.max(100, Math.min(WORLD_W - 100, cx + offset + (Math.random() - 0.5) * 90));
    const sy = Math.max(100, Math.min(WORLD_H - 100, cz + (Math.random() - 0.5) * 90));
    sim.spawnShip(unitId, spawnFaction, sx, sy, spawnFaction === sim.playerFaction ? 0 : Math.PI);
    dirtyRef.current = true;
    pushHudSnapshot(sim);
  };

  const handleExitBattle = () => {
    const sim = simRef.current;
    const c = campaignRef.current;
    const campaignSectorId = campaignBattleContextRef.current?.sectorId ?? sim?.sectorId ?? null;
    campaignBattleContextRef.current = null;
    setBattlePrepSectorId(null);
    setPauseMenuOpen(false);
    if (campaignSectorId && c) {
      // Retreating mid-battle returns to exact galaxy map & camera state
      c.pendingBattleSectorId = null;
      c.pendingBattleKind = null;
      c.pendingBattleFleetIds = null;
      c.pendingBattleEnemyFaction = null;
      c.pendingBattleName = null;
      c.pendingBattleAiBattleId = null;
      saveCampaignToStorage(c);
      runSceneTransition('Erebus Star System', 'galaxy', () => {
        syncBodyState('galaxy', false, false);
        setCampaignTick((t) => t + 1);
      });
    } else {
      runSceneTransition('Main Menu', 'title', () => {
        syncBodyState('title', false, false);
        initDemoBattle(faction);
      });
    }
  };

  const handleBattleEndPrimary = () => {
    const sim = simRef.current;
    const c = campaignRef.current;
    const campaignSectorId = campaignBattleContextRef.current?.sectorId ?? sim?.sectorId ?? null;
    if (campaignSectorId && c && sim) {
      const summary = sim.getSummary();
      if (summary) {
        applyBattleResultToCampaign(c, campaignSectorId, summary);
      }
      campaignBattleContextRef.current = null;
      setBattlePrepSectorId(null);
      setBattleOver(false);
      setHasSave(true);
      setCampaignWinner(c.winner);
      const emitOutcome = () => {
        syncBodyState('galaxy', false, Boolean(c.winner));
        setCampaignTick((t) => t + 1);
        if (summary && summary.winner === c.playerFaction) {
          emitComms('sector_captured', c.playerFaction, {
            planet: SECTOR_BY_ID[campaignSectorId]?.name ?? sim.sectorName,
          });
        } else if (summary) {
          emitComms('enemy_campaign_taunt', c.playerFaction, undefined, sim.enemyFaction);
        }
      };
      if (screen === 'galaxy') {
        emitOutcome();
      } else {
        runSceneTransition('Erebus Star System', 'galaxy', emitOutcome);
      }
    } else {
      campaignBattleContextRef.current = null;
      startSkirmish(faction, difficulty, lastSkirmishConfigRef.current ?? undefined);
    }
  };

  const simSummary = battleOver ? simRef.current?.getSummary() : null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06090f]">
      {/* Isolated 3D Battlefield Viewport */}
      <div
        ref={battleMountRef}
        className="fixed inset-0 w-full h-full block touch-none"
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleViewportMouseMove}
        onMouseUp={handleViewportMouseUp}
        onMouseLeave={() => {
          mousePosRef.current.inside = false;
        }}
        onTouchStart={handleViewportTouchStart}
        onTouchMove={handleViewportTouchMove}
        onTouchEnd={handleViewportTouchEnd}
        onTouchCancel={handleViewportTouchCancel}
        onWheel={handleViewportWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Title Screen */}
      {screen === 'title' && (
        <TitleScreen
          faction={faction}
          difficulty={difficulty}
          hasSave={hasSave}
          saveSlots={saveSlots}
          activeSlot={activeSlot}
          settingsOpen={pauseMenuOpen}
          devModeEnabled={devModeEnabled}
          onSubmenuActiveChange={(active) => {
            titleSubmenuOpenRef.current = active;
          }}
          onFactionChange={(f) => {
            setFaction(f);
            if (!titleSubmenuOpenRef.current) {
              initDemoBattle(f);
            }
          }}
          onDifficultyChange={setDifficulty}
          onStartSkirmish={(f, d, config) => startSkirmish(f, d, config)}
          onStartCampaign={(f, d, slot) => startCampaign(undefined, f, d, slot)}
          onContinueCampaign={(slot) => {
            const loaded = loadCampaignFromStorage(slot);
            if (loaded) startCampaign(loaded, undefined, undefined, getActiveCampaignSlot());
          }}
          onDeleteCampaignSlot={(slot) => {
            clearCampaignSave(slot);
            refreshSaveSlots();
          }}
          onOpenGallery={() => {
            setPrevScreenBeforeCodex('title');
            setGalleryInitialFilter('all');
            setGalleryInitialUnitId(undefined);
            runSceneTransition('Naval Hull Gallery', 'gallery', () => {});
          }}
          onOpenCodex={() => {
            setPrevScreenBeforeCodex('title');
            setGalleryInitialFilter('all');
            setGalleryInitialUnitId(undefined);
            setCodexInitialTab('overview');
            runSceneTransition('Galactic Codex', 'codex', () => {});
          }}
          onOpenAdmirals={() => {
            setPrevScreenBeforeCodex('title');
            runSceneTransition('Admirals Directory', 'admirals', () => {});
          }}
          onOpenSettings={() => {
            setPauseMenuTab('settings');
            setPauseMenuOpen(true);
          }}
        />
      )}

      {/* Optional user-enabled FPS counter badge (OFF by default) */}
      {gameSettings.showFpsCounter && (
        <div
          data-testid="user-fps-counter"
          className="fixed top-2 right-2 z-40 pointer-events-none px-2 py-0.5 rounded border border-slate-700/70 bg-[#060a14]/85 text-[10px] font-mono-hud text-emerald-300 tabular-nums"
        >
          {Math.round(fps)} FPS
        </div>
      )}

      {/* Galaxy Strategic Campaign Map */}
      {screen === 'galaxy' && campaignRef.current && (
        <GalaxyView
          campaign={campaignRef.current}
          paused={campaignPaused}
          battlePrepOpen={Boolean(battlePrepSectorId)}
          commsMessage={commsMessage}
          commsEnabled={commsEnabled}
          sensorsEnabled={sensorsEnabled}
          onDismissComms={dismissComms}
          onTogglePause={() => setCampaignPaused((p) => !p)}
          onSetSpeed={(spd) => {
            if (campaignRef.current) {
              campaignRef.current.speed = spd;
              setCampaignPaused(false);
              setCampaignTick((t) => t + 1);
            }
          }}
          onOpenPauseMenu={() => {
            setPauseMenuTab('menu');
            setPauseMenuOpen(true);
          }}
          onOpenCodex={() => {
            setPrevScreenBeforeCodex('galaxy');
            setGalleryInitialFilter('all');
            setGalleryInitialUnitId(undefined);
            setCodexInitialTab(campaignRef.current?.playerFaction ?? 'overview');
            runSceneTransition('Galactic Codex', 'codex', () => {});
          }}
          onLaunchBattle={launchCampaignBattle}
          onCampaignChange={() => setCampaignTick((t) => t + 1)}
          onMapShadersReady={(compile) => {
            galaxyPrecompileRef.current = compile;
          }}
        />
      )}

      {/* Galactic Conquest Battle Prep Overview */}
      {screen === 'galaxy' && campaignRef.current && battlePrepSectorId && (
        <BattlePrepModal
          campaign={campaignRef.current}
          sectorId={battlePrepSectorId}
          onEnterBattle={() => {
            const targetSector = battlePrepSectorId;
            setBattlePrepSectorId(null);
            launchCampaignBattle(targetSector);
          }}
          onAutoResolve={() => {
            const targetSector = battlePrepSectorId;
            const c = campaignRef.current;
            if (!c) return;
            if (c.pendingBattleKind === 'three_way') return;
            const isDeepSpace = c.pendingBattleKind === 'deep_space' && Boolean(c.pendingBattleFleetIds);
            const sim = isDeepSpace && c.pendingBattleFleetIds
              ? buildDeepSpaceBattle(
                  c,
                  c.pendingBattleFleetIds[0],
                  c.pendingBattleFleetIds[1],
                  c.pendingBattleName ?? 'Deep Space Intercept',
                )
              : buildBattleForSector(c, targetSector, gameSettingsRef.current.battleSize);
            const win = sim.autoResolve();
            if (!win) return;
            campaignBattleContextRef.current = { sectorId: targetSector };
            simRef.current = sim;
            setBattlePrepSectorId(null);
            setBattleOver(true);
            syncBodyState('galaxy', false, true);
          }}
          onWithdraw={() => {
            const c = campaignRef.current;
            if (c) {
              const secId = c.pendingBattleSectorId;
              const isDeepSpace = c.pendingBattleKind === 'deep_space' && Boolean(c.pendingBattleFleetIds);
              const pFleet = isDeepSpace && c.pendingBattleFleetIds
                ? c.fleets.find((f) => f.id === c.pendingBattleFleetIds![0])
                : c.fleets.find((f) => f.faction === c.playerFaction && f.sectorId === secId && !f.movingToSectorId && !f.delegated);
              if (pFleet) {
                if (pFleet.movingToSectorId) {
                  pFleet.movingToSectorId = null;
                  pFleet.travelProgress = 0;
                  if (pFleet.originSectorId) pFleet.sectorId = pFleet.originSectorId;
                } else if (secId && c.sectors[secId]?.owner !== c.playerFaction) {
                  const fallback =
                    (pFleet.originSectorId && c.sectors[pFleet.originSectorId]?.owner === c.playerFaction
                      ? pFleet.originSectorId
                      : null) ??
                    SECTOR_BY_ID[secId]?.neighbors.find((nb) => c.sectors[nb]?.owner === c.playerFaction) ??
                    Object.keys(c.sectors).find((sid) => c.sectors[sid].owner === c.playerFaction);
                  if (fallback) {
                    pFleet.sectorId = fallback;
                    pFleet.originSectorId = fallback;
                  }
                }
              }
              c.pendingBattleSectorId = null;
              c.pendingBattleKind = null;
              c.pendingBattleFleetIds = null;
              c.pendingBattleEnemyFaction = null;
              c.pendingBattleName = null;
              c.pendingBattleAiBattleId = null;
              saveCampaignToStorage(c);
            }
            setBattlePrepSectorId(null);
            setCampaignTick((t) => t + 1);
          }}
        />
      )}

      {/* Active Tactical Battle HUD */}
      {screen === 'battle' && (
        <div
          className="fixed inset-0 z-10 pointer-events-none"
          style={gameSettings.hudScale !== 1 ? { zoom: gameSettings.hudScale } : undefined}
        >
        <BattleHUD
          snap={hudSnap}
          playerFaction={faction}
          commsMessage={commsMessage}
          commsEnabled={commsEnabled}
          onDismissComms={dismissComms}
          minimapRef={minimapRef}
          onMinimapInteract={handleMinimapInteract}
          onFocusPoint={(wx, wy) => {
            if (renderer3dRef.current?.isDirectorEnabled()) {
              renderer3dRef.current.setDirectorEnabled(false);
            }
            renderer3dRef.current?.setCameraPose(wx, wy);
            dirtyRef.current = true;
          }}
          onSetOrderMode={(m) => setActiveOrderMode((cur) => (cur === m ? null : m))}
          onQuickOrder={(o) => {
            const sim = simRef.current;
            if (!sim) return;
            if (o === 'retreat') {
              const base = sim.ships.find((s) => s.faction === sim.playerFaction && UNITS[s.unitId].shipClass === 'base');
              sim.issueOrder('retreat', base?.x ?? 260, base?.y ?? WORLD_H / 2);
            } else {
              const sel = sim.getSelectedShips();
              if (sel.length > 0) {
                const avgX = sel.reduce((a, s) => a + s.x, 0) / sel.length;
                const avgY = sel.reduce((a, s) => a + s.y, 0) / sel.length;
                sim.issueOrder(o, avgX, avgY);
              }
            }
            setActiveOrderMode(null);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onSetFormation={(fmt) => {
            const sim = simRef.current;
            if (!sim) return;
            const sel = sim.getSelectedShips();
            sim.setFormation(fmt, sel.length > 0 ? sel : undefined);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onSetFormationPreset={(params) => {
            const sim = simRef.current;
            if (!sim) return;
            const sel = sim.getSelectedShips();
            sim.setFormationPreset(params, sel.length > 0 ? sel : undefined);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onSetTargetPriority={(priority) => {
            const sim = simRef.current;
            if (!sim) return;
            sim.setTargetPriority(priority);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          formationMenuOpen={formationMenuOpen}
          onToggleFormationMenu={() => setFormationMenuOpen((v) => !v)}
          onCloseFormationMenu={() => setFormationMenuOpen(false)}
          onToggleFighters={() => {
            const sim = simRef.current;
            if (!sim) return;
            for (const s of sim.getSelectedShips()) {
              if (s.hangars.length === 0) continue;
              if (s.fightersRecalled) sim.launchAllWings(s);
              else sim.recallAllWings(s);
            }
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onToggleFighterRecon={() => {
            const sim = simRef.current;
            if (!sim) return;
            sim.toggleFighterRecon();
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onTogglePause={() => {
            if (!simRef.current) return;
            simRef.current.paused = !simRef.current.paused;
            dirtyRef.current = true;
            pushHudSnapshot(simRef.current);
            syncBodyState('battle', simRef.current.paused, Boolean(simRef.current.winner));
          }}
          onSetSpeed={(spd) => {
            if (!simRef.current) return;
            simRef.current.speed = spd;
            simRef.current.paused = false;
            dirtyRef.current = true;
            pushHudSnapshot(simRef.current);
            syncBodyState('battle', false, Boolean(simRef.current.winner));
          }}
          onCancelKillCam={() => {
            if (!renderer3dRef.current) return;
            renderer3dRef.current.cancelKillCam();
            dirtyRef.current = true;
            if (simRef.current) pushHudSnapshot(simRef.current);
          }}
          onAutoResolve={campaignRef.current ? () => {
            const sim = simRef.current;
            if (!sim) return;
            const win = sim.autoResolve();
            if (win) {
              setBattleOver(true);
              pushHudSnapshot(sim);
              syncBodyState('battle', false, true);
            }
          } : undefined}
          onRecallGroup={(n) => {
            if (!simRef.current) return;
            simRef.current.recallControlGroup(n);
            dirtyRef.current = true;
            pushHudSnapshot(simRef.current);
          }}
          onSummonReinforcement={(unitId) => {
            const sim = simRef.current;
            if (!sim) return;
            const res = sim.summonSkirmishReinforcement(sim.playerFaction, unitId);
            if (!res.error) {
              dirtyRef.current = true;
              pushHudSnapshot(sim);
            }
          }}
          onDelegateSelected={(admiralId) => {
            const sim = simRef.current;
            if (!sim) return;
            sim.delegateSelectedToAdmiral(admiralId);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onReclaimSelected={() => {
            const sim = simRef.current;
            if (!sim) return;
            sim.reclaimSelectedFromDelegation();
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          touchDragMode={battleTouchMode}
          onToggleTouchDragMode={() => setBattleTouchMode((m) => (m === 'pan' ? 'select' : 'pan'))}
          onSelectAllUnits={() => {
            const sim = simRef.current;
            if (!sim) return;
            sim.selectAllPlayerUnits();
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onSelectOnScreen={() => {
            const sim = simRef.current;
            const r3d = renderer3dRef.current;
            if (!sim || !r3d) return;
            const ids = r3d.getOnScreenShipIds(sim.ships, sim.playerFaction);
            sim.selectUnitsByIds(new Set(ids));
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onSelectUnitType={(unitId, shiftKey) => {
            const sim = simRef.current;
            if (!sim) return;
            sim.selectUnitTypeFromHud(unitId, shiftKey);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onSelectAdmiralForce={(admiralId, shiftKey, focusCamera) => {
            const sim = simRef.current;
            if (!sim) return;
            const res = sim.selectAdmiralTaskForce(admiralId, shiftKey);
            if (focusCamera && res.focusX !== undefined && res.focusY !== undefined) {
              if (renderer3dRef.current?.isDirectorEnabled()) {
                renderer3dRef.current.setDirectorEnabled(false);
              }
              renderer3dRef.current?.setCameraPose(res.focusX, res.focusY);
            }
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onDeselectAll={() => {
            const sim = simRef.current;
            if (!sim) return;
            sim.deselectAll();
            setActiveOrderMode(null);
            dirtyRef.current = true;
            pushHudSnapshot(sim);
          }}
          onToggleDirector={() => {
            const r3d = renderer3dRef.current;
            const sim = simRef.current;
            if (!r3d) return;
            const next = !r3d.isDirectorEnabled();
            r3d.setDirectorEnabled(next);
            if (next) setIsTopDown(false);
            dirtyRef.current = true;
            if (sim) pushHudSnapshot(sim);
          }}
          onSetDirectorMode={(mode: DirectorMode) => {
            const r3d = renderer3dRef.current;
            const sim = simRef.current;
            if (!r3d) return;
            r3d.setDirectorMode(mode);
            setIsTopDown(false);
            dirtyRef.current = true;
            if (sim) pushHudSnapshot(sim);
          }}
          onCycleDirectorNext={() => {
            const r3d = renderer3dRef.current;
            const sim = simRef.current;
            if (!r3d) return;
            r3d.cycleDirectorNext();
            setIsTopDown(false);
            dirtyRef.current = true;
            if (sim) pushHudSnapshot(sim);
          }}
          onOpenPauseMenu={() => {
            setPauseMenuTab('menu');
            setPauseMenuOpen(true);
          }}
        />
        </div>
      )}

      {/* Galactic Codex (Archives & Faction Dossiers) */}
      {screen === 'codex' && (
        <CodexScreen
          initialTab={codexInitialTab}
          devModeEnabled={devModeEnabled}
          onOpenGallery={(fac, unitId) => {
            setGalleryInitialFilter(fac ?? 'all');
            setGalleryInitialUnitId(unitId);
            setScreen('gallery');
            syncBodyState('gallery', false, false);
          }}
          onBack={() =>
            runSceneTransition(
              prevScreenBeforeCodex === 'galaxy' ? 'Erebus Star System' : 'Main Menu',
              prevScreenBeforeCodex,
              () => {
                syncBodyState(
                  prevScreenBeforeCodex,
                  prevScreenBeforeCodex === 'battle' ? Boolean(simRef.current?.paused) : false,
                  false,
                );
              },
            )
          }
        />
      )}

      {/* Standalone 3D Naval Hull Gallery */}
      {screen === 'gallery' && (
        <ShipGallery
          initialFilter={galleryInitialFilter}
          initialUnitId={galleryInitialUnitId}
          devModeEnabled={devModeEnabled}
          onOpenCodex={(fac) => {
            setCodexInitialTab(fac ?? 'overview');
            setScreen('codex');
            syncBodyState('codex', false, false);
          }}
          onBack={() =>
            runSceneTransition(
              prevScreenBeforeCodex === 'galaxy' ? 'Erebus Star System' : 'Main Menu',
              prevScreenBeforeCodex,
              () => {
                syncBodyState(
                  prevScreenBeforeCodex,
                  prevScreenBeforeCodex === 'battle' ? Boolean(simRef.current?.paused) : false,
                  false,
                );
              },
            )
          }
        />
      )}

      {/* Main Menu Admirals Directory */}
      {screen === 'admirals' && (
        <AdmiralsMenu
          devModeEnabled={devModeEnabled}
          onBack={() =>
            runSceneTransition('Main Menu', 'title', () => {
              syncBodyState('title', false, false);
            })
          }
        />
      )}

      {/* Real-progress Scene Loading Overlay */}
      <LoadingOverlay
        visible={loading.visible}
        progress={loading.progress}
        label={loading.label}
        phase={loading.phase}
        tipIndex={loading.tipIndex}
      />

      {/* Debug Telemetry & AI Plans Overlay (Dev Mode) */}
      <DebugOverlay
        visible={devModeEnabled && showTelemetry}
        fps={fps}
        memoryMb={memoryMb}
        activeScene={screen}
        sceneSwitches={sceneSwitches}
        strategicAI={screen === 'galaxy' || campaignRef.current ? strategicAIRef.current.getDebugInfo() : null}
        tacticalAI={screen === 'battle' ? tacticalAIRef.current.getDebugInfo() : null}
        align={screen === 'galaxy' ? 'left' : 'right'}
        onClose={() => setShowTelemetry(false)}
      />

      {/* Unified Pause Menu / Settings / Help / Dev Mode Modal */}
      <PauseMenuModal
        open={pauseMenuOpen}
        context={screen === 'battle' ? 'battle' : screen === 'galaxy' ? 'galaxy' : 'title'}
        initialTab={pauseMenuTab}
        onClose={() => setPauseMenuOpen(false)}
        returnLabel={
          screen === 'battle' && (campaignBattleContextRef.current || simRef.current?.sectorId)
            ? 'Retreat to Galaxy Map'
            : undefined
        }
        onReturnToTitle={
          screen === 'battle'
            ? handleExitBattle
            : screen === 'galaxy'
              ? () => {
                  setPauseMenuOpen(false);
                  runSceneTransition('Main Menu', 'title', () => {
                    syncBodyState('title', false, false);
                    initDemoBattle(faction);
                  });
                }
              : undefined
        }
        settings={{
          muted,
          onToggleMute: () => setMuted(audio.toggleMute()),
          graphicsPreset,
          onChangeGraphicsPreset: handleChangeGraphicsPreset,
          cameraMode: isTopDown ? 'topdown' : '3d',
          onToggleCameraMode:
            screen === 'battle'
              ? () => {
                  if (!renderer3dRef.current) return;
                  renderer3dRef.current.cancelKillCam();
                  renderer3dRef.current.setDirectorEnabled(false);
                  const next = renderer3dRef.current.toggleTopDown();
                  setIsTopDown(next);
                  dirtyRef.current = true;
                  if (simRef.current) pushHudSnapshot(simRef.current);
                }
              : undefined,
          killCamEnabled,
          onToggleKillCam:
            screen === 'battle'
              ? () => {
                  if (!renderer3dRef.current) return;
                  const next = !renderer3dRef.current.isKillCamEnabled();
                  renderer3dRef.current.setKillCamEnabled(next);
                  setKillCamEnabled(next);
                  try {
                    localStorage.setItem('erebus_kill_cam_v1', next ? '1' : '0');
                  } catch {
                    // ignore storage errors
                  }
                  dirtyRef.current = true;
                  if (simRef.current) pushHudSnapshot(simRef.current);
                }
              : undefined,
          commsEnabled,
          onToggleComms: toggleComms,
          sensorsEnabled,
          onToggleSensors: toggleSensors,
          devModeEnabled,
          onToggleDevMode: toggleDevMode,
          scrollSensitivity,
          onChangeScrollSensitivity: handleChangeScrollSensitivity,
        }}
        sim={screen === 'battle' ? simRef.current : null}
        playerFaction={faction}
        onForceRefresh={() => {
          dirtyRef.current = true;
          if (simRef.current) pushHudSnapshot(simRef.current);
        }}
        onSpawnUnit={handleSpawnUnit}
        onRechargeShields={() => {
          if (!simRef.current) return;
          for (const s of simRef.current.ships) {
            if (s.faction === simRef.current.playerFaction) s.shield = s.maxShield;
          }
          dirtyRef.current = true;
          pushHudSnapshot(simRef.current);
        }}
        onInstantBattleWin={() => {
          const sim = simRef.current;
          if (!sim) return;
          for (const s of sim.ships) {
            if (s.faction !== sim.playerFaction) {
              s.shield = 0;
              s.armor = 0;
              s.hull = 0;
              s.dyingTimer = 0.01;
            }
          }
          sim.winner = sim.playerFaction;
          setBattleOver(true);
          dirtyRef.current = true;
          pushHudSnapshot(sim);
          syncBodyState('battle', false, true);
        }}
        onTriggerKillCamReset={() => {
          renderer3dRef.current?.cancelKillCam();
          dirtyRef.current = true;
          if (simRef.current) pushHudSnapshot(simRef.current);
        }}
        debugOverlayOpen={showTelemetry}
        onToggleDebugOverlay={() => setShowTelemetry((v) => !v)}
        campaign={screen === 'galaxy' ? campaignRef.current : null}
        onGrantResources={() => {
          const c = campaignRef.current;
          if (!c) return;
          const pf = c.playerFaction;
          const caps = calculateFactionStorageCaps(c, pf);
          c.credits[pf] = Math.min(caps.creditCap, c.credits[pf] + 5000);
          c.alloys[pf] = Math.min(caps.alloyCap, c.alloys[pf] + 2000);
          setCampaignTick((t) => t + 1);
        }}
        onRevealAllFog={() => {
          const c = campaignRef.current;
          if (!c) return;
          const pf = c.playerFaction;
          for (const sec of Object.values(c.sectors)) {
            sec.exploredBy[pf] = true;
          }
          setCampaignTick((t) => t + 1);
        }}
        onForceSaveCampaign={() => {
          const c = campaignRef.current;
          if (!c) return;
          saveCampaignToStorage(c);
          refreshSaveSlots();
        }}
        onOpenSaveSlots={() => {
          refreshSaveSlots();
          setPauseMenuOpen(false);
          setSaveSlotsOpen(true);
        }}
      />

      {/* In-Game 3-Slot Save/Load Manager */}
      <SaveSlotsModal
        open={saveSlotsOpen && screen === 'galaxy'}
        mode="manage"
        slots={saveSlots}
        activeSlot={activeSlot}
        onClose={() => setSaveSlotsOpen(false)}
        onSaveSlot={(slot) => {
          const c = campaignRef.current;
          if (!c) return;
          saveCampaignToStorage(c, slot);
          refreshSaveSlots();
        }}
        onLoadSlot={(slot) => {
          const loaded = loadCampaignFromStorage(slot);
          setSaveSlotsOpen(false);
          if (loaded) startCampaign(loaded, undefined, undefined, slot);
        }}
        onDeleteSlot={(slot) => {
          clearCampaignSave(slot);
          refreshSaveSlots();
        }}
      />

      {/* Battle Over Modal */}
      {(screen === 'battle' || (screen === 'galaxy' && battleOver)) && simSummary && (
        <GameOverModal
          winner={simSummary.winner}
          playerFaction={faction}
          duration={simSummary.duration}
          destroyed={simSummary.shipsDestroyed[faction]}
          lost={simSummary.shipsLost[faction]}
          summary={simSummary}
          isCampaignBattle={Boolean(campaignBattleContextRef.current || simRef.current?.sectorId)}
          onPrimaryAction={handleBattleEndPrimary}
          onReturnTitle={() => {
            const sim = simRef.current;
            const c = campaignRef.current;
            const campaignSectorId = campaignBattleContextRef.current?.sectorId ?? sim?.sectorId ?? null;
            if (campaignSectorId && c && sim) {
              const summary = sim.getSummary();
              if (summary) {
                applyBattleResultToCampaign(c, campaignSectorId, summary);
              }
              if (c.winner) {
                clearCampaignSave();
              }
              refreshSaveSlots();
              setCampaignWinner(c.winner);
            }
            campaignBattleContextRef.current = null;
            setBattlePrepSectorId(null);
            setBattleOver(false);
            setScreen('title');
            syncBodyState('title', false, false);
            initDemoBattle(faction);
          }}
        />
      )}

      {/* Campaign Victory/Defeat Modal */}
      {screen === 'galaxy' && campaignWinner && campaignRef.current && (
        <GameOverModal
          winner={campaignWinner}
          playerFaction={campaignRef.current.playerFaction}
          duration={campaignRef.current.elapsedTime}
          destroyed={campaignRef.current.enemiesDestroyed}
          lost={campaignRef.current.shipsLost}
          isCampaignEnd={true}
          onPrimaryAction={() => startCampaign()}
          onReturnTitle={() => {
            clearCampaignSave();
            refreshSaveSlots();
            campaignBattleContextRef.current = null;
            setBattlePrepSectorId(null);
            setCampaignWinner(null);
            setScreen('title');
            syncBodyState('title', false, false);
            initDemoBattle(faction);
          }}
        />
      )}
    </div>
  );
}
