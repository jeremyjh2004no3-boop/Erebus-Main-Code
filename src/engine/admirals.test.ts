import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIRAL_BY_ID,
  ADMIRALS,
  assignAdmiralToFleet,
  getAdmiralProfile,
  getDefaultAdmiralId,
  getFactionAdmirals,
} from './admirals';
import {
  applyBattleResultToCampaign,
  buildDeepSpaceBattle,
  createInitialCampaign,
  mergeFleetsInSector,
} from './campaign';
import { calculateFactionIncomeBreakdown } from './rules';
import { BattleSimulation } from './simulation';

test('all 150 portraits map to valid Admiral profiles with role perks across all 3 factions', () => {
  assert.equal(ADMIRALS.length, 150);
  for (const faction of ['thanaric', 'vanati', 'xyntaria'] as const) {
    const list = getFactionAdmirals(faction);
    assert.equal(list.length, 50, `${faction} must have 50 officers`);
    for (const adm of list) {
      assert.ok(adm.name.length > 0);
      assert.ok(adm.src.startsWith(`/assets/portraits/${faction}/`));
      assert.ok(adm.perkLabels.length > 0, `${adm.id} must have perk labels`);
    }
    const defId = getDefaultAdmiralId(faction, 0);
    assert.ok(ADMIRAL_BY_ID[defId], `Missing default admiral ${defId}`);
  }
});

test('assignAdmiralToFleet enforces faction matching and unique fleet assignment', () => {
  const c = createInitialCampaign('vanati', 'normal');
  const pFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  const secondFleet = {
    ...pFleet,
    id: 'flt_vanati_2',
    admiralId: null,
    ships: pFleet.ships.slice(0, 1),
  };
  c.fleets.push(secondFleet);

  // Reject hostile officer
  const wrongFactionErr = assignAdmiralToFleet(c, pFleet.id, 'thanaric_command_0');
  assert.ok(wrongFactionErr);

  // Reassigning an active officer from fleet 1 to fleet 2 clears fleet 1
  const targetAdm = 'vanati_pilot_0';
  assert.equal(assignAdmiralToFleet(c, pFleet.id, targetAdm), null);
  assert.equal(pFleet.admiralId, targetAdm);

  assert.equal(assignAdmiralToFleet(c, secondFleet.id, targetAdm), null);
  assert.equal(pFleet.admiralId, null);
  assert.equal(secondFleet.admiralId, targetAdm);

  // Merging fleets preserves assigned Admiral
  mergeFleetsInSector(c, 'vanati', 'vanati_prime');
  const merged = c.fleets.find((f) => f.faction === 'vanati' && f.sectorId === 'vanati_prime')!;
  assert.equal(merged.admiralId, targetAdm);
});

test('Admin Admirals reduce fleet upkeep and Command/Gov Admirals buff BattleSimulation stats', () => {
  const c = createInitialCampaign('vanati', 'normal');
  const pFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  pFleet.admiralId = null;
  const baseUpkeep = calculateFactionIncomeBreakdown(c, 'vanati').upkeep;

  pFleet.admiralId = 'vanati_admin_0';
  const adminUpkeep = calculateFactionIncomeBreakdown(c, 'vanati').upkeep;
  assert.ok(adminUpkeep < baseUpkeep, 'Admin Admiral should reduce fleet upkeep');

  const govProfile = getAdmiralProfile('vanati_gov_0')!;
  const simNoAdm = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });
  const simWithAdm = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
    playerAdmiralId: govProfile.id,
  });
  const baseShip = simNoAdm.spawnShip('aegis', 'vanati', 500, 500, 0)!;
  const admShip = simWithAdm.spawnShip('aegis', 'vanati', 500, 500, 0)!;
  assert.ok(admShip.maxShield > baseShip.maxShield, 'Gov Admiral must boost ship maxShield in battle');
  assert.equal(simWithAdm.playerAdmiralId, govProfile.id);

  // Deep-space battle & post-battle persistence preserve Admiral ID
  const eFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  pFleet.admiralId = 'vanati_command_1';
  c.pendingBattleKind = 'deep_space';
  c.pendingBattleFleetIds = [pFleet.id, eFleet.id];
  const deepSim = buildDeepSpaceBattle(c, pFleet.id, eFleet.id, 'Test Clash');
  assert.equal(deepSim.playerAdmiralId, 'vanati_command_1');
  deepSim.winner = 'vanati';
  const summary = deepSim.getSummary()!;
  applyBattleResultToCampaign(c, pFleet.sectorId, summary);
  const surviving = c.fleets.find((f) => f.faction === 'vanati')!;
  assert.equal(surviving.admiralId, 'vanati_command_1');
});
