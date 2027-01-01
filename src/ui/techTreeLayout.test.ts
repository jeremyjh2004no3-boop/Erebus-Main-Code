import test from 'node:test';
import assert from 'node:assert/strict';
import { TECH_TREE } from '../data/techTree';
import type { FactionId } from '../data/types';
import {
  buildHexPoints,
  computeTechConstellationLayout,
  techNodeBoxesOverlap,
} from './techTreeLayout';

test('hexagonal tech tree layout produces zero node/label collisions for all 5 factions', () => {
  const factions: FactionId[] = ['thanaric', 'xyntaria', 'vanati', 'dronos', 'kurax'];
  for (const faction of factions) {
    const nodes = TECH_TREE[faction];
    const layout = computeTechConstellationLayout(nodes);
    assert.equal(layout.positioned.length, nodes.length, `${faction} node count mismatch`);

    for (let i = 0; i < layout.positioned.length; i++) {
      for (let j = i + 1; j < layout.positioned.length; j++) {
        const a = layout.positioned[i];
        const b = layout.positioned[j];
        assert.equal(
          techNodeBoxesOverlap(a, b, 0),
          false,
          `${faction}: ${a.node.name} overlaps ${b.node.name}`,
        );
      }
    }
  }
});

test('buildHexPoints returns 6 valid coordinate pairs', () => {
  const pts = buildHexPoints(100, 100, 32).split(' ');
  assert.equal(pts.length, 6);
  for (const pair of pts) {
    const [x, y] = pair.split(',').map(Number);
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
  }
});
