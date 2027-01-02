import type {
  CasualtyReportEntry,
  Difficulty,
  FactionId,
  FleetComposition,
  FormationParams,
  FormationType,
  KillFeedEntry,
  MvpShipReport,
  OrderType,
  SubsystemTargetPriority,
  UnitDef,
  WeaponDef,
} from '../data/types';
import { FACTION_IDS, FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import { getFactionWeaponDamageMult } from '../data/factionBalance';
import {
  clampLoadout,
  DEFAULT_DOMINATION_SCORE_LIMIT,
  DEFAULT_SKIRMISH_CREDITS,
  getSlotAdmiralIds,
  getSlotLoadout,
  normalizeDominationScoreLimit,
  resolveSkirmishMode,
  type DominationScoreLimit,
  type MultiSkirmishConfig,
} from '../data/skirmishPresets';
import {
  buildDominationCompetitors,
  DOMINATION_CAPTURE_CREDIT_BONUS,
  DOMINATION_RESPAWN_DELAY_SEC,
  DOMINATION_ZONE_INCOME_PER_SEC,
  getCompetitorKeyForFaction,
  stepDominationCaptureZones,
  stepDominationScoring,
  type DominationHudState,
  type DominationTeamScoreEntry,
} from './domination';
import { ECONOMY_CONFIG } from '../data/economyConfig';
import { appendBattleLog, BATTLE_CONFIG, type BattleKind } from '../data/battleConfig';
import { audio } from './audio';
import { ADMIRAL_BY_ID, combineAdmiralBonuses, getAdmiralProfile, getCommandShipUnitId } from './admirals';
import {
  canFireInArc,
  computeFleetSpeedCap,
  computeFormationSlots,
  computeStarfighterStrafeRun,
  isRearEngineHit,
  normalizeAngle,
  resolveHullSeparations,
  shipClassRank,
  shipHullDimensions,
  stepMovementBody,
  type MovementBody,
  type WeaponArcType,
} from './movement';
import { computeCommandShipBacklineSlots } from '../ai/tacticalAI';
import { getDefaultFormationParams, sanitizeFormationParams } from './formationPresets';
import { computeDynamicFxLod, FULL_DYNAMIC_FX_LOD, scaleEmitCount, type DynamicFxLodState } from './dynamicLod';
import { computeShipIdsForCardClick } from './battleFleetHud';

function makeFactionRecord<T>(factory: () => T): Record<FactionId, T> {
  return {
    thanaric: factory(),
    vanati: factory(),
    xyntaria: factory(),
    dronos: factory(),
    kurax: factory(),
  };
}
import {
  applyDamage,
  canWeaponTargetShip,
  COMMAND_AURA_FIRE_RATE_BONUS,
  getEffectiveSpeed,
  isAntiFighterWeapon,
  isDetectedBySensor,
  scoreTargetPreference,
  SHIELD_REGEN_DELAY,
  updateShieldRegen,
} from './rules';

const PURE_CARRIER_HULLS = new Set([
  'aurelius',
  'tarkan',
  'alpha',
  'revered',
  'astra',
  'zephyr',
  'resolute',
  'swarm_hive',
  'car_28_forge',
]);

export const WORLD_W = 8400;
export const WORLD_H = 5000;
export const MAX_ACTIVE_WARSHIPS_PER_SIDE = 20;
export const DRONOS_SWARM_CAP_BONUS = 8;
/** Starfighter launch/aggro radius for carriers — their primary long-range attack. */
export const CARRIER_FIGHTER_AGGRO_RANGE = 4500;
export const REINFORCEMENT_WAVE_INTERVAL_SEC = 90;
export const REINFORCEMENT_CASUALTY_DELAY_SEC = 8;
const MAX_PARTICLES = 1400;
const MAX_ACTIVE_DEBRIS = 220;
const MAX_TRAIL_POINTS = 20;

export interface ReserveShipEntry {
  unitId: string;
  campaignShipId?: string;
  hullRatio?: number;
  armorRatio?: number;
  shieldRatio?: number;
  subsystemEngine?: number;
  subsystemWeapon?: number;
  admiralId?: string | null;
}

export interface TurretState {
  weaponId: string;
  x: number;
  y: number;
  arc: number;
  hasTurret: boolean;
  angle: number;
  cooldown: number;
  burstRemaining: number;
  burstTimer: number;
  recoil: number;
  chargeTimer: number;
  chargeTargetId: number | null;
}

export interface HangarSlot {
  unitId: string;
  maxCount: number;
  dockedCount: number;
  activeIds: number[];
  rebuildCost: number;
  rebuildTime: number;
  rebuildTimer: number;
}

export interface TrailPoint {
  x: number;
  y: number;
}

export interface BattleTerrainRock {
  x: number;
  y: number;
  radius: number;
  seed: number;
}

export type NebulaTerrainKind = 'sensor_cloud' | 'ion_storm';

export interface BattleTerrainFeature {
  id: string;
  kind: 'asteroid_belt' | 'nebula';
  nebulaKind?: NebulaTerrainKind;
  label: string;
  x: number;
  y: number;
  radius: number;
  angle: number;
  halfLength: number;
  halfWidth: number;
  color: string;
  rocks?: BattleTerrainRock[];
}

export function isPointInTerrain(f: BattleTerrainFeature, x: number, y: number): boolean {
  const dx = x - f.x;
  const dy = y - f.y;
  const bound = Math.max(f.halfLength, f.halfWidth, f.radius) + 32;
  if (dx * dx + dy * dy > bound * bound) return false;
  const cos = Math.cos(-f.angle);
  const sin = Math.sin(-f.angle);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const rx = Math.max(1, f.halfLength);
  const ry = Math.max(1, f.halfWidth);
  return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1;
}

export interface ShipEntity {
  id: number;
  unitId: string;
  faction: FactionId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  shield: number;
  maxShield: number;
  armor: number;
  maxArmor: number;
  hull: number;
  maxHull: number;
  timeSinceHit: number;
  subsystemEngine: number;
  subsystemWeapon: number;
  order: OrderType;
  orderX: number;
  orderY: number;
  orderTargetId: number | null;
  targetId: number | null;
  turrets: TurretState[];
  hangars: HangarSlot[];
  fightersRecalled: boolean;
  carrierId: number | null;
  selected: boolean;
  detected: boolean;
  /** True when enemy contact is visually/sensor identified (otherwise shown as unknown radar contact). */
  identified: boolean;
  cloaked: boolean;
  markedTimer: number;
  slowTimer: number;
  boardedTimer: number;
  commandBuffTimer: number;
  fighterBuffTimer: number;
  shieldProjectBonus: number;
  hitFlashTimer: number;
  abilityCooldowns: Record<string, number>;
  trail: TrailPoint[];
  trailTick: number;
  /** Non-zero while drifting dead in space / breaking apart before final detonation */
  dyingTimer: number;
  dyingDuration: number;
  nextSubExplosion: number;
  deadDriftVx?: number;
  deadDriftVy?: number;
  deadSpinYaw?: number;
  deadSpinPitch?: number;
  deadSpinRoll?: number;
  /** Forward scalar speed & altitude for non-sliding naval physics and fighter clearance */
  speed: number;
  alt: number;
  desiredHeading?: number;
  /** Carrier squadron sortie ordnance & return-to-rearm timer */
  ordnance: number;
  maxOrdnance: number;
  rearming: boolean;
  /** Starfighter strafing run state machine ('inbound' dive -> 'extend' overshoot/break-off) */
  strafePhase?: 'inbound' | 'extend';
  strafeTimer?: number;
  strafeSide?: number;
  strafeBreakAngle?: number;
  strafeTargetId?: number | null;
  strafeBank?: number;
  /** Timed retreat spool/turn state */
  retreatTimer: number;
  /** Onboard heavy munitions / missile salvos remaining & max */
  ammo: number;
  maxAmmo: number;
  enginesAlerted?: boolean;
  weaponsAlerted?: boolean;
  /** Providence directional forward energy barrier state */
  forwardBarrierHp: number;
  maxForwardBarrierHp: number;
  forwardBarrierCooldown: number;
  barrierFlashTimer: number;
  /** Campaign ship tracking ID so surviving ships return damaged */
  campaignShipId?: string;
  /** True when ship belongs to an allied AI commander in multi-team skirmish (non-selectable). */
  isAlliedAi?: boolean;
  /** Commander slot ID in multi-team skirmish (e.g., ally_0, ally_1, enemy_0). */
  slotId?: string;
  /** Active subsystem targeting priority for this unit's weapons. */
  targetPriority: SubsystemTargetPriority;
  /** Total shield + armor + hull damage dealt during this engagement. */
  damageDealt: number;
  /** Confirmed enemy kills scored during this engagement. */
  kills: number;
  /** Ship entity id of most recent enemy attacker that damaged this hull. */
  lastAttackerId: number | null;
  /** Attached Admiral portrait/profile ID when this hull is a Command Ship. */
  admiralId?: string | null;
  /** True when this vessel is a Total War-style Admiral Command Ship. */
  isCommandShip?: boolean;
  /** Visual scale multiplier for Command Ships based on Admiral hierarchy tier. */
  commandTierScale?: number;
  /** Stat multiplier (+10% all stats except speed per higher hierarchy tier). */
  commandStatMult?: number;
  /** When set on a player ship, this Admiral's autonomous battle AI commands this vessel. */
  delegatedAdmiralId?: string | null;
  /** World coordinates where this unit spawned (forced destination for retreating warships). */
  spawnX?: number;
  spawnY?: number;
  /** When true on a starfighter or carrier, wings leave home-ship patrol to recon while keeping safe range from enemies. */
  reconMode?: boolean;
  /** Active tactical nebula feature the ship is currently inside, if any. */
  inNebula?: NebulaTerrainKind | null;
  /** True when the ship is flying inside an asteroid belt. */
  inAsteroidBelt?: boolean;
}

export interface CaptureZone {
  id: 'alpha' | 'beta' | 'gamma' | 'delta';
  label: string;
  x: number;
  y: number;
  radius: number;
  owner: FactionId | null;
  /** -100 (enemy) .. 0 (neutral) .. +100 (player) in 2-team, or 0..100 in FFA */
  progress: number;
  contested: boolean;
  capturingFaction?: FactionId | null;
}

export interface BattleAdmiralStatus {
  admiralId: string;
  name: string;
  rankLabel: string;
  accentColor: string;
  shipId: number | null;
  alive: boolean;
  commandCap: number;
  usedPoints: number;
  delegatedShipCount: number;
}

export interface Projectile {
  id: number;
  faction: FactionId;
  sourceId: number;
  weaponId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  targetId: number | null;
  damage: number;
  life: number;
  hp: number; // used for interceptable missiles/torpedoes
  interceptable: boolean;
  color: string;
  trail: TrailPoint[];
  targetPriority?: SubsystemTargetPriority;
  fromStarfighter?: boolean;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
  kind: 'ion_lance' | 'laser_beam' | 'supercannon' | 'shield_tether' | 'repair_beam';
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface ShieldRipple {
  shipId: number;
  angle: number;
  /** Optional world-space hit point & incoming vector for exact localized 3D shield surface impact */
  hitX?: number;
  hitY?: number;
  dirX?: number;
  dirY?: number;
  vertJitter?: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface SupportCraft {
  id: number;
  kind: 'repair_drone' | 'boarding_pod' | 'relief_shuttle';
  faction: FactionId;
  sourceId: number;
  targetId: number;
  x: number;
  y: number;
  angle: number;
  life: number;
  speed: number;
}

export interface DebrisChunk {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  color: string;
  accent: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface BattleResearchBonus {
  shieldBonus: number;
  armorBonus: number;
  weaponDamageBonus: number;
  fighterSpeedBonus: number;
  sensorBonus: number;
  shipSpeedBonus?: number;
}

export interface BattleSummary {
  winner: FactionId;
  duration: number;
  shipsLost: Record<FactionId, number>;
  shipsDestroyed: Record<FactionId, number>;
  survivingPlayerShips: FleetComposition[];
  survivingEnemyShips: FleetComposition[];
  survivingByFaction?: Partial<Record<FactionId, FleetComposition[]>>;
  playerBaseHpRatio: number;
  enemyBaseHpRatio: number;
  damageDealtByFaction: Record<FactionId, number>;
  mvpShips: MvpShipReport[];
  casualties: CasualtyReportEntry[];
  killFeed: KillFeedEntry[];
  playerAdmiralId?: string | null;
  playerAdmiralIds?: string[];
  fallenAdmiralIds?: string[];
  dominationSummary?: {
    scoreLimit: number;
    entries: DominationTeamScoreEntry[];
  };
}

export interface OrderPing {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export class BattleSimulation {
  public playerFaction: FactionId;
  public enemyFaction: FactionId;
  public difficulty: Difficulty;
  public sectorId: string | null;
  public sectorName: string;
  public planetHue: number;
  public nebulaTint: string;
  public isDemo: boolean;
  public isDeepSpace: boolean;

  public ships: ShipEntity[] = [];
  public projectiles: Projectile[] = [];
  public beams: BeamEffect[] = [];
  public rings: ShockwaveRing[] = [];
  public ripples: ShieldRipple[] = [];
  public supportCraft: SupportCraft[] = [];
  public debris: DebrisChunk[] = [];
  public orderPings: OrderPing[] = [];
  public particles: Particle[] = [];
  private particleCursor = 0;
  public dynamicFxLod: DynamicFxLodState = { ...FULL_DYNAMIC_FX_LOD };

  public credits: Record<FactionId, number> = makeFactionRecord(() => 500);
  public research: Record<FactionId, BattleResearchBonus> = makeFactionRecord(() => ({
    shieldBonus: 0,
    armorBonus: 0,
    weaponDamageBonus: 0,
    fighterSpeedBonus: 0,
    sensorBonus: 0,
  }));
  public controlGroups: Record<number, number[]> = {};

  public elapsed = 0;
  public paused = false;
  public speed = 1;
  public hitstopTimer = 0;
  public shakeTrauma = 0;
  public winner: FactionId | null = null;
  public gameOverBeat = 0;
  public shipsLost: Record<FactionId, number> = makeFactionRecord(() => 0);
  public shipsDestroyed: Record<FactionId, number> = makeFactionRecord(() => 0);
  public damageDealtByFaction: Record<FactionId, number> = makeFactionRecord(() => 0);
  public killFeed: KillFeedEntry[] = [];
  private casualtiesMap: Map<string, CasualtyReportEntry> = new Map();
  private fallenMvpCandidates: MvpShipReport[] = [];
  public activeTargetPriority: SubsystemTargetPriority = 'balanced';
  public playerAdmiralId: string | null = null;
  public playerAdmiralIds: string[] = [];
  public enemyAdmiralId: string | null = null;
  public enemyAdmiralIds: string[] = [];
  public morale: Record<FactionId, number> = makeFactionRecord(() => 100);
  public fallenAdmiralIds: string[] = [];
  public fighterAutoRebuild = true;
  public revealAll = false;
  public activeFormation: FormationType = 'line_of_battle';
  public activeFormationParams: FormationParams = getDefaultFormationParams('line_of_battle');
  public enemyFormation: FormationType = 'line_of_battle';
  public battleKind: BattleKind = 'skirmish';
  public attackerFaction: FactionId | null = null;
  public defenderFaction: FactionId | null = null;
  public battleTimeLimitSec: number | null = null;
  public reinforcementWaveCount: Record<FactionId, number> = makeFactionRecord(() => 0);
  public reinforcementTimer: number = BATTLE_CONFIG.reinforcements.waveIntervalSec;
  public reinforcementPool: Record<FactionId, string[]> = makeFactionRecord(() => []);
  public reinforcementReserves: Record<FactionId, ReserveShipEntry[]> = makeFactionRecord(() => []);
  public rearWaveTimer: number = REINFORCEMENT_WAVE_INTERVAL_SEC;
  public reserveDripTimer: number = REINFORCEMENT_CASUALTY_DELAY_SEC;
  public isSkirmishLoadoutBattle = false;
  public skirmishLoadouts: Record<FactionId, string[]> = makeFactionRecord(() => []);
  public skirmishReinforceCooldown: Record<FactionId, number> = makeFactionRecord(() => 0);
  public captureZones: CaptureZone[] = [];
  public isDominationMode = false;
  public dominationScoreLimit: DominationScoreLimit = DEFAULT_DOMINATION_SCORE_LIMIT;
  public dominationScores: Record<string, number> = {};
  public dominationTickTimer = 0;
  public dominationLeadingKey: string | null = null;
  public dominationWinnerFaction: FactionId | null = null;
  public dominationRespawnTimers: Record<FactionId, number> = makeFactionRecord(() => 0);
  public dominationRespawnTemplates: Record<FactionId, string[]> = makeFactionRecord(() => []);
  public dominationBanner: { text: string; tone: 'allied' | 'hostile' | 'neutral'; timer: number } | null = null;
  public factionSpawnAnchors: Partial<Record<FactionId, { x: number; y: number; heading: number }>> = {};
  private loggedBattle = false;
  private shipById = new Map<number, ShipEntity>();
  private projGrid = new Map<number, ShipEntity[]>();
  private projGridActiveKeys: number[] = [];
  private projGridPool: ShipEntity[][] = [];

  public nextId = 1;
  public worldW = WORLD_W;
  public worldH = WORLD_H;
  /** Active non-fighter warship cap per side (10, 20 [default], 40, 80, or 100). */
  public maxActiveWarshipsPerSide: number = MAX_ACTIVE_WARSHIPS_PER_SIDE;
  public thirdFaction: FactionId | null = null;
  public fourthFaction: FactionId | null = null;
  public isThreeWay = false;
  public isFourWay = false;
  public isTwoVTwoAlliance = false;
  /** Maps each participating faction to its alliance team ID (0 = player team, 1 = enemy team, 2/3 = FFA rivals). */
  public teamByFaction: Partial<Record<FactionId, number>> = {};
  public terrain: BattleTerrainFeature[] = [];
  private factionDetectedShipIds: Record<FactionId, Set<number>> = makeFactionRecord(() => new Set<number>());
  public reconReportedIds: Set<number> = new Set();
  public reconContactCount = 0;
  public onReconReport?: (observerFaction: FactionId, target: ShipEntity) => void;
  public radarPulses: Array<{
    shipId: number;
    x: number;
    y: number;
    life: number;
    maxLife: number;
    color: string;
    isStealth: boolean;
  }> = [];
  private stealthPingCooldowns = new Map<number, number>();
  public onStealthDetected?: (target: ShipEntity, identified: boolean) => void;

  public areFactionsAllied(a: FactionId, b: FactionId): boolean {
    if (a === b) return true;
    const ta = this.teamByFaction[a];
    const tb = this.teamByFaction[b];
    if (ta !== undefined && tb !== undefined) return ta === tb;
    return false;
  }

  public areFactionsHostile(a: FactionId, b: FactionId): boolean {
    return !this.areFactionsAllied(a, b);
  }

  public isShipVisibleToFaction(target: ShipEntity, viewerFaction: FactionId): boolean {
    if (this.revealAll || this.areFactionsAllied(target.faction, viewerFaction)) return true;
    if (this.factionDetectedShipIds[viewerFaction]?.has(target.id)) return true;
    if (this.areFactionsAllied(viewerFaction, this.playerFaction) && target.detected) return true;
    // Allow immediate pre-step / close sensor visibility checks in unit scenarios before step() runs
    if (this.elapsed < 0.05) {
      const def = UNITS[target.unitId];
      if (!def?.cloaked) {
        for (let i = 0; i < this.ships.length; i++) {
          const obs = this.ships[i];
          if (obs.dyingTimer > 0 || !this.areFactionsAllied(obs.faction, viewerFaction)) continue;
          const range = Math.max(1850, (UNITS[obs.unitId]?.sensorRange ?? 900) * 1.65);
          if ((obs.x - target.x) ** 2 + (obs.y - target.y) ** 2 <= range * range) return true;
        }
      }
    }
    return false;
  }

  public getParticipatingFactions(): FactionId[] {
    const out: FactionId[] = [this.playerFaction, this.enemyFaction];
    if (this.thirdFaction && !out.includes(this.thirdFaction)) out.push(this.thirdFaction);
    if (this.fourthFaction && !out.includes(this.fourthFaction)) out.push(this.fourthFaction);
    return out;
  }

  private rebuildShipIndex(): void {
    this.shipById.clear();
    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i];
      this.shipById.set(s.id, s);
    }
  }

  constructor(options: {
    playerFaction: FactionId;
    enemyFaction?: FactionId;
    thirdFaction?: FactionId | null;
    fourthFaction?: FactionId | null;
    isThreeWay?: boolean;
    isFourWay?: boolean;
    worldW?: number;
    worldH?: number;
    difficulty: Difficulty;
    sectorId?: string | null;
    sectorName?: string;
    planetHue?: number;
    nebulaTint?: string;
    isDemo?: boolean;
    isDeepSpace?: boolean;
    playerBonus?: Partial<BattleResearchBonus>;
    enemyBonus?: Partial<BattleResearchBonus>;
    thirdBonus?: Partial<BattleResearchBonus>;
    playerAdmiralId?: string | null;
    enemyAdmiralId?: string | null;
    playerAdmiralIds?: string[];
    enemyAdmiralIds?: string[];
    maxActiveWarshipsPerSide?: number;
    attackerFaction?: FactionId | null;
    defenderFaction?: FactionId | null;
    battleTimeLimitSec?: number | null;
  }) {
    this.maxActiveWarshipsPerSide =
      options.maxActiveWarshipsPerSide && Number.isFinite(options.maxActiveWarshipsPerSide)
        ? Math.max(5, Math.min(100, Math.round(options.maxActiveWarshipsPerSide)))
        : MAX_ACTIVE_WARSHIPS_PER_SIDE;
    this.playerFaction = options.playerFaction;
    this.enemyFaction =
      options.enemyFaction && options.enemyFaction !== options.playerFaction
        ? options.enemyFaction
        : options.playerFaction === 'thanaric'
          ? 'vanati'
          : 'thanaric';
    this.thirdFaction =
      options.thirdFaction &&
      options.thirdFaction !== this.playerFaction &&
      options.thirdFaction !== this.enemyFaction
        ? options.thirdFaction
        : null;
    this.fourthFaction =
      options.fourthFaction &&
      options.fourthFaction !== this.playerFaction &&
      options.fourthFaction !== this.enemyFaction &&
      options.fourthFaction !== this.thirdFaction
        ? options.fourthFaction
        : null;
    this.isFourWay = Boolean(options.isFourWay && this.thirdFaction && this.fourthFaction);
    this.isThreeWay = Boolean(!this.isFourWay && options.isThreeWay && this.thirdFaction);
    this.worldW = options.worldW ?? (this.isFourWay ? 7600 : this.isThreeWay ? 6800 : WORLD_W);
    this.worldH = options.worldH ?? (this.isFourWay ? 5200 : this.isThreeWay ? 4400 : WORLD_H);
    this.difficulty = options.difficulty;
    this.sectorId = options.sectorId ?? null;
    this.sectorName = options.sectorName ?? 'Erebus Skirmish Zone';
    this.planetHue = options.planetHue ?? 205;
    this.nebulaTint = options.nebulaTint ?? 'rgba(56, 130, 185, 0.16)';
    this.isDemo = options.isDemo ?? false;
    this.isDeepSpace = options.isDeepSpace ?? false;
    this.attackerFaction = options.attackerFaction ?? null;
    this.defenderFaction = options.defenderFaction ?? null;
    this.battleTimeLimitSec =
      options.battleTimeLimitSec && Number.isFinite(options.battleTimeLimitSec) && options.battleTimeLimitSec > 0
        ? options.battleTimeLimitSec
        : null;
    this.playerAdmiralIds = Array.from(
      new Set([
        ...(options.playerAdmiralIds ?? []),
        ...(options.playerAdmiralId ? [options.playerAdmiralId] : []),
      ])
    );
    this.enemyAdmiralIds = Array.from(
      new Set([
        ...(options.enemyAdmiralIds ?? []),
        ...(options.enemyAdmiralId ? [options.enemyAdmiralId] : []),
      ])
    );
    this.playerAdmiralId = this.playerAdmiralIds[0] ?? null;
    this.enemyAdmiralId = this.enemyAdmiralIds[0] ?? null;

    this.morale[this.playerFaction] = this.playerAdmiralIds.length > 0 ? 100 : 78;
    this.morale[this.enemyFaction] = this.enemyAdmiralIds.length > 0 ? 100 : 78;
    if (this.thirdFaction) {
      this.morale[this.thirdFaction] = 90;
    }

    if (options.playerBonus) {
      this.research[this.playerFaction] = { ...this.research[this.playerFaction], ...options.playerBonus };
    }
    if (options.enemyBonus) {
      this.research[this.enemyFaction] = { ...this.research[this.enemyFaction], ...options.enemyBonus };
    }
    if (this.thirdFaction && options.thirdBonus) {
      this.research[this.thirdFaction] = { ...this.research[this.thirdFaction], ...options.thirdBonus };
    }

    const applyAdmirals = (fac: FactionId, admiralIds: string[]) => {
      const profiles = admiralIds
        .map((id) => getAdmiralProfile(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      if (profiles.length === 0) return;
      const combined = combineAdmiralBonuses(profiles);
      const cur = this.research[fac];
      cur.weaponDamageBonus += combined.weaponDamageBonus;
      cur.shieldBonus += combined.shieldBonus;
      cur.armorBonus += combined.armorBonus;
      cur.fighterSpeedBonus += combined.fighterSpeedBonus;
      cur.sensorBonus += combined.sensorBonus;
      cur.shipSpeedBonus = (cur.shipSpeedBonus ?? 0) + combined.shipSpeedBonus;
    };
    applyAdmirals(this.playerFaction, this.playerAdmiralIds);
    applyAdmirals(this.enemyFaction, this.enemyAdmiralIds);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        color: '#ffffff',
        alpha: 1,
        life: 0,
        maxLife: 1,
      });
    }

    this.generateTerrain(this.sectorId ?? 'skirmish');
  }

  public generateTerrain(seedKey = 'skirmish'): void {
    let h = 2166136261 ^ Math.round(this.planetHue * 31) ^ Math.round(this.worldW);
    for (let i = 0; i < seedKey.length; i++) {
      h ^= seedKey.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let state = (h >>> 0) || 1337;
    const rand = (): number => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const w = this.worldW;
    const hh = this.worldH;
    const features: BattleTerrainFeature[] = [];

    const buildRocks = (cx: number, cy: number, halfL: number, halfW: number, ang: number, count: number): BattleTerrainRock[] => {
      const rocks: BattleTerrainRock[] = [];
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      let attempts = 0;
      while (rocks.length < count && attempts < count * 12) {
        attempts++;
        const u = (rand() * 2 - 1) * 0.92;
        const v = (rand() * 2 - 1) * 0.92;
        if (u * u + v * v > 1) continue;
        const lx = u * halfL;
        const ly = v * halfW;
        const rx = cx + lx * cos - ly * sin;
        const ry = cy + lx * sin + ly * cos;
        const radius = Math.round(20 + rand() * 26);
        // Never overlap spawn edges or dead center
        if (rx < 2150 || rx > w - 2150) continue;
        if ((rx - w * 0.5) ** 2 + (ry - hh * 0.5) ** 2 < 460 * 460) continue;
        let tooClose = false;
        for (const ex of rocks) {
          const minDist = ex.radius + radius + 58;
          if ((ex.x - rx) ** 2 + (ex.y - ry) ** 2 < minDist * minDist) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        rocks.push({
          x: Math.round(rx),
          y: Math.round(ry),
          radius,
          seed: Math.floor(rand() * 99999),
        });
      }
      return rocks;
    };

    // 1. North-West Flank Asteroid Belt
    const nwX = Math.round(w * (0.36 + (rand() - 0.5) * 0.03));
    const nwY = Math.round(hh * (0.23 + (rand() - 0.5) * 0.04));
    const nwAng = -0.22 + (rand() - 0.5) * 0.14;
    features.push({
      id: 'asteroid_nw',
      kind: 'asteroid_belt',
      label: 'Asteroid Belt',
      x: nwX,
      y: nwY,
      radius: 620,
      angle: nwAng,
      halfLength: 620,
      halfWidth: 215,
      color: '#94a3b8',
      rocks: buildRocks(nwX, nwY, 590, 195, nwAng, 16),
    });

    // 2. South-East Flank Asteroid Belt
    const seX = Math.round(w * (0.64 + (rand() - 0.5) * 0.03));
    const seY = Math.round(hh * (0.77 + (rand() - 0.5) * 0.04));
    const seAng = -0.22 + (rand() - 0.5) * 0.14;
    features.push({
      id: 'asteroid_se',
      kind: 'asteroid_belt',
      label: 'Asteroid Belt',
      x: seX,
      y: seY,
      radius: 620,
      angle: seAng,
      halfLength: 620,
      halfWidth: 215,
      color: '#94a3b8',
      rocks: buildRocks(seX, seY, 590, 195, seAng, 16),
    });

    // 3. Sensor-Masking Nebula (conceals warships from distant enemy sensors)
    features.push({
      id: 'nebula_sensor_sw',
      kind: 'nebula',
      nebulaKind: 'sensor_cloud',
      label: 'Sensor-Masking Nebula',
      x: Math.round(w * (0.37 + (rand() - 0.5) * 0.03)),
      y: Math.round(hh * (0.71 + (rand() - 0.5) * 0.04)),
      radius: 440,
      angle: 0.25,
      halfLength: 450,
      halfWidth: 330,
      color: '#38bdf8',
    });

    // 4. Ion Storm Cloud (halves shield regeneration + slight sensor interference)
    features.push({
      id: 'nebula_ion_ne',
      kind: 'nebula',
      nebulaKind: 'ion_storm',
      label: 'Ion Storm Nebula',
      x: Math.round(w * (0.63 + (rand() - 0.5) * 0.03)),
      y: Math.round(hh * (0.29 + (rand() - 0.5) * 0.04)),
      radius: 440,
      angle: -0.25,
      halfLength: 450,
      halfWidth: 330,
      color: '#a855f7',
    });

    this.terrain = features;
  }

  public getTerrainAt(x: number, y: number): { inNebula: NebulaTerrainKind | null; inAsteroidBelt: boolean } {
    let inNebula: NebulaTerrainKind | null = null;
    let inAsteroidBelt = false;
    for (let i = 0; i < this.terrain.length; i++) {
      const f = this.terrain[i];
      if (!isPointInTerrain(f, x, y)) continue;
      if (f.kind === 'asteroid_belt') inAsteroidBelt = true;
      else if (f.kind === 'nebula') inNebula = f.nebulaKind ?? 'sensor_cloud';
    }
    return { inNebula, inAsteroidBelt };
  }

  public setOnScreenWarshipCount(count: number): void {
    const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    if (n === this.dynamicFxLod.onScreenWarships) return;
    this.dynamicFxLod = computeDynamicFxLod(n);
  }

  public spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    alpha = 1
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    const scaledLife = Math.max(0.08, maxLife * this.dynamicFxLod.particleLifeScale);
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.alpha = alpha;
    p.life = scaledLife;
    p.maxLife = scaledLife;
  }

  public spawnShip(
    unitId: string,
    faction: FactionId,
    x: number,
    y: number,
    angle = 0,
    opts: {
      carrierId?: number | null;
      campaignShipId?: string;
      hullRatio?: number;
      armorRatio?: number;
      shieldRatio?: number;
      subsystemEngine?: number;
      subsystemWeapon?: number;
      spawnWings?: boolean;
      isAlliedAi?: boolean;
      slotId?: string;
      admiralId?: string | null;
      shieldMult?: number;
    } = {}
  ): ShipEntity | null {
    const def = UNITS[unitId];
    if (!def) return null;
    const res = this.research[faction];
    const poolMult = BATTLE_CONFIG.poolScaleByClass[def.shipClass] ?? 1.0;
    // Command Ships scale visually larger and gain +10% to all stats except speed per higher hierarchy tier
    const admProfile = def.isCommandShip && opts.admiralId ? getAdmiralProfile(opts.admiralId) : null;
    const rankTier = admProfile?.rankTier ?? 1;
    const commandStatMult = def.isCommandShip ? 1 + (rankTier - 1) * 0.1 : 1.0;
    const commandTierScale = def.isCommandShip ? 1 + (rankTier - 1) * 0.15 : 1.0;
    const maxShield = Math.round(def.maxShield * (1 + res.shieldBonus) * poolMult * commandStatMult * (opts.shieldMult ?? 1));
    const maxArmor = Math.round(def.maxArmor * (1 + res.armorBonus) * poolMult * commandStatMult);
    const maxHull = Math.round(def.maxHull * poolMult * commandStatMult);

    const turrets: TurretState[] = def.hardpoints.map((hp) => ({
      weaponId: hp.weaponId,
      x: hp.x,
      y: hp.y,
      arc: hp.arc,
      hasTurret: hp.hasTurret,
      angle,
      cooldown: Math.random() * 0.4,
      burstRemaining: 0,
      burstTimer: 0,
      recoil: 0,
      chargeTimer: 0,
      chargeTargetId: null,
    }));

    const hangars: HangarSlot[] = def.hangars.map((h) => ({
      unitId: h.unitId,
      maxCount: h.squadronSize * h.squadronCount,
      dockedCount: h.squadronSize * h.squadronCount,
      activeIds: [],
      rebuildCost: h.rebuildCost,
      rebuildTime: h.rebuildTime,
      rebuildTimer: 0,
    }));

    const barrierAb = def.abilities.find((a) => a.id === 'forward_barrier');
    const maxForwardBarrierHp = barrierAb ? Math.round(barrierAb.value * (1 + res.shieldBonus) * poolMult) : 0;

    const ship: ShipEntity = {
      id: this.nextId++,
      unitId,
      faction,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      shield: maxShield * (opts.shieldRatio ?? 1),
      maxShield,
      armor: maxArmor * (opts.armorRatio ?? 1),
      maxArmor,
      hull: maxHull * (opts.hullRatio ?? 1),
      maxHull,
      timeSinceHit: SHIELD_REGEN_DELAY + 1,
      subsystemEngine: opts.subsystemEngine ?? 100,
      subsystemWeapon: opts.subsystemWeapon ?? 100,
      order: 'idle',
      orderX: x,
      orderY: y,
      orderTargetId: null,
      targetId: null,
      turrets,
      hangars,
      fightersRecalled: false,
      carrierId: opts.carrierId ?? null,
      selected: false,
      detected: faction === this.playerFaction,
      identified: faction === this.playerFaction,
      cloaked: def.cloaked,
      markedTimer: 0,
      slowTimer: 0,
      boardedTimer: 0,
      commandBuffTimer: 0,
      fighterBuffTimer: 0,
      shieldProjectBonus: 0,
      hitFlashTimer: 0,
      abilityCooldowns: {},
      trail: [],
      trailTick: 0,
      dyingTimer: 0,
      dyingDuration: 0,
      nextSubExplosion: 0,
      speed: 0,
      alt: def.isStarfighter ? 26 + (this.nextId % 3) * 14 : 0,
      desiredHeading: angle,
      ordnance: def.isStarfighter
        ? (def.shipClass === 'bomber' ? BATTLE_CONFIG.starfighter.bomberOrdnance : BATTLE_CONFIG.starfighter.fighterOrdnance)
        : 0,
      maxOrdnance: def.isStarfighter
        ? (def.shipClass === 'bomber' ? BATTLE_CONFIG.starfighter.bomberOrdnance : BATTLE_CONFIG.starfighter.fighterOrdnance)
        : 0,
      rearming: false,
      retreatTimer: 0,
      ammo: BATTLE_CONFIG.ammo.defaultSalvosByClass[def.shipClass] ?? 10,
      maxAmmo: BATTLE_CONFIG.ammo.defaultSalvosByClass[def.shipClass] ?? 10,
      forwardBarrierHp: maxForwardBarrierHp,
      maxForwardBarrierHp,
      forwardBarrierCooldown: 0,
      barrierFlashTimer: 0,
      campaignShipId: opts.campaignShipId,
      isAlliedAi: opts.isAlliedAi,
      slotId: opts.slotId,
      targetPriority: faction === this.playerFaction && !opts.isAlliedAi ? this.activeTargetPriority : 'balanced',
      damageDealt: 0,
      kills: 0,
      lastAttackerId: null,
      admiralId: opts.admiralId ?? null,
      isCommandShip: Boolean(def.isCommandShip),
      commandTierScale,
      commandStatMult,
      spawnX: x,
      spawnY: y,
      reconMode: false,
    };

    this.ships.push(ship);
    this.shipById.set(ship.id, ship);

    if (opts.spawnWings !== false && hangars.length > 0) {
      this.launchAllWings(ship);
    }

    return ship;
  }

  public launchAllWings(carrier: ShipEntity): void {
    carrier.fightersRecalled = false;
    for (const h of carrier.hangars) {
      while (h.dockedCount > 0) {
        h.dockedCount--;
        const spread = (Math.random() - 0.5) * Math.PI * 1.4;
        const dist = (UNITS[carrier.unitId]?.radius ?? 30) + 18 + Math.random() * 20;
        const fx = carrier.x + Math.cos(carrier.angle + spread) * dist;
        const fy = carrier.y + Math.sin(carrier.angle + spread) * dist;
        const wing = this.spawnShip(h.unitId, carrier.faction, fx, fy, carrier.angle, {
          carrierId: carrier.id,
          spawnWings: false,
        });
        if (wing) {
          wing.reconMode = Boolean(carrier.reconMode);
          if (wing.reconMode) {
            wing.order = 'move';
            wing.orderTargetId = null;
          } else {
            wing.order = 'escort';
            wing.orderTargetId = carrier.id;
          }
          wing.targetPriority = carrier.targetPriority;
          h.activeIds.push(wing.id);
        }
      }
    }
  }

  public recallAllWings(carrier: ShipEntity): void {
    carrier.fightersRecalled = true;
    for (const h of carrier.hangars) {
      for (const fid of h.activeIds) {
        const fighter = this.getShip(fid);
        if (fighter && fighter.dyingTimer <= 0) {
          fighter.order = 'retreat';
          fighter.orderTargetId = carrier.id;
          fighter.orderX = carrier.x;
          fighter.orderY = carrier.y;
        }
      }
    }
  }

  public setupSkirmish(
    customFleets?: Partial<Record<FactionId, Array<{ unitId: string; count: number }>>>,
  ): void {
    this.ships = [];
    this.shipById.clear();
    this.projectiles = [];
    this.beams = [];
    this.rings = [];
    this.ripples = [];
    this.supportCraft = [];
    this.debris = [];
    this.orderPings = [];
    this.elapsed = 0;
    this.winner = null;
    this.gameOverBeat = 0;
    this.shipsLost = makeFactionRecord(() => 0);
    this.shipsDestroyed = makeFactionRecord(() => 0);
    this.damageDealtByFaction = makeFactionRecord(() => 0);
    this.killFeed = [];
    this.casualtiesMap.clear();
    this.fallenMvpCandidates = [];
    this.credits = makeFactionRecord(() => 650);
    this.reconReportedIds.clear();
    this.reconContactCount = 0;
    this.radarPulses = [];
    this.stealthPingCooldowns.clear();
    this.factionDetectedShipIds = makeFactionRecord(() => new Set<number>());
    this.captureZones = [];
    this.isDominationMode = false;
    this.dominationScores = {};
    this.dominationTickTimer = 0;
    this.dominationLeadingKey = null;
    this.dominationWinnerFaction = null;
    this.dominationBanner = null;
    this.dominationRespawnTimers = makeFactionRecord(() => 0);
    this.dominationRespawnTemplates = makeFactionRecord(() => []);
    this.factionSpawnAnchors = {};
    this.generateTerrain(this.sectorId ?? 'skirmish');

    const leftFaction: FactionId = this.playerFaction;
    const rightFaction: FactionId = this.enemyFaction;

    // Home bases at opposite ends of the vast naval battlefield
    this.spawnShip(FACTIONS[leftFaction].baseUnitId, leftFaction, 640, WORLD_H / 2, 0);
    this.spawnShip(FACTIONS[rightFaction].baseUnitId, rightFaction, WORLD_W - 640, WORLD_H / 2, Math.PI);

    const resolveFleet = (faction: FactionId): Array<{ unitId: string; count: number }> => {
      const provided = customFleets?.[faction];
      if (!provided) return FACTIONS[faction].skirmishFleet;
      const clean: Array<{ unitId: string; count: number }> = [];
      for (const entry of provided) {
        const def = UNITS[entry.unitId];
        const count = Math.max(0, Math.min(10, Math.floor(entry.count)));
        if (!def || def.faction !== faction || def.shipClass === 'base' || def.shipClass === 'structure') continue;
        if (count > 0) clean.push({ unitId: entry.unitId, count });
      }
      return clean.length > 0 ? clean : FACTIONS[faction].skirmishFleet;
    };

    const spawnFormation = (faction: FactionId, baseX: number, dir: 1 | -1) => {
      const fleet = resolveFleet(faction);
      const unitsToPlace: Array<{ id: string; unitId: string; shipClass: string; radius: number }> = [];
      let idx = 0;
      for (const entry of fleet) {
        const def = UNITS[entry.unitId];
        for (let i = 0; i < entry.count; i++) {
          unitsToPlace.push({
            id: `init_${idx++}`,
            unitId: entry.unitId,
            shipClass: def.shipClass,
            radius: def.radius,
          });
        }
      }
      const isPlayer = faction === this.playerFaction;
      const slots = computeFormationSlots(
        unitsToPlace,
        baseX,
        WORLD_H / 2,
        dir === 1 ? 0 : Math.PI,
        isPlayer ? this.activeFormation : this.enemyFormation,
        isPlayer ? { ...this.activeFormationParams, spacing: Math.max(this.activeFormationParams.spacing, 1.15) } : 1.25
      );
      unitsToPlace.forEach((u, i) => {
        const slot = slots[i] ?? { x: baseX, y: WORLD_H / 2 + (i - 3) * 260, heading: dir === 1 ? 0 : Math.PI };
        const ship = this.spawnShip(u.unitId, faction, slot.x, slot.y, slot.heading);
        if (ship && this.isDemo) {
          ship.order = 'attack';
          ship.orderX = WORLD_W / 2;
          ship.orderY = WORLD_H / 2;
        }
      });
    };

    spawnFormation(leftFaction, 1380, 1);
    spawnFormation(rightFaction, WORLD_W - 1380, -1);
    this.battleKind = 'skirmish';
    this.loggedBattle = false;
    this.reinforcementTimer = BATTLE_CONFIG.reinforcements.waveIntervalSec;
    this.reinforcementWaveCount = makeFactionRecord(() => 0);

    // Select player's flagship capital by default (fallback to largest non-base hull)
    const cap =
      this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass === 'capital') ??
      this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass !== 'base');
    if (cap) cap.selected = true;
  }

  /**
   * Configures a 1v1..6v6 multi-commander Skirmish battle, or a 1v1v1 tri-power free-for-all.
   * Slot 0 is player-controlled; Allies 1..N fight autonomously as Allied AI; Enemies (and optional Third faction) attack all rivals.
   */
  public setupMultiSkirmish(config: MultiSkirmishConfig): void {
    this.ships = [];
    this.shipById.clear();
    this.projectiles = [];
    this.beams = [];
    this.rings = [];
    this.ripples = [];
    this.supportCraft = [];
    this.debris = [];
    this.orderPings = [];
    this.elapsed = 0;
    this.winner = null;
    this.gameOverBeat = 0;
    this.shipsLost = makeFactionRecord(() => 0);
    this.shipsDestroyed = makeFactionRecord(() => 0);
    this.damageDealtByFaction = makeFactionRecord(() => 0);
    this.killFeed = [];
    this.casualtiesMap.clear();
    this.fallenMvpCandidates = [];
    this.credits = makeFactionRecord(() => config.startingCredits ?? DEFAULT_SKIRMISH_CREDITS);
    this.reconReportedIds.clear();
    this.reconContactCount = 0;
    this.radarPulses = [];
    this.stealthPingCooldowns.clear();
    this.factionDetectedShipIds = makeFactionRecord(() => new Set<number>());
    this.isSkirmishLoadoutBattle = true;
    this.skirmishReinforceCooldown = makeFactionRecord(() => 0);

    const mode = resolveSkirmishMode(config);
    const thirdSlot = (mode === '1v1v1' || mode === '1v1v1v1') ? config.thirdFactionSlot : undefined;
    const fourthSlot = mode === '1v1v1v1' ? config.fourthFactionSlot : undefined;
    const isFourWay = Boolean(
      mode === '1v1v1v1' &&
      thirdSlot &&
      fourthSlot &&
      new Set([this.playerFaction, this.enemyFaction, thirdSlot.faction, fourthSlot.faction]).size === 4,
    );
    const isThreeWay = Boolean(
      !isFourWay &&
      mode === '1v1v1' &&
      thirdSlot &&
      thirdSlot.faction !== this.playerFaction &&
      thirdSlot.faction !== this.enemyFaction,
    );

    this.teamByFaction = {};
    this.isTwoVTwoAlliance = false;
    if (isFourWay && thirdSlot && fourthSlot) {
      this.thirdFaction = thirdSlot.faction;
      this.fourthFaction = fourthSlot.faction;
      this.isFourWay = true;
      this.isThreeWay = false;
      this.teamByFaction = {
        [this.playerFaction]: 0,
        [this.enemyFaction]: 1,
        [thirdSlot.faction]: 2,
        [fourthSlot.faction]: 3,
      };
      this.worldW = 7600;
      this.worldH = 5200;
    } else if (isThreeWay && thirdSlot) {
      this.thirdFaction = thirdSlot.faction;
      this.fourthFaction = null;
      this.isThreeWay = true;
      this.isFourWay = false;
      this.teamByFaction = {
        [this.playerFaction]: 0,
        [this.enemyFaction]: 1,
        [thirdSlot.faction]: 2,
      };
      this.worldW = 6800;
      this.worldH = 4400;
    } else {
      this.thirdFaction = null;
      this.fourthFaction = null;
      this.isThreeWay = false;
      this.isFourWay = false;
      this.teamByFaction = {
        [this.playerFaction]: 0,
        [this.enemyFaction]: 1,
      };
      this.worldW = WORLD_W;
      this.worldH = WORLD_H;
    }

    const zonesEnabled = config.captureZonesEnabled ?? true;
    this.isDominationMode = zonesEnabled;
    this.dominationScoreLimit = normalizeDominationScoreLimit(config.dominationScoreLimit);
    this.dominationScores = {};
    this.dominationTickTimer = 0;
    this.dominationLeadingKey = null;
    this.dominationWinnerFaction = null;
    this.dominationBanner = null;
    this.dominationRespawnTimers = makeFactionRecord(() => 0);
    this.dominationRespawnTemplates = makeFactionRecord(() => []);
    this.factionSpawnAnchors = {};

    this.battleKind = isFourWay || isThreeWay || config.teamSize >= 2 ? 'fleet' : 'skirmish';
    this.loggedBattle = false;
    this.reinforcementTimer = BATTLE_CONFIG.reinforcements.waveIntervalSec;
    this.reinforcementWaveCount = makeFactionRecord(() => 0);
    this.generateTerrain(
      this.sectorId ?? (isFourWay ? 'multi_1v1v1v1' : isThreeWay ? 'multi_1v1v1' : `multi_${config.teamSize}`),
    );

    const leftFaction = this.playerFaction;
    const rightFaction = this.enemyFaction;

    // Seed Domination scores cleanly at 0 for each competing team/faction
    const initCompetitors = buildDominationCompetitors({
      participatingFactions: this.getParticipatingFactions(),
      playerFaction: leftFaction,
      enemyFaction: rightFaction,
      teamByFaction: this.teamByFaction,
      isFreeForAll: isThreeWay || isFourWay,
      isTwoVTwoAlliance: Boolean(
        mode === '2v2' &&
          config.allies.length >= 2 &&
          config.enemies.length >= 2 &&
          (config.allies[1]?.faction !== leftFaction || config.enemies[1]?.faction !== rightFaction),
      ),
    });
    for (const c of initCompetitors) {
      this.dominationScores[c.key] = 0;
    }

    // Lock each side's in-battle reinforcement deck to up to 10 chosen unique ship types
    const collectLoadout = (slots: MultiSkirmishConfig['allies'], fac: FactionId): string[] => {
      const merged: string[] = [];
      for (const sl of slots) {
        if (sl.faction !== fac) continue;
        merged.push(...getSlotLoadout(sl));
      }
      return clampLoadout(merged, fac);
    };
    this.skirmishLoadouts[leftFaction] = collectLoadout(config.allies, leftFaction);
    this.skirmishLoadouts[rightFaction] = collectLoadout(config.enemies, rightFaction);
    if (thirdSlot) {
      this.skirmishLoadouts[thirdSlot.faction] = collectLoadout([thirdSlot], thirdSlot.faction);
    }
    if (fourthSlot) {
      this.skirmishLoadouts[fourthSlot.faction] = collectLoadout([fourthSlot], fourthSlot.faction);
    }

    const spawnCornerSide = (
      slotCfg: MultiSkirmishConfig['allies'][number],
      faction: FactionId,
      baseX: number,
      baseY: number,
      isPlayerSide: boolean,
      centerX: number,
      centerY: number,
      isAlliedAiFlag = false,
    ) => {
      const heading = Math.atan2(centerY - baseY, centerX - baseX);
      this.factionSpawnAnchors[faction] = { x: baseX, y: baseY, heading };
      // Domination mode omits rear Command Defense Platforms so combat centers on Capture Zones
      if (!zonesEnabled) {
        this.spawnShip(FACTIONS[faction].baseUnitId, faction, baseX, baseY, heading, {
          isAlliedAi: isAlliedAiFlag,
          slotId: slotCfg.id,
        });
      }

      const unitsToPlace: Array<{ id: string; unitId: string; shipClass: string; radius: number }> = [];
      let uidIdx = 0;
      const rawList = slotCfg.fleet.length > 0 ? slotCfg.fleet : FACTIONS[faction].skirmishFleet;
      for (const entry of rawList) {
        const def = UNITS[entry.unitId];
        const count = Math.max(0, Math.min(10, Math.floor(entry.count)));
        if (!def || def.faction !== faction || def.shipClass === 'base' || def.shipClass === 'structure') continue;
        for (let c = 0; c < count; c++) {
          unitsToPlace.push({
            id: `${slotCfg.id}_${uidIdx++}`,
            unitId: entry.unitId,
            shipClass: def.shipClass,
            radius: def.radius,
          });
        }
      }
      if (unitsToPlace.length > 0 && this.dominationRespawnTemplates[faction].length === 0) {
        this.dominationRespawnTemplates[faction] = unitsToPlace.slice(0, 5).map((u) => u.unitId);
      }
      const fleetCx = baseX + Math.cos(heading) * 720;
      const fleetCy = baseY + Math.sin(heading) * 720;
      const positions = computeFormationSlots(
        unitsToPlace,
        fleetCx,
        fleetCy,
        heading,
        isPlayerSide ? this.activeFormation : this.enemyFormation,
        isPlayerSide ? this.activeFormationParams : 1.15,
      );
      unitsToPlace.forEach((u, i) => {
        const pt = positions[i] ?? { x: fleetCx, y: fleetCy + (i - 2) * 180, heading };
        const ent = this.spawnShip(u.unitId, faction, pt.x, pt.y, pt.heading, {
          isAlliedAi: isAlliedAiFlag,
          slotId: slotCfg.id,
        });
        if (ent && (isAlliedAiFlag || !isPlayerSide || this.isDemo)) {
          ent.order = 'attack';
          ent.orderX = centerX;
          ent.orderY = centerY;
        }
      });

      const cmdUnitId = getCommandShipUnitId(faction);
      const admIds = getSlotAdmiralIds(slotCfg, 0);
      if (isPlayerSide && !isAlliedAiFlag) {
        this.playerAdmiralIds = [...admIds];
        this.playerAdmiralId = this.playerAdmiralIds[0] ?? null;
      } else if (faction === rightFaction) {
        this.enemyAdmiralIds = [...admIds];
        this.enemyAdmiralId = this.enemyAdmiralIds[0] ?? null;
      }
      const perpX = -Math.sin(heading);
      const perpY = Math.cos(heading);
      const admCount = admIds.length;
      const spread = Math.min(1650, Math.max(520, (admCount - 1) * 400));
      admIds.forEach((admId, idx) => {
        const frac = admCount === 1 ? 0 : idx / (admCount - 1) - 0.5;
        const backDist = 440 - Math.abs(frac) * 140;
        const sx = Math.max(240, Math.min(this.worldW - 240, baseX + Math.cos(heading) * backDist + perpX * frac * spread));
        const sy = Math.max(240, Math.min(this.worldH - 240, baseY + Math.sin(heading) * backDist + perpY * frac * spread));
        const ent = this.spawnShip(cmdUnitId, faction, sx, sy, heading, {
          isAlliedAi: isAlliedAiFlag,
          slotId: slotCfg.id,
          admiralId: admId,
        });
        if (ent && (isAlliedAiFlag || !isPlayerSide || this.isDemo)) {
          ent.order = 'attack';
          ent.orderX = centerX;
          ent.orderY = centerY;
        }
      });
    };

    if (isFourWay && thirdSlot && fourthSlot) {
      const w = this.worldW;
      const h = this.worldH;
      const cx = w / 2;
      const cy = h / 2;
      if (config.captureZonesEnabled ?? true) {
        this.captureZones = [
          { id: 'alpha', label: 'ALPHA', x: Math.round(cx), y: Math.round(cy - 680), radius: 460, owner: null, progress: 0, contested: false },
          { id: 'beta', label: 'BRAVO', x: Math.round(cx - 760), y: Math.round(cy), radius: 460, owner: null, progress: 0, contested: false },
          { id: 'gamma', label: 'CHARLIE', x: Math.round(cx + 760), y: Math.round(cy), radius: 460, owner: null, progress: 0, contested: false },
          { id: 'delta', label: 'DELTA', x: Math.round(cx), y: Math.round(cy + 680), radius: 460, owner: null, progress: 0, contested: false },
        ];
      } else {
        this.captureZones = [];
      }
      const pSlot = config.allies[0];
      const eSlot = config.enemies[0];
      if (pSlot) spawnCornerSide(pSlot, leftFaction, 960, h - 820, true, cx, cy);
      if (eSlot) spawnCornerSide(eSlot, rightFaction, w - 960, h - 820, false, cx, cy);
      spawnCornerSide(thirdSlot, thirdSlot.faction, 960, 820, false, cx, cy);
      spawnCornerSide(fourthSlot, fourthSlot.faction, w - 960, 820, false, cx, cy);

      const cap =
        this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass === 'capital') ??
        this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass !== 'base');
      if (cap) cap.selected = true;
      return;
    }

    if (mode === '2v2' && config.allies.length >= 2 && config.enemies.length >= 2) {
      const ally2 = config.allies[1];
      const enemy2 = config.enemies[1];
      const distinctAllies = ally2.faction !== leftFaction;
      const distinctEnemies = enemy2.faction !== rightFaction;
      if (distinctAllies || distinctEnemies) {
        this.isTwoVTwoAlliance = true;
        this.thirdFaction = ally2.faction !== leftFaction && ally2.faction !== rightFaction ? ally2.faction : null;
        this.fourthFaction =
          enemy2.faction !== leftFaction && enemy2.faction !== rightFaction && enemy2.faction !== this.thirdFaction
            ? enemy2.faction
            : null;
        this.teamByFaction = {
          [leftFaction]: 0,
          [ally2.faction]: 0,
          [rightFaction]: 1,
          [enemy2.faction]: 1,
        };
        this.skirmishLoadouts[ally2.faction] = collectLoadout([ally2], ally2.faction);
        this.skirmishLoadouts[enemy2.faction] = collectLoadout([enemy2], enemy2.faction);
        this.morale[ally2.faction] = 95;
        this.morale[enemy2.faction] = 95;

        if (config.captureZonesEnabled ?? true) {
          this.captureZones = [
            { id: 'alpha', label: 'ALPHA', x: WORLD_W / 2, y: Math.round(WORLD_H * 0.24), radius: 460, owner: null, progress: 0, contested: false },
            { id: 'beta', label: 'BRAVO', x: WORLD_W / 2, y: Math.round(WORLD_H * 0.5), radius: 480, owner: null, progress: 0, contested: false },
            { id: 'gamma', label: 'CHARLIE', x: WORLD_W / 2, y: Math.round(WORLD_H * 0.76), radius: 460, owner: null, progress: 0, contested: false },
          ];
        } else {
          this.captureZones = [];
        }
        const cx = WORLD_W / 2;
        const cy = WORLD_H / 2;
        spawnCornerSide(config.allies[0], leftFaction, 680, Math.round(WORLD_H * 0.32), true, cx, cy, false);
        spawnCornerSide(ally2, ally2.faction, 680, Math.round(WORLD_H * 0.68), true, cx, cy, true);
        spawnCornerSide(config.enemies[0], rightFaction, WORLD_W - 680, Math.round(WORLD_H * 0.32), false, cx, cy, false);
        spawnCornerSide(enemy2, enemy2.faction, WORLD_W - 680, Math.round(WORLD_H * 0.68), false, cx, cy, false);

        const cap =
          this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass === 'capital') ??
          this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass !== 'base');
        if (cap) cap.selected = true;
        return;
      }
    }

    if (isThreeWay && thirdSlot) {
      const w = this.worldW;
      const h = this.worldH;
      const centerX = w / 2;
      const centerY = h / 2;

      // 3 Tactical Capture Zones forming a central contested triangle
      if (config.captureZonesEnabled ?? true) {
        this.captureZones = [
          { id: 'alpha', label: 'ALPHA', x: Math.round(centerX), y: Math.round(centerY - 560), radius: 460, owner: null, progress: 0, contested: false },
          { id: 'beta', label: 'BRAVO', x: Math.round(centerX - 620), y: Math.round(centerY + 380), radius: 460, owner: null, progress: 0, contested: false },
          { id: 'gamma', label: 'CHARLIE', x: Math.round(centerX + 620), y: Math.round(centerY + 380), radius: 460, owner: null, progress: 0, contested: false },
        ];
      } else {
        this.captureZones = [];
      }

      const spawnTriangleSide = (
        slotCfg: MultiSkirmishConfig['allies'][number],
        faction: FactionId,
        baseX: number,
        baseY: number,
        isPlayerSide: boolean,
      ) => {
        const heading = Math.atan2(centerY - baseY, centerX - baseX);
        this.factionSpawnAnchors[faction] = { x: baseX, y: baseY, heading };
        if (!zonesEnabled) {
          this.spawnShip(FACTIONS[faction].baseUnitId, faction, baseX, baseY, heading);
        }

        const unitsToPlace: Array<{ id: string; unitId: string; shipClass: string; radius: number }> = [];
        let uidIdx = 0;
        const rawList = slotCfg.fleet.length > 0 ? slotCfg.fleet : FACTIONS[faction].skirmishFleet;
        for (const entry of rawList) {
          const def = UNITS[entry.unitId];
          const count = Math.max(0, Math.min(10, Math.floor(entry.count)));
          if (!def || def.faction !== faction || def.shipClass === 'base' || def.shipClass === 'structure') continue;
          for (let c = 0; c < count; c++) {
            unitsToPlace.push({
              id: `${slotCfg.id}_${uidIdx++}`,
              unitId: entry.unitId,
              shipClass: def.shipClass,
              radius: def.radius,
            });
          }
        }
        if (unitsToPlace.length > 0 && this.dominationRespawnTemplates[faction].length === 0) {
          this.dominationRespawnTemplates[faction] = unitsToPlace.slice(0, 5).map((u) => u.unitId);
        }
        const fleetCx = baseX + Math.cos(heading) * 720;
        const fleetCy = baseY + Math.sin(heading) * 720;
        const positions = computeFormationSlots(
          unitsToPlace,
          fleetCx,
          fleetCy,
          heading,
          isPlayerSide ? this.activeFormation : this.enemyFormation,
          isPlayerSide ? this.activeFormationParams : 1.15,
        );
        unitsToPlace.forEach((u, i) => {
          const pt = positions[i] ?? { x: fleetCx, y: fleetCy + (i - 2) * 180, heading };
          const ent = this.spawnShip(u.unitId, faction, pt.x, pt.y, pt.heading, {
            isAlliedAi: false,
            slotId: slotCfg.id,
          });
          if (ent && (!isPlayerSide || this.isDemo)) {
            ent.order = 'attack';
            ent.orderX = centerX;
            ent.orderY = centerY;
          }
        });

        // 5-tier Admirals + Command Ships in a backline crescent relative to heading
        const cmdUnitId = getCommandShipUnitId(faction);
        const admIds = getSlotAdmiralIds(slotCfg, 0);
        if (isPlayerSide) {
          this.playerAdmiralIds = [...admIds];
          this.playerAdmiralId = this.playerAdmiralIds[0] ?? null;
        } else if (faction === rightFaction) {
          this.enemyAdmiralIds = [...admIds];
          this.enemyAdmiralId = this.enemyAdmiralIds[0] ?? null;
        }
        const perpX = -Math.sin(heading);
        const perpY = Math.cos(heading);
        const admCount = admIds.length;
        const spread = Math.min(1100, Math.max(400, (admCount - 1) * 240));
        admIds.forEach((admId, idx) => {
          const frac = admCount === 1 ? 0 : idx / (admCount - 1) - 0.5;
          const backDist = 420 - Math.abs(frac) * 120;
          const sx = baseX + Math.cos(heading) * backDist + perpX * frac * spread;
          const sy = baseY + Math.sin(heading) * backDist + perpY * frac * spread;
          const ent = this.spawnShip(cmdUnitId, faction, sx, sy, heading, {
            isAlliedAi: false,
            slotId: slotCfg.id,
            admiralId: admId,
          });
          if (ent && (!isPlayerSide || this.isDemo)) {
            ent.order = 'attack';
            ent.orderX = centerX;
            ent.orderY = centerY;
          }
        });
      };

      const playerSlot = config.allies[0];
      const enemySlot = config.enemies[0];
      if (playerSlot) spawnTriangleSide(playerSlot, leftFaction, 960, h - 780, true);
      if (enemySlot) spawnTriangleSide(enemySlot, rightFaction, w - 960, h - 780, false);
      spawnTriangleSide(thirdSlot, thirdSlot.faction, centerX, 740, false);

      const cap =
        this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass === 'capital') ??
        this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass !== 'base');
      if (cap) cap.selected = true;
      return;
    }

    // 3 Tactical Capture Zones down the center lane of the battlefield
    if (config.captureZonesEnabled ?? true) {
      this.captureZones = [
        { id: 'alpha', label: 'ALPHA', x: WORLD_W / 2, y: Math.round(WORLD_H * 0.24), radius: 460, owner: null, progress: 0, contested: false },
        { id: 'beta', label: 'BRAVO', x: WORLD_W / 2, y: Math.round(WORLD_H * 0.5), radius: 480, owner: null, progress: 0, contested: false },
        { id: 'gamma', label: 'CHARLIE', x: WORLD_W / 2, y: Math.round(WORLD_H * 0.76), radius: 460, owner: null, progress: 0, contested: false },
      ];
    } else {
      this.captureZones = [];
    }

    this.factionSpawnAnchors[leftFaction] = { x: 520, y: WORLD_H / 2, heading: 0 };
    this.factionSpawnAnchors[rightFaction] = { x: WORLD_W - 520, y: WORLD_H / 2, heading: Math.PI };

    // Orbital Home Bases at opposing flanks ONLY when Capture Zones (Domination) are disabled
    if (!zonesEnabled) {
      this.spawnShip(FACTIONS[leftFaction].baseUnitId, leftFaction, 520, WORLD_H / 2, 0);
      this.spawnShip(FACTIONS[rightFaction].baseUnitId, rightFaction, WORLD_W - 520, WORLD_H / 2, Math.PI);
    }

    const n = Math.max(1, Math.min(6, config.teamSize));
    const laneTop = 760;
    const laneBottom = WORLD_H - 760;
    const laneY = (slotIdx: number) =>
      n === 1 ? WORLD_H / 2 : laneTop + ((laneBottom - laneTop) * slotIdx) / Math.max(1, n - 1);

    const spawnTeam = (
      slots: MultiSkirmishConfig['allies'],
      faction: FactionId,
      baseX: number,
      dir: 1 | -1,
      isAlliedSide: boolean
    ) => {
      slots.slice(0, n).forEach((slotCfg, idx) => {
        const unitsToPlace: Array<{ id: string; unitId: string; shipClass: string; radius: number }> = [];
        let uidIdx = 0;
        const rawList = slotCfg.fleet.length > 0 ? slotCfg.fleet : FACTIONS[faction].skirmishFleet;
        for (const entry of rawList) {
          const def = UNITS[entry.unitId];
          const count = Math.max(0, Math.min(10, Math.floor(entry.count)));
          if (!def || def.faction !== faction || def.shipClass === 'base' || def.shipClass === 'structure') continue;
          for (let c = 0; c < count; c++) {
            unitsToPlace.push({
              id: `${slotCfg.id}_${uidIdx++}`,
              unitId: entry.unitId,
              shipClass: def.shipClass,
              radius: def.radius,
            });
          }
        }
        if (unitsToPlace.length > 0 && this.dominationRespawnTemplates[faction].length === 0) {
          this.dominationRespawnTemplates[faction] = unitsToPlace.slice(0, 5).map((u) => u.unitId);
        }
        const cy = laneY(idx);
        const cx = baseX + (idx % 2 === 0 ? 0 : dir * 320);
        const positions = computeFormationSlots(
          unitsToPlace,
          cx,
          cy,
          dir === 1 ? 0 : Math.PI,
          isAlliedSide ? this.activeFormation : this.enemyFormation,
          isAlliedSide ? this.activeFormationParams : 1.15
        );
        const isAlliedAi = isAlliedSide && !slotCfg.isPlayer;
        unitsToPlace.forEach((u, i) => {
          const pt = positions[i] ?? { x: cx, y: cy + (i - 2) * 200, heading: dir === 1 ? 0 : Math.PI };
          const ent = this.spawnShip(u.unitId, faction, pt.x, pt.y, pt.heading, {
            isAlliedAi,
            slotId: slotCfg.id,
          });
          if (ent && (isAlliedAi || !isAlliedSide || this.isDemo)) {
            ent.order = 'attack';
            ent.orderX = WORLD_W / 2;
            ent.orderY = cy;
          }
        });
      });
    };

    // Spawn all chosen 5-tier Admirals with their Command Ships in a backline crescent per team
    const spawnTeamAdmirals = (
      slots: MultiSkirmishConfig['allies'],
      fac: FactionId,
      baseX: number,
      dir: 1 | -1,
      isAlliedSide: boolean
    ) => {
      const cmdUnitId = getCommandShipUnitId(fac);
      const gathered: Array<{ admId: string; isAlliedAi: boolean; slotId: string }> = [];
      const seenAdm = new Set<string>();
      slots.slice(0, n).forEach((slotCfg, idx) => {
        const ids = getSlotAdmiralIds(slotCfg, idx);
        for (const aid of ids) {
          if (seenAdm.has(aid)) continue;
          seenAdm.add(aid);
          gathered.push({
            admId: aid,
            isAlliedAi: isAlliedSide && !slotCfg.isPlayer,
            slotId: slotCfg.id,
          });
        }
      });
      // For player side ensure Admiral list covers all 5 hierarchy slots of slot 0
      const targetList = isAlliedSide ? this.playerAdmiralIds : this.enemyAdmiralIds;
      for (const g of gathered) {
        if (!targetList.includes(g.admId)) targetList.push(g.admId);
      }
      if (isAlliedSide) this.playerAdmiralId = this.playerAdmiralIds[0] ?? null;
      else this.enemyAdmiralId = this.enemyAdmiralIds[0] ?? null;

      const count = gathered.length;
      const spreadY = Math.min(1800, Math.max(420, (count - 1) * 260));
      gathered.forEach((g, idx) => {
        const frac = count === 1 ? 0 : idx / (count - 1) - 0.5;
        const sy = WORLD_H / 2 + frac * spreadY;
        const sx = baseX - dir * (280 + Math.abs(frac) * 180);
        const ent = this.spawnShip(cmdUnitId, fac, sx, sy, dir === 1 ? 0 : Math.PI, {
          isAlliedAi: g.isAlliedAi,
          slotId: g.slotId,
          admiralId: g.admId,
        });
        if (ent && (g.isAlliedAi || !isAlliedSide || this.isDemo)) {
          ent.order = 'attack';
          ent.orderX = WORLD_W / 2;
          ent.orderY = sy;
        }
      });
    };

    spawnTeam(config.allies, leftFaction, 1340, 1, true);
    spawnTeamAdmirals(config.allies, leftFaction, 1340, 1, true);
    spawnTeam(config.enemies, rightFaction, WORLD_W - 1340, -1, false);
    spawnTeamAdmirals(config.enemies, rightFaction, WORLD_W - 1340, -1, false);

    const cap =
      this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass === 'capital') ??
      this.ships.find((s) => s.faction === this.playerFaction && !s.isAlliedAi && UNITS[s.unitId].shipClass !== 'base');
    if (cap) cap.selected = true;
  }

  public getShip(id: number | null): ShipEntity | undefined {
    if (id === null) return undefined;
    const hit = this.shipById.get(id);
    if (hit) return hit;
    if (this.shipById.size !== this.ships.length) {
      this.rebuildShipIndex();
      return this.shipById.get(id);
    }
    return undefined;
  }

  public getSelectedShips(): ShipEntity[] {
    return this.ships.filter((s) => s.selected && s.faction === this.playerFaction && !s.isAlliedAi && s.dyingTimer <= 0);
  }

  public deselectAll(): void {
    for (const s of this.ships) s.selected = false;
  }

  public selectAllPlayerUnits(): number {
    let count = 0;
    for (const s of this.ships) {
      const def = UNITS[s.unitId];
      const match =
        s.faction === this.playerFaction &&
        !s.isAlliedAi &&
        s.dyingTimer <= 0 &&
        def.shipClass !== 'base' &&
        def.shipClass !== 'structure';
      s.selected = match;
      if (match) count++;
    }
    return count;
  }

  public selectUnitsByIds(ids: Set<number>): number {
    let count = 0;
    for (const s of this.ships) {
      const match =
        ids.has(s.id) &&
        s.faction === this.playerFaction &&
        !s.isAlliedAi &&
        s.dyingTimer <= 0;
      s.selected = match;
      if (match) count++;
    }
    return count;
  }

  public selectUnitTypeFromHud(unitId: string, shiftKey = false): number {
    const ids = computeShipIdsForCardClick(this.ships, this.playerFaction, unitId, shiftKey);
    return this.selectUnitsByIds(ids);
  }

  public selectAdmiralTaskForce(
    admiralId: string,
    additive = false,
  ): { count: number; focusX?: number; focusY?: number } {
    if (!additive) {
      for (const s of this.ships) s.selected = false;
    }
    let count = 0;
    let cmdShip: ShipEntity | undefined;
    let firstSelected: ShipEntity | undefined;
    for (const s of this.ships) {
      if (s.faction !== this.playerFaction || s.isAlliedAi || s.dyingTimer > 0) continue;
      const belongs = s.admiralId === admiralId || s.delegatedAdmiralId === admiralId;
      if (belongs) {
        s.selected = true;
        if (s.admiralId === admiralId) cmdShip = s;
        if (!firstSelected) firstSelected = s;
        count++;
      } else if (additive && s.selected) {
        count++;
      }
    }
    const anchor = cmdShip ?? firstSelected;
    return anchor
      ? { count, focusX: anchor.x, focusY: anchor.y }
      : { count };
  }

  public selectInRect(x1: number, y1: number, x2: number, y2: number, additive = false): void {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    if (!additive) {
      for (const s of this.ships) s.selected = false;
    }
    let foundNonFighter = false;
    const hits: ShipEntity[] = [];
    for (const s of this.ships) {
      if (s.faction !== this.playerFaction || s.isAlliedAi || s.dyingTimer > 0) continue;
      const r = UNITS[s.unitId].radius;
      if (s.x + r >= minX && s.x - r <= maxX && s.y + r >= minY && s.y - r <= maxY) {
        hits.push(s);
        if (!UNITS[s.unitId].isStarfighter) foundNonFighter = true;
      }
    }
    for (const h of hits) {
      if (foundNonFighter && UNITS[h.unitId].isStarfighter && hits.length > 4) continue;
      h.selected = true;
    }
  }

  public selectAtPoint(wx: number, wy: number, additive = false): ShipEntity | null {
    let best: ShipEntity | null = null;
    let bestDist = Infinity;
    for (const s of this.ships) {
      if (s.dyingTimer > 0) continue;
      if (s.faction !== this.playerFaction && !s.detected && !this.revealAll) continue;
      const def = UNITS[s.unitId];
      const r = Math.max(18, def.radius + 6);
      const d = Math.hypot(s.x - wx, s.y - wy);
      if (d <= r && d < bestDist) {
        best = s;
        bestDist = d;
      }
    }
    if (!additive) {
      for (const s of this.ships) s.selected = false;
    }
    if (best && best.faction === this.playerFaction && !best.isAlliedAi) {
      best.selected = true;
    }
    return best;
  }

  public setFormation(formation: FormationType, ships?: ShipEntity[]): void {
    this.activeFormation = formation;
    this.activeFormationParams = getDefaultFormationParams(formation);
    this.redeployFormation(ships);
  }

  public setFormationPreset(params: FormationParams, ships?: ShipEntity[]): void {
    const clean = sanitizeFormationParams(params);
    this.activeFormation = clean.baseShape;
    this.activeFormationParams = clean;
    this.redeployFormation(ships);
  }

  public setTargetPriority(priority: SubsystemTargetPriority, ships?: ShipEntity[]): void {
    this.activeTargetPriority = priority;
    const selected = ships ?? this.getSelectedShips();
    const targets =
      selected.length > 0
        ? selected
        : this.ships.filter((s) => s.faction === this.playerFaction && !s.isAlliedAi && s.dyingTimer <= 0);
    const idSet = new Set(targets.map((s) => s.id));
    for (const s of targets) {
      s.targetPriority = priority;
    }
    // Sync launched fighter squadrons of updated carriers
    for (const s of this.ships) {
      if (s.carrierId !== null && idSet.has(s.carrierId)) {
        s.targetPriority = priority;
      }
    }
  }

  public getActiveTargetPriority(): SubsystemTargetPriority {
    const selected = this.getSelectedShips();
    if (selected.length > 0) return selected[0].targetPriority;
    return this.activeTargetPriority;
  }

  private redeployFormation(ships?: ShipEntity[]): void {
    const group = (ships ?? this.getSelectedShips()).filter(
      (s) => UNITS[s.unitId].shipClass !== 'base' && UNITS[s.unitId].shipClass !== 'structure' && !UNITS[s.unitId].isStarfighter
    );
    if (group.length === 0) return;
    const cx = group.reduce((a, s) => a + s.x, 0) / group.length;
    const cy = group.reduce((a, s) => a + s.y, 0) / group.length;
    const avgHeading = group[0].angle;
    this.issueOrder('move', cx, cy, null, group, avgHeading);
  }

  public issueOrder(
    order: OrderType,
    wx: number,
    wy: number,
    targetId: number | null = null,
    ships?: ShipEntity[],
    headingOverride?: number
  ): void {
    const group = ships ?? this.getSelectedShips();
    if (group.length === 0) return;

    const movable = group.filter(
      (s) => UNITS[s.unitId].shipClass !== 'base' && UNITS[s.unitId].shipClass !== 'structure'
    );
    if (movable.length === 0) return;

    const cx = movable.reduce((a, s) => a + s.x, 0) / movable.length;
    const cy = movable.reduce((a, s) => a + s.y, 0) / movable.length;
    const groupHeading = headingOverride ?? (Math.hypot(wx - cx, wy - cy) > 25 ? Math.atan2(wy - cy, wx - cx) : movable[0].angle);

    // Assign each warship its own non-overlapping formation slot at destination
    const isPlayerGroup = movable[0].faction === this.playerFaction;
    const formation = isPlayerGroup ? this.activeFormation : this.enemyFormation;
    const slotList = computeFormationSlots(
      movable.map((s) => ({
        id: String(s.id),
        shipClass: UNITS[s.unitId].shipClass,
        radius: UNITS[s.unitId].radius,
      })),
      wx,
      wy,
      groupHeading,
      formation,
      isPlayerGroup ? this.activeFormationParams : 1.15
    );
    const slotMap = new Map(slotList.map((sl) => [sl.id, sl]));

    movable.forEach((s) => {
      const def = UNITS[s.unitId];
      // Retreating warships are forced to return all the way to their spawn area — cannot stop halfway
      if (!def.isStarfighter && s.order === 'retreat' && order !== 'retreat') {
        return;
      }
      // Manual player orders reclaim control from delegated sub-commander AI
      if (isPlayerGroup && ships === undefined && s.delegatedAdmiralId) {
        s.delegatedAdmiralId = null;
      }
      s.order = order;
      s.orderTargetId = targetId;
      const slot = slotMap.get(String(s.id));
      if (order === 'move' || order === 'defend') {
        s.orderX = Math.max(110, Math.min(WORLD_W - 110, slot ? slot.x : wx));
        s.orderY = Math.max(110, Math.min(WORLD_H - 110, slot ? slot.y : wy));
        s.desiredHeading = slot ? slot.heading : groupHeading;
      } else if (order === 'retreat') {
        const base = this.ships.find((b) => b.faction === s.faction && UNITS[b.unitId].shipClass === 'base' && b.dyingTimer <= 0);
        s.orderX = base ? base.x + (base.x < this.worldW / 2 ? 280 : -280) : (s.spawnX ?? wx);
        s.orderY = base ? base.y : (s.spawnY ?? wy);
        // Retreating takes time (turning/spooling hyperdrive) and exposes rear engines
        s.retreatTimer = Math.max(
          s.retreatTimer,
          UNITS[s.unitId].shipClass === 'capital'
            ? BATTLE_CONFIG.retreat.spoolTimeCapital
            : BATTLE_CONFIG.retreat.spoolTimeSmall
        );
        audio.playRetreatChime();
      } else {
        s.orderX = slot ? slot.x : wx;
        s.orderY = slot ? slot.y : wy;
      }
      if (order === 'attack' && targetId !== null) {
        s.targetId = targetId;
      }
    });

    const pingColor =
      order === 'attack' ? '#ef4444' :
      order === 'defend' ? '#f59e0b' :
      order === 'escort' ? '#38bdf8' :
      order === 'retreat' ? '#a78bfa' : '#4ade80';
    this.orderPings.push({ x: wx, y: wy, color: pingColor, life: 0.65, maxLife: 0.65 });
    audio.playOrderConfirm();
  }

  public saveControlGroup(num: number): void {
    const ids = this.getSelectedShips().map((s) => s.id);
    if (ids.length > 0) this.controlGroups[num] = ids;
  }

  /** Toggles starfighter recon mode (leave home-ship patrol and scout while keeping safe distance from enemies). */
  public toggleFighterRecon(ships?: ShipEntity[]): boolean {
    const group = ships ?? this.getSelectedShips();
    if (group.length === 0) return false;
    const affected: ShipEntity[] = [];
    for (const s of group) {
      const def = UNITS[s.unitId];
      if (def.isStarfighter) {
        affected.push(s);
      } else if (s.hangars.length > 0) {
        for (const h of s.hangars) {
          for (const fid of h.activeIds) {
            const f = this.getShip(fid);
            if (f && f.dyingTimer <= 0) affected.push(f);
          }
        }
      }
    }
    if (affected.length === 0) return false;
    const nextVal = !affected.every((s) => Boolean(s.reconMode));
    for (const s of affected) {
      s.reconMode = nextVal;
      if (nextVal) {
        s.order = 'move';
        s.orderTargetId = null;
      } else if (s.carrierId !== null) {
        s.order = 'escort';
        s.orderTargetId = s.carrierId;
      }
    }
    for (const c of group) {
      if (c.hangars.length > 0) c.reconMode = nextVal;
    }
    audio.playOrderConfirm();
    return nextVal;
  }

  public recallControlGroup(num: number): boolean {
    const ids = this.controlGroups[num];
    if (!ids || ids.length === 0) return false;
    let found = false;
    for (const s of this.ships) {
      const match = ids.includes(s.id) && s.faction === this.playerFaction && !s.isAlliedAi && s.dyingTimer <= 0;
      s.selected = match;
      if (match) found = true;
    }
    return found;
  }

  public step(rawDt: number): void {
    const clampedDt = Math.min(Math.max(0, rawDt), 0.1);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - clampedDt * 1.9);

    if (this.paused) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= clampedDt;
      this.updateVisualFX(clampedDt * 0.35);
      return;
    }

    const totalSimDt = clampedDt * this.speed;
    if (totalSimDt <= 0) return;

    // Fixed-timestep sub-stepping keeps movement, projectiles, and timers running accurately
    // at 2x–16x speeds regardless of frame rate (never hitting movement.ts's 0.05s clamp).
    const MAX_SIM_SUBSTEP = 0.04;
    const subSteps = Math.max(1, Math.min(40, Math.ceil(totalSimDt / MAX_SIM_SUBSTEP)));
    const subDt = totalSimDt / subSteps;

    for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
      this.elapsed += subDt;
      if (this.shipById.size !== this.ships.length) {
        this.rebuildShipIndex();
      }

      // Gentle passive resource flow in skirmish so carriers can rebuild wings
      for (const f of FACTION_IDS) {
        this.credits[f] += subDt * 4.5;
      }

      // Reset transient aura flags
      for (let i = 0; i < this.ships.length; i++) {
        const s = this.ships[i];
        s.shieldProjectBonus = 0;
        if (s.commandBuffTimer > 0) s.commandBuffTimer -= subDt;
        if (s.fighterBuffTimer > 0) s.fighterBuffTimer -= subDt;
        if (s.markedTimer > 0) s.markedTimer -= subDt;
        if (s.slowTimer > 0) s.slowTimer -= subDt;
        if (s.boardedTimer > 0) s.boardedTimer -= subDt;
        if (s.hitFlashTimer > 0) s.hitFlashTimer -= subDt;
        s.timeSinceHit += subDt;
      }

      if (stepIdx === subSteps - 1 || (stepIdx & 3) === 0) {
        this.updateSensorDetection();
      }
      this.updateCaptureZones(subDt);
      this.updateMorale(subDt);
      this.updateAbilities(subDt);
      this.updateHangars(subDt);
      this.updateShips(subDt);
      this.updateSupportCraft(subDt);
      this.updateProjectiles(subDt);
      this.checkWinCondition(subDt);
    }
    // Particles, beams, rings, and smoke are purely visual — advance once per frame instead of up to 40x at 16x speed
    this.updateVisualFX(totalSimDt);
  }

  public getActiveWarshipCount(faction: FactionId): number {
    let count = 0;
    for (const s of this.ships) {
      if (s.faction !== faction || s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];
      if (!def || def.isStarfighter || def.shipClass === 'base' || def.shipClass === 'structure') continue;
      count++;
    }
    return count;
  }

  public enqueueReserveShip(faction: FactionId, entry: ReserveShipEntry): void {
    this.reinforcementReserves[faction].push(entry);
  }

  public getEffectiveMaxActiveWarships(faction: FactionId): number {
    return this.maxActiveWarshipsPerSide + (faction === 'dronos' ? DRONOS_SWARM_CAP_BONUS : 0);
  }

  public deployFromReserves(faction: FactionId, maxCount?: number): number {
    const queue = this.reinforcementReserves[faction];
    if (!queue || queue.length === 0) return 0;
    const cap = this.getEffectiveMaxActiveWarships(faction);
    const limit = maxCount ?? cap;
    const openSlots = Math.max(0, cap - this.getActiveWarshipCount(faction));
    const count = Math.min(openSlots, limit, queue.length);
    if (count <= 0) return 0;

    const isPlayer = faction === this.playerFaction;
    const isThird = this.isThreeWay && this.thirdFaction === faction;
    const dir = isPlayer ? 1 : -1;
    const edgeX = isThird ? this.worldW / 2 : isPlayer ? 240 : this.worldW - 240;
    const baseY = isThird ? this.worldH - 260 : this.worldH / 2;
    const heading = isThird ? -Math.PI / 2 : isPlayer ? 0 : Math.PI;

    let deployed = 0;
    for (let i = 0; i < count; i++) {
      const entry = queue.shift()!;
      const def = UNITS[entry.unitId];
      if (!def) continue;
      const jitterY = isThird ? 0 : (Math.random() - 0.5) * Math.min(1800, this.worldH * 0.45);
      const jitterX = isThird ? (Math.random() - 0.5) * Math.min(1800, this.worldW * 0.35) : 0;
      const sx = Math.max(180, Math.min(this.worldW - 180, edgeX + jitterX));
      const sy = Math.max(220, Math.min(this.worldH - 220, baseY + jitterY));
      const ship = this.spawnShip(entry.unitId, faction, sx, sy, heading, {
        campaignShipId: entry.campaignShipId,
        hullRatio: entry.hullRatio,
        armorRatio: entry.armorRatio,
        shieldRatio: entry.shieldRatio,
        subsystemEngine: entry.subsystemEngine,
        subsystemWeapon: entry.subsystemWeapon,
        admiralId: entry.admiralId,
      });
      if (ship) {
        ship.order = 'move';
        ship.orderX = isThird ? sx : sx + dir * 560;
        ship.orderY = isThird ? sy - 560 : sy;
        this.rings.push({
          x: sx,
          y: sy,
          radius: 18,
          maxRadius: Math.max(120, def.radius * 3.0),
          color: isPlayer ? '#38bdf8' : isThird ? '#34d399' : '#f87171',
          life: 0.75,
          maxLife: 0.75,
          width: 3,
        });
        deployed++;
      }
    }
    if (deployed > 0 && isPlayer) audio.playReinforcementHorn();
    return deployed;
  }

  /**
   * Summons a reinforcement ship from the faction's chosen 10-ship Skirmish loadout
   * near the backline using live Battle Credits. Excess beyond 40 active warships queues into Rear Reserves.
   */
  public summonSkirmishReinforcement(
    faction: FactionId,
    unitId: string,
  ): { ship?: ShipEntity; queued?: boolean; error?: string } {
    if (this.winner) return { error: 'Battle already concluded.' };
    if (!this.isSkirmishLoadoutBattle) return { error: 'Reinforcements only available in Skirmish Loadout mode.' };
    const deck = this.skirmishLoadouts[faction] ?? [];
    if (!deck.includes(unitId)) return { error: 'Ship is not in your 10-ship loadout.' };
    const def = UNITS[unitId];
    if (!def || def.faction !== faction) return { error: 'Invalid unit.' };
    if (this.credits[faction] < def.cost) return { error: `Need ${def.cost} Credits.` };

    this.credits[faction] -= def.cost;
    const isPlayer = faction === this.playerFaction;
    if (!def.isStarfighter && this.getActiveWarshipCount(faction) >= this.getEffectiveMaxActiveWarships(faction)) {
      this.enqueueReserveShip(faction, { unitId });
      return { queued: true };
    }
    const base = this.ships.find((s) => s.faction === faction && UNITS[s.unitId].shipClass === 'base' && s.dyingTimer <= 0);
    const anchor = this.factionSpawnAnchors[faction];
    const isThird = this.isThreeWay && this.thirdFaction === faction;
    const anchorX = base ? base.x : anchor ? anchor.x : isThird ? this.worldW / 2 : isPlayer ? 520 : this.worldW - 520;
    const anchorY = base ? base.y : anchor ? anchor.y : isThird ? 740 : this.worldH / 2;
    const heading = anchor
      ? anchor.heading
      : this.isThreeWay
        ? Math.atan2(this.worldH / 2 - anchorY, this.worldW / 2 - anchorX)
        : isPlayer
          ? 0
          : Math.PI;
    const jitter = (Math.random() - 0.5) * 680;
    const spawnX = Math.max(220, Math.min(this.worldW - 220, anchorX + Math.cos(heading) * 260 - Math.sin(heading) * jitter));
    const spawnY = Math.max(260, Math.min(this.worldH - 260, anchorY + Math.sin(heading) * 260 + Math.cos(heading) * jitter));

    const ship = this.spawnShip(unitId, faction, spawnX, spawnY, heading);
    if (!ship) return { error: 'Failed to deploy ship.' };
    ship.order = 'move';
    ship.orderX = Math.max(280, Math.min(this.worldW - 280, spawnX + Math.cos(heading) * 480));
    ship.orderY = Math.max(280, Math.min(this.worldH - 280, spawnY + Math.sin(heading) * 480));
    this.rings.push({
      x: spawnX,
      y: spawnY,
      radius: 18,
      maxRadius: Math.max(120, def.radius * 3.2),
      color: isPlayer ? '#38bdf8' : '#f87171',
      life: 0.75,
      maxLife: 0.75,
      width: 3,
    });
    if (isPlayer) audio.playReinforcementHorn();
    return { ship };
  }

  /**
   * Lists friendly/enemy Admiral commanders present in this battle with their
   * fleet-point command cap and current delegated usage.
   */
  public getBattleAdmirals(faction: FactionId): BattleAdmiralStatus[] {
    const idList = faction === this.playerFaction ? this.playerAdmiralIds : this.enemyAdmiralIds;
    const cmdShips = this.ships.filter((s) => s.faction === faction && s.isCommandShip);
    const seen = new Set<string>();
    const orderedIds: string[] = [];
    for (const cs of cmdShips) {
      if (cs.admiralId && !seen.has(cs.admiralId)) {
        seen.add(cs.admiralId);
        orderedIds.push(cs.admiralId);
      }
    }
    for (const id of idList) {
      if (id && !seen.has(id)) {
        seen.add(id);
        orderedIds.push(id);
      }
    }

    return orderedIds
      .map((admiralId) => {
        const prof = ADMIRAL_BY_ID[admiralId];
        if (!prof) return null;
        const ship = cmdShips.find((s) => s.admiralId === admiralId && s.dyingTimer <= 0) ?? null;
        const delegated = this.ships.filter(
          (s) => s.faction === faction && s.dyingTimer <= 0 && s.delegatedAdmiralId === admiralId
        );
        const usedPoints = delegated.reduce(
          (acc, s) => acc + (ECONOMY_CONFIG.supplyOverrides[s.unitId] ?? UNITS[s.unitId]?.fleetSupply ?? 1),
          0
        );
        return {
          admiralId,
          name: prof.name,
          rankLabel: prof.rankLabel,
          accentColor: prof.accentColor,
          shipId: ship?.id ?? null,
          alive: Boolean(ship) || cmdShips.length === 0,
          commandCap: prof.maxCommandPoints,
          usedPoints,
          delegatedShipCount: delegated.length,
        };
      })
      .filter((x): x is BattleAdmiralStatus => Boolean(x));
  }

  /**
   * Delegates currently selected player ships to an Admiral's autonomous tactical AI,
   * strictly enforcing each Admiral's fleet-point command capacity and automatically
   * overflowing any excess ships into other available alive Admirals.
   */
  public delegateSelectedToAdmiral(admiralId: string): {
    assigned: number;
    overflowAssigned: number;
    skipped: number;
    usedPoints: number;
    cap: number;
  } {
    const battleAdmirals = this.getBattleAdmirals(this.playerFaction);
    const primaryEntry = battleAdmirals.find((a) => a.admiralId === admiralId);
    const primaryProf = ADMIRAL_BY_ID[admiralId];
    const primaryCap = primaryEntry?.commandCap ?? primaryProf?.maxCommandPoints ?? 16;

    const admOrder: string[] = [];
    const admCap = new Map<string, number>();
    const admUsed = new Map<string, number>();
    const aliveSet = new Set<string>();

    const primaryAlive = primaryEntry ? primaryEntry.alive : true;
    if (primaryAlive) {
      admOrder.push(admiralId);
      aliveSet.add(admiralId);
    }
    admCap.set(admiralId, primaryCap);
    admUsed.set(admiralId, 0);

    for (const adm of battleAdmirals) {
      if (adm.admiralId === admiralId) continue;
      admCap.set(adm.admiralId, adm.commandCap);
      admUsed.set(adm.admiralId, 0);
      if (adm.alive) {
        admOrder.push(adm.admiralId);
        aliveSet.add(adm.admiralId);
      }
    }

    for (const s of this.ships) {
      if (s.faction === this.playerFaction && s.dyingTimer <= 0 && s.delegatedAdmiralId) {
        const pts = ECONOMY_CONFIG.supplyOverrides[s.unitId] ?? UNITS[s.unitId]?.fleetSupply ?? 1;
        admUsed.set(s.delegatedAdmiralId, (admUsed.get(s.delegatedAdmiralId) ?? 0) + pts);
      }
    }

    const selected = this.getSelectedShips().filter((s) => {
      const def = UNITS[s.unitId];
      return def && def.shipClass !== 'base' && def.shipClass !== 'structure' && !s.isCommandShip;
    });

    let assigned = 0;
    let overflowAssigned = 0;
    let skipped = 0;

    for (const s of selected) {
      if (s.delegatedAdmiralId === admiralId && primaryAlive) {
        assigned++;
        continue;
      }

      const pts = ECONOMY_CONFIG.supplyOverrides[s.unitId] ?? UNITS[s.unitId]?.fleetSupply ?? 1;
      const curAdm = s.delegatedAdmiralId;
      const curUsedPrimary = admUsed.get(admiralId) ?? 0;

      // Reassign from another admiral to primary if primary is alive and has room;
      // otherwise preserve already-delegated alive ships on their current admiral.
      if (curAdm && curAdm !== admiralId && aliveSet.has(curAdm)) {
        if (primaryAlive && curUsedPrimary + pts <= primaryCap) {
          admUsed.set(curAdm, Math.max(0, (admUsed.get(curAdm) ?? 0) - pts));
          admUsed.set(admiralId, curUsedPrimary + pts);
          s.delegatedAdmiralId = admiralId;
          assigned++;
        } else {
          assigned++;
          overflowAssigned++;
        }
        continue;
      }

      let targetAdm: string | null = null;
      for (const candidateId of admOrder) {
        const used = admUsed.get(candidateId) ?? 0;
        const cCap = admCap.get(candidateId) ?? 16;
        if (used + pts <= cCap) {
          targetAdm = candidateId;
          break;
        }
      }

      if (!targetAdm) {
        skipped++;
        continue;
      }

      if (curAdm) {
        admUsed.set(curAdm, Math.max(0, (admUsed.get(curAdm) ?? 0) - pts));
      }
      s.delegatedAdmiralId = targetAdm;
      admUsed.set(targetAdm, (admUsed.get(targetAdm) ?? 0) + pts);
      assigned++;
      if (targetAdm !== admiralId) {
        overflowAssigned++;
      }
    }

    return {
      assigned,
      overflowAssigned,
      skipped,
      usedPoints: admUsed.get(admiralId) ?? 0,
      cap: primaryCap,
    };
  }

  public reclaimSelectedFromDelegation(): number {
    let count = 0;
    for (const s of this.getSelectedShips()) {
      if (s.delegatedAdmiralId) {
        s.delegatedAdmiralId = null;
        count++;
      }
    }
    return count;
  }

  public getDominationHudState(): DominationHudState {
    const isFreeForAll = Boolean(this.isFourWay || (this.isThreeWay && this.thirdFaction));
    const competitors = buildDominationCompetitors({
      participatingFactions: this.getParticipatingFactions(),
      playerFaction: this.playerFaction,
      enemyFaction: this.enemyFaction,
      teamByFaction: this.teamByFaction,
      isFreeForAll,
      isTwoVTwoAlliance: this.isTwoVTwoAlliance,
    });
    const heldByKey: Record<string, number> = {};
    for (const c of competitors) heldByKey[c.key] = 0;
    for (const z of this.captureZones) {
      if (!z.owner) continue;
      const key = getCompetitorKeyForFaction(z.owner, this.teamByFaction, isFreeForAll);
      heldByKey[key] = (heldByKey[key] ?? 0) + 1;
    }
    const entries: DominationTeamScoreEntry[] = competitors.map((c) => {
      const held = heldByKey[c.key] ?? 0;
      return {
        key: c.key,
        label: c.label,
        faction: c.faction,
        teamId: c.teamId,
        score: Math.round(this.dominationScores[c.key] ?? 0),
        zonesHeld: held,
        ratePerSec: held,
        isPlayerSide: c.isPlayerSide,
      };
    });
    return {
      enabled: this.isDominationMode && this.captureZones.length > 0,
      scoreLimit: this.dominationScoreLimit,
      leadingKey: this.dominationLeadingKey,
      entries,
      playerRespawnSec: Math.max(0, Math.ceil(this.dominationRespawnTimers[this.playerFaction] ?? 0)),
      banner: this.dominationBanner ? { ...this.dominationBanner } : null,
    };
  }

  private deployDominationRespawnWave(faction: FactionId): void {
    const anchor = this.factionSpawnAnchors[faction] ?? {
      x: faction === this.playerFaction ? 520 : this.worldW - 520,
      y: this.worldH / 2,
      heading: faction === this.playerFaction ? 0 : Math.PI,
    };
    const fallbackDeck = this.skirmishLoadouts[faction] ?? [];
    const template =
      this.dominationRespawnTemplates[faction]?.length > 0
        ? this.dominationRespawnTemplates[faction]
        : fallbackDeck.slice(0, 4);
    const waveIds = template.slice(0, 4);
    if (waveIds.length === 0) return;

    const perpX = -Math.sin(anchor.heading);
    const perpY = Math.cos(anchor.heading);
    const openZones = this.captureZones.filter((z) => z.owner !== faction);
    const rallyZone = openZones[0] ?? this.captureZones[0];
    const isPlayer = faction === this.playerFaction;

    waveIds.forEach((uid, idx) => {
      const offset = (idx - (waveIds.length - 1) * 0.5) * 210;
      const sx = Math.max(220, Math.min(this.worldW - 220, anchor.x + Math.cos(anchor.heading) * 320 + perpX * offset));
      const sy = Math.max(220, Math.min(this.worldH - 220, anchor.y + Math.sin(anchor.heading) * 320 + perpY * offset));
      const ent = this.spawnShip(uid, faction, sx, sy, anchor.heading);
      if (ent) {
        ent.order = rallyZone ? 'move' : 'attack';
        ent.orderX = rallyZone ? rallyZone.x + perpX * (offset * 0.35) : this.worldW / 2;
        ent.orderY = rallyZone ? rallyZone.y + perpY * (offset * 0.35) : this.worldH / 2;
        this.rings.push({
          x: sx,
          y: sy,
          radius: 18,
          maxRadius: Math.max(115, (UNITS[uid]?.radius ?? 26) * 3.0),
          color: isPlayer ? '#38bdf8' : '#f87171',
          life: 0.7,
          maxLife: 0.7,
          width: 2.5,
        });
      }
    });
    if (isPlayer) {
      audio.playReinforcementHorn();
      this.dominationBanner = {
        text: 'TASK FORCE WARPED IN — CONTEST FLAGS',
        tone: 'allied',
        timer: 3.0,
      };
    }
  }

  private updateCaptureZones(dt: number): void {
    if (this.captureZones.length === 0) return;
    for (const f of FACTION_IDS) {
      if (this.skirmishReinforceCooldown[f] > 0) {
        this.skirmishReinforceCooldown[f] = Math.max(0, this.skirmishReinforceCooldown[f] - dt);
      }
    }
    if (this.dominationBanner) {
      this.dominationBanner.timer -= dt;
      if (this.dominationBanner.timer <= 0) this.dominationBanner = null;
    }

    const isFreeForAll = Boolean(this.isFourWay || (this.isThreeWay && this.thirdFaction));
    const events = stepDominationCaptureZones({
      zones: this.captureZones,
      ships: this.ships.map((s) => {
        const d = UNITS[s.unitId];
        return {
          faction: s.faction,
          x: s.x,
          y: s.y,
          shipClass: d ? d.shipClass : 'frigate',
          isStarfighter: d?.isStarfighter,
          dyingTimer: s.dyingTimer,
        };
      }),
      dt,
      teamByFaction: this.teamByFaction,
      isFreeForAll,
      playerFaction: this.playerFaction,
    });

    for (const ev of events) {
      this.credits[ev.faction] = (this.credits[ev.faction] ?? 0) + DOMINATION_CAPTURE_CREDIT_BONUS;
      if (ev.isPlayerSide) {
        audio.playOrderConfirm();
        const playerHeld = this.captureZones.filter(
          (z) => z.owner !== null && this.areFactionsAllied(z.owner, this.playerFaction),
        ).length;
        const text =
          playerHeld === this.captureZones.length
            ? `TOTAL DOMINATION — ${ev.zoneLabel} SECURED`
            : `${ev.zoneLabel} SECURED (+${DOMINATION_CAPTURE_CREDIT_BONUS} CR)`;
        this.dominationBanner = { text, tone: 'allied', timer: 3.4 };
      } else {
        this.dominationBanner = {
          text: `${ev.zoneLabel} LOST TO ${FACTIONS[ev.faction].shortName.toUpperCase()}`,
          tone: 'hostile',
          timer: 3.0,
        };
      }
    }

    // Owned zones grant steady bonus Credits for calling in reinforcements
    for (const z of this.captureZones) {
      if (z.owner) {
        this.credits[z.owner] += dt * DOMINATION_ZONE_INCOME_PER_SEC;
      }
    }

    if (!this.isDominationMode || this.winner || this.isDemo) return;

    const competitors = buildDominationCompetitors({
      participatingFactions: this.getParticipatingFactions(),
      playerFaction: this.playerFaction,
      enemyFaction: this.enemyFaction,
      teamByFaction: this.teamByFaction,
      isFreeForAll,
      isTwoVTwoAlliance: this.isTwoVTwoAlliance,
    });
    const res = stepDominationScoring({
      zones: this.captureZones,
      competitors,
      scores: this.dominationScores,
      tickTimer: this.dominationTickTimer,
      dt,
      scoreLimit: this.dominationScoreLimit,
      teamByFaction: this.teamByFaction,
      isFreeForAll,
    });
    this.dominationTickTimer = res.nextTickTimer;
    this.dominationLeadingKey = res.leadingKey;
    if (res.winnerFaction && !this.dominationWinnerFaction) {
      this.dominationWinnerFaction = res.winnerFaction;
    }

    // Keep Domination combat flowing up to scoreLimit by warping in fresh task forces if any side is wiped out
    for (const fac of this.getParticipatingFactions()) {
      const hasCombat =
        this.getActiveWarshipCount(fac) > 0 || (this.reinforcementReserves[fac]?.length ?? 0) > 0;
      if (!hasCombat) {
        if (this.dominationRespawnTimers[fac] <= 0) {
          this.dominationRespawnTimers[fac] = DOMINATION_RESPAWN_DELAY_SEC;
        } else {
          this.dominationRespawnTimers[fac] -= dt;
          if (this.dominationRespawnTimers[fac] <= 0) {
            this.dominationRespawnTimers[fac] = 0;
            this.deployDominationRespawnWave(fac);
          }
        }
      } else {
        this.dominationRespawnTimers[fac] = 0;
      }
    }
  }

  private updateMorale(dt: number): void {
    for (const fac of this.getParticipatingFactions()) {
      let aliveCount = 0;
      let moraleAura = 0;
      for (let i = 0; i < this.ships.length; i++) {
        const s = this.ships[i];
        if (s.faction === fac && s.isCommandShip && s.dyingTimer <= 0) {
          aliveCount++;
          const p = getAdmiralProfile(s.admiralId);
          moraleAura += p ? p.moraleBonus : 4;
        }
      }
      if (aliveCount > 0) {
        const recoveryRate = 1.8 + moraleAura * 0.09;
        this.morale[fac] = Math.min(100, this.morale[fac] + recoveryRate * dt);
      } else {
        // Without a living Admiral Command Ship, morale cannot recover past 72 and slowly erodes when under fire
        if (this.morale[fac] > 72) {
          this.morale[fac] = Math.max(72, this.morale[fac] - 1.2 * dt);
        }
      }
    }
  }

  private updateSensorDetection(): void {
    const bonusPlayer = this.research[this.playerFaction].sensorBonus;
    const observersByFaction: Record<FactionId, ShipEntity[]> = {
      thanaric: [],
      vanati: [],
      xyntaria: [],
      dronos: [],
      kurax: [],
    };
    for (const fac of FACTION_IDS) {
      this.factionDetectedShipIds[fac].clear();
    }

    for (let i = 0; i < this.ships.length; i++) {
      const obs = this.ships[i];
      if (obs.dyingTimer > 0) continue;
      const tObs = this.getTerrainAt(obs.x, obs.y);
      obs.inNebula = tObs.inNebula;
      obs.inAsteroidBelt = tObs.inAsteroidBelt;
      observersByFaction[obs.faction].push(obs);
    }

    const playerTeamObservers: ShipEntity[] = [];
    for (const fac of FACTION_IDS) {
      if (this.areFactionsAllied(fac, this.playerFaction)) {
        playerTeamObservers.push(...observersByFaction[fac]);
      }
    }

    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i];
      if (s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];

      // Two-stage naval sensors with tactical nebula concealment:
      // - Sensor-Masking Nebulae slash external sensor reach to 0.45x
      // - Ion Storms interfere with long-range lock (0.72x range)
      // - Starfighters in Recon Mode sweep at 1.45x sensor reach
      // Reuse terrain concealment already computed in the observer pass above
      const inSensorCloud = s.inNebula === 'sensor_cloud';
      const inIonStorm = s.inNebula === 'ion_storm';

      // Per-faction detection for AI fair fog-of-war + recon reporting
      for (const viewerFac of FACTION_IDS) {
        if (!this.areFactionsHostile(s.faction, viewerFac)) continue;
        const viewerBonus = this.research[viewerFac]?.sensorBonus ?? 0;
        const viewerObs = observersByFaction[viewerFac];
        for (let j = 0; j < viewerObs.length; j++) {
          const obs = viewerObs[j];
          const obsDef = UNITS[obs.unitId];
          const obsInSameCloud =
            inSensorCloud &&
            obs.inNebula === 'sensor_cloud' &&
            (obs.x - s.x) ** 2 + (obs.y - s.y) ** 2 < 520 * 520;
          const terrainSensorMult = inSensorCloud && !obsInSameCloud ? 0.45 : inIonStorm ? 0.72 : 1.0;
          const reconMult = obsDef.isStarfighter && obs.reconMode ? 1.6 : 1.0;
          const effRange = obsDef.sensorRange * terrainSensorMult * reconMult;
          const seen =
            isDetectedBySensor(obs.x, obs.y, effRange, s.x, s.y, def.cloaked, def.stealthFactor, viewerBonus) ||
            (!def.cloaked &&
              isDetectedBySensor(obs.x, obs.y, effRange * 1.65, s.x, s.y, false, 1, viewerBonus));
          if (seen) {
            this.factionDetectedShipIds[viewerFac].add(s.id);
            break;
          }
        }
      }

      if (this.areFactionsAllied(s.faction, this.playerFaction) || this.revealAll) {
        s.detected = true;
        s.identified = true;
        continue;
      }

      let identified = false;
      let contact = false;
      let spottedByRecon: ShipEntity | null = null;
      for (let j = 0; j < playerTeamObservers.length; j++) {
        const obs = playerTeamObservers[j];
        const obsDef = UNITS[obs.unitId];
        const obsInSameCloud =
          inSensorCloud &&
          obs.inNebula === 'sensor_cloud' &&
          (obs.x - s.x) ** 2 + (obs.y - s.y) ** 2 < 520 * 520;
        const terrainSensorMult = inSensorCloud && !obsInSameCloud ? 0.45 : inIonStorm ? 0.72 : 1.0;
        const reconMult = obsDef.isStarfighter && obs.reconMode ? 1.6 : 1.0;
        const effRange = obsDef.sensorRange * terrainSensorMult * reconMult;
        if (
          isDetectedBySensor(
            obs.x,
            obs.y,
            effRange,
            s.x,
            s.y,
            def.cloaked,
            def.stealthFactor,
            bonusPlayer,
          )
        ) {
          identified = true;
          contact = true;
          if (obsDef.isStarfighter && obs.reconMode) spottedByRecon = obs;
          break;
        }
        if (
          !def.cloaked &&
          isDetectedBySensor(
            obs.x,
            obs.y,
            effRange * 1.65,
            s.x,
            s.y,
            false,
            1,
            bonusPlayer,
          )
        ) {
          contact = true;
          if (obsDef.isStarfighter && obs.reconMode && !spottedByRecon) spottedByRecon = obs;
        }
      }
      const wasDetected = s.detected;
      const wasIdentified = s.identified;
      s.identified = identified;
      s.detected = contact;
      const isStealthShip = Boolean(def.cloaked || (def.stealthFactor !== undefined && def.stealthFactor < 1));
      if (isStealthShip && contact && ((!wasDetected) || (identified && !wasIdentified))) {
        const cooldown = this.stealthPingCooldowns.get(s.id) ?? 0;
        if (cooldown <= 0) {
          this.stealthPingCooldowns.set(s.id, 8.0);
          const color = def.cloaked ? '#fb7185' : '#f59e0b';
          if (this.radarPulses.length >= 16) {
            this.radarPulses.shift();
          }
          this.radarPulses.push({
            shipId: s.id,
            x: s.x,
            y: s.y,
            life: 2.4,
            maxLife: 2.4,
            color,
            isStealth: true,
          });
          this.onStealthDetected?.(s, identified);
        }
      }
      if (contact && spottedByRecon && !this.reconReportedIds.has(s.id)) {
        this.reconReportedIds.add(s.id);
        this.reconContactCount++;
        this.onReconReport?.(spottedByRecon.faction, s);
      }
    }
  }

  private updateAbilities(dt: number): void {
    for (const s of this.ships) {
      if (s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];
      if (def.abilities.length === 0) continue;

      for (const ab of def.abilities) {
        const rem = (s.abilityCooldowns[ab.id] ?? 0) - dt;
        if (rem > 0) {
          s.abilityCooldowns[ab.id] = rem;
          continue;
        }

        const rangeSq = ab.range * ab.range;
        if (ab.id === 'command_aura') {
          for (const ally of this.ships) {
            if (ally.faction !== s.faction || ally.dyingTimer > 0 || ally.id === s.id) continue;
            const dx = ally.x - s.x;
            const dy = ally.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              ally.commandBuffTimer = 1.4;
            }
          }
          s.abilityCooldowns[ab.id] = 0.6;
        } else if (ab.id === 'hangar_coord') {
          for (const ally of this.ships) {
            if (ally.faction !== s.faction || ally.dyingTimer > 0) continue;
            if (UNITS[ally.unitId].isStarfighter) {
              const dx = ally.x - s.x;
              const dy = ally.y - s.y;
              if (dx * dx + dy * dy <= rangeSq) {
                ally.fighterBuffTimer = 1.4;
              }
            }
          }
          s.abilityCooldowns[ab.id] = 0.6;
        } else if (ab.id === 'shield_project') {
          let projected = 0;
          for (const ally of this.ships) {
            if (ally.faction !== s.faction || ally.dyingTimer > 0 || ally.id === s.id) continue;
            if (ally.maxShield <= 0 || ally.shield >= ally.maxShield * 0.99) continue;
            const dx = ally.x - s.x;
            const dy = ally.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              ally.shieldProjectBonus += ab.value;
              this.beams.push({
                x1: s.x,
                y1: s.y,
                x2: ally.x,
                y2: ally.y,
                color: s.faction === 'kurax' ? '#c084fc' : '#ffd670',
                width: s.faction === 'kurax' ? 2.8 : 2.2,
                life: 0.45,
                maxLife: 0.45,
                kind: 'shield_tether',
              });
              projected++;
              if (projected >= 2) break;
            }
          }
          s.abilityCooldowns[ab.id] = 0.55;
        } else if (ab.id === 'base_repair') {
          for (const ally of this.ships) {
            if (ally.faction !== s.faction || ally.dyingTimer > 0 || ally.id === s.id) continue;
            const dx = ally.x - s.x;
            const dy = ally.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              if (ally.hull < ally.maxHull || ally.armor < ally.maxArmor || ally.subsystemEngine < 100 || ally.subsystemWeapon < 100) {
                ally.armor = Math.min(ally.maxArmor, ally.armor + ab.value * 0.5);
                ally.hull = Math.min(ally.maxHull, ally.hull + ab.value * 0.5);
                ally.subsystemEngine = Math.min(100, ally.subsystemEngine + 6);
                ally.subsystemWeapon = Math.min(100, ally.subsystemWeapon + 6);
                this.beams.push({
                  x1: s.x,
                  y1: s.y,
                  x2: ally.x,
                  y2: ally.y,
                  color:
                    s.faction === 'thanaric'
                      ? '#ffbe66'
                      : s.faction === 'xyntaria'
                        ? '#4ade80'
                        : s.faction === 'dronos'
                          ? '#fb923c'
                          : s.faction === 'kurax'
                            ? '#c084fc'
                            : '#5eead4',
                  width: 2,
                  life: 0.4,
                  maxLife: 0.4,
                  kind: 'repair_beam',
                });
              }
            }
          }
          s.abilityCooldowns[ab.id] = 0.7;
        } else if (ab.id === 'self_repair') {
          if (s.hull < s.maxHull || s.armor < s.maxArmor || s.subsystemEngine < 100 || s.subsystemWeapon < 100) {
            const repairVal = ab.value;
            s.armor = Math.min(s.maxArmor, s.armor + repairVal * 0.55);
            s.hull = Math.min(s.maxHull, s.hull + repairVal * 0.45);
            s.subsystemEngine = Math.min(100, s.subsystemEngine + 5);
            s.subsystemWeapon = Math.min(100, s.subsystemWeapon + 5);
            const ang = Math.random() * Math.PI * 2;
            const rr = def.radius * (0.2 + Math.random() * 0.48);
            this.spawnParticle(
              s.x + Math.cos(ang) * rr,
              s.y + Math.sin(ang) * rr,
              (Math.random() - 0.5) * 20,
              (Math.random() - 0.5) * 20,
              3.5,
              s.faction === 'dronos' ? '#fb923c' : s.faction === 'kurax' ? '#c084fc' : '#4ade80',
              0.42,
            );
          }
          s.abilityCooldowns[ab.id] = Math.max(0.25, ab.cooldown);
        } else if (ab.id === 'shock_drive') {
          let hitAny = false;
          for (const e of this.ships) {
            if (e.faction === s.faction || e.dyingTimer > 0) continue;
            const dx = e.x - s.x;
            const dy = e.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              if (!hitAny) {
                hitAny = true;
                this.rings.push({
                  x: s.x,
                  y: s.y,
                  radius: 16,
                  maxRadius: ab.range,
                  color: s.faction === 'kurax' ? '#a855f7' : '#f59e0b',
                  life: 0.65,
                  maxLife: 0.65,
                  width: 3,
                });
              }
              e.slowTimer = Math.max(e.slowTimer, 4.2);
              e.subsystemWeapon = Math.max(20, e.subsystemWeapon - 12);
            }
          }
          if (s.faction === 'kurax' && ab.range === 0) {
            // Rift-Lunge Surge: brief forward violet gravity pulse boost
            this.rings.push({
              x: s.x,
              y: s.y,
              radius: 12,
              maxRadius: Math.max(68, def.radius * 2.2),
              color: '#c084fc',
              life: 0.55,
              maxLife: 0.55,
              width: 3.5,
            });
            hitAny = true;
          }
          s.abilityCooldowns[ab.id] = hitAny ? ab.cooldown : 0.8;
        } else if (ab.id === 'target_mark') {
          let bestEnemy: ShipEntity | null = null;
          let bestThreat = 0;
          for (const e of this.ships) {
            if (e.faction === s.faction || e.dyingTimer > 0) continue;
            const dx = e.x - s.x;
            const dy = e.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              const t = UNITS[e.unitId].threatRating + (e.markedTimer <= 0 ? 25 : 0);
              if (t > bestThreat) {
                bestThreat = t;
                bestEnemy = e;
              }
            }
          }
          if (bestEnemy) {
            bestEnemy.markedTimer = 6.5;
            s.abilityCooldowns[ab.id] = ab.cooldown;
          } else {
            s.abilityCooldowns[ab.id] = 1.0;
          }
        } else if (ab.id === 'repair_drones') {
          let wounded: ShipEntity | null = null;
          let worstRatio = 0.99;
          for (const ally of this.ships) {
            if (ally.faction !== s.faction || ally.dyingTimer > 0 || ally.id === s.id) continue;
            const dx = ally.x - s.x;
            const dy = ally.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              const r = (ally.hull + ally.armor) / Math.max(1, ally.maxHull + ally.maxArmor);
              if (r < worstRatio) {
                worstRatio = r;
                wounded = ally;
              }
            }
          }
          if (wounded) {
            this.supportCraft.push({
              id: this.nextId++,
              kind: 'repair_drone',
              faction: s.faction,
              sourceId: s.id,
              targetId: wounded.id,
              x: s.x,
              y: s.y,
              angle: s.angle,
              life: 3.4,
              speed: 195,
            });
            s.abilityCooldowns[ab.id] = 2.6;
          } else {
            s.abilityCooldowns[ab.id] = 0.8;
          }
        } else if (ab.id === 'boarding_craft') {
          // Priority 1: relief shuttle to clear enemy boarders on an ally
          let boardedAlly: ShipEntity | undefined;
          let enemyTarget: ShipEntity | undefined;
          for (const other of this.ships) {
            if (other.dyingTimer > 0) continue;
            const dx = other.x - s.x;
            const dy = other.y - s.y;
            if (dx * dx + dy * dy > rangeSq) continue;
            if (other.faction === s.faction) {
              if (!boardedAlly && other.boardedTimer > 0) {
                boardedAlly = other;
                break;
              }
            } else if (!enemyTarget && !UNITS[other.unitId].isStarfighter && UNITS[other.unitId].shipClass !== 'base') {
              enemyTarget = other;
            }
          }
          if (boardedAlly) {
            this.supportCraft.push({
              id: this.nextId++,
              kind: 'relief_shuttle',
              faction: s.faction,
              sourceId: s.id,
              targetId: boardedAlly.id,
              x: s.x,
              y: s.y,
              angle: s.angle,
              life: 6,
              speed: 185,
            });
            s.abilityCooldowns[ab.id] = ab.cooldown * 0.7;
          } else if (enemyTarget) {
            this.supportCraft.push({
              id: this.nextId++,
              kind: 'boarding_pod',
              faction: s.faction,
              sourceId: s.id,
              targetId: enemyTarget.id,
              x: s.x,
              y: s.y,
              angle: s.angle,
              life: 7,
              speed: 150,
            });
            s.abilityCooldowns[ab.id] = ab.cooldown;
          } else {
            s.abilityCooldowns[ab.id] = 1.2;
          }
        } else if (ab.id === 'subsystem_disable') {
          // Torsion Rift Well / Abyssal Pull: violet gravity singularity crippling enemy shields & engines
          let affected = 0;
          const ringColor = s.faction === 'kurax' ? '#a855f7' : '#38bdf8';
          const beamColor = s.faction === 'kurax' ? '#e879f9' : '#818cf8';
          for (const e of this.ships) {
            if (e.faction === s.faction || e.dyingTimer > 0) continue;
            const dx = e.x - s.x;
            const dy = e.y - s.y;
            if (dx * dx + dy * dy <= rangeSq) {
              e.slowTimer = Math.max(e.slowTimer, ab.value || 3.5);
              e.subsystemEngine = Math.max(20, e.subsystemEngine - 18);
              e.subsystemWeapon = Math.max(25, e.subsystemWeapon - 12);
              if (s.faction === 'kurax' && e.shield > 0) {
                e.shield = Math.max(0, e.shield - 45);
              }
              this.beams.push({
                x1: s.x,
                y1: s.y,
                x2: e.x,
                y2: e.y,
                color: beamColor,
                width: 3.4,
                life: 0.58,
                maxLife: 0.58,
                kind: 'ion_lance',
              });
              affected++;
              if (affected >= 3) break;
            }
          }
          if (affected > 0) {
            this.rings.push({
              x: s.x,
              y: s.y,
              radius: 18,
              maxRadius: Math.min(ab.range * 0.68, 360),
              color: ringColor,
              life: 0.78,
              maxLife: 0.78,
              width: 4.5,
            });
            s.abilityCooldowns[ab.id] = ab.cooldown;
          } else {
            s.abilityCooldowns[ab.id] = 1.0;
          }
        } else if (ab.id === 'shield_disrupt') {
          // Harmonic Drain: siphon beam bleeding shields from strongest enemy in range
          let bestTarget: ShipEntity | null = null;
          let bestShield = 0;
          for (const e of this.ships) {
            if (e.faction === s.faction || e.dyingTimer > 0 || e.shield <= 0) continue;
            const dx = e.x - s.x;
            const dy = e.y - s.y;
            if (dx * dx + dy * dy <= rangeSq && e.shield > bestShield) {
              bestShield = e.shield;
              bestTarget = e;
            }
          }
          if (bestTarget) {
            const drained = Math.min(bestTarget.shield, ab.value || 120);
            bestTarget.shield = Math.max(0, bestTarget.shield - drained);
            if (s.maxShield > 0) {
              s.shield = Math.min(s.maxShield, s.shield + drained * 0.35);
            }
            const col = s.faction === 'kurax' ? '#d8b4fe' : '#818cf8';
            this.beams.push({
              x1: s.x,
              y1: s.y,
              x2: bestTarget.x,
              y2: bestTarget.y,
              color: col,
              width: 3.6,
              life: 0.55,
              maxLife: 0.55,
              kind: 'ion_lance',
            });
            this.rings.push({
              x: bestTarget.x,
              y: bestTarget.y,
              radius: 10,
              maxRadius: Math.max(48, UNITS[bestTarget.unitId].radius * 1.6),
              color: s.faction === 'kurax' ? '#a855f7' : '#6366f1',
              life: 0.45,
              maxLife: 0.45,
              width: 2.5,
            });
            s.abilityCooldowns[ab.id] = ab.cooldown;
          } else {
            s.abilityCooldowns[ab.id] = 1.0;
          }
        }
      }
    }
  }

  private updateHangars(dt: number): void {
    let dockedRemoved: Set<number> | null = null;
    for (let si = 0; si < this.ships.length; si++) {
      const s = this.ships[si];
      if (s.dyingTimer > 0 || s.hangars.length === 0) continue;
      const isRevered = s.unitId === 'revered';
      const dockR = UNITS[s.unitId].radius + 24;
      const dockRSq = dockR * dockR;

      for (const h of s.hangars) {
        // Prune dead fighters from active list in-place
        let write = 0;
        for (let i = 0; i < h.activeIds.length; i++) {
          const fid = h.activeIds[i];
          const f = this.getShip(fid);
          if (f && f.dyingTimer <= 0) {
            h.activeIds[write++] = fid;
          }
        }
        h.activeIds.length = write;

        // Re-dock returning fighters when recalled
        if (s.fightersRecalled) {
          for (let i = h.activeIds.length - 1; i >= 0; i--) {
            const f = this.getShip(h.activeIds[i]);
            if (f) {
              const dx = f.x - s.x;
              const dy = f.y - s.y;
              if (dx * dx + dy * dy <= dockRSq) {
                if (!dockedRemoved) dockedRemoved = new Set();
                dockedRemoved.add(f.id);
                this.shipById.delete(f.id);
                h.activeIds.splice(i, 1);
                h.dockedCount = Math.min(h.maxCount, h.dockedCount + 1);
              }
            }
          }
        }

        // All carrier-type ships slowly rebuild starfighters continuously so they keep launching wings
        const total = h.dockedCount + h.activeIds.length;
        if (total < h.maxCount && this.fighterAutoRebuild) {
          const buildDuration = isRevered ? Math.max(2.5, h.rebuildTime * 0.75) : Math.max(3, h.rebuildTime);
          h.rebuildTimer += dt;
          if (h.rebuildTimer >= buildDuration) {
            h.rebuildTimer = 0;
            h.dockedCount++;
            if (!s.fightersRecalled) {
              this.launchAllWings(s);
            }
          }
        } else {
          h.rebuildTimer = 0;
        }
      }
    }
    if (dockedRemoved && dockedRemoved.size > 0) {
      let write = 0;
      for (let i = 0; i < this.ships.length; i++) {
        if (!dockedRemoved.has(this.ships[i].id)) {
          this.ships[write++] = this.ships[i];
        }
      }
      this.ships.length = write;
    }
  }

  private updateShips(dt: number): void {
    const toRemove = new Set<number>();

    // Single-pass precomputation reused across all ship/turret updates this tick
    const hasAliveCmdByFaction: Record<FactionId, boolean> = {
      thanaric: false,
      vanati: false,
      xyntaria: false,
      dronos: false,
      kurax: false,
    };
    const supplyAnchors: ShipEntity[] = [];
    const fightersTargetingCount = new Map<number, number>();
    for (let i = 0; i < this.ships.length; i++) {
      const sh = this.ships[i];
      if (sh.dyingTimer > 0) continue;
      if (sh.isCommandShip) hasAliveCmdByFaction[sh.faction] = true;
      const d = UNITS[sh.unitId];
      if (d) {
        if (d.shipClass === 'base' || d.hangars.length > 0) {
          supplyAnchors.push(sh);
        }
        if (d.isStarfighter && sh.targetId !== null) {
          fightersTargetingCount.set(sh.targetId, (fightersTargetingCount.get(sh.targetId) ?? 0) + 1);
        }
      }
    }

    const interceptableProjectiles: Projectile[] = [];
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.interceptable && p.hp > 0) interceptableProjectiles.push(p);
    }

    const supplyRangeSq =
      BATTLE_CONFIG.ammo.resupplyRangeFromCarrierOrBase *
      BATTLE_CONFIG.ammo.resupplyRangeFromCarrierOrBase;

    for (let si = 0; si < this.ships.length; si++) {
      const s = this.ships[si];
      const def = UNITS[s.unitId];

      // Dead-in-space drift / spinning starfighter plunge before final detonation
      if (s.dyingTimer > 0) {
        s.dyingTimer -= dt;
        // Drift dead momentum across the void (slow decay, no propulsion)
        s.x += (s.deadDriftVx ?? s.vx * 0.45) * dt;
        s.y += (s.deadDriftVy ?? s.vy * 0.45) * dt;
        s.deadDriftVx = (s.deadDriftVx ?? s.vx * 0.45) * (def.isStarfighter ? 0.992 : 0.975);
        s.deadDriftVy = (s.deadDriftVy ?? s.vy * 0.45) * (def.isStarfighter ? 0.992 : 0.975);
        s.angle = normalizeAngle(s.angle + (s.deadSpinYaw ?? 0.1) * dt);

        s.nextSubExplosion -= dt;
        if (s.nextSubExplosion <= 0) {
          const lodFx = this.dynamicFxLod;
          if (def.isStarfighter) {
            // Trailing smoke & ember ribbon as crippled fighter spirals into the abyss
            s.nextSubExplosion = (0.06 + Math.random() * 0.06) * lodFx.emitterStride;
            if (lodFx.smokeEmitScale >= 0.45 || Math.random() < lodFx.smokeEmitScale) {
              const col = Math.random() < 0.45 ? '#ff6a1a' : Math.random() < 0.7 ? '#3b3a3f' : '#ffcf6b';
              this.spawnParticle(
                s.x + (Math.random() - 0.5) * 6,
                s.y + (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 28,
                (Math.random() - 0.5) * 28,
                4.5 + Math.random() * 5.5,
                col,
                0.48 + Math.random() * 0.35
              );
            }
          } else {
            // Escalating internal breach explosions + billowing dark smoke from dead warship
            const isBig = def.shipClass === 'capital' || def.shipClass === 'base' || def.shipClass === 'cruiser';
            s.nextSubExplosion = ((isBig ? 0.14 : 0.22) + Math.random() * 0.22) * lodFx.emitterStride;
            const ox = (Math.random() - 0.5) * def.length * 0.78;
            const oy = (Math.random() - 0.5) * def.width * 0.78;
            const cA = Math.cos(s.angle);
            const sA = Math.sin(s.angle);
            const rx = s.x + ox * cA - oy * sA;
            const ry = s.y + ox * sA + oy * cA;
            this.spawnScuttleBurn(rx, ry, isBig ? 'medium' : 'small');
            const smokeCount = scaleEmitCount(isBig ? 4 : 2, lodFx.smokeEmitScale, 1);
            for (let k = 0; k < smokeCount; k++) {
              this.spawnParticle(
                rx + (Math.random() - 0.5) * 14,
                ry + (Math.random() - 0.5) * 14,
                (Math.random() - 0.5) * 32,
                (Math.random() - 0.5) * 32,
                8 + Math.random() * 10,
                k % 2 === 0 ? '#2b2d34' : '#ff7b29',
                0.85 + Math.random() * 0.65
              );
            }
            if (isBig) {
              this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.06);
              audio.playExplosion('small');
            }
          }
        }
        if (s.dyingTimer <= 0) {
          const finalSize =
            def.shipClass === 'base' || def.shipClass === 'capital'
              ? 'large'
              : def.isStarfighter
                ? 'small'
                : 'medium';
          this.spawnScuttleBurn(s.x, s.y, finalSize);
          if (!def.isStarfighter) {
            this.spawnDebrisBurst(s, def);
            this.shakeTrauma = Math.min(
              1,
              this.shakeTrauma + (finalSize === 'large' ? 0.78 : 0.28)
            );
            if (finalSize === 'large') this.hitstopTimer = 0.05;
          } else {
            // Extra crisp fireball burst at end of fighter spiral
            const burstCount = scaleEmitCount(6, this.dynamicFxLod.particleEmitScale, 2);
            for (let k = 0; k < burstCount; k++) {
              const a = Math.random() * Math.PI * 2;
              const spd = 40 + Math.random() * 90;
              this.spawnParticle(s.x, s.y, Math.cos(a) * spd, Math.sin(a) * spd, 4 + Math.random() * 4, k % 2 === 0 ? '#fff1b8' : '#ff6b1a', 0.45);
            }
          }
          audio.playExplosion(finalSize);
          toRemove.add(s.id);
        }
        continue;
      }

      // Terrain presence update & environmental effects
      const shipTerrain = this.getTerrainAt(s.x, s.y);
      s.inNebula = shipTerrain.inNebula;
      s.inAsteroidBelt = shipTerrain.inAsteroidBelt;
      if (s.inNebula === 'ion_storm' && Math.random() < dt * 2.4 * this.dynamicFxLod.particleEmitScale) {
        this.spawnParticle(
          s.x + (Math.random() - 0.5) * def.radius * 1.4,
          s.y + (Math.random() - 0.5) * def.radius * 1.4,
          (Math.random() - 0.5) * 24,
          (Math.random() - 0.5) * 24,
          2.8,
          '#c084fc',
          0.35,
          0.85
        );
      }

      // Shield regeneration: strictly requires 10s without combat hits; Ion Storms halve recharge rate
      const outOfLine = s.timeSinceHit >= BATTLE_CONFIG.outOfLineShieldRegenDelay + 2.5;
      const ionStormMult = s.inNebula === 'ion_storm' ? 0.5 : 1.0;
      const regenBonus = (s.shieldProjectBonus + (outOfLine ? def.shieldRegenRate * (BATTLE_CONFIG.outOfLineShieldRegenMult - 1) : 0)) * ionStormMult;
      s.shield = updateShieldRegen(
        s.shield,
        s.maxShield,
        def.shieldRegenRate * (s.commandStatMult ?? 1) * ionStormMult,
        s.timeSinceHit,
        dt,
        regenBonus
      );

      // Providence directional forward barrier flash, cooldown reboot & passive recharge
      if (s.barrierFlashTimer > 0) {
        s.barrierFlashTimer = Math.max(0, s.barrierFlashTimer - dt);
      }
      if (s.maxForwardBarrierHp > 0) {
        if (s.forwardBarrierCooldown > 0) {
          s.forwardBarrierCooldown -= dt;
          if (s.forwardBarrierCooldown <= 0) {
            s.forwardBarrierCooldown = 0;
            s.forwardBarrierHp = Math.round(s.maxForwardBarrierHp * 0.65);
          }
        } else if (s.forwardBarrierHp < s.maxForwardBarrierHp && s.timeSinceHit >= 3.5) {
          s.forwardBarrierHp = Math.min(s.maxForwardBarrierHp, s.forwardBarrierHp + 38 * dt);
        }
      }

      // Ammo resupply: rapid near friendly carriers/bases, slow synthesis out of fire
      if (!def.isStarfighter && s.ammo < s.maxAmmo) {
        let nearSupply = false;
        for (let ai = 0; ai < supplyAnchors.length; ai++) {
          const ally = supplyAnchors[ai];
          if (ally.faction !== s.faction) continue;
          const dx = ally.x - s.x;
          const dy = ally.y - s.y;
          if (dx * dx + dy * dy <= supplyRangeSq) {
            nearSupply = true;
            break;
          }
        }
        const prevAmmo = Math.floor(s.ammo);
        const rate = nearSupply
          ? BATTLE_CONFIG.ammo.resupplyRatePerSec
          : s.timeSinceHit > 6
            ? BATTLE_CONFIG.ammo.slowSelfResupplyRate
            : 0;
        s.ammo = Math.min(s.maxAmmo, s.ammo + rate * dt);
        if (nearSupply && Math.floor(s.ammo) > prevAmmo && s.faction === this.playerFaction && s.ammo >= s.maxAmmo) {
          audio.playResupplyChime();
        }
      }

      // Damaged hull smoke & sparks
      if (!def.isStarfighter && s.hull < s.maxHull * 0.65 && Math.random() < dt * 7) {
        this.spawnParticle(
          s.x + (Math.random() - 0.5) * def.radius,
          s.y + (Math.random() - 0.5) * def.radius,
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 20,
          3 + Math.random() * 4,
          Math.random() < 0.45 ? '#ff7b29' : '#64748b',
          0.55 + Math.random() * 0.4,
          0.7
        );
      }

      // Autonomous target selection
      if (def.hardpoints.length > 0) {
        this.updateTargeting(s, def);
      }

      // Carrier fighter sortie rearm loop
      if (def.isStarfighter && s.carrierId !== null && s.ordnance <= 0 && !s.rearming) {
        const c = this.getShip(s.carrierId);
        if (c && c.dyingTimer <= 0) {
          s.rearming = true;
          s.order = 'retreat';
          s.orderTargetId = c.id;
        }
      }
      if (s.rearming && s.carrierId !== null) {
        const c = this.getShip(s.carrierId);
        if (!c || c.dyingTimer > 0) {
          s.rearming = false;
        } else {
          const r = UNITS[c.unitId].radius + 32;
          const dx = c.x - s.x;
          const dy = c.y - s.y;
          if (dx * dx + dy * dy <= r * r) {
            s.ordnance = s.maxOrdnance;
            s.rearming = false;
            if (s.reconMode || c.reconMode) {
              s.reconMode = true;
              s.order = 'move';
              s.orderTargetId = null;
              s.targetId = null;
            } else {
              s.order = 'escort';
              s.orderTargetId = c.id;
            }
            audio.playFighterDock();
          }
        }
      }

      // Timed retreat spool countdown
      if (s.retreatTimer > 0) {
        s.retreatTimer = Math.max(0, s.retreatTimer - dt);
      }

      // Fire turrets (all turreted batteries track freely; fixed spinal mounts face forward)
      this.updateTurrets(s, def, dt, hasAliveCmdByFaction[s.faction], fightersTargetingCount, interceptableProjectiles);

      // Update motion trail
      s.trailTick += dt;
      if (def.speed > 0 && s.trailTick >= (def.isStarfighter ? 0.045 : 0.09)) {
        s.trailTick = 0;
        if (s.vx * s.vx + s.vy * s.vy > 16) {
          const tailX = s.x - Math.cos(s.angle) * (def.length * 0.46);
          const tailY = s.y - Math.sin(s.angle) * (def.length * 0.46);
          const maxPts = def.isStarfighter ? MAX_TRAIL_POINTS : 16;
          if (s.trail.length >= maxPts) {
            const recycled = s.trail[0];
            for (let k = 0; k < s.trail.length - 1; k++) s.trail[k] = s.trail[k + 1];
            recycled.x = tailX;
            recycled.y = tailY;
            s.trail[s.trail.length - 1] = recycled;
          } else {
            s.trail.push({ x: tailX, y: tailY });
          }
        }
      }
    }

    // Step all mobile ships together through predictive CPA collision avoidance & OBB separation
    this.updateFleetPhysics(dt);

    if (toRemove.size > 0) {
      let write = 0;
      for (let i = 0; i < this.ships.length; i++) {
        const s = this.ships[i];
        if (toRemove.has(s.id)) {
          this.shipById.delete(s.id);
        } else {
          this.ships[write++] = s;
        }
      }
      this.ships.length = write;
    }
  }

  private updateFleetPhysics(dt: number): void {
    const mobile: ShipEntity[] = [];
    const staticObstacles: MovementBody[] = [];
    const baseByFaction: Partial<Record<FactionId, ShipEntity>> = {};

    let movingPlayerMinSpeed = Infinity;
    let movingEnemyMinSpeed = Infinity;
    let anyIdleCmd = false;
    let anyReconFighter = false;

    const teamIdForFaction = (fac: FactionId): number => {
      if (this.areFactionsAllied(fac, this.playerFaction)) return 0;
      if (this.areFactionsAllied(fac, this.enemyFaction)) return 1;
      if (this.thirdFaction && this.areFactionsAllied(fac, this.thirdFaction)) return 2;
      return 3;
    };

    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i];
      if (s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];
      if (def.shipClass === 'base') baseByFaction[s.faction] = s;
      if (def.speed > 0) {
        mobile.push(s);
        if (def.isCommandShip && s.order === 'idle') anyIdleCmd = true;
        if (def.isStarfighter && s.reconMode && !s.rearming && s.order !== 'retreat') anyReconFighter = true;
        if (!def.isStarfighter && s.order === 'move') {
          const eff = getEffectiveSpeed(def.speed, s.subsystemEngine, s.slowTimer, s.boardedTimer);
          if (s.faction === this.playerFaction) {
            if (eff < movingPlayerMinSpeed) movingPlayerMinSpeed = eff;
          } else if (s.faction === this.enemyFaction) {
            if (eff < movingEnemyMinSpeed) movingEnemyMinSpeed = eff;
          }
        }
      } else {
        const dims = shipHullDimensions(def.radius, def.shipClass);
        staticObstacles.push({
          id: String(s.id),
          faction: s.faction,
          team: teamIdForFaction(s.faction),
          isFighter: false,
          rank: 10,
          x: s.x,
          y: s.y,
          heading: s.angle,
          speed: 0,
          vx: 0,
          vy: 0,
          halfLength: dims.halfLength,
          halfWidth: dims.halfWidth,
          safetyRadius: dims.safetyRadius * 1.15,
          mass: 100000,
          maxSpeed: 0,
          acceleration: 0,
          deceleration: 0,
          turnRate: 0,
          targetX: s.x,
          targetY: s.y,
        });
      }
    }

    // Add large asteroid rocks from terrain belts as static navigation hazards for capital & cruiser hulls
    for (let ti = 0; ti < this.terrain.length; ti++) {
      const f = this.terrain[ti];
      if (f.kind !== 'asteroid_belt' || !f.rocks) continue;
      for (let ri = 0; ri < f.rocks.length; ri++) {
        const rk = f.rocks[ri];
        if (rk.radius < 28) continue;
        staticObstacles.push({
          id: `rock_${ti}_${ri}`,
          faction: 'thanaric',
          team: -1,
          isFighter: false,
          rank: 10,
          x: rk.x,
          y: rk.y,
          heading: 0,
          speed: 0,
          vx: 0,
          vy: 0,
          halfLength: rk.radius * 0.92,
          halfWidth: rk.radius * 0.92,
          safetyRadius: rk.radius * 1.15,
          mass: 120000,
          maxSpeed: 0,
          acceleration: 0,
          deceleration: 0,
          turnRate: 0,
          targetX: rk.x,
          targetY: rk.y,
        });
      }
    }

    if (mobile.length === 0) return;

    const movingPlayerCap = movingPlayerMinSpeed;
    const movingEnemyCap = movingEnemyMinSpeed;

    // Lazy faction summaries only if needed by idle command ships or recon fighters
    const nonFighterCombatByFaction: Record<FactionId, ShipEntity[]> = {
      thanaric: [],
      vanati: [],
      xyntaria: [],
      dronos: [],
      kurax: [],
    };
    const allAliveByFaction: Record<FactionId, ShipEntity[]> = {
      thanaric: [],
      vanati: [],
      xyntaria: [],
      dronos: [],
      kurax: [],
    };
    if (anyIdleCmd || anyReconFighter) {
      for (let i = 0; i < this.ships.length; i++) {
        const s = this.ships[i];
        if (s.dyingTimer > 0) continue;
        if (anyReconFighter) allAliveByFaction[s.faction].push(s);
        if (anyIdleCmd && !UNITS[s.unitId].isStarfighter) {
          nonFighterCombatByFaction[s.faction].push(s);
        }
      }
    }

    // Precompute separated backline slots per faction for idle Admiral Command Ships so they never stack
    const idleCmdSlots = new Map<number, { x: number; y: number; desiredHeading: number }>();
    if (anyIdleCmd) {
      for (const fac of FACTION_IDS) {
        const facList = nonFighterCombatByFaction[fac];
        const cmds: ShipEntity[] = [];
        let combatCount = 0;
        let combatSumX = 0;
        let combatSumY = 0;
        for (let fi = 0; fi < facList.length; fi++) {
          const c = facList[fi];
          const cDef = UNITS[c.unitId];
          if (cDef.isCommandShip) {
            if (c.order === 'idle') cmds.push(c);
          } else if (cDef.shipClass !== 'base' && cDef.shipClass !== 'structure') {
            combatSumX += c.x;
            combatSumY += c.y;
            combatCount++;
          }
        }
        if (cmds.length === 0) continue;
        const base = baseByFaction[fac];
        const combatCx = combatCount > 0 ? combatSumX / combatCount : (base?.x ?? cmds[0].x);
        const combatCy = combatCount > 0 ? combatSumY / combatCount : (base?.y ?? cmds[0].y);
        const hostilePts: Array<{ x: number; y: number }> = [];
        let threatSumX = 0;
        let threatSumY = 0;
        for (const otherFac of FACTION_IDS) {
          if (!this.areFactionsHostile(fac, otherFac)) continue;
          const oList = nonFighterCombatByFaction[otherFac];
          for (let oi = 0; oi < oList.length; oi++) {
            const h = oList[oi];
            threatSumX += h.x;
            threatSumY += h.y;
            hostilePts.push({ x: h.x, y: h.y });
          }
        }
        if (hostilePts.length === 0) continue;
        const threatCx = threatSumX / hostilePts.length;
        const threatCy = threatSumY / hostilePts.length;
        const avoidObstacles: Array<{ x: number; y: number; minDist?: number }> = [];
        if (base) avoidObstacles.push({ x: base.x, y: base.y, minDist: 320 });
        for (const otherFac of FACTION_IDS) {
          if (otherFac === fac || !this.areFactionsAllied(fac, otherFac)) continue;
          for (const oc of nonFighterCombatByFaction[otherFac]) {
            if (UNITS[oc.unitId].isCommandShip || UNITS[oc.unitId].shipClass === 'base') {
              avoidObstacles.push({ x: oc.x, y: oc.y, minDist: 380 });
            }
          }
        }
        const slots = computeCommandShipBacklineSlots({
          commandShips: cmds.map((c) => ({ id: c.id, x: c.x, y: c.y })),
          anchorX: base ? base.x : combatCx,
          anchorY: base ? base.y : combatCy,
          combatCenterX: combatCx,
          combatCenterY: combatCy,
          threatX: threatCx,
          threatY: threatCy,
          hostiles: hostilePts,
          avoidObstacles,
          worldW: this.worldW,
          worldH: this.worldH,
        });
        slots.forEach((v, k) => idleCmdSlots.set(k, v));
      }
    }

    const bodies: MovementBody[] = new Array(mobile.length);
    const warshipAndStaticBodies: MovementBody[] = [];
    for (let i = 0; i < mobile.length; i++) {
      const s = mobile[i];
      const def = UNITS[s.unitId];
      const dims = shipHullDimensions(def.radius, def.shipClass);
      const asteroidDragMult =
        s.inAsteroidBelt && !def.isStarfighter
          ? def.shipClass === 'capital' || def.shipClass === 'cruiser'
            ? 0.74
            : 0.88
          : 1.0;
      const fighterSpeedMult = def.isStarfighter
        ? 1 + this.research[s.faction].fighterSpeedBonus + (s.fighterBuffTimer > 0 ? 0.2 : 0)
        : (1 + (this.research[s.faction].shipSpeedBonus ?? 0)) * asteroidDragMult;
      const maxSpeed = getEffectiveSpeed(def.speed * fighterSpeedMult, s.subsystemEngine, s.slowTimer, s.boardedTimer);

      // Compute weapon standoff target so warships NEVER ram the target's center
      let targetX = s.orderX;
      let targetY = s.orderY;
      let desiredHeading = s.desiredHeading;
      const target = this.getShip(s.targetId);

      let maxRange = 0;
      let maxRangeWithSuper = 0;
      let minNonPdRange = Infinity;
      const rangeMult = def.isStarfighter ? BATTLE_CONFIG.starfighter.rangeMult : 1;
      for (let hi = 0; hi < def.hardpoints.length; hi++) {
        const w = WEAPONS[def.hardpoints[hi].weaponId];
        if (!w) continue;
        if (!isAntiFighterWeapon(w)) {
          const effW = w.range * rangeMult;
          if (effW > maxRangeWithSuper) maxRangeWithSuper = effW;
          if (w.kind !== 'supercannon' && effW > maxRange) maxRange = effW;
          if (w.kind !== 'supercannon' && effW < minNonPdRange) minNonPdRange = effW;
        }
      }
      if (maxRange <= 0) maxRange = maxRangeWithSuper > 0 ? maxRangeWithSuper : 460 * rangeMult;
      const fighterEngageRange = Number.isFinite(minNonPdRange) ? minNonPdRange : maxRange;

      const isDedicatedCarrier = PURE_CARRIER_HULLS.has(def.id);
      const isCarrierOrArtillery =
        isDedicatedCarrier ||
        def.hangars.length > 0 ||
        def.id === 'imperator' ||
        def.id === 'striker' ||
        maxRange >= 920;
      const standoff = isDedicatedCarrier
        ? Math.max(1900, Math.min(2850, CARRIER_FIGHTER_AGGRO_RANGE * 0.6))
        : isCarrierOrArtillery
          ? Math.max(920, maxRange * 0.96)
          : def.shipClass === 'capital' || def.shipClass === 'cruiser'
            ? maxRange * 0.78
            : maxRange * 0.68;

      // Starfighters automatically return to mother-ship patrol unless given an explicit order or recon sweep
      if (def.isStarfighter && !s.reconMode && !s.rearming && s.order === 'idle' && s.carrierId !== null) {
        const c = this.getShip(s.carrierId);
        if (c && c.dyingTimer <= 0) {
          s.order = 'escort';
          s.orderTargetId = c.id;
        }
      }

      // Starfighter 'move' order transitions into patrol (or remains active sweep when in reconMode)
      if (def.isStarfighter && s.order === 'move' && !s.reconMode) {
        if ((s.orderX - s.x) ** 2 + (s.orderY - s.y) ** 2 <= 95 * 95) {
          if (s.carrierId !== null) {
            const c = this.getShip(s.carrierId);
            if (c && c.dyingTimer <= 0) {
              s.order = 'escort';
              s.orderTargetId = c.id;
            } else {
              s.order = 'idle';
            }
          } else {
            s.order = 'idle';
          }
          s.strafePhase = 'inbound';
          s.strafeTimer = 0;
        }
      }

      if (def.isStarfighter && s.reconMode && !s.rearming && s.order !== 'retreat') {
        // Recon doctrine (no attack): sweep toward undetected contacts/sectors, keep safe standoff (~580px), detect & report
        const homeX = s.spawnX ?? this.worldW / 2;
        const safeKeepDist = 580;
        let nearestThreat: ShipEntity | null = null;
        let nearestThreatDistSq = safeKeepDist * safeKeepDist;
        let nearestScoutTarget: ShipEntity | null = null;
        let nearestScoutDistSq = Infinity;

        for (const fac of FACTION_IDS) {
          if (!this.areFactionsHostile(fac, s.faction)) continue;
          const facList = allAliveByFaction[fac];
          for (let ei = 0; ei < facList.length; ei++) {
            const e = facList[ei];
            const dx = e.x - s.x;
            const dy = e.y - s.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < nearestThreatDistSq) {
              nearestThreatDistSq = dSq;
              nearestThreat = e;
            }
            const alreadySeen =
              s.faction === this.playerFaction ? e.identified : this.factionDetectedShipIds[s.faction]?.has(e.id);
            if (!alreadySeen && !UNITS[e.unitId].cloaked && dSq < nearestScoutDistSq) {
              nearestScoutDistSq = dSq;
              nearestScoutTarget = e;
            }
          }
        }

        if (nearestThreat) {
          const awayA = Math.atan2(s.y - nearestThreat.y, s.x - nearestThreat.x) + (s.id % 2 === 0 ? 0.35 : -0.35);
          targetX = Math.max(180, Math.min(this.worldW - 180, s.x + Math.cos(awayA) * 460));
          targetY = Math.max(180, Math.min(this.worldH - 180, s.y + Math.sin(awayA) * 460));
        } else if (nearestScoutTarget) {
          // Orbit comfortably inside recon sensor reach (~720px) without entering close AA
          const approachA = Math.atan2(s.y - nearestScoutTarget.y, s.x - nearestScoutTarget.x) + (s.id % 2 === 0 ? 0.45 : -0.45);
          const reconOrbitR = Math.min(820, Math.max(660, def.sensorRange * 1.1));
          targetX = Math.max(200, Math.min(this.worldW - 200, nearestScoutTarget.x + Math.cos(approachA) * reconOrbitR));
          targetY = Math.max(200, Math.min(this.worldH - 200, nearestScoutTarget.y + Math.sin(approachA) * reconOrbitR));
        } else {
          // Wide scouting sweep across forward sectors & contested zones
          const dirSign = homeX < this.worldW / 2 ? 1 : -1;
          const phase = this.elapsed * 0.32 + s.id * 1.15;
          const patrolX = this.worldW / 2 + dirSign * (520 + Math.sin(phase) * 1150);
          const patrolY = 420 + ((Math.cos(phase * 0.72 + s.id) * 0.5 + 0.5) * (this.worldH - 840));
          targetX = Math.max(220, Math.min(this.worldW - 220, patrolX));
          targetY = Math.max(220, Math.min(this.worldH - 220, patrolY));
        }
        desiredHeading = undefined;
      } else if (s.order === 'escort' && s.orderTargetId !== null) {
        const vip = this.getShip(s.orderTargetId);
        if (vip && vip.dyingTimer <= 0) {
          // Carrier-patrol starfighters project sorties out to CARRIER_FIGHTER_AGGRO_RANGE (4500px) from mother ship
          const patrolLeashSq = CARRIER_FIGHTER_AGGRO_RANGE * CARRIER_FIGHTER_AGGRO_RANGE;
          if (
            def.isStarfighter &&
            !s.rearming &&
            target &&
            target.dyingTimer <= 0 &&
            (target.x - vip.x) ** 2 + (target.y - vip.y) ** 2 <= patrolLeashSq
          ) {
            if (s.strafeTargetId !== target.id) {
              s.strafeTargetId = target.id;
              s.strafePhase = 'inbound';
              s.strafeTimer = 0;
            }
            const sg = computeStarfighterStrafeRun({
              shipId: s.id,
              shipX: s.x,
              shipY: s.y,
              shipHeading: s.angle,
              targetX: target.x,
              targetY: target.y,
              targetVx: target.vx,
              targetVy: target.vy,
              targetRadius: UNITS[target.unitId].radius,
              effectiveRange: fighterEngageRange,
              isBomber: def.shipClass === 'bomber',
              phase: s.strafePhase,
              timer: s.strafeTimer,
              side: s.strafeSide,
              breakAngle: s.strafeBreakAngle,
              dt,
              breakoffClearance: BATTLE_CONFIG.starfighter.breakoffClearance,
              bomberBreakoffClearance: BATTLE_CONFIG.starfighter.bomberBreakoffClearance,
              extendMargin: BATTLE_CONFIG.starfighter.extendMargin,
              bomberExtendMargin: BATTLE_CONFIG.starfighter.bomberExtendMargin,
              maxExtendSec: BATTLE_CONFIG.starfighter.maxExtendSec,
              worldW: this.worldW,
              worldH: this.worldH,
            });
            targetX = sg.targetX;
            targetY = sg.targetY;
            s.strafePhase = sg.phase;
            s.strafeTimer = sg.timer;
            s.strafeSide = sg.side;
            s.strafeBreakAngle = sg.breakAngle;
            desiredHeading = undefined;
          } else {
            const orbitAngle = this.elapsed * (def.isStarfighter ? 0.72 : 0.14) + (s.id % 12) * 0.52;
            const orbitR = UNITS[vip.unitId].radius + (def.isStarfighter ? 205 : 165);
            targetX = vip.x + Math.cos(orbitAngle) * orbitR;
            targetY = vip.y + Math.sin(orbitAngle) * orbitR;
          }
        } else {
          s.order = 'idle';
        }
      } else if (s.order === 'retreat') {
        if (s.carrierId !== null && def.isStarfighter) {
          const c = this.getShip(s.carrierId);
          if (c && c.dyingTimer <= 0) {
            targetX = c.x;
            targetY = c.y;
          }
        } else {
          const base = baseByFaction[s.faction];
          targetX = base ? base.x + (base.x < this.worldW / 2 ? 280 : -280) : (s.spawnX ?? s.orderX);
          targetY = base ? base.y : (s.spawnY ?? s.orderY);
          // Once the retreating warship reaches its spawn area, automatically rejoin the fight!
          if ((s.x - targetX) ** 2 + (s.y - targetY) ** 2 <= 280 * 280) {
            s.order = 'attack';
            s.orderTargetId = null;
            s.retreatTimer = 0;
          }
        }
      } else if (def.isCommandShip && s.order === 'idle') {
        const slot = idleCmdSlots.get(s.id);
        if (slot) {
          targetX = slot.x;
          targetY = slot.y;
          desiredHeading = slot.desiredHeading;
        }
      } else if ((s.order === 'attack' || s.order === 'idle' || s.order === 'defend') && target && target.dyingTimer <= 0) {
        const d = Math.hypot(target.x - s.x, target.y - s.y);
        if (def.isStarfighter) {
          if (s.strafeTargetId !== target.id) {
            s.strafeTargetId = target.id;
            s.strafePhase = 'inbound';
            s.strafeTimer = 0;
          }
          const sg = computeStarfighterStrafeRun({
            shipId: s.id,
            shipX: s.x,
            shipY: s.y,
            shipHeading: s.angle,
            targetX: target.x,
            targetY: target.y,
            targetVx: target.vx,
            targetVy: target.vy,
            targetRadius: UNITS[target.unitId].radius,
            effectiveRange: fighterEngageRange,
            isBomber: def.shipClass === 'bomber',
            phase: s.strafePhase,
            timer: s.strafeTimer,
            side: s.strafeSide,
            breakAngle: s.strafeBreakAngle,
            dt,
            breakoffClearance: BATTLE_CONFIG.starfighter.breakoffClearance,
            bomberBreakoffClearance: BATTLE_CONFIG.starfighter.bomberBreakoffClearance,
            extendMargin: BATTLE_CONFIG.starfighter.extendMargin,
            bomberExtendMargin: BATTLE_CONFIG.starfighter.bomberExtendMargin,
            maxExtendSec: BATTLE_CONFIG.starfighter.maxExtendSec,
            worldW: this.worldW,
            worldH: this.worldH,
          });
          targetX = sg.targetX;
          targetY = sg.targetY;
          s.strafePhase = sg.phase;
          s.strafeTimer = sg.timer;
          s.strafeSide = sg.side;
          s.strafeBreakAngle = sg.breakAngle;
          desiredHeading = undefined;
        } else if (s.order === 'defend') {
          // Hold assigned defend/backline formation slot instead of surging forward into frontline allies!
          const awayAngle = Math.atan2(s.y - target.y, s.x - target.x);
          const kiteFloor = isDedicatedCarrier ? Math.max(900, standoff * 0.66) : standoff * 0.56;
          if ((isCarrierOrArtillery || def.isCommandShip) && d < kiteFloor) {
            const safeDist = Math.max(standoff * 0.9, d + 260);
            targetX = Math.max(180, Math.min(this.worldW - 180, target.x + Math.cos(awayAngle) * safeDist));
            targetY = Math.max(180, Math.min(this.worldH - 180, target.y + Math.sin(awayAngle) * safeDist));
          } else {
            targetX = s.orderX;
            targetY = s.orderY;
            if ((s.orderX - s.x) ** 2 + (s.orderY - s.y) ** 2 <= 140 * 140) {
              desiredHeading = Math.atan2(target.y - s.y, target.x - s.x);
            }
          }
        } else {
          // Attacking or idle warship: fan across a wide engagement crescent with role-depth bands so fleets never pile single-file into allies
          const awayAngle = Math.atan2(s.y - target.y, s.x - target.x);
          const fanSpread = ((s.id % 9) - 4) * 0.14;
          const slotFromTargetDist = Math.hypot(s.orderX - target.x, s.orderY - target.y);
          const slotAngle =
            s.order === 'attack' && slotFromTargetDist > 100
              ? Math.atan2(s.orderY - target.y, s.orderX - target.x)
              : awayAngle;
          const angleDiff = normalizeAngle(slotAngle - awayAngle);
          const clampedSlotBias = Math.max(-0.65, Math.min(0.65, angleDiff));
          const approachAngle =
            s.order === 'attack' && slotFromTargetDist > 100 && d > standoff * 1.15
              ? awayAngle + clampedSlotBias * 0.72 + fanSpread * 0.35
              : awayAngle + fanSpread;
          const depthMult = isCarrierOrArtillery
            ? 1.0
            : def.shipClass === 'capital'
              ? 0.88
              : def.shipClass === 'cruiser'
                ? 0.95
                : 1.03;
          const desiredStandoff = isDedicatedCarrier ? standoff : Math.min(maxRange * 0.96, standoff * depthMult);
          const attackKiteFloor = isDedicatedCarrier ? Math.max(1550, standoff * 0.82) : standoff * 0.72;

          if (d < attackKiteFloor) {
            const kiteAngle = awayAngle + (s.id % 2 === 0 ? 0.32 : -0.32);
            targetX = Math.max(160, Math.min(this.worldW - 160, target.x + Math.cos(kiteAngle) * standoff));
            targetY = Math.max(160, Math.min(this.worldH - 160, target.y + Math.sin(kiteAngle) * standoff));
          } else if (d > standoff * 1.06) {
            targetX = Math.max(160, Math.min(this.worldW - 160, target.x + Math.cos(approachAngle) * desiredStandoff));
            targetY = Math.max(160, Math.min(this.worldH - 160, target.y + Math.sin(approachAngle) * desiredStandoff));
          } else {
            // Hold firing station facing the target cleanly (turrets cover full flanks without broadside turns)
            targetX = s.x;
            targetY = s.y;
            desiredHeading = Math.atan2(target.y - s.y, target.x - s.x);
          }
        }
      }

      const accel = def.isStarfighter ? 140 : Math.max(8, maxSpeed * 0.55);
      const decel = def.isStarfighter ? 180 : Math.max(10, maxSpeed * 0.72);
      const speedCap =
        s.order === 'move' && !def.isStarfighter
          ? s.faction === this.playerFaction
            ? movingPlayerCap
            : movingEnemyCap
          : maxSpeed;

      const fighterCruisingAlt = def.isStarfighter
        ? s.strafePhase === 'extend'
          ? 44 + (s.id % 3) * 10
          : 22 + (s.id % 3) * 8
        : undefined;

      const body: MovementBody = {
        id: String(s.id),
        faction: s.faction,
        team: teamIdForFaction(s.faction),
        isFighter: def.isStarfighter,
        rank: shipClassRank(def.shipClass),
        x: s.x,
        y: s.y,
        heading: s.angle,
        speed: s.speed,
        vx: s.vx,
        vy: s.vy,
        halfLength: dims.halfLength,
        halfWidth: dims.halfWidth,
        safetyRadius: dims.safetyRadius,
        mass: dims.mass,
        maxSpeed,
        acceleration: accel,
        deceleration: decel,
        turnRate: def.turnRate,
        targetX,
        targetY,
        desiredHeading,
        alt: s.alt,
        desiredAlt: fighterCruisingAlt,
        speedCap,
        keepMoving: def.isStarfighter,
      };
      bodies[i] = body;
      if (!body.isFighter) warshipAndStaticBodies.push(body);
    }

    for (let i = 0; i < staticObstacles.length; i++) {
      warshipAndStaticBodies.push(staticObstacles[i]);
    }
    const allBodies = bodies.concat(staticObstacles);
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      stepMovementBody(b, b.isFighter ? allBodies : warshipAndStaticBodies, dt, this.worldW, this.worldH);
    }
    resolveHullSeparations(warshipAndStaticBodies, 10);

    // Sync physics back onto ShipEntity instances
    for (let i = 0; i < mobile.length; i++) {
      const s = mobile[i];
      const b = bodies[i];
      if (b.isFighter) {
        const turnDelta = normalizeAngle(b.heading - s.angle);
        const turnRateUsed = dt > 0.001 ? turnDelta / dt : 0;
        const targetBank = Math.max(-0.74, Math.min(0.74, turnRateUsed * 0.24));
        s.strafeBank = (s.strafeBank ?? 0) + (targetBank - (s.strafeBank ?? 0)) * Math.min(1, dt * 8.5);
      }
      s.x = b.x;
      s.y = b.y;
      s.angle = b.heading;
      s.speed = b.speed;
      s.vx = b.vx;
      s.vy = b.vy;
      s.alt = b.alt ?? s.alt;
    }
  }

  private updateTargeting(s: ShipEntity, def: UnitDef): void {
    // Recon Doctrine: fighters in recon mode detect & report only — never acquire attack targets
    if (def.isStarfighter && s.reconMode) {
      s.targetId = null;
      return;
    }

    const primaryWeapon = WEAPONS[def.hardpoints[0].weaponId];
    const hasWeaponForTarget = (targetDef: UnitDef): boolean => {
      for (let ti = 0; ti < s.turrets.length; ti++) {
        const w = WEAPONS[s.turrets[ti].weaponId];
        if (w && canWeaponTargetShip(def, w, targetDef)) return true;
      }
      return false;
    };
    const pickEvalWeapon = (targetDef: UnitDef): WeaponDef | null => {
      let bestW: WeaponDef | null = null;
      for (let ti = 0; ti < s.turrets.length; ti++) {
        const w = WEAPONS[s.turrets[ti].weaponId];
        if (!w || !canWeaponTargetShip(def, w, targetDef)) continue;
        if (!bestW) {
          bestW = w;
        } else if (!def.isStarfighter && !targetDef.isStarfighter && isAntiFighterWeapon(bestW) && !isAntiFighterWeapon(w)) {
          bestW = w;
        }
      }
      return bestW;
    };

    const current = this.getShip(s.targetId);
    const isCarrierHull = PURE_CARRIER_HULLS.has(def.id);
    const keepRange = isCarrierHull
      ? Math.max(CARRIER_FIGHTER_AGGRO_RANGE, primaryWeapon.range * 1.4, def.sensorRange * 1.1)
      : Math.max(primaryWeapon.range * 1.4, def.sensorRange * 1.1);
    const escortVip =
      def.isStarfighter && s.order === 'escort' && s.orderTargetId !== null
        ? this.getShip(s.orderTargetId)
        : undefined;
    const escortLeashSq = CARRIER_FIGHTER_AGGRO_RANGE * CARRIER_FIGHTER_AGGRO_RANGE;
    const keepCurrent =
      current &&
      current.dyingTimer <= 0 &&
      this.areFactionsHostile(current.faction, s.faction) &&
      (current.detected || this.revealAll) &&
      (isCarrierHull || hasWeaponForTarget(UNITS[current.unitId])) &&
      (current.x - s.x) ** 2 + (current.y - s.y) ** 2 <= keepRange * keepRange &&
      (!escortVip || escortVip.dyingTimer > 0 || (current.x - escortVip.x) ** 2 + (current.y - escortVip.y) ** 2 <= escortLeashSq);

    // Helper: dispatch active launched wings toward carrier's primary target as its main long-range attack
    const dispatchWingsToTarget = (targetShip: ShipEntity | undefined) => {
      if (!isCarrierHull || s.fightersRecalled || !targetShip || targetShip.dyingTimer > 0) return;
      if ((targetShip.x - s.x) ** 2 + (targetShip.y - s.y) ** 2 > CARRIER_FIGHTER_AGGRO_RANGE * CARRIER_FIGHTER_AGGRO_RANGE) return;
      for (const h of s.hangars) {
        for (const fid of h.activeIds) {
          const wing = this.getShip(fid);
          if (!wing || wing.dyingTimer > 0 || wing.rearming || wing.reconMode || wing.order === 'retreat') continue;
          if (wing.order === 'escort' || wing.order === 'idle') {
            wing.targetId = targetShip.id;
            wing.strafeTargetId = wing.strafeTargetId === targetShip.id ? wing.strafeTargetId : null;
          }
        }
      }
    };

    if (s.order === 'attack' && s.orderTargetId !== null) {
      const ordTarget = this.getShip(s.orderTargetId);
      if (
        ordTarget &&
        ordTarget.dyingTimer <= 0 &&
        this.areFactionsHostile(ordTarget.faction, s.faction) &&
        (isCarrierHull || hasWeaponForTarget(UNITS[ordTarget.unitId]))
      ) {
        s.targetId = ordTarget.id;
        dispatchWingsToTarget(ordTarget);
        return;
      }
    }

    if (keepCurrent && Math.random() > 0.04) {
      dispatchWingsToTarget(current);
      return;
    }

    let bestId: number | null = null;
    let bestScore = -9999;
    const scanRange = isCarrierHull
      ? Math.max(CARRIER_FIGHTER_AGGRO_RANGE, def.sensorRange * 1.5)
      : Math.max(def.sensorRange * 1.35, primaryWeapon.range * 1.35, 1300);
    const scanRangeSq = scanRange * scanRange;

    for (let i = 0; i < this.ships.length; i++) {
      const e = this.ships[i];
      if (this.areFactionsAllied(e.faction, s.faction) || e.dyingTimer > 0) continue;
      if (this.areFactionsHostile(e.faction, this.playerFaction) && !e.detected && !this.revealAll) continue;
      if (escortVip && escortVip.dyingTimer <= 0) {
        if ((e.x - escortVip.x) ** 2 + (e.y - escortVip.y) ** 2 > escortLeashSq) continue;
      }
      const dx = e.x - s.x;
      const dy = e.y - s.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > scanRangeSq && !def.isStarfighter) continue;
      const eDef = UNITS[e.unitId];
      const evalW = pickEvalWeapon(eDef);
      // Carriers can aggro enemy warships with their fighter wings even if main deck only mounts PD
      if (!evalW && !(isCarrierHull && !s.fightersRecalled && s.hangars.length > 0)) continue;
      const d = Math.sqrt(dSq);
      let sc = evalW
        ? scoreTargetPreference(def, evalW, eDef, d, e.markedTimer > 0)
        : (eDef.isStarfighter ? 10 : 85) - d * 0.012 + (e.markedTimer > 0 ? 25 : 0);
      if (s.targetPriority === 'shields' && e.shield > 20) sc += 15;
      else if (s.targetPriority === 'engines' && !eDef.isStarfighter && e.subsystemEngine > 20) sc += 14;
      else if (s.targetPriority === 'weapons' && !eDef.isStarfighter && e.subsystemWeapon > 20) sc += 14;
      if (sc > bestScore) {
        bestScore = sc;
        bestId = e.id;
      }
    }
    s.targetId = bestId;
    if (bestId !== null) dispatchWingsToTarget(this.getShip(bestId));
  }

  private updateTurrets(
    s: ShipEntity,
    def: UnitDef,
    dt: number,
    hasAliveCmd: boolean,
    fightersTargetingCount: Map<number, number>,
    interceptableProjectiles: Projectile[],
  ): void {
    // Recon Doctrine: fighters in recon mode hold fire completely and only scout & report contacts
    if (def.isStarfighter && s.reconMode) {
      for (let ti = 0; ti < s.turrets.length; ti++) {
        const t = s.turrets[ti];
        t.chargeTimer = 0;
        t.chargeTargetId = null;
        t.burstRemaining = 0;
        if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 16);
      }
      return;
    }
    const moraleVal = this.morale[s.faction] ?? 100;
    const moraleDmgMult =
      moraleVal >= 90 && hasAliveCmd ? 1.08 : moraleVal >= 75 ? 1.0 : moraleVal >= 45 ? 0.9 : 0.8;
    const moraleFireMult =
      moraleVal >= 90 && hasAliveCmd ? 1.08 : moraleVal >= 75 ? 1.0 : moraleVal >= 45 ? 0.88 : 0.75;

    const weaponEfficiency = s.boardedTimer > 0 ? 0.15 : s.subsystemWeapon > 35 ? 0.6 + (s.subsystemWeapon / 100) * 0.4 : 0.35;
    const starfighterRofMult = def.isStarfighter ? BATTLE_CONFIG.starfighter.fireRateMult : 1;
    const starfighterRangeMult = def.isStarfighter ? BATTLE_CONFIG.starfighter.rangeMult : 1;
    const fireRateMult =
      (s.commandBuffTimer > 0 ? 1 + COMMAND_AURA_FIRE_RATE_BONUS : 1) *
      weaponEfficiency *
      moraleFireMult *
      starfighterRofMult;
    const damageBonus =
      getFactionWeaponDamageMult(s.faction, def.isStarfighter) *
      (1 + this.research[s.faction].weaponDamageBonus) *
      (s.fighterBuffTimer > 0 && def.isStarfighter ? 1.2 : 1) *
      (s.commandStatMult ?? 1) *
      moraleDmgMult;

    let cosA = 0;
    let sinA = 0;
    let trigReady = false;

    for (let ti = 0; ti < s.turrets.length; ti++) {
      const t = s.turrets[ti];
      const weapon = WEAPONS[t.weaponId];
      if (!weapon) continue;

      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 16);

      // Fast-skip cooling-down turrets before computing ship trig or turret world mount coords
      if (t.chargeTimer <= 0 && t.burstRemaining <= 0) {
        t.cooldown -= dt * fireRateMult;
        if (t.cooldown > 0) continue;
      }

      if (!trigReady) {
        cosA = Math.cos(s.angle);
        sinA = Math.sin(s.angle);
        trigReady = true;
      }
      // Compute turret world mount position
      const wx = s.x + t.x * cosA - t.y * sinA;
      const wy = s.y + t.x * sinA + t.y * cosA;

      // Active charging weapon telegraph (supercannon, solar prism lance, helix railgun, EMP nova mortar, breach mortar, etc.)
      if (t.chargeTimer > 0) {
        t.chargeTimer -= dt;
        const ct = this.getShip(t.chargeTargetId);
        if (ct) {
          t.angle = Math.atan2(ct.y - wy, ct.x - wx);
        }
        if (t.chargeTimer <= 0) {
          this.fireChargedWeapon(s, wx, wy, t, weapon, damageBonus);
          t.cooldown = weapon.cooldown;
          t.chargeTargetId = null;
        }
        continue;
      }

      // Burst firing queue
      if (t.burstRemaining > 0) {
        t.burstTimer -= dt * starfighterRofMult;
        if (t.burstTimer <= 0) {
          t.burstRemaining--;
          t.burstTimer = weapon.burstInterval;
          const bTarget = this.getShip(s.targetId);
          if (bTarget && bTarget.dyingTimer <= 0 && canWeaponTargetShip(def, weapon, UNITS[bTarget.unitId])) {
            this.fireWeapon(s, wx, wy, t, weapon, bTarget, damageBonus);
          }
        }
        continue;
      }

      // Layered Defense Priority 1/2: Point Defense & Flak intercept incoming enemy missiles/torpedoes
      if (weapon.kind === 'pointDefense' || weapon.kind === 'flak' || weapon.id === 'alpha_emp_flak') {
        const rangeSq = weapon.range * weapon.range;
        let missile: Projectile | undefined;
        for (let pi = 0; pi < interceptableProjectiles.length; pi++) {
          const p = interceptableProjectiles[pi];
          if (p.hp <= 0 || this.areFactionsAllied(p.faction, s.faction)) continue;
          const dx = p.x - wx;
          const dy = p.y - wy;
          if (dx * dx + dy * dy <= rangeSq) {
            missile = p;
            break;
          }
        }
        if (missile) {
          t.angle = Math.atan2(missile.y - wy, missile.x - wx);
          t.cooldown = weapon.cooldown;
          t.recoil = 2.5;
          missile.hp -= weapon.damage;
          this.spawnParticle(missile.x, missile.y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 4, '#ffd670', 0.25);
          this.beams.push({
            x1: wx,
            y1: wy,
            x2: missile.x,
            y2: missile.y,
            color: s.faction === 'thanaric' ? '#ffbe66' : s.faction === 'xyntaria' ? '#4ade80' : s.faction === 'dronos' ? '#fb923c' : '#7dd3fc',
            width: 1.4,
            life: 0.08,
            maxLife: 0.08,
            kind: 'repair_beam',
          });
          audio.playWeapon('pointDefense');
          continue;
        }
      }

      // Starfighter rearming: skip firing while returning to carrier
      if (def.isStarfighter && s.rearming) continue;

      // Acquire best eligible target within turret range (PD weapons strictly prioritize starfighters over warships)
      const isPdTurret = !def.isStarfighter && isAntiFighterWeapon(weapon);
      const effectiveWeaponRange = weapon.range * starfighterRangeMult;
      const weaponRangeSq = effectiveWeaponRange * effectiveWeaponRange;
      let target = this.getShip(s.targetId);
      if (
        !target ||
        target.dyingTimer > 0 ||
        this.areFactionsAllied(target.faction, s.faction) ||
        (!target.identified && !this.revealAll && this.areFactionsHostile(target.faction, this.playerFaction)) ||
        !canWeaponTargetShip(def, weapon, UNITS[target.unitId]) ||
        (isPdTurret && !UNITS[target.unitId].isStarfighter) ||
        (target.x - wx) ** 2 + (target.y - wy) ** 2 > weaponRangeSq
      ) {
        let bestScore = -Infinity;
        target = undefined;
        for (let ei = 0; ei < this.ships.length; ei++) {
          const e = this.ships[ei];
          if (this.areFactionsAllied(e.faction, s.faction) || e.dyingTimer > 0) continue;
          if (this.areFactionsHostile(e.faction, this.playerFaction) && !e.identified && !this.revealAll) continue;
          const eDef = UNITS[e.unitId];
          if (!canWeaponTargetShip(def, weapon, eDef)) continue;
          const dx = e.x - wx;
          const dy = e.y - wy;
          const dSq = dx * dx + dy * dy;
          if (dSq > weaponRangeSq) continue;
          const sc = isPdTurret
            ? scoreTargetPreference(def, weapon, eDef, Math.sqrt(dSq), e.markedTimer > 0)
            : -dSq;
          if (sc > bestScore) {
            bestScore = sc;
            target = e;
          }
        }
      }

      if (!target) continue;

      const aimAngle = Math.atan2(target.y - wy, target.x - wx);
      // Fire arcs: fixed spinal weapons keep a narrow bow cone; all turreted weapons engage freely
      const arcType: WeaponArcType =
        weapon.kind === 'supercannon' || (!t.hasTurret && t.arc <= 90)
          ? 'spinal'
          : t.arc < 300
          ? 'dorsal'
          : 'turret_360';
      if (!canFireInArc(s.angle, aimAngle, arcType)) continue;

      t.angle = aimAngle;

      if (weapon.chargeTime && weapon.chargeTime > 0) {
        t.chargeTimer = weapon.chargeTime;
        t.chargeTargetId = target.id;
        audio.playSupercannonCharge();
        continue;
      }

      // Enforce onboard ammo for heavy ordnance (missiles, torpedoes, gravity bombs)
      const usesAmmo = weapon.kind === 'missile' || weapon.kind === 'torpedo' || weapon.kind === 'gravityBomb';
      if (usesAmmo && !def.isStarfighter) {
        if (s.ammo < 1) continue;
        s.ammo = Math.max(0, s.ammo - 1);
      }

      // Cap how many starfighters can swarm one ship simultaneously
      if (def.isStarfighter) {
        const tDef = UNITS[target.unitId];
        const maxSwarm = BATTLE_CONFIG.maxFightersAttackingPerShip[tDef.shipClass] ?? 6;
        const totalOnTarget = fightersTargetingCount.get(target.id) ?? 0;
        const alreadyAttacking = s.targetId === target.id ? Math.max(0, totalOnTarget - 1) : totalOnTarget;
        if (alreadyAttacking >= maxSwarm) continue;
      }

      t.cooldown = weapon.cooldown;
      if (def.isStarfighter && s.ordnance > 0) {
        s.ordnance = Math.max(0, s.ordnance - 1);
      }
      this.fireWeapon(s, wx, wy, t, weapon, target, damageBonus);
      if (weapon.burstCount > 1) {
        t.burstRemaining = weapon.burstCount - 1;
        t.burstTimer = weapon.burstInterval;
      }
    }
  }

  private fireChargedWeapon(
    source: ShipEntity,
    wx: number,
    wy: number,
    t: TurretState,
    weapon: WeaponDef,
    damageBonus: number
  ): void {
    const target = this.getShip(t.chargeTargetId);
    const ex = target ? target.x : wx + Math.cos(t.angle) * weapon.range * 0.8;
    const ey = target ? target.y : wy + Math.sin(t.angle) * weapon.range * 0.8;
    const color = weapon.color ?? FACTIONS[source.faction].weaponColor;

    if (weapon.kind === 'supercannon') {
      const superColor = weapon.color ?? (source.faction === 'kurax' ? '#c084fc' : '#ffbe42');
      const superRingColor = source.faction === 'kurax' ? '#a855f7' : '#ffae34';
      this.beams.push({
        x1: wx,
        y1: wy,
        x2: ex,
        y2: ey,
        color: superColor,
        width: 18,
        life: 0.72,
        maxLife: 0.72,
        kind: 'supercannon',
      });
      this.rings.push({
        x: ex,
        y: ey,
        radius: 12,
        maxRadius: weapon.splashRadius * 1.25,
        color: superRingColor,
        life: 0.65,
        maxLife: 0.65,
        width: 5,
      });
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
      this.hitstopTimer = 0.055;
      audio.playWeapon('supercannon');
      const srcIsFighter = Boolean(UNITS[source.unitId]?.isStarfighter);
      this.applySplashDamage(ex, ey, source.faction, weapon, weapon.damage, damageBonus, source.id, source.targetPriority, srcIsFighter);
      this.spawnExplosion(ex, ey, 'large', source.faction);
      return;
    }

    if (weapon.kind === 'laser' || weapon.kind === 'beam') {
      t.recoil = Math.min(5, weapon.turretSize * 0.6);
      this.beams.push({
        x1: wx,
        y1: wy,
        x2: ex,
        y2: ey,
        color,
        width: weapon.turretSize >= 8 ? 10.5 : 8.5,
        life: 0.48,
        maxLife: 0.48,
        kind: 'laser_beam',
      });
      this.rings.push({
        x: ex,
        y: ey,
        radius: 6,
        maxRadius: Math.max(36, weapon.splashRadius * 1.15),
        color,
        life: 0.42,
        maxLife: 0.42,
        width: 3.5,
      });
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
      audio.playWeapon(weapon.kind);
      const srcDef = UNITS[source.unitId];
      if (weapon.splashRadius > 0) {
        this.applySplashDamage(ex, ey, source.faction, weapon, weapon.damage, damageBonus, source.id, source.targetPriority, Boolean(srcDef?.isStarfighter));
      } else if (target && srcDef && canWeaponTargetShip(srcDef, weapon, UNITS[target.unitId])) {
        this.damageShip(
          target,
          weapon,
          weapon.damage * damageBonus,
          Math.atan2(wy - target.y, wx - target.x),
          color,
          source.id,
          source.targetPriority,
          { x: wx, y: wy, dirX: target.x - wx, dirY: target.y - wy }
        );
      }
      this.spawnExplosion(ex, ey, 'medium', source.faction);
      return;
    }

    // Charged projectile weapons (helix railgun, gauss cannon, EMP nova mortar, breach mortar, siege howitzer)
    this.rings.push({
      x: wx,
      y: wy,
      radius: 5,
      maxRadius: 34,
      color,
      life: 0.28,
      maxLife: 0.28,
      width: 2.5,
    });
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.18);
    if (target) {
      this.fireWeapon(source, wx, wy, t, weapon, target, damageBonus);
    } else {
      const dummyTarget = {
        id: -1,
        x: ex,
        y: ey,
        faction: source.faction === this.playerFaction ? this.enemyFaction : this.playerFaction,
      } as ShipEntity;
      this.fireWeapon(source, wx, wy, t, weapon, dummyTarget, damageBonus);
    }
    if (weapon.burstCount > 1) {
      t.burstRemaining = weapon.burstCount - 1;
      t.burstTimer = weapon.burstInterval;
    }
  }

  private fireWeapon(
    source: ShipEntity,
    wx: number,
    wy: number,
    t: TurretState,
    weapon: WeaponDef,
    target: ShipEntity,
    damageBonus: number
  ): void {
    t.recoil = Math.min(5, weapon.turretSize * 0.65);
    const color = weapon.color ?? FACTIONS[source.faction].weaponColor;

    // Instant beam (Ion Lance & Thermal/Pulse/Arc Lasers)
    if (weapon.kind === 'beam' || weapon.kind === 'laser') {
      const isLaser = weapon.kind === 'laser';
      const beamWidth = isLaser
        ? weapon.turretSize >= 7
          ? 6.5
          : weapon.turretSize >= 5
            ? 3.8
            : 2.3
        : 5.5;
      const beamLife = isLaser ? 0.22 : 0.34;
      this.beams.push({
        x1: wx,
        y1: wy,
        x2: target.x,
        y2: target.y,
        color,
        width: beamWidth,
        life: beamLife,
        maxLife: beamLife,
        kind: isLaser ? 'laser_beam' : 'ion_lance',
      });
      this.spawnParticle(
        wx,
        wy,
        0,
        0,
        weapon.turretSize * 0.85 + 2.2,
        color,
        0.14
      );
      this.damageShip(
        target,
        weapon,
        weapon.damage * damageBonus,
        Math.atan2(wy - target.y, wx - target.x),
        color,
        source.id,
        source.targetPriority,
        { x: wx, y: wy, dirX: target.x - wx, dirY: target.y - wy }
      );
      const pan = Math.max(-0.85, Math.min(0.85, (wx - WORLD_W / 2) / (WORLD_W * 0.48)));
      audio.playWeapon(weapon.kind, pan);
      return;
    }

    const spread =
      weapon.kind === 'flak'
        ? 0.14
        : weapon.kind === 'ballistic'
          ? 0.06
          : weapon.kind === 'missile'
            ? 0.28
            : weapon.kind === 'emp' || weapon.kind === 'energy'
              ? 0.03
              : 0.04;
    const angle = Math.atan2(target.y - wy, target.x - wx) + (Math.random() - 0.5) * spread;
    const speed = weapon.projectileSpeed;

    // Muzzle flash core + weapon-colored tracer flare (uses existing particle ring buffer)
    this.spawnParticle(
      wx + Math.cos(angle) * 6,
      wy + Math.sin(angle) * 6,
      Math.cos(angle) * 42,
      Math.sin(angle) * 42,
      weapon.turretSize * 0.9 + 2.2,
      '#fff7d6',
      0.12
    );
    this.spawnParticle(
      wx + Math.cos(angle) * 9,
      wy + Math.sin(angle) * 9,
      Math.cos(angle) * 95,
      Math.sin(angle) * 95,
      weapon.turretSize * 0.72 + 1.8,
      color,
      0.15
    );

    const isFighterSource = Boolean(UNITS[source.unitId]?.isStarfighter);
    this.projectiles.push({
      id: this.nextId++,
      faction: source.faction,
      sourceId: source.id,
      weaponId: weapon.id,
      x: wx,
      y: wy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      targetId: target.id,
      damage: weapon.damage * damageBonus,
      life: (weapon.range * (isFighterSource ? BATTLE_CONFIG.starfighter.rangeMult : 1)) / Math.max(120, speed) + 1.0,
      hp: weapon.kind === 'torpedo' || weapon.kind === 'gravityBomb' ? 22 : 12,
      interceptable: weapon.interceptable,
      color,
      trail: [{ x: wx, y: wy }],
      targetPriority: source.targetPriority,
      fromStarfighter: isFighterSource,
    });

    if (source.faction === this.playerFaction || Math.random() < 0.65) {
      const pan = Math.max(-0.85, Math.min(0.85, (wx - WORLD_W / 2) / (WORLD_W * 0.48)));
      audio.playWeapon(weapon.kind, pan);
    }
  }

  private updateProjectiles(dt: number): void {
    // Build exact uniform spatial hash (cell 240) once per step to turn O(P*N) collision into O(P+N)
    const CELL = 240;
    const INV_CELL = 1 / CELL;
    const grid = this.projGrid;
    const activeKeys = this.projGridActiveKeys;
    for (let i = 0; i < activeKeys.length; i++) {
      const b = grid.get(activeKeys[i]);
      if (b) {
        b.length = 0;
        this.projGridPool.push(b);
      }
    }
    grid.clear();
    activeKeys.length = 0;
    for (let si = 0; si < this.ships.length; si++) {
      const s = this.ships[si];
      if (s.dyingTimer > 0) continue;
      const r = UNITS[s.unitId].radius + 5;
      const minGx = Math.floor((s.x - r) * INV_CELL);
      const maxGx = Math.floor((s.x + r) * INV_CELL);
      const minGy = Math.floor((s.y - r) * INV_CELL);
      const maxGy = Math.floor((s.y + r) * INV_CELL);
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gy = minGy; gy <= maxGy; gy++) {
          const key = ((gx + 2048) << 12) | ((gy + 2048) & 0xfff);
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = this.projGridPool.length > 0 ? this.projGridPool.pop()! : [];
            grid.set(key, bucket);
            activeKeys.push(key);
          }
          bucket.push(s);
        }
      }
    }

    // Pre-filter asteroid belts with rocks once per step so nebula-only sectors skip terrain collision completely
    let asteroidBelts: typeof this.terrain | null = null;
    for (let ti = 0; ti < this.terrain.length; ti++) {
      const tf = this.terrain[ti];
      if (tf.kind === 'asteroid_belt' && tf.rocks && tf.rocks.length > 0) {
        if (!asteroidBelts) asteroidBelts = [];
        asteroidBelts.push(tf);
      }
    }

    let write = 0;

    for (let pi = 0; pi < this.projectiles.length; pi++) {
      const p = this.projectiles[pi];
      p.life -= dt;
      if (p.life <= 0 || p.hp <= 0) continue;

      const weapon = WEAPONS[p.weaponId];
      // Guided missiles / torpedoes steer smoothly toward target
      if (p.interceptable && p.targetId !== null) {
        const tgt = this.getShip(p.targetId);
        if (tgt && tgt.dyingTimer <= 0) {
          const desired = Math.atan2(tgt.y - p.y, tgt.x - p.x);
          let diff = desired - p.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.angle += Math.max(-dt * 2.8, Math.min(dt * 2.8, diff));
          const spd = Math.hypot(p.vx, p.vy);
          p.vx = Math.cos(p.angle) * spd;
          p.vy = Math.sin(p.angle) * spd;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const maxTrail = p.interceptable ? 10 : 4;
      if (p.trail.length >= maxTrail) {
        const recycled = p.trail[0];
        for (let k = 0; k < p.trail.length - 1; k++) p.trail[k] = p.trail[k + 1];
        recycled.x = p.x;
        recycled.y = p.y;
        p.trail[p.trail.length - 1] = recycled;
      } else {
        p.trail.push({ x: p.x, y: p.y });
      }

      let hit = false;
      // Asteroid Belt rock cover: solid boulders can block incoming ballistic/plasma/missile shots
      if (asteroidBelts) {
        for (let ti = 0; ti < asteroidBelts.length; ti++) {
          const tf = asteroidBelts[ti];
          const bdx = p.x - tf.x;
          const bdy = p.y - tf.y;
          const bound = tf.halfLength + 60;
          if (bdx * bdx + bdy * bdy > bound * bound) continue;
          const rocks = tf.rocks!;
          for (let ri = 0; ri < rocks.length; ri++) {
            const rk = rocks[ri];
            const rdx = p.x - rk.x;
            const rdy = p.y - rk.y;
            const rr = rk.radius * 0.88;
            if (rdx * rdx + rdy * rdy <= rr * rr) {
              // Guided missiles weave around boulders half the time; unguided fire impacts rock
              if (p.interceptable && ((p.id + ri) % 2 === 0)) continue;
              this.spawnParticle(p.x, p.y, (Math.random() - 0.5) * 75, (Math.random() - 0.5) * 75, 4.5, '#cbd5e1', 0.3, 0.9);
              this.spawnParticle(p.x, p.y, -p.vx * 0.08, -p.vy * 0.08, 3.5, '#f97316', 0.24, 0.95);
              hit = true;
              break;
            }
          }
          if (hit) break;
        }
      }

      if (!hit) {
        const pgx = Math.floor(p.x * INV_CELL);
        const pgy = Math.floor(p.y * INV_CELL);
        const pKey = ((pgx + 2048) << 12) | ((pgy + 2048) & 0xfff);
        const bucket = grid.get(pKey);
        if (bucket) {
          for (let si = 0; si < bucket.length; si++) {
            const s = bucket[si];
            if (this.areFactionsAllied(s.faction, p.faction) || s.dyingTimer > 0) continue;
            if (weapon && UNITS[s.unitId].isStarfighter && !p.fromStarfighter && !isAntiFighterWeapon(weapon)) continue;
            const r = UNITS[s.unitId].radius + 5;
            const dx = s.x - p.x;
            const dy = s.y - p.y;
            if (dx * dx + dy * dy <= r * r) {
              const hitAngle = Math.atan2(p.y - s.y, p.x - s.x);
              if (weapon.splashRadius > 0) {
                this.applySplashDamage(p.x, p.y, p.faction, weapon, p.damage, 1, p.sourceId, p.targetPriority, Boolean(p.fromStarfighter));
                this.rings.push({
                  x: p.x,
                  y: p.y,
                  radius: 4,
                  maxRadius: weapon.splashRadius,
                  color: p.color,
                  life: 0.25,
                  maxLife: 0.25,
                  width: 2,
                });
              } else {
                this.damageShip(s, weapon, p.damage, hitAngle, p.color, p.sourceId, p.targetPriority, {
                  x: p.x,
                  y: p.y,
                  dirX: p.vx,
                  dirY: p.vy,
                });
                if (weapon.kind === 'emp') {
                  this.rings.push({
                    x: p.x,
                    y: p.y,
                    radius: 3,
                    maxRadius: 24,
                    color: p.color || '#a855f7',
                    life: 0.26,
                    maxLife: 0.26,
                    width: 2.2,
                  });
                }
              }
              hit = true;
              break;
            }
          }
        }
      }
      if (!hit) {
        this.projectiles[write++] = p;
      }
    }

    this.projectiles.length = write;
  }

  private applySplashDamage(
    x: number,
    y: number,
    sourceFaction: FactionId,
    weapon: WeaponDef,
    damage: number,
    damageBonus: number,
    sourceId?: number,
    targetPriority?: SubsystemTargetPriority,
    sourceIsStarfighter = false
  ): void {
    const r = weapon.splashRadius;
    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i];
      if (this.areFactionsAllied(s.faction, sourceFaction) || s.dyingTimer > 0) continue;
      if (UNITS[s.unitId].isStarfighter && !sourceIsStarfighter && !isAntiFighterWeapon(weapon)) continue;
      const maxD = r + UNITS[s.unitId].radius;
      const dx = s.x - x;
      const dy = s.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= maxD * maxD) {
        const d = Math.sqrt(dSq);
        const falloff = Math.max(0.35, 1 - d / (maxD + 10));
        this.damageShip(
          s,
          weapon,
          damage * damageBonus * falloff,
          Math.atan2(y - s.y, x - s.x),
          weapon.color ?? '#ffaa44',
          sourceId,
          targetPriority,
          { x, y, dirX: s.x - x, dirY: s.y - y }
        );
      }
    }
  }

  private absorbByProvidenceBarrier(
    target: ShipEntity,
    attackerX: number,
    attackerY: number,
    weapon: WeaponDef,
    rawDamage: number
  ): boolean {
    const incomingAngleToTarget = Math.atan2(attackerY - target.y, attackerX - target.x);
    let protector: ShipEntity | undefined;

    // 1. Providence itself absorbing frontal hemisphere incoming fire
    if (
      target.maxForwardBarrierHp > 0 &&
      target.forwardBarrierHp > 0 &&
      target.forwardBarrierCooldown <= 0
    ) {
      if (Math.abs(normalizeAngle(incomingAngleToTarget - target.angle)) <= 1.38) {
        protector = target;
      }
    }

    // 2. Nearby friendly ship protected behind a Providence forward shield wall
    if (!protector) {
      for (let i = 0; i < this.ships.length; i++) {
        const s = this.ships[i];
        if (
          s.faction !== target.faction ||
          s.id === target.id ||
          s.dyingTimer > 0 ||
          s.maxForwardBarrierHp <= 0 ||
          s.forwardBarrierHp <= 0 ||
          s.forwardBarrierCooldown > 0
        ) {
          continue;
        }
        const dx = target.x - s.x;
        const dy = target.y - s.y;
        if (dx * dx + dy * dy > 275 * 275) continue;

        const atkFromProv = Math.atan2(attackerY - s.y, attackerX - s.x);
        const atkInFront = Math.abs(normalizeAngle(atkFromProv - s.angle)) <= 1.42;
        if (!atkInFront) continue;

        // Target sits behind or abreast of Providence's projected forward wall
        const forwardProj = dx * Math.cos(s.angle) + dy * Math.sin(s.angle);
        if (forwardProj <= 95) {
          protector = s;
          break;
        }
      }
    }

    if (!protector) return false;

    const effDamage = Math.max(1, rawDamage * weapon.shieldMult);
    protector.forwardBarrierHp = Math.max(0, protector.forwardBarrierHp - effDamage);
    protector.barrierFlashTimer = 0.24;
    protector.timeSinceHit = 0;

    const pDef = UNITS[protector.unitId];
    const hitX = protector.x + Math.cos(protector.angle) * (pDef.radius + 26);
    const hitY = protector.y + Math.sin(protector.angle) * (pDef.radius + 26);
    this.ripples.push({
      shipId: protector.id,
      angle: Math.atan2(attackerY - protector.y, attackerX - protector.x),
      hitX,
      hitY,
      dirX: protector.x - attackerX,
      dirY: protector.y - attackerY,
      vertJitter: (Math.random() - 0.5) * 0.55,
      color: '#34d399',
      life: 0.3,
      maxLife: 0.3,
    });

    const pan = Math.max(-0.85, Math.min(0.85, (protector.x - WORLD_W / 2) / (WORLD_W * 0.48)));
    audio.playShieldRipple(pan);

    if (protector.forwardBarrierHp <= 0) {
      protector.forwardBarrierCooldown = 12.0;
      this.rings.push({
        x: hitX,
        y: hitY,
        radius: 10,
        maxRadius: 90,
        color: '#6ee7b7',
        life: 0.45,
        maxLife: 0.45,
        width: 3,
      });
    }
    return true;
  }

  private damageShip(
    target: ShipEntity,
    weapon: WeaponDef,
    amount: number,
    hitAngle: number,
    color: string,
    sourceId?: number,
    targetPriority?: SubsystemTargetPriority,
    impactPos?: { x: number; y: number; dirX?: number; dirY?: number }
  ): void {
    const def = UNITS[target.unitId];
    // Scale damage down vs large hulls so equal capital ships duel 3-5 min while small craft die fast
    const classMult = BATTLE_CONFIG.incomingDamageMultByClass[def.shipClass] ?? 1.0;
    const scaledAmount = amount * classMult;

    // Rear engine hit check: shots striking the stern heavily damage engines (extra penalty while retreating!)
    const attackerX = target.x + Math.cos(hitAngle) * 200;
    const attackerY = target.y + Math.sin(hitAngle) * 200;

    const attacker = sourceId !== undefined ? this.getShip(sourceId) : undefined;
    const attackerFaction: FactionId = attacker?.faction ?? (target.faction === this.playerFaction ? this.enemyFaction : this.playerFaction);

    if (this.absorbByProvidenceBarrier(target, attackerX, attackerY, weapon, scaledAmount)) {
      const barrierCredit = Math.max(1, scaledAmount * weapon.shieldMult);
      if (attacker) attacker.damageDealt += barrierCredit;
      this.damageDealtByFaction[attackerFaction] += barrierCredit;
      return;
    }

    const rearHit = isRearEngineHit(target.angle, attackerX, attackerY, target.x, target.y);
    const retreatPenalty = target.order === 'retreat' && rearHit ? BATTLE_CONFIG.retreat.pursuitRiskEngineDmgMult : 1.0;
    const resolvedPriority = targetPriority ?? attacker?.targetPriority ?? 'balanced';

    const res = applyDamage(
      {
        shield: target.shield,
        armor: target.armor,
        hull: target.hull,
        timeSinceHit: target.timeSinceHit,
        subsystemEngine: target.subsystemEngine,
        subsystemWeapon: target.subsystemWeapon,
        marked: target.markedTimer > 0,
      },
      def,
      weapon,
      scaledAmount * retreatPenalty,
      { rearHit, targetSubsystem: resolvedPriority }
    );

    if (res.evaded) return;

    const appliedDamage = res.shieldDamage + res.armorDamage + res.hullDamage;
    if (appliedDamage > 0) {
      if (attacker) {
        attacker.damageDealt += appliedDamage;
        target.lastAttackerId = attacker.id;
      }
      this.damageDealtByFaction[attackerFaction] += appliedDamage;
    }

    target.shield = res.shield;
    target.armor = res.armor;
    target.hull = res.hull;
    target.subsystemEngine = res.subsystemEngine;
    target.subsystemWeapon = res.subsystemWeapon;
    target.timeSinceHit = 0;
    target.hitFlashTimer = 0.055;

    // Staged damage: disable engines first, then weapons before destruction
    const hullRatio = target.hull / Math.max(1, target.maxHull);
    if (!def.isStarfighter && target.shield <= 0 && target.armor <= target.maxArmor * 0.15) {
      if (hullRatio <= BATTLE_CONFIG.stagedDamage.enginesDisableAtHullRatio && target.subsystemEngine > 25) {
        target.subsystemEngine = Math.max(15, target.subsystemEngine - 35);
        if (!target.enginesAlerted && target.faction === this.playerFaction) {
          target.enginesAlerted = true;
          audio.playSubsystemDisable('engines');
        }
      }
      if (hullRatio <= BATTLE_CONFIG.stagedDamage.weaponsDisableAtHullRatio && target.subsystemWeapon > 25) {
        target.subsystemWeapon = Math.max(15, target.subsystemWeapon - 35);
        if (!target.weaponsAlerted && target.faction === this.playerFaction) {
          target.weaponsAlerted = true;
          audio.playSubsystemDisable('weapons');
        }
      }
    }

    if (weapon.slowDuration) {
      target.slowTimer = Math.max(target.slowTimer, weapon.slowDuration);
    }

    const pan = Math.max(-0.85, Math.min(0.85, (target.x - WORLD_W / 2) / (WORLD_W * 0.48)));
    if (res.hitLayer === 'shield') {
      this.ripples.push({
        shipId: target.id,
        angle: hitAngle,
        hitX: impactPos?.x,
        hitY: impactPos?.y,
        dirX: impactPos?.dirX,
        dirY: impactPos?.dirY,
        vertJitter: (Math.random() - 0.5) * 0.65,
        color: FACTIONS[target.faction].shieldColor,
        life: 0.34,
        maxLife: 0.34,
      });
      audio.playShieldRipple(pan);
    } else {
      if (res.hitLayer === 'armor') audio.playArmorHit(pan);
      else if (res.hitLayer === 'hull') audio.playHullBreach(pan);
      const ix = target.x + Math.cos(hitAngle) * def.radius * 0.7;
      const iy = target.y + Math.sin(hitAngle) * def.radius * 0.7;
      for (let i = 0; i < 4; i++) {
        const a = hitAngle + (Math.random() - 0.5) * 1.4;
        const spd = 40 + Math.random() * 80;
        this.spawnParticle(ix, iy, Math.cos(a) * spd, Math.sin(a) * spd, 2 + Math.random() * 2, color, 0.25 + Math.random() * 0.15);
      }
    }

    if (res.destroyed && target.dyingTimer <= 0) {
      this.shipsLost[target.faction]++;
      const killerFaction: FactionId = target.faction === this.playerFaction ? this.enemyFaction : this.playerFaction;
      this.shipsDestroyed[killerFaction]++;

      const killerShip = attacker ?? this.getShip(target.lastAttackerId);
      if (killerShip) {
        killerShip.kills++;
      }

      if (!def.isStarfighter) {
        this.recordCasualty(target.unitId, target.faction, def.shipClass);
        if (def.shipClass !== 'base' && def.shipClass !== 'structure') {
          this.fallenMvpCandidates.push({
            shipId: target.id,
            unitId: target.unitId,
            faction: target.faction,
            damageDealt: Math.round(target.damageDealt),
            kills: target.kills,
            survived: false,
          });
        }
        let admiralFallLabel: string | undefined;
        if (target.isCommandShip) {
          this.morale[target.faction] = Math.max(15, (this.morale[target.faction] ?? 100) - 32);
          this.morale[killerFaction] = Math.min(100, (this.morale[killerFaction] ?? 100) + 15);
          if (target.admiralId) {
            this.fallenAdmiralIds.push(target.admiralId);
            const fallenAdm = getAdmiralProfile(target.admiralId);
            admiralFallLabel = fallenAdm ? `${fallenAdm.name} (FALL)` : 'ADMIRAL (FALL)';
          } else {
            admiralFallLabel = 'ADMIRAL (FALL)';
          }
        }
        this.killFeed.unshift({
          id: `kf_${this.nextId++}`,
          timestamp: this.elapsed,
          killerUnitId: killerShip?.unitId ?? FACTIONS[killerFaction].baseUnitId,
          killerFaction: killerShip?.faction ?? killerFaction,
          victimUnitId: target.unitId,
          victimFaction: target.faction,
          victimShipClass: def.shipClass,
          ...(admiralFallLabel ? { admiralName: admiralFallLabel } : {}),
        });
        if (this.killFeed.length > 16) this.killFeed.length = 16;
      }

      // Every ship now enters a dramatic death sequence:
      // warships drift dead in space with chain explosions before detonating;
      // starfighters spiral uncontrollably into the abyss leaving smoke/fire trails!
      const hitPushAngle = Math.atan2(target.y - (attacker?.y ?? target.y), target.x - (attacker?.x ?? target.x - 1));
      if (def.isStarfighter) {
        target.dyingDuration = 0.95 + Math.random() * 0.55;
        target.dyingTimer = target.dyingDuration;
        target.nextSubExplosion = 0.04;
        const kick = 55 + Math.random() * 75;
        target.deadDriftVx = target.vx * 0.85 + Math.cos(hitPushAngle) * kick;
        target.deadDriftVy = target.vy * 0.85 + Math.sin(hitPushAngle) * kick;
        const sign = Math.random() < 0.5 ? -1 : 1;
        target.deadSpinYaw = sign * (6.5 + Math.random() * 6.5);
        target.deadSpinPitch = (Math.random() < 0.5 ? -1 : 1) * (5.2 + Math.random() * 5.0);
        target.deadSpinRoll = -sign * (9.0 + Math.random() * 7.0);
        this.spawnScuttleBurn(target.x, target.y, 'small');
        audio.playExplosion('small', pan);
      } else {
        target.dyingDuration =
          def.shipClass === 'base'
            ? 3.8
            : def.shipClass === 'capital'
              ? 3.1
              : def.shipClass === 'cruiser'
                ? 2.35
                : def.shipClass === 'frigate'
                  ? 1.85
                  : def.shipClass === 'structure'
                    ? 1.75
                    : 1.4;
        target.dyingTimer = target.dyingDuration;
        target.nextSubExplosion = 0.16 + Math.random() * 0.14;
        const driftKick = def.shipClass === 'base' || def.shipClass === 'structure' ? 0 : 18 + Math.random() * 24;
        target.deadDriftVx = target.vx * 0.55 + Math.cos(hitPushAngle) * driftKick;
        target.deadDriftVy = target.vy * 0.55 + Math.sin(hitPushAngle) * driftKick;
        const sgn = Math.random() < 0.5 ? -1 : 1;
        target.deadSpinYaw = sgn * (0.14 + Math.random() * 0.28) * (def.shipClass === 'capital' ? 0.55 : 1);
        target.deadSpinPitch = (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.35);
        target.deadSpinRoll = -sgn * (0.48 + Math.random() * 0.52);
        this.spawnScuttleBurn(
          target.x,
          target.y,
          def.shipClass === 'capital' || def.shipClass === 'base' ? 'medium' : 'small'
        );
        this.spawnDebrisBurst(target, def);
        audio.playExplosion(def.shipClass === 'capital' || def.shipClass === 'base' ? 'medium' : 'small', pan);
      }
    }
  }

  private recordCasualty(unitId: string, faction: FactionId, shipClass: UnitDef['shipClass']): void {
    const key = `${faction}:${unitId}`;
    const existing = this.casualtiesMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      this.casualtiesMap.set(key, { unitId, faction, shipClass, count: 1 });
    }
  }

  private updateSupportCraft(dt: number): void {
    const alive: SupportCraft[] = [];
    for (const c of this.supportCraft) {
      c.life -= dt;
      if (c.life <= 0) continue;
      const target = this.getShip(c.targetId);
      if (!target || target.dyingTimer > 0) continue;

      const dx = target.x - c.x;
      const dy = target.y - c.y;
      const d = Math.hypot(dx, dy);
      c.angle = Math.atan2(dy, dx);

      if (d > UNITS[target.unitId].radius + 14) {
        c.x += Math.cos(c.angle) * c.speed * dt;
        c.y += Math.sin(c.angle) * c.speed * dt;
        alive.push(c);
      } else {
        if (c.kind === 'repair_drone') {
          target.armor = Math.min(target.maxArmor, target.armor + 32 * dt);
          target.hull = Math.min(target.maxHull, target.hull + 32 * dt);
          target.subsystemEngine = Math.min(100, target.subsystemEngine + 10 * dt);
          target.subsystemWeapon = Math.min(100, target.subsystemWeapon + 10 * dt);
          this.beams.push({
            x1: c.x,
            y1: c.y,
            x2: target.x,
            y2: target.y,
            color: c.faction === 'kurax' ? '#c084fc' : '#5eead4',
            width: 1.5,
            life: 0.12,
            maxLife: 0.12,
            kind: 'repair_beam',
          });
          alive.push(c);
        } else if (c.kind === 'boarding_pod') {
          target.boardedTimer = Math.max(target.boardedTimer, 6.5);
          target.subsystemEngine = Math.max(20, target.subsystemEngine - 28);
          target.subsystemWeapon = Math.max(20, target.subsystemWeapon - 28);
          this.rings.push({
            x: target.x,
            y: target.y,
            radius: 10,
            maxRadius: 42,
            color: c.faction === 'kurax' ? '#a855f7' : '#fb923c',
            life: 0.45,
            maxLife: 0.45,
            width: 2,
          });
        } else if (c.kind === 'relief_shuttle') {
          target.boardedTimer = 0;
          this.rings.push({
            x: target.x,
            y: target.y,
            radius: 10,
            maxRadius: 42,
            color: '#34d399',
            life: 0.45,
            maxLife: 0.45,
            width: 2,
          });
        }
      }
    }
    this.supportCraft = alive;
  }

  /** Emits heavy dark ash smoke and embers during ship scuttling without shockwave rings. */
  private spawnScuttleBurn(x: number, y: number, size: 'small' | 'medium' | 'large'): void {
    const rawCount = size === 'large' ? 42 : size === 'medium' ? 22 : 10;
    const minCount = size === 'large' ? 10 : size === 'medium' ? 6 : 3;
    const count = scaleEmitCount(rawCount, this.dynamicFxLod.particleEmitScale, minCount);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const isSmoke = i >= Math.floor(count * 0.45);
      const spd = isSmoke
        ? (size === 'large' ? 46 : size === 'medium' ? 28 : 16) * (0.2 + Math.random() * 0.85)
        : (size === 'large' ? 88 : size === 'medium' ? 52 : 28) * (0.2 + Math.random() * 0.85);
      const col = isSmoke
        ? i % 2 === 0
          ? '#1e2024'
          : '#343230'
        : i % 3 === 0
          ? '#7c2d12'
          : '#ea580c';
      const sz = isSmoke
        ? (size === 'large' ? 16 : size === 'medium' ? 10 : 5) * (0.65 + Math.random() * 0.85)
        : (size === 'large' ? 7 : size === 'medium' ? 4.5 : 2.5) * (0.65 + Math.random() * 0.7);
      const life = isSmoke
        ? (size === 'large' ? 1.55 : size === 'medium' ? 1.1 : 0.72) * (0.7 + Math.random() * 0.6)
        : (size === 'large' ? 0.75 : size === 'medium' ? 0.55 : 0.38) * (0.6 + Math.random() * 0.6);
      this.spawnParticle(x, y, Math.cos(a) * spd, Math.sin(a) * spd, sz, col, life);
    }
  }

  private spawnExplosion(x: number, y: number, size: 'small' | 'medium' | 'large', faction: FactionId): void {
    const rawCount = size === 'large' ? 76 : size === 'medium' ? 34 : 14;
    const minCount = size === 'large' ? 14 : size === 'medium' ? 7 : 4;
    const count = scaleEmitCount(rawCount, this.dynamicFxLod.particleEmitScale, minCount);
    const maxR = size === 'large' ? 190 : size === 'medium' ? 84 : 32;
    const coreColor = faction === 'thanaric' ? '#ff9d42' : faction === 'xyntaria' ? '#4ade80' : faction === 'dronos' ? '#ea6c24' : '#7dd3fc';

    // Primary incandescent flash ring
    this.rings.push({
      x,
      y,
      radius: 6,
      maxRadius: maxR,
      color: size === 'large' ? '#fff8d6' : coreColor,
      life: size === 'large' ? 0.92 : size === 'medium' ? 0.5 : 0.28,
      maxLife: size === 'large' ? 0.92 : size === 'medium' ? 0.5 : 0.28,
      width: size === 'large' ? 7.5 : size === 'medium' ? 3.8 : 2.2,
    });

    // Secondary outer pressure shockwave ring for medium & large booms
    if (size === 'large' || size === 'medium') {
      this.rings.push({
        x,
        y,
        radius: 10,
        maxRadius: maxR * 1.48,
        color: size === 'large' ? '#ff8b3d' : '#fff0c4',
        life: size === 'large' ? 1.25 : 0.68,
        maxLife: size === 'large' ? 1.25 : 0.68,
        width: size === 'large' ? 3.6 : 1.8,
      });
    }

    // Fiery core, embers, and lingering charred smoke puffs
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const isSmoke = i >= Math.floor(count * 0.72);
      const spd = isSmoke
        ? (size === 'large' ? 75 : size === 'medium' ? 42 : 24) * (0.2 + Math.random() * 0.85)
        : (size === 'large' ? 330 : size === 'medium' ? 185 : 105) * (0.2 + Math.random() * 0.95);
      const col = isSmoke
        ? i % 2 === 0
          ? '#26282e'
          : '#3f3d3b'
        : i % 4 === 0
          ? '#fff9de'
          : i % 4 === 1
            ? '#ff6b1a'
            : i % 4 === 2
              ? '#ffbe4a'
              : coreColor;
      this.spawnParticle(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        isSmoke
          ? (size === 'large' ? 18 : size === 'medium' ? 11 : 6) * (0.7 + Math.random() * 0.8)
          : (size === 'large' ? 9.5 : size === 'medium' ? 5.5 : 3.2) * (0.5 + Math.random() * 1.0),
        col,
        isSmoke
          ? (size === 'large' ? 2.1 : size === 'medium' ? 1.35 : 0.72) * (0.75 + Math.random() * 0.5)
          : (size === 'large' ? 1.35 : size === 'medium' ? 0.78 : 0.42) * (0.65 + Math.random() * 0.55)
      );
    }
  }

  private spawnDebrisBurst(s: ShipEntity, def: UnitDef): void {
    const lodFx = this.dynamicFxLod;
    const rawCount =
      def.shipClass === 'capital' || def.shipClass === 'base'
        ? 18
        : def.shipClass === 'cruiser'
          ? 10
          : 6;
    const count = scaleEmitCount(rawCount, lodFx.debrisEmitScale, 1);
    const maxDebris = Math.max(12, Math.round(MAX_ACTIVE_DEBRIS * lodFx.debrisBudgetScale));
    const lifeScale = lodFx.debrisLifeScale;
    const f = FACTIONS[s.faction];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 34 + Math.random() * 105;
      const life = (5.5 + Math.random() * 5.0) * lifeScale;
      this.debris.push({
        x: s.x + (Math.random() - 0.5) * def.radius,
        y: s.y + (Math.random() - 0.5) * def.radius,
        vx: Math.cos(a) * spd + (s.deadDriftVx ?? 0) * 0.4,
        vy: Math.sin(a) * spd + (s.deadDriftVy ?? 0) * 0.4,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 3.6,
        size: 5 + Math.random() * Math.min(24, def.radius * 0.42),
        color: i % 3 === 0 ? '#2b2d34' : f.secondaryColor,
        accent: i % 4 === 0 ? '#ff6b1a' : f.primaryColor,
        life,
        maxLife: Math.max(life, 10.5 * lifeScale),
      });
    }
    if (this.debris.length > maxDebris) {
      const drop = this.debris.length - maxDebris;
      this.debris.copyWithin(0, drop, this.debris.length);
      this.debris.length = maxDebris;
    }
  }

  private updateVisualFX(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    let w = 0;
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life > 0) this.beams[w++] = b;
    }
    this.beams.length = w;

    w = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life > 0) {
        const t = 1 - r.life / r.maxLife;
        r.radius = r.maxRadius * (1 - (1 - t) * (1 - t));
        this.rings[w++] = r;
      }
    }
    this.rings.length = w;

    w = 0;
    for (let i = 0; i < this.ripples.length; i++) {
      const rp = this.ripples[i];
      rp.life -= dt;
      if (rp.life > 0) this.ripples[w++] = rp;
    }
    this.ripples.length = w;

    w = 0;
    for (let i = 0; i < this.orderPings.length; i++) {
      const o = this.orderPings[i];
      o.life -= dt;
      if (o.life > 0) this.orderPings[w++] = o;
    }
    this.orderPings.length = w;

    w = 0;
    for (let i = 0; i < this.radarPulses.length; i++) {
      const rp = this.radarPulses[i];
      rp.life -= dt;
      if (rp.life > 0) {
        const tracked = this.shipById.get(rp.shipId);
        if (tracked && tracked.dyingTimer <= 0 && tracked.detected) {
          rp.x = tracked.x;
          rp.y = tracked.y;
        }
        this.radarPulses[w++] = rp;
      }
    }
    this.radarPulses.length = w;

    if (this.stealthPingCooldowns.size > 0) {
      for (const [sid, rem] of this.stealthPingCooldowns.entries()) {
        const next = rem - dt;
        if (next <= 0) {
          this.stealthPingCooldowns.delete(sid);
        } else {
          this.stealthPingCooldowns.set(sid, next);
        }
      }
    }

    w = 0;
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life > 0) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.985;
        d.vy *= 0.985;
        d.angle += d.spin * dt;
        this.debris[w++] = d;
      }
    }
    const maxDebris = Math.max(12, Math.round(MAX_ACTIVE_DEBRIS * this.dynamicFxLod.debrisBudgetScale));
    if (w > maxDebris) {
      this.debris.copyWithin(0, w - maxDebris, w);
      w = maxDebris;
    }
    this.debris.length = w;
  }

  private checkWinCondition(realDt: number): void {
    if (this.isDemo || this.winner) return;

    // Total War-style Rear Reinforcement Reserves:
    // - Immediately rush in a fresh batch if a faction loses all active field ships while reserves wait
    // - Trickle up to 4 replacements every 8s when casualties open slots below 20
    // - Launch a full wave (filling up to 20) every 90s (1.5 min)
    const simDt = realDt * this.speed;
    const allFacs: FactionId[] = this.getParticipatingFactions();
    const anyReserves = allFacs.some((fac) => this.reinforcementReserves[fac].length > 0);
    if (anyReserves) {
      for (const fac of allFacs) {
        if (this.reinforcementReserves[fac].length > 0 && this.getActiveWarshipCount(fac) === 0) {
          this.deployFromReserves(fac, this.getEffectiveMaxActiveWarships(fac));
        }
      }
      this.rearWaveTimer -= simDt;
      if (this.rearWaveTimer <= 0) {
        this.rearWaveTimer = REINFORCEMENT_WAVE_INTERVAL_SEC;
        for (const fac of allFacs) {
          this.deployFromReserves(fac, this.getEffectiveMaxActiveWarships(fac));
        }
      }
      this.reserveDripTimer -= simDt;
      if (this.reserveDripTimer <= 0) {
        this.reserveDripTimer = REINFORCEMENT_CASUALTY_DELAY_SEC;
        for (const fac of allFacs) {
          if (this.reinforcementReserves[fac].length > 0 && this.getActiveWarshipCount(fac) < this.getEffectiveMaxActiveWarships(fac)) {
            this.deployFromReserves(fac, 4);
          }
        }
      }
    }

    let pShipCount = 0;
    let eShipCount = 0;
    let pHasCombatShip = false;
    let eHasCombatShip = false;
    let pHasBase = false;
    let eHasBase = false;
    let team0HasCombat = false;
    let team1HasCombat = false;
    const aliveCombatByFaction: Partial<Record<FactionId, boolean>> = {};
    const aliveAnyByFaction: Partial<Record<FactionId, boolean>> = {};
    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i];
      if (s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];
      aliveAnyByFaction[s.faction] = true;
      const isCombat = !def.isStarfighter;
      if (isCombat) {
        aliveCombatByFaction[s.faction] = true;
        if (this.teamByFaction[s.faction] === 0) team0HasCombat = true;
        else if (this.teamByFaction[s.faction] === 1) team1HasCombat = true;
      }
      if (s.faction === this.playerFaction) {
        pShipCount++;
        if (isCombat) pHasCombatShip = true;
        if (def.shipClass === 'base') pHasBase = true;
      } else if (s.faction === this.enemyFaction) {
        eShipCount++;
        if (isCombat) eHasCombatShip = true;
        if (def.shipClass === 'base') eHasBase = true;
      }
    }

    let nextWinner: FactionId | null = null;
    if (this.isDominationMode && this.captureZones.length > 0) {
      // Call of Duty Domination mode: first side/faction to reach the score limit wins
      nextWinner = this.dominationWinnerFaction;
    } else if (this.isFourWay || (this.isThreeWay && this.thirdFaction)) {
      let activeCount = 0;
      let lastActive: FactionId | null = null;
      let firstAlive: FactionId | null = null;
      for (let i = 0; i < allFacs.length; i++) {
        const fac = allFacs[i];
        if (!firstAlive && aliveAnyByFaction[fac]) firstAlive = fac;
        if (this.reinforcementReserves[fac].length > 0 || aliveCombatByFaction[fac]) {
          activeCount++;
          lastActive = fac;
        }
      }
      if (activeCount === 1) nextWinner = lastActive;
      else if (activeCount === 0) nextWinner = firstAlive ?? this.playerFaction;
    } else if (this.isTwoVTwoAlliance) {
      let team0Alive = team0HasCombat;
      let team1Alive = team1HasCombat;
      if (!team0Alive || !team1Alive) {
        for (let i = 0; i < allFacs.length; i++) {
          const fac = allFacs[i];
          if (this.reinforcementReserves[fac].length === 0) continue;
          if (this.teamByFaction[fac] === 0) team0Alive = true;
          else if (this.teamByFaction[fac] === 1) team1Alive = true;
        }
      }
      if (!team1Alive) nextWinner = this.playerFaction;
      else if (!team0Alive) nextWinner = this.enemyFaction;
    } else if (this.sectorId || this.battleTimeLimitSec !== null) {
      // Campaign battle ends when all enemy/player combat ships (including rear reserves) are gone,
      // OR when the 20-minute timer expires (defender holds position and wins).
      const pHasCombat = this.reinforcementReserves[this.playerFaction].length > 0 || pHasCombatShip;
      const eHasCombat = this.reinforcementReserves[this.enemyFaction].length > 0 || eHasCombatShip;
      if (!eHasCombat) nextWinner = this.playerFaction;
      else if (!pHasCombat) nextWinner = this.enemyFaction;
      else if (this.battleTimeLimitSec !== null && this.defenderFaction && this.elapsed >= this.battleTimeLimitSec) {
        nextWinner = this.defenderFaction;
      }
    } else {
      // Skirmish (Capture Zones Off) ends when enemy base is destroyed OR all enemy ships + reserves are gone
      const pHasForces = pShipCount > 0 || this.reinforcementReserves[this.playerFaction].length > 0;
      const eHasForces = eShipCount > 0 || this.reinforcementReserves[this.enemyFaction].length > 0;
      if (!eHasForces || (pHasBase && !eHasBase)) nextWinner = this.playerFaction;
      else if (!pHasForces || (eHasBase && !pHasBase)) nextWinner = this.enemyFaction;
    }

    // Reinforcement waves during major sieges (respects 40 active warship cap)
    if (this.battleKind === 'siege' && this.reinforcementTimer > 0) {
      this.reinforcementTimer -= simDt;
      if (this.reinforcementTimer <= 0) {
        this.reinforcementTimer = BATTLE_CONFIG.reinforcements.waveIntervalSec;
        for (const fac of [this.playerFaction, this.enemyFaction] as FactionId[]) {
          if (this.reinforcementWaveCount[fac] >= BATTLE_CONFIG.reinforcements.maxWavesPerSide) continue;
          const pool = this.reinforcementPool[fac];
          if (pool.length === 0) continue;
          const waveSize = Math.min(pool.length, 2);
          const edgeX = fac === this.playerFaction ? 260 : WORLD_W - 260;
          const heading = fac === this.playerFaction ? 0 : Math.PI;
          for (let i = 0; i < waveSize; i++) {
            const unitId = pool.shift()!;
            if (this.getActiveWarshipCount(fac) >= this.getEffectiveMaxActiveWarships(fac)) {
              this.enqueueReserveShip(fac, { unitId });
            } else {
              this.spawnShip(unitId, fac, edgeX, WORLD_H / 2 + (i - 0.5) * 260, heading);
            }
          }
          this.reinforcementWaveCount[fac]++;
          audio.playReinforcementHorn();
        }
      }
    }

    if (nextWinner) {
      this.gameOverBeat += realDt;
      if (this.gameOverBeat >= 0.45) {
        this.winner = nextWinner;
        this.recordBattleLog(false);
        if (nextWinner === this.playerFaction) audio.playVictory();
        else audio.playDefeat();
      }
    }
  }

  public getFleetPower(faction: FactionId): number {
    let power = 0;
    for (const s of this.ships) {
      if (s.faction !== faction || s.dyingTimer > 0) continue;
      const def = UNITS[s.unitId];
      if (!def) continue;
      // Carrier-launched wings are already factored into their mother ship's threatRating
      if (def.isStarfighter && s.carrierId !== null) {
        const carrier = this.getShip(s.carrierId);
        if (carrier && carrier.dyingTimer <= 0) continue;
      }
      const hpWeight = 0.5 + 0.5 * (s.hull / Math.max(1, s.maxHull));
      power += def.threatRating * hpWeight;
    }
    const reserves = this.reinforcementReserves[faction] ?? [];
    for (const r of reserves) {
      const def = UNITS[r.unitId];
      if (!def) continue;
      const hpWeight = 0.5 + 0.5 * Math.max(0, Math.min(1, r.hullRatio ?? 1));
      power += def.threatRating * hpWeight;
    }
    return power;
  }

  public canAutoResolve(): { available: boolean; favored: FactionId | null; ratio: number; cooldownRemaining: number } {
    if (this.winner || this.isDemo) return { available: false, favored: null, ratio: 1, cooldownRemaining: BATTLE_CONFIG.autoResolveMinElapsedSec };
    const pPow = this.getFleetPower(this.playerFaction);
    const ePow = this.getFleetPower(this.enemyFaction);
    if (pPow <= 0 || ePow <= 0) return { available: false, favored: null, ratio: 1, cooldownRemaining: 0 };
    const ratio = pPow >= ePow ? pPow / ePow : ePow / pPow;
    const favored: FactionId = pPow >= ePow ? this.playerFaction : this.enemyFaction;
    const cooldownRemaining = Math.max(0, Math.ceil(BATTLE_CONFIG.autoResolveMinElapsedSec - this.elapsed));
    return {
      available: cooldownRemaining <= 0 && ratio >= BATTLE_CONFIG.autoResolveRatio,
      favored,
      ratio,
      cooldownRemaining,
    };
  }

  public autoResolve(): FactionId | null {
    const check = this.canAutoResolve();
    if (!check.favored) return null;
    const winFaction = check.favored;
    const loseFaction: FactionId = winFaction === this.playerFaction ? this.enemyFaction : this.playerFaction;
    const survivalFactor = Math.max(0.45, Math.min(0.92, 1 - 0.55 / Math.max(1.2, check.ratio)));

    const kept: ShipEntity[] = [];
    const survivingWinners: ShipEntity[] = [];
    for (const s of this.ships) {
      const def = UNITS[s.unitId];
      if (s.faction === loseFaction) {
        if (!def.isStarfighter) {
          this.shipsLost[loseFaction]++;
          this.recordCasualty(s.unitId, loseFaction, def.shipClass);
          this.damageDealtByFaction[winFaction] += Math.round(s.shield + s.armor + s.hull);
        }
        this.shipsDestroyed[winFaction]++;
        continue;
      }
      if (def.shipClass !== 'base' && !def.isStarfighter) {
        if (Math.random() > survivalFactor + 0.1) {
          this.shipsLost[winFaction]++;
          this.shipsDestroyed[loseFaction]++;
          this.recordCasualty(s.unitId, winFaction, def.shipClass);
          this.damageDealtByFaction[loseFaction] += Math.round(s.shield + s.armor + s.hull);
          continue;
        }
        s.hull = Math.max(s.maxHull * 0.35, s.hull * survivalFactor);
        s.armor = Math.max(s.maxArmor * 0.25, s.armor * survivalFactor);
        survivingWinners.push(s);
      }
      kept.push(s);
    }

    // Account for losing & winning rear reserve queues during auto-resolve
    const lostReserves = this.reinforcementReserves[loseFaction] ?? [];
    for (const r of lostReserves) {
      const def = UNITS[r.unitId];
      if (!def) continue;
      if (!def.isStarfighter) {
        this.shipsLost[loseFaction]++;
        this.recordCasualty(r.unitId, loseFaction, def.shipClass);
        this.damageDealtByFaction[winFaction] += Math.round(def.maxHull + def.maxArmor + def.maxShield);
      }
      this.shipsDestroyed[winFaction]++;
    }
    this.reinforcementReserves[loseFaction] = [];

    const winReserves = this.reinforcementReserves[winFaction] ?? [];
    const keptWinReserves: ReserveShipEntry[] = [];
    for (const r of winReserves) {
      const def = UNITS[r.unitId];
      if (!def) continue;
      if (!def.isStarfighter && Math.random() > survivalFactor + 0.2) {
        this.shipsLost[winFaction]++;
        this.shipsDestroyed[loseFaction]++;
        this.recordCasualty(r.unitId, winFaction, def.shipClass);
        this.damageDealtByFaction[loseFaction] += Math.round(def.maxHull + def.maxArmor + def.maxShield);
        continue;
      }
      keptWinReserves.push({
        ...r,
        hullRatio: Math.max(0.45, (r.hullRatio ?? 1) * Math.min(1, survivalFactor + 0.12)),
      });
    }
    this.reinforcementReserves[winFaction] = keptWinReserves;

    // Credit proportional combat damage to surviving winning warships if auto-resolved early
    if (survivingWinners.length > 0 && survivingWinners.every((w) => w.damageDealt < 1)) {
      const poolDmg = Math.max(0, this.damageDealtByFaction[winFaction]);
      const weights = survivingWinners.map((w) => Math.max(1, UNITS[w.unitId].threatRating));
      const totalW = weights.reduce((a, b) => a + b, 0);
      survivingWinners.forEach((w, idx) => {
        w.damageDealt = Math.round((poolDmg * weights[idx]) / Math.max(1, totalW));
        w.kills = idx === 0 ? Math.max(1, Math.round(this.shipsDestroyed[winFaction] / Math.max(1, survivingWinners.length))) : 0;
      });
    }
    this.ships = kept;
    this.rebuildShipIndex();
    this.winner = winFaction;
    this.recordBattleLog(true);
    if (winFaction === this.playerFaction) audio.playVictory();
    else audio.playDefeat();
    return winFaction;
  }

  private recordBattleLog(autoResolved: boolean): void {
    if (this.loggedBattle || this.isDemo || !this.winner) return;
    this.loggedBattle = true;
    appendBattleLog({
      id: `bl_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: Date.now(),
      kind: this.battleKind,
      sectorName: this.sectorName,
      winner: this.winner,
      durationSec: Math.round(this.elapsed),
      playerLost: this.shipsLost[this.playerFaction],
      enemyLost: this.shipsLost[this.enemyFaction],
      autoResolved,
    });
  }

  public getSummary(): BattleSummary | null {
    if (!this.winner) return null;
    const toComp = (s: ShipEntity): FleetComposition => ({
      id: s.campaignShipId ?? `ship_${s.id}`,
      unitId: s.unitId,
      hullRatio: Math.max(0.05, s.hull / Math.max(1, s.maxHull)),
      armorRatio: Math.max(0, s.armor / Math.max(1, s.maxArmor)),
      shieldRatio: s.maxShield > 0 ? Math.max(0, s.shield / s.maxShield) : 0,
      subsystemEngine: s.subsystemEngine,
      subsystemWeapon: s.subsystemWeapon,
      ...(s.admiralId ? { admiralId: s.admiralId } : {}),
    });

    const pBase = this.ships.find((s) => s.faction === this.playerFaction && UNITS[s.unitId].shipClass === 'base');
    const eBase = this.ships.find((s) => s.faction === this.enemyFaction && UNITS[s.unitId].shipClass === 'base');

    const survivorCandidates: MvpShipReport[] = this.ships
      .filter((s) => s.dyingTimer <= 0 && !UNITS[s.unitId].isStarfighter && UNITS[s.unitId].shipClass !== 'base' && UNITS[s.unitId].shipClass !== 'structure')
      .map((s) => ({
        shipId: s.id,
        unitId: s.unitId,
        faction: s.faction,
        damageDealt: Math.round(s.damageDealt),
        kills: s.kills,
        survived: true,
      }));

    const mvpShips = [...survivorCandidates, ...this.fallenMvpCandidates]
      .filter((m) => m.damageDealt > 0 || m.kills > 0)
      .sort((a, b) => b.damageDealt + b.kills * 450 - (a.damageDealt + a.kills * 450))
      .slice(0, 4);

    const casualties = Array.from(this.casualtiesMap.values()).sort((a, b) => {
      if (a.faction !== b.faction) return a.faction === this.playerFaction ? -1 : 1;
      return b.count - a.count;
    });

    return {
      winner: this.winner,
      duration: this.elapsed,
      shipsLost: { ...this.shipsLost },
      shipsDestroyed: { ...this.shipsDestroyed },
      survivingPlayerShips: [
        ...this.ships
          .filter((s) => s.faction === this.playerFaction && s.dyingTimer <= 0 && !UNITS[s.unitId].isStarfighter && UNITS[s.unitId].shipClass !== 'base' && UNITS[s.unitId].shipClass !== 'structure')
          .map(toComp),
        ...this.reinforcementReserves[this.playerFaction].map((r, i) => ({
          id: r.campaignShipId ?? `res_p_${i}`,
          unitId: r.unitId,
          hullRatio: r.hullRatio ?? 1,
          armorRatio: r.armorRatio ?? 1,
          shieldRatio: r.shieldRatio ?? 1,
          subsystemEngine: r.subsystemEngine ?? 100,
          subsystemWeapon: r.subsystemWeapon ?? 100,
          ...(r.admiralId ? { admiralId: r.admiralId } : {}),
        })),
      ],
      survivingEnemyShips: [
        ...this.ships
          .filter((s) => s.faction === this.enemyFaction && s.dyingTimer <= 0 && !UNITS[s.unitId].isStarfighter && UNITS[s.unitId].shipClass !== 'base' && UNITS[s.unitId].shipClass !== 'structure')
          .map(toComp),
        ...this.reinforcementReserves[this.enemyFaction].map((r, i) => ({
          id: r.campaignShipId ?? `res_e_${i}`,
          unitId: r.unitId,
          hullRatio: r.hullRatio ?? 1,
          armorRatio: r.armorRatio ?? 1,
          shieldRatio: r.shieldRatio ?? 1,
          subsystemEngine: r.subsystemEngine ?? 100,
          subsystemWeapon: r.subsystemWeapon ?? 100,
          ...(r.admiralId ? { admiralId: r.admiralId } : {}),
        })),
      ],
      survivingByFaction: Object.fromEntries(
        FACTION_IDS.map((fac) => [
          fac,
          [
            ...this.ships
              .filter(
                (s) =>
                  s.faction === fac &&
                  s.dyingTimer <= 0 &&
                  !UNITS[s.unitId].isStarfighter &&
                  UNITS[s.unitId].shipClass !== 'base' &&
                  UNITS[s.unitId].shipClass !== 'structure'
              )
              .map(toComp),
            ...(this.reinforcementReserves[fac] ?? []).map((r, i) => ({
              id: r.campaignShipId ?? `res_${fac}_${i}`,
              unitId: r.unitId,
              hullRatio: r.hullRatio ?? 1,
              armorRatio: r.armorRatio ?? 1,
              shieldRatio: r.shieldRatio ?? 1,
              subsystemEngine: r.subsystemEngine ?? 100,
              subsystemWeapon: r.subsystemWeapon ?? 100,
              ...(r.admiralId ? { admiralId: r.admiralId } : {}),
            })),
          ],
        ])
      ) as Partial<Record<FactionId, FleetComposition[]>>,
      playerBaseHpRatio: pBase ? pBase.hull / pBase.maxHull : 0,
      enemyBaseHpRatio: eBase ? eBase.hull / eBase.maxHull : 0,
      damageDealtByFaction: {
        thanaric: Math.round(this.damageDealtByFaction.thanaric),
        vanati: Math.round(this.damageDealtByFaction.vanati),
        xyntaria: Math.round(this.damageDealtByFaction.xyntaria),
        dronos: Math.round(this.damageDealtByFaction.dronos),
        kurax: Math.round(this.damageDealtByFaction.kurax),
      },
      mvpShips,
      casualties,
      killFeed: [...this.killFeed],
      playerAdmiralId: this.playerAdmiralId,
      playerAdmiralIds: [...this.playerAdmiralIds],
      fallenAdmiralIds: [...this.fallenAdmiralIds],
      ...(this.isDominationMode && this.captureZones.length > 0
        ? {
            dominationSummary: {
              scoreLimit: this.dominationScoreLimit,
              entries: this.getDominationHudState().entries,
            },
          }
        : {}),
    };
  }
}
