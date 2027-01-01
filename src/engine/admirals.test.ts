import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIRAL_BY_ID,
  ADMIRAL_HIERARCHY,
  ADMIRAL_HIERARCHY_ORDER,
  ADMIRALS,
  getAdmiralProfile,
  getAdmiralUnlockTech,
  getCommandShipUnitId,
  getDefaultAdmiralId,
  getFactionAdmirals,
  getFleetAdmiralIds,
  getFleetCommandCap,
  isAdmiralRoleUnlocked,
} from './admirals';
import {
  applyBattleResultToCampaign,
  buildBattleForSector,
  buildDeepSpaceBattle,
  combineFleetsInSector,
  createInitialCampaign,
  queueUnitBuild,
  recruitAdmiral,
  splitAdmiralFromFleet,
} from './campaign';
import { calculateFactionFleetCap, calculateFactionIncomeBreakdown, calculateFleetSupplyUsed } from './rules';
import { BattleSimulation } from './simulation';
import { UNITS } from '../data/units';
import { TECH_TREE } from '../data/techTree';
import { DEFAULT_SCROLL_SENSITIVITY, sanitizeGraphicsSettings } from '../render3d/graphicsSettings';

test('all 240 portraits map to valid 5-tier Admiral profiles across all 5 factions', () => {
  assert.equal(ADMIRALS.length, 240);
  assert.deepEqual(ADMIRAL_HIERARCHY_ORDER, ['soldier', 'pilot', 'admin', 'command', 'gov']);

  for (const faction of ['thanaric', 'vanati', 'xyntaria', 'dronos', 'kurax'] as const) {
    const list = getFactionAdmirals(faction);
    const expectedCount = faction === 'dronos' ? 40 : 50;
    assert.equal(list.length, expectedCount, `${faction} must have ${expectedCount} officers`);
    for (const adm of list) {
      assert.ok(adm.name.length > 0);
      assert.ok(adm.src.startsWith(`/assets/portraits/${faction}/`));
      assert.ok(adm.perkLabels.length > 0, `${adm.id} must have perk labels`);
      assert.ok(adm.hireCost > 0);
      assert.ok(adm.maxCommandPoints > 0);
    }
    const defId = getDefaultAdmiralId(faction, 0);
    assert.ok(ADMIRAL_BY_ID[defId], `Missing default admiral ${defId}`);
    assert.equal(ADMIRAL_BY_ID[defId].role, 'soldier', 'Starter Admiral must be Rank 1 Soldier');
    assert.equal(ADMIRAL_HIERARCHY.soldier.defaultUnlocked, true);
    assert.equal(isAdmiralRoleUnlocked(faction, 'soldier', []), true);
    for (const lockedRole of ['pilot', 'admin', 'command', 'gov'] as const) {
      assert.equal(isAdmiralRoleUnlocked(faction, lockedRole, []), false, `${lockedRole} must start locked`);
      const tech = getAdmiralUnlockTech(faction, lockedRole);
      assert.ok(tech, `Missing unlock tech for ${faction} ${lockedRole}`);
      assert.equal(isAdmiralRoleUnlocked(faction, lockedRole, [tech.id]), true);
    }
    const cmdDef = UNITS[getCommandShipUnitId(faction)];
    assert.ok(cmdDef && cmdDef.isCommandShip, `Missing command ship for ${faction}`);
    assert.equal(cmdDef.fleetSupply, 0, 'Command ship must cost 0 command points');
  }
});

test('recruitAdmiral enforces credits, tech lock, spawns Command Ship, and expands per-Admiral fleet cap', () => {
  const c = createInitialCampaign('vanati', 'normal');
  const starterFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  assert.equal(getFleetAdmiralIds(starterFleet).length, 1);
  assert.ok(starterFleet.ships.some((s) => UNITS[s.unitId]?.isCommandShip), 'Starter fleet must include Command Ship');

  const baseCap = calculateFactionFleetCap(c, 'vanati');
  assert.equal(baseCap, ADMIRAL_HIERARCHY.soldier.maxCommandPoints);

  // Pilot rank is locked before researching its Commission tech
  const lockedPilot = recruitAdmiral(c, 'vanati', 'vanati_pilot_0', 'vanati_prime');
  assert.ok(lockedPilot.error?.includes('Locked'));

  // Recruiting a second Soldier costs credits and adds +16 Command Cap + Command Ship
  c.credits.vanati = 1000;
  const secondSoldierId = getDefaultAdmiralId('vanati', 1);
  const hireRes = recruitAdmiral(c, 'vanati', secondSoldierId, 'vanati_prime');
  assert.equal(hireRes.error, null);
  assert.ok(hireRes.fleetId);
  assert.equal(c.credits.vanati, 1000 - ADMIRAL_HIERARCHY.soldier.hireCost);
  assert.equal(calculateFactionFleetCap(c, 'vanati'), ADMIRAL_HIERARCHY.soldier.maxCommandPoints * 2);

  // Unlocking Pilot tech allows hiring a Pilot Admiral with higher cap
  const pilotTech = getAdmiralUnlockTech('vanati', 'pilot')!;
  c.completedResearch.vanati.push(pilotTech.id);
  const pilotRes = recruitAdmiral(c, 'vanati', 'vanati_pilot_0', 'vanati_prime');
  assert.equal(pilotRes.error, null);
  assert.equal(
    calculateFactionFleetCap(c, 'vanati'),
    ADMIRAL_HIERARCHY.soldier.maxCommandPoints * 2 + ADMIRAL_HIERARCHY.pilot.maxCommandPoints
  );
});

