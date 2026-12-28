import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSkirmishPreset,
  clampFleetCount,
  computeSkirmishFleetTotals,
  createDefaultMultiSkirmishConfig,
  getDefaultOpponentFaction,
  getDefaultSkirmishFleet,
  getSkirmishRoster,
  resizeMultiSkirmishConfig,
  sanitizeSkirmishFleet,
} from '../data/skirmishPresets';
import { BattleSimulation } from './simulation';
import { UNITS } from '../data/units';

test('skirmish roster includes only non-base playable faction ships across all 3 factions', () => {
  for (const faction of ['thanaric', 'vanati', 'xyntaria'] as const) {
    const roster = getSkirmishRoster(faction);
    assert.ok(roster.length >= 10, `${faction} skirmish roster must have >= 10 ships`);
    for (const u of roster) {
      assert.equal(u.faction, faction);
      assert.notEqual(u.shipClass, 'base');
      assert.notEqual(u.shipClass, 'structure');
    }
  }
});

test('skirmish presets produce valid fleets and totals for all 3 factions', () => {
  const capDuel = buildSkirmishPreset('thanaric', 'capital_duel');
  const capTotals = computeSkirmishFleetTotals(capDuel);
  assert.ok(capTotals.capitalShips >= 2);
  assert.ok(capTotals.totalCost > 0);

  const swarm = buildSkirmishPreset('vanati', 'swarm');
  const swarmTotals = computeSkirmishFleetTotals(swarm);
  assert.ok(swarmTotals.totalShips >= 10);

  const xynBalanced = buildSkirmishPreset('xyntaria', 'balanced');
  const xynTotals = computeSkirmishFleetTotals(xynBalanced);
  assert.ok(xynTotals.totalShips >= 4);
  assert.ok(xynBalanced.every((e) => UNITS[e.unitId]?.faction === 'xyntaria'));

  assert.equal(buildSkirmishPreset('thanaric', 'clear').length, 0);
  assert.equal(clampFleetCount(99), 10);
  assert.equal(clampFleetCount(-5), 0);
  assert.notEqual(getDefaultOpponentFaction('xyntaria'), 'xyntaria');
});

test('sanitizeSkirmishFleet strips wrong-faction units and bases', () => {
  const cleaned = sanitizeSkirmishFleet('thanaric', [
    { unitId: 'mars', count: 2 },
    { unitId: 'defiler', count: 3 }, // wrong faction
    { unitId: 'sovereign', count: 1 }, // wrong faction (xyntaria)
    { unitId: 'thanaric_base', count: 1 }, // base excluded
    { unitId: 'lancer', count: 15 }, // clamped to 10
  ]);
  assert.deepEqual(cleaned, [
    { unitId: 'mars', count: 2 },
    { unitId: 'lancer', count: 10 },
  ]);
});

test('BattleSimulation.setupSkirmish spawns custom fleets on both sides and supports Xyntaria matchups', () => {
  const sim = new BattleSimulation({ playerFaction: 'vanati', difficulty: 'normal' });
  sim.setupSkirmish({
    vanati: [{ unitId: 'falk', count: 2 }],
    thanaric: [{ unitId: 'imperator', count: 1 }, { unitId: 'legatus', count: 1 }],
  });

  const vanatiNonBase = sim.ships.filter((s) => s.faction === 'vanati' && UNITS[s.unitId].shipClass !== 'base' && !UNITS[s.unitId].isStarfighter);
  const thanaricNonBase = sim.ships.filter((s) => s.faction === 'thanaric' && UNITS[s.unitId].shipClass !== 'base' && !UNITS[s.unitId].isStarfighter);
  assert.equal(vanatiNonBase.filter((s) => s.unitId === 'falk').length, 2);
  assert.equal(thanaricNonBase.filter((s) => s.unitId === 'imperator').length, 1);
  assert.equal(thanaricNonBase.filter((s) => s.unitId === 'legatus').length, 1);
  assert.ok(sim.getSelectedShips().length === 1);

  // Default skirmish still works identically when called without args
  sim.setupSkirmish();
  assert.ok(sim.ships.filter((s) => s.faction === 'vanati' && s.unitId === 'defiler').length === 1);
  assert.equal(getDefaultSkirmishFleet('vanati').length > 0, true);

  // Xyntaria vs Vanati skirmish with explicit enemyFactionOverride spawns 5 hierarchy admirals + command ships per side
  const baseCfg = createDefaultMultiSkirmishConfig('xyntaria', 1);
  const resized = resizeMultiSkirmishConfig(baseCfg, 1, 'xyntaria', 'vanati');
  const xynSim = new BattleSimulation({ playerFaction: 'xyntaria', enemyFaction: 'vanati', difficulty: 'normal' });
  xynSim.setupMultiSkirmish(resized);
  assert.ok(xynSim.ships.some((s) => s.faction === 'xyntaria' && s.unitId === 'xyntaria_base'));
  assert.ok(xynSim.ships.some((s) => s.faction === 'vanati' && s.unitId === 'vanati_base'));
  assert.ok(!xynSim.ships.some((s) => s.faction === 'thanaric'));
  assert.equal(xynSim.playerAdmiralIds.length, 5, 'Player should have 5 hierarchy admirals');
  assert.equal(xynSim.enemyAdmiralIds.length, 5, 'Enemy should have 5 hierarchy admirals');
  assert.equal(
    xynSim.ships.filter((s) => s.faction === 'xyntaria' && UNITS[s.unitId]?.isCommandShip).length,
    5,
    'Player should spawn 5 command ships',
  );
  assert.equal(
    xynSim.ships.filter((s) => s.faction === 'vanati' && UNITS[s.unitId]?.isCommandShip).length,
    5,
    'Enemy should spawn 5 command ships',
  );
});

