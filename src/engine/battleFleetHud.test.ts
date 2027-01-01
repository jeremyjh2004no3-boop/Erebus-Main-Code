import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShipIdsForCardClick,
  filterReinforcementDeck,
  groupBattleRosterUnits,
  orderBattleAdmirals,
  type BattleRosterShipInput,
} from './battleFleetHud';

const sampleShips: BattleRosterShipInput[] = [
  { id: 1, unitId: 'sentinel', faction: 'thanaric', hull: 120, maxHull: 240, selected: true, dyingTimer: 0 },
  { id: 2, unitId: 'sentinel', faction: 'thanaric', hull: 240, maxHull: 240, selected: true, dyingTimer: 0 },
  { id: 3, unitId: 'imperator', faction: 'thanaric', hull: 1090, maxHull: 1090, selected: true, dyingTimer: 0, isCommandShip: true, admiralId: 'than_grand_marshal' },
  { id: 4, unitId: 'legatus', faction: 'thanaric', hull: 890, maxHull: 890, selected: false, dyingTimer: 0 },
  { id: 5, unitId: 'thanaric_base', faction: 'thanaric', hull: 4000, maxHull: 4000, selected: false, dyingTimer: 0 },
  { id: 6, unitId: 'defiler', faction: 'vanati', hull: 900, maxHull: 900, selected: false, dyingTimer: 0 },
  { id: 7, unitId: 'legatus', faction: 'thanaric', hull: 500, maxHull: 890, selected: false, dyingTimer: 0.4 },
];

test('groupBattleRosterUnits sorts capital -> cruiser -> corvette, omits bases/dying ships, and averages hull', () => {
  const selectedGroups = groupBattleRosterUnits(sampleShips, 'thanaric', { selectedOnly: true });
  assert.deepEqual(
    selectedGroups.map((g) => ({ id: g.unitId, count: g.count, hull: g.avgHullPct })),
    [
      { id: 'imperator', count: 1, hull: 100 },
      { id: 'sentinel', count: 2, hull: 75 },
    ],
  );

  const allGroups = groupBattleRosterUnits(sampleShips, 'thanaric', { selectedOnly: false });
  assert.deepEqual(
    allGroups.map((g) => g.unitId),
    ['imperator', 'legatus', 'sentinel'],
  );
  assert.equal(allGroups[1].count, 1, 'Dying legatus must be excluded');
});

test('orderBattleAdmirals puts highest rankTier flagship admiral first', () => {
  const ordered = orderBattleAdmirals([
    { admiralId: 'than_soldier', name: 'Sgt. Krok', rankLabel: 'Soldiers', accentColor: '#94a3b8', commandCap: 16, usedPoints: 0, alive: true },
    { admiralId: 'than_council', name: 'Emperor Dieter Xeraphen', rankLabel: 'Councils', accentColor: '#c084fc', commandCap: 64, usedPoints: 10, alive: true },
    { admiralId: 'than_military', name: 'Grand Marshal Gorath', rankLabel: 'Military Command', accentColor: '#fbbf24', commandCap: 46, usedPoints: 12, alive: true },
  ]);
  assert.equal(ordered[0].admiralId, 'than_council');
  assert.equal(ordered[1].admiralId, 'than_military');
  assert.equal(ordered[2].admiralId, 'than_soldier');
});

test('filterReinforcementDeck filters by affordability and ship class', () => {
  const deck = ['imperator', 'legatus', 'vindicator', 'sentinel'];
  assert.deepEqual(filterReinforcementDeck(deck, 'all', 250), deck);
  assert.deepEqual(filterReinforcementDeck(deck, 'affordable', 250), ['vindicator', 'sentinel']);
  assert.deepEqual(filterReinforcementDeck(deck, 'capital', 9999), ['imperator']);
  assert.deepEqual(filterReinforcementDeck(deck, 'cruiser', 9999), ['legatus']);
  assert.deepEqual(filterReinforcementDeck(deck, 'escort', 9999), ['vindicator', 'sentinel']);
});

test('computeShipIdsForCardClick narrows multi-type selection and toggles cleanly with Shift', () => {
  // Multi-type selection (imperator + sentinel) -> clicking sentinel narrows to selected sentinels
  const narrowed = computeShipIdsForCardClick(sampleShips, 'thanaric', 'sentinel', false);
  assert.deepEqual(Array.from(narrowed).sort(), [1, 2]);

  // Shift+Click legatus adds legatus #4 while preserving imperator + sentinels
  const added = computeShipIdsForCardClick(sampleShips, 'thanaric', 'legatus', true);
  assert.deepEqual(Array.from(added).sort(), [1, 2, 3, 4]);

  // Shift+Click sentinel removes #1 and #2, leaving imperator #3
  const removed = computeShipIdsForCardClick(sampleShips, 'thanaric', 'sentinel', true);
  assert.deepEqual(Array.from(removed), [3]);
});

test('BattleSimulation selects unit types and Admiral task forces from HUD cleanly', async () => {
  const { BattleSimulation } = await import('./simulation');
  const { createDefaultMultiSkirmishConfig } = await import('../data/skirmishPresets');
  const cfg = createDefaultMultiSkirmishConfig('thanaric');
  cfg.allies[0].fleet = [
    { unitId: 'mars', count: 1 },
    { unitId: 'legatus', count: 2 },
    { unitId: 'sentinel', count: 2 },
  ];
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    difficulty: 'normal',
  });
  sim.setupMultiSkirmish(cfg);

  // Clicking a unit type when selecting sentinel vs legatus updates selection cleanly
  const legatusCount = sim.selectUnitTypeFromHud('legatus', false);
  assert.equal(legatusCount, 2);

  // Shift+Clicking sentinel adds sentinel ships to selection
  const combinedCount = sim.selectUnitTypeFromHud('sentinel', true);
  assert.equal(combinedCount, 4);

  // Clicking sentinel without Shift narrows multi-type selection down to sentinel only
  const narrowedCount = sim.selectUnitTypeFromHud('sentinel', false);
  assert.equal(narrowedCount, 2);

  // Clicking an Admiral card selects their flagship + delegated ships and exposes focus coordinates
  const battleAdmirals = sim.getBattleAdmirals('thanaric');
  assert.ok(battleAdmirals.length >= 1, 'Expected skirmish battle admirals');
  const admRes = sim.selectAdmiralTaskForce(battleAdmirals[0].admiralId, false);
  assert.ok(admRes.count >= 1, 'Expected Admiral flagship to be selected');
  assert.equal(typeof admRes.focusX, 'number');
  assert.equal(typeof admRes.focusY, 'number');

  // Deselect all clears selection
  sim.deselectAll();
  const afterClear = sim.ships.filter((s) => s.selected).length;
  assert.equal(afterClear, 0);
});
