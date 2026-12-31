import type { FactionId, UnitDef } from '../data/types';
import { UNITS } from '../data/units';
import { getAdmiralProfile } from '../engine/admirals';
import { normalizeAngle } from '../engine/movement';
import type { ShipEntity } from '../engine/simulation';

export type DirectorMode =
  | 'auto'
  | 'duel'
  | 'weapons_fire'
  | 'maneuvers'
  | 'sweeping_pan'
  | 'chase'
  | 'flagship_hero'
  | 'tactical_overview';

export type DirectorShotType = Exclude<DirectorMode, 'auto'>;

export type DirectorTransitionKind = 'glide' | 'whip_pan' | 'crane_arc' | 'zoom_push';

export interface DirectorModeOption {
  id: DirectorMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const DIRECTOR_MODES: DirectorModeOption[] = [
  { id: 'auto', label: 'Auto Mix', shortLabel: 'AUTO MIX', description: 'Cycles across duels, weapon zooms, maneuvers, chase & pans' },
  { id: 'weapons_fire', label: 'Weapon Zoom', shortLabel: 'WEAPON ZOOM', description: 'Close-up push onto firing turrets, broadsides & supercannons' },
  { id: 'duel', label: 'Broadside Duel', shortLabel: 'DUEL', description: 'Tight 3/4 framing between opposing capital broadsides' },
  { id: 'maneuvers', label: 'Maneuvers', shortLabel: 'MANEUVER', description: 'Tracks banking flanks, turns & dogfighting strike craft' },
  { id: 'chase', label: 'Chase Cam', shortLabel: 'CHASE', description: 'Rear-quarter engine pursuit tracking downrange toward targets' },
  { id: 'flagship_hero', label: 'Flagship Hero', shortLabel: 'HERO', description: 'Low-angle close orbit hugging command vessels & dreadnoughts' },
  { id: 'sweeping_pan', label: 'Sweeping Pan', shortLabel: 'PAN', description: 'Horizontal crane dolly sweeping tightly across the clash line' },
  { id: 'tactical_overview', label: 'Tactical Vista', shortLabel: 'OVERVIEW', description: 'Closer elevated establishing angle over the main battle line' },
];

export const DIRECTOR_SHOT_SHORT_LABEL: Record<DirectorShotType, string> = {
  duel: 'DUEL',
  weapons_fire: 'WEAPON ZOOM',
  maneuvers: 'MANEUVER',
  chase: 'CHASE',
  flagship_hero: 'HERO',
  sweeping_pan: 'PAN',
  tactical_overview: 'OVERVIEW',
};

const TRANSITION_LABELS: Record<DirectorTransitionKind, string> = {
  glide: 'GLIDE',
  whip_pan: 'WHIP PAN',
  crane_arc: 'CRANE ARC',
  zoom_push: 'ZOOM PUSH',
};

const AUTO_ROTATION_ORDER: DirectorShotType[] = [
  'duel',
  'weapons_fire',
  'chase',
  'sweeping_pan',
  'maneuvers',
  'flagship_hero',
  'tactical_overview',
];

export interface DirectorHudState {
  active: boolean;
  mode: DirectorMode;
  activeShotType: DirectorShotType;
  shotLabel: string;
  transitionLabel: string;
  primaryShipId: number | null;
  primaryName: string;
  opponentName?: string;
  faction?: FactionId;
  engagementLabel: string;
  status: 'combat' | 'approaching' | 'standby';
}

export interface DirectorCameraPose {
  targetX: number;
  targetZ: number;
  distance: number;
  pitch: number;
  yaw: number;
  fov?: number;
}

export interface DirectorSimView {
  ships: ShipEntity[];
  worldW: number;
  worldH: number;
  playerFaction: FactionId;
  revealAll: boolean;
  areFactionsHostile?: (a: FactionId, b: FactionId) => boolean;
  isShipVisible?: (ship: ShipEntity) => boolean;
}

export interface DirectorEngagement {
  primaryShip: ShipEntity;
  primaryDef: UnitDef;
  opponentShip: ShipEntity | null;
  opponentDef: UnitDef | null;
  score: number;
  inCombat: boolean;
  activeTurrets: number;
  supercharging: boolean;
  focusX: number;
  focusZ: number;
  desiredDistance: number;
  desiredPitch: number;
  desiredFov: number;
  baseYaw: number;
  label: string;
  speedMag: number;
  isFighter: boolean;
}

export interface DirectorState {
  mode: DirectorMode;
  activeShotType: DirectorShotType;
  transitionKind: DirectorTransitionKind;
  transitionElapsed: number;
  autoCycleIndex: number;
  shotTime: number;
  currentPrimaryShipId: number | null;
  currentOpponentShipId: number | null;
  currentFocusX: number;
  currentFocusZ: number;
  dwellElapsed: number;
  minDwellSec: number;
  maxDwellSec: number;
  orbitDir: 1 | -1;
  orbitDriftRad: number;
  lastPrimaryName: string;
  lastOpponentName?: string;
  lastFaction?: FactionId;
  lastLabel: string;
  lastStatus: 'combat' | 'approaching' | 'standby';
}

export const DIRECTOR_MIN_DWELL_SEC = 5.0;
export const DIRECTOR_MAX_DWELL_SEC = 10.0;
export const DIRECTOR_ORBIT_SPEED_RAD_PER_SEC = 0.068;
export const DIRECTOR_MIN_DISTANCE = 115;
export const DIRECTOR_MAX_DISTANCE = 7600;
export const DIRECTOR_MIN_PITCH = 0.10;
export const DIRECTOR_MAX_PITCH = 1.48;
const DISTINCT_ENGAGEMENT_DIST = 540;

export function createDirectorState(
  initialX = 4200,
  initialZ = 2500,
  mode: DirectorMode = 'auto',
): DirectorState {
  return {
    mode,
    activeShotType: mode === 'auto' ? 'duel' : mode,
    transitionKind: 'glide',
    transitionElapsed: 0,
    autoCycleIndex: 0,
    shotTime: 0,
    currentPrimaryShipId: null,
    currentOpponentShipId: null,
    currentFocusX: initialX,
    currentFocusZ: initialZ,
    dwellElapsed: 0,
    minDwellSec: DIRECTOR_MIN_DWELL_SEC,
    maxDwellSec: DIRECTOR_MAX_DWELL_SEC,
    orbitDir: 1,
    orbitDriftRad: 0,
    lastPrimaryName: '',
    lastOpponentName: undefined,
    lastFaction: undefined,
    lastLabel: 'Scanning Fleet Sectors…',
    lastStatus: 'standby',
  };
}

export function clampValue(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function dampScalar(current: number, target: number, rate: number, dt: number): number {
  const safeDt = Math.max(0, Math.min(0.15, dt));
  if (safeDt <= 0) return current;
  const alpha = 1 - Math.exp(-rate * safeDt);
  return current + (target - current) * alpha;
}

export function dampAngle(current: number, target: number, rate: number, dt: number): number {
  const safeDt = Math.max(0, Math.min(0.15, dt));
  if (safeDt <= 0) return current;
  const alpha = 1 - Math.exp(-rate * safeDt);
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * alpha);
}

function defaultVisible(ship: ShipEntity, view: DirectorSimView): boolean {
  if (view.isShipVisible) return view.isShipVisible(ship);
  if (view.revealAll) return true;
  if (ship.faction === view.playerFaction) return true;
  return Boolean(ship.detected);
}

function defaultHostile(a: FactionId, b: FactionId, view: DirectorSimView): boolean {
  if (view.areFactionsHostile) return view.areFactionsHostile(a, b);
  return a !== b;
}

function getShipTurretActivity(ship: ShipEntity): {
  activeCount: number;
  fireRatio: number;
  supercharging: boolean;
  hotTurretAngle: number | null;
  hotTurretLocalX: number;
  hotTurretLocalY: number;
} {
  const total = ship.turrets.length;
  if (total === 0) {
    return {
      activeCount: 0,
      fireRatio: 0,
      supercharging: false,
      hotTurretAngle: null,
      hotTurretLocalX: 0,
      hotTurretLocalY: 0,
    };
  }
  const hasTarget = ship.targetId !== null;
  let activeCount = 0;
  let supercharging = false;
  let bestTurretScore = -1;
  let hotTurretAngle: number | null = null;
  let hotTurretLocalX = 0;
  let hotTurretLocalY = 0;
  for (let i = 0; i < total; i++) {
    const t = ship.turrets[i];
    const firing =
      t.recoil > 0.03 || t.burstRemaining > 0 || t.chargeTimer > 0 || (hasTarget && t.cooldown > 0.42);
    if (firing) {
      activeCount++;
      const tScore = (t.chargeTimer > 0 ? 10 : 0) + (t.burstRemaining > 0 ? 5 : 0) + t.recoil * 4 + t.cooldown;
      if (tScore > bestTurretScore) {
        bestTurretScore = tScore;
        hotTurretAngle = t.angle;
        hotTurretLocalX = Number.isFinite(t.x) ? t.x : 0;
        hotTurretLocalY = Number.isFinite(t.y) ? t.y : 0;
      }
    }
    if (t.chargeTimer > 0) supercharging = true;
  }
  return {
    activeCount,
    fireRatio: activeCount / total,
    supercharging,
    hotTurretAngle,
    hotTurretLocalX,
    hotTurretLocalY,
  };
}

function pickOpponentForShip(
  ship: ShipEntity,
  visibleShips: ShipEntity[],
  view: DirectorSimView,
  unitLookup: Record<string, UnitDef>,
  allowFighterOpp = false,
): { opponent: ShipEntity | null; dist: number } {
  const byId = new Map<number, ShipEntity>();
  for (let i = 0; i < visibleShips.length; i++) {
    byId.set(visibleShips[i].id, visibleShips[i]);
  }

  const priorityIds = [ship.targetId, ship.orderTargetId, ship.lastAttackerId];
  for (let i = 0; i < priorityIds.length; i++) {
    const pid = priorityIds[i];
    if (pid == null) continue;
    const cand = byId.get(pid);
    if (!cand || cand.dyingTimer > 0) continue;
    if (!defaultHostile(ship.faction, cand.faction, view)) continue;
    const cDef = unitLookup[cand.unitId];
    if (!cDef || (!allowFighterOpp && cDef.isStarfighter)) continue;
    const d = Math.hypot(cand.x - ship.x, cand.y - ship.y);
    if (d <= 2100) return { opponent: cand, dist: d };
  }

  let bestOpp: ShipEntity | null = null;
  let bestScore = -Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < visibleShips.length; i++) {
    const other = visibleShips[i];
    if (other.id === ship.id || other.dyingTimer > 0) continue;
    if (!defaultHostile(ship.faction, other.faction, view)) continue;
    const oDef = unitLookup[other.unitId];
    if (!oDef || (!allowFighterOpp && oDef.isStarfighter)) continue;
    const d = Math.hypot(other.x - ship.x, other.y - ship.y);
    if (d > 1950) continue;
    const classBonus =
      oDef.shipClass === 'capital' || other.isCommandShip
        ? 450
        : oDef.shipClass === 'cruiser'
          ? 240
          : oDef.shipClass === 'base'
            ? 190
            : 80;
    const targetingUsBonus =
      other.targetId === ship.id || other.lastAttackerId === ship.id ? 260 : 0;
    const s = classBonus + targetingUsBonus - d * 0.35;
    if (s > bestScore) {
      bestScore = s;
      bestOpp = other;
      bestDist = d;
    }
  }