test('combineFleetsInSector and splitAdmiralFromFleet work like Total War: Three Kingdoms', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  c.credits.thanaric = 5000;
  c.completedResearch.thanaric.push(...TECH_TREE.thanaric.map((t) => t.id));
  const secondAdm = 'thanaric_command_0';
  const hireRes = recruitAdmiral(c, 'thanaric', secondAdm, 'thanaric_prime');
  assert.equal(hireRes.error, null);

  const fCountBefore = c.fleets.filter((f) => f.faction === 'thanaric' && f.sectorId === 'thanaric_prime').length;
  assert.equal(fCountBefore, 2);

  const combineErr = combineFleetsInSector(c, 'thanaric', 'thanaric_prime');
  assert.equal(combineErr, null);
  const combined = c.fleets.find((f) => f.faction === 'thanaric' && f.sectorId === 'thanaric_prime')!;
  assert.equal(getFleetAdmiralIds(combined).length, 2);
  assert.equal(
    getFleetCommandCap(combined),
    ADMIRAL_HIERARCHY.soldier.maxCommandPoints + ADMIRAL_HIERARCHY.command.maxCommandPoints
  );
  assert.equal(
    combined.ships.filter((s) => UNITS[s.unitId]?.isCommandShip).length,
    2,
    'Combined fleet must carry both Command Ships'
  );

  // Split the Command Admiral back out
  const splitRes = splitAdmiralFromFleet(c, combined.id, secondAdm);
  assert.equal(splitRes.error, null);
  const detached = c.fleets.find((f) => f.id === splitRes.fleetId)!;
  assert.deepEqual(getFleetAdmiralIds(detached), [secondAdm]);
  assert.equal(detached.ships.filter((s) => s.admiralId === secondAdm && UNITS[s.unitId]?.isCommandShip).length, 1);
  assert.equal(getFleetAdmiralIds(combined).length, 1);
  assert.equal(combined.ships.filter((s) => UNITS[s.unitId]?.isCommandShip).length, 1);
});

test('ship building requires an Admiral stationed at the world and enforces per-fleet command cap', () => {
  const c = createInitialCampaign('xyntaria', 'normal');
  c.credits.xyntaria = 50000;
  c.alloys.xyntaria = 50000;
  // Remove starter fleet -> cannot build ships with zero Admirals
  c.fleets = c.fleets.filter((f) => f.faction !== 'xyntaria');
  c.hiredAdmirals!.xyntaria = [];
  assert.equal(calculateFactionFleetCap(c, 'xyntaria'), 0);
  const noAdmErr = queueUnitBuild(c, 'xyntaria', 'swift', 'xyntaria_prime');
  assert.ok(noAdmErr?.toLowerCase().includes('admiral'));

  // Command ships cannot be built directly at shipyards
  const cmdBuildErr = queueUnitBuild(c, 'xyntaria', 'xyntaria_command_ship', 'xyntaria_prime');
  assert.ok(cmdBuildErr);

  // Hire a Soldier Admiral (cap 16) and fill it with warships
  const admId = getDefaultAdmiralId('xyntaria', 0);
  const hire = recruitAdmiral(c, 'xyntaria', admId, 'xyntaria_prime');
  assert.equal(hire.error, null);
  const fleet = c.fleets.find((f) => f.id === hire.fleetId)!;
  assert.equal(calculateFleetSupplyUsed(fleet, c.buildQueues.xyntaria), 0);

  let built = 0;
  let lastErr: string | null = null;
  for (let i = 0; i < 20; i++) {
    const err = queueUnitBuild(c, 'xyntaria', 'swift', 'xyntaria_prime', fleet.id);
    if (err) {
      lastErr = err;
      break;
    }
    built++;
  }
  assert.ok(built > 0);
  assert.ok(lastErr?.toLowerCase().includes('command point limit'));
});

