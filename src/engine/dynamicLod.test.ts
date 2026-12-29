import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDynamicFxLod, scaleEmitCount } from './dynamicLod';
import { BattleSimulation } from './simulation';
import { UNITS } from '../data/units';

test('computeDynamicFxLod transitions smoothly and scales monotonically with on-screen warships', () => {
  const counts = [0, 10, 20, 35, 52, 72, 110];
  const lods = counts.map((c) => computeDynamicFxLod(c));

  assert.equal(lods[0].tier, 'full');
  assert.equal(lods[1].tier, 'full');
  assert.equal(lods[2].tier, 'high');
  assert.equal(lods[3].tier, 'medium');
  assert.equal(lods[4].tier, 'low');
  assert.equal(lods[5].tier, 'extreme');
  assert.equal(lods[6].tier, 'extreme');

  for (let i = 0; i < lods.length - 1; i++) {
    assert.ok(lods[i].particleEmitScale >= lods[i + 1].particleEmitScale);
    assert.ok(lods[i].smokeEmitScale >= lods[i + 1].smokeEmitScale);
    assert.ok(lods[i].debrisEmitScale >= lods[i + 1].debrisEmitScale);
    assert.ok(lods[i].particleBudgetScale >= lods[i + 1].particleBudgetScale);
    assert.ok(lods[i].debrisBudgetScale >= lods[i + 1].debrisBudgetScale);
    assert.ok(lods[i].particleLifeScale >= lods[i + 1].particleLifeScale);
    assert.ok(lods[i].debrisLifeScale >= lods[i + 1].debrisLifeScale);
    assert.ok(lods[i].cullDistScale >= lods[i + 1].cullDistScale);
    assert.ok(lods[i].emitterStride <= lods[i + 1].emitterStride);
    assert.ok(lods[i].renderStride <= lods[i + 1].renderStride);
  }
});

test('scaleEmitCount clamps safely and respects hero minimum when positive', () => {
  assert.equal(scaleEmitCount(0, 0.5, 1), 0);
  assert.equal(scaleEmitCount(-4, 0.5, 1), 0);
  assert.equal(scaleEmitCount(18, 1.0, 1), 18);
  assert.equal(scaleEmitCount(18, 0.18, 1), 3);
  assert.equal(scaleEmitCount(2, 0.12, 1), 1);
  assert.equal(scaleEmitCount(2, 0.12, 0), 0);
  assert.equal(scaleEmitCount(10, Number.NaN, 1), 10);
});

test('BattleSimulation dynamically throttles debris bursts, debris cap, and particle lifetimes at high warship counts', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'xyntaria',
    difficulty: 'normal',
    sectorName: 'LOD Stress',
    isDeepSpace: true,
  });
  const capUnitId = Object.keys(UNITS).find((id) => UNITS[id].faction === 'thanaric' && UNITS[id].shipClass === 'capital')!;
  const ship = sim.spawnShip(capUnitId, 'thanaric', 500, 500, 0);

  // Full LOD baseline
  sim.setOnScreenWarshipCount(6);
  assert.equal(sim.dynamicFxLod.tier, 'full');
  sim.spawnParticle(500, 500, 0, 0, 8, '#ff8822', 2.0);
  const fullLife = sim.particles[0].maxLife;
  assert.equal(fullLife, 2.0);

  sim.debris = [];
  (sim as unknown as { spawnDebrisBurst: (s: typeof ship, d: typeof UNITS[string]) => void }).spawnDebrisBurst(ship, UNITS[capUnitId]);
  const fullDebrisCount = sim.debris.length;
  assert.ok(fullDebrisCount >= 12);

  // Extreme engagement LOD (90 on-screen warships)
  sim.setOnScreenWarshipCount(90);
  assert.equal(sim.dynamicFxLod.tier, 'extreme');
  sim.spawnParticle(500, 500, 0, 0, 8, '#ff8822', 2.0);
  const extremeLife = sim.particles[1].maxLife;
  assert.ok(extremeLife < fullLife, 'particle lifetime should shrink under extreme LOD');

  sim.debris = [];
  (sim as unknown as { spawnDebrisBurst: (s: typeof ship, d: typeof UNITS[string]) => void }).spawnDebrisBurst(ship, UNITS[capUnitId]);
  const extremeDebrisCount = sim.debris.length;
  assert.ok(extremeDebrisCount >= 1 && extremeDebrisCount < fullDebrisCount, 'debris count should scale down under extreme LOD');

  // Dynamic cap trims excess debris on update
  for (let i = 0; i < 8; i++) {
    sim.debris.push(...Array.from({ length: 20 }, () => ({
      x: 500, y: 500, vx: 0, vy: 0, angle: 0, spin: 1, size: 5,
      color: '#333', accent: '#f60', life: 8, maxLife: 8,
    })));
  }
  sim.step(0.016);
  assert.ok(sim.debris.length <= Math.round(220 * sim.dynamicFxLod.debrisBudgetScale));
});
