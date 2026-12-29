import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialCampaign,
  moveFleetToSector,
  stepCampaign,
  toggleFleetBlockade,
} from './campaign';
import {
  calculateFactionIncomeBreakdown,
  canonicalLaneKey,
  getBlockadedLanes,
  isSectorBlockaded,
} from './rules';
import { ECONOMY_CONFIG } from '../data/economyConfig';
import { SECTOR_BY_ID } from '../data/galaxy';
import { BattleSimulation } from './simulation';

test('toggleFleetBlockade marks adjacent rival lanes, penalizes sector income, and slows rival transit', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const enemySec = Object.values(c.sectors).find((s) => s.owner === 'vanati')!;
  const borderAdj = SECTOR_BY_ID[enemySec.id].neighbors.find((nid) => c.sectors[nid]);
  assert.ok(borderAdj, 'Expected enemy sector to have a valid neighbor');

  const pFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  pFleet.sectorId = borderAdj!;
  pFleet.movingToSectorId = null;

  const baseBreakdown = calculateFactionIncomeBreakdown(c, 'vanati');
  const err = toggleFleetBlockade(c, pFleet.id, true);
  assert.equal(err, null);
  assert.equal(pFleet.blockading, true);

  const lanes = getBlockadedLanes(c);
  assert.equal(lanes.get(canonicalLaneKey(borderAdj!, enemySec.id)), 'thanaric');
  assert.equal(isSectorBlockaded(c, enemySec.id, 'vanati', lanes), true);

  const penalizedBreakdown = calculateFactionIncomeBreakdown(c, 'vanati');
  assert.ok(
    (penalizedBreakdown.blockadedSectors ?? 0) >= 1 &&
      penalizedBreakdown.grossCredits < baseBreakdown.grossCredits,
    'Blockade should reduce blockaded faction income'
  );

  // Moving a rival fleet through a blockaded lane slows transit duration
  const vFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  vFleet.sectorId = enemySec.id;
  vFleet.movingToSectorId = null;
  const moveErr = moveFleetToSector(c, vFleet.id, borderAdj!);
  assert.equal(moveErr, null);
  assert.equal(vFleet.movingToSectorId, borderAdj);

  // Normal transit without blockade for comparison
  pFleet.blockading = false;
  const vFleetClean = c.fleets.find((f) => f.faction === 'vanati' && f.id !== vFleet.id) ?? vFleet;
  const normalFleet = { ...vFleetClean, id: 'cmp_clean', sectorId: enemySec.id, movingToSectorId: null as string | null, travelProgress: 0, travelDuration: 0 };
  c.fleets.push(normalFleet);
  moveFleetToSector(c, 'cmp_clean', borderAdj!);
  assert.ok(
    vFleet.travelDuration > normalFleet.travelDuration * 1.4,
    'Blockaded lane transit should be significantly slower'
  );
});

test('trade convoys deliver credits/alloys safely and are plundered by hyperlane blockades', () => {
  const c = createInitialCampaign('vanati', 'normal');
  c.tradeConvoys = [];
  c.convoySpawnTimer = 0.05;
  // Ensure Vanati owns at least 2 adjacent sectors so a convoy route exists
  const homeNeighbors = SECTOR_BY_ID['vanati_prime'].neighbors;
  const secondSecId = homeNeighbors[0];
  c.sectors[secondSecId].owner = 'vanati';

  // Trigger periodic convoy spawn via stepCampaign
  stepCampaign(c, 0.2);
  assert.ok((c.tradeConvoys?.length ?? 0) >= 1, 'Expected stepCampaign to dispatch a sector trade convoy');

  // Safe delivery test
  const beforeCr = c.credits.vanati;
  c.tradeConvoys = [
    {
      id: 'conv_safe',
      faction: 'vanati',
      fromSectorId: 'vanati_prime',
      toSectorId: secondSecId,
      progress: 0.96,
      duration: 10,
      creditValue: 40,
      alloyValue: 8,
    },
  ];
  c.convoySpawnTimer = 999;
  stepCampaign(c, 1.0);
  assert.equal(c.tradeConvoys.length, 0);
  assert.ok(c.credits.vanati >= beforeCr + 35, 'Completed convoy should deliver credits');

  // Plunder test when a rival blockades the lane
  const blocker = c.fleets.find((f) => f.faction === 'thanaric')!;
  blocker.sectorId = secondSecId;
  blocker.movingToSectorId = null;
  c.sectors[secondSecId].owner = 'thanaric';
  toggleFleetBlockade(c, blocker.id, true, true);

  const beforeThanCr = c.credits.thanaric;
  c.tradeConvoys = [
    {
      id: 'conv_plunder',
      faction: 'thanaric' === 'thanaric' ? 'vanati' : 'vanati',
      fromSectorId: 'vanati_prime',
      toSectorId: secondSecId,
      progress: 0.45,
      duration: 10,
      creditValue: 40,
      alloyValue: 8,
    },
  ];
  stepCampaign(c, 0.5);
  assert.equal(c.tradeConvoys.length, 0);
  assert.ok(
    c.credits.thanaric >= beforeThanCr + Math.round(40 * ECONOMY_CONFIG.trade.plunderShare) - 1,
    'Blockading fleet should plunder intercepted rival convoy credits'
  );
  assert.ok(
    c.alerts.some((a) => a.kind === 'convoy_plundered'),
    'Plundering should generate a convoy_plundered campaign alert'
  );
});