  return { opponent: bestOpp, dist: bestDist };
}

function formatShipLabel(ship: ShipEntity, def: UnitDef): string {
  const adm = ship.isCommandShip && ship.admiralId ? getAdmiralProfile(ship.admiralId) : null;
  return adm ? `${adm.name} (${def.name})` : def.name;
}

function computeShotFraming(
  shotType: DirectorShotType,
  s: ShipEntity,
  def: UnitDef,
  opponent: ShipEntity | null,
  oppDef: UnitDef | null,
  oppDist: number,
  orbitDir: 1 | -1,
  shotTime: number,
  worldW: number,
  worldH: number,
  hotTurretAngle: number | null,
  hotTurretLocalX: number,
  hotTurretLocalY: number,
): {
  focusX: number;
  focusZ: number;
  desiredDistance: number;
  desiredPitch: number;
  desiredFov: number;
  baseYaw: number;
  label: string;
} {
  const shipLen = Math.max(def.isStarfighter ? 28 : 70, def.length);
  const primDisplay = formatShipLabel(s, def);
  const oppDisplay = opponent && oppDef ? formatShipLabel(opponent, oppDef) : '';
  const hasCloseOpp = Boolean(opponent && oppDef && oppDist <= 1650);

  let focusX = s.x;
  let focusZ = s.y;
  let desiredDistance: number;
  let desiredPitch: number;
  let desiredFov = 50;
  let baseYaw: number;
  let label = primDisplay;

  switch (shotType) {
    case 'weapons_fire': {
      // Push ultra-close onto the hottest firing turret / broadside facing the target
      const cosA = Math.cos(s.angle);
      const sinA = Math.sin(s.angle);
      const tx = s.x + hotTurretLocalX * cosA - hotTurretLocalY * sinA;
      const tz = s.y + hotTurretLocalX * sinA + hotTurretLocalY * cosA;
      focusX = hasCloseOpp && opponent ? tx * 0.8 + opponent.x * 0.2 : tx;
      focusZ = hasCloseOpp && opponent ? tz * 0.8 + opponent.y * 0.2 : tz;
      const fireAngle =
        hotTurretAngle ??
        (opponent ? Math.atan2(opponent.y - s.y, opponent.x - s.x) : s.angle);
      const backYaw = Math.atan2(-Math.cos(fireAngle), -Math.sin(fireAngle));
      // Offset just off the barrel line so beams/tracers streak dynamically across frame
      baseYaw = normalizeAngle(backYaw + orbitDir * 0.44);
      desiredDistance = clampValue(shipLen * 1.15, 118, 410);
      desiredPitch = clampValue(0.14 + Math.sin(shotTime * 0.8) * 0.03, DIRECTOR_MIN_PITCH, 0.28);
      // Subtle telephoto FOV punch on weapons zoom
      desiredFov = 40 + Math.sin(shotTime * 1.4) * 1.5;
      label = hasCloseOpp ? `${primDisplay} Firing on ${oppDisplay}` : `${primDisplay} — Weapons Free`;
      break;
    }

    case 'chase': {
      // Tight rear-quarter over-the-shoulder thruster pursuit looking forward along heading
      const heading =
        Math.hypot(s.vx, s.vy) > 6 ? Math.atan2(s.vy, s.vx) : s.angle;
      const lookAhead = hasCloseOpp && opponent ? Math.min(180, oppDist * 0.25) : shipLen * 0.9;
      focusX = s.x + Math.cos(heading) * lookAhead;
      focusZ = s.y + Math.sin(heading) * lookAhead;
      const sternYaw = Math.atan2(-Math.cos(heading), -Math.sin(heading));
      baseYaw = normalizeAngle(sternYaw + orbitDir * 0.22);
      desiredDistance = clampValue(shipLen * 1.35, 120, 400);
      desiredPitch = clampValue(0.13 + (def.isStarfighter ? 0.02 : 0.03), DIRECTOR_MIN_PITCH, 0.24);
      // Wider dynamic FOV sells forward velocity
      desiredFov = 60;
      label = def.isStarfighter ? `${primDisplay} — Attack Run` : `${primDisplay} — Pursuit Vector`;
      break;
    }

    case 'maneuvers': {
      // Low dramatic banking/flanking track; swings gracefully around high-speed turns
      const heading =
        Math.hypot(s.vx, s.vy) > 6 ? Math.atan2(s.vy, s.vx) : s.angle;
      focusX = s.x + Math.cos(heading) * shipLen * 0.35;
      focusZ = s.y + Math.sin(heading) * shipLen * 0.35;
      const sideYaw = Math.atan2(-Math.cos(heading), -Math.sin(heading));
      baseYaw = normalizeAngle(sideYaw + orbitDir * (0.95 + Math.sin(shotTime * 0.7) * 0.35));
      desiredDistance = clampValue(shipLen * 1.45, 120, 440);
      desiredPitch = clampValue(0.18 + Math.sin(shotTime * 0.9) * 0.06, DIRECTOR_MIN_PITCH, 0.32);
      desiredFov = 54;
      label = def.isStarfighter ? `${primDisplay} — Dogfight Maneuver` : `${primDisplay} — Flanking Maneuver`;
      break;
    }

    case 'flagship_hero': {
      // Ultra-close majestic low-angle hero orbit right along the capital/flagship hull
      focusX = s.x + Math.cos(s.angle) * shipLen * 0.14;
      focusZ = s.y + Math.sin(s.angle) * shipLen * 0.14;
      const bowYaw = Math.atan2(Math.cos(s.angle), Math.sin(s.angle));
      baseYaw = normalizeAngle(bowYaw + orbitDir * 0.72);
      desiredDistance = clampValue(shipLen * 1.28, 122, 410);
      desiredPitch = clampValue(0.12 + Math.sin(shotTime * 0.45) * 0.025, DIRECTOR_MIN_PITCH, 0.22);
      desiredFov = 43;
      label = `${primDisplay} — Command Hero`;
      break;
    }

    case 'sweeping_pan': {
      // Close horizontal crane dolly sweeping back-and-forth across the active clash line
      const midX = hasCloseOpp && opponent ? s.x * 0.55 + opponent.x * 0.45 : s.x;
      const midZ = hasCloseOpp && opponent ? s.y * 0.55 + opponent.y * 0.45 : s.y;
      const axisAngle =
        hasCloseOpp && opponent
          ? Math.atan2(opponent.y - s.y, opponent.x - s.x)
          : s.angle;
      const panSweep = Math.sin(shotTime * 0.48) * (hasCloseOpp ? Math.min(260, oppDist * 0.36) : shipLen * 1.15);
      focusX = midX + Math.cos(axisAngle) * panSweep;
      focusZ = midZ + Math.sin(axisAngle) * panSweep;
      const axisYaw = Math.atan2(Math.cos(axisAngle), Math.sin(axisAngle));
      baseYaw = normalizeAngle(axisYaw + orbitDir * 1.48);
      desiredDistance = clampValue(
        hasCloseOpp ? oppDist * 0.36 + shipLen * 1.4 : shipLen * 2.0,
        190,
        660,
      );
      desiredPitch = clampValue(0.22 + Math.cos(shotTime * 0.42) * 0.05, DIRECTOR_MIN_PITCH, 0.36);
      desiredFov = 50;
      label = hasCloseOpp ? `${primDisplay} ↔ ${oppDisplay}` : `${primDisplay} — Line Pan`;
      break;
    }

    case 'tactical_overview': {
      // Closer establishing fleet vista so hulls, formations, and volleys stay bold and readable
      focusX = hasCloseOpp && opponent ? s.x * 0.55 + opponent.x * 0.45 : s.x;
      focusZ = hasCloseOpp && opponent ? s.y * 0.55 + opponent.y * 0.45 : s.y;
      desiredDistance = clampValue(
        hasCloseOpp ? Math.max(660, oppDist * 0.68 + 320) : Math.max(640, shipLen * 3.8),
        620,
        1280,
      );
      desiredPitch = clampValue(0.48 + Math.sin(shotTime * 0.25) * 0.05, 0.42, 0.66);
      baseYaw = normalizeAngle((hasCloseOpp && opponent ? Math.atan2(opponent.x - s.x, opponent.y - s.y) : -0.35) + orbitDir * 0.92);
      label = hasCloseOpp ? `Sector Clash: ${primDisplay} vs ${oppDisplay}` : `${primDisplay} — Fleet Vista`;
      break;
    }

    case 'duel':
    default: {
      if (hasCloseOpp && opponent) {
        // Tight 3/4 broadside hero duel framing so ships feel massive while keeping both broadsides in frame
        focusX = s.x * 0.62 + opponent.x * 0.38;
        focusZ = s.y * 0.62 + opponent.y * 0.38;
        desiredDistance = clampValue(oppDist * 0.34 + shipLen * 1.25, 180, 680);
        desiredPitch = clampValue(0.17 + (desiredDistance - 200) / 3200, DIRECTOR_MIN_PITCH, 0.30);
        const axisYaw = Math.atan2(opponent.x - s.x, opponent.y - s.y);
        baseYaw = normalizeAngle(axisYaw + orbitDir * 1.08);
        desiredFov = 46;
        label = `${primDisplay} vs ${oppDisplay}`;
      } else {
        // Tight bow-quarter hero angle for advancing capital ships
        focusX = s.x + Math.cos(s.angle) * shipLen * 0.35;
        focusZ = s.y + Math.sin(s.angle) * shipLen * 0.35;
        desiredDistance = clampValue(shipLen * 1.65, 165, 520);
        desiredPitch = 0.20;
        const bowBackYaw = Math.atan2(-Math.cos(s.angle), -Math.sin(s.angle));
        baseYaw = normalizeAngle(bowBackYaw + orbitDir * 0.72);
        desiredFov = 47;
        label = `${primDisplay} — Fleet Vanguard`;
      }
      break;
    }
  }

  focusX = clampValue(focusX, 80, Math.max(80, worldW - 80));
  focusZ = clampValue(focusZ, 80, Math.max(80, worldH - 80));

  return { focusX, focusZ, desiredDistance, desiredPitch, desiredFov, baseYaw, label };
}

