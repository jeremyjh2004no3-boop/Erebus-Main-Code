import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { doesSettingMatch, getMatchingCategories } from './settingsSearch.ts';

describe('Settings Search Navigation', () => {
  it('matches multi-word queries case-insensitively across title, description, and keywords', () => {
    assert.equal(
      doesSettingMatch('scroll zoom', 'Scroll Zoom Sensitivity', 'Adjust mouse wheel speed', 'camera'),
      true,
    );
    assert.equal(
      doesSettingMatch('kurax dev', 'Enable Dev Mode', 'Reveals Kuraxian Admirals', 'developer'),
      true,
    );
    assert.equal(doesSettingMatch('bloom xyz', 'Selective HDR Bloom', 'Glow', 'bloom'), false);
  });

  it('resolves matching categories across all 6 settings groups', () => {
    const all = getMatchingCategories('');
    assert.equal(all.size, 6);

    const devMatches = getMatchingCategories('kurax');
    assert.equal(devMatches.has('system'), true);
    assert.equal(devMatches.has('audio'), false);

    const bloomMatches = getMatchingCategories('bloom');
    assert.equal(bloomMatches.has('graphics'), true);
    assert.equal(bloomMatches.size, 1);

    const zoomMatches = getMatchingCategories('zoom');
    assert.equal(zoomMatches.has('camera'), true);
  });
});