test('BattleSimulation generates asteroid belts and nebulae with sensor masking, ion shield drag, and rock cover', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
    sectorId: 'erebus_core',
  });

  const belts = sim.terrain.filter((t) => t.kind === 'asteroid_belt');
  const sensorNebula = sim.terrain.find((t) => t.kind === 'nebula' && t.nebulaKind === 'sensor_cloud');
  const ionStorm = sim.terrain.find((t) => t.kind === 'nebula' && t.nebulaKind === 'ion_storm');

  assert.equal(belts.length, 2, 'Expected 2 asteroid belts');
  assert.ok(belts.every((b) => (b.rocks?.length ?? 0) >= 6), 'Asteroid belts should contain boulder rocks');
  assert.ok(sensorNebula, 'Expected a sensor_cloud nebula');
  assert.ok(ionStorm, 'Expected an ion_storm nebula');

  // Sensor-Masking Nebula reduces detection range for external observers
  const observer = sim.spawnShip('valkyrie', 'thanaric', sensorNebula.x - 950, sensorNebula.y, 0)!;
  const hiddenEnemy = sim.spawnShip('sentinel', 'vanati', sensorNebula.x, sensorNebula.y, Math.PI)!;
  sim.step(0.05);
  assert.equal(hiddenEnemy.inNebula, 'sensor_cloud');
  // 950px is inside Valkyrie base sensorRange (~1100+) normally, but < 0.45x inside cloud (~495)
  assert.equal(hiddenEnemy.identified, false, 'Sensor-masking nebula should conceal ship from long-range identification');

  // Ion Storm halves shield regeneration compared to open vacuum
  const shipInIon = sim.spawnShip('aegis', 'thanaric', ionStorm.x, ionStorm.y, 0)!;
  const shipClear = sim.spawnShip('aegis', 'thanaric', 500, 500, 0)!;
  shipInIon.shield = 100;
  shipClear.shield = 100;
  shipInIon.timeSinceHit = 15;
  shipClear.timeSinceHit = 15;
  sim.step(0.05);
  sim.step(0.05);
  assert.equal(shipInIon.inNebula, 'ion_storm');
  assert.ok(shipInIon.shield < shipClear.shield, 'Ion storm should slow shield regeneration');

  // Asteroid boulder intercepts incoming unguided projectiles fired through it
  const targetRock = belts[0].rocks![0];
  const shooter = sim.spawnShip('mars', 'thanaric', targetRock.x - 140, targetRock.y, 0)!;
  const targetShip = sim.spawnShip('mars', 'vanati', targetRock.x + 140, targetRock.y, Math.PI)!;
  shooter.order = 'defend';
  targetShip.order = 'defend';
  for (const t of [...shooter.turrets, ...targetShip.turrets]) {
    t.cooldown = 10;
  }
  const testProjId = sim.nextId++;
  sim.projectiles.push({
    id: testProjId,
    faction: 'thanaric',
    sourceId: shooter.id,
    weaponId: 'ballistic_heavy',
    x: targetRock.x - targetRock.radius * 0.4,
    y: targetRock.y,
    vx: 100,
    vy: 0,
    angle: 0,
    targetId: targetShip.id,
    damage: 120,
    life: 2,
    hp: 12,
    interceptable: false,
    color: '#fbbf24',
    trail: [],
  });
  sim.step(0.04);
  assert.ok(
    !sim.projectiles.some((p) => p.id === testProjId) && targetShip.shield === targetShip.maxShield,
    'Asteroid rock should intercept projectile before it reaches the ship behind it'
  );
  void observer;
});
