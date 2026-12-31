import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAlloyCorvette,
  buyAlloysWithCredits,
  combineFleetsInSector,
  createInitialCampaign,
  fortifySectorWithAlloys,
  moveFleetToSector,
  recruitAdmiral,
  repairFleetWithAlloys,
  stepCampaign,
  tradeAlloysForCredits,
} from './campaign';
import {
  canMoveFleetAlongLane,
  SHIELD_REGEN_DELAY,
} from './rules';
import { getCommandShipUnitId, getFactionAdmirals, MAX_ADMIRALS_PER_FLEET } from './admirals';
import {
  BattleSimulation,
  MAX_ACTIVE_WARSHIPS_PER_SIDE,
  REINFORCEMENT_WAVE_INTERVAL_SEC,
} from './simulation';
import { StrategicAI } from '../ai/strategicAI';
import { TacticalAI } from '../ai/tacticalAI';
import { ECONOMY_CONFIG } from '../data/economyConfig';
import { GALAXY_SECTORS, getSectorSystemPos, getSunSafeLanePoints, SECTOR_BY_ID, SUN_SAFE_RADIUS } from '../data/galaxy';
import { MOONS } from '../data/moons';

test('lane movement allows bordering neutral/friendly and blocks non-bordering enemy home base', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const home = 'thanaric_prime';
  const homeNb = SECTOR_BY_ID[home].neighbors[0];
  assert.ok(homeNb, 'Home sector must have at least one neighbor');

  // Adjacent neutral sector is allowed from owned sector
  const allowed = canMoveFleetAlongLane(c, 'thanaric', home, homeNb);
  assert.equal(allowed.allowed, true);

  // Move fleet into neutral sector (without capturing it yet)
  const f = c.fleets.find((fl) => fl.faction === 'thanaric')!;
  f.sectorId = homeNb;
  f.movingToSectorId = null;

  // Trying to push deeper from an UNOWNED sector into another unowned/enemy neighbor must be blocked
  const deeper = SECTOR_BY_ID[homeNb].neighbors.find((id) => id !== home && c.sectors[id].owner !== 'thanaric');
  if (deeper) {
    const blocked = canMoveFleetAlongLane(c, 'thanaric', homeNb, deeper);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.reason && blocked.reason.length > 0);
  }

  // Retreat/recall back to friendly owned home is ALWAYS allowed
  const backHome = canMoveFleetAlongLane(c, 'thanaric', homeNb, home);
  assert.equal(backHome.allowed, true);

  // Enemy home base blocked when player holds no adjacent world
  const enemyHome = 'vanati_prime';
  const enemyNb = SECTOR_BY_ID[enemyHome].neighbors[0];
  const homeBlocked = canMoveFleetAlongLane(c, 'thanaric', enemyNb, enemyHome);
  assert.equal(homeBlocked.allowed, false);
});

test('enemy planets capture by hovering unopposed like neutral worlds (no siege), and leaving decays progress', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const target = SECTOR_BY_ID['thanaric_prime'].neighbors[0];
  c.sectors[target].owner = 'vanati';
  c.sectors[target].hasBase = false;
  c.sectors[target].structures = ['mining_station'];

  const tFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  tFleet.sectorId = target;
  tFleet.movingToSectorId = null;

  // Step 5s -> captures just like a neutral world, NO siege state
  stepCampaign(c, 5);
  assert.equal(c.sectors[target].isBesieged, false);
  assert.equal(c.sectors[target].capturingFaction, 'thanaric');
  assert.ok(c.sectors[target].captureProgress > 0);

  // Remove attacker -> capture progress decays
  const peak = c.sectors[target].captureProgress;
  tFleet.sectorId = 'thanaric_prime';
  stepCampaign(c, 10);
  assert.ok(c.sectors[target].captureProgress < peak);

  // Return attacker and hold until captured
  tFleet.sectorId = target;
  for (let i = 0; i < 60; i++) {
    stepCampaign(c, 1);
    if ((c.sectors[target].owner as string) === 'thanaric') break;
  }
  assert.equal(c.sectors[target].owner, 'thanaric');
  assert.equal(c.sectors[target].captureProgress, 0);
});

