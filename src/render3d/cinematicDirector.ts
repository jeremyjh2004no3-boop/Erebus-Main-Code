import type { FactionId, UnitDef } from '../data/types';
import { UNITS } from '../data/units';
import { getAdmiralProfile } from '../engine/admirals';
import { normalizeAngle } from '../engine/movement';
import type { ShipEntity } from '../engine/simulation';

export interface DirectorHudState {
  active: boolean;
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
  focusX: number;
  focusZ: number;
  desiredDistance: number;
  desiredPitch: number;
  baseYaw: number;
  label: string;
}

export interface DirectorState {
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

export const DIRECTOR_MIN_DWELL_SEC = 4.5;
export const DIRECTOR_MAX_DWELL_SEC = 9.5;
export const DIRECTOR_ORBIT_SPEED_RAD_PER_SEC = 0.052;
const DISTINCT_ENGAGEMENT_DIST = 620;

export function createDirectorState(initialX = 4200, initialZ = 2500): DirectorState {
  return {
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
} {
  const total = ship.turrets.length;
  if (total === 0) return { activeCount: 0, fireRatio: 0, supercharging: false };
  const hasTarget = ship.targetId !== null;
  let activeCount = 0;
  let supercharging = false;
  for (let i = 0; i < total; i++) {
    const t = ship.turrets[i];
    if (t.recoil > 0.03 || t.burstRemaining > 0 || t.chargeTimer > 0 || (hasTarget && t.cooldown > 0.42)) {
      activeCount++;
    }
    if (t.chargeTimer > 0) supercharging = true;
  }
  return { activeCount, fireRatio: activeCount / total, supercharging };
}

function pickOpponentForShip(
  ship: ShipEntity,
  visibleWarships: ShipEntity[],
  view: DirectorSimView,
  unitLookup: Record<string, UnitDef>,
): { opponent: ShipEntity | null; dist: number } {
  const byId = new Map<number, ShipEntity>();
  for (let i = 0; i < visibleWarships.length; i++) {
    byId.set(visibleWarships[i].id, visibleWarships[i]);
  }

  const priorityIds = [ship.targetId, ship.orderTargetId, ship.lastAttackerId];
  for (let i = 0; i < priorityIds.length; i++) {
    const pid = priorityIds[i];
    if (pid == null) continue;
    const cand = byId.get(pid);
    if (!cand || cand.dyingTimer > 0) continue;
    if (!defaultHostile(ship.faction, cand.faction, view)) continue;
    const cDef = unitLookup[cand.unitId];
    if (!cDef || cDef.isStarfighter) continue;
    const d = Math.hypot(cand.x - ship.x, cand.y - ship.y);
    if (d <= 2100) return { opponent: cand, dist: d };
  }

  let bestOpp: ShipEntity | null = null;
  let bestScore = -Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < visibleWarships.length; i++) {
    const other = visibleWarships[i];
    if (other.id === ship.id || other.dyingTimer > 0) continue;
    if (!defaultHostile(ship.faction, other.faction, view)) continue;
    const oDef = unitLookup[other.unitId];
    if (!oDef || oDef.isStarfighter) continue;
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

/**
 * Evaluates all visible warships and returns ranked capital-ship-focused combat engagements.
 * Actively firing / hit capitals duel-paired with hostile capitals rank highest;
 * cruisers in combat and advancing capital vanguards serve as natural fallbacks.
 */
export function scoreCapitalEngagements(
  view: DirectorSimView,
  orbitDir: 1 | -1 = 1,
  unitLookup: Record<string, UnitDef> = UNITS,
): DirectorEngagement[] {
  const visibleWarships: ShipEntity[] = [];
  for (let i = 0; i < view.ships.length; i++) {
    const s = view.ships[i];
    if (s.dyingTimer > 0) continue;
    const def = unitLookup[s.unitId];
    if (!def || def.isStarfighter || def.shipClass === 'structure') continue;
    if (!defaultVisible(s, view)) continue;
    visibleWarships.push(s);
  }

  if (visibleWarships.length === 0) return [];

  const engagements: DirectorEngagement[] = [];

  for (let i = 0; i < visibleWarships.length; i++) {
    const s = visibleWarships[i];
    const def = unitLookup[s.unitId];
    if (!def) continue;

    // Exclude static bases unless actively taking fire or firing, and prefer capitals/command/cruisers
    const isCapitalOrCmd = def.shipClass === 'capital' || Boolean(s.isCommandShip);
    const isCruiser = def.shipClass === 'cruiser';

    const { activeCount, fireRatio, supercharging } = getShipTurretActivity(s);
    const takingFireRecent = s.hitFlashTimer > 0 || s.timeSinceHit < 3.2;
    const hitIntensity =
      s.hitFlashTimer > 0
        ? 1.0
        : s.timeSinceHit < 3.2
          ? Math.max(0, 1 - s.timeSinceHit / 3.2)
          : 0;

    const { opponent, dist: oppDist } = pickOpponentForShip(s, visibleWarships, view, unitLookup);
    const oppDef = opponent ? unitLookup[opponent.unitId] ?? null : null;

    const nearCombatRange = opponent !== null && oppDist <= 1580;
    const activelyFighting = activeCount > 0 || takingFireRecent;
    const inCombat = activelyFighting || (nearCombatRange && s.order === 'attack');

    // Base ship class hierarchy: capitals strongly preferred
    let score = isCapitalOrCmd
      ? 145
      : isCruiser
        ? 52
        : def.shipClass === 'base'
          ? (inCombat ? 42 : 6)
          : 14;

    if (s.isCommandShip) score += 48;
    if (s.faction === view.playerFaction) score += 6;

    // Direct combat activity weight (heavily favors ships actually firing/taking fire over passive targets)
    if (activelyFighting) {
      score += 48;
    }
    if (activeCount > 0) {
      score += 36 + fireRatio * 95 + (supercharging ? 55 : 0);
    }
    if (hitIntensity > 0) {
      score += 32 + hitIntensity * 62;
    }

    // Hull tension (damaged capital under fire makes dramatic viewing)
    const hullRatio = s.hull / Math.max(1, s.maxHull);
    if (inCombat && hullRatio < 0.68) {
      score += (0.68 - hullRatio) * 58;
    }

    // Opponent quality & proximity
    if (opponent && oppDef) {
      const oppCapital = oppDef.shipClass === 'capital' || Boolean(opponent.isCommandShip);
      const oppCombatBoost = oppCapital
        ? 105
        : oppDef.shipClass === 'cruiser' || oppDef.shipClass === 'base'
          ? 58
          : 24;
      const rangeFactor = oppDist <= 1050 ? 1.0 : Math.max(0.25, 1 - (oppDist - 1050) / 1000);
      score += oppCombatBoost * rangeFactor;

      if (opponent.targetId === s.id || opponent.lastAttackerId === s.id) {
        score += 36;
      }
      if (oppDist <= 950 && (activeCount > 0 || takingFireRecent)) {
        score += 28;
      }
    } else if (s.order === 'attack' || s.order === 'move') {
      // Slightly prefer capitals actively pushing into the arena
      const speedMag = Math.hypot(s.vx, s.vy);
      if (speedMag > 4) score += 16;
    }

    // Multi-capital / fleet brawl density near this ship
    let activeNeighbors = 0;
    for (let j = 0; j < visibleWarships.length; j++) {
      if (j === i) continue;
      const n = visibleWarships[j];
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

    // Compute flattering 3/4 broadside framing
    const shipLen = Math.max(70, def.length);
    const primAdm = s.isCommandShip && s.admiralId ? getAdmiralProfile(s.admiralId) : null;
    const primDisplay = primAdm ? `${primAdm.name} (${def.name})` : def.name;
    const oppAdm = opponent && opponent.isCommandShip && opponent.admiralId ? getAdmiralProfile(opponent.admiralId) : null;
    const oppDisplay = oppDef ? (oppAdm ? `${oppAdm.name} (${oppDef.name})` : oppDef.name) : '';

    let focusX = s.x;
    let focusZ = s.y;
    let desiredDistance: number;
    let desiredPitch: number;
    let baseYaw: number;
    let label: string;

    if (opponent && oppDef && oppDist <= 1650) {
      // Blend toward duel gap so both broadsides & tracer volleys are visible in shot
      focusX = s.x * 0.62 + opponent.x * 0.38;
      focusZ = s.y * 0.62 + opponent.y * 0.38;
      desiredDistance = clampValue(oppDist * 0.68 + shipLen * 2.9, 580, 1780);
      desiredPitch = clampValue(0.37 + (desiredDistance - 600) / 5200, 0.36, 0.54);
      const axisYaw = Math.atan2(opponent.x - s.x, opponent.y - s.y);
      baseYaw = normalizeAngle(axisYaw + orbitDir * 1.12);
      label = `${primDisplay} vs ${oppDisplay}`;
    } else {
      // Forward 3/4 bow-quarter view for advancing capital formations
      focusX = s.x + Math.cos(s.angle) * shipLen * 0.6;
      focusZ = s.y + Math.sin(s.angle) * shipLen * 0.6;
      desiredDistance = clampValue(shipLen * 4.5, 620, 1340);
      desiredPitch = 0.44;
      const bowBackYaw = Math.atan2(-Math.cos(s.angle), -Math.sin(s.angle));
      baseYaw = normalizeAngle(bowBackYaw + orbitDir * 0.78);
      label = inCombat ? `${primDisplay} — Heavy Engagement` : `${primDisplay} — Fleet Vanguard`;
    }

    focusX = clampValue(focusX, 80, Math.max(80, view.worldW - 80));
    focusZ = clampValue(focusZ, 80, Math.max(80, view.worldH - 80));

    engagements.push({
      primaryShip: s,
      primaryDef: def,
      opponentShip: opponent,
      opponentDef: oppDef,
      score,
      inCombat,
      focusX,
      focusZ,
      desiredDistance,
      desiredPitch,
      baseYaw,
      label,
    });
  }

  engagements.sort((a, b) => b.score - a.score || a.primaryShip.id - b.primaryShip.id);
  return engagements;
}

function pickAlternateEngagement(
  engagements: DirectorEngagement[],
  state: DirectorState,
): DirectorEngagement | null {
  if (engagements.length === 0) return null;

  // Prefer a distinctly separated capital engagement that isn't simply flipping the exact same duel pair
  for (let i = 0; i < engagements.length; i++) {
    const e = engagements[i];
    if (e.primaryShip.id === state.currentPrimaryShipId) continue;
    if (e.primaryShip.id === state.currentOpponentShipId && engagements.length > 2) continue;
    const d = Math.hypot(e.focusX - state.currentFocusX, e.focusZ - state.currentFocusZ);
    if (d >= DISTINCT_ENGAGEMENT_DIST && (e.inCombat || e.primaryDef.shipClass === 'capital' || e.primaryShip.isCommandShip)) {
      return e;
    }
  }

  // Fallback: any other distinct primary ship (preferring active combat)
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
 * smoothly damped camera pose + HUD readout.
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

  const engagements = scoreCapitalEngagements(view, state.orbitDir, unitLookup);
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
      distance: dampScalar(currentPose.distance, 1950, 1.4, safeDt),
      pitch: dampScalar(currentPose.pitch, 0.52, 1.4, safeDt),
      yaw: dampAngle(currentPose.yaw, -0.3 + state.orbitDriftRad, 1.2, safeDt),
    };
    return {
      pose,
      switched: false,
      hud: {
        active: true,
        primaryShipId: null,
        primaryName: '',
        engagementLabel: state.lastLabel,
        status: 'standby',
      },
    };
  }

  state.dwellElapsed += safeDt;
  const top = engagements[0];
  let current =
    state.currentPrimaryShipId !== null
      ? engagements.find((e) => e.primaryShip.id === state.currentPrimaryShipId) ?? null
      : null;

  let switched = false;
  let chosen: DirectorEngagement;

  if (forceNext) {
    chosen = pickAlternateEngagement(engagements, state) ?? top;
    switched = chosen.primaryShip.id !== state.currentPrimaryShipId || engagements.length === 1;
  } else if (!current) {
    // Previous tracked capital was destroyed or initial lock
    chosen = top;
    switched = true;
  } else if (state.dwellElapsed < state.minDwellSec) {
    // Hold focus cleanly across brief firing lulls so the camera never thrashes
    chosen = current;
  } else if (state.dwellElapsed >= state.maxDwellSec) {
    // Dwell cadence finished: glide smoothly to the hottest alternate engagement
    const alt = pickAlternateEngagement(engagements, state);
    if (alt && (alt.primaryShip.id !== current.primaryShip.id || alt.inCombat)) {
      chosen = alt;
      switched = true;
    } else {
      chosen = current;
      state.dwellElapsed = 0;
      state.orbitDir = state.orbitDir === 1 ? -1 : 1;
    }
  } else {
    // Mid-dwell: interrupt early only if current ship went totally idle AND a fierce capital clash erupted elsewhere
    const significantlyBetter =
      top.primaryShip.id !== current.primaryShip.id &&
      top.inCombat &&
      (!current.inCombat ? top.score > current.score + 45 : top.score > current.score * 1.48 + 75);
    if (significantlyBetter) {
      chosen = top;
      switched = true;
    } else {
      chosen = current;
    }
  }

  if (switched) {
    state.currentPrimaryShipId = chosen.primaryShip.id;
    state.currentOpponentShipId = chosen.opponentShip?.id ?? null;
    state.dwellElapsed = 0;
    state.orbitDir = state.orbitDir === 1 ? -1 : 1;
    // Re-evaluate framing yaw with the newly flipped orbit side
    const reEval = scoreCapitalEngagements(view, state.orbitDir, unitLookup)
      .find((e) => e.primaryShip.id === chosen.primaryShip.id);
    if (reEval) chosen = reEval;
    state.orbitDriftRad = 0;
  } else {
    state.currentOpponentShipId = chosen.opponentShip?.id ?? null;
    state.orbitDriftRad = clampValue(
      state.orbitDriftRad + state.orbitDir * DIRECTOR_ORBIT_SPEED_RAD_PER_SEC * safeDt,
      -0.65,
      0.65,
    );
  }

  state.currentFocusX = chosen.focusX;
  state.currentFocusZ = chosen.focusZ;
  state.lastPrimaryName = chosen.primaryDef.name;
  state.lastOpponentName = chosen.opponentDef?.name;
  state.lastFaction = chosen.primaryShip.faction;
  state.lastLabel = chosen.label;
  state.lastStatus = chosen.inCombat ? 'combat' : 'approaching';

  const desiredYaw = normalizeAngle(chosen.baseYaw + state.orbitDriftRad);

  const pose: DirectorCameraPose = {
    targetX: clampValue(dampScalar(currentPose.targetX, chosen.focusX, 2.35, safeDt), 80, Math.max(80, view.worldW - 80)),
    targetZ: clampValue(dampScalar(currentPose.targetZ, chosen.focusZ, 2.35, safeDt), 80, Math.max(80, view.worldH - 80)),
    distance: clampValue(dampScalar(currentPose.distance, chosen.desiredDistance, 1.85, safeDt), 260, 8200),
    pitch: clampValue(dampScalar(currentPose.pitch, chosen.desiredPitch, 1.9, safeDt), 0.28, 1.48),
    yaw: dampAngle(currentPose.yaw, desiredYaw, 1.45, safeDt),
  };

  return {
    pose,
    switched,
    hud: {
      active: true,
      primaryShipId: chosen.primaryShip.id,
      primaryName: chosen.primaryDef.name,
      opponentName: chosen.opponentDef?.name,
      faction: chosen.primaryShip.faction,
      engagementLabel: chosen.label,
      status: state.lastStatus,
    },
  };
}
