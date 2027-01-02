import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIRALS,
  ADMIRAL_HIERARCHY_ORDER,
  getVisibleAdmiralsForDirectory,
  getVisibleFactionsForDirectory,
} from '../engine/admirals.ts';
import { ADMIRAL_CODEX, getAdmiralCodexEntry } from './admiralCodex.ts';

describe('Admiral Codex Directory', () => {
  it('covers all admirals across all 5 ranks and keeps Codex Entry, History, and Biography empty', () => {
    const ranksSeen = new Set(ADMIRALS.map((a) => a.role));
    for (const r of ADMIRAL_HIERARCHY_ORDER) {
      assert.equal(ranksSeen.has(r), true, `Expected admirals in rank ${r}`);
    }

    for (const adm of ADMIRALS) {
      assert.ok(adm.id in ADMIRAL_CODEX, `Expected ${adm.id} in ADMIRAL_CODEX`);
      const entry = getAdmiralCodexEntry(adm.id);
      assert.equal(entry.codexEntry, '');
      assert.equal(entry.history, '');
      assert.equal(entry.biography, '');
    }
  });

  it('excludes Kuraxian admirals and Kurax faction when Dev Mode is offline, and reveals them when online', () => {
    const expectedNonKurax = ADMIRALS.filter((a) => a.faction !== 'kurax').length;
    const offAdmirals = getVisibleAdmiralsForDirectory(false);
    const offFactions = getVisibleFactionsForDirectory(false);
    assert.equal(offFactions.includes('kurax'), false);
    assert.equal(offFactions.length, 4);
    assert.equal(offAdmirals.some((a) => a.faction === 'kurax'), false);
    assert.equal(offAdmirals.length, expectedNonKurax);

    const onAdmirals = getVisibleAdmiralsForDirectory(true);
    const onFactions = getVisibleFactionsForDirectory(true);
    assert.equal(onFactions.includes('kurax'), true);
    assert.equal(onFactions.length, 5);
    assert.equal(onAdmirals.some((a) => a.faction === 'kurax'), true);
    assert.equal(onAdmirals.length, ADMIRALS.length);
  });
});
