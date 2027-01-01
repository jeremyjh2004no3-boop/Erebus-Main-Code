import test from 'node:test';
import assert from 'node:assert/strict';
import { GALAXY_SECTORS, SECTOR_BY_ID } from '../data/galaxy';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import {
  DIRECTOR_MAX_DWELL_SEC,
  DIRECTOR_MIN_DWELL_SEC,
} from '../render3d/cinematicDirector';
import {
  DEFAULT_BATTLE_SIZE,
  MAX_DEFENSE_STATION_LEVEL,
  getDefenseStationGarrisonUnits,
  getDefenseStationUpgradeCost,
  getNextCycleSpeed,
  sanitizeBattleSize,
} from './garrison';
import {
  applyBattleResultToCampaign,
  combineFleetsInSector,
  createInitialCampaign,
  createStandingFleet,
  recruitAdmiral,
  upgradeDefenseStation,
} from './campaign';
import { BattleSimulation } from './simulation';
import { calculateFactionIncomeBreakdown } from './rules';
import { BATTLE_CONFIG } from '../data/battleConfig';
import { getAdmiralUnlockTech, getFactionAdmirals } from './admirals';

test('hyperspace road between erebus_core and obsidian_maw is severed both ways', () => {
  assert.ok(!SECTOR_BY_ID.erebus_core.neighbors.includes('obsidian_maw'));
  assert.ok(!SECTOR_BY_ID.obsidian_maw.neighbors.includes('erebus_core'));
});

test('all sectors have simple unique planet names without location suffixes', () => {
  const seen = new Set<string>();
  const banned = /\b(Citadel|Belt|Gate|Reach|Drift|Core|Maw|Expanse|Wells|Rift|Anchor|Basin|Relay|Forge|Bastion|Spire|Shoals|Vault|Crown|Veil|Shelf|Corona|Trench|Mire|Haven|Cradle|Yard|Array|Arch|Well|Dock|Chain|Ridge|Foundry)\b/i;
  for (const s of GALAXY_SECTORS) {
    if (!s.isWormhole) {
      assert.ok(!banned.test(s.name), `Sector ${s.id} still has location-style name: ${s.name}`);
    }
    assert.ok(!seen.has(s.name), `Duplicate planet name found: ${s.name}`);
    seen.add(s.name);
  }
});

test('dronos faction colors are distinct industrial orange', () => {
  const dronos = FACTIONS.dronos;
  assert.equal(dronos.primaryColor, '#ea580c');
  assert.equal(dronos.accentColor, '#f97316');
  assert.equal(SECTOR_BY_ID.dronos_prime.planetHue, 30);
});

test('speed cycle follows exact 1x -> 2x -> 4x -> 8x -> 16x -> 0.5x -> 1x order', () => {
  const seq = [1, 2, 4, 8, 16, 0.5, 1];
  for (let i = 0; i < seq.length - 1; i++) {
    assert.equal(getNextCycleSpeed(seq[i]), seq[i + 1]);
  }
  assert.deepEqual([...BATTLE_CONFIG.speeds], [0.5, 1, 2, 4, 8, 16]);
});

test('battle size sanitization and director dwell window match spec', () => {
  assert.equal(DEFAULT_BATTLE_SIZE, 20);
  assert.equal(sanitizeBattleSize(10), 10);
  assert.equal(sanitizeBattleSize(20), 20);
  assert.equal(sanitizeBattleSize(40), 40);
  assert.equal(sanitizeBattleSize(80), 80);
  assert.equal(sanitizeBattleSize(100), 100);
  assert.equal(sanitizeBattleSize(999), 20);
  assert.equal(DIRECTOR_MIN_DWELL_SEC, 5.0);
  assert.equal(DIRECTOR_MAX_DWELL_SEC, 10.0);
});

