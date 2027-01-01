import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleSimulation } from './simulation';
import { UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import { resolveUnitTacticalDecal } from '../data/shipClassDecals';

function createTestSim(
  playerFaction: 'thanaric' | 'vanati' | 'xyntaria' | 'dronos',
  enemyFaction: 'thanaric' | 'vanati' | 'xyntaria' | 'dronos',
): BattleSimulation {
  return new BattleSimulation({
    playerFaction,
    enemyFaction,
    difficulty: 'normal',
  });
}

function measureTravelDistance(speedMultiplier: number): number {
  const sim = createTestSim('vanati', 'thanaric');
  const ship = sim.spawnShip('halcyon', 'vanati', 1500, 2500, 0)!;
  const startX = ship.x;
  const startY = ship.y;
  // Give a clean long-range move order directly East at cruising speed
  ship.order = 'move';
  ship.orderX = startX + 3200;
  ship.orderY = startY;
  ship.angle = 0;
  ship.speed = UNITS[ship.unitId].speed;
  ship.vx = ship.speed;
  ship.vy = 0;

  sim.speed = speedMultiplier;
  // Simulate 20fps low-framerate steps (rawDt = 0.05s) for 10 rendered frames
  for (let i = 0; i < 10; i++) {
    sim.step(0.05);
  }
  return Math.hypot(ship.x - startX, ship.y - startY);
}

test('high battle speeds (2x, 4x, 8x, 16x) scale ship movement distance accurately even at 20fps', () => {
  const d1 = measureTravelDistance(1);
  const d2 = measureTravelDistance(2);
  const d4 = measureTravelDistance(4);
  const d8 = measureTravelDistance(8);
  const d16 = measureTravelDistance(16);

  assert.ok(d1 > 10, `expected non-trivial 1x movement, got ${d1}`);
  assert.ok(d2 / d1 > 1.85 && d2 / d1 < 2.15, `expected ~2x ratio, got ${(d2 / d1).toFixed(2)}`);
  assert.ok(d4 / d1 > 3.7 && d4 / d1 < 4.3, `expected ~4x ratio, got ${(d4 / d1).toFixed(2)}`);
  assert.ok(d8 / d1 > 7.4 && d8 / d1 < 8.6, `expected ~8x ratio, got ${(d8 / d1).toFixed(2)}`);
  assert.ok(d16 / d1 > 14.5 && d16 / d1 < 17.5, `expected ~16x ratio, got ${(d16 / d1).toFixed(2)}`);
});

test('ships no longer compute Crossing the T or expose broadside fire-arc restrictions', () => {
  const sim = createTestSim('thanaric', 'vanati');
  assert.equal('crossingTActive' in sim, false);
  const voran = sim.spawnShip('voran', 'thanaric', 2000, 2000, 0)!;
  const meridian = sim.spawnShip('meridian', 'vanati', 2700, 2000, Math.PI)!;
  for (const s of sim.ships) {
    assert.equal('crossingTStatus' in s, false);
  }
  voran.targetId = meridian.id;
  for (const t of voran.turrets) t.cooldown = 0;
  sim.revealAll = true;
  sim.step(0.05);
  assert.ok(sim.projectiles.length > 0 || sim.beams.length > 0, 'turreted warship should open fire directly on target');
});

test('four faction top-dog flagships have distinct Apex roles and hierarchy', () => {
  const voran = UNITS.voran;
  const flux = UNITS.flux_leviathan;
  const nexus = UNITS.nexus_sovereign;
  const meridian = UNITS.meridian;
  const monolith = UNITS.drn_30_monolith;

  // 1. Flux Leviathan strictly outclasses Nexus Sovereign
  assert.ok(flux.cost > nexus.cost, 'flux_leviathan cost > nexus_sovereign');
  assert.ok(flux.fleetSupply > nexus.fleetSupply, 'flux_leviathan supply > nexus_sovereign');
  assert.ok(flux.length > nexus.length, 'flux_leviathan length > nexus_sovereign');
  assert.ok(flux.maxShield > nexus.maxShield, 'flux_leviathan shield > nexus_sovereign');
  assert.ok(flux.maxArmor > nexus.maxArmor, 'flux_leviathan armor > nexus_sovereign');
  assert.ok(flux.maxHull > nexus.maxHull, 'flux_leviathan hull > nexus_sovereign');
  assert.ok(flux.threatRating > nexus.threatRating, 'flux_leviathan threatRating > nexus_sovereign');
  assert.ok(
    WEAPONS.flux_leviathan_cannon.damage > WEAPONS.nexus_super_lance.damage,
    'flux_leviathan supercannon hits harder than nexus_sovereign',
  );
  assert.ok(flux.abilities.some((a) => a.id === 'supercannon'));
  assert.equal(resolveUnitTacticalDecal(flux), 'flg', 'flux_leviathan must carry flagship tag');
  assert.equal(resolveUnitTacticalDecal(nexus), 'dn', 'nexus_sovereign must carry dreadnought tag');

  // 2. Meridian is a battleship-carrier hybrid with BOTH abilities and fighter+bomber hangars
  assert.ok(meridian.hangars.length >= 2, 'meridian carries multiple squadrons');
  assert.ok(meridian.hangars.some((h) => UNITS[h.unitId].shipClass === 'bomber'), 'meridian carries bombers');
  assert.ok(meridian.abilities.some((a) => a.id === 'supercannon'), 'meridian has battleship supercannon');
  assert.ok(meridian.abilities.some((a) => a.id === 'command_aura'), 'meridian has battleship command aura');
  assert.ok(meridian.abilities.some((a) => a.id === 'hangar_coord'), 'meridian has carrier wing coordination');

  // 3. Monolith has active self_repair ability
  assert.ok(monolith.abilities.some((a) => a.id === 'self_repair'), 'monolith has self_repair');
  assert.ok(monolith.abilities.some((a) => a.id === 'supercannon'), 'monolith retains supercannon');

  // 4. Voran is Thanaric's literal monster top dog
  assert.ok(voran.threatRating > flux.threatRating, 'voran has highest threatRating');
  assert.ok(voran.maxArmor > monolith.maxArmor, 'voran has highest armor');
  assert.ok(voran.maxHull > monolith.maxHull, 'voran has highest hull');
  assert.ok(voran.abilities.some((a) => a.id === 'supercannon'));
  assert.ok(voran.abilities.some((a) => a.id === 'command_aura'));
  assert.ok(voran.abilities.some((a) => a.id === 'shock_drive'));
  assert.ok(WEAPONS.voran_extinction_lance.damage > WEAPONS.thanaric_supercannon.damage);
});

test('DRN-30 Monolith actively repairs armor, hull, and damaged subsystems in battle', () => {
  const sim = createTestSim('dronos', 'vanati');
  const monolith = sim.spawnShip('drn_30_monolith', 'dronos', 2000, 2000, 0)!;
  sim.spawnShip('swift', 'vanati', 7500, 4500, Math.PI);

  monolith.hull = monolith.maxHull * 0.5;
  monolith.armor = monolith.maxArmor * 0.4;
  monolith.subsystemEngine = 45;
  monolith.subsystemWeapon = 50;

  const startHull = monolith.hull;
  const startArmor = monolith.armor;
  for (let i = 0; i < 60; i++) {
    sim.step(0.05); // 3.0 seconds total
  }
  assert.ok(monolith.hull > startHull + 80, `expected hull repair, ${startHull} -> ${monolith.hull}`);
  assert.ok(monolith.armor > startArmor + 100, `expected armor repair, ${startArmor} -> ${monolith.armor}`);
  assert.ok(monolith.subsystemEngine > 45, 'expected engine subsystem repair');
  assert.ok(monolith.subsystemWeapon > 50, 'expected weapon subsystem repair');
});