/**
 * Evaluates all visible ships and returns ranked cinematic engagements tuned for the active shot mode.
 */
export function scoreCapitalEngagements(
  view: DirectorSimView,
  orbitDir: 1 | -1 = 1,
  unitLookup: Record<string, UnitDef> = UNITS,
  shotType: DirectorShotType = 'duel',
  shotTime = 0,
): DirectorEngagement[] {
  const allowFighters = shotType === 'maneuvers' || shotType === 'chase';
  const visibleWarships: ShipEntity[] = [];
  const visibleAll: ShipEntity[] = [];

  for (let i = 0; i < view.ships.length; i++) {
    const s = view.ships[i];
    if (s.dyingTimer > 0) continue;
    const def = unitLookup[s.unitId];
    if (!def || def.shipClass === 'structure') continue;
    if (!defaultVisible(s, view)) continue;
    visibleAll.push(s);
    if (!def.isStarfighter) visibleWarships.push(s);
  }

  const candidates =
    allowFighters && visibleAll.length > 0 ? visibleAll : visibleWarships;
  if (candidates.length === 0) return [];

  const engagements: DirectorEngagement[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const s = candidates[i];
    const def = unitLookup[s.unitId];
    if (!def) continue;

    const isCapitalOrCmd = def.shipClass === 'capital' || Boolean(s.isCommandShip);
    const isCruiser = def.shipClass === 'cruiser';
    const isFighter = Boolean(def.isStarfighter);

    const {
      activeCount,
      fireRatio,
      supercharging,
      hotTurretAngle,
      hotTurretLocalX,
      hotTurretLocalY,
    } = getShipTurretActivity(s);
    const takingFireRecent = s.hitFlashTimer > 0 || s.timeSinceHit < 3.2;
    const hitIntensity =
      s.hitFlashTimer > 0
        ? 1.0
        : s.timeSinceHit < 3.2
          ? Math.max(0, 1 - s.timeSinceHit / 3.2)
          : 0;
    const speedMag = Math.hypot(s.vx, s.vy);

    const { opponent, dist: oppDist } = pickOpponentForShip(
      s,
      allowFighters ? visibleAll : visibleWarships,
      view,
      unitLookup,
      allowFighters,
    );
    const oppDef = opponent ? unitLookup[opponent.unitId] ?? null : null;

    const nearCombatRange = opponent !== null && oppDist <= 1580;
    const activelyFighting = activeCount > 0 || takingFireRecent;
    const inCombat = activelyFighting || (nearCombatRange && s.order === 'attack');

    // Base class hierarchy adapts dynamically per camera mode
    let score = isCapitalOrCmd
      ? 145
      : isCruiser
        ? 52
        : def.shipClass === 'base'
          ? inCombat ? 42 : 6
          : isFighter
            ? 18
            : 14;

    if (s.isCommandShip) score += 48;
    if (s.faction === view.playerFaction) score += 6;

    // Direct combat activity
    if (activelyFighting) score += 48;
    if (activeCount > 0) score += 36 + fireRatio * 95 + (supercharging ? 65 : 0);
    if (hitIntensity > 0) score += 32 + hitIntensity * 62;

    // Mode-specific scoring bonuses
    if (shotType === 'weapons_fire') {
      score += activeCount * 38 + (supercharging ? 140 : 0) + (activelyFighting ? 60 : -45);
    } else if (shotType === 'flagship_hero') {
      if (s.isCommandShip) score += 160;
      else if (isCapitalOrCmd) score += 90;
      else score -= 40;
    } else if (shotType === 'chase') {
      score += Math.min(120, speedMag * 1.15);
      if (isFighter && activelyFighting) score += 65;
      else if (isCruiser || def.shipClass === 'corvette') score += 40;
    } else if (shotType === 'maneuvers') {
      score += Math.min(115, speedMag * 1.05);
      const bankMag = Math.abs(s.strafeBank ?? 0);
      score += bankMag * 95;
      if (isFighter && activelyFighting) score += 95;
    } else if (shotType === 'sweeping_pan' || shotType === 'tactical_overview') {
      if (opponent) score += 60;
    }

    const hullRatio = s.hull / Math.max(1, s.maxHull);
    if (inCombat && hullRatio < 0.68) {
      score += (0.68 - hullRatio) * 58;
    }

    if (opponent && oppDef) {
      const oppCapital = oppDef.shipClass === 'capital' || Boolean(opponent.isCommandShip);
      const oppCombatBoost = oppCapital
        ? 105
        : oppDef.shipClass === 'cruiser' || oppDef.shipClass === 'base'
          ? 58
          : 28;
      const rangeFactor = oppDist <= 1050 ? 1.0 : Math.max(0.25, 1 - (oppDist - 1050) / 1000);
      score += oppCombatBoost * rangeFactor;
      if (opponent.targetId === s.id || opponent.lastAttackerId === s.id) score += 36;
      if (oppDist <= 950 && (activeCount > 0 || takingFireRecent)) score += 28;
    } else if (s.order === 'attack' || s.order === 'move') {
      if (speedMag > 4) score += 16;
    }

    // Brawl density bonus
    let activeNeighbors = 0;
    for (let j = 0; j < visibleWarships.length; j++) {
      const n = visibleWarships[j];
      if (n.id === s.id) continue;
      const nDef = unitLookup[n.unitId];
      if (!nDef || nDef.shipClass === 'base') continue;
      const dx = n.x - s.x;
      const dy = n.y - s.y;
      if (dx * dx + dy * dy > 880 * 880) continue;
      const nTurrets = getShipTurretActivity(n);
      if (nTurrets.activeCount > 0 || n.timeSinceHit < 3.0) {
        activeNeighbors += nDef.shipClass === 'capital' || n.isCommandShip ? 1.5 : 0.7;
      }
    }
    score += Math.min(90, activeNeighbors * 20);

    const framing = computeShotFraming(
      shotType,
      s,
      def,
      opponent,
      oppDef,
      oppDist,
      orbitDir,
      shotTime,
      view.worldW,
      view.worldH,
      hotTurretAngle,
      hotTurretLocalX,
      hotTurretLocalY,
    );

    engagements.push({
      primaryShip: s,
      primaryDef: def,
      opponentShip: opponent,
      opponentDef: oppDef,
      score,
      inCombat,
      activeTurrets: activeCount,
      supercharging,
      focusX: framing.focusX,
      focusZ: framing.focusZ,
      desiredDistance: framing.desiredDistance,
      desiredPitch: framing.desiredPitch,
      desiredFov: framing.desiredFov,
      baseYaw: framing.baseYaw,
      label: inCombat || opponent ? framing.label : `${formatShipLabel(s, def)} — ${DIRECTOR_SHOT_SHORT_LABEL[shotType]}`,
      speedMag,
      isFighter,
    });
  }

  engagements.sort((a, b) => b.score - a.score || a.primaryShip.id - b.primaryShip.id);
  return engagements;
}