test('Command Ships spawn backline, project morale, drop morale on death, and remove KIA Admiral from campaign', () => {
  const c = createInitialCampaign('vanati', 'normal');
  const pFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  const starterAdm = getFleetAdmiralIds(pFleet)[0];

  // Admin upkeep check
  const adminFleet = { ...pFleet, admiralId: 'vanati_admin_0', admiralIds: ['vanati_admin_0'] };
  const baseUpkeep = calculateFactionIncomeBreakdown({ ...c, fleets: [{ ...pFleet, admiralId: null, admiralIds: [] }] }, 'vanati').upkeep;
  const adminUpkeep = calculateFactionIncomeBreakdown({ ...c, fleets: [adminFleet] }, 'vanati').upkeep;
  assert.ok(adminUpkeep < baseUpkeep, 'Admin Admiral should reduce fleet upkeep');

  // Verify backline spawn in sector battle
  const battle = buildBattleForSector(c, 'vanati_prime');
  const pCmd = battle.ships.find((s) => s.faction === 'vanati' && s.isCommandShip)!;
  const pLine = battle.ships.filter((s) => s.faction === 'vanati' && !s.isCommandShip && UNITS[s.unitId].shipClass !== 'base' && !UNITS[s.unitId].isStarfighter);
  assert.ok(pCmd, 'Command Ship must spawn in battle');
  assert.equal(pCmd.admiralId, starterAdm);
  const avgLineX = pLine.reduce((acc, s) => acc + s.x, 0) / Math.max(1, pLine.length);
  assert.ok(pCmd.x < avgLineX, 'Player Command Ship must spawn behind the frontline');

  // Verify morale drops and killFeed logs FALL when Command Ship is destroyed
  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
    isDeepSpace: true,
    playerAdmiralIds: ['vanati_gov_0'],
    enemyAdmiralIds: ['thanaric_soldier_0'],
  });
  const eCmd = sim.spawnShip('thanaric_command_ship', 'thanaric', 1100, 1000, Math.PI, { admiralId: 'thanaric_soldier_0' })!;
  const killer = sim.spawnShip('alpha', 'vanati', 980, 1000, 0)!;
  eCmd.shield = 0;
  eCmd.armor = 5;
  eCmd.hull = 10;
  for (let i = 0; i < 60; i++) {
    sim.step(0.05);
    if (sim.fallenAdmiralIds.includes('thanaric_soldier_0')) break;
  }
  assert.ok(killer.damageDealt > 0);
  assert.ok(sim.fallenAdmiralIds.includes('thanaric_soldier_0'), 'Fallen Command Ship must record Admiral ID');
  assert.ok(sim.morale.thanaric < 80, 'Losing Command Ship must drop faction morale sharply');
  assert.ok(sim.killFeed.some((k) => k.admiralName?.includes('(FALL)')), 'Kill feed must announce fallen Admiral');

  // Verify surviving Command Ship keeps Admiral while losing Command Ship removes Admiral from hiredAdmirals
  const eFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  const eAdm = getFleetAdmiralIds(eFleet)[0];
  c.pendingBattleKind = 'deep_space';
  c.pendingBattleFleetIds = [pFleet.id, eFleet.id];
  const deepSim = buildDeepSpaceBattle(c, pFleet.id, eFleet.id, 'Test Clash');
  // Simulate enemy Command Ship destroyed while player Command Ship survives
  deepSim.ships = deepSim.ships.filter((s) => !(s.faction === 'thanaric' && s.isCommandShip));
  deepSim.winner = 'vanati';
  applyBattleResultToCampaign(c, pFleet.sectorId, deepSim.getSummary()!);
  assert.ok(c.hiredAdmirals?.vanati.includes(starterAdm), 'Surviving Admiral remains hired');
  assert.ok(!c.hiredAdmirals?.thanaric.includes(eAdm), 'Destroyed Command Ship kills Admiral in action');

  // Verify gov profile still buffs shield in battle
  const govProfile = getAdmiralProfile('vanati_gov_0')!;
  const simNoAdm = new BattleSimulation({ playerFaction: 'vanati', enemyFaction: 'thanaric', difficulty: 'normal' });
  const simWithAdm = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
    playerAdmiralIds: [govProfile.id],
  });
  assert.ok(
    simWithAdm.spawnShip('aegis', 'vanati', 500, 500, 0)!.maxShield >
      simNoAdm.spawnShip('aegis', 'vanati', 500, 500, 0)!.maxShield
  );

  // Scroll sensitivity defaults remain preserved at 1.8
  assert.equal(DEFAULT_SCROLL_SENSITIVITY, 1.8);
  assert.equal(sanitizeGraphicsSettings({}).scrollSensitivity, 1.8);
});
