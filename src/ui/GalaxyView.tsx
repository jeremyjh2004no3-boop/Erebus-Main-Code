import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Lock,
  Map as MapIcon,
  Menu,
  Moon,
  Navigation,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Swords,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { CampaignState, FleetComposition, ShipClass, StrategicFleet } from '../data/types';
import { FACTIONS } from '../data/factions';
import { getSectorDistance, GALAXY_SECTORS, SECTOR_BY_ID } from '../data/galaxy';
import { STRUCTURE_LIST, STRUCTURES } from '../data/structures';
import { getFactionUnits, UNITS } from '../data/units';
import { getMoonsForSector, MOON_TYPE_META } from '../data/moons';
import { getUnlockTechForUnit, isUnitUnlocked } from '../data/techTree';
import {
  computeTravelDurationFromDistance,
  ECONOMY_CONFIG,
  getUnitBuildTime,
  getUnitEffectiveCost,
  getUnitFleetSupply,
  isCapitalShip,
  isEscalatingUnit,
} from '../data/economyConfig';
import {
  buyAlloysWithCredits,
  captureMoonOrder,
  combineFleetsInSector,
  createStandingFleet,
  dispatchFleetToAiBattle,
  findAvailableAdmiralFleet,
  getFacilityCapitalSlotCount,
  getProductionMultiplier,
  joinAiBattle,
  moveFleetToSector,
  queueMoonUpgrade,
  queueStructureBuild,
  queueUnitBuild,
  recallMovingFleet,
  recruitAdmiral,
  repairFleetWithAlloys,
  saveCampaignToStorage,
  splitAdmiralFromFleet,
  toggleFleetBlockade,
  toggleFleetDelegation,
  tradeAlloysForCredits,
  upgradeDefenseStation,
} from '../engine/campaign';
import {
  MAX_DEFENSE_STATION_LEVEL,
  formatSpeedLabel,
  getDefenseStationGarrisonLabel,
  getDefenseStationGarrisonSummary,
  getDefenseStationUpgradeCost,
  getNextCycleSpeed,
} from '../engine/garrison';
import {
  calculateFactionFleetCap,
  calculateFactionFleetSupply,
  calculateFleetSupplyUsed,
  calculateFactionIncomeBreakdown,
  calculateFactionStorageCaps,
  canMoveFleetAlongLane,
  computeSectorVisibility,
  countOwnedAndQueuedUnit,
  getBlockadedLanes,
  getMoonBonusSummary,
  isEnemyFleetVisible,
  isSectorBlockaded,
} from '../engine/rules';
import { audio } from '../engine/audio';
import { GalaxyMap3D, type GalaxyProjectedBattle, type GalaxyProjectedLabel, type ZoomTier } from '../render3d/GalaxyMap3D';
import {
  ADMIRAL_HIERARCHY,
  ADMIRAL_HIERARCHY_ORDER,
  getAdmiralProfile,
  getAdmiralUnlockTech,
  getFactionAdmirals,
  getFleetAdmiralIds,
  getFleetCommandCap,
  isAdmiralRoleUnlocked,
  MAX_ADMIRALS_PER_FLEET,
} from '../engine/admirals';
import type { PortraitRole } from '../data/portraits';
import { TechTreePanel } from './TechTreePanel';
import { SystemMinimap } from './SystemMinimap';
import { StructureThumbnail } from './StructureThumbnail';
import { ShipClassDecal } from './ShipClassDecal';
import { AnimatedPanel, useAnimatedPresence } from './AnimatedPresence';
import { CommsBanner } from './CommsBanner';
import type { CommsMessage } from '../engine/comms';
import { getCachedShipThumbnail, subscribeShipThumbnail } from '../render3d/shipThumbnailCache';