test('AI vs AI battles resolve via live balance-of-power attrition to 100% and require fleet arrival to intervene', async () => {
  const { stepActiveAiBattles, joinAiBattle, dispatchFleetToAiBattle } = await import('./campaign');
  const c = createInitialCampaign('thanaric', 'normal');
  const battleSector = SECTOR_BY_ID['xyntaria_prime'].neighbors[0];
  const fA = c.fleets.find((f) => f.faction === 'xyntaria')!;
  const fB = c.fleets.find((f) => f.faction === 'vanati')!;
  fA.sectorId = battleSector;
  fB.sectorId = battleSector;
  fA.movingToSectorId = null;
  fB.movingToSectorId = null;

  c.activeAiBattles = [
    {
      id: 'test_ai_battle',
      kind: 'sector',
      sectorId: battleSector,
      label: SECTOR_BY_ID[battleSector].name,
      factionA: 'xyntaria',
      factionB: 'vanati',
      fleetIdA: fA.id,
      fleetIdB: fB.id,
      initialPowerA: 300,
      initialPowerB: 120,
      currentPowerA: 300,
      currentPowerB: 120,
      progress: 71,
      durationSec: 30,
      elapsedSec: 0,
      hasPlayerSide: false,
    },
  ];

  // Cannot teleport-intervene from afar without a player fleet on site
  const remoteErr = joinAiBattle(c, 'test_ai_battle');
  assert.ok(typeof remoteErr === 'string' && remoteErr.includes('Send a fleet'));

  // Stepping attrition drives stronger side's balance of power strictly to 100% and closes the battle
  const startShare = 300 / (300 + 120);
  stepActiveAiBattles(c, 2.0);
  assert.equal(c.activeAiBattles.length, 1);
  const mid = c.activeAiBattles[0];
  assert.ok(mid.currentPowerA / (mid.currentPowerA + mid.currentPowerB) > startShare);
  assert.ok(mid.progress >= Math.round(startShare * 100));

  for (let i = 0; i < 60 && c.activeAiBattles.length > 0; i++) {
    stepActiveAiBattles(c, 1.0);
  }
  assert.equal(c.activeAiBattles.length, 0, 'Battle must end when power balance reaches 100%');
  assert.ok(c.fleets.some((f) => f.id === fA.id), 'Stronger victor survives');
  assert.ok(!c.fleets.some((f) => f.id === fB.id), 'Defeated loser fleet is removed');

  // Verify dispatching a player fleet moves it instead of teleporting
  const adjSector = SECTOR_BY_ID['thanaric_prime'].neighbors[0];
  c.activeAiBattles = [
    {
      id: 'test_ai_battle_2',
      kind: 'sector',
      sectorId: adjSector,
      label: SECTOR_BY_ID[adjSector].name,
      factionA: 'xyntaria',
      factionB: 'vanati',
      fleetIdA: null,
      fleetIdB: null,
      initialPowerA: 150,
      initialPowerB: 150,
      currentPowerA: 150,
      currentPowerB: 150,
      progress: 50,
      durationSec: 30,
      elapsedSec: 0,
      hasPlayerSide: false,
    },
  ];
  const pFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  pFleet.delegated = false;
  pFleet.movingToSectorId = null;
  const disp = dispatchFleetToAiBattle(c, 'test_ai_battle_2', pFleet.id);
  assert.equal(disp.error, null);
  assert.equal(disp.arrived, false);
  assert.equal(pFleet.movingToSectorId, adjSector);
  assert.equal(c.pendingBattleAiBattleId ?? null, null, 'Must not teleport into battle before fleet arrives');
});

test('capital ships are durable for long naval duels and auto-resolve activates on one-sided fights', () => {
  const sim = new BattleSimulation({ playerFaction: 'thanaric', difficulty: 'normal' });
  const a = sim.spawnShip('imperator', 'thanaric', 1000, 1000, 0)!;
  const b = sim.spawnShip('imperator', 'vanati', 1600, 1000, Math.PI)!;
  // Equal capitals should be fairly balanced (no auto-resolve)
  assert.equal(sim.canAutoResolve().available, false);
  assert.ok(a.maxHull > 0 && b.maxHull > 0);

  // Advance 20s of duel — neither capital should instantly evaporate
  for (let i = 0; i < 400; i++) sim.step(0.05);
  assert.ok(a.dyingTimer <= 0 && b.dyingTimer <= 0, 'Equal capitals should survive far past 20s');

  // Adding overwhelming force is still locked before 60s elapsed
  sim.spawnShip('imperator', 'thanaric', 900, 1200, 0);
  sim.spawnShip('imperator', 'thanaric', 900, 800, 0);
  const earlyCheck = sim.canAutoResolve();
  assert.equal(earlyCheck.available, false);
  assert.ok(earlyCheck.cooldownRemaining > 0);

  // After 60s elapses, overwhelming force unlocks auto-resolve
  sim.elapsed = 60;
  const check = sim.canAutoResolve();
  assert.equal(check.available, true);
  assert.equal(check.cooldownRemaining, 0);
  assert.equal(check.favored, 'thanaric');
  assert.equal(sim.autoResolve(), 'thanaric');
  assert.equal(sim.winner, 'thanaric');
});