function chooseAutoShotType(
  state: DirectorState,
  engagements: DirectorEngagement[],
  advanceCycle: boolean,
): DirectorShotType {
  if (advanceCycle) {
    state.autoCycleIndex = (state.autoCycleIndex + 1) % AUTO_ROTATION_ORDER.length;
  }
  const planned = AUTO_ROTATION_ORDER[state.autoCycleIndex];
  const anySuper = engagements.some((e) => e.supercharging);
  if (anySuper && advanceCycle && planned !== 'weapons_fire') {
    return 'weapons_fire';
  }
  const anyCombat = engagements.some((e) => e.inCombat);
  if (!anyCombat && (planned === 'weapons_fire' || planned === 'duel')) {
    return 'sweeping_pan';
  }
  return planned;
}

function chooseTransitionKind(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  shotType: DirectorShotType,
): DirectorTransitionKind {
  if (shotType === 'weapons_fire') return 'zoom_push';
  if (shotType === 'sweeping_pan' || shotType === 'tactical_overview') return 'crane_arc';
  const jump = Math.hypot(nextX - prevX, nextZ - prevZ);
  if (jump > 950) return 'whip_pan';
  return 'glide';
}

function pickAlternateEngagement(
  engagements: DirectorEngagement[],
  state: DirectorState,
): DirectorEngagement | null {
  if (engagements.length === 0) return null;

  for (let i = 0; i < engagements.length; i++) {
    const e = engagements[i];
    if (e.primaryShip.id === state.currentPrimaryShipId) continue;
    if (e.primaryShip.id === state.currentOpponentShipId && engagements.length > 2) continue;
    const d = Math.hypot(e.focusX - state.currentFocusX, e.focusZ - state.currentFocusZ);
    if (
      d >= DISTINCT_ENGAGEMENT_DIST &&
      (e.inCombat || e.primaryDef.shipClass === 'capital' || e.primaryShip.isCommandShip)
    ) {
      return e;
    }
  }

  for (let i = 0; i < engagements.length; i++) {
    const e = engagements[i];
    if (e.primaryShip.id === state.currentPrimaryShipId) continue;
    if (e.inCombat) return e;
  }

  for (let i = 0; i < engagements.length; i++) {
    const e = engagements[i];
    if (e.primaryShip.id !== state.currentPrimaryShipId) return e;
  }

  return engagements[0];
}