function formatFleetTabLabel(fleet: StrategicFleet): string {
  const admiralId = getFleetAdmiralIds(fleet)[0];
  const profile = admiralId ? getAdmiralProfile(admiralId) : null;
  if (!profile) return `Allied Fleet (${fleet.ships.length} ships)`;
  const parts = profile.name.trim().split(/\s+/);
  const shortName = (parts[parts.length - 1] ?? profile.name).replace(/[^a-zA-Z0-9'-]/g, '') || profile.name;
  const possessive = shortName.toLowerCase().endsWith('s') ? `${shortName}'` : `${shortName}'s`;
  return `${possessive} Fleet (${fleet.ships.length} ships)`;
}

function FleetUnitThumb({
  unitId,
  name,
  classLabel,
  count,
  avgHullPct,
  accentColor,
}: {
  unitId: string;
  name: string;
  classLabel: string;
  count: number;
  avgHullPct: number;
  accentColor: string;
}) {
  const [src, setSrc] = useState<string | null>(() => getCachedShipThumbnail(unitId));

  useEffect(() => {
    const cached = getCachedShipThumbnail(unitId);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(null);
    return subscribeShipThumbnail(unitId, (url) => setSrc(url), false);
  }, [unitId]);

  const hullColor =
    avgHullPct >= 75 ? 'bg-emerald-400' : avgHullPct >= 40 ? 'bg-amber-400' : 'bg-rose-500';

  return (
    <div
      className="relative w-[64px] h-[64px] shrink-0 border border-slate-700/85 bg-[#070d18] overflow-hidden flex flex-col justify-between group select-none"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 42%, ${accentColor}22 0%, rgba(7,13,24,0.96) 76%)`,
      }}
      title={`${name} (${classLabel}) · ×${count} · Avg Hull ${avgHullPct}%`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain p-0.5 block"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-2 text-[9px] font-mono-hud uppercase tracking-wider text-slate-500">
          {classLabel.slice(0, 3)}
        </div>
      )}

      {/* Ship Count Badge */}
      <div className="relative z-10 self-end m-0.5 px-1 py-px bg-slate-950/90 border border-slate-600/80 text-[9.5px] font-mono-hud font-bold leading-none text-amber-200 tabular-nums">
        ×{count}
      </div>

      {/* Bottom Name & Hull Bar */}
      <div className="relative z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent pt-2">
        <div className="px-1 pb-0.5 text-[8px] font-mono-hud uppercase tracking-tight text-slate-200 truncate text-center leading-tight">
          {name}
        </div>
        <div className="h-[2px] w-full bg-slate-800/90">
          <div className={`h-full ${hullColor}`} style={{ width: `${Math.max(4, Math.min(100, avgHullPct))}%` }} />
        </div>
      </div>
    </div>
  );
}

interface GalaxyViewProps {
  campaign: CampaignState;
  paused: boolean;
  battlePrepOpen?: boolean;
  commsMessage: CommsMessage | null;
  commsEnabled: boolean;
  sensorsEnabled: boolean;
  onDismissComms: () => void;
  onTogglePause: () => void;
  onSetSpeed: (speed: number) => void;
  onOpenPauseMenu: () => void;
  onOpenCodex?: () => void;
  onLaunchBattle?: (sectorId: string) => void;
  onCampaignChange: () => void;
  onMapShadersReady?: (compile: () => void) => void;
}

type BuildUnlockFilter = 'available' | 'researched' | 'locked';
type RoleFilter = 'all' | 'capital' | 'cruiser' | 'frigate' | 'corvette';

export function GalaxyView({
  campaign,
  paused,
  battlePrepOpen = false,
  commsMessage,
  commsEnabled,
  sensorsEnabled,
  onDismissComms,
  onTogglePause,
  onSetSpeed,
  onOpenPauseMenu,
  onOpenCodex,
  onLaunchBattle,
  onCampaignChange,
  onMapShadersReady,
}: GalaxyViewProps) {
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true)
  );
  const [buildTab, setBuildTab] = useState<'ships' | 'structures' | 'moons'>('ships');
  const [unlockFilter, setUnlockFilter] = useState<BuildUnlockFilter>('available');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [shipSearch, setShipSearch] = useState('');
  const [planetPanelOpen, setPlanetPanelOpen] = useState(isDesktopViewport);
  const [queueOpen, setQueueOpen] = useState(isDesktopViewport);
  const [minimapOpen, setMinimapOpen] = useState(isDesktopViewport);

  useEffect(() => {
    const onResize = () => {
      const desktop = window.innerWidth >= 768;
      setIsDesktopViewport(desktop);
      if (!desktop) {
        setMinimapOpen(false);
        setQueueOpen(false);
        setPlanetPanelOpen(false);
      } else {
        setPlanetPanelOpen(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mountAttempt, setMountAttempt] = useState(0);
  const [zoomTier, setZoomTier] = useState<ZoomTier>('system');
  const [showTechTree, setShowTechTree] = useState(false);

  // Decoupled fleet targeting state
  const [targetingFleetId, setTargetingFleetId] = useState<string | null>(null);
  const [previewDestId, setPreviewDestId] = useState<string | null>(null);
  const [splitShipIds, setSplitShipIds] = useState<Record<string, boolean>>({});
  const [showSplitList, setShowSplitList] = useState(false);
  const [selectedAdmiralId, setSelectedAdmiralId] = useState<string | null>(null);
  const [showRecruitModal, setShowRecruitModal] = useState(false);
  const [showCreateFleetModal, setShowCreateFleetModal] = useState(false);
  const [cfSectorId, setCfSectorId] = useState<string>('');
  const [cfSelectedAdms, setCfSelectedAdms] = useState<string[]>([]);
  const [cfName, setCfName] = useState<string>('');
  const [showAlloyMarket, setShowAlloyMarket] = useState(false);
  const [admiralRoleFilter, setAdmiralRoleFilter] = useState<PortraitRole>('soldier');
  const [openAiBattleId, setOpenAiBattleId] = useState<string | null>(null);

  const mapMountRef = useRef<HTMLDivElement | null>(null);
  const map3dRef = useRef<GalaxyMap3D | null>(null);
  const labelElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const battleElsRef = useRef<Record<string, HTMLDivElement | null>>({});

  const targetingFleetIdRef = useRef<string | null>(null);
  targetingFleetIdRef.current = targetingFleetId;

  const handleSectorClickRef = useRef<(sectorId: string) => void>(() => {});
  const handleSectorDblClickRef = useRef<(sectorId: string) => void>(() => {});
  const handleSectorRightClickRef = useRef<(sectorId: string) => void>(() => {});
  const handleMoonClickRef = useRef<(moonId: string, parentSectorId: string) => void>(() => {});
  const handleFleetClickRef = useRef<(fleetId: string) => void>(() => {});
  const handleEmptyClickRef = useRef<() => void>(() => {});

  const pf = campaign.playerFaction;
  const incomeBd = calculateFactionIncomeBreakdown(campaign, pf);
  const storageCaps = calculateFactionStorageCaps(campaign, pf);
  const fleetCap = calculateFactionFleetCap(campaign, pf);
  const fleetUsed = calculateFactionFleetSupply(campaign, pf);
  const prodMult = getProductionMultiplier(campaign, pf);
  const completedTechs = campaign.completedResearch[pf];
  const alloys = campaign.alloys?.[pf] ?? 0;
  const campaignSpeed = campaign.speed ?? 1;

  const fallbackSectorId =
    pf === 'thanaric'
      ? 'thanaric_prime'
      : pf === 'xyntaria'
        ? 'xyntaria_prime'
        : pf === 'dronos'
          ? 'dronos_prime'
          : pf === 'kurax'
            ? 'kurax_wormhole'
            : 'vanati_prime';
  const selectedSecDef =
    (campaign.selectedSectorId ? SECTOR_BY_ID[campaign.selectedSectorId] : null) ??
    SECTOR_BY_ID[fallbackSectorId];
  const selectedSec = campaign.sectors[selectedSecDef.id];
  const sectorMoons = getMoonsForSector(selectedSecDef.id);
  const intel = computeSectorVisibility(campaign, pf);
  const selectedIntel = intel.visibility[selectedSecDef.id] ?? (selectedSec?.exploredBy?.[pf] ? 'shrouded' : 'unexplored');
  const fleetsInSector = campaign.fleets.filter(
    (f) => f.sectorId === selectedSecDef.id && !f.movingToSectorId && f.ships.length > 0
  );
  const playerFleetsHere = fleetsInSector.filter((f) => f.faction === pf);
  const enemyFleetsHere = fleetsInSector.filter((f) => f.faction !== pf && isEnemyFleetVisible(f, pf, intel));
  const incomingFleetsHere = campaign.fleets.filter(
    (f) => f.movingToSectorId === selectedSecDef.id && f.ships.length > 0 && isEnemyFleetVisible(f, pf, intel)
  );

  // Only show a fleet as selected if explicitly selected in campaign state
  const selectedFleet =
    campaign.fleets.find((f) => f.id === campaign.selectedFleetId && f.faction === pf && f.ships.length > 0) ??
    null;

  const canBuildShipsHere =
    selectedSec.owner === pf && (selectedSec.hasBase || selectedSec.structures.includes('orbital_shipyard'));
  const canRecruitAdmiralsHere =
    selectedSec.owner === pf &&
    (selectedSec.hasBase || selectedSec.structures.includes('military_academy'));
  const capSlots = canBuildShipsHere
    ? getFacilityCapitalSlotCount(campaign, pf, selectedSecDef.id)
    : { max: 0, used: 0 };
  const buildableUnits = getFactionUnits(pf, false).filter((u) => !u.isStarfighter && !u.isCommandShip);
  const stationedAdmiralFleetsHere = playerFleetsHere.filter(
    (f) => getFleetAdmiralIds(f).length > 0 && !f.delegated
  );
  const targetBuildFleetId =
    selectedFleet && !selectedFleet.delegated && stationedAdmiralFleetsHere.some((f) => f.id === selectedFleet.id)
      ? selectedFleet.id
      : undefined;

  const notify = (msg: string | null) => {
    setFeedback(msg);
    if (msg) setTimeout(() => setFeedback(null), 3000);
  };

  const resetSplitSelection = (fleetShips: FleetComposition[]) => {
    const next: Record<string, boolean> = {};
    for (const s of fleetShips) next[s.id] = true;
    setSplitShipIds(next);
  };

  const selectFleet = (fleetId: string | null) => {
    campaign.selectedFleetId = fleetId;
    setTargetingFleetId(null);
    setPreviewDestId(null);
    setShowSplitList(false);
    setSelectedAdmiralId(null);
    setShowRecruitModal(false);
    if (fleetId) {
      const flt = campaign.fleets.find((f) => f.id === fleetId);
      if (flt) {
        resetSplitSelection(flt.ships);
        campaign.selectedSectorId = flt.sectorId;
      }
    }
    onCampaignChange();
  };

  const dispatchFleetDirect = (fleetId: string, destSectorId: string, onlyCheckedSplit = false) => {
    const flt = campaign.fleets.find((f) => f.id === fleetId && f.faction === pf);
    if (!flt) return;
    if (flt.delegated) {
      notify('Fleet is on Autonomous AI. Deactivate Auto AI first.');
      return;
    }
    if (flt.movingToSectorId) {
      notify('Fleet is already in transit. Recall it first to redirect.');
      return;
    }
    const laneCheck = canMoveFleetAlongLane(campaign, pf, flt.sectorId, destSectorId);
    if (!laneCheck.allowed) {
      notify(`Blocked: ${laneCheck.reason ?? 'Cannot enter that sector.'}`);
      return;
    }
    const chosenIds = onlyCheckedSplit
      ? flt.ships.filter((s) => splitShipIds[s.id] !== false).map((s) => s.id)
      : flt.ships.map((s) => s.id);
    if (chosenIds.length === 0) {
      notify('Select at least one ship to dispatch.');
      return;
    }
    const err = moveFleetToSector(campaign, flt.id, destSectorId, chosenIds);
    if (err) {
      notify(err);
      return;
    }
    audio.playOrderConfirm();
    saveCampaignToStorage(campaign);
    const destName = SECTOR_BY_ID[destSectorId]?.name ?? destSectorId;
    notify(
      chosenIds.length < flt.ships.length
        ? `Sent ${chosenIds.length} ships to ${destName}`
        : `Fleet en route to ${destName}`
    );
    setTargetingFleetId(null);
    setPreviewDestId(null);
    setShowSplitList(false);
    onCampaignChange();
  };

  const handleSectorClick = (sectorId: string) => {
    audio.playUiClick();

    // If explicitly in Move Fleet targeting mode, clicking a connected sector sets the preview route (does NOT dispatch yet!)
    const activeTargetFleetId = targetingFleetIdRef.current;
    if (activeTargetFleetId) {
      const flt = campaign.fleets.find((f) => f.id === activeTargetFleetId && f.faction === pf);
      if (
        flt &&
        !flt.movingToSectorId &&
        flt.sectorId !== sectorId &&
        SECTOR_BY_ID[flt.sectorId]?.neighbors.includes(sectorId)
      ) {
        setPreviewDestId(sectorId);
        campaign.selectedSectorId = sectorId;
        onCampaignChange();
        return;
      }
      if (flt && flt.sectorId !== sectorId) {
        notify('Select a connected (highlighted) destination sector.');
        return;
      }
    }

    // Standard click: select sector, open left planet panel, and auto-select an idle friendly fleet stationed there if none selected
    campaign.selectedSectorId = sectorId;
    campaign.selectedMoonId = null;
    setPlanetPanelOpen(true);
    if (!campaign.selectedFleetId) {
      const localFleet = campaign.fleets.find(
        (f) => f.faction === pf && f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0
      );
      if (localFleet) {
        campaign.selectedFleetId = localFleet.id;
        resetSplitSelection(localFleet.ships);
      }
    }
    onCampaignChange();
  };

  const handleSectorRightClick = (sectorId: string) => {
    const activeFleet =
      campaign.fleets.find((f) => f.id === campaign.selectedFleetId && f.faction === pf && f.ships.length > 0) ??
      null;
    if (!activeFleet) {
      notify('Select one of your fleets first, then right-click a neighbor planet to move.');
      return;
    }
    if (activeFleet.delegated) {
      notify('Fleet is on Autonomous AI. Deactivate Auto AI first.');
      return;
    }
    if (activeFleet.sectorId === sectorId) return;
    if (!SECTOR_BY_ID[activeFleet.sectorId]?.neighbors.includes(sectorId)) {
      notify('Move one hyperlane at a time — right-click a connected planet.');
      return;
    }
    dispatchFleetDirect(activeFleet.id, sectorId, true);
  };

  const handleSectorDoubleClick = (sectorId: string) => {
    audio.playUiClick();
    campaign.selectedSectorId = sectorId;
    map3dRef.current?.focusSector(sectorId, 'closeup');
    onCampaignChange();
  };

  const handleMoonClick = (moonId: string, parentSectorId: string) => {
    audio.playUiClick();
    campaign.selectedSectorId = parentSectorId;
    campaign.selectedMoonId = moonId;
    setBuildTab('moons');
    onCampaignChange();
  };

  const handleFleetClick = (fleetId: string) => {
    const flt = campaign.fleets.find((f) => f.id === fleetId);
    if (!flt || flt.faction !== pf) {
      if (flt) {
        campaign.selectedSectorId = flt.sectorId;
        onCampaignChange();
      }
      return;
    }
    audio.playUiClick();
    selectFleet(fleetId);
  };

  const handleEmptyClick = () => {
    if (targetingFleetIdRef.current) {
      setTargetingFleetId(null);
      setPreviewDestId(null);
      notify('Move order cancelled.');
      return;
    }
    if (campaign.selectedFleetId || campaign.selectedSectorId || campaign.selectedMoonId || planetPanelOpen) {
      campaign.selectedFleetId = null;
      campaign.selectedSectorId = null;
      campaign.selectedMoonId = null;
      setPlanetPanelOpen(false);
      setShowSplitList(false);
      onCampaignChange();
    }
  };

  handleSectorClickRef.current = handleSectorClick;
  handleSectorDblClickRef.current = handleSectorDoubleClick;
  handleSectorRightClickRef.current = handleSectorRightClick;
  handleMoonClickRef.current = handleMoonClick;
  handleFleetClickRef.current = handleFleetClick;
  handleEmptyClickRef.current = handleEmptyClick;

  // Escape closes modals, cancels targeting, deselects fleet/planet, or falls through to Pause Menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (battlePrepOpen) return;
      if (showAlloyMarket) {
        e.preventDefault();
        e.stopPropagation();
        setShowAlloyMarket(false);
      } else if (showRecruitModal) {
        e.preventDefault();
        e.stopPropagation();
        setShowRecruitModal(false);
      } else if (showTechTree) {
        e.preventDefault();
        e.stopPropagation();
        setShowTechTree(false);
      } else if (openAiBattleId) {
        e.preventDefault();
        e.stopPropagation();
        setOpenAiBattleId(null);
      } else if (targetingFleetIdRef.current) {
        e.preventDefault();
        e.stopPropagation();
        setTargetingFleetId(null);
        setPreviewDestId(null);
        notify('Move order cancelled.');
      } else if (showSplitList) {
        e.preventDefault();
        e.stopPropagation();
        setShowSplitList(false);
      } else if (campaign.selectedFleetId || planetPanelOpen) {
        e.preventDefault();
        e.stopPropagation();
        campaign.selectedFleetId = null;
        setPlanetPanelOpen(false);
        onCampaignChange();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    battlePrepOpen,
    showAlloyMarket,
    showRecruitModal,
    showTechTree,
    openAiBattleId,
    showSplitList,
    planetPanelOpen,
    campaign,
    onCampaignChange,
  ]);

  // Mount Three.js 3D Galaxy Map once per view lifetime
  useEffect(() => {
    const el = mapMountRef.current;
    if (!el) return;

    type CachedLabelEntry = {
      titleEl: HTMLElement | null;
      metaEl: HTMLElement | null;
      pBadge: HTMLElement | null;
      eBadge: HTMLElement | null;
      warnEl: HTMLElement | null;
      visible: boolean;
      opacity: string;
      transform: string;
      titleDisplay: string;
      titleText: string;
      titleColor: string;
      metaDisplay: string;
      metaText: string;
      metaColor: string;
      pDisplay: string;
      pText: string;
      eDisplay: string;
      eText: string;
      eBg: string;
      eBorder: string;
      warnDisplay: string;
      warnText: string;
    };
    type CachedBattleEntry = {
      barA: HTMLElement | null;
      barB: HTMLElement | null;
      pctAEl: HTMLElement | null;
      pctBEl: HTMLElement | null;
      progEl: HTMLElement | null;
      opacity: string;
      transform: string;
      pctA: number;
      pctB: number;
      prog: number;
    };
    const labelCache = new WeakMap<HTMLElement, CachedLabelEntry>();
    const battleCache = new WeakMap<HTMLElement, CachedBattleEntry>();

    const applyLabels = (labels: GalaxyProjectedLabel[]) => {
      for (let i = 0; i < labels.length; i++) {
        const l = labels[i];
        const node = labelElsRef.current[l.id];
        if (!node) continue;
        let c = labelCache.get(node);
        if (!c) {
          c = {
            titleEl: node.querySelector('[data-lbl-name]') as HTMLElement | null,
            metaEl: node.querySelector('[data-lbl-meta]') as HTMLElement | null,
            pBadge: node.querySelector('[data-lbl-p]') as HTMLElement | null,
            eBadge: node.querySelector('[data-lbl-e]') as HTMLElement | null,
            warnEl: node.querySelector('[data-lbl-warn]') as HTMLElement | null,
            visible: false,
            opacity: '',
            transform: '',
            titleDisplay: '',
            titleText: '',
            titleColor: '',
            metaDisplay: '',
            metaText: '',
            metaColor: '',
            pDisplay: '',
            pText: '',
            eDisplay: '',
            eText: '',
            eBg: '',
            eBorder: '',
            warnDisplay: '',
            warnText: '',
          };
          labelCache.set(node, c);
        }

        const hasBadge = l.playerShips > 0 || l.enemyShips > 0 || l.hasRaidedMoon || l.incomingEnemy;
        if (!l.visible || (!l.showName && !hasBadge)) {
          if (c.opacity !== '0') {
            c.opacity = '0';
            c.visible = false;
            node.style.opacity = '0';
            node.style.pointerEvents = 'none';
          }
          continue;
        }
        if (c.opacity !== '1') {
          c.opacity = '1';
          c.visible = true;
          node.style.opacity = '1';
          node.style.pointerEvents = 'auto';
        }
        const tx = Math.round(l.x * 2) * 0.5;
        const ty = Math.round(l.y * 2) * 0.5;
        const tf = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, 0)`;
        if (c.transform !== tf) {
          c.transform = tf;
          node.style.transform = tf;
        }

        if (c.titleEl) {
          if (l.showName) {
            if (c.titleDisplay !== 'inline') {
              c.titleDisplay = 'inline';
              c.titleEl.style.display = 'inline';
            }
            if (c.titleText !== l.name) {
              c.titleText = l.name;
              c.titleEl.textContent = l.name;
            }
            const tColor = l.blockedReason
              ? '#f87171'
              : l.isMoveTarget
              ? '#6ee7b7'
              : l.isSelected
              ? '#ffffff'
              : l.intelState === 'visible'
              ? '#e2e8f0'
              : l.intelState === 'shrouded'
              ? '#94a3b8'
              : '#64748b';
            if (c.titleColor !== tColor) {
              c.titleColor = tColor;
              c.titleEl.style.color = tColor;
            }
          } else if (c.titleDisplay !== 'none') {
            c.titleDisplay = 'none';
            c.titleEl.style.display = 'none';
          }
        }
        if (c.metaEl) {
          if (!l.showMeta) {
            if (c.metaDisplay !== 'none') {
              c.metaDisplay = 'none';
              c.metaEl.style.display = 'none';
            }
            if (c.metaText !== '') {
              c.metaText = '';
              c.metaEl.textContent = '';
            }
          } else {
            if (c.metaDisplay !== 'inline') {
              c.metaDisplay = 'inline';
              c.metaEl.style.display = 'inline';
            }
            const mColor = l.blockedReason ? '#fca5a5' : '';
            const mText = l.blockedReason
              ? `Blocked: ${l.blockedReason}`
              : l.explored
              ? `+${l.income}/s${l.moonCount > 0 ? ` · ${l.ownedMoons}/${l.moonCount}m` : ''}${l.etaSeconds !== null ? ` · ETA ${Math.ceil(l.etaSeconds)}s` : ''}`
              : l.incomingEnemy
              ? 'Incoming!'
              : '';
            if (c.metaColor !== mColor) {
              c.metaColor = mColor;
              c.metaEl.style.color = mColor;
            }
            if (c.metaText !== mText) {
              c.metaText = mText;
              c.metaEl.textContent = mText;
            }
          }
        }
        if (c.pBadge) {
          const pDisp = l.playerShips > 0 ? 'inline-block' : 'none';
          if (c.pDisplay !== pDisp) {
            c.pDisplay = pDisp;
            c.pBadge.style.display = pDisp;
          }
          if (l.playerShips > 0) {
            const pTxt = `${l.playerShips}`;
            if (c.pText !== pTxt) {
              c.pText = pTxt;
              c.pBadge.textContent = pTxt;
            }
          }
        }
        if (c.eBadge) {
          const eDisp = l.enemyShips > 0 ? 'inline-block' : 'none';
          if (c.eDisplay !== eDisp) {
            c.eDisplay = eDisp;
            c.eBadge.style.display = eDisp;
          }
          if (l.enemyShips > 0) {
            const eTxt = `${l.enemyShips}`;
            if (c.eText !== eTxt) {
              c.eText = eTxt;
              c.eBadge.textContent = eTxt;
            }
            const eBg =
              l.enemyFaction === 'thanaric'
                ? '#b8322a'
                : l.enemyFaction === 'xyntaria'
                ? '#166534'
                : l.enemyFaction === 'dronos'
                ? '#ea580c'
                : l.enemyFaction === 'kurax'
                ? '#9333ea'
                : l.enemyFaction === 'vanati'
                ? '#0284c7'
                : '#475569';
            const eBorder =
              l.enemyFaction === 'thanaric'
                ? 'rgba(252,165,165,0.92)'
                : l.enemyFaction === 'xyntaria'
                ? 'rgba(134,239,172,0.92)'
                : l.enemyFaction === 'dronos'
                ? 'rgba(253,186,116,0.92)'
                : l.enemyFaction === 'kurax'
                ? 'rgba(216,180,254,0.92)'
                : l.enemyFaction === 'vanati'
                ? 'rgba(125,211,252,0.92)'
                : 'rgba(203,213,225,0.85)';
            if (c.eBg !== eBg) {
              c.eBg = eBg;
              c.eBadge.style.backgroundColor = eBg;
            }
            if (c.eBorder !== eBorder) {
              c.eBorder = eBorder;
              c.eBadge.style.borderColor = eBorder;
            }
          }
        }
        if (c.warnEl) {
          const showWarn = l.hasRaidedMoon || l.incomingEnemy;
          const wDisp = showWarn ? 'inline-block' : 'none';
          if (c.warnDisplay !== wDisp) {
            c.warnDisplay = wDisp;
            c.warnEl.style.display = wDisp;
          }
          if (showWarn) {
            const wTxt = l.incomingEnemy ? '!' : 'R';
            if (c.warnText !== wTxt) {
              c.warnText = wTxt;
              c.warnEl.textContent = wTxt;
            }
          }
        }
      }
    };

    const applyBattles = (battles: GalaxyProjectedBattle[]) => {
      for (let i = 0; i < battles.length; i++) {
        const b = battles[i];
        const node = battleElsRef.current[b.id];
        if (!node) continue;
        let c = battleCache.get(node);
        if (!c) {
          c = {
            barA: node.querySelector('[data-btl-bar-a]') as HTMLElement | null,
            barB: node.querySelector('[data-btl-bar-b]') as HTMLElement | null,
            pctAEl: node.querySelector('[data-btl-pct-a]') as HTMLElement | null,
            pctBEl: node.querySelector('[data-btl-pct-b]') as HTMLElement | null,
            progEl: node.querySelector('[data-btl-prog]') as HTMLElement | null,
            opacity: '',
            transform: '',
            pctA: -1,
            pctB: -1,
            prog: -1,
          };
          battleCache.set(node, c);
        }
        if (!b.visible) {
          if (c.opacity !== '0') {
            c.opacity = '0';
            node.style.opacity = '0';
            node.style.pointerEvents = 'none';
          }
          continue;
        }
        if (c.opacity !== '1') {
          c.opacity = '1';
          node.style.opacity = '1';
          node.style.pointerEvents = 'auto';
        }
        const tx = Math.round(b.x * 2) * 0.5;
        const ty = Math.round(b.y * 2) * 0.5;
        const tf = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -100%)`;
        if (c.transform !== tf) {
          c.transform = tf;
          node.style.transform = tf;
        }
        if (c.pctA !== b.pctA) {
          c.pctA = b.pctA;
          if (c.barA) c.barA.style.width = `${b.pctA}%`;
          if (c.pctAEl) c.pctAEl.textContent = `${b.pctA}%`;
        }
        if (c.pctB !== b.pctB) {
          c.pctB = b.pctB;
          if (c.barB) c.barB.style.width = `${b.pctB}%`;
          if (c.pctBEl) c.pctBEl.textContent = `${b.pctB}%`;
        }
        const prog = Math.max(0, Math.min(100, b.progress));
        if (c.prog !== prog) {
          c.prog = prog;
          if (c.progEl) c.progEl.textContent = `${prog}%`;
        }
      }
    };

    setMapError(null);
    let gmap: GalaxyMap3D | null = null;
    try {
      gmap = new GalaxyMap3D(el, campaign, {
        onSectorClick: (sectorId) => handleSectorClickRef.current(sectorId),
        onSectorDoubleClick: (sectorId) => handleSectorDblClickRef.current(sectorId),
        onSectorRightClick: (sectorId) => handleSectorRightClickRef.current(sectorId),
        onMoonClick: (moonId, parentSectorId) => handleMoonClickRef.current(moonId, parentSectorId),
        onFleetClick: (fleetId) => handleFleetClickRef.current(fleetId),
        onEmptyClick: () => handleEmptyClickRef.current(),
        onLabelsUpdate: applyLabels,
        onBattlesUpdate: applyBattles,
        onZoomTierChange: (tier) => setZoomTier(tier),
        onError: (msg) => setMapError(msg),
      });
      map3dRef.current = gmap;
      if (campaign.cameraState) {
        gmap.setCameraState(campaign.cameraState);
      }
      onMapShadersReady?.(() => gmap?.precompileShaders());
    } catch (err) {
      console.error('Failed to initialize 3D Galaxy Map:', err);
      setMapError(
        err instanceof Error
          ? `Could not start the 3D strategic map: ${err.message}`
          : 'WebGL or 3D scene initialization failed.'
      );
    }

    return () => {
      if (gmap) {
        campaign.cameraState = gmap.getCameraState();
        gmap.dispose();
      }
      map3dRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mountAttempt]);

  // Sync targeting preview state to 3D map
  useEffect(() => {
    map3dRef.current?.setTargetingState(targetingFleetId, previewDestId);
  }, [targetingFleetId, previewDestId]);

  useEffect(() => {
    map3dRef.current?.setShowSensorGrid(sensorsEnabled);
  }, [sensorsEnabled]);

  // Push latest campaign snapshot into 3D scene whenever React ticks
  useEffect(() => {
    map3dRef.current?.syncCampaign(campaign);
  });

  // Confirm explicit fleet move
  const confirmFleetMove = () => {
    if (!targetingFleetId || !previewDestId) return;
    const flt = campaign.fleets.find((f) => f.id === targetingFleetId && f.faction === pf);
    if (!flt) {
      setTargetingFleetId(null);
      setPreviewDestId(null);
      return;
    }
    if (flt.delegated) {
      notify('Fleet is on Autonomous AI. Deactivate Auto AI first.');
      setTargetingFleetId(null);
      setPreviewDestId(null);
      return;
    }
    const chosenIds = flt.ships.filter((s) => splitShipIds[s.id] !== false).map((s) => s.id);
    if (chosenIds.length === 0) {
      notify('Select at least one ship to dispatch.');
      return;
    }
    const err = moveFleetToSector(campaign, flt.id, previewDestId, chosenIds);
    if (err) {
      notify(err);
    } else {
      audio.playOrderConfirm();
      saveCampaignToStorage(campaign);
      const destName = SECTOR_BY_ID[previewDestId]?.name ?? previewDestId;
      notify(
        chosenIds.length < flt.ships.length
          ? `Split ${chosenIds.length} ships toward ${destName}`
          : `Fleet ordered to ${destName}`
      );
      setTargetingFleetId(null);
      setPreviewDestId(null);
      setShowSplitList(false);
    }
    onCampaignChange();
  };

  const previewLaneCheck =
    targetingFleetId && previewDestId
      ? (() => {
          const flt = campaign.fleets.find((f) => f.id === targetingFleetId);
          if (!flt) return null;
          return canMoveFleetAlongLane(campaign, pf, flt.sectorId, previewDestId);
        })()
      : null;

  const previewEta =
    targetingFleetId && previewDestId && previewLaneCheck?.allowed
      ? (() => {
          const flt = campaign.fleets.find((f) => f.id === targetingFleetId);
          if (!flt) return null;
          return computeTravelDurationFromDistance(getSectorDistance(flt.sectorId, previewDestId));
        })()
      : null;

  const activeAlerts = (campaign.alerts ?? []).slice(-3);
  const scanClass =
    pf === 'thanaric'
      ? 'hud-scan-thanaric'
      : pf === 'xyntaria'
        ? 'hud-scan-xyntaria'
        : pf === 'dronos'
          ? 'hud-scan-dronos'
          : pf === 'kurax'
            ? 'hud-scan-kurax'
            : 'hud-scan-vanati';
  const commsAnim = useAnimatedPresence(commsEnabled ? commsMessage : null, 220);
  const fleetAnim = useAnimatedPresence(selectedFleet, 220);
  const feedbackAnim = useAnimatedPresence(feedback, 220);
  const selectedShipCountForSplit = fleetAnim.rendered
    ? fleetAnim.rendered.ships.filter((s) => splitShipIds[s.id] !== false).length
    : 0;

  return (
    <div className="fixed inset-0 z-20 bg-[#05080f] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b border-slate-800 bg-[#090f19] hud-scan-panel ${scanClass} anim-enter-top`}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 max-w-full">
          <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.14em] whitespace-nowrap shrink-0">
            Erebus System
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] font-mono-hud whitespace-nowrap overflow-x-auto hud-scroll">
            <div title={`Gross +${incomeBd.grossCredits.toFixed(1)}/s · Upkeep -${incomeBd.upkeep.toFixed(1)}/s · Storage Cap ${storageCaps.creditCap}`}>
              <span className="text-slate-400 mr-1">Cr</span>
              <span className="text-amber-300 font-semibold">{Math.floor(campaign.credits[pf])}</span>
              <span className="text-slate-500">/{storageCaps.creditCap}</span>
              <span className={`ml-1 ${incomeBd.netCredits >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {incomeBd.netCredits >= 0 ? '+' : ''}{incomeBd.netCredits.toFixed(1)}/s
              </span>
            </div>
            <div className="h-3.5 w-px bg-slate-700" />
            <div className="flex items-center gap-1.5" title={`Aluminum / Alloy Storage Cap ${storageCaps.alloyCap}`}>
              <span className="text-slate-400">Al</span>
              <span className="text-cyan-300 font-semibold">{Math.floor(alloys)}</span>
              <span className="text-slate-500">/{storageCaps.alloyCap}</span>
              <span className="text-cyan-400">+{incomeBd.alloys.toFixed(1)}/s</span>
              <button
                type="button"
                data-testid="alloy-market-btn"
                onClick={() => {
                  audio.playUiClick();
                  setShowAlloyMarket(true);
                }}
                className="ml-0.5 px-1.5 py-0.5 text-[9px] uppercase tracking-wider border border-cyan-500/70 bg-cyan-950/60 hover:bg-cyan-900/75 text-cyan-200 flex items-center gap-1 cursor-pointer"
                title="Open Aluminum / Alloy Exchange"
              >
                <ArrowLeftRight className="w-2.5 h-2.5" />
                Trade
              </button>
            </div>
            <div className="h-3.5 w-px bg-slate-700" />
            <div title={`Total Admiral Command Capacity (${campaign.hiredAdmirals?.[pf]?.length ?? 0} employed Admirals)`}>
              <span className="text-slate-400 mr-1">Cmd</span>
              <span className="text-slate-100 font-semibold">{fleetUsed}/{fleetCap}</span>
            </div>
            <div className="h-3.5 w-px bg-slate-700 hidden lg:block" />
            <div
              className="hidden lg:block"
              title={
                (incomeBd.blockadedSectors ?? 0) > 0
                  ? `${incomeBd.blockadedSectors} world(s) trade-blockaded (-35% local trade)`
                  : 'Active merchant trade convoys across friendly lanes'
              }
            >
              <span className="text-slate-400 mr-1">Trade</span>
              <span className={(incomeBd.blockadedSectors ?? 0) > 0 ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                {(campaign.tradeConvoys ?? []).filter((c) => c.faction === pf).length} Convoys
              </span>
              {(incomeBd.blockadedSectors ?? 0) > 0 && (
                <span className="ml-1 text-red-400">({incomeBd.blockadedSectors} Blk)</span>
              )}
            </div>
            <div className="h-3.5 w-px bg-slate-700 hidden xl:block" />
            <div className="hidden xl:block">
              <span className="text-slate-400 mr-1">Worlds</span>
              <span className="text-slate-100 font-semibold">
                {Object.values(campaign.sectors).filter((s) => s.owner === pf).length}/{GALAXY_SECTORS.length}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
          {/* Speed controls: Pause + single cycling Speed button (1x->2x->4x->8x->16x->0.5x) */}
          <div className="flex items-center border border-slate-700/80 bg-[#070c14]">
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={paused ? 'Resume' : 'Pause'}
              className={`px-2 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer ${
                paused ? 'bg-amber-500/20 text-amber-200 font-semibold' : 'text-slate-300 hover:bg-slate-800'
              }`}
              title="Pause / Resume"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            </button>
            <button
              type="button"
              data-testid="galaxy-speed-cycle-btn"
              onClick={() => {
                const next = getNextCycleSpeed(campaignSpeed);
                audio.playUiClick(580 + Math.min(800, next * 40));
                onSetSpeed(next);
              }}
              className={`px-2.5 py-1.5 text-[11px] font-mono-hud font-semibold cursor-pointer border-l border-slate-800 min-w-[46px] text-center ${
                !paused
                  ? 'bg-slate-200 text-slate-950 border-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Cycle speed: 1x → 2x → 4x → 8x → 16x → 0.5x"
            >
              {formatSpeedLabel(campaignSpeed)}
            </button>
          </div>

          {(() => {
            const activeResearch = (campaign.buildQueues[pf] ?? []).find((q) => q.kind === 'research');
            const resPct = activeResearch
              ? Math.max(0, Math.min(100, Math.round((1 - activeResearch.remainingTime / Math.max(0.1, activeResearch.totalTime)) * 100)))
              : 0;
            return (
              <button
                type="button"
                data-testid="open-tech-tree-btn"
                onClick={() => {
                  audio.playUiClick(660);
                  setShowTechTree(true);
                }}
                className="relative overflow-hidden px-4 sm:px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] flex items-center gap-2 cursor-pointer whitespace-nowrap border border-sky-300/90 bg-gradient-to-r from-sky-700 via-cyan-600 to-sky-700 hover:from-sky-600 hover:via-cyan-500 hover:to-sky-600 text-white shadow-[0_0_18px_rgba(56,189,248,0.48)] transition-all"
              >
                {activeResearch && (
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 bg-cyan-300/25 transition-[width] duration-300"
                    style={{ width: `${resPct}%` }}
                  />
                )}
                <FlaskConical className="relative z-10 w-4 h-4 text-sky-100 shrink-0" />
                <span className="relative z-10 sm:hidden">
                  {activeResearch ? `Research ${resPct}%` : 'Research'}
                </span>
                <span className="relative z-10 hidden sm:inline">
                  {activeResearch ? `Research · ${resPct}%` : 'Research'}
                </span>
                {!activeResearch && (
                  <span className="relative z-10 w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.9)] animate-pulse" />
                )}
              </button>
            );
          })()}
          {onOpenCodex && (
            <button
              type="button"
              data-testid="open-codex-btn"
              onClick={() => {
                audio.playUiClick();
                onOpenCodex();
              }}
              className="hud-btn px-2 sm:px-2.5 py-1.5 text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300" />
              <span className="sm:hidden">Codex</span>
              <span className="hidden sm:inline">Codex &amp; Ships</span>
            </button>
          )}
          <button
            type="button"
            data-testid="galaxy-pause-menu-btn"
            aria-label="Open pause menu"
            onClick={() => {
              audio.playUiClick();
              onOpenPauseMenu();
            }}
            className="px-2 sm:px-2.5 py-1.5 text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap bg-slate-800/85 hover:bg-slate-700 border border-slate-600/80 text-slate-100"
          >
            <Menu className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </div>

      {/* Main Split: 3D Star System Map + Sector Management Sidebar */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Interactive 3D Three.js Star System Map */}
        <div className="flex-1 relative overflow-hidden bg-[#04070e]">
          <div ref={mapMountRef} data-testid="galaxy-3d-canvas" className="w-full h-full block" />

          {/* Direct-DOM projected HTML sector labels */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {GALAXY_SECTORS.map((s) => (
              <div
                key={`lbl_${s.id}`}
                ref={(el) => {
                  labelElsRef.current[s.id] = el;
                }}
                onClick={() => handleSectorClickRef.current(s.id)}
                onDoubleClick={() => handleSectorDblClickRef.current(s.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  handleSectorRightClickRef.current(s.id);
                }}
                style={{ opacity: 0, willChange: 'transform' }}
                className="absolute top-0 left-0 cursor-pointer select-none flex flex-col items-center whitespace-nowrap"
              >
                <div className="flex items-center gap-1">
                  <span
                    data-lbl-p=""
                    style={{ display: 'none' }}
                    className={`px-1 py-px text-[10px] font-mono-hud font-bold text-white border border-white/80 ${
                      pf === 'thanaric'
                        ? 'bg-[#b8322a]'
                        : pf === 'xyntaria'
                          ? 'bg-[#166534]'
                          : pf === 'dronos'
                            ? 'bg-[#ea580c]'
                            : pf === 'kurax'
                              ? 'bg-[#9333ea]'
                              : 'bg-[#0284c7]'
                    }`}
                  />
                  <span
                    data-lbl-name=""
                    className="text-[11px] font-semibold tracking-wide"
                    style={{ textShadow: '0 1px 4px #000, 0 0 8px #000, 0 0 12px #000' }}
                  >
                    {s.name}
                  </span>
                  <span
                    data-lbl-e=""
                    style={{ display: 'none' }}
                    className="px-1 py-px text-[10px] font-mono-hud font-bold text-white border"
                  />
                  <span
                    data-lbl-warn=""
                    style={{ display: 'none' }}
                    className="px-1 py-px text-[9px] font-mono-hud font-bold text-white bg-amber-600 border border-amber-200"
                  />
                </div>
                <span
                  data-lbl-meta=""
                  className="text-[9px] font-mono-hud text-slate-300/90"
                  style={{ textShadow: '0 1px 4px #000, 0 0 8px #000' }}
                />
              </div>
            ))}

            {/* Mount & Blade-style floating live AI vs AI battle power bars */}
            {(campaign.activeAiBattles ?? []).map((b) => {
              const colA =
                b.factionA === 'thanaric' ? '#dc2626' : b.factionA === 'xyntaria' ? '#16a34a' : b.factionA === 'dronos' ? '#ea580c' : b.factionA === 'kurax' ? '#9333ea' : '#0284c7';
              const colB =
                b.factionB === 'thanaric' ? '#dc2626' : b.factionB === 'xyntaria' ? '#16a34a' : b.factionB === 'dronos' ? '#ea580c' : b.factionB === 'kurax' ? '#9333ea' : '#0284c7';
              const tot = Math.max(0.001, b.currentPowerA + b.currentPowerB);
              const pctA = Math.max(0, Math.min(100, Math.round((b.currentPowerA / tot) * 100)));
              const pctB = 100 - pctA;
              const domPct = Math.max(pctA, pctB);
              const isOpen = openAiBattleId === b.id;
              const hasFleetOnSite = campaign.fleets.some(
                (f) => f.faction === pf && f.sectorId === b.sectorId && !f.movingToSectorId && f.ships.length > 0 && !f.delegated
              );
              const enRouteFleet = campaign.fleets.find(
                (f) => f.faction === pf && f.movingToSectorId === b.sectorId && f.ships.length > 0
              );
              return (
                <div
                  key={b.id}
                  data-testid={`ai-battle-widget-${b.id}`}
                  ref={(el) => {
                    battleElsRef.current[b.id] = el;
                  }}
                  style={{ opacity: 0, willChange: 'transform' }}
                  className="absolute top-0 left-0 z-10 select-none flex flex-col items-center"
                >
                  {isOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mb-1.5 w-[228px] border border-amber-400/70 bg-[#060c18]/95 px-2.5 py-2 shadow-2xl text-[10px] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold uppercase tracking-wider text-amber-300 truncate">
                          {b.hasPlayerSide ? 'Allied Battle' : 'AI vs AI Battle'}
                        </span>
                        <button
                          type="button"
                          aria-label="Close battle popup"
                          onClick={() => setOpenAiBattleId(null)}
                          className="text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-300 truncate">{b.label}</div>
                      <div className="flex items-center justify-between text-[9px] font-mono-hud text-slate-300">
                        <span>{FACTIONS[b.factionA].shortName} {pctA}%</span>
                        <span>{FACTIONS[b.factionB].shortName} {pctB}%</span>
                      </div>
                      <div className="text-[9px] text-slate-400 leading-snug">
                        {hasFleetOnSite
                          ? 'Your fleet is in the sector and ready to reinforce.'
                          : enRouteFleet
                            ? 'A friendly fleet is en route to intervene.'
                            : 'Battle ends when power balance hits 100%. Send a fleet to support.'}
                      </div>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          data-testid={`intervene-ai-battle-${b.id}`}
                          disabled={Boolean(enRouteFleet && !hasFleetOnSite)}
                          onClick={() => {
                            audio.playOrderConfirm();
                            if (hasFleetOnSite) {
                              const err = joinAiBattle(campaign, b.id);
                              if (err) {
                                notify(err);
                              } else {
                                setOpenAiBattleId(null);
                                saveCampaignToStorage(campaign);
                                onCampaignChange();
                                if (campaign.pendingBattleSectorId && onLaunchBattle) {
                                  onLaunchBattle(campaign.pendingBattleSectorId);
                                }
                              }
                            } else {
                              const res = dispatchFleetToAiBattle(campaign, b.id, campaign.selectedFleetId);
                              if (res.error) {
                                notify(res.error);
                              } else {
                                setOpenAiBattleId(null);
                                saveCampaignToStorage(campaign);
                                onCampaignChange();
                                if (res.arrived && campaign.pendingBattleSectorId && onLaunchBattle) {
                                  onLaunchBattle(campaign.pendingBattleSectorId);
                                } else {
                                  notify(`Fleet dispatched toward ${res.nextHopName ?? b.label} to intervene.`);
                                }
                              }
                            }
                          }}
                          className="flex-1 py-1 px-2 text-[10px] font-bold uppercase tracking-wider bg-amber-500/25 border border-amber-400 text-amber-100 hover:bg-amber-500/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Swords className="w-3 h-3" />
                          {hasFleetOnSite
                            ? b.hasPlayerSide
                              ? 'Join Battle'
                              : 'Join 1v1v1'
                            : enRouteFleet
                              ? 'Fleet En Route'
                              : 'Send Fleet'}
                        </button>
                        <button
                          type="button"
                          data-testid={`leave-ai-battle-${b.id}`}
                          onClick={() => {
                            audio.playUiClick(480);
                            setOpenAiBattleId(null);
                          }}
                          className="py-1 px-2 text-[10px] uppercase tracking-wider border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid={`ai-battle-bar-${b.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.playUiClick(640);
                      setOpenAiBattleId((prev) => (prev === b.id ? null : b.id));
                    }}
                    className="group cursor-pointer flex flex-col items-center bg-[#060b16]/90 border border-amber-400/75 hover:border-white px-2 py-1 shadow-lg min-w-[120px]"
                  >
                    <div className="w-full flex items-center justify-between gap-1.5 text-[8px] font-mono-hud font-bold uppercase leading-none mb-1">
                      <span data-btl-pct-a="" style={{ color: colA }}>{pctA}%</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-200">
                        <Swords className="w-2.5 h-2.5" />
                        <span data-btl-prog="">{domPct}%</span>
                      </span>
                      <span data-btl-pct-b="" style={{ color: colB }}>{pctB}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-900 border border-slate-700 flex overflow-hidden">
                      <div data-btl-bar-a="" style={{ width: `${pctA}%`, backgroundColor: colA }} className="h-full transition-all duration-150" />
                      <div data-btl-bar-b="" style={{ width: `${pctB}%`, backgroundColor: colB }} className="h-full transition-all duration-150" />
                    </div>
                    <div className="text-[7px] font-mono-hud uppercase tracking-wider text-slate-300 group-hover:text-amber-200 mt-0.5">
                      {hasFleetOnSite ? 'Ready to Join' : enRouteFleet ? 'En Route' : 'Send Fleet'}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {mapError && (
            <div role="alert" className="absolute inset-0 z-20 flex items-center justify-center bg-[#04070e]/95 p-6">
              <div className="max-w-md w-full border border-red-500/50 bg-[#0b1220] p-5 text-center space-y-3">
                <div className="text-xs font-mono-hud uppercase tracking-[0.2em] text-red-400">
                  3D Map Error
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">{mapError}</p>
                <p className="text-xs text-slate-400">
                  Check that WebGL is enabled in your browser, or retry. Your campaign save has not been deleted.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    audio.playUiClick();
                    setMountAttempt((n) => n + 1);
                  }}
                  className="hud-btn px-4 py-2 text-xs uppercase tracking-wider cursor-pointer"
                >
                  Retry 3D Map
                </button>
              </div>
            </div>
          )}

          {/* Top-left Reset View + Hints */}
          <div className="absolute top-2 left-2 md:top-3 md:left-3 flex items-center gap-1 sm:gap-1.5 md:gap-2 flex-nowrap z-10">
            {!planetPanelOpen && (
              <button
                type="button"
                onClick={() => {
                  audio.playUiClick();
                  if (!isDesktopViewport) {
                    setMinimapOpen(false);
                    setQueueOpen(false);
                  }
                  setPlanetPanelOpen(true);
                }}
                className="hud-btn px-2 sm:px-2.5 py-1.5 text-[10.5px] sm:text-[11px] uppercase tracking-wider cursor-pointer"
              >
                Planet
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audio.playUiClick();
                map3dRef.current?.resetView();
              }}
              className="hud-btn px-2 sm:px-2.5 py-1.5 text-[10.5px] sm:text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset View</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audio.playUiClick();
                setMinimapOpen((v) => {
                  const next = !v;
                  if (next && !isDesktopViewport) {
                    setPlanetPanelOpen(false);
                    setQueueOpen(false);
                  }
                  return next;
                });
              }}
              className={`md:hidden px-2 py-1.5 text-[10.5px] uppercase tracking-wider flex items-center gap-1 border cursor-pointer ${
                minimapOpen ? 'bg-sky-700/60 border-sky-400 text-white' : 'hud-btn'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Map
            </button>
          </div>

          {/* Contextual Portrait Comms Transmission */}
          {commsAnim.rendered && (
            <div className={`absolute top-14 left-2 sm:left-3 max-w-[calc(100vw-16px)] z-30 pointer-events-none ${commsAnim.exiting ? 'anim-exit-left' : ''}`}>
              <CommsBanner message={commsAnim.rendered} onDismiss={onDismissComms} />
            </div>
          )}

          {/* Alerts Banner (top-right inside map) */}
          {(activeAlerts.length > 0 || campaign.constructionPaused?.[pf]) && (
            <div className="absolute top-12 right-2 left-2 md:left-auto md:top-3 md:right-3 flex flex-col gap-1.5 max-w-[calc(100%-16px)] sm:max-w-xs pointer-events-none z-10">
              {campaign.constructionPaused?.[pf] && (
                <div className="flex items-center gap-2 px-3 py-1.5 border border-red-500/70 bg-red-950/85 text-[11px] text-red-100">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-300 shrink-0" />
                  <span>Construction paused — treasury at 0 under upkeep</span>
                </div>
              )}
              {activeAlerts.map((al) => (
                <div
                  key={al.id}
                  onClick={() => {
                    if (al.sectorId) {
                      campaign.selectedSectorId = al.sectorId;
                      map3dRef.current?.focusSector(al.sectorId, 'sector');
                      onCampaignChange();
                    }
                  }}
                  className={`pointer-events-auto cursor-pointer flex items-center gap-2 px-3 py-1.5 border text-[11px] ${
                    al.kind === 'incoming_fleet' || al.kind === 'moon_attacked'
                      ? 'border-amber-400/70 bg-amber-950/85 text-amber-100'
                      : 'border-slate-600 bg-[#0a1220]/90 text-slate-200'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{al.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Bottom-left System Minimap (collapsible to top-left on mobile) */}
          <div className={`${minimapOpen ? 'block' : 'hidden'} md:block absolute top-12 left-2 md:top-auto md:bottom-3 md:left-3 z-20 md:z-auto hud-scan-panel hud-scan-vertical ${scanClass} anim-enter-left`}>
            <SystemMinimap
              campaign={campaign}
              targetingFleetId={targetingFleetId}
              onFocusSector={(secId) => {
                audio.playUiClick();
                campaign.selectedSectorId = secId;
                map3dRef.current?.focusSector(secId, 'sector');
                onCampaignChange();
              }}
            />
          </div>

          {/* Feedback Toast */}
          {feedbackAnim.rendered && (
            <div
              className={`absolute top-14 left-1/2 -translate-x-1/2 border border-amber-400/60 bg-[#0a1220]/95 px-4 py-1.5 text-xs text-amber-200 pointer-events-none z-20 whitespace-nowrap hud-scan-panel hud-scan-thanaric ${
                feedbackAnim.exiting ? 'anim-exit-top' : 'anim-enter-top'
              }`}
            >
              {feedbackAnim.rendered}
            </div>
          )}

          {/* Decoupled Selected Fleet Command Bar (bottom-center, clear of minimap) */}
          {fleetAnim.rendered && (() => {
            const selectedFleet = fleetAnim.rendered;
            const fleetAdmIds = getFleetAdmiralIds(selectedFleet);
            const fleetAdmirals = fleetAdmIds
              .map((id) => getAdmiralProfile(id))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));
            const fltCap = getFleetCommandCap(selectedFleet);
            const fltUsed = calculateFleetSupplyUsed(selectedFleet, campaign.buildQueues[pf]);
            const isDelegated = Boolean(selectedFleet.delegated);
            const pendingFleetBuilds = campaign.buildQueues[pf].filter(
              (q) => q.kind === 'unit' && q.targetFleetId === selectedFleet.id
            ).length;
            const isStanding = Boolean(selectedFleet.isStandingArmy);
            const friendlyStationedSameSector = !selectedFleet.movingToSectorId && !isDelegated && !isStanding
              ? campaign.fleets.filter(
                  (f) =>
                    f.faction === pf &&
                    f.sectorId === selectedFleet.sectorId &&
                    !f.movingToSectorId &&
                    !f.delegated &&
                    !f.isStandingArmy &&
                    f.ships.length > 0
                )
              : [];
            const canCombineHere = !isDelegated && !isStanding && friendlyStationedSameSector.length >= 2;
            const hasMergeablePartner =
              canCombineHere &&
              friendlyStationedSameSector.some((f) => {
                if (f.id === selectedFleet.id) return false;
                const merged = new Set([...getFleetAdmiralIds(selectedFleet), ...getFleetAdmiralIds(f)]);
                return merged.size <= MAX_ADMIRALS_PER_FLEET;
              });
            const fleetSec = campaign.sectors[selectedFleet.sectorId];
            const canRecruitHere =
              !isDelegated &&
              !selectedFleet.movingToSectorId &&
              fleetSec?.owner === pf &&
              (fleetSec?.hasBase || fleetSec?.structures.includes('military_academy'));

            const classRank: Record<ShipClass, number> = {
              capital: 0,
              cruiser: 1,
              frigate: 2,
              corvette: 3,
              bomber: 4,
              fighter: 5,
              interceptor: 6,
              base: 7,
              structure: 8,
            };
            const unitGroupsMap = new Map<
              string,
              { unitId: string; count: number; hullSum: number; classRank: number; classLabel: string; name: string }
            >();
            for (const s of selectedFleet.ships) {
              const def = UNITS[s.unitId];
              const existing = unitGroupsMap.get(s.unitId);
              if (existing) {
                existing.count += 1;
                existing.hullSum += s.hullRatio;
              } else {
                const cls: ShipClass = def?.shipClass ?? 'corvette';
                unitGroupsMap.set(s.unitId, {
                  unitId: s.unitId,
                  count: 1,
                  hullSum: s.hullRatio,
                  classRank: classRank[cls] ?? 9,
                  classLabel: cls,
                  name: def?.name ?? s.unitId,
                });
              }
            }
            const unitGroups = Array.from(unitGroupsMap.values()).sort(
              (a, b) => a.classRank - b.classRank || b.count - a.count || a.name.localeCompare(b.name)
            );
            const mainAdmiral = fleetAdmirals[0] ?? null;
            const secondaryAdmirals = fleetAdmirals.slice(1);
            const factionAccent = FACTIONS[pf]?.accentColor ?? '#38bdf8';

            return (
            <div
              className={`${!isDesktopViewport && planetPanelOpen ? 'hidden' : ''} absolute bottom-2 md:bottom-3 left-1/2 -translate-x-1/2 md:left-[206px] md:right-[286px] md:translate-x-0 md:mx-auto w-[calc(100%-16px)] md:w-auto max-w-[680px] max-h-[52dvh] md:max-h-none overflow-y-auto md:overflow-visible hud-scroll border border-slate-600/90 bg-[#080e19]/95 p-2.5 shadow-2xl z-10 hud-scan-panel ${scanClass} ${
                fleetAnim.exiting ? 'anim-exit-bottom' : 'anim-enter-bottom'
              }`}
            >
              {/* Compact Fleet Header + Sub-Tabs (Orders / Admirals — Routes removed) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-hud uppercase tracking-wider text-amber-300 flex items-center gap-1.5 flex-wrap">
                    <span>Fleet · {selectedFleet.ships.length} ships</span>
                    <span className={fltUsed > fltCap ? 'text-red-400' : 'text-sky-300'}>
                      Cmd {fltUsed}/{fltCap}
                    </span>
                    {selectedFleet.blockading && !selectedFleet.movingToSectorId && (
                      <span className="px-1.5 py-px text-[8.5px] font-mono-hud uppercase border border-red-400/80 bg-red-950/75 text-red-200">
                        BLOCKADING
                      </span>
                    )}
                    {selectedFleet.isStandingArmy && (
                      <span className="px-1.5 py-px text-[8.5px] font-mono-hud uppercase border border-amber-400/80 bg-amber-950/80 text-amber-200">
                        STANDING
                      </span>
                    )}
                    {selectedFleet.delegated && (
                      <span
                        className={`px-1.5 py-px text-[8.5px] font-mono-hud uppercase border ${
                          pf === 'thanaric'
                            ? 'border-orange-400/80 bg-orange-950/75 text-orange-200'
                            : pf === 'xyntaria'
                              ? 'border-lime-400/80 bg-lime-950/75 text-lime-200'
                              : pf === 'dronos'
                                ? 'border-yellow-400/80 bg-yellow-950/75 text-yellow-200'
                                : pf === 'kurax'
                                  ? 'border-purple-400/80 bg-purple-950/75 text-purple-200'
                                  : 'border-teal-400/80 bg-teal-950/75 text-teal-200'
                        }`}
                      >
                        AUTO AI
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {selectedFleet.movingToSectorId
                      ? `Transit: ${SECTOR_BY_ID[selectedFleet.originSectorId ?? selectedFleet.sectorId]?.name ?? ''} → ${SECTOR_BY_ID[selectedFleet.movingToSectorId]?.name ?? ''} (${Math.ceil((1 - selectedFleet.travelProgress) * selectedFleet.travelDuration)}s)`
                      : `Orbiting ${SECTOR_BY_ID[selectedFleet.sectorId]?.name ?? selectedFleet.sectorId}`}
                  </div>
                </div>

                {/* Close */}
                <div className="flex items-center gap-1 shrink-0 ml-auto">
                  <button
                    type="button"
                    aria-label="Deselect fleet"
                    onClick={() => {
                      audio.playUiClick();
                      selectFleet(null);
                    }}
                    className="hud-btn p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Fleet Roster: Admiral Portraits + Inline Add Slot + Unit Thumbnail Cards + Actions */}
              <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-2">
                {/* Visual Roster Strip: Main Admiral (larger) -> Secondary Admirals -> Add Admiral Slot -> Ship Unit Cards */}
                <div className="flex items-end gap-2 overflow-x-auto hud-scroll pb-1">
                  {/* Main Fleet Admiral (far left, noticeably larger for emphasis) */}
                    {mainAdmiral ? (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playUiClick(580);
                          setSelectedAdmiralId((prev) => (prev === mainAdmiral.id ? null : mainAdmiral.id));
                        }}
                        title={`Main Admiral: ${mainAdmiral.name} (${mainAdmiral.rankLabel}) · Cap +${mainAdmiral.maxCommandPoints} · Morale +${mainAdmiral.moraleBonus}`}
                        className={`relative w-[70px] h-[86px] shrink-0 bg-slate-950 overflow-hidden cursor-pointer group ${
                          selectedAdmiralId === mainAdmiral.id ? 'border-2 ring-1 ring-amber-300/70' : 'border-2'
                        }`}
                        style={{ borderColor: mainAdmiral.accentColor }}
                      >
                        <img
                          src={mainAdmiral.src}
                          alt={mainAdmiral.name}
                          draggable={false}
                          className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-1 pt-3 pb-0.5 text-center">
                          <div
                            className="text-[7.5px] font-mono-hud font-bold uppercase tracking-widest leading-none"
                            style={{ color: mainAdmiral.accentColor }}
                          >
                            Flagship
                          </div>
                          <div className="text-[8.5px] font-semibold text-slate-100 truncate leading-tight mt-0.5">
                            {mainAdmiral.name.split(' ').slice(-1)[0]}
                          </div>
                        </div>
                      </button>
                    ) : !canRecruitHere ? (
                      <div
                        title="No Admiral attached to this fleet. Move to a friendly Base or Military Academy to employ one."
                        className="w-[70px] h-[86px] shrink-0 border border-dashed border-amber-500/40 bg-slate-950/60 flex flex-col items-center justify-center gap-1 px-1 text-center"
                      >
                        <UserPlus className="w-4 h-4 text-amber-300/45" />
                        <span className="text-[8px] font-mono-hud uppercase tracking-wider text-amber-200/60 leading-tight">
                          No Adm
                        </span>
                      </div>
                    ) : null}

                    {/* Secondary Admirals (slightly smaller than Main Admiral) */}
                    {secondaryAdmirals.map((adm) => (
                      <button
                        key={adm.id}
                        type="button"
                        onClick={() => {
                          audio.playUiClick(580);
                          setSelectedAdmiralId((prev) => (prev === adm.id ? null : adm.id));
                        }}
                        title={`Secondary Admiral: ${adm.name} (${adm.rankLabel}) · Cap +${adm.maxCommandPoints} · Morale +${adm.moraleBonus}`}
                        className={`relative w-[52px] h-[64px] shrink-0 border bg-slate-950 overflow-hidden cursor-pointer group ${
                          selectedAdmiralId === adm.id ? 'ring-1 ring-amber-300/80' : ''
                        }`}
                        style={{ borderColor: adm.accentColor }}
                      >
                        <img
                          src={adm.src}
                          alt={adm.name}
                          draggable={false}
                          className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-0.5 pt-2 pb-0.5 text-center">
                          <div className="text-[7.5px] font-mono-hud text-slate-200 truncate leading-tight">
                            {adm.name.split(' ').slice(-1)[0]}
                          </div>
                        </div>
                      </button>
                    ))}

                    {/* Inline Add Admiral Slot (shown right of active admiral(s) when a slot is open) */}
                    {canRecruitHere && fleetAdmirals.length < MAX_ADMIRALS_PER_FLEET && (
                      <button
                        type="button"
                        data-testid="toggle-admiral-picker-btn"
                        aria-label="Add Admiral"
                        onClick={() => {
                          audio.playUiClick();
                          setShowRecruitModal(true);
                        }}
                        title={`Add Admiral (${fleetAdmirals.length}/${MAX_ADMIRALS_PER_FLEET} slots filled)`}
                        className={`${
                          mainAdmiral ? 'w-[52px] h-[64px]' : 'w-[70px] h-[86px]'
                        } shrink-0 border border-dashed border-amber-400/70 bg-amber-950/30 hover:bg-amber-900/45 hover:border-amber-300 flex flex-col items-center justify-center gap-1 px-1 text-center cursor-pointer transition-colors`}
                      >
                        <UserPlus className={`${mainAdmiral ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-amber-300`} />
                        <span className="text-[7.5px] font-mono-hud uppercase tracking-wider text-amber-200 leading-tight">
                          Add Adm
                        </span>
                      </button>
                    )}

                    {/* Vertical Hairline Divider between Command Officers and Ship Cards */}
                    <div className="self-stretch w-px bg-slate-700/80 my-1 shrink-0" />

                    {/* Ship Unit Cards (3D Thumbnails + Ship Counts) */}
                    <div className="flex items-end gap-1.5 min-w-0">
                      {unitGroups.map((grp) => (
                        <FleetUnitThumb
                          key={grp.unitId}
                          unitId={grp.unitId}
                          name={grp.name}
                          classLabel={grp.classLabel}
                          count={grp.count}
                          avgHullPct={Math.round((grp.hullSum / grp.count) * 100)}
                          accentColor={factionAccent}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isDelegated ? (
                      fleetAdmirals.length > 0 && (
                        <button
                          type="button"
                          data-testid="toggle-fleet-delegate-btn"
                          title="Deactivate Autonomous AI to regain manual control"
                          onClick={() => {
                            const err = toggleFleetDelegation(campaign, selectedFleet.id);
                            if (err) notify(err);
                            else {
                              audio.playOrderConfirm();
                              saveCampaignToStorage(campaign);
                              notify('Returned fleet to manual command.');
                            }
                            onCampaignChange();
                          }}
                          className={`px-2.5 py-1 text-[10.5px] uppercase tracking-wider border font-semibold cursor-pointer ${
                            pf === 'thanaric'
                              ? 'border-orange-400 bg-orange-950/75 hover:bg-orange-900/80 text-orange-100'
                              : pf === 'xyntaria'
                                ? 'border-lime-400 bg-lime-950/75 hover:bg-lime-900/80 text-lime-100'
                                : pf === 'dronos'
                                  ? 'border-yellow-400 bg-yellow-950/75 hover:bg-yellow-900/80 text-yellow-100'
                                  : pf === 'kurax'
                                    ? 'border-fuchsia-400 bg-fuchsia-950/75 hover:bg-fuchsia-900/80 text-fuchsia-100'
                                    : 'border-teal-400 bg-teal-950/75 hover:bg-teal-900/80 text-teal-100'
                          }`}
                        >
                          AI Active (Take Manual)
                        </button>
                      )
                    ) : selectedFleet.movingToSectorId ? (
                      <button
                        type="button"
                        onClick={() => {
                          const err = recallMovingFleet(campaign, selectedFleet.id);
                          if (err) notify(err);
                          else {
                            audio.playOrderConfirm();
                            saveCampaignToStorage(campaign);
                          }
                          onCampaignChange();
                        }}
                        className="hud-btn px-2.5 py-1 text-[10.5px] uppercase tracking-wider text-amber-200 border-amber-400/60 cursor-pointer"
                      >
                        Recall Fleet
                      </button>
                    ) : targetingFleetId === selectedFleet.id ? (
                      <>
                        {previewDestId && (
                          <button
                            type="button"
                            disabled={previewLaneCheck !== null && !previewLaneCheck.allowed}
                            onClick={confirmFleetMove}
                            className="px-2.5 py-1 text-[10.5px] uppercase tracking-wider flex items-center gap-1 bg-emerald-700 hover:bg-emerald-600 disabled:bg-slate-800 disabled:border-red-500/50 disabled:text-red-300 border border-emerald-400 text-white font-semibold cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Check className="w-3 h-3" />
                            {previewLaneCheck && !previewLaneCheck.allowed
                              ? 'Blocked'
                              : `Confirm Move (${selectedShipCountForSplit})${previewEta !== null ? ` · ${Math.ceil(previewEta)}s` : ''}`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setTargetingFleetId(null);
                            setPreviewDestId(null);
                          }}
                          className="hud-btn px-2.5 py-1 text-[10.5px] uppercase tracking-wider cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            audio.playUiClick();
                            resetSplitSelection(selectedFleet.ships);
                            setTargetingFleetId(selectedFleet.id);
                            setPreviewDestId(null);
                            notify('Click a connected planet on the map to preview route.');
                          }}
                          className="px-2.5 py-1 text-[10.5px] uppercase tracking-wider flex items-center gap-1 bg-sky-800 hover:bg-sky-700 border border-sky-400 text-white font-semibold cursor-pointer"
                        >
                          <Navigation className="w-3 h-3" />
                          Move
                        </button>
                        <button
                          type="button"
                          data-testid="toggle-fleet-blockade-btn"
                          title="Blockade connected hostile/neutral hyperlanes: plunders enemy trade convoys, slows enemy transit (+65%), and cuts rival trade (-35%)"
                          onClick={() => {
                            const err = toggleFleetBlockade(campaign, selectedFleet.id);
                            if (err) notify(err);
                            else {
                              audio.playOrderConfirm();
                              saveCampaignToStorage(campaign);
                              notify(
                                selectedFleet.blockading
                                  ? 'Hyperlane blockade established.'
                                  : 'Hyperlane blockade lifted.'
                              );
                            }
                            onCampaignChange();
                          }}
                          className={`px-2.5 py-1 text-[10.5px] uppercase tracking-wider border cursor-pointer ${
                            selectedFleet.blockading
                              ? 'border-red-400 bg-red-950/75 text-red-100 font-semibold'
                              : 'hud-btn text-slate-200 hover:border-red-400/70'
                          }`}
                        >
                          {selectedFleet.blockading ? 'Blockading' : 'Blockade'}
                        </button>
                        {canCombineHere && (
                          <button
                            type="button"
                            data-testid="combine-fleets-btn"
                            disabled={!hasMergeablePartner}
                            title={
                              hasMergeablePartner
                                ? `Combine fleets in this sector (max ${MAX_ADMIRALS_PER_FLEET} Admirals per fleet)`
                                : `Fleet limit is ${MAX_ADMIRALS_PER_FLEET} Admirals max per fleet`
                            }
                            onClick={() => {
                              const err = combineFleetsInSector(campaign, pf, selectedFleet.sectorId, selectedFleet.id);
                              if (err) notify(err);
                              else {
                                audio.playOrderConfirm();
                                saveCampaignToStorage(campaign);
                                notify(`Combined fleets under one command (max ${MAX_ADMIRALS_PER_FLEET} Admirals).`);
                              }
                              onCampaignChange();
                            }}
                            className="px-2 py-1 text-[10.5px] uppercase tracking-wider flex items-center gap-1 border border-emerald-400/70 bg-emerald-950/60 hover:bg-emerald-900/70 disabled:opacity-40 text-emerald-100 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Users className="w-3 h-3" />
                            Combine ({friendlyStationedSameSector.length})
                          </button>
                        )}
                        {(() => {
                          const needsRepair = selectedFleet.ships.some(
                            (s) => s.hullRatio < 0.99 || s.armorRatio < 0.99 || s.shieldRatio < 0.99 || s.subsystemEngine < 99 || s.subsystemWeapon < 99
                          );
                          const repairCost = ECONOMY_CONFIG.alloyActions.fieldRepairCost;
                          if (!needsRepair) return null;
                          return (
                            <button
                              type="button"
                              data-testid="fleet-alloy-repair-btn"
                              disabled={alloys < repairCost}
                              onClick={() => {
                                const err = repairFleetWithAlloys(campaign, selectedFleet.id);
                                if (err) notify(err);
                                else {
                                  audio.playOrderConfirm();
                                  saveCampaignToStorage(campaign);
                                  notify(`Field repairs completed (-${repairCost} Al).`);
                                }
                                onCampaignChange();
                              }}
                              className="px-2 py-1 text-[10.5px] uppercase tracking-wider flex items-center gap-1 border border-cyan-400/80 bg-cyan-950/65 hover:bg-cyan-900/75 disabled:opacity-40 text-cyan-100 cursor-pointer disabled:cursor-not-allowed"
                              title="Spend Aluminum to restore hull, armor, shields, and subsystems"
                            >
                              <Wrench className="w-3 h-3" />
                              Repair ({repairCost} Al)
                            </button>
                          );
                        })()}
                        {fleetAdmirals.length > 0 && (
                          <button
                            type="button"
                            data-testid="toggle-fleet-delegate-btn"
                            title="Delegate command to Autonomous AI"
                            onClick={() => {
                              const err = toggleFleetDelegation(campaign, selectedFleet.id);
                              if (err) notify(err);
                              else {
                                audio.playOrderConfirm();
                                saveCampaignToStorage(campaign);
                                setTargetingFleetId(null);
                                setPreviewDestId(null);
                                setShowSplitList(false);
                                notify('Admiral placed on Autonomous AI command.');
                              }
                              onCampaignChange();
                            }}
                            className="hud-btn px-2 py-1 text-[10.5px] uppercase tracking-wider border text-slate-200 hover:border-emerald-400/70 cursor-pointer"
                          >
                            Delegate AI
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            audio.playUiClick();
                            setShowSplitList((v) => !v);
                          }}
                          className="hud-btn px-2 py-1 text-[10.5px] uppercase tracking-wider cursor-pointer"
                        >
                          {showSplitList ? 'Hide Split' : `Split (${selectedShipCountForSplit}/${selectedFleet.ships.length})`}
                        </button>
                      </>
                    )}
                  </div>

                  {targetingFleetId === selectedFleet.id && (
                    <div
                      className={`pt-1.5 border-t border-slate-800/80 text-[10.5px] flex items-center justify-between gap-2 ${
                        previewLaneCheck && !previewLaneCheck.allowed ? 'text-red-300' : 'text-emerald-300'
                      }`}
                    >
                      <span>
                        {previewDestId
                          ? previewLaneCheck && !previewLaneCheck.allowed
                            ? `Route blocked: ${previewLaneCheck.reason}`
                            : `Preview: ${SECTOR_BY_ID[previewDestId]?.name} · ETA ${previewEta !== null ? `${Math.ceil(previewEta)}s` : '—'}`
                          : 'Click any connected planet on map/minimap to preview route.'}
                      </span>
                      <span className="text-slate-400 text-[9.5px] font-mono-hud shrink-0">ESC cancel</span>
                    </div>
                  )}

                  {isDelegated && (
                    <div
                      data-testid="delegated-fleet-lock-banner"
                      className="text-[10.5px] text-slate-300 flex items-center justify-between gap-2"
                    >
                      <span>Autonomous AI active — stabilizes borders, repairs fleet & expands locally.</span>
                      {pendingFleetBuilds > 0 && (
                        <span className="text-[9.5px] font-mono-hud uppercase px-1.5 py-0.5 border border-amber-400/60 bg-amber-950/60 text-amber-200 shrink-0">
                          {pendingFleetBuilds} Building
                        </span>
                      )}
                    </div>
                  )}

                  {!isDelegated && showSplitList && !selectedFleet.movingToSectorId && (
                    <div className="pt-1.5 border-t border-slate-800">
                      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                        <span>Select ships to dispatch (split fleet)</span>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => resetSplitSelection(selectedFleet.ships)} className="text-sky-300 hover:underline cursor-pointer">
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const empty: Record<string, boolean> = {};
                              for (const s of selectedFleet.ships) empty[s.id] = false;
                              setSplitShipIds(empty);
                            }}
                            className="text-slate-400 hover:underline cursor-pointer"
                          >
                            None
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1 max-h-24 overflow-y-auto hud-scroll">
                        {selectedFleet.ships.map((s) => {
                          const checked = splitShipIds[s.id] !== false;
                          return (
                            <label
                              key={s.id}
                              className="flex items-center gap-1.5 px-2 py-0.5 text-[10.5px] border border-slate-800 bg-slate-900/60 cursor-pointer hover:border-slate-600"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => setSplitShipIds((prev) => ({ ...prev, [s.id]: e.target.checked }))}
                                className="accent-sky-400"
                              />
                              <span className="truncate text-slate-200">{UNITS[s.unitId]?.name ?? s.unitId}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {selectedAdmiralId && (() => {
                    const focusedAdm = fleetAdmirals.find((a) => a.id === selectedAdmiralId);
                    if (!focusedAdm) return null;
                    return (
                      <div className="flex items-center justify-between gap-2 px-2 py-1 border border-slate-700/80 bg-slate-900/80">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={focusedAdm.src}
                            alt={focusedAdm.name}
                            className="w-6 h-6 object-cover object-top border shrink-0 bg-slate-950"
                            style={{ borderColor: focusedAdm.accentColor }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-100 truncate">{focusedAdm.name}</span>
                              <span className="text-[9px] font-mono-hud uppercase shrink-0" style={{ color: focusedAdm.accentColor }}>
                                {focusedAdm.rankLabel}
                              </span>
                            </div>
                            <div className="text-[9px] font-mono-hud text-emerald-300/90 truncate">
                              Cap +{focusedAdm.maxCommandPoints} · Morale +{focusedAdm.moraleBonus}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {!isDelegated && fleetAdmirals.length >= 2 && !selectedFleet.movingToSectorId && (
                            <button
                              type="button"
                              data-testid={`split-admiral-${focusedAdm.id}`}
                              onClick={() => {
                                const pickedShipIds = Object.entries(splitShipIds)
                                  .filter(([, checked]) => checked)
                                  .map(([id]) => id);
                                const res = splitAdmiralFromFleet(
                                  campaign,
                                  selectedFleet.id,
                                  focusedAdm.id,
                                  showSplitList ? pickedShipIds : []
                                );
                                if (res.error) notify(res.error);
                                else {
                                  audio.playOrderConfirm();
                                  saveCampaignToStorage(campaign);
                                  setSelectedAdmiralId(null);
                                  notify(`${focusedAdm.name} detached with their Command Ship.`);
                                }
                                onCampaignChange();
                              }}
                              className="px-2 py-0.5 text-[9.5px] uppercase tracking-wider border border-sky-500/60 bg-sky-950/50 hover:bg-sky-900/70 text-sky-200 cursor-pointer"
                            >
                              Split
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Close admiral details"
                            onClick={() => setSelectedAdmiralId(null)}
                            className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })()}
              </div>
            </div>
            );
          })()}
          {/* Separate Collapsible Right-Side Stack: Create Fleet + Production Queue */}
          <div className="absolute top-2 right-2 md:top-auto md:bottom-3 md:right-3 z-20 flex flex-row md:flex-col gap-1.5 items-start md:items-end">
            <button
              type="button"
              data-testid="create-fleet-btn"
              onClick={() => {
                audio.playUiClick(620);
                const academyPlanets = Object.values(campaign.sectors).filter(
                  (s) => s.owner === pf && s.structures.includes('military_academy')
                );
                const hasActiveFleet = campaign.fleets.some(
                  (f) => f.faction === pf && f.ships.length > 0
                );
                const fallbackPlanets = hasActiveFleet
                  ? []
                  : Object.values(campaign.sectors)
                      .filter((s) => s.owner === pf)
                      .sort((a, b) => Number(b.hasBase) - Number(a.hasBase));
                setCfSectorId(academyPlanets[0]?.id ?? fallbackPlanets[0]?.id ?? '');
                setCfSelectedAdms([]);
                setCfName('');
                setShowCreateFleetModal(true);
              }}
              className="w-auto md:w-[264px] px-2 sm:px-3 py-1.5 md:py-2 flex items-center justify-center gap-1.5 md:gap-2 text-[10px] sm:text-[10.5px] font-bold font-mono-hud uppercase tracking-[0.12em] md:tracking-[0.14em] border border-amber-400/75 bg-amber-950/85 hover:bg-amber-900/90 text-amber-100 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="sm:hidden">Fleet</span>
              <span className="hidden sm:inline">Create Fleet</span>
            </button>
            <div
              data-testid="production-queue-panel"
              className="relative w-auto md:w-[264px] border border-slate-700/85 bg-[#090f1a]/95 shadow-2xl md:overflow-hidden"
            >
            <button
              type="button"
              onClick={() => {
                setQueueOpen((v) => {
                  const next = !v;
                  if (next && !isDesktopViewport) {
                    setPlanetPanelOpen(false);
                    setMinimapOpen(false);
                  }
                  return next;
                });
              }}
              className="w-full px-2 sm:px-3 py-1.5 md:py-2 flex items-center justify-between gap-1.5 sm:gap-2 text-[10px] font-mono-hud uppercase tracking-[0.12em] sm:tracking-[0.16em] text-slate-200 bg-[#0d1526] hover:bg-[#131e36] cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-1.5 sm:gap-2">
                <span className="sm:hidden">Q ({campaign.buildQueues[pf].length})</span>
                <span className="hidden sm:inline">Production Queue ({campaign.buildQueues[pf].length})</span>
                {campaign.constructionPaused?.[pf] && (
                  <span className="text-red-400 font-bold">PAUSED</span>
                )}
              </span>
              {queueOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronUp className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {queueOpen && (
              <div className="absolute right-0 top-full mt-1 w-[min(272px,calc(100vw-16px))] md:static md:mt-0 md:w-full bg-[#090f1a]/98 border border-slate-700/90 md:border-0 md:border-t md:border-slate-800 shadow-2xl md:shadow-none p-2.5 max-h-48 overflow-y-auto hud-scroll space-y-2 z-30">
                {campaign.buildQueues[pf].length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1">No active construction orders.</div>
                ) : (
                  campaign.buildQueues[pf].map((item) => {
                    const pct = Math.max(0, Math.min(100, (1 - item.remainingTime / item.totalTime) * 100));
                    return (
                      <div key={item.id} className="text-[11px]">
                        <div className="flex justify-between text-slate-200 font-mono-hud gap-2">
                          <span className="truncate">{item.label}</span>
                          <span className="text-slate-400 shrink-0">{Math.ceil(item.remainingTime)}s</span>
                        </div>
                        <div className="h-1.5 bg-slate-800 mt-0.5 overflow-hidden">
                          <div
                            className={`h-full ${
                              campaign.constructionPaused?.[pf]
                                ? 'bg-red-500'
                                : pf === 'thanaric'
                                  ? 'bg-amber-400'
                                  : pf === 'xyntaria'
                                    ? 'bg-emerald-400'
                                    : pf === 'dronos'
                                      ? 'bg-orange-500'
                                      : pf === 'kurax'
                                        ? 'bg-purple-500'
                                        : 'bg-sky-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Left Planet Detail Overview Sidebar / Mobile Bottom Sheet */}
        {planetPanelOpen && (
        <aside
          data-testid="planet-overview-panel"
          className={`fixed inset-x-2 bottom-2 max-h-[66dvh] z-30 border border-slate-700/90 shadow-2xl md:static md:inset-auto md:max-h-none md:z-auto md:shadow-none md:order-first md:w-[332px] md:border-0 md:border-r md:border-slate-800 shrink-0 bg-[#090f19] flex flex-col overflow-hidden hud-scan-panel hud-scan-vertical ${scanClass} anim-enter-left`}
        >
          <div className="px-3 py-2 border-b border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
                {selectedSec.owner ? `${FACTIONS[selectedSec.owner].shortName} World` : 'Neutral World'}
              </div>
              <div className="flex items-center gap-2">
                <div className="text-[10.5px] font-mono-hud flex gap-2">
                  <span className="text-emerald-400">
                    +{Math.round(selectedSecDef.income * ECONOMY_CONFIG.creditIncomeMultiplier * 10) / 10} cr/s
                  </span>
                  <span className="text-cyan-400">
                    +{ECONOMY_CONFIG.sectorAlloyIncome[selectedSecDef.richness]} al/s
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="close-planet-panel-btn"
                  aria-label="Close planet overview"
                  onClick={() => {
                    audio.playUiClick();
                    setPlanetPanelOpen(false);
                  }}
                  className="p-0.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-0.5">
              <h2 className="text-sm font-bold text-slate-50 truncate">{selectedSecDef.name}</h2>
              {selectedSec.owner !== null && (
                <span className="text-[10px] font-mono-hud text-slate-400 shrink-0">
                  Slots {selectedSec.structures.length}/{selectedSecDef.buildSlots} · Moons {sectorMoons.length}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5 leading-snug line-clamp-1">{selectedSecDef.description}</p>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-300 font-mono-hud flex-wrap">
              <span
                data-testid="sector-intel-badge"
                className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 border ${
                  selectedIntel === 'visible'
                    ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300'
                    : selectedIntel === 'shrouded'
                      ? 'border-slate-500/60 bg-slate-900/70 text-slate-300'
                      : 'border-slate-700 bg-slate-950 text-slate-500'
                }`}
              >
                {selectedIntel === 'visible' ? 'Live Sensors' : selectedIntel === 'shrouded' ? 'Shrouded' : 'Unexplored'}
              </span>
              {selectedSec.hasBase && (
                <span className="text-amber-300 flex items-center gap-1">
                  <Shield className="w-3 h-3" /> Base
                </span>
              )}
              {selectedSec.owner && isSectorBlockaded(campaign, selectedSecDef.id, selectedSec.owner) && (
                <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 border border-red-500/70 bg-red-950/60 text-red-200">
                  Blockaded (-35% Trade)
                </span>
              )}
              {selectedSec.structures.length > 0 && (
                <span className="text-[10px] text-sky-300 truncate">
                  {selectedSec.structures.map((st) => STRUCTURES[st].name).join(' · ')}
                </span>
              )}
            </div>

            {/* Unified Planet Capture Progress Bar (neutral & undefended enemy planets) */}
            {selectedSec.captureProgress > 0 && selectedSec.capturingFaction && (
              <div className="mt-2 border border-sky-500/60 bg-sky-950/30 p-1.5 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider text-sky-200">
                  <span className="font-bold">
                    {FACTIONS[selectedSec.capturingFaction].shortName} Capturing
                  </span>
                  <span>{Math.round(selectedSec.captureProgress)}%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-900 border border-sky-900 overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.max(0, Math.min(100, selectedSec.captureProgress))}%` }}
                  />
                </div>
                <div className="text-[10px] text-sky-200/80">
                  Hold fleet in orbit to claim — enemy fleets can contest.
                </div>
              </div>
            )}

            {/* Stationed & Incoming Fleets */}
            {(playerFleetsHere.length > 0 || enemyFleetsHere.length > 0 || incomingFleetsHere.length > 0) && (
              <div className="mt-2 pt-1.5 border-t border-slate-800/80 space-y-1">
                {playerFleetsHere.map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    data-testid={`fleet-tab-${flt.id}`}
                    onClick={() => {
                      audio.playUiClick();
                      selectFleet(flt.id);
                    }}
                    className={`w-full text-left px-2 py-1 border text-[11px] cursor-pointer flex items-center justify-between gap-2 ${
                      selectedFleet?.id === flt.id
                        ? 'border-amber-400 bg-amber-950/30 text-amber-100'
                        : 'border-slate-700 bg-slate-900/60 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <span className="font-semibold truncate">{formatFleetTabLabel(flt)}</span>
                    <span className="text-[10px] uppercase text-sky-300 shrink-0">
                      {selectedFleet?.id === flt.id ? 'Selected' : 'Select'}
                    </span>
                  </button>
                ))}
                {enemyFleetsHere.map((flt) => (
                  <div
                    key={flt.id}
                    className="px-2 py-1 border border-red-900/60 bg-red-950/30 text-[11px] text-red-200 flex justify-between"
                  >
                    <span>Hostile Fleet</span>
                    <span className="font-mono-hud">{flt.ships.length} ships</span>
                  </div>
                ))}
                {incomingFleetsHere.map((flt) => (
                  <div
                    key={flt.id}
                    className="px-2 py-1 border border-amber-800/50 bg-amber-950/20 text-[10px] font-mono-hud text-amber-200 flex justify-between"
                  >
                    <span>{flt.faction === pf ? 'Inbound Allied' : 'Incoming Hostile'} ({flt.ships.length})</span>
                    <span>ETA {Math.ceil((1 - flt.travelProgress) * flt.travelDuration)}s</span>
                  </div>
                ))}
              </div>
            )}

            {/* Quick "Send Fleet Here" from Sector Inspector when an adjacent idle fleet can enter */}
            {(() => {
              const adjFleets = campaign.fleets.filter(
                (f) =>
                  f.faction === pf &&
                  !f.movingToSectorId &&
                  f.ships.length > 0 &&
                  f.sectorId !== selectedSecDef.id &&
                  selectedSecDef.neighbors.includes(f.sectorId) &&
                  canMoveFleetAlongLane(campaign, pf, f.sectorId, selectedSecDef.id).allowed
              );
              if (adjFleets.length === 0) return null;
              return (
                <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1">
                  <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-300/90">
                    Dispatch Nearby Fleet Here
                  </div>
                  {adjFleets.slice(0, 2).map((flt) => {
                    const eta = computeTravelDurationFromDistance(getSectorDistance(flt.sectorId, selectedSecDef.id));
                    return (
                      <button
                        key={`send_${flt.id}`}
                        type="button"
                        onClick={() => dispatchFleetDirect(flt.id, selectedSecDef.id, false)}
                        className="w-full px-2.5 py-1.5 border border-emerald-500/60 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-100 text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate flex items-center gap-1.5 font-medium">
                          <Navigation className="w-3 h-3 shrink-0" />
                          From {SECTOR_BY_ID[flt.sectorId]?.name ?? flt.sectorId} ({flt.ships.length})
                        </span>
                        <span className="font-mono-hud text-[10px] text-emerald-300 shrink-0">
                          {Math.ceil(eta)}s
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {!selectedSec.owner ? (
            <div
              data-testid="neutral-uncaptured-panel"
              className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2"
            >
              <div className="text-sm font-bold uppercase tracking-[0.22em] text-slate-300">
                Uncaptured
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed max-w-[250px]">
                Move an allied fleet into this neutral sector to capture it and unlock shipyards, orbital structures, and moon operations.
              </p>
            </div>
          ) : (
          <>
          {/* Build Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-800 text-[11px] uppercase tracking-wider">
            {([
              ['ships', 'Ships'],
              ['structures', 'Structures'],
              ['moons', `Moons (${sectorMoons.length})`],
            ] as const).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  audio.playUiClick();
                  setBuildTab(tab);
                }}
                className={`py-2 cursor-pointer border-b-2 transition-colors ${
                  buildTab === tab
                    ? 'border-sky-400 text-white bg-slate-900/70 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto hud-scroll p-3 space-y-2">
            {buildTab === 'ships' && (
              <>
                {!canBuildShipsHere && (
                  <div className="text-xs text-slate-500 p-3 border border-slate-800 text-center">
                    Select your Home Base or a sector with an Orbital Shipyard to construct warships.
                  </div>
                )}
                {canBuildShipsHere && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-hud uppercase tracking-wider text-slate-400">
                      <span>Bays {capSlots.used}/{capSlots.max} · Spd {Math.round(prodMult * 100)}%</span>
                    </div>
                  </div>
                )}

                {/* Streamlined Ship Search + Side-by-Side Status & Class Dropdowns */}
                <div className="space-y-1.5 pb-1.5 border-b border-slate-800/80">
                  <input
                    type="text"
                    value={shipSearch}
                    onChange={(e) => setShipSearch(e.target.value)}
                    placeholder="Search ships..."
                    className="w-full px-2 py-1 text-[11px] bg-[#060b14] border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      aria-label="Filter by unlock status"
                      data-testid="ship-unlock-filter-select"
                      value={unlockFilter}
                      onChange={(e) => setUnlockFilter(e.target.value as BuildUnlockFilter)}
                      className="w-full px-2 py-1 text-[10.5px] uppercase tracking-wider bg-[#060b14] border border-slate-700 text-sky-200 focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="available">Available</option>
                      <option value="researched">Researched</option>
                      <option value="locked">Locked</option>
                    </select>
                    <select
                      aria-label="Filter by ship class"
                      data-testid="ship-class-filter-select"
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                      className="w-full px-2 py-1 text-[10.5px] uppercase tracking-wider bg-[#060b14] border border-slate-700 text-amber-200 focus:outline-none focus:border-sky-400 cursor-pointer"
                    >
                      <option value="all">All Classes</option>
                      <option value="capital">Capital</option>
                      <option value="cruiser">Cruiser</option>
                      <option value="frigate">Frigate</option>
                      <option value="corvette">Corvette</option>
                    </select>
                  </div>
                </div>

                {(() => {
                  const q = shipSearch.trim().toLowerCase();
                  const filtered = buildableUnits.filter((u) => {
                    if (roleFilter !== 'all' && (u.shipClass as ShipClass) !== roleFilter) return false;
                    if (q && !u.name.toLowerCase().includes(q) && !u.role.toLowerCase().includes(q)) return false;
                    const unlocked = isUnitUnlocked(pf, u.id, completedTechs);
                    if (unlockFilter === 'locked') return !unlocked;
                    if (!unlocked) return false;
                    if (unlockFilter === 'researched') return true;
                    // 'available': researched AND affordable AND Admiral fleet room ready
                    const ownedCount = countOwnedAndQueuedUnit(campaign, pf, u.id);
                    const cost = getUnitEffectiveCost(u, ownedCount);
                    const supply = getUnitFleetSupply(u);
                    const capFull = isCapitalShip(u) && capSlots.used >= capSlots.max;
                    const { fleet: host } = findAvailableAdmiralFleet(
                      campaign,
                      pf,
                      selectedSecDef.id,
                      supply,
                      targetBuildFleetId
                    );
                    return (
                      !capFull &&
                      Boolean(host) &&
                      campaign.credits[pf] >= cost.credits &&
                      alloys >= cost.alloys
                    );
                  });
                  if (filtered.length === 0) {
                    return (
                      <div className="text-[11px] text-slate-500 p-3 border border-dashed border-slate-800 text-center">
                        {unlockFilter === 'available' && stationedAdmiralFleetsHere.length === 0
                          ? 'Employ an Admiral at this planet to unlock ship construction.'
                          : `No ships match the selected filter (${unlockFilter}).`}
                      </div>
                    );
                  }
                  return filtered.map((u) => {
                    const unlocked = isUnitUnlocked(pf, u.id, completedTechs);
                    const unlockTech = !unlocked ? getUnlockTechForUnit(pf, u.id) : null;
                    const ownedCount = countOwnedAndQueuedUnit(campaign, pf, u.id);
                    const cost = getUnitEffectiveCost(u, ownedCount);
                    const supply = getUnitFleetSupply(u);
                    const buildTime = getUnitBuildTime(u, prodMult);
                    const isCap = isCapitalShip(u);
                    const capFull = isCap && capSlots.used >= capSlots.max;
                    const { fleet: hostFleet } = findAvailableAdmiralFleet(
                      campaign,
                      pf,
                      selectedSecDef.id,
                      supply,
                      targetBuildFleetId
                    );
                    const disabled =
                      !canBuildShipsHere ||
                      !unlocked ||
                      capFull ||
                      !hostFleet ||
                      campaign.credits[pf] < cost.credits ||
                      alloys < cost.alloys;

                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          const err = queueUnitBuild(
                            campaign,
                            pf,
                            u.id,
                            selectedSecDef.id,
                            targetBuildFleetId
                          );
                          if (err) notify(err);
                          else {
                            audio.playOrderConfirm();
                            saveCampaignToStorage(campaign);
                            onCampaignChange();
                          }
                        }}
                        className="w-full text-left p-2.5 border border-slate-800 hover:border-slate-600 disabled:opacity-45 bg-slate-900/50 cursor-pointer disabled:cursor-not-allowed flex justify-between items-center gap-2.5"
                      >
                        <div className="w-9 h-9 shrink-0 bg-[#050a14] border border-slate-800/90 flex items-center justify-center">
                          <ShipClassDecal unit={u} size={20} showCode />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {u.name}
                            {isCap && <span className="ml-1.5 text-[9px] text-amber-300 uppercase">Cap</span>}
                            {isEscalatingUnit(u.id) && ownedCount > 0 && (
                              <span className="ml-1 text-[9px] text-orange-300">+{ownedCount * 25}%</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {!unlocked
                              ? `Locked · Tech: ${unlockTech?.name ?? 'Research'}`
                              : `${u.role} · Sup ${supply} · ${Math.round(buildTime)}s`}
                          </div>
                        </div>
                        <div className="text-[10px] font-mono-hud shrink-0 text-right">
                          <div className={campaign.credits[pf] >= cost.credits ? 'text-amber-300' : 'text-red-400'}>
                            {cost.credits} cr
                          </div>
                          <div className={alloys >= cost.alloys ? 'text-cyan-300' : 'text-red-400'}>
                            {cost.alloys} al
                          </div>
                        </div>
                      </button>
                    );
                  });
                })()}
              </>
            )}

            {buildTab === 'structures' && (
              <>
                {selectedSec.owner !== pf && (
                  <div className="text-xs text-slate-500 p-3 border border-slate-800 text-center">
                    Capture this world to construct orbital installations.
                  </div>
                )}
                {STRUCTURE_LIST.map((st) => {
                  const queuedCount = campaign.buildQueues[pf].filter(
                    (q) => q.kind === 'structure' && q.sectorId === selectedSecDef.id
                  ).length;
                  const full = selectedSec.structures.length + queuedCount >= selectedSecDef.buildSlots;
                  const alloyCost = st.alloyCost ?? 0;
                  const disabled =
                    selectedSec.owner !== pf ||
                    full ||
                    campaign.credits[pf] < st.cost ||
                    alloys < alloyCost;
                    const isDefStation = st.id === 'defense_station';
                    const hasDefStationHere = isDefStation && selectedSec.structures.includes('defense_station');
                    const defLv = hasDefStationHere ? Math.max(1, selectedSec.defenseStationLevel ?? 1) : 0;
                    const nextLv = defLv + 1;
                    const upgCost = hasDefStationHere && defLv < MAX_DEFENSE_STATION_LEVEL
                      ? getDefenseStationUpgradeCost(nextLv)
                      : null;
                    const garSummary = hasDefStationHere
                      ? getDefenseStationGarrisonSummary(pf, defLv)
                      : [];
                    return (
                      <div key={st.id} className="border border-slate-800 bg-slate-900/55">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            const err = queueStructureBuild(campaign, pf, st.id, selectedSecDef.id);
                            if (err) notify(err);
                            else {
                              audio.playOrderConfirm();
                              saveCampaignToStorage(campaign);
                              onCampaignChange();
                            }
                          }}
                          className="w-full text-left p-2 hover:bg-slate-900/80 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed flex items-start gap-2.5 transition-colors"
                        >
                          <StructureThumbnail structureId={st.id} name={st.name} factionId={pf} />
                          <div className="min-w-0 flex-1">
                            <div className="flex justify-between items-baseline gap-2">
                              <span className="text-xs font-semibold text-slate-100 truncate">
                                {st.name}
                                {hasDefStationHere && (
                                  <span className="ml-1.5 text-[10px] font-mono-hud text-amber-300">
                                    Lv {defLv}/{MAX_DEFENSE_STATION_LEVEL}
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] font-mono-hud shrink-0">
                                <span className={campaign.credits[pf] >= st.cost ? 'text-amber-300' : 'text-red-400'}>
                                  {st.cost} cr
                                </span>
                                {alloyCost > 0 && (
                                  <span className={alloys >= alloyCost ? 'text-cyan-300' : 'text-red-400'}>
                                    {' '}/ {alloyCost} al
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">{st.description}</div>
                            <div className="text-[9.5px] font-mono-hud uppercase tracking-wider text-slate-500 mt-1">
                              Build {st.buildTime}s
                            </div>
                          </div>
                        </button>
                        {isDefStation && hasDefStationHere && selectedSec.owner === pf && (
                          <div className="px-2 pb-2 pt-1 border-t border-slate-800/80 bg-[#070d18] space-y-1.5">
                            <div className="flex items-center justify-between text-[9.5px] font-mono-hud">
                              <span className="text-amber-300 uppercase">
                                Garrison: {getDefenseStationGarrisonLabel(defLv)}
                              </span>
                              <span className="text-slate-400">
                                {garSummary.reduce((sum, g) => sum + g.count, 0)} hulls
                              </span>
                            </div>
                            <div className="text-[9.5px] text-slate-400 leading-snug">
                              {garSummary.map((g) => `${UNITS[g.unitId]?.name ?? g.unitId} ×${g.count}`).join(', ')}
                            </div>
                            {upgCost ? (
                              <button
                                type="button"
                                data-testid="upgrade-defense-station-btn"
                                disabled={campaign.credits[pf] < upgCost.credits || alloys < upgCost.alloys}
                                onClick={() => {
                                  const res = upgradeDefenseStation(campaign, pf, selectedSecDef.id);
                                  if (res.error) notify(res.error);
                                  else {
                                    audio.playOrderConfirm();
                                    notify(`Defense Station upgraded to Lv ${res.level}!`);
                                    onCampaignChange();
                                  }
                                }}
                                className="w-full py-1 px-2 text-[10px] font-mono-hud font-bold uppercase tracking-wider border border-amber-400/70 bg-amber-950/60 hover:bg-amber-900/75 text-amber-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center justify-between"
                              >
                                <span>Upgrade to Lv {nextLv}</span>
                                <span>{upgCost.credits}cr / {upgCost.alloys}al</span>
                              </button>
                            ) : (
                              <div className="text-[9.5px] font-mono-hud uppercase tracking-wider text-emerald-400 text-center py-0.5">
                                Max Defense Tier Reached
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </>
            )}

            {buildTab === 'moons' && (
              <>
                {sectorMoons.length === 0 ? (
                  <div className="text-xs text-slate-500 p-3 border border-slate-800 text-center">
                    This anomaly has no bound moons.
                  </div>
                ) : (
                  sectorMoons.map((mDef) => {
                    const summary = getMoonBonusSummary(campaign, mDef.id);
                    const mState = summary?.state;
                    const meta = MOON_TYPE_META[mDef.type];
                    const isSelectedMoon = campaign.selectedMoonId === mDef.id;
                    const hasPlayerFleetHere = playerFleetsHere.length > 0;
                    const maxMoonLv = ECONOMY_CONFIG.moons.maxUpgradeLevel;
                    const moonLv = Math.max(
                      0,
                      Math.min(maxMoonLv, summary?.level ?? mState?.level ?? (mState?.upgraded ? maxMoonLv : 0))
                    );
                    const upgradeQueued = campaign.buildQueues[pf].some(
                      (q) => q.kind === 'moon_upgrade' && q.moonId === mDef.id
                    );

                    const outputLabel = (() => {
                      const y = summary?.yield;
                      if (!y) return 'Inactive';
                      switch (mDef.type) {
                        case 'mining':
                          return `+${y.credits.toFixed(1)} cr/s · +${y.alloys.toFixed(1)} al/s`;
                        case 'habitat':
                          return `+${Math.round(y.fleetCap)} fleet cap`;
                        case 'refinery':
                          return `+${Math.round(y.repairBonus * 100)}% repair/rearm`;
                        case 'listening_post':
                          return `+${Math.round(y.sensorBonus * 100)}% sensor warning`;
                        case 'shipwright':
                          return `+${Math.round(y.prodSpeedBonus * 100)}% build speed`;
                      }
                    })();

                    return (
                      <div
                        key={mDef.id}
                        className={`p-2.5 border space-y-1.5 ${
                          isSelectedMoon
                            ? 'border-amber-400 bg-slate-900/90'
                            : 'border-slate-800 bg-slate-900/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-slate-100">{mDef.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {meta.label} · {mState?.owner ? FACTIONS[mState.owner].shortName : 'Neutral'} · Lv {moonLv}/{maxMoonLv}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-mono-hud px-1.5 py-0.5 border ${
                              mState && mState.unrestTimer > 0
                                ? 'border-amber-400 text-amber-300'
                                : summary?.activeForParent
                                  ? 'border-emerald-500/60 text-emerald-300'
                                  : 'border-slate-600 text-slate-400'
                            }`}
                          >
                            {mState && mState.unrestTimer > 0
                              ? `UNREST ${Math.ceil(mState.unrestTimer)}s`
                              : summary?.activeForParent
                                ? 'ACTIVE'
                                : 'SEVERED'}
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1" aria-label={`Moon upgrade level ${moonLv} of ${maxMoonLv}`}>
                          {Array.from({ length: maxMoonLv }).map((_, idx) => (
                            <div
                              key={idx}
                              className={`h-1 ${
                                idx < moonLv
                                  ? 'bg-sky-400'
                                  : 'bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="flex justify-between text-[10px] font-mono-hud text-slate-300">
                          <span>{outputLabel}</span>
                          <span>HP {Math.round(mState?.integrity ?? 100)}% · Mil {mState?.militia ?? 0}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {mState?.owner === pf ? (
                            moonLv < maxMoonLv ? (
                              <button
                                type="button"
                                data-testid={`moon-upgrade-btn-${mDef.id}`}
                                disabled={
                                  upgradeQueued ||
                                  campaign.credits[pf] < ECONOMY_CONFIG.moons.upgradeCreditCost ||
                                  alloys < ECONOMY_CONFIG.moons.upgradeAlloyCost
                                }
                                onClick={() => {
                                  const err = queueMoonUpgrade(campaign, pf, mDef.id);
                                  if (err) notify(err);
                                  else {
                                    audio.playOrderConfirm();
                                    saveCampaignToStorage(campaign);
                                    onCampaignChange();
                                  }
                                }}
                                className="hud-btn px-2 py-1 text-[10px] cursor-pointer disabled:opacity-40"
                              >
                                {upgradeQueued
                                  ? 'Upgrading...'
                                  : `Upgrade Lv ${moonLv + 1} (${ECONOMY_CONFIG.moons.upgradeCreditCost}cr/${ECONOMY_CONFIG.moons.upgradeAlloyCost}al)`}
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono-hud uppercase tracking-wider px-2 py-0.5 border border-sky-500/50 bg-sky-950/40 text-sky-200">
                                Max Lv {maxMoonLv}
                              </span>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={!hasPlayerFleetHere || enemyFleetsHere.length > 0}
                              onClick={() => {
                                const err = captureMoonOrder(campaign, pf, mDef.id);
                                if (err) notify(err);
                                else {
                                  audio.playOrderConfirm();
                                  notify(`Capturing ${mDef.name}...`);
                                  onCampaignChange();
                                }
                              }}
                              className="hud-btn px-2 py-1 text-[10px] cursor-pointer disabled:opacity-40"
                            >
                              Capture
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>
          </>
          )}
        </aside>
        )}
      </div>

      <AnimatedPanel open={showTechTree} direction="modal" exitMs={210} className="fixed inset-0 z-40 pointer-events-none">
        <div className="pointer-events-auto">
          <TechTreePanel
            campaign={campaign}
            onNotify={notify}
            onCampaignChange={onCampaignChange}
            onClose={() => setShowTechTree(false)}
          />
        </div>
      </AnimatedPanel>

      <AnimatedPanel open={showRecruitModal} direction="modal" exitMs={200} className="fixed inset-0 z-40 pointer-events-none">
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/75 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Recruit Admiral"
          onClick={() => setShowRecruitModal(false)}
        >
          {(() => {
            const recruitSectorId = canRecruitAdmiralsHere
              ? selectedSecDef.id
              : selectedFleet &&
                  !selectedFleet.movingToSectorId &&
                  campaign.sectors[selectedFleet.sectorId]?.owner === pf &&
                  (campaign.sectors[selectedFleet.sectorId]?.hasBase ||
                    campaign.sectors[selectedFleet.sectorId]?.structures.includes('military_academy'))
                ? selectedFleet.sectorId
                : fallbackSectorId;
            const recruitSecDef = SECTOR_BY_ID[recruitSectorId];
            const recruitSec = campaign.sectors[recruitSectorId];
            const sectorValid =
              Boolean(recruitSec) &&
              recruitSec.owner === pf &&
              (recruitSec.hasBase || recruitSec.structures.includes('military_academy'));
            const hiredSet = new Set(campaign.hiredAdmirals?.[pf] ?? []);
            const allFactionAdms = getFactionAdmirals(pf);
            const activeSpec = ADMIRAL_HIERARCHY[admiralRoleFilter];
            const activeUnlocked = isAdmiralRoleUnlocked(pf, admiralRoleFilter, completedTechs);
            const unlockTech = getAdmiralUnlockTech(pf, admiralRoleFilter);
            const rankOfficers = allFactionAdms.filter((a) => a.role === admiralRoleFilter);
            const attachTargetFleet =
              selectedFleet &&
              !selectedFleet.movingToSectorId &&
              selectedFleet.sectorId === recruitSectorId &&
              getFleetAdmiralIds(selectedFleet).length < MAX_ADMIRALS_PER_FLEET
                ? selectedFleet
                : null;

            return (
              <div
                className="w-full max-w-4xl max-h-[90dvh] flex flex-col border border-slate-700 bg-[#090f19] text-slate-100 shadow-2xl rounded-lg overflow-hidden"
                data-testid="recruit-admiral-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-5 py-3 border-b border-slate-800 bg-[#0c1422]">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-amber-300">
                      Commission Admiral · {recruitSecDef?.name ?? recruitSectorId}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {attachTargetFleet
                        ? `Attaches directly to ${attachTargetFleet.name ?? 'selected fleet'} (${getFleetAdmiralIds(attachTargetFleet).length}/${MAX_ADMIRALS_PER_FLEET} Admirals) with their Command Ship.`
                        : 'Each Admiral spawns with a Command Ship, projects fleet morale, and adds their own Command Point limit.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 ml-auto">
                    <span className="text-xs font-mono-hud text-amber-300">
                      {Math.floor(campaign.credits[pf])} cr
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRecruitModal(false)}
                      aria-label="Close recruit modal"
                      className="hud-btn p-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 5-Tier Hierarchy Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-5 border-b border-slate-800 bg-[#070c14] shrink-0">
                  {ADMIRAL_HIERARCHY_ORDER.map((role) => {
                    const spec = ADMIRAL_HIERARCHY[role];
                    const unlocked = isAdmiralRoleUnlocked(pf, role, completedTechs);
                    const selected = admiralRoleFilter === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        data-testid={`recruit-tier-${role}`}
                        onClick={() => {
                          audio.playUiClick();
                          setAdmiralRoleFilter(role);
                        }}
                        className={`px-2 py-2.5 text-left border-b-2 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-slate-900/90 border-amber-400 text-white'
                            : 'border-transparent text-slate-400 hover:bg-slate-900/50 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono-hud uppercase tracking-wider">
                          <span style={{ color: unlocked ? spec.accentColor : '#64748b' }}>
                            Tier {spec.tier}
                          </span>
                          {!unlocked && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                        </div>
                        <div className="text-[11px] font-bold truncate mt-0.5">{spec.label}</div>
                        <div className="text-[9.5px] font-mono-hud text-slate-400">
                          {spec.hireCost} cr · Cap {spec.maxCommandPoints}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Active Rank Summary Banner */}
                <div className="px-3.5 sm:px-5 py-2.5 border-b border-slate-800 bg-[#0b1220] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="text-slate-300">
                    <span className="font-semibold mr-2" style={{ color: activeSpec.accentColor }}>
                      {activeSpec.label}:
                    </span>
                    {activeSpec.description}
                  </div>
                  <div className="font-mono-hud flex items-center gap-3 shrink-0">
                    <span className="text-amber-300">Cost {activeSpec.hireCost} cr</span>
                    <span className="text-sky-300">Cmd +{activeSpec.maxCommandPoints}</span>
                    <span className="text-emerald-300">Morale +{activeSpec.moraleBonus}</span>
                  </div>
                </div>

                {!activeUnlocked && (
                  <div className="mx-3.5 sm:mx-5 mt-3 p-3 border border-slate-700 bg-slate-900/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        Rank locked. Research <strong className="text-amber-200">{unlockTech?.name ?? 'the required Commission tech'}</strong> in the Tech Tree to employ {activeSpec.label}.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowRecruitModal(false);
                        setShowTechTree(true);
                      }}
                      className="hud-btn px-3 py-1 text-[10px] uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      Open Tech Tree
                    </button>
                  </div>
                )}

                {!sectorValid && (
                  <div className="mx-3.5 sm:mx-5 mt-3 p-2.5 border border-red-500/50 bg-red-950/35 text-xs text-red-200">
                    Select a Home Base or Military Academy planet to commission Admirals.
                  </div>
                )}

                {/* Officer Cards */}
                <div className="flex-1 overflow-y-auto hud-scroll p-3.5 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {rankOfficers.map((adm) => {
                    const alreadyHired = hiredSet.has(adm.id);
                    const canAfford = campaign.credits[pf] >= adm.hireCost;
                    const disabled = !activeUnlocked || !sectorValid || alreadyHired || !canAfford;
                    return (
                      <div
                        key={adm.id}
                        className={`p-2.5 border flex items-center gap-3 ${
                          alreadyHired
                            ? 'border-emerald-500/40 bg-emerald-950/20 opacity-75'
                            : activeUnlocked
                              ? 'border-slate-700 bg-slate-900/75'
                              : 'border-slate-800 bg-slate-950/60 opacity-60'
                        }`}
                      >
                        <img
                          src={adm.src}
                          alt={adm.name}
                          className="w-14 h-14 object-cover object-top border-2 shrink-0 bg-slate-950"
                          style={{ borderColor: adm.accentColor }}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-100 truncate">{adm.name}</span>
                            <span className="text-[9.5px] font-mono-hud uppercase shrink-0" style={{ color: adm.accentColor }}>
                              Rank {adm.rankTier}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{adm.title}</div>
                          <div className="text-[10px] font-mono-hud text-emerald-300/90 truncate">
                            {adm.perkLabels.join(' · ')}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[10px] font-mono-hud text-sky-300">
                              Cap +{adm.maxCommandPoints} · {adm.hireCost} cr
                            </span>
                            <button
                              type="button"
                              disabled={disabled}
                              data-testid={`recruit-btn-${adm.id}`}
                              onClick={() => {
                                const res = recruitAdmiral(
                                  campaign,
                                  pf,
                                  adm.id,
                                  recruitSectorId,
                                  attachTargetFleet?.id ?? null
                                );
                                if (res.error) notify(res.error);
                                else {
                                  audio.playOrderConfirm();
                                  saveCampaignToStorage(campaign);
                                  notify(
                                    attachTargetFleet
                                      ? `${adm.name} assigned directly to ${attachTargetFleet.name ?? 'selected fleet'}!`
                                      : `${adm.name} commissioned with Command Ship!`
                                  );
                                  setShowRecruitModal(false);
                                }
                                onCampaignChange();
                              }}
                              className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border border-amber-400/70 bg-amber-900/50 hover:bg-amber-800/70 text-amber-100 disabled:opacity-35 disabled:border-slate-700 disabled:bg-slate-900 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {alreadyHired ? 'Active' : !activeUnlocked ? 'Locked' : 'Recruit'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </AnimatedPanel>

      {/* Aluminum / Alloy Exchange Modal */}
      {showAlloyMarket && (
        <div
          data-testid="alloy-market-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/76 p-3 sm:p-4"
          onClick={() => setShowAlloyMarket(false)}
        >
          <div
            className="w-full max-w-[440px] max-h-[90dvh] overflow-y-auto hud-scroll bg-[#080f1c] border border-cyan-400/60 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0c1626] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-cyan-300" />
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                    Aluminum / Alloy Exchange
                  </h3>
                  <div className="text-[10px] font-mono-hud text-slate-400">
                    Treasury: {Math.floor(campaign.credits[pf])} Cr · Stock: {Math.floor(alloys)} Al
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Aluminum Exchange"
                onClick={() => setShowAlloyMarket(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              <button
                type="button"
                data-testid="sell-alloy-50-btn"
                disabled={alloys < ECONOMY_CONFIG.alloyActions.sellSmallAmount}
                onClick={() => {
                  const err = tradeAlloysForCredits(campaign, pf, ECONOMY_CONFIG.alloyActions.sellSmallAmount);
                  if (err) notify(err);
                  else {
                    audio.playOrderConfirm();
                    saveCampaignToStorage(campaign);
                    notify(`Sold ${ECONOMY_CONFIG.alloyActions.sellSmallAmount} Al for +${ECONOMY_CONFIG.alloyActions.sellSmallCredits} Cr.`);
                  }
                  onCampaignChange();
                }}
                className="w-full px-3 py-2.5 border border-amber-400/60 bg-amber-950/35 hover:bg-amber-900/50 disabled:opacity-40 flex items-center justify-between text-xs cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="font-semibold text-slate-100">
                  Sell {ECONOMY_CONFIG.alloyActions.sellSmallAmount} Aluminum
                </span>
                <span className="font-mono-hud font-bold text-amber-300">
                  +{ECONOMY_CONFIG.alloyActions.sellSmallCredits} Cr
                </span>
              </button>

              <button
                type="button"
                data-testid="sell-alloy-150-btn"
                disabled={alloys < ECONOMY_CONFIG.alloyActions.sellBulkAmount}
                onClick={() => {
                  const err = tradeAlloysForCredits(campaign, pf, ECONOMY_CONFIG.alloyActions.sellBulkAmount);
                  if (err) notify(err);
                  else {
                    audio.playOrderConfirm();
                    saveCampaignToStorage(campaign);
                    notify(`Bulk sale: -${ECONOMY_CONFIG.alloyActions.sellBulkAmount} Al for +${ECONOMY_CONFIG.alloyActions.sellBulkCredits} Cr.`);
                  }
                  onCampaignChange();
                }}
                className="w-full px-3 py-2.5 border border-amber-400/80 bg-amber-950/50 hover:bg-amber-900/65 disabled:opacity-40 flex items-center justify-between text-xs cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="font-semibold text-amber-100">
                  Bulk Sell {ECONOMY_CONFIG.alloyActions.sellBulkAmount} Aluminum
                </span>
                <span className="font-mono-hud font-bold text-amber-300">
                  +{ECONOMY_CONFIG.alloyActions.sellBulkCredits} Cr
                </span>
              </button>

              <button
                type="button"
                data-testid="buy-alloy-50-btn"
                disabled={campaign.credits[pf] < ECONOMY_CONFIG.alloyActions.buyCreditCost || alloys >= storageCaps.alloyCap}
                onClick={() => {
                  const err = buyAlloysWithCredits(campaign, pf);
                  if (err) notify(err);
                  else {
                    audio.playOrderConfirm();
                    saveCampaignToStorage(campaign);
                    notify(`Bought +${ECONOMY_CONFIG.alloyActions.buyAmount} Al for ${ECONOMY_CONFIG.alloyActions.buyCreditCost} Cr.`);
                  }
                  onCampaignChange();
                }}
                className="w-full px-3 py-2.5 border border-cyan-400/60 bg-cyan-950/35 hover:bg-cyan-900/50 disabled:opacity-40 flex items-center justify-between text-xs cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="font-semibold text-slate-100">
                  Buy {ECONOMY_CONFIG.alloyActions.buyAmount} Aluminum
                </span>
                <span className="font-mono-hud font-bold text-cyan-300">
                  -{ECONOMY_CONFIG.alloyActions.buyCreditCost} Cr
                </span>
              </button>

              <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 leading-relaxed">
                Aluminum is spent on all warship classes (Corvettes through Capitals), orbital structures, moon upgrades, and instant Fleet Field Repairs ({ECONOMY_CONFIG.alloyActions.fieldRepairCost} Al).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Standing Fleet Modal (Requires Military Academy unless no active fleet remains, 1-5 Admirals) */}
      {showCreateFleetModal && (() => {
        const academySectors = Object.values(campaign.sectors).filter(
          (s) => s.owner === pf && s.structures.includes('military_academy')
        );
        const hasActiveFleet = campaign.fleets.some((f) => f.faction === pf && f.ships.length > 0);
        const emergencyWaived = !hasActiveFleet && academySectors.length === 0;
        const spawnSectors = emergencyWaived
          ? Object.values(campaign.sectors)
              .filter((s) => s.owner === pf)
              .sort((a, b) => Number(b.hasBase) - Number(a.hasBase))
          : academySectors;
        const hiredSet = new Set(campaign.hiredAdmirals?.[pf] ?? []);
        const assignedSet = new Set(
          campaign.fleets
            .filter((f) => f.faction === pf)
            .flatMap((f) => getFleetAdmiralIds(f))
        );
        const completedTech = campaign.completedResearch?.[pf] ?? [];
        const availableAdmirals = getFactionAdmirals(pf).filter((a) => !assignedSet.has(a.id));
        const unlockedCount = availableAdmirals.filter((a) =>
          isAdmiralRoleUnlocked(pf, a.role, completedTech)
        ).length;
        const selectedAllUnlocked = cfSelectedAdms.every((id) => {
          const p = getAdmiralProfile(id);
          return Boolean(p && isAdmiralRoleUnlocked(pf, p.role, completedTech));
        });
        const totalCost = cfSelectedAdms.reduce((sum, id) => {
          if (hiredSet.has(id)) return sum;
          const p = getAdmiralProfile(id);
          return sum + (p?.hireCost ?? 0);
        }, 0);
        const canSubmit =
          spawnSectors.length > 0 &&
          Boolean(cfSectorId) &&
          cfSelectedAdms.length >= 1 &&
          cfSelectedAdms.length <= MAX_ADMIRALS_PER_FLEET &&
          selectedAllUnlocked &&
          campaign.credits[pf] >= totalCost;

        return (
          <div
            data-testid="create-fleet-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
            onClick={() => setShowCreateFleetModal(false)}
          >
            <div
              className="w-full max-w-[560px] max-h-[88dvh] flex flex-col border border-amber-400/60 bg-[#080e1a] text-slate-100 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b1322] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-amber-300">
                    Create Standing Fleet
                  </h2>
                  <p className="text-[10.5px] text-slate-400">
                    Assign up to {MAX_ADMIRALS_PER_FLEET} Admirals &amp; spawn at a planet with a Military Academy{emergencyWaived ? ' (waived while no active fleet remains)' : ''}. Standing fleets cannot freely merge with other fleets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateFleetModal(false)}
                  className="hud-btn p-1.5 cursor-pointer"
                  aria-label="Close create fleet modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto hud-scroll p-4 space-y-4">
                <div>
                  <label className="block text-[10px] font-mono-hud uppercase tracking-wider text-slate-400 mb-1">
                    Fleet Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={cfName}
                    onChange={(e) => setCfName(e.target.value)}
                    placeholder="e.g., First Vanguard"
                    maxLength={32}
                    className="w-full px-2.5 py-1.5 text-xs bg-[#050a14] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono-hud uppercase tracking-wider text-slate-400 mb-1">
                    {emergencyWaived
                      ? 'Spawn Planet (Emergency — Academy Requirement Waived)'
                      : 'Spawn Planet (Military Academy Required)'}
                  </label>
                  {emergencyWaived && (
                    <div className="mb-2 p-2 border border-emerald-500/45 bg-emerald-950/25 text-[11px] text-emerald-200">
                      No active fleets remain — you may commission a recovery fleet on any controlled world without a Military Academy.
                    </div>
                  )}
                  {spawnSectors.length === 0 ? (
                    <div className="p-3 border border-amber-500/40 bg-amber-950/25 text-xs text-amber-200">
                      No controlled worlds currently have a Military Academy. Construct a Military Academy on a friendly planet to commission new standing fleets.
                    </div>
                  ) : (
                    <select
                      data-testid="create-fleet-planet-select"
                      value={cfSectorId}
                      onChange={(e) => setCfSectorId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-[#050a14] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                    >
                      {spawnSectors.map((s) => (
                        <option key={s.id} value={s.id}>
                          {SECTOR_BY_ID[s.id]?.name ?? s.id}{s.hasBase ? ' (Home Base)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider text-slate-400 mb-1.5">
                    <span>
                      Select Admirals ({cfSelectedAdms.length}/{MAX_ADMIRALS_PER_FLEET}) · {unlockedCount}/{availableAdmirals.length} Unlocked
                    </span>
                    <span className="text-amber-300">Commission Cost: {totalCost} Cr</span>
                  </div>
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto hud-scroll pr-1">
                    {availableAdmirals.length === 0 ? (
                      <div className="text-xs text-slate-500 p-3 border border-slate-800 text-center">
                        All faction Admirals are currently commanding fleets.
                      </div>
                    ) : (
                      availableAdmirals.map((adm) => {
                        const checked = cfSelectedAdms.includes(adm.id);
                        const alreadyHired = hiredSet.has(adm.id);
                        const unlocked = isAdmiralRoleUnlocked(pf, adm.role, completedTech);
                        const reqTech = unlocked ? null : getAdmiralUnlockTech(pf, adm.role);
                        const disabledPick = !unlocked || (!checked && cfSelectedAdms.length >= MAX_ADMIRALS_PER_FLEET);
                        return (
                          <button
                            key={adm.id}
                            type="button"
                            disabled={disabledPick}
                            data-testid={`cf-admiral-${adm.id}`}
                            data-locked={unlocked ? 'false' : 'true'}
                            onClick={() => {
                              if (!unlocked) return;
                              audio.playUiClick(checked ? 420 : 580);
                              setCfSelectedAdms((prev) =>
                                prev.includes(adm.id)
                                  ? prev.filter((id) => id !== adm.id)
                                  : prev.length < MAX_ADMIRALS_PER_FLEET
                                    ? [...prev, adm.id]
                                    : prev
                              );
                            }}
                            className={`w-full text-left px-2.5 py-2 border flex items-center justify-between gap-2 disabled:cursor-not-allowed ${
                              !unlocked
                                ? 'border-slate-800/80 bg-slate-950/60 opacity-60'
                                : checked
                                  ? 'border-amber-400 bg-amber-950/40 cursor-pointer'
                                  : 'border-slate-800 bg-slate-900/50 hover:border-slate-600 cursor-pointer disabled:opacity-40'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-100 truncate flex items-center gap-1.5">
                                {!unlocked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                                <span className="truncate">{adm.name}</span>
                                <span className="text-[10px] font-mono-hud text-slate-400 shrink-0">· {adm.rankLabel}</span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {!unlocked
                                  ? reqTech
                                    ? `Requires Research: ${reqTech.name}`
                                    : 'Rank locked by tech tree'
                                  : `${adm.archetype} · Cap ${adm.maxCommandPoints}`}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono-hud shrink-0 ${
                                !unlocked ? 'text-slate-500 uppercase' : alreadyHired ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {!unlocked ? 'Locked' : alreadyHired ? 'Ready' : `${adm.hireCost} cr`}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-slate-800 bg-[#060b14] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateFleetModal(false)}
                  className="hud-btn px-3 py-1.5 text-xs uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-create-fleet-btn"
                  disabled={!canSubmit}
                  onClick={() => {
                    const res = createStandingFleet(campaign, pf, cfSectorId, cfSelectedAdms, cfName);
                    if (res.error) notify(res.error);
                    else {
                      audio.playOrderConfirm();
                      setShowCreateFleetModal(false);
                      onCampaignChange();
                    }
                  }}
                  className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider border border-amber-400 bg-amber-500/25 hover:bg-amber-500/40 text-amber-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Commission Fleet
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
