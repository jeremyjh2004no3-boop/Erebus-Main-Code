import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_UNIT_IDS, UNITS } from '../data/units';
import {
  buildGalleryClassSections,
  compareGalleryUnitsByClassAndFaction,
  getGalleryClassCounts,
  resolveGalleryClassTier,
} from './shipGalleryOrder';

test('all playable ships resolve to a valid gallery class tier and preserve all 120 units', () => {
  const allPlayable = PLAYABLE_UNIT_IDS.map((id) => UNITS[id]).filter(Boolean);
  assert.equal(allPlayable.length, PLAYABLE_UNIT_IDS.length);

  const counts = getGalleryClassCounts(allPlayable, 'all', '');
  const sumTiers =
    counts.command +
    counts.capital +
    counts.cruiser +
    counts.frigate +
    counts.corvette +
    counts.strike;
  assert.equal(sumTiers, counts.all);
  assert.equal(counts.command, 10); // 5 command ships + 5 home starbases
  assert.equal(counts.capital, 20); // Strictly 4 Capitals per faction across all 5 factions
  const defaultCounts = getGalleryClassCounts(
    allPlayable.filter((u) => u.faction !== 'kurax'),
    'all',
    '',
  );
  assert.equal(defaultCounts.capital, 16); // Strictly 4 Capitals per default faction across 4 factions
});

test('gallery ordering organizes ships strictly by class tier and faction rather than file insertion order', () => {
  const allPlayable = PLAYABLE_UNIT_IDS.map((id) => UNITS[id]).filter(Boolean);
  const sections = buildGalleryClassSections(allPlayable, 'all', 'all', '');

  assert.deepEqual(
    sections.map((s) => s.meta.id),
    ['command', 'capital', 'cruiser', 'frigate', 'corvette', 'strike'],
  );

  // Command ships & starbases are first, ordered thanaric -> xyntaria -> vanati -> dronos -> kurax
  const cmdSection = sections[0];
  assert.deepEqual(
    cmdSection.units.map((u) => u.id),
    [
      'thanaric_command_ship',
      'thanaric_base',
      'xyntaria_command_ship',
      'xyntaria_base',
      'vanati_command_ship',
      'vanati_base',
      'dronos_command_ship',
      'dronos_base',
      'kurax_command_ship',
      'kurax_base',
    ],
  );

  // Strictly 4 Capital ships per faction across all 5 factions
  const capitalSection = sections.find((s) => s.meta.id === 'capital')!;
  for (const fac of ['thanaric', 'xyntaria', 'vanati', 'dronos', 'kurax'] as const) {
    assert.equal(
      capitalSection.units.filter((u) => u.faction === fac).length,
      4,
      `Expected strictly 4 Capitals for ${fac}`,
    );
  }
  const thanaricCapitals = capitalSection.units.filter((u) => u.faction === 'thanaric');
  assert.deepEqual(
    thanaricCapitals.map((u) => u.id),
    ['voran', 'imperator', 'skaar', 'aurelius'],
  );

  const vanatiCapitals = capitalSection.units.filter((u) => u.faction === 'vanati');
  assert.deepEqual(
    vanatiCapitals.map((u) => u.id),
    ['meridian', 'zanshin', 'zephyr', 'alpha'],
  );

  const kuraxCapitals = capitalSection.units.filter((u) => u.faction === 'kurax');
  assert.deepEqual(
    kuraxCapitals.map((u) => u.id),
    ['kel_oss', 'gor_maw', 'mal_oss', 'vex_vec'],
  );

  // Mars Destroyer and Zanshin Carrier reside cleanly in the Cruiser / Battlecruiser / Escort Carrier tier
  assert.equal(resolveGalleryClassTier(UNITS['mars']), 'cruiser');
  assert.equal(resolveGalleryClassTier(UNITS['zanshin_carrier']), 'cruiser');

  // Strike craft are in the final tier: bombers before interceptors/fighters
  const strikeUnits = sections.find((s) => s.meta.id === 'strike')!.units;
  const dronosStrike = strikeUnits.filter((u) => u.faction === 'dronos');
  assert.ok(dronosStrike.length >= 2);
  assert.equal(dronosStrike[0].shipClass, 'bomber');
});

test('sorting result is invariant to input array permutation (no latest-ship chronology bias)', () => {
  const forward = PLAYABLE_UNIT_IDS.map((id) => UNITS[id]).sort(
    compareGalleryUnitsByClassAndFaction,
  );
  const reversed = [...PLAYABLE_UNIT_IDS]
    .reverse()
    .map((id) => UNITS[id])
    .sort(compareGalleryUnitsByClassAndFaction);

  assert.deepEqual(
    forward.map((u) => u.id),
    reversed.map((u) => u.id),
  );
});
