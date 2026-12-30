import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleSimulation } from './simulation';
import { getCommandShipUnitId } from './admirals';

test('selecting all units and delegating overflows excess command points into other alive admirals', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
  });
  sim.ships.length = 0;

  const cmdUnitId = getCommandShipUnitId('thanaric');
  const soldierId = 'thanaric_soldier_0'; // cap 16
  const pilotId = 'thanaric_pilot_0'; // cap 24
  const adminId = 'thanaric_admin_0'; // cap 34
  sim.playerAdmiralIds = [soldierId, pilotId, adminId];

  const cmd1 = sim.spawnShip(cmdUnitId, 'thanaric', 500, 1800, 0, { admiralId: soldierId });
  const cmd2 = sim.spawnShip(cmdUnitId, 'thanaric', 500, 2100, 0, { admiralId: pilotId });
  const cmd3 = sim.spawnShip(cmdUnitId, 'thanaric', 500, 2400, 0, { admiralId: adminId });
  assert.ok(cmd1 && cmd2 && cmd3);

  // Spawn 7 Praetor cruisers (4 supply each = 28 supply, 0 hangars):
  // soldierId fits 4 (16/16), remaining 3 (12 pts) must immediately overflow to pilotId (12/24).
  for (let i = 0; i < 7; i++) {
    sim.spawnShip('praetor', 'thanaric', 1000, 1300 + i * 200, 0);
  }

  sim.selectAllPlayerUnits();
  const res = sim.delegateSelectedToAdmiral(soldierId);

  assert.equal(res.skipped, 0, 'Combined cap (16+24+34=74) easily holds 28 pts; 0 should be skipped');
  assert.equal(res.assigned, 7);
  assert.equal(res.overflowAssigned, 3);
  assert.equal(res.usedPoints, 16);
  assert.equal(res.cap, 16);

  const statuses = sim.getBattleAdmirals('thanaric');
  const sStat = statuses.find((a) => a.admiralId === soldierId)!;
  const pStat = statuses.find((a) => a.admiralId === pilotId)!;
  assert.equal(sStat.usedPoints, 16);
  assert.equal(pStat.usedPoints, 12);
});

test('delegation overflow skips fallen admirals and respects combined capacity limit', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
  });
  sim.ships.length = 0;

  const cmdUnitId = getCommandShipUnitId('thanaric');
  const soldierId = 'thanaric_soldier_0'; // cap 16 (alive)
  const pilotId = 'thanaric_pilot_0'; // cap 24 (fallen)
  const adminId = 'thanaric_admin_0'; // cap 34 (alive)
  sim.playerAdmiralIds = [soldierId, pilotId, adminId];

  const cmd1 = sim.spawnShip(cmdUnitId, 'thanaric', 500, 1800, 0, { admiralId: soldierId });
  const cmd2 = sim.spawnShip(cmdUnitId, 'thanaric', 500, 2100, 0, { admiralId: pilotId });
  const cmd3 = sim.spawnShip(cmdUnitId, 'thanaric', 500, 2400, 0, { admiralId: adminId });
  assert.ok(cmd1 && cmd2 && cmd3);
  cmd2.dyingTimer = 2.5; // Mark Pilot's command ship as destroyed/dying

  // Spawn 14 Praetor cruisers (4 pts each = 56 pts total); alive capacity = 16 + 34 = 50 ->
  // 4 on soldier (16/16), 8 on admin (32/34), 2 skipped (only 2 pts left on admin).
  for (let i = 0; i < 14; i++) {
    sim.spawnShip('praetor', 'thanaric', 1000, 1000 + i * 160, 0);
  }

  sim.selectAllPlayerUnits();
  const res = sim.delegateSelectedToAdmiral(soldierId);

  const statuses = sim.getBattleAdmirals('thanaric');
  const sStat = statuses.find((a) => a.admiralId === soldierId)!;
  const pStat = statuses.find((a) => a.admiralId === pilotId)!;
  const aStat = statuses.find((a) => a.admiralId === adminId)!;

  assert.equal(pStat.alive, false);
  assert.equal(pStat.usedPoints, 0, 'Fallen admiral must receive zero overflow ships');
  assert.equal(sStat.usedPoints, 16);
  assert.equal(aStat.usedPoints, 32);
  assert.equal(res.assigned, 12);
  assert.equal(res.overflowAssigned, 8);
  assert.equal(res.skipped, 2, 'Only ships exceeding remaining alive cap are skipped');
});
