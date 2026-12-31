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

test('skirmish roster includes only non-base playable faction ships across all 4 factions', () => {
  for (const faction of ['thanaric', 'vanati', 'xyntaria', 'dronos'] as const) {
    const roster = getSkirmishRoster(faction);
    assert.ok(roster.length >= 10, `${faction} skirmish roster must have >= 10 ships`);
    for (const u of roster) {
      assert.equal(u.faction, faction);
      assert.notEqual(u.shipClass, 'base');
      assert.notEqual(u.shipClass, 'structure');
    }
  }
});

test('skirmish presets produce valid fleets and totals for all 4 factions', () => {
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

  for (const faction of ['thanaric', 'vanati', 'xyntaria', 'dronos'] as const) {
    const siege = buildSkirmishPreset(faction, 'artillery');
    const specOps = buildSkirmishPreset(faction, 'spec_ops');
    assert.ok(siege.length >= 3 && siege.every((e) => UNITS[e.unitId]?.faction === faction));
    assert.ok(specOps.length >= 3 && specOps.every((e) => UNITS[e.unitId]?.faction === faction));
  }

  const defaultCosts = (['thanaric', 'vanati', 'xyntaria', 'dronos'] as const).map(
    (f) => computeSkirmishFleetTotals(getDefaultSkirmishFleet(f)).totalCost,
  );
  assert.ok(Math.max(...defaultCosts) - Math.min(...defaultCosts) <= 120, `default skirmish cost spread too wide: ${defaultCosts.join(', ')}`);

  assert.equal(buildSkirmishPreset('thanaric', 'clear').length, 0);
  assert.equal(clampFleetCount(99), 10);
  assert.equal(clampFleetCount(-5), 0);
  assert.notEqual(getDefaultOpponentFaction('xyntaria'), 'xyntaria');
  assert.notEqual(getDefaultOpponentFaction('dronos'), 'dronos');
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

  // Xyntaria vs Vanati Domination Skirmish (captureZonesEnabled: true) removes rear bases and spawns 5 command ships per side
  const baseCfg = createDefaultMultiSkirmishConfig('xyntaria', 1);
  const resized = resizeMultiSkirmishConfig(baseCfg, 1, 'xyntaria', 'vanati');
  const xynSim = new BattleSimulation({ playerFaction: 'xyntaria', enemyFaction: 'vanati', difficulty: 'normal' });
  xynSim.setupMultiSkirmish(resized);
  assert.equal(xynSim.isDominationMode, true);
  assert.equal(xynSim.dominationScoreLimit, 200);
  assert.equal(
    xynSim.ships.some((s) => UNITS[s.unitId]?.shipClass === 'base'),
    false,
    'Domination Skirmish must not spawn Command Defense Platforms in the back',
  );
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

  // Turning Capture Zones OFF restores classic Fleet Battle with orbital Command Defense Platforms
  const fleetSim = new BattleSimulation({ playerFaction: 'xyntaria', enemyFaction: 'vanati', difficulty: 'normal' });
  fleetSim.setupMultiSkirmish({ ...resized, captureZonesEnabled: false });
  assert.equal(fleetSim.isDominationMode, false);
  assert.equal(fleetSim.captureZones.length, 0);
  assert.ok(fleetSim.ships.some((s) => s.faction === 'xyntaria' && s.unitId === 'xyntaria_base'));
  assert.ok(fleetSim.ships.some((s) => s.faction === 'vanati' && s.unitId === 'vanati_base'));
});

test('1v1v1 Skirmish spawns all 3 factions, 3 capture zones, 15 command ships, and no bases in Domination', () => {
  const baseCfg = createDefaultMultiSkirmishConfig('thanaric', 1);
  const threeWayCfg = resizeMultiSkirmishConfig(baseCfg, 1, 'thanaric', 'vanati', true);
  assert.equal(threeWayCfg.isThreeWay, true);
  assert.equal(threeWayCfg.thirdFactionSlot?.faction, 'xyntaria');

  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    thirdFaction: 'xyntaria',
    isThreeWay: true,
    difficulty: 'normal',
  });
  sim.setupMultiSkirmish(threeWayCfg);

  assert.equal(sim.isThreeWay, true);
  assert.equal(sim.thirdFaction, 'xyntaria');
  assert.equal(sim.worldW, 6800);
  assert.equal(sim.worldH, 4400);
  assert.equal(sim.captureZones.length, 3);
  assert.equal(sim.ships.some((s) => UNITS[s.unitId]?.shipClass === 'base'), false);

  for (const fac of ['thanaric', 'vanati', 'xyntaria'] as const) {
    assert.equal(
      sim.ships.filter((s) => s.faction === fac && UNITS[s.unitId]?.isCommandShip).length,
      5,
      `${fac} should spawn 5 command ships`,
    );
    assert.ok(sim.skirmishLoadouts[fac].length > 0, `${fac} loadout should be populated`);
  }

  // Switching rival faction in 1v1v1 mode keeps all 3 factions distinct
  const swapped = resizeMultiSkirmishConfig(threeWayCfg, 1, 'thanaric', 'xyntaria', true);
  assert.equal(swapped.enemies[0]?.faction, 'xyntaria');
  assert.equal(swapped.thirdFactionSlot?.faction, 'vanati');
});

