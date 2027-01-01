import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal in-memory localStorage polyfill for Node unit tests
function installMockStorage(): Map<string, string> {
  const store = new Map<string, string>();
  const mock = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });
  return store;
}

import {
  CAMPAIGN_SLOT_COUNT,
  clearCampaignSave,
  createInitialCampaign,
  findFirstEmptyCampaignSlot,
  getActiveCampaignSlot,
  hasAnyCampaignSave,
  listCampaignSlots,
  loadCampaignFromStorage,
  resetCampaignSlotCache,
  saveCampaignToStorage,
  setActiveCampaignSlot,
} from './campaign';

test('supports 3 completely independent campaign save slots', () => {
  installMockStorage();
  resetCampaignSlotCache();

  assert.equal(CAMPAIGN_SLOT_COUNT, 3);
  assert.equal(hasAnyCampaignSave(), false);
  assert.equal(findFirstEmptyCampaignSlot(), 0);

  const c0 = createInitialCampaign('thanaric', 'normal');
  const c1 = createInitialCampaign('xyntaria', 'hard');
  const c2 = createInitialCampaign('dronos', 'easy');
  c0.credits.thanaric = 11111;
  c1.credits.xyntaria = 22222;
  c2.credits.dronos = 33333;

  saveCampaignToStorage(c0, 0);
  assert.equal(findFirstEmptyCampaignSlot(), 1);
  saveCampaignToStorage(c1, 1);
  assert.equal(findFirstEmptyCampaignSlot(), 2);
  saveCampaignToStorage(c2, 2);

  assert.equal(hasAnyCampaignSave(), true);

  const summaries = listCampaignSlots();
  assert.equal(summaries.length, 3);
  assert.equal(summaries[0].empty, false);
  assert.equal(summaries[0].playerFaction, 'thanaric');
  assert.equal(summaries[0].credits, 11111);
  assert.equal(summaries[1].playerFaction, 'xyntaria');
  assert.equal(summaries[1].difficulty, 'hard');
  assert.equal(summaries[1].credits, 22222);
  assert.equal(summaries[2].playerFaction, 'dronos');
  assert.equal(summaries[2].difficulty, 'easy');
  assert.equal(summaries[2].credits, 33333);

  // Loading an explicit slot sets it as active without touching the other slots
  const loaded1 = loadCampaignFromStorage(1);
  assert.equal(loaded1?.playerFaction, 'xyntaria');
  assert.equal(getActiveCampaignSlot(), 1);

  // Saving without specifying a slot writes to the active slot (slot 1)
  loaded1!.credits.xyntaria = 99999;
  saveCampaignToStorage(loaded1!);
  assert.equal(loadCampaignFromStorage(0)?.credits.thanaric, 11111);
  assert.equal(loadCampaignFromStorage(1)?.credits.xyntaria, 99999);
  assert.equal(loadCampaignFromStorage(2)?.credits.dronos, 33333);

  // Deleting slot 1 leaves slots 0 and 2 intact and frees slot 1
  clearCampaignSave(1);
  assert.equal(hasAnyCampaignSave(), true);
  assert.equal(findFirstEmptyCampaignSlot(), 1);
  const afterDel = listCampaignSlots();
  assert.equal(afterDel[0].empty, false);
  assert.equal(afterDel[1].empty, true);
  assert.equal(afterDel[2].empty, false);

  // Clearing remaining slots makes hasAnyCampaignSave false
  clearCampaignSave(0);
  clearCampaignSave(2);
  assert.equal(hasAnyCampaignSave(), false);
});

test('migrates legacy single-slot campaign save into slot 0 automatically', () => {
  const store = installMockStorage();
  resetCampaignSlotCache();

  const legacy = createInitialCampaign('vanati', 'normal');
  legacy.credits.vanati = 44444;
  store.set('erebus_conflict_campaign_save_v1', JSON.stringify(legacy));

  assert.equal(hasAnyCampaignSave(), true);
  assert.equal(store.has('erebus_conflict_campaign_save_v1'), false);

  const loaded = loadCampaignFromStorage(0);
  assert.equal(loaded?.playerFaction, 'vanati');
  assert.equal(loaded?.credits.vanati, 44444);
  assert.equal(findFirstEmptyCampaignSlot(), 1);
});

test('handles corrupt JSON in a save slot gracefully without affecting other slots', () => {
  const store = installMockStorage();
  resetCampaignSlotCache();

  store.set('erebus_conflict_campaign_slot_0_v1', '{not valid json!!!');
  const valid = createInitialCampaign('thanaric', 'hard');
  saveCampaignToStorage(valid, 2);
  setActiveCampaignSlot(0);

  const summaries = listCampaignSlots();
  assert.equal(summaries[0].empty, true);
  assert.equal(summaries[1].empty, true);
  assert.equal(summaries[2].empty, false);
  assert.equal(summaries[2].playerFaction, 'thanaric');

  // Default load falls back gracefully from empty/corrupt slot 0 to valid slot 2
  const fallback = loadCampaignFromStorage();
  assert.equal(fallback?.playerFaction, 'thanaric');
  assert.equal(getActiveCampaignSlot(), 2);
});