test('defense station levels 1..5 yield escalating valid garrison fleets', () => {
  for (const faction of ['thanaric', 'vanati', 'xyntaria', 'dronos'] as const) {
    let prevLen = 0;
    for (let lv = 1; lv <= MAX_DEFENSE_STATION_LEVEL; lv++) {
      const garrison = getDefenseStationGarrisonUnits(faction, lv);
      assert.ok(garrison.length >= prevLen, `${faction} Lv ${lv} garrison should not shrink`);
      prevLen = garrison.length;
      for (const unitId of garrison) {
        assert.ok(UNITS[unitId], `Unknown garrison unitId ${unitId} for ${faction} Lv ${lv}`);
      }
    }
  }
  const c2 = getDefenseStationUpgradeCost(2);
  const c5 = getDefenseStationUpgradeCost(5);
  assert.ok(c5.credits > c2.credits && c5.alloys > c2.alloys);

  const state = createInitialCampaign('vanati', 'normal');
  const home = state.sectors.vanati_prime;
  if (!home.structures.includes('defense_station')) home.structures.push('defense_station');
  home.defenseStationLevel = 1;
  state.credits.vanati = 5000;
  state.alloys.vanati = 2000;
  const up = upgradeDefenseStation(state, 'vanati', 'vanati_prime');
  assert.equal(up.error, null);
  assert.equal(up.level, 2);
  assert.equal(home.defenseStationLevel, 2);
});

test('createStandingFleet requires military_academy, caps 5 admirals, and blocks combine', () => {
  const state = createInitialCampaign('vanati', 'normal');
  state.credits.vanati = 20000;
  const secId = 'vanati_prime';
  const sec = state.sectors[secId];
  sec.structures = sec.structures.filter((s) => s !== 'military_academy');

  const usedAdms = new Set(state.fleets.filter((f) => f.faction === 'vanati').flatMap((f) => f.admiralIds ?? []));
  const freeAdms = getFactionAdmirals('vanati').filter((a) => !usedAdms.has(a.id));

  // Fails without military_academy
  const noAcad = createStandingFleet(state, 'vanati', secId, [freeAdms[0].id]);
  assert.ok(noAcad.error);

  // Add academy and verify 6 admirals rejected
  sec.structures.push('military_academy');
  const tooMany = createStandingFleet(
    state,
    'vanati',
    secId,
    freeAdms.slice(0, 6).map((a) => a.id),
  );
  assert.ok(tooMany.error);

  // Create standing fleet with 2 admirals
  const created = createStandingFleet(state, 'vanati', secId, [freeAdms[0].id, freeAdms[1].id], 'Honor Guard');
  assert.equal(created.error, null);
  assert.ok(created.fleetId);
  const stdFleet = state.fleets.find((f) => f.id === created.fleetId)!;
  assert.equal(stdFleet.isStandingArmy, true);
  assert.equal(stdFleet.name, 'Honor Guard');

  // Cannot combine standing army with existing fleet in the same sector
  const combErr = combineFleetsInSector(state, 'vanati', secId, stdFleet.id);
  assert.ok(combErr);

  // Rejects locked higher-tier admiral ranks until the hierarchical tech is researched
  const lockedPilot = getFactionAdmirals('vanati').find((a) => a.rankTier === 2)!;
  const lockedRes = createStandingFleet(state, 'vanati', secId, [lockedPilot.id]);
  assert.ok(lockedRes.error && /locked/i.test(lockedRes.error));

  const unlockTech = getAdmiralUnlockTech('vanati', lockedPilot.role)!;
  assert.ok(unlockTech);
  state.completedResearch.vanati.push(unlockTech.id);
  const unlockedRes = createStandingFleet(state, 'vanati', secId, [lockedPilot.id], 'Pilot Wing');
  assert.equal(unlockedRes.error, null);
  assert.ok(unlockedRes.fleetId);
});

test('applyBattleResultToCampaign does not auto-combine separate player fleets after battle', () => {
  const state = createInitialCampaign('vanati', 'normal');
  const secId = 'vanati_prime';
  const f1 = state.fleets.find((f) => f.faction === 'vanati')!;
  const shipA = f1.ships[0];
  const shipB = f1.ships[1];
  f1.ships = [shipA];
  state.fleets.push({
    id: 'flt_second_test',
    faction: 'vanati',
    sectorId: secId,
    ships: [shipB],
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 6,
    isStandingArmy: true,
    name: 'Independent Division',
  });
  state.pendingBattleSectorId = secId;
  state.pendingBattleEnemyFaction = 'thanaric';

  applyBattleResultToCampaign(state, secId, {
    winner: 'vanati',
    duration: 120,
    playerBaseHpRatio: 1,
    enemyBaseHpRatio: 0,
    survivingPlayerShips: [shipA, shipB],
    survivingEnemyShips: [],
    shipsLost: { thanaric: 0, vanati: 0, xyntaria: 0, dronos: 0, kurax: 0 },
    shipsDestroyed: { thanaric: 0, vanati: 0, xyntaria: 0, dronos: 0, kurax: 0 },
    damageDealtByFaction: { thanaric: 0, vanati: 0, xyntaria: 0, dronos: 0, kurax: 0 },
    mvpShips: [],
    casualties: [],
    killFeed: [],
  });

  const survivors = state.fleets.filter((f) => f.faction === 'vanati' && f.sectorId === secId);
  assert.equal(survivors.length, 2, 'Two pre-battle fleets must remain separate after battle');
});