test('2v2 Alliance Skirmish uses all 4 distinct factions with proper alliance hostility', () => {
  const baseCfg = createDefaultMultiSkirmishConfig('thanaric', 1);
  const twoVTwo = resizeMultiSkirmishConfig(baseCfg, 2, 'thanaric', 'vanati', undefined, '2v2');
  assert.equal(twoVTwo.mode, '2v2');
  assert.equal(twoVTwo.allies.length, 2);
  assert.equal(twoVTwo.enemies.length, 2);

  const factions = [
    twoVTwo.allies[0].faction,
    twoVTwo.allies[1].faction,
    twoVTwo.enemies[0].faction,
    twoVTwo.enemies[1].faction,
  ];
  assert.equal(new Set(factions).size, 4, `Expected 4 distinct factions in 2v2, got ${factions.join(', ')}`);

  const sim = new BattleSimulation({
    playerFaction: factions[0],
    enemyFaction: factions[2],
    thirdFaction: factions[1],
    fourthFaction: factions[3],
    difficulty: 'normal',
  });
  sim.setupMultiSkirmish(twoVTwo);

  assert.equal(sim.isTwoVTwoAlliance, true);
  assert.equal(sim.areFactionsAllied(factions[0], factions[1]), true);
  assert.equal(sim.areFactionsAllied(factions[2], factions[3]), true);
  assert.equal(sim.areFactionsHostile(factions[0], factions[1]), false);
  assert.equal(sim.areFactionsHostile(factions[0], factions[2]), true);
  assert.equal(sim.areFactionsHostile(factions[1], factions[3]), true);
  for (const fac of factions) {
    assert.ok(sim.ships.some((s) => s.faction === fac), `${fac} ships should spawn in 2v2`);
  }
});

test('1v1v1v1 Four-Way Skirmish spawns all 4 distinct factions, 4 capture zones, and FFA hostility', () => {
  const baseCfg = createDefaultMultiSkirmishConfig('thanaric', 1);
  const fourWay = resizeMultiSkirmishConfig(baseCfg, 1, 'thanaric', 'vanati', undefined, '1v1v1v1');
  assert.equal(fourWay.mode, '1v1v1v1');
  assert.equal(fourWay.isFourWay, true);
  const factions = [
    fourWay.allies[0].faction,
    fourWay.enemies[0].faction,
    fourWay.thirdFactionSlot!.faction,
    fourWay.fourthFactionSlot!.faction,
  ];
  assert.equal(new Set(factions).size, 4, `Expected 4 distinct factions in 1v1v1v1, got ${factions.join(', ')}`);

  const sim = new BattleSimulation({
    playerFaction: factions[0],
    enemyFaction: factions[1],
    thirdFaction: factions[2],
    fourthFaction: factions[3],
    isFourWay: true,
    difficulty: 'normal',
  });
  sim.setupMultiSkirmish(fourWay);

  assert.equal(sim.isFourWay, true);
  assert.equal(sim.worldW, 7600);
  assert.equal(sim.worldH, 5200);
  assert.equal(sim.captureZones.length, 4);
  for (let i = 0; i < factions.length; i++) {
    assert.ok(sim.ships.some((s) => s.faction === factions[i]), `${factions[i]} ships should spawn in 1v1v1v1`);
    for (let j = i + 1; j < factions.length; j++) {
      assert.equal(sim.areFactionsHostile(factions[i], factions[j]), true, `${factions[i]} vs ${factions[j]} must be hostile`);
    }
  }
});

test('Domination mode plays to configured score limit (100/500), respawns wiped fleets, and finishes with summary', () => {
  const baseCfg = createDefaultMultiSkirmishConfig('thanaric', 1);
  const cfg100 = { ...baseCfg, dominationScoreLimit: 100 as const };
  const sim = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'normal' });
  sim.setupMultiSkirmish(cfg100);

  assert.equal(sim.dominationScoreLimit, 100);
  assert.equal(sim.ships.some((s) => UNITS[s.unitId]?.shipClass === 'base'), false);

  // Wipe out all Vanati warships mid-match: Domination must NOT end immediately, and must start 10s Warp Respawn
  sim.ships = sim.ships.filter((s) => s.faction !== 'vanati');
  sim.reinforcementReserves.vanati = [];
  sim.step(0.1);
  assert.equal(sim.winner, null, 'Match must continue via score counter even when one side is temporarily wiped out');
  assert.ok(sim.dominationRespawnTimers.vanati > 0, 'Wiped faction should enter Warp Respawn countdown');

  // Fast-forward 10.5s (step clamps dt to 0.05s) -> Vanati respawns fresh warships
  for (let i = 0; i < 210; i++) sim.step(0.05);
  assert.ok(
    sim.ships.some((s) => s.faction === 'vanati' && s.dyingTimer <= 0 && !UNITS[s.unitId]?.isStarfighter),
    'Wiped side must warp in fresh warships after 10s respawn timer',
  );

  // Hold all 3 flags for Thanaric at 97 pts -> ticks up to 100 and triggers winner after gameOverBeat
  for (const z of sim.captureZones) {
    z.owner = 'thanaric';
    z.progress = 100;
    z.contested = false;
  }
  sim.dominationScores.team_0 = 97;
  sim.dominationTickTimer = 0;
  for (let i = 0; i < 40; i++) sim.step(0.05);

  assert.equal(sim.dominationScores.team_0, 100);
  assert.equal(sim.winner, 'thanaric');
  const summary = sim.getSummary();
  assert.ok(summary);
  assert.equal(summary.dominationSummary?.scoreLimit, 100);
  assert.ok((summary.dominationSummary?.entries.length ?? 0) === 2);

  // Also verify 500 score limit configuration passes through setupMultiSkirmish
  const cfg500 = { ...baseCfg, dominationScoreLimit: 500 as const };
  const sim500 = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'normal' });
  sim500.setupMultiSkirmish(cfg500);
  assert.equal(sim500.dominationScoreLimit, 500);
});



