import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStarfighterStrafeRun, normalizeAngle } from './movement';
import { BattleSimulation } from './simulation';
import { BATTLE_CONFIG } from '../data/battleConfig';
import { UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';

test('computeStarfighterStrafeRun transitions inbound -> extend on breakoff and back to inbound after extending', () => {
  const effRange = WEAPONS.piercer_dual_autocannon.range * BATTLE_CONFIG.starfighter.rangeMult;
  const targetRadius = UNITS.imperator.radius;

  // 1. Far away on inbound: steers toward target hull with slight chord offset
  const inbound = computeStarfighterStrafeRun({
    shipId: 10,
    shipX: 2450,
    shipY: 2000,
    shipHeading: 0,
    targetX: 3000,
    targetY: 2000,
    targetVx: 0,
    targetVy: 0,
    targetRadius,
    effectiveRange: effRange,
    isBomber: false,
    phase: 'inbound',
    timer: 1.0,
    side: 1,
    breakAngle: 0,
    dt: 1 / 60,
    breakoffClearance: BATTLE_CONFIG.starfighter.breakoffClearance,
    bomberBreakoffClearance: BATTLE_CONFIG.starfighter.bomberBreakoffClearance,
    extendMargin: BATTLE_CONFIG.starfighter.extendMargin,
    bomberExtendMargin: BATTLE_CONFIG.starfighter.bomberExtendMargin,
    maxExtendSec: BATTLE_CONFIG.starfighter.maxExtendSec,
    worldW: 6800,
    worldH: 4400,
  });
  assert.equal(inbound.phase, 'inbound');
  assert.ok(inbound.targetX > 2900, 'Inbound pass must dive toward target');

  // 2. Reaching breakoff clearance triggers diagonal extend pass instead of orbiting above target
  const breakoff = computeStarfighterStrafeRun({
    shipId: 10,
    shipX: 2740,
    shipY: 2000,
    shipHeading: 0,
    targetX: 3000,
    targetY: 2000,
    targetVx: 0,
    targetVy: 0,
    targetRadius,
    effectiveRange: effRange,
    isBomber: false,
    phase: 'inbound',
    timer: 2.0,
    side: 1,
    breakAngle: 0,
    dt: 1 / 60,
    breakoffClearance: BATTLE_CONFIG.starfighter.breakoffClearance,
    bomberBreakoffClearance: BATTLE_CONFIG.starfighter.bomberBreakoffClearance,
    extendMargin: BATTLE_CONFIG.starfighter.extendMargin,
    bomberExtendMargin: BATTLE_CONFIG.starfighter.bomberExtendMargin,
    maxExtendSec: BATTLE_CONFIG.starfighter.maxExtendSec,
    worldW: 6800,
    worldH: 4400,
  });
  assert.equal(breakoff.phase, 'extend');
  assert.ok(Math.abs(normalizeAngle(breakoff.breakAngle)) > 0.45, 'Break angle must peel diagonally past hull');
  assert.ok(Math.abs(normalizeAngle(breakoff.breakAngle)) < 1.1, 'Breakoff must overshoot forward rather than reversing sharply');

  // 3. Clearing past extend distance flips back to inbound on the opposite side
  const turnBack = computeStarfighterStrafeRun({
    shipId: 10,
    shipX: 3490,
    shipY: 2300,
    shipHeading: breakoff.breakAngle,
    targetX: 3000,
    targetY: 2000,
    targetVx: 0,
    targetVy: 0,
    targetRadius,
    effectiveRange: effRange,
    isBomber: false,
    phase: 'extend',
    timer: 2.2,
    side: 1,
    breakAngle: breakoff.breakAngle,
    dt: 1 / 60,
    breakoffClearance: BATTLE_CONFIG.starfighter.breakoffClearance,
    bomberBreakoffClearance: BATTLE_CONFIG.starfighter.bomberBreakoffClearance,
    extendMargin: BATTLE_CONFIG.starfighter.extendMargin,
    bomberExtendMargin: BATTLE_CONFIG.starfighter.bomberExtendMargin,
    maxExtendSec: BATTLE_CONFIG.starfighter.maxExtendSec,
    worldW: 6800,
    worldH: 4400,
  });
  assert.equal(turnBack.phase, 'inbound');
  assert.equal(turnBack.side, -1, 'Should flip strafe side after completing extend pass');
});

test('starfighters execute continuous high-speed gun runs without stopping or tight-orbiting above targets', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
  });
  sim.revealAll = true;
  sim.ships.length = 0;

  const fighter = sim.spawnShip('piercer', 'thanaric', 2350, 2000, 0);
  const capital = sim.spawnShip('sovereign', 'vanati', 3000, 2000, Math.PI);
  assert.ok(fighter && capital);
  capital.order = 'defend';
  capital.orderX = capital.x;
  capital.orderY = capital.y;
  capital.speed = 0;
  capital.turrets.length = 0;
  fighter.order = 'attack';
  fighter.orderTargetId = capital.id;

  let minSpeedAfterAccel = Infinity;
  let minDist = Infinity;
  let maxDistAfterFirstPass = 0;
  let sawInbound = false;
  let sawExtend = false;
  let phaseTransitions = 0;
  let lastPhase: string | undefined = fighter.strafePhase ?? 'inbound';
  let shotsFired = 0;
  let prevOrdnance = fighter.ordnance;

  // Simulate 16 seconds (enough for multiple complete gun runs)
  for (let i = 0; i < 960; i++) {
    sim.step(1 / 60);
    const d = Math.hypot(fighter.x - capital.x, fighter.y - capital.y);
    if (i > 90) {
      if (fighter.speed < minSpeedAfterAccel) minSpeedAfterAccel = fighter.speed;
    }
    if (d < minDist) minDist = d;
    if (sawExtend && d > maxDistAfterFirstPass) maxDistAfterFirstPass = d;

    const phase = fighter.strafePhase ?? 'inbound';
    if (phase === 'inbound') sawInbound = true;
    if (phase === 'extend') sawExtend = true;
    if (phase !== lastPhase) {
      phaseTransitions++;
      lastPhase = phase;
    }
    if (fighter.ordnance < prevOrdnance) {
      shotsFired += prevOrdnance - fighter.ordnance;
      prevOrdnance = fighter.ordnance;
    }
  }

  assert.ok(sawInbound && sawExtend, 'Fighter must alternate inbound gun runs and extend passes');
  assert.ok(phaseTransitions >= 3, `Expected repeated strafing cycles in 16s, got ${phaseTransitions} transitions`);
  assert.ok(
    minSpeedAfterAccel >= UNITS.piercer.speed * 0.72,
    `Fighter must never stop/hover! minSpeed=${minSpeedAfterAccel.toFixed(1)}, max=${UNITS.piercer.speed}`
  );
  assert.ok(
    maxDistAfterFirstPass > UNITS.sovereign.radius + 250,
    `Fighter must extend cleanly away from target between passes, maxDistAfterFirstPass=${maxDistAfterFirstPass.toFixed(1)}`
  );
  assert.ok(minDist > 85, `Fighter must not dive into hull center; minDist=${minDist.toFixed(1)}`);
  assert.ok(shotsFired >= 18, `Expected aggressive high-ROF strafing fire across passes, got ${shotsFired} bursts`);
  assert.equal(WEAPONS.torpedo_heavy.cooldown, 4.8, 'Warship weapon cooldown must remain isolated');
});