export interface DirectorStepResult {
  pose: DirectorCameraPose;
  hud: DirectorHudState;
  switched: boolean;
}

/**
 * Advances the cinematic auto-director state by `dt` seconds and returns the
 * smoothly damped close-up camera pose, FOV hint, and HUD readout.
 */
export function stepCinematicDirector(
  state: DirectorState,
  currentPose: DirectorCameraPose,
  view: DirectorSimView,
  dt: number,
  options?: { forceNext?: boolean; unitLookup?: Record<string, UnitDef> },
): DirectorStepResult {
  const safeDt = Math.max(0.001, Math.min(0.15, dt));
  const unitLookup = options?.unitLookup ?? UNITS;
  const forceNext = Boolean(options?.forceNext);

  state.shotTime += safeDt;
  state.transitionElapsed += safeDt;

  const baseShotType: DirectorShotType =
    state.mode === 'auto' ? state.activeShotType : state.mode;
  let engagements = scoreCapitalEngagements(view, state.orbitDir, unitLookup, baseShotType, state.shotTime);

  if (engagements.length === 0) {
    state.currentPrimaryShipId = null;
    state.currentOpponentShipId = null;
    state.lastPrimaryName = '';
    state.lastOpponentName = undefined;
    state.lastFaction = undefined;
    state.lastLabel = 'Scanning Fleet Sectors…';
    state.lastStatus = 'standby';

    const centerX = view.worldW * 0.5;
    const centerZ = view.worldH * 0.5;
    state.orbitDriftRad = normalizeAngle(state.orbitDriftRad + state.orbitDir * DIRECTOR_ORBIT_SPEED_RAD_PER_SEC * safeDt);
    const pose: DirectorCameraPose = {
      targetX: dampScalar(currentPose.targetX, centerX, 1.4, safeDt),
      targetZ: dampScalar(currentPose.targetZ, centerZ, 1.4, safeDt),
      distance: dampScalar(currentPose.distance, 1280, 1.4, safeDt),
      pitch: dampScalar(currentPose.pitch, 0.44, 1.4, safeDt),
      yaw: dampAngle(currentPose.yaw, -0.3 + state.orbitDriftRad, 1.2, safeDt),
      fov: dampScalar(currentPose.fov ?? 52, 52, 1.6, safeDt),
    };
    return {
      pose,
      switched: false,
      hud: {
        active: true,
        mode: state.mode,
        activeShotType: baseShotType,
        shotLabel: DIRECTOR_SHOT_SHORT_LABEL[baseShotType],
        transitionLabel: TRANSITION_LABELS[state.transitionKind],
        primaryShipId: null,
        primaryName: '',
        engagementLabel: state.lastLabel,
        status: 'standby',
      },
    };
  }

  state.dwellElapsed += safeDt;
  const top = engagements[0];
  const current =
    state.currentPrimaryShipId !== null
      ? engagements.find((e) => e.primaryShip.id === state.currentPrimaryShipId) ?? null
      : null;

  let switched = false;
  let chosen: DirectorEngagement;
  let advanceAutoShot = false;

  if (forceNext) {
    if (state.mode === 'auto') {
      advanceAutoShot = true;
      const nextShot = chooseAutoShotType(state, engagements, true);
      state.activeShotType = nextShot;
      engagements = scoreCapitalEngagements(view, state.orbitDir, unitLookup, nextShot, 0);
    }
    chosen = pickAlternateEngagement(engagements, state) ?? engagements[0];
    switched = chosen.primaryShip.id !== state.currentPrimaryShipId || engagements.length === 1 || advanceAutoShot;
  } else if (!current) {
    chosen = top;
    switched = true;
  } else if (state.dwellElapsed < state.minDwellSec) {
    chosen = current;
  } else if (state.dwellElapsed >= state.maxDwellSec) {
    if (state.mode === 'auto') {
      advanceAutoShot = true;
      const nextShot = chooseAutoShotType(state, engagements, true);
      state.activeShotType = nextShot;
      engagements = scoreCapitalEngagements(view, state.orbitDir, unitLookup, nextShot, 0);
    }
    const alt = pickAlternateEngagement(engagements, state);
    if (alt && (alt.primaryShip.id !== current.primaryShip.id || alt.inCombat || advanceAutoShot)) {
      chosen = alt;
      switched = true;
    } else {
      chosen = engagements[0];
      state.dwellElapsed = 0;
      state.orbitDir = state.orbitDir === 1 ? -1 : 1;
    }
  } else {
    // Only allow an early transition inside the 5..10s window when leaving an idle subject for active combat.
    const leavingIdleForCombat = !current.inCombat && top.inCombat && top.primaryShip.id !== current.primaryShip.id;
    if (leavingIdleForCombat) {
      if (state.mode === 'auto' && top.supercharging) {
        state.activeShotType = 'weapons_fire';
        engagements = scoreCapitalEngagements(view, state.orbitDir, unitLookup, 'weapons_fire', 0);
        chosen = engagements[0];
      } else {
        chosen = top;
      }
      switched = true;
    } else {
      chosen = current;
    }
  }

  if (switched) {
    const prevX = state.currentFocusX;
    const prevZ = state.currentFocusZ;
    state.currentPrimaryShipId = chosen.primaryShip.id;
    state.currentOpponentShipId = chosen.opponentShip?.id ?? null;
    state.dwellElapsed = 0;
    state.shotTime = 0;
    state.transitionElapsed = 0;
    state.orbitDir = state.orbitDir === 1 ? -1 : 1;
    const evalShot = state.mode === 'auto' ? state.activeShotType : state.mode;
    const reEval = scoreCapitalEngagements(view, state.orbitDir, unitLookup, evalShot, 0)
      .find((e) => e.primaryShip.id === chosen.primaryShip.id);
    if (reEval) chosen = reEval;
    state.transitionKind = chooseTransitionKind(prevX, prevZ, chosen.focusX, chosen.focusZ, evalShot);
    state.orbitDriftRad = 0;
  } else {
    state.currentOpponentShipId = chosen.opponentShip?.id ?? null;
    const driftSpeed =
      state.activeShotType === 'flagship_hero'
        ? DIRECTOR_ORBIT_SPEED_RAD_PER_SEC * 1.35
        : state.activeShotType === 'chase'
          ? DIRECTOR_ORBIT_SPEED_RAD_PER_SEC * 0.45
          : DIRECTOR_ORBIT_SPEED_RAD_PER_SEC;
    state.orbitDriftRad = clampValue(
      state.orbitDriftRad + state.orbitDir * driftSpeed * safeDt,
      -0.78,
      0.78,
    );
  }

  const effectiveShot = state.mode === 'auto' ? state.activeShotType : state.mode;
  state.currentFocusX = chosen.focusX;
  state.currentFocusZ = chosen.focusZ;
  state.lastPrimaryName = chosen.primaryDef.name;
  state.lastOpponentName = chosen.opponentDef?.name;
  state.lastFaction = chosen.primaryShip.faction;
  state.lastLabel = chosen.label;
  state.lastStatus = chosen.inCombat ? 'combat' : 'approaching';

  // Dynamic transition damping curves: whip pans start fast, zoom pushes tighten quickly, crane arcs lift gently
  const inTransition = state.transitionElapsed < 1.35;
  const posRate =
    state.transitionKind === 'whip_pan' && inTransition
      ? 4.4
      : state.transitionKind === 'zoom_push' && inTransition
        ? 3.6
        : 2.55;
  const distRate =
    state.transitionKind === 'zoom_push' && inTransition
      ? 3.1
      : 2.05;
  const yawRate =
    state.transitionKind === 'whip_pan' && inTransition
      ? 2.8
      : 1.65;
  const craneArcLift =
    state.transitionKind === 'crane_arc' && state.transitionElapsed < 1.4
      ? Math.sin((state.transitionElapsed / 1.4) * Math.PI) * 0.14
      : 0;

  const desiredYaw = normalizeAngle(chosen.baseYaw + state.orbitDriftRad);
  const desiredPitch = clampValue(chosen.desiredPitch + craneArcLift, DIRECTOR_MIN_PITCH, DIRECTOR_MAX_PITCH);

  const pose: DirectorCameraPose = {
    targetX: clampValue(dampScalar(currentPose.targetX, chosen.focusX, posRate, safeDt), 80, Math.max(80, view.worldW - 80)),
    targetZ: clampValue(dampScalar(currentPose.targetZ, chosen.focusZ, posRate, safeDt), 80, Math.max(80, view.worldH - 80)),
    distance: clampValue(dampScalar(currentPose.distance, chosen.desiredDistance, distRate, safeDt), DIRECTOR_MIN_DISTANCE, DIRECTOR_MAX_DISTANCE),
    pitch: clampValue(dampScalar(currentPose.pitch, desiredPitch, 2.0, safeDt), DIRECTOR_MIN_PITCH, DIRECTOR_MAX_PITCH),
    yaw: dampAngle(currentPose.yaw, desiredYaw, yawRate, safeDt),
    fov: clampValue(dampScalar(currentPose.fov ?? 52, chosen.desiredFov, 2.2, safeDt), 36, 68),
  };

  return {
    pose,
    switched,
    hud: {
      active: true,
      mode: state.mode,
      activeShotType: effectiveShot,
      shotLabel: DIRECTOR_SHOT_SHORT_LABEL[effectiveShot],
      transitionLabel: TRANSITION_LABELS[state.transitionKind],
      primaryShipId: chosen.primaryShip.id,
      primaryName: chosen.primaryDef.name,
      opponentName: chosen.opponentDef?.name,
      faction: chosen.primaryShip.faction,
      engagementLabel: chosen.label,
      status: state.lastStatus,
    },
  };
}