test('anti-snowball applies overextension upkeep and AI parity income boost', () => {
  const baseState = createInitialCampaign('vanati', 'normal');
  const bigState = createInitialCampaign('vanati', 'normal');
  // Assign 12 extra sectors to player in bigState
  let count = 0;
  for (const s of Object.values(bigState.sectors)) {
    if (s.owner === null && count < 12) {
      s.owner = 'vanati';
      count++;
    }
  }
  const baseUpkeep = calculateFactionIncomeBreakdown(baseState, 'vanati').upkeep;
  const bigUpkeep = calculateFactionIncomeBreakdown(bigState, 'vanati').upkeep;
  assert.ok(bigUpkeep > baseUpkeep, 'Controlling many planets should increase fleet upkeep via overextension');

  const baseAiGross = calculateFactionIncomeBreakdown(baseState, 'thanaric').grossCredits;
  const parityAiGross = calculateFactionIncomeBreakdown(bigState, 'thanaric').grossCredits;
  assert.ok(parityAiGross > baseAiGross, 'Trailing AI factions should receive comeback parity income');
});

test('createStandingFleet waives military_academy when faction has no active fleets remaining', () => {
  const state = createInitialCampaign('vanati', 'normal');
  state.credits.vanati = 20000;
  const secId = 'vanati_prime';
  state.sectors[secId].structures = state.sectors[secId].structures.filter((s) => s !== 'military_academy');
  // Wipe all active Vanati fleets
  state.fleets = state.fleets.filter((f) => f.faction !== 'vanati');

  const freeAdm = getFactionAdmirals('vanati').find((a) => a.rankTier === 1)!;
  const created = createStandingFleet(state, 'vanati', secId, [freeAdm.id], 'Recovery Fleet');
  assert.equal(created.error, null);
  assert.ok(created.fleetId);
});

test('recruitAdmiral attaches directly into targetFleetId without creating a separate fleet', () => {
  const state = createInitialCampaign('thanaric', 'normal');
  state.credits.thanaric = 20000;
  const secId = 'thanaric_prime';
  const fleet = state.fleets.find((f) => f.faction === 'thanaric' && f.sectorId === secId)!;
  const beforeFleetCount = state.fleets.length;
  const beforeAdmCount = fleet.admiralIds?.length ?? (fleet.admiralId ? 1 : 0);
  const freeAdm = getFactionAdmirals('thanaric').find(
    (a) => a.rankTier === 1 && !(fleet.admiralIds ?? []).includes(a.id)
  )!;

  const res = recruitAdmiral(state, 'thanaric', freeAdm.id, secId, fleet.id);
  assert.equal(res.error, null);
  assert.equal(res.fleetId, fleet.id);
  assert.equal(state.fleets.length, beforeFleetCount, 'Should not spawn a separate fleet when attaching to targetFleetId');
  assert.equal(fleet.admiralIds?.length, beforeAdmCount + 1);
  assert.ok(fleet.ships.some((s) => s.admiralId === freeAdm.id));
});

test('Galactic Conquest battle awards victory to defender after 20-minute timer expires', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
    sectorId: 'aurelia',
    attackerFaction: 'thanaric',
    defenderFaction: 'vanati',
    battleTimeLimitSec: BATTLE_CONFIG.campaignTimeLimitSec,
  });
  sim.spawnShip('sentinel', 'thanaric', 1000, 1200, 0);
  sim.spawnShip('wasp', 'vanati', 5000, 1200, Math.PI);
  sim.elapsed = BATTLE_CONFIG.campaignTimeLimitSec + 1;
  for (let i = 0; i < 12; i++) sim.step(0.05);
  assert.equal(sim.winner, 'vanati', 'Defender should win when 20-minute timer expires');
});
