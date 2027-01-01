import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleSimulation } from '../engine/simulation';
import { UNITS } from '../data/units';
import {
  DIRECTOR_MODES,
  createDirectorState,
  dampAngle,
  dampScalar,
  scoreCapitalEngagements,
  stepCinematicDirector,
  type DirectorCameraPose,
} from './cinematicDirector';

test('scoreCapitalEngagements ranks actively dueling capitals above idle capitals and escorts', () => {
  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });

  const idleCap = sim.spawnShip('alpha', 'vanati', 900, 1200, 0)!;
  const activeCap = sim.spawnShip('zanshin', 'vanati', 4200, 3400, 0)!;
  const enemyCap = sim.spawnShip('imperator', 'thanaric', 4850, 3420, Math.PI)!;
  enemyCap.detected = true;

  const activeFrig = sim.spawnShip('falk', 'vanati', 3800, 900, 0)!;
  const enemyFrig = sim.spawnShip('lancer', 'thanaric', 4200, 920, Math.PI)!;
  enemyFrig.detected = true;

  activeCap.targetId = enemyCap.id;
  activeCap.hitFlashTimer = 0.25;
  activeCap.timeSinceHit = 0.1;
  if (activeCap.turrets[0]) activeCap.turrets[0].cooldown = 1.2;

  enemyCap.targetId = activeCap.id;
  enemyCap.timeSinceHit = 0.3;
  if (enemyCap.turrets[0]) enemyCap.turrets[0].cooldown = 1.1;

  activeFrig.targetId = enemyFrig.id;
  if (activeFrig.turrets[0]) activeFrig.turrets[0].cooldown = 0.8;

  const engagements = scoreCapitalEngagements(
    {
      ships: sim.ships,
      worldW: sim.worldW,
      worldH: sim.worldH,
      playerFaction: sim.playerFaction,
      revealAll: false,
      areFactionsHostile: (a, b) => sim.areFactionsHostile(a, b),
    },
    1,
    UNITS,
  );

  assert.ok(engagements.length >= 4);
  const topIds = [engagements[0].primaryShip.id, engagements[1].primaryShip.id];
  assert.ok(
    topIds.includes(activeCap.id) && topIds.includes(enemyCap.id),
    `Expected active capital duel ships (${activeCap.id}, ${enemyCap.id}) at top, got ${topIds.join(', ')}`,
  );

  const idleRank = engagements.findIndex((e) => e.primaryShip.id === idleCap.id);
  const frigRank = engagements.findIndex((e) => e.primaryShip.id === activeFrig.id);
  assert.ok(idleRank > 1, 'Idle capital should rank below actively dueling capitals');
  assert.ok(frigRank > 1, 'Cruiser/frigate skirmish should rank below actively dueling capitals');
  assert.equal(engagements[0].inCombat, true);
});

test('stepCinematicDirector glides smoothly toward close target pose and rotates auto shot modes', () => {
  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });

  const capA = sim.spawnShip('zanshin', 'vanati', 2600, 1800, 0)!;
  const capE1 = sim.spawnShip('imperator', 'thanaric', 3150, 1850, Math.PI)!;
  capE1.detected = true;
  capA.targetId = capE1.id;
  if (capA.turrets[0]) capA.turrets[0].cooldown = 1.0;
  if (capA.turrets[1]) capA.turrets[1].cooldown = 1.0;

  const state = createDirectorState(1000, 1000, 'auto');
  let pose: DirectorCameraPose = {
    targetX: 1000,
    targetZ: 1000,
    distance: 2200,
    pitch: 0.9,
    yaw: -0.3,
    fov: 52,
  };

  const view = {
    ships: sim.ships,
    worldW: sim.worldW,
    worldH: sim.worldH,
    playerFaction: sim.playerFaction,
    revealAll: true,
    areFactionsHostile: (a: typeof sim.playerFaction, b: typeof sim.playerFaction) => sim.areFactionsHostile(a, b),
  };

  const step1 = stepCinematicDirector(state, pose, view, 0.05);
  assert.equal(step1.switched, true);
  assert.equal(step1.hud.primaryShipId, capA.id);
  assert.equal(step1.hud.activeShotType, 'duel');
  assert.ok(step1.pose.targetX > 1000 && step1.pose.targetX < 2500, 'Camera should glide rather than snap');
  assert.ok(Number.isFinite(step1.pose.yaw) && Number.isFinite(step1.pose.pitch) && Number.isFinite(step1.pose.distance));

  pose = step1.pose;
  for (let i = 0; i < 40; i++) {
    const res = stepCinematicDirector(state, pose, view, 0.05);
    pose = res.pose;
  }
  const duelMidX = capA.x * 0.62 + capE1.x * 0.38;
  assert.ok(Math.abs(pose.targetX - duelMidX) < 180, `Expected smooth convergence near ${duelMidX}, got ${pose.targetX}`);
  assert.ok(pose.distance < 800, `Expected close cinematic duel distance < 800, got ${pose.distance}`);

  const capB = sim.spawnShip('alpha', 'vanati', 5800, 3900, 0)!;
  const capE2 = sim.spawnShip('aurelius', 'thanaric', 6300, 3900, Math.PI)!;
  capE2.detected = true;
  capB.targetId = capE2.id;
  capB.hitFlashTimer = 0.25;
  if (capB.turrets[0]) capB.turrets[0].cooldown = 1.5;

  state.dwellElapsed = 2.0;
  const held = stepCinematicDirector(state, pose, view, 0.05);
  assert.equal(held.switched, false);
  assert.equal(held.hud.primaryShipId, capA.id);

  // After maxDwellSec expires, auto mode rotates shot type and glides cleanly
  state.dwellElapsed = state.maxDwellSec + 0.1;
  const switchedRes = stepCinematicDirector(state, pose, view, 0.05);
  assert.equal(switchedRes.switched, true);
  assert.notEqual(switchedRes.hud.activeShotType, 'duel', 'Auto mode should rotate to a fresh shot type');
  assert.ok(
    switchedRes.hud.primaryShipId === capB.id || switchedRes.hud.primaryShipId === capE2.id,
    'Expected director to transition to southern capital engagement after dwell window',
  );
});

