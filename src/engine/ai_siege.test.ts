import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialCampaign,
  moveFleetToSector,
  stepCampaign,
} from './campaign';
import {
  calculateFactionIncomeBreakdown,
  canMoveFleetAlongLane,
  computeFleetSiegeSpeedMult,
  computeSiegeDurationSec,
} from './rules';
import { BattleSimulation } from './simulation';
import { StrategicAI } from '../ai/strategicAI';
import { TacticalAI } from '../ai/tacticalAI';
import { BATTLE_CONFIG } from '../data/battleConfig';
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

test('hostile planets require planetary siege, heavy ships speed it up, and besieged worlds lose income', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const target = SECTOR_BY_ID['thanaric_prime'].neighbors[0];
  c.sectors[target].owner = 'vanati';
  c.sectors[target].structures = ['mining_station'];

  const incBefore = calculateFactionIncomeBreakdown(c, 'vanati').grossCredits;

  // Place a hostile Thanaric fleet in orbit of undefended Vanati sector
  const tFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  tFleet.sectorId = target;
  tFleet.movingToSectorId = null;

  // Heavy ships speed siege up vs corvettes
  const corvetteMult = computeFleetSiegeSpeedMult([{ unitId: 'vigil' }]);
  const capitalMult = computeFleetSiegeSpeedMult([{ unitId: 'imperator' }]);
  assert.ok(capitalMult > corvetteMult);

  // Fortified/home base takes longer than regular planet
  const normalDur = computeSiegeDurationSec(c.sectors[target]);
  const homeDur = computeSiegeDurationSec(c.sectors['vanati_prime']);
  assert.ok(homeDur > normalDur);
  assert.ok(normalDur >= 120 && homeDur <= BATTLE_CONFIG.siege.maxDurationSec);

  // Step 5s -> siege starts, income drops immediately
  stepCampaign(c, 5);
  assert.equal(c.sectors[target].isBesieged, true);
  assert.ok((c.sectors[target].siegeProgress ?? 0) > 0);
  const incDuring = calculateFactionIncomeBreakdown(c, 'vanati').grossCredits;
  assert.ok(incDuring < incBefore);

  // Remove attacker -> siege slowly recovers
  const progPeak = c.sectors[target].siegeProgress ?? 0;
  tFleet.sectorId = 'thanaric_prime';
  stepCampaign(c, 10);
  assert.equal(c.sectors[target].isBesieged, false);
  assert.ok((c.sectors[target].siegeProgress ?? 0) < progPeak);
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

  // Adding overwhelming force unlocks auto-resolve
  sim.spawnShip('imperator', 'thanaric', 900, 1200, 0);
  sim.spawnShip('imperator', 'thanaric', 900, 800, 0);
  const check = sim.canAutoResolve();
  assert.equal(check.available, true);
  assert.equal(check.favored, 'thanaric');
  assert.equal(sim.autoResolve(), 'thanaric');
  assert.equal(sim.winner, 'thanaric');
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

