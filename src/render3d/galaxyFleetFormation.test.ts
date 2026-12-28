import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MAP_FLEET_MODELS,
  buildFallbackFleetList,
  computeGalaxyFleetLayout,
  getFleetCompositionKey,
  getMapShipTargetLength,
} from './galaxyFleetFormation';

test('galaxy fleet formation scales displayCount and formationRadius as fleet grows', () => {
  const sizes = [1, 3, 6, 12, 20, 28, 40];
  const layouts = sizes.map((n) => computeGalaxyFleetLayout(buildFallbackFleetList('thanaric', n)));

  for (let i = 0; i < sizes.length; i++) {
    assert.equal(layouts[i].totalCount, sizes[i]);
    assert.equal(layouts[i].displayCount, Math.min(sizes[i], MAX_MAP_FLEET_MODELS));
    assert.equal(layouts[i].placements.length, Math.min(sizes[i], MAX_MAP_FLEET_MODELS));
  }

  // Strictly grows in visible hull count up to MAX_MAP_FLEET_MODELS
  assert.ok(layouts[0].displayCount < layouts[1].displayCount);
  assert.ok(layouts[1].displayCount < layouts[2].displayCount);
  assert.ok(layouts[2].displayCount < layouts[3].displayCount);
  assert.ok(layouts[3].displayCount < layouts[4].displayCount);
  assert.ok(layouts[4].displayCount < layouts[5].displayCount);
  assert.equal(layouts[6].overflowCount, 40 - MAX_MAP_FLEET_MODELS);

  // Formation footprint expands meaningfully with fleet size
  assert.ok(layouts[2].formationRadius > layouts[0].formationRadius);
  assert.ok(layouts[3].formationRadius > layouts[2].formationRadius);
  assert.ok(layouts[4].formationRadius > layouts[3].formationRadius);
  assert.ok(layouts[6].formationRadius >= layouts[5].formationRadius);
});

test('galaxy fleet formation prioritizes capitals and prevents ship hull overlaps', () => {
  const mixed = [
    { unitId: 'piercer' },
    { unitId: 'sentinel' },
    { unitId: 'vindicator' },
    { unitId: 'legatus' },
    { unitId: 'mars' },
    { unitId: 'imperator' },
    { unitId: 'lancer' },
    { unitId: 'stalker' },
    { unitId: 'praetor' },
    { unitId: 'aegis' },
    { unitId: 'aurelius' },
  ];
  const layout = computeGalaxyFleetLayout(mixed);
  assert.equal(layout.hasCapital, true);
  assert.equal(layout.placements[0].shipClass, 'capital');

  for (let i = 0; i < layout.placements.length; i++) {
    for (let j = i + 1; j < layout.placements.length; j++) {
      const a = layout.placements[i];
      const b = layout.placements[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      const minHull = a.footprintRadius + b.footprintRadius;
      assert.ok(
        dist >= minHull - 0.05,
        `Overlap detected between ${a.unitId} and ${b.unitId}: dist=${dist.toFixed(2)} < min=${minHull.toFixed(2)}`
      );
    }
  }
});

test('ship class scale hierarchy is preserved and compositionKey is order-independent', () => {
  const capLen = getMapShipTargetLength('sovereign');
  const cruLen = getMapShipTargetLength('concord');
  const frigLen = getMapShipTargetLength('concrete');
  const corvLen = getMapShipTargetLength('swift');
  const ftrLen = getMapShipTargetLength('talon');

  assert.ok(capLen > cruLen, 'Capital must be larger than cruiser');
  assert.ok(cruLen > frigLen, 'Cruiser must be larger than frigate');
  assert.ok(frigLen > corvLen, 'Frigate must be larger than corvette');
  assert.ok(corvLen > ftrLen, 'Corvette must be larger than fighter');

  const keyA = getFleetCompositionKey([{ unitId: 'mars' }, { unitId: 'lancer' }, { unitId: 'mars' }]);
  const keyB = getFleetCompositionKey([{ unitId: 'lancer' }, { unitId: 'mars' }, { unitId: 'mars' }]);
  const keyC = getFleetCompositionKey([{ unitId: 'mars' }, { unitId: 'lancer' }]);
  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyC);
});

test('huge 40-ship armada prioritizes capitals over excess fighters', () => {
  const ships: Array<{ unitId: string }> = [];
  for (let i = 0; i < 36; i++) ships.push({ unitId: 'lynx' });
  ships.push({ unitId: 'alpha' }, { unitId: 'defiler' }, { unitId: 'falk' }, { unitId: 'bastion' });

  const layout = computeGalaxyFleetLayout(ships);
  assert.equal(layout.displayCount, MAX_MAP_FLEET_MODELS);
  assert.equal(layout.overflowCount, 12);
  assert.ok(layout.placements.some((p) => p.unitId === 'alpha'));
  assert.ok(layout.placements.some((p) => p.unitId === 'defiler'));
  assert.ok(layout.placements.some((p) => p.unitId === 'falk'));
  assert.ok(layout.placements.some((p) => p.unitId === 'bastion'));
});
