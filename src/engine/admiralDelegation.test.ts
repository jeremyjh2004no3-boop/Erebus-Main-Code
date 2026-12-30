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

  // Spawn 7 Praetor cruisers (5 supply each = 35 supply, 0 hangars):
  // soldierId fits 3 (15/16), remaining 4 (20 pts) must immediately overflow to pilotId (20/24).
  for (let i = 0; i < 7; i++) {
    sim.spawnShip('praetor', 'thanaric', 1000, 1300 + i * 200, 0);
  }

  sim.selectAllPlayerUnits();
  const res = sim.delegateSelectedToAdmiral(soldierId);

  assert.equal(res.skipped, 0, 'Combined cap (16+24+34=74) easily holds 35 pts; 0 should be skipped');
  assert.equal(res.assigned, 7);
  assert.equal(res.overflowAssigned, 4);
  assert.equal(res.usedPoints, 15);
  assert.equal(res.cap, 16);

  const statuses = sim.getBattleAdmirals('thanaric');
  const sStat = statuses.find((a) => a.admiralId === soldierId)!;
  const pStat = statuses.find((a) => a.admiralId === pilotId)!;
  assert.equal(sStat.usedPoints, 15);
  assert.equal(pStat.usedPoints, 20);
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

  // Spawn 14 Praetor cruisers (5 pts each = 70 pts total); alive capacity = 16 + 34 = 50 ->
  // 3 on soldier (15/16), 6 on admin (30/34), 5 skipped (only 4 pts left on admin).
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
  assert.equal(sStat.usedPoints, 15);
  assert.equal(aStat.usedPoints, 30);
  assert.equal(res.assigned, 9);
  assert.equal(res.overflowAssigned, 6);
  assert.equal(res.skipped, 5, 'Only ships exceeding remaining alive cap are skipped');
});
