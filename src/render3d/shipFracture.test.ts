import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeAshBurnStyle, splitGeometryAcrossLocalX } from './shipFracture';
import { BattleSimulation } from '../engine/simulation';

test('splitGeometryAcrossLocalX cleanly slices a centered hull box across x = 0 into fore and aft halves', () => {
  const box = new THREE.BoxGeometry(20, 6, 8);
  const res = splitGeometryAcrossLocalX(box);

  assert.ok(res.fore, 'fore geometry should exist');
  assert.ok(res.aft, 'aft geometry should exist');
  assert.equal(res.hasSplitCrossSection, true);
  assert.ok(Math.abs(res.crossMinY + 3) < 0.01 && Math.abs(res.crossMaxY - 3) < 0.01);
  assert.ok(Math.abs(res.crossMinZ + 4) < 0.01 && Math.abs(res.crossMaxZ - 4) < 0.01);

  const forePos = res.fore!.getAttribute('position');
  for (let i = 0; i < forePos.count; i++) {
    const x = forePos.getX(i);
    assert.ok(Number.isFinite(x), 'fore vertex must be finite');
    assert.ok(x >= -1e-4, `fore x=${x} must be >= 0`);
  }

  const aftPos = res.aft!.getAttribute('position');
  for (let i = 0; i < aftPos.count; i++) {
    const x = aftPos.getX(i);
    assert.ok(Number.isFinite(x), 'aft vertex must be finite');
    assert.ok(x <= 1e-4, `aft x=${x} must be <= 0`);
  }

  res.fore!.dispose();
  res.aft!.dispose();
  box.dispose();
});

test('splitGeometryAcrossLocalX assigns uncrossed forward mesh solely to fore half', () => {
  const box = new THREE.BoxGeometry(6, 4, 4);
  const mat = new THREE.Matrix4().makeTranslation(15, 0, 0);
  const res = splitGeometryAcrossLocalX(box, mat);

  assert.ok(res.fore);
  assert.equal(res.aft, null);
  assert.equal(res.hasSplitCrossSection, false);

  res.fore!.dispose();
  box.dispose();
});

test('computeAshBurnStyle chars colored armor down to matte dark ash with zero final ember glow', () => {
  const start = computeAshBurnStyle(0, 0x992b24);
  const mid = computeAshBurnStyle(0.5, 0x992b24);
  const end = computeAshBurnStyle(1.0, 0x992b24);

  const lumStart = 0.2126 * start.r + 0.7152 * start.g + 0.0722 * start.b;
  const lumEnd = 0.2126 * end.r + 0.7152 * end.g + 0.0722 * end.b;

  assert.ok(lumEnd < lumStart, 'final ash burn must be darker than initial scorch');
  assert.ok(lumEnd < 0.14, `final ash luminance ${lumEnd} should be dark soot`);
  assert.ok(Math.abs(end.r - end.g) < 0.03 && Math.abs(end.g - end.b) < 0.03, 'final ash should be desaturated');
  assert.ok(end.roughness >= 0.95);
  assert.ok(end.metalness <= 0.1);
  assert.ok(mid.emberGlow < start.emberGlow);
  assert.equal(end.emberGlow, 0);
});

test('BattleSimulation scuttles destroyed ships with smoke and debris without explosion shockwave rings', () => {
  const sim = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'normal' });
  sim.setupSkirmish({
    thanaric: [{ unitId: 'mars', count: 1 }],
    vanati: [{ unitId: 'falk', count: 1 }],
  });

  const target = sim.ships.find((s) => s.faction === 'vanati' && s.unitId === 'falk')!;
  const attacker = sim.ships.find((s) => s.faction === 'thanaric' && s.unitId === 'mars')!;
  assert.ok(target && attacker);

  // Strip shields & armor, deal lethal blow through simulation damage handler
  target.shield = 0;
  target.armor = 0;
  target.hull = 5;
  sim.rings.length = 0;
  (sim as unknown as {
    damageShip: (
      t: typeof target,
      w: { id: string; kind: string; shieldMult: number; armorMult: number; hullMult: number; turretSize: number },
      dmg: number,
      ang: number,
      col: string,
      aid: number
    ) => void;
  }).damageShip(
    target,
    { id: 'heavy_plasma', kind: 'plasma', shieldMult: 1, armorMult: 1, hullMult: 1, turretSize: 4 },
    500,
    0,
    '#ff6a1a',
    attacker.id
  );

  assert.ok(target.dyingTimer > 0, 'destroyed ship enters scuttling burn-down state');
  assert.equal(sim.rings.length, 0, 'ship destruction must NOT emit explosion shockwave rings');
  assert.ok(sim.particles.some((p) => p.active), 'scuttling should emit smoke/ember particles');
  assert.ok(sim.debris.length > 0, 'scuttling should shed dark hull fragments');

  // Step through entire 3.2s scuttling burn-down duration
  sim.rings.length = 0;
  for (let i = 0; i < 80; i++) {
    sim.step(0.05);
  }
  assert.equal(sim.rings.length, 0, 'finishing burn-down must NOT spawn final explosion shockwave rings');
  assert.equal(sim.getShip(target.id), undefined, 'burned-out wreck is removed cleanly after burn-down');
});