test('all director modes produce valid close-in poses and weapon zoom frames closer than overview', () => {
  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });

  const cap = sim.spawnShip('zanshin', 'vanati', 3000, 2200, 0)!;
  cap.isCommandShip = true;
  cap.vx = 42;
  const enemy = sim.spawnShip('imperator', 'thanaric', 3600, 2250, Math.PI)!;
  enemy.detected = true;
  cap.targetId = enemy.id;
  if (cap.turrets[0]) {
    cap.turrets[0].cooldown = 1.4;
    cap.turrets[0].chargeTimer = 0.5;
  }

  const view = {
    ships: sim.ships,
    worldW: sim.worldW,
    worldH: sim.worldH,
    playerFaction: sim.playerFaction,
    revealAll: true,
    areFactionsHostile: (a: typeof sim.playerFaction, b: typeof sim.playerFaction) => sim.areFactionsHostile(a, b),
  };

  const finalDistances: Record<string, number> = {};
  for (const modeOpt of DIRECTOR_MODES) {
    const state = createDirectorState(3000, 2200, modeOpt.id);
    let pose: DirectorCameraPose = {
      targetX: 3000,
      targetZ: 2200,
      distance: 600,
      pitch: 0.3,
      yaw: 0,
      fov: 52,
    };
    for (let i = 0; i < 60; i++) {
      const res = stepCinematicDirector(state, pose, view, 0.05);
      pose = res.pose;
      assert.ok(Number.isFinite(pose.targetX) && Number.isFinite(pose.targetZ));
      assert.ok(Number.isFinite(pose.distance) && pose.distance >= 115);
      assert.ok(Number.isFinite(pose.pitch) && pose.pitch >= 0.10);
      assert.ok(Number.isFinite(pose.fov ?? 52));
    }
    finalDistances[modeOpt.id] = pose.distance;
  }

  assert.ok(
    finalDistances.weapons_fire < finalDistances.tactical_overview,
    `Expected weapons_fire (${finalDistances.weapons_fire}) closer than tactical_overview (${finalDistances.tactical_overview})`,
  );
  assert.ok(
    finalDistances.weapons_fire < 500,
    `Expected weapons_fire ultra-close < 500, got ${finalDistances.weapons_fire}`,
  );
  assert.ok(
    finalDistances.chase < 500,
    `Expected chase cam close < 500, got ${finalDistances.chase}`,
  );
  assert.ok(
    finalDistances.flagship_hero < 500,
    `Expected flagship hero close < 500, got ${finalDistances.flagship_hero}`,
  );
});

test('dampAngle wraps cleanly across PI/-PI boundary without spin reversals', () => {
  const res = dampAngle(Math.PI - 0.05, -Math.PI + 0.05, 4.0, 0.05);
  assert.ok(Math.abs(Math.abs(res) - Math.PI) < 0.12, `Expected angle near ±PI, got ${res}`);
  assert.equal(dampScalar(100, 200, 0, 0.05), 100);
});
