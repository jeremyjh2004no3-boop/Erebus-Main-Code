import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CODEX_FACTIONS,
  CODEX_FACTION_ORDER,
  CODEX_OVERVIEW,
  CODEX_RANK_LADDER,
  getTechName,
  searchCodexEntries,
  validateCodexReferences,
} from './codex';
import { PORTRAITS } from './portraits';

test('all Codex unit, sector, and tech references resolve to real game definitions', () => {
  const result = validateCodexReferences();
  assert.deepEqual(result.missingUnits, []);
  assert.deepEqual(result.missingSectors, []);
  assert.deepEqual(result.missingTechs, []);
  assert.equal(result.valid, true);
});

test('all five faction dossiers contain full lore, doctrines, leaders with portraits, and command ships', () => {
  assert.deepEqual(CODEX_FACTION_ORDER, ['thanaric', 'xyntaria', 'vanati', 'dronos', 'kurax']);

  for (const fid of CODEX_FACTION_ORDER) {
    const d = CODEX_FACTIONS[fid];
    assert.ok(d.overviewParagraphs.length >= 2);
    assert.ok(d.timeline.length >= 5);
    assert.ok(d.doctrines.length >= 4);
    assert.ok(d.figures.length >= 3);
    assert.ok(d.vessels.length >= 5);

    // Every faction's Admiral Command Ship must be documented
    assert.ok(d.vessels.some((v) => v.unitId === `${fid}_command_ship`));

    // Verify portrait files exist on disk under public/
    for (const fig of d.figures) {
      const diskPath = path.join(process.cwd(), 'public', fig.portraitSrc.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing portrait file: ${diskPath}`);
    }

    // Verify linked tech names resolve cleanly (not raw fallback IDs)
    for (const doc of d.doctrines) {
      for (const tid of doc.relatedTechIds) {
        const name = getTechName(tid);
        assert.notEqual(name, tid, `Tech name did not resolve for ${tid}`);
      }
    }
  }
});

test('searchCodexEntries finds lore, ships, and eras across all factions and rejects blank input', () => {
  assert.deepEqual(searchCodexEntries('   '), []);

  const vanatiHits = searchCodexEntries('Jungseol');
  assert.ok(vanatiHits.some((r) => r.tab === 'vanati'));

  const xyntariaHits = searchCodexEntries('Providence');
  assert.ok(xyntariaHits.some((r) => r.tab === 'xyntaria' && r.category === 'Vessel'));

  const thanaricHits = searchCodexEntries('Thanarite');
  assert.ok(thanaricHits.some((r) => r.tab === 'thanaric'));

  const dronosHits = searchCodexEntries('PR-1-M3');
  assert.ok(dronosHits.some((r) => r.tab === 'dronos'));

  const overviewHits = searchCodexEntries('Obsidian Maw');
  assert.ok(overviewHits.some((r) => r.tab === 'overview'));
});

test('Codex overview and rank ladder align with the 5-tier Admiral hierarchy', () => {
  assert.equal(CODEX_RANK_LADDER.length, 5);
  assert.deepEqual(
    CODEX_RANK_LADDER.map((r) => r.role),
    ['soldier', 'pilot', 'admin', 'command', 'gov'],
  );
  assert.equal(CODEX_OVERVIEW.doctrineComparison.length, 5);
  assert.equal(CODEX_OVERVIEW.keyWorlds.length, 9);

  // Confirm Vanati rename consistency
  const serialized = JSON.stringify({ CODEX_OVERVIEW, CODEX_FACTIONS }).toLowerCase();
  assert.equal(serialized.includes('vantex'), false);

  // Confirm renewed canonical lore names and capitals appear across dossiers
  for (const term of [
    'Dieter Xeraphen',
    'Foinix',
    'Imperial Ironclad Warfare',
    'Choi Taegyu',
    'Daeseol',
    'Sinbiloun',
    'Sintra Nova',
    'Automated Carrier Warfare',
    'Alexander Renaud',
    'Eudora',
    'Old World',
    'Unified Fleet Operations',
  ]) {
    assert.ok(searchCodexEntries(term).length > 0, `Expected codex search hit for canonical lore term: ${term}`);
  }
});

test('portraits and codex eliminate duplicate Gorath and Valerian Krov mismatches', () => {
  const thGov = PORTRAITS.find((p) => p.id === 'thanaric_gov_0');
  const xyGov = PORTRAITS.find((p) => p.id === 'xyntaria_gov_0');
  const thCmd = PORTRAITS.find((p) => p.id === 'thanaric_command_0');
  const thAdm = PORTRAITS.find((p) => p.id === 'thanaric_admin_0');
  const xyAdm = PORTRAITS.find((p) => p.id === 'xyntaria_admin_0');

  assert.equal(thGov?.name, 'Emperor Dieter Xeraphen');
  assert.equal(xyGov?.name, 'President Alexander Renaud');
  assert.equal(thCmd?.name, 'Grand Marshal Gorath');
  assert.notEqual(thAdm?.name, xyAdm?.name);

  for (const p of PORTRAITS) {
    assert.ok(!p.name.toLowerCase().includes('valerian krov'), `Unexpected Valerian Krov mismatch on ${p.id}`);
    if (p.faction === 'xyntaria') {
      assert.ok(!p.name.toLowerCase().includes('gorath'), `Xyntaria portrait ${p.id} must not duplicate Thanaric Gorath`);
    }
  }
  const xyFigNames = CODEX_FACTIONS.xyntaria.figures.map((f) => f.name.toLowerCase());
  assert.ok(xyFigNames.every((n) => !n.includes('gorath') && !n.includes('valerian krov')));
});