test('retreat requires 10s shield delay, forces return to spawn, command tiers scale stats, and fighter recon toggles cleanly', () => {
  assert.equal(SHIELD_REGEN_DELAY, 10.0);
  const sim = new BattleSimulation({ playerFaction: 'thanaric', difficulty: 'normal' });
  const adms = getFactionAdmirals('thanaric');
  const lowAdm = adms.find((a) => a.rankTier === 1)!;
  const highAdm = adms.find((a) => a.rankTier === 5)!;
  const cmdUnitId = getCommandShipUnitId('thanaric');
  const lowCmd = sim.spawnShip(cmdUnitId, 'thanaric', 500, 500, 0, { admiralId: lowAdm.id });
  const highCmd = sim.spawnShip(cmdUnitId, 'thanaric', 500, 900, 0, { admiralId: highAdm.id });
  assert.ok(lowCmd && highCmd);
  assert.ok((highCmd!.commandStatMult ?? 1) > (lowCmd!.commandStatMult ?? 1), 'Higher command rank tier should boost stats');
  assert.ok((highCmd!.commandTierScale ?? 1) > (lowCmd!.commandTierScale ?? 1), 'Higher command rank tier should scale hull size');
  assert.equal(highCmd!.maxHull > lowCmd!.maxHull, true);

  const carrier = sim.spawnShip('aurelius', 'thanaric', 400, 1200, 0)!;
  assert.ok(carrier.hangars.length > 0);
  carrier.selected = true;
  const nextRecon = sim.toggleFighterRecon([carrier]);
  assert.equal(typeof nextRecon, 'boolean');

  // Retreating ship cannot be stopped halfway and must travel back toward spawn
  const cruiser = sim.spawnShip('mars', 'thanaric', 1800, 1000, 0)!;
  cruiser.spawnX = 400;
  cruiser.spawnY = 1000;
  cruiser.selected = true;
  sim.issueOrder('retreat', 400, 1000);
  assert.equal(cruiser.order, 'retreat');
  sim.issueOrder('attack', 2200, 1000);
  assert.equal(cruiser.order, 'retreat', 'Retreating warship cannot cancel retreat halfway');
});

test('aluminum exchange, field repair, starbase fortify, alloy corvette, and firm delegated hold work properly', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const pf = c.playerFaction;
  c.credits[pf] = 400;
  c.alloys[pf] = 300;

  // Sell 50 Al -> +150 Cr
  assert.equal(tradeAlloysForCredits(c, pf, 50), null);
  assert.equal(c.alloys[pf], 250);
  assert.equal(c.credits[pf], 550);

  // Buy 50 Al <- -200 Cr
  assert.equal(buyAlloysWithCredits(c, pf), null);
  assert.equal(c.alloys[pf], 300);
  assert.equal(c.credits[pf], 350);

  // Pure-Aluminum Corvette deployment
  const home = 'thanaric_prime';
  const pfFleet = c.fleets.find((f) => f.faction === pf && f.sectorId === home)!;
  const beforeShips = pfFleet.ships.length;
  assert.equal(buildAlloyCorvette(c, pf, home), null);
  assert.equal(pfFleet.ships.length, beforeShips + 1);
  assert.equal(c.alloys[pf], 300 - ECONOMY_CONFIG.alloyActions.corvetteFabricateCost);

  // Field Repair with Aluminum
  pfFleet.ships[0].hullRatio = 0.4;
  assert.equal(repairFleetWithAlloys(c, pfFleet.id), null);
  assert.ok(pfFleet.ships[0].hullRatio > 0.7);

  // Fortify Starbase with Aluminum
  c.sectors[home].baseHpRatio = 0.5;
  assert.equal(fortifySectorWithAlloys(c, pf, home), null);
  assert.ok(c.sectors[home].baseHpRatio > 0.8);

  // Delegated fleet stays firm on a neutral planet even when damaged (does not leave before capture completes)
  const neutralNb = SECTOR_BY_ID[home].neighbors.find((id) => c.sectors[id].owner === null);
  if (neutralNb) {
    pfFleet.sectorId = neutralNb;
    pfFleet.delegated = true;
    pfFleet.ships[0].hullRatio = 0.25;
    const sAI = new StrategicAI();
    sAI.updateDelegatedFriendlyFleets(c, 5.0);
    assert.equal(pfFleet.movingToSectorId, null, 'Delegated fleet must hold firm to capture neutral planet');
  }
});

