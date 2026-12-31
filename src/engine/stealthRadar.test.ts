import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleSimulation } from './simulation';
import { UNITS } from '../data/units';

test('stealth radar detection emits pulse, fires callback once per cooldown, and decays in step()', () => {
  const stealthUnitId =
    Object.keys(UNITS).find((id) => UNITS[id].cloaked) ??
    Object.keys(UNITS).find((id) => (UNITS[id].stealthFactor ?? 1) < 1);
  assert.ok(stealthUnitId, 'Expected at least one cloaked or stealth ship in UNITS');

  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });

  const scout = sim.spawnShip('falk', 'vanati', 2000, 2000, 0)!;
  const stealthEnemy = sim.spawnShip(stealthUnitId, 'thanaric', 2100, 2000, Math.PI)!;
  stealthEnemy.detected = false;
  stealthEnemy.identified = false;

  const events: Array<{ id: number; identified: boolean }> = [];
  sim.onStealthDetected = (target, identified) => {
    events.push({ id: target.id, identified });
  };

  // Run one short sim step so updateSensors executes
  sim.step(0.05);
  assert.ok(scout.dyingTimer === 0);
  assert.equal(stealthEnemy.detected, true);
  assert.equal(sim.radarPulses.length, 1, 'Should queue a minimap radar pulse on stealth detection');
  assert.equal(sim.radarPulses[0].shipId, stealthEnemy.id);
  assert.equal(sim.radarPulses[0].isStealth, true);
  assert.equal(events.length, 1);

  // Subsequent step while still visible respects cooldown (no duplicate ping spam)
  sim.step(0.05);
  assert.equal(events.length, 1, 'Cooldown should prevent repeated pings every frame');

  // Decay pulses over simulated time
  for (let i = 0; i < 60; i++) {
    sim.step(0.05);
  }
  assert.equal(sim.radarPulses.length, 0, 'Radar pulse should expire after its maxLife');
});
