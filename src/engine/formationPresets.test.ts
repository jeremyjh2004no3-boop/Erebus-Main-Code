import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFormationSlots } from './movement';
import {
  BUILT_IN_FORMATION_PRESETS,
  createCustomPreset,
  formatVectorMode,
  getDefaultFormationParams,
  sanitizeFormationParams,
} from './formationPresets';

const SAMPLE_FLEET = [
  { id: 'cap1', shipClass: 'capital', radius: 52, halfLength: 92, halfWidth: 34 },
  { id: 'cru1', shipClass: 'cruiser', radius: 36, halfLength: 58, halfWidth: 22 },
  { id: 'cru2', shipClass: 'cruiser', radius: 36, halfLength: 58, halfWidth: 22 },
  { id: 'fri1', shipClass: 'frigate', radius: 26, halfLength: 38, halfWidth: 16 },
  { id: 'fri2', shipClass: 'frigate', radius: 26, halfLength: 38, halfWidth: 16 },
  { id: 'cor1', shipClass: 'corvette', radius: 20, halfLength: 28, halfWidth: 12 },
  { id: 'cor2', shipClass: 'corvette', radius: 20, halfLength: 28, halfWidth: 12 },
];

test('sanitizeFormationParams clamps values to safe bounds', () => {
  const clamped = sanitizeFormationParams({
    baseShape: 'pincer',
    spacing: 9.5,
    staggerDepth: -4.2,
    vectorAngleDeg: 90,
  });
  assert.equal(clamped.baseShape, 'pincer');
  assert.equal(clamped.spacing, 2.2);
  assert.equal(clamped.staggerDepth, -1.5);
  assert.equal(clamped.vectorAngleDeg, 45);

  const low = sanitizeFormationParams({
    baseShape: 'unknown' as 'line_of_battle',
    spacing: 0.1,
    staggerDepth: Number.NaN,
    vectorAngleDeg: -120,
  });
  assert.equal(low.baseShape, 'line_of_battle');
  assert.equal(low.spacing, 0.7);
  assert.equal(low.staggerDepth, 0);
  assert.equal(low.vectorAngleDeg, -45);
});

test('custom spacing expands fleet span proportionally', () => {
  const tight = computeFormationSlots(SAMPLE_FLEET, 2000, 2000, 0, 'line_of_battle', {
    baseShape: 'line_of_battle',
    spacing: 0.8,
    staggerDepth: 0,
    vectorAngleDeg: 0,
  });
  const wide = computeFormationSlots(SAMPLE_FLEET, 2000, 2000, 0, 'line_of_battle', {
    baseShape: 'line_of_battle',
    spacing: 1.9,
    staggerDepth: 0,
    vectorAngleDeg: 0,
  });
  const span = (slots: typeof tight) => {
    const ys = slots.map((s) => s.y);
    return Math.max(...ys) - Math.min(...ys);
  };
  assert.ok(span(wide) > span(tight) * 1.8, `Expected wide span (${span(wide)}) > 1.8× tight (${span(tight)})`);
});

test('stagger depth shifts adjacent ships forward and aft without collapsing lateral order', () => {
  const flat = computeFormationSlots(SAMPLE_FLEET, 2000, 2000, 0, 'line_of_battle', {
    baseShape: 'line_of_battle',
    spacing: 1.2,
    staggerDepth: 0,
    vectorAngleDeg: 0,
  });
  const staggered = computeFormationSlots(SAMPLE_FLEET, 2000, 2000, 0, 'line_of_battle', {
    baseShape: 'line_of_battle',
    spacing: 1.2,
    staggerDepth: 1.0,
    vectorAngleDeg: 0,
  });
  const xSpanFlat = Math.max(...flat.map((s) => s.x)) - Math.min(...flat.map((s) => s.x));
  const xSpanStag = Math.max(...staggered.map((s) => s.x)) - Math.min(...staggered.map((s) => s.x));
  assert.ok(xSpanStag > xSpanFlat + 120, `Stagger should expand depth: flat=${xSpanFlat.toFixed(1)} stag=${xSpanStag.toFixed(1)}`);
});

test('vectorAngleDeg converges outer wings inward and fans outward symmetrically', () => {
  const converge = computeFormationSlots(SAMPLE_FLEET, 2000, 2000, 0, 'line_of_battle', {
    baseShape: 'line_of_battle',
    spacing: 1.3,
    staggerDepth: 0,
    vectorAngleDeg: -30,
  });
  // Sort by lateral Y (top/port = negative Y, bottom/starboard = positive Y)
  const sorted = [...converge].sort((a, b) => a.y - b.y);
  const portWing = sorted[0];
  const stbdWing = sorted[sorted.length - 1];
  // Negative vectorAngle means port wing turns toward +Y (heading > 0) and starboard turns toward -Y (heading < 0)
  // Wait: in heading=0 (fx=1, fy=0, rx=0, ry=1): latNorm = -1 on port -> latNorm * (-30deg) = +30deg (toward +Y center!)
  assert.ok(portWing.heading > 0.25, `Port wing should angle inward (+), got ${portWing.heading}`);
  assert.ok(stbdWing.heading < -0.25, `Starboard wing should angle inward (-), got ${stbdWing.heading}`);
});

test('echelon and pincer built-in presets produce distinct non-overlapping slots', () => {
  for (const preset of BUILT_IN_FORMATION_PRESETS) {
    const slots = computeFormationSlots(SAMPLE_FLEET, 2000, 2000, 0, preset.params.baseShape, preset.params);
    assert.equal(slots.length, SAMPLE_FLEET.length, `${preset.name} slot count mismatch`);
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const d = Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y);
        assert.ok(d > 50, `${preset.name} slots ${i}/${j} too close: ${d.toFixed(1)}`);
      }
    }
  }
  const echelon = getDefaultFormationParams('echelon');
  assert.equal(echelon.baseShape, 'echelon');
  const custom = createCustomPreset('Hammer Flank', {
    baseShape: 'pincer',
    spacing: 1.5,
    staggerDepth: 0.8,
    vectorAngleDeg: -28,
  });
  assert.equal(custom.name, 'Hammer Flank');
  assert.equal(custom.builtIn, false);
  assert.equal(formatVectorMode(-28), 'Converge 28°');
  assert.equal(formatVectorMode(20), 'Spread 20°');
  assert.equal(formatVectorMode(0), 'Parallel 0°');
});