test('StrategicAI and TacticalAI obey staggered ticks and pick sensible plans', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  c.aiPersonality = 'cautious';
  const sAI = new StrategicAI();
  // First tiny tick does not spam decisions
  sAI.update(c, 0.05);
  assert.equal(sAI.getDebugInfo().summary, 'Initializing command evaluation');

  // After interval elapses, StrategicAI evaluates and logs telemetry
  sAI.update(c, 5.0);
  assert.notEqual(sAI.getDebugInfo().summary, 'Initializing command evaluation');
  assert.equal(sAI.getDebugInfo().personality, 'cautious');

  // TacticalAI chooses retreat when severely outmatched without a base
  const sim = new BattleSimulation({ playerFaction: 'thanaric', difficulty: 'hard' });
  sim.spawnShip('imperator', 'thanaric', 1000, 1000, 0);
  sim.spawnShip('imperator', 'thanaric', 1000, 1300, 0);
  sim.spawnShip('imperator', 'thanaric', 1000, 1600, 0);
  const lonely = sim.spawnShip('falk', 'vanati', 1800, 1300, Math.PI)!;
  lonely.detected = true;

  const tAI = new TacticalAI();
  tAI.setPersonality('cautious');
  tAI.update(sim, 2.0);
  assert.equal(tAI.getDebugInfo().plan, 'retreat');
});

test('moveFleetToSector rejects blocked route with clear reason', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const f = c.fleets.find((fl) => fl.faction === 'thanaric')!;
  const enemyHome = 'vanati_prime';
  const enemyNb = SECTOR_BY_ID[enemyHome].neighbors[0];
  f.sectorId = enemyNb;
  const err = moveFleetToSector(c, f.id, enemyHome);
  assert.ok(typeof err === 'string' && err.length > 0);
});

test('all sectors and hyperlane courses safely avoid the central sun', () => {
  for (const s of GALAXY_SECTORS) {
    const p = getSectorSystemPos(s.id);
    const d = Math.hypot(p.x, p.y, p.z);
    assert.ok(
      d >= SUN_SAFE_RADIUS,
      `Sector ${s.id} is too close to the central sun (${d.toFixed(1)} < ${SUN_SAFE_RADIUS})`
    );
  }

  const seen = new Set<string>();
  for (const s of GALAXY_SECTORS) {
    for (const nb of s.neighbors) {
      const key = s.id <= nb ? `${s.id}--${nb}` : `${nb}--${s.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const ab = getSunSafeLanePoints(s.id, nb, 6.5);
      const ba = getSunSafeLanePoints(nb, s.id, 6.5).reverse();
      assert.equal(ab.length, ba.length, `Lane symmetry length mismatch for ${key}`);
      for (let i = 0; i < ab.length; i++) {
        assert.ok(
          Math.hypot(ab[i].x - ba[i].x, ab[i].y - ba[i].y, ab[i].z - ba[i].z) < 1e-4,
          `Lane ${key} control point ${i} is not symmetric`
        );
        const dist = Math.hypot(ab[i].x, ab[i].y, ab[i].z);
        assert.ok(
          dist >= SUN_SAFE_RADIUS - 1,
          `Lane ${key} control point ${i} passes too close to sun (${dist.toFixed(1)} < ${SUN_SAFE_RADIUS})`
        );
      }

      // Check linearly interpolated samples between consecutive control points too
      for (let i = 0; i < ab.length - 1; i++) {
        for (let k = 1; k < 10; k++) {
          const t = k / 10;
          const x = ab[i].x + (ab[i + 1].x - ab[i].x) * t;
          const y = ab[i].y + (ab[i + 1].y - ab[i].y) * t;
          const z = ab[i].z + (ab[i + 1].z - ab[i].z) * t;
          const dist = Math.hypot(x, y, z);
          assert.ok(
            dist >= SUN_SAFE_RADIUS - 4,
            `Lane ${key} sample (${i}, t=${t}) passes too close to sun (${dist.toFixed(1)})`
          );
        }
      }
    }
  }
});

test('all 64+ moons belong to valid sectors and aggressive StrategicAI expands promptly', () => {
  assert.ok(MOONS.length >= 60, `Expected at least 60 moons, found ${MOONS.length}`);
  for (const m of MOONS) {
    assert.ok(SECTOR_BY_ID[m.parentSectorId], `Moon ${m.id} references unknown sector ${m.parentSectorId}`);
  }

  const c = createInitialCampaign('thanaric', 'hard');
  c.aiPersonality = 'aggressive';
  // Give the AI a 2-ship vanguard ready at home (plus cleared moon) to confirm early expansion
  const aiFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  for (const m of MOONS) {
    if (m.parentSectorId === aiFleet.sectorId) {
      c.moons[m.id].owner = 'vanati';
    }
  }
  const sAI = new StrategicAI();
  sAI.update(c, 2.5);
  assert.equal(sAI.getDebugInfo().personality, 'aggressive');
  const launched = c.fleets.some((f) => f.faction === 'vanati' && Boolean(f.movingToSectorId));
  assert.equal(launched, true, `Expected aggressive AI to launch expansion fleet, got: ${sAI.getDebugInfo().summary}`);

  // Verify Xyntaria StrategicAI can evaluate & act independently as the 3rd faction
  const xAI = new StrategicAI();
  const xFleet = c.fleets.find((f) => f.faction === 'xyntaria')!;
  for (const m of MOONS) {
    if (m.parentSectorId === xFleet.sectorId) {
      c.moons[m.id].owner = 'xyntaria';
    }
  }
  xAI.update(c, 2.5, 'xyntaria');
  assert.notEqual(xAI.getDebugInfo().summary, 'Initializing command evaluation');
});

test('Providence Cruiser forward barrier blocks frontal hits, allows rear hits, and reboots after depletion', () => {
  const sim = new BattleSimulation({ playerFaction: 'xyntaria', enemyFaction: 'thanaric', difficulty: 'normal' });
  const prov = sim.spawnShip('providence', 'xyntaria', 1000, 1000, 0)!;
  assert.ok(prov.maxForwardBarrierHp > 0, 'Providence must initialize with forwardBarrierHp');
  const initialBarrier = prov.forwardBarrierHp;
  const initialShield = prov.shield;

  // Frontal attacker (in front of Providence along angle 0)
  const frontFoe = sim.spawnShip('mars', 'thanaric', 1500, 1000, Math.PI)!;
  const absorbed = (sim as unknown as {
    absorbByProvidenceBarrier: (t: typeof prov, ax: number, ay: number, w: { shieldMult: number }, dmg: number) => boolean;
  }).absorbByProvidenceBarrier(prov, frontFoe.x, frontFoe.y, { shieldMult: 1 }, 120);
  assert.equal(absorbed, true, 'Frontal hit must be absorbed by Providence forward barrier');
  assert.equal(prov.forwardBarrierHp, initialBarrier - 120);
  assert.equal(prov.shield, initialShield, 'Main shield should remain untouched while barrier holds');

  // Rear attacker (behind Providence along angle PI) bypasses forward shield wall
  const rearFoe = sim.spawnShip('mars', 'thanaric', 500, 1000, 0)!;
  const rearAbsorbed = (sim as unknown as {
    absorbByProvidenceBarrier: (t: typeof prov, ax: number, ay: number, w: { shieldMult: number }, dmg: number) => boolean;
  }).absorbByProvidenceBarrier(prov, rearFoe.x, rearFoe.y, { shieldMult: 1 }, 120);
  assert.equal(rearAbsorbed, false, 'Rear attack must bypass Providence forward barrier');

  // Depleting remaining barrier triggers 12s reboot cooldown and restores 65% once elapsed
  const depleted = (sim as unknown as {
    absorbByProvidenceBarrier: (t: typeof prov, ax: number, ay: number, w: { shieldMult: number }, dmg: number) => boolean;
  }).absorbByProvidenceBarrier(prov, frontFoe.x, frontFoe.y, { shieldMult: 1 }, prov.forwardBarrierHp + 50);
  assert.equal(depleted, true);
  assert.equal(prov.forwardBarrierHp, 0);
  assert.equal(prov.forwardBarrierCooldown, 12);

  // Remove attackers so reboot check isn't randomly hit right after barrier restores
  sim.ships = sim.ships.filter((s) => s.id === prov.id);

  // Advance simulation 12.25 seconds (matching 0.05s step clamp) -> barrier should reboot to 65%
  for (let i = 0; i < 245; i++) {
    prov.timeSinceHit = 0;
    sim.step(0.05);
  }
  assert.equal(prov.forwardBarrierCooldown, 0);
  assert.ok(prov.forwardBarrierHp >= Math.round(prov.maxForwardBarrierHp * 0.65));
});

test('20-warship-per-team battle cap queues excess ships in rear reserves, deploys on wave/casualty, and preserves them in summary', () => {
  assert.equal(MAX_ACTIVE_WARSHIPS_PER_SIDE, 20);
  assert.equal(REINFORCEMENT_WAVE_INTERVAL_SEC, 90);

  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
  });
  sim.isSkirmishLoadoutBattle = true;
  sim.skirmishLoadouts.thanaric = ['mars'];
  sim.credits.thanaric = 50000;
  for (let i = 0; i < MAX_ACTIVE_WARSHIPS_PER_SIDE; i++) {
    sim.spawnShip('mars', 'thanaric', 300, 400 + (i % 10) * 60, 0);
  }
  sim.spawnShip('falk', 'vanati', 2400, 1000, Math.PI);
  assert.equal(sim.getActiveWarshipCount('thanaric'), MAX_ACTIVE_WARSHIPS_PER_SIDE);

  // Summoning ship #41 must queue it in rear reserves instead of exceeding the 40-warship cap
  const res = sim.summonSkirmishReinforcement('thanaric', 'mars');
  assert.equal(res.error, undefined);
  assert.equal(res.queued, true);
  assert.equal(sim.getActiveWarshipCount('thanaric'), MAX_ACTIVE_WARSHIPS_PER_SIDE);
  assert.equal(sim.reinforcementReserves.thanaric.length, 1);

  // getSummary preserves reserve ships while waiting
  sim.winner = 'thanaric';
  const summaryWithReserve = sim.getSummary();
  assert.ok(summaryWithReserve);
  assert.equal(summaryWithReserve.survivingPlayerShips.length, MAX_ACTIVE_WARSHIPS_PER_SIDE + 1);

  // Reset winner and clear active ships -> reserve ship deploys immediately on next tick
  sim.winner = null;
  sim.ships = sim.ships.filter((s) => s.faction !== 'thanaric');
  sim.step(0.1);
  assert.equal(sim.getActiveWarshipCount('thanaric'), 1, 'Reserve ship should deploy immediately when field hits 0');
  assert.equal(sim.reinforcementReserves.thanaric.length, 0);
});

test('fleets cap at 5 Admirals and Military Academy is required outside Home Base to recruit Admirals', () => {
  assert.equal(MAX_ADMIRALS_PER_FLEET, 5);
  const c = createInitialCampaign('thanaric', 'normal');
  const pf = 'thanaric';
  c.credits[pf] = 20000;

  // Bare orbital shipyard without Military Academy must reject recruiting Admirals
  const nb = SECTOR_BY_ID['thanaric_prime'].neighbors[0];
  c.sectors[nb].owner = pf;
  c.sectors[nb].hasBase = false;
  c.sectors[nb].structures = ['orbital_shipyard'];
  const adms = getFactionAdmirals(pf);
  const failRes = recruitAdmiral(c, pf, adms[0].id, nb);
  assert.ok(failRes.error && /Military Academy/i.test(failRes.error));

  // Adding a Military Academy allows recruiting Admirals on that planet
  c.sectors[nb].structures.push('military_academy');
  const okRes = recruitAdmiral(c, pf, adms[0].id, nb);
  assert.equal(okRes.error, null);

  // Combining fleets must stop at 5 unique Admirals per fleet
  const f1 = c.fleets.find((f) => f.faction === pf && f.sectorId === nb)!;
  f1.admiralIds = adms.slice(0, 3).map((a) => a.id);
  const f2 = {
    ...f1,
    id: 'test_overflow_fleet',
    admiralIds: adms.slice(3, 6).map((a) => a.id),
    ships: [
      {
        id: 'test_overflow_ship_1',
        unitId: 'mars',
        hullRatio: 1,
        armorRatio: 1,
        shieldRatio: 1,
        subsystemEngine: 100,
        subsystemWeapon: 100,
      },
    ],
  };
  c.fleets.push(f2);

  const err = combineFleetsInSector(c, pf, nb, f1.id);
  assert.ok(err && /5 Admirals/i.test(err));
  assert.ok((f1.admiralIds?.length ?? 0) <= MAX_ADMIRALS_PER_FLEET);
});

test('stepCampaign advances even 50/50 AI vs AI battles to resolution without stalling', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const battleSector = SECTOR_BY_ID['xyntaria_prime'].neighbors[0];
  const fA = c.fleets.find((f) => f.faction === 'xyntaria')!;
  const fB = c.fleets.find((f) => f.faction === 'vanati')!;
  // Make both fleets identical composition so initial power is a dead-even 50% / 50% tie
  fA.ships = [
    { id: 't_a1', unitId: 'swift', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 },
    { id: 't_a2', unitId: 'sentry', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 },
  ];
  fB.ships = [
    { id: 't_b1', unitId: 'swift', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 },
    { id: 't_b2', unitId: 'sentry', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 },
  ];
  fA.admiralId = null;
  fA.admiralIds = [];
  fB.admiralId = null;
  fB.admiralIds = [];
  fA.sectorId = battleSector;
  fB.sectorId = battleSector;
  fA.movingToSectorId = null;
  fB.movingToSectorId = null;

  // Step campaign once -> spawns active AI battle
  stepCampaign(c, 1.0);
  assert.equal(c.activeAiBattles?.length, 1);
  const startProg = c.activeAiBattles![0].progress;
  assert.equal(startProg, 50);

  // Subsequent campaign ticks must break the 50/50 tie and progress % cleanly
  for (let i = 0; i < 6; i++) stepCampaign(c, 1.5);
  if ((c.activeAiBattles?.length ?? 0) > 0) {
    assert.ok(c.activeAiBattles![0].progress > 50, `Expected progress > 50%, got ${c.activeAiBattles![0].progress}%`);
  }

  for (let i = 0; i < 60 && (c.activeAiBattles?.length ?? 0) > 0; i++) {
    stepCampaign(c, 1.0);
  }
  assert.equal(c.activeAiBattles?.length ?? 0, 0, '50/50 AI vs AI battle must conclude rather than stall forever');
});

test('StrategicAI keeps operating after losing homeworld and Delegated AI prioritizes stability/repairs before faraway captures', () => {
  // 1. StrategicAI resilience after homeworld falls
  const c1 = createInitialCampaign('thanaric', 'normal');
  const altSec = SECTOR_BY_ID['vanati_prime'].neighbors[0];
  c1.sectors['vanati_prime'].owner = 'thanaric';
  c1.sectors['vanati_prime'].hasBase = false;
  c1.sectors[altSec].owner = 'vanati';
  c1.sectors[altSec].structures = ['orbital_shipyard'];
  c1.credits.vanati = 1200;
  c1.alloys.vanati = 400;
  const vFleet = c1.fleets.find((f) => f.faction === 'vanati')!;
  vFleet.sectorId = altSec;
  vFleet.movingToSectorId = null;

  const sAI = new StrategicAI();
  sAI.update(c1, 5.0, 'vanati');
  assert.notEqual(sAI.getDebugInfo().summary, 'Initializing command evaluation');

  // 2. Delegated AI holds to repair battered fleet at dock rather than charging away
  const c2 = createInitialCampaign('thanaric', 'normal');
  const pFleet = c2.fleets.find((f) => f.faction === 'thanaric')!;
  pFleet.delegated = true;
  pFleet.movingToSectorId = null;
  for (const m of MOONS) {
    if (m.parentSectorId === 'thanaric_prime') c2.moons[m.id].owner = 'thanaric';
  }
  for (const s of pFleet.ships) s.hullRatio = 0.4;
  const dAI = new StrategicAI();
  dAI.updateDelegatedFriendlyFleets(c2, 5.0);
  assert.equal(pFleet.movingToSectorId, null, 'Battered delegated fleet must stay at repair dock before campaigning');

  // 3. Delegated AI stabilizes frontier unrest & partial capture rather than abandoning border
  const borderSec = SECTOR_BY_ID['thanaric_prime'].neighbors[0];
  c2.sectors[borderSec].owner = 'thanaric';
  c2.sectors[borderSec].hasBase = false;
  c2.sectors[borderSec].captureProgress = 25;
  pFleet.sectorId = borderSec;
  for (const s of pFleet.ships) s.hullRatio = 1;
  for (const m of MOONS) {
    if (m.parentSectorId === borderSec) {
      c2.moons[m.id].owner = 'thanaric';
      c2.moons[m.id].unrestTimer = 25;
    }
  }
  dAI.updateDelegatedFriendlyFleets(c2, 5.0);
  assert.equal(pFleet.movingToSectorId, null, 'Delegated fleet must stabilize frontier unrest/capture before advancing');
  assert.equal(pFleet.blockading, true, 'Stabilizing delegated fleet should engage border blockade');
});

test('siege reinforcement pools use valid faction unit IDs and 3-way battles reconcile fleet casualties', async () => {
  const { buildBattleForSector, buildThreeWayBattle, applyBattleResultToCampaign } = await import('./campaign');
  const { UNITS } = await import('../data/units');
  const { FACTION_IDS } = await import('../data/factions');

  for (const pf of FACTION_IDS) {
    const c = createInitialCampaign(pf, 'normal');
    const secId = `${pf}_prime`;
    const enemy = FACTION_IDS.find((f) => f !== pf)!;
    const eFleet = c.fleets.find((f) => f.faction === enemy)!;
    eFleet.sectorId = secId;
    eFleet.movingToSectorId = null;
    const sim = buildBattleForSector(c, secId);
    for (const fac of [pf, enemy]) {
      for (const uid of sim.reinforcementPool[fac]) {
        assert.ok(UNITS[uid], `Invalid siege reinforcement unitId "${uid}" for faction ${fac}`);
      }
    }
  }

  // Verify 3-way intervention reconciles casualties for all participating factions
  const c3 = createInitialCampaign('thanaric', 'normal');
  const targetSec = SECTOR_BY_ID['thanaric_prime'].neighbors[0];
  const fX = c3.fleets.find((f) => f.faction === 'xyntaria')!;
  const fV = c3.fleets.find((f) => f.faction === 'vanati')!;
  const fT = c3.fleets.find((f) => f.faction === 'thanaric')!;
  fX.sectorId = targetSec;
  fV.sectorId = targetSec;
  fT.sectorId = targetSec;
  fX.movingToSectorId = null;
  fV.movingToSectorId = null;
  fT.movingToSectorId = null;
  const xInitCount = fX.ships.length;

  c3.pendingBattleKind = 'three_way';
  c3.pendingBattleSectorId = targetSec;
  c3.pendingBattleEnemyFaction = 'xyntaria';
  c3.pendingBattleFleetIds = [fX.id, fV.id];
  const sim3 = buildThreeWayBattle(c3, {
    id: 'aib_3w',
    kind: 'sector',
    sectorId: targetSec,
    label: SECTOR_BY_ID[targetSec].name,
    factionA: 'xyntaria',
    factionB: 'vanati',
    fleetIdA: fX.id,
    fleetIdB: fV.id,
    initialPowerA: 100,
    initialPowerB: 100,
    currentPowerA: 100,
    currentPowerB: 100,
    progress: 50,
    durationSec: 30,
    elapsedSec: 0,
    hasPlayerSide: false,
  });
  // Destroy all Vanati ships and all but 1 Xyntaria ship
  sim3.ships = sim3.ships.filter((s) => {
    if (s.faction === 'vanati') return false;
    if (s.faction === 'xyntaria') return s.id === sim3.ships.find((x) => x.faction === 'xyntaria')?.id;
    return true;
  });
  sim3.winner = 'thanaric';
  const sum = sim3.getSummary()!;
  applyBattleResultToCampaign(c3, targetSec, sum);

  assert.equal(c3.sectors[targetSec].owner, 'thanaric');
  assert.equal(c3.fleets.some((f) => f.faction === 'vanati' && f.sectorId === targetSec), false, 'Wiped 3-way rival must be removed');
  const survX = c3.fleets.find((f) => f.faction === 'xyntaria' && f.sectorId === targetSec);
  assert.ok(survX && survX.ships.length < xInitCount, '3-way survivor must take recorded losses');
});

