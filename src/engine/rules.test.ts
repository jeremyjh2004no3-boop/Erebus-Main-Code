import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamage,
  updateShieldRegen,
  isDetectedBySensor,
  stepSectorCapture,
  SHIELD_REGEN_DELAY,
  getEffectiveSpeed,
  calculateFactionIncome,
  calculateFactionIncomeBreakdown,
  calculateFactionFleetCap,
  calculateFactionStorageCaps,
  areSectorsConnected,
  classifyKillCamTarget,
  computeSectorVisibility,
  isEnemyFleetVisible,
  checkCampaignWinner,
} from './rules';
import { UNITS, PLAYABLE_UNIT_IDS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import { GALAXY_SECTORS } from '../data/galaxy';
import { STRUCTURES } from '../data/structures';
import type { FactionId } from '../data/types';
import { ECONOMY_CONFIG, getUnitBuildTime, getUnitEffectiveCost } from '../data/economyConfig';
import { isUnitUnlocked, STARTER_UNLOCKED_UNITS, TECH_TREE } from '../data/techTree';
import { TECH_TREE_EXPANSION } from '../data/techTreeExpansion';
import { countTotalExpandedLines, getExpandedLines } from './commsLinesExpansion';
import { COMMS_EVENT_SPECS, type CommsEventType } from './comms';
import { createDefaultMultiSkirmishConfig } from '../data/skirmishPresets';
import { BattleSimulation } from './simulation';
import {
  buildDeepSpaceBattle,
  createInitialCampaign,
  getFacilityCapitalSlotCount,
  queueUnitBuild,
  stepCampaign,
  transferPlanetMoons,
} from './campaign';
import type { CampaignState } from '../data/types';

test('all 153 playable units across 5 factions have valid weapon, hangar, and stat references', () => {
  assert.equal(PLAYABLE_UNIT_IDS.length, 153);
  for (const id of PLAYABLE_UNIT_IDS) {
    const u = UNITS[id];
    assert.ok(u, `Missing unit ${id}`);
    for (const hp of u.hardpoints) {
      assert.ok(WEAPONS[hp.weaponId], `Unit ${id} references unknown weapon ${hp.weaponId}`);
    }
    for (const h of u.hangars) {
      assert.ok(UNITS[h.unitId], `Unit ${id} hangar references unknown fighter ${h.unitId}`);
    }
  }
});

test('Revenant Defender (Vanati) and Xyntaria strike craft have energy shields while unshielded fighters do not', () => {
  for (const id of PLAYABLE_UNIT_IDS) {
    const u = UNITS[id];
    if (u.isStarfighter) {
      if (u.id === 'revenant' || u.faction === 'xyntaria') {
        assert.ok(u.maxShield > 0, `${u.name} must have shields`);
      } else {
        assert.equal(u.maxShield, 0, `${u.name} should have no shields`);
      }
    }
  }
});

test('damage applies Shield -> Armor -> Hull with Ion x2 vs shield and Railgun x1.5 vs armor', () => {
  const targetDef = UNITS['mars'];
  const ion = WEAPONS['ion_medium'];
  const res1 = applyDamage(
    { shield: 100, armor: 100, hull: 100, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    ion,
    40,
    { accuracyRoll: 0.01 }
  );
  assert.equal(res1.shield, 20);
  assert.equal(res1.armor, 100);
  assert.equal(res1.hull, 100);

  const rail = WEAPONS['railgun_light'];
  const res2 = applyDamage(
    { shield: 0, armor: 100, hull: 100, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    rail,
    40,
    { accuracyRoll: 0.01 }
  );
  assert.equal(res2.armor, 40);
  assert.equal(res2.hull, 100);
});

test('rear hits deal heavier engine subsystem damage than frontal hits', () => {
  const targetDef = UNITS['legatus'];
  const plasma = WEAPONS['plasma_heavy'];
  const front = applyDamage(
    { shield: 0, armor: 200, hull: 200, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, rearHit: false }
  );
  const rear = applyDamage(
    { shield: 0, armor: 200, hull: 200, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, rearHit: true }
  );
  assert.ok(rear.subsystemEngine < front.subsystemEngine, 'Rear hit should cripple engines harder');
});

test('shields only regenerate after 6 seconds without damage', () => {
  assert.equal(updateShieldRegen(50, 200, 20, SHIELD_REGEN_DELAY - 0.1, 1), 50);
  assert.equal(updateShieldRegen(50, 200, 20, SHIELD_REGEN_DELAY, 1), 70);
  assert.equal(updateShieldRegen(195, 200, 20, SHIELD_REGEN_DELAY + 2, 1), 200);
});

test('target marking increases damage by 25%', () => {
  const targetDef = UNITS['legatus'];
  const plasma = WEAPONS['plasma_medium'];
  const unmarked = applyDamage(
    { shield: 500, armor: 500, hull: 500, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01 }
  );
  const marked = applyDamage(
    { shield: 500, armor: 500, hull: 500, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: true },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01 }
  );
  assert.equal(unmarked.shieldDamage, 100);
  assert.equal(marked.shieldDamage, 125);
});

test('large weapons have lower hit chance against small evasive fighters', () => {
  const fighter = UNITS['phantom'];
  const heavy = WEAPONS['plasma_heavy'];
  const flak = WEAPONS['flak_rapid'];
  const heavyMiss = applyDamage(
    { shield: 0, armor: 10, hull: 30, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    fighter,
    heavy,
    50,
    { accuracyRoll: 0.45 }
  );
  const flakHit = applyDamage(
    { shield: 0, armor: 10, hull: 30, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    fighter,
    flak,
    12,
    { accuracyRoll: 0.45 }
  );
  assert.equal(heavyMiss.evaded, true);
  assert.equal(flakHit.evaded, false);
});

test('cloaked units evade detection outside reduced sensor range', () => {
  assert.equal(isDetectedBySensor(0, 0, 500, 300, 0, true, 0.4), false);
  assert.equal(isDetectedBySensor(0, 0, 500, 150, 0, true, 0.4), true);
  assert.equal(isDetectedBySensor(0, 0, 500, 450, 0, false, 1.0), true);
});

test('boarding and engine damage reduce ship speed cleanly', () => {
  assert.equal(getEffectiveSpeed(100, 100, 0, 0), 100);
  assert.equal(getEffectiveSpeed(100, 100, 2, 0), 50);
  assert.equal(getEffectiveSpeed(100, 100, 0, 3), 15);
  assert.equal(getEffectiveSpeed(100, 20, 0, 0), 30);
});

test('sector capture completes after holding an uncontested sector', () => {
  const step1 = stepSectorCapture(0, null, null, 'thanaric', 6);
  assert.equal(step1.captured, false);
  assert.equal(Math.round(step1.progress), 50);
  const step2 = stepSectorCapture(step1.progress, step1.capturingFaction, step1.owner, 'thanaric', 6.1);
  assert.equal(step2.captured, true);
  assert.equal(step2.owner, 'thanaric');
});

test('galaxy connectivity, halved credit economy, upkeep, alloys, and fleet cap match economyConfig', () => {
  assert.equal(GALAXY_SECTORS.length, 49);
  assert.equal(areSectorsConnected('thanaric_prime', 'iron_gate'), true);
  assert.equal(areSectorsConnected('thanaric_prime', 'vanati_prime'), false);

  // Verify every hyperlane link is bidirectional & all 48 worlds are reachable from thanaric_prime
  const byId = new Map(GALAXY_SECTORS.map((s) => [s.id, s]));
  for (const s of GALAXY_SECTORS) {
    assert.ok(s.neighbors.length > 0, `Sector ${s.id} must have at least one hyperlane`);
    for (const nb of s.neighbors) {
      const target = byId.get(nb);
      assert.ok(target, `Sector ${s.id} references unknown neighbor ${nb}`);
      assert.ok(target.neighbors.includes(s.id), `Hyperlane ${s.id} -> ${nb} is not symmetric`);
    }
  }
  const visited = new Set<string>(['thanaric_prime']);
  const queue = ['thanaric_prime'];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nb of byId.get(cur)!.neighbors) {
      if (!visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }
  assert.equal(visited.size, GALAXY_SECTORS.length, 'All 48 sectors must form a single connected graph');

  const mockCampaign = {
    difficulty: 'normal',
    playerFaction: 'thanaric',
    elapsedTime: 0,
    credits: { thanaric: 500, vanati: 500 },
    alloys: { thanaric: 200, vanati: 200 },
    sectors: {
      thanaric_prime: {
        id: 'thanaric_prime',
        owner: 'thanaric',
        exploredBy: { thanaric: true, vanati: false },
        structures: ['mining_station', 'orbital_shipyard'],
        captureProgress: 0,
        capturingFaction: null,
        hasBase: true,
        baseUnitId: 'thanaric_base',
        baseHpRatio: 1,
      },
    },
    moons: {},
    fleets: [],
    buildQueues: { thanaric: [], vanati: [] },
    completedResearch: { thanaric: [], vanati: [] },
    selectedSectorId: null,
    selectedMoonId: null,
    selectedFleetId: null,
    pendingBattleSectorId: null,
    winner: null,
    autosaveTimestamp: 0,
    battlesWon: 0,
    shipsLost: 0,
    enemiesDestroyed: 0,
    speed: 1,
    alerts: [],
    constructionPaused: { thanaric: false, vanati: false },
  } as unknown as CampaignState;

  const bd = calculateFactionIncomeBreakdown(mockCampaign, 'thanaric');
  assert.equal(bd.grossCredits, (18 + 14) * ECONOMY_CONFIG.creditIncomeMultiplier);
  assert.equal(calculateFactionIncome(mockCampaign, 'thanaric'), bd.netCredits);
  assert.ok(bd.alloys > 0, 'Should generate alloys from sector and mining station');
  assert.equal(calculateFactionFleetCap(mockCampaign, 'thanaric'), 0);
  mockCampaign.fleets = [
    {
      id: 'f1',
      faction: 'thanaric',
      sectorId: 'thanaric_prime',
      ships: [],
      originSectorId: null,
      movingToSectorId: null,
      travelProgress: 0,
      travelDuration: 6,
      patrolMoonId: null,
      admiralId: 'thanaric_soldier_0',
      admiralIds: ['thanaric_soldier_0'],
    },
  ];
  assert.equal(calculateFactionFleetCap(mockCampaign, 'thanaric'), 16);
});

test('capital/cruiser cost multipliers, +25% escalating cost, and 60-150s capital build time', () => {
  const cap = UNITS['imperator'];
  const cruiser = UNITS['legatus'];
  const corvette = UNITS['vindicator'];

  const baseCap = getUnitEffectiveCost(cap, 0);
  const secondCap = getUnitEffectiveCost(cap, 1);
  assert.equal(baseCap.credits, Math.round(cap.cost * 2.5));
  assert.equal(secondCap.credits, Math.round(baseCap.credits * 1.25));

  const cruiserCost = getUnitEffectiveCost(cruiser, 0);
  assert.equal(cruiserCost.credits, Math.round(cruiser.cost * 1.5));

  const corvCost = getUnitEffectiveCost(corvette, 0);
  assert.equal(corvCost.credits, Math.round(corvette.cost * 1.0));

  const capTime = getUnitBuildTime(cap, 1);
  assert.ok(capTime >= 60 && capTime <= 150, `Capital build time ${capTime}s out of 60..150s`);
});

test('tech tree ships are locked at start and starter fleet only uses unlocked units', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  assert.equal(isUnitUnlocked('thanaric', 'mars', c.completedResearch.thanaric), false);
  assert.equal(isUnitUnlocked('thanaric', 'imperator', c.completedResearch.thanaric), false);
  assert.equal(isUnitUnlocked('thanaric', 'vindicator', c.completedResearch.thanaric), true);

  for (const s of c.fleets.filter((f) => f.faction === 'thanaric')[0].ships) {
    if (UNITS[s.unitId]?.isCommandShip) continue;
    assert.ok(
      STARTER_UNLOCKED_UNITS.thanaric.includes(s.unitId),
      `Starter fleet contains locked ship ${s.unitId}`
    );
  }

  // Attempting to queue locked cruiser fails
  const lockErr = queueUnitBuild(c, 'thanaric', 'mars', 'thanaric_prime');
  assert.ok(lockErr, 'Locked cruiser must not be buildable before research');
});

test('capital slot limit is 1 per facility and planet flip transfers moons with unrest', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  c.credits.thanaric = 50000;
  c.alloys.thanaric = 50000;
  c.completedResearch.thanaric.push(...TECH_TREE.thanaric.map((t) => t.id));

  const slots = getFacilityCapitalSlotCount(c, 'thanaric', 'thanaric_prime');
  assert.equal(slots.max, 1);

  // Add a Council Admiral so capital ship fits under per-Admiral command capacity
  c.fleets.push({
    id: 'flt_gov_cap',
    faction: 'thanaric',
    sectorId: 'thanaric_prime',
    ships: [],
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 6,
    patrolMoonId: null,
    admiralId: 'thanaric_gov_0',
    admiralIds: ['thanaric_gov_0'],
  });

  const err1 = queueUnitBuild(c, 'thanaric', 'aurelius', 'thanaric_prime', 'flt_gov_cap');
  assert.equal(err1, null);
  const err2 = queueUnitBuild(c, 'thanaric', 'imperator', 'thanaric_prime', 'flt_gov_cap');
  assert.ok(err2, 'Second concurrent capital at same facility must be blocked');

  transferPlanetMoons(c, 'thanaric_prime', 'vanati');
  const primeMoons = Object.values(c.moons).filter((m) => m.parentSectorId === 'thanaric_prime');
  assert.ok(primeMoons.length > 0);
  for (const m of primeMoons) {
    assert.equal(m.owner, 'vanati');
    assert.ok(m.unrestTimer > 0, 'Transferred moon must begin unrest period');
  }
});

test('upkeep floor never pushes credits below 0 and pauses construction', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  c.credits.thanaric = 0;
  const playerFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  for (let i = 0; i < 12; i++) {
    playerFleet.ships.push({
      id: `imp_${i}`,
      unitId: 'imperator',
      hullRatio: 1,
      armorRatio: 1,
      shieldRatio: 1,
      subsystemEngine: 100,
      subsystemWeapon: 100,
    });
  }
  c.buildQueues.thanaric.push({
    id: 'qtest',
    kind: 'unit',
    targetId: 'vindicator',
    label: 'Vindicator',
    remainingTime: 10,
    totalTime: 10,
    cost: 100,
    sectorId: 'thanaric_prime',
  });
  stepCampaign(c, 1);
  assert.ok(c.credits.thanaric >= 0, 'Credits must never drop below 0');
  assert.equal(c.constructionPaused.thanaric, true, 'Construction must pause when broke under upkeep');
  assert.equal(c.buildQueues.thanaric[0].remainingTime, 10, 'Paused queue must not advance');
});

test('non-starfighter warships scale clearly by ship class tier with valid finite dimensions', () => {
  assert.ok(UNITS['imperator'].length / UNITS['piercer'].length >= 15, 'Dreadnought should tower over fighters');
  assert.ok(UNITS['mars'].length / UNITS['piercer'].length >= 11, 'Mars Destroyer should dwarf fighters');
  assert.ok(UNITS['imperator'].length > UNITS['xeraphen'].length, 'Capital should tower over battlecruiser');
  assert.ok(UNITS['xeraphen'].length > UNITS['mars'].length, 'Battlecruiser should outscale destroyer');
  assert.ok(UNITS['mars'].length > UNITS['vindicator'].length, 'Destroyer should outscale frigate');
  assert.ok(UNITS['vindicator'].length > UNITS['sentinel'].length, 'Frigate should outscale corvette');
  for (const u of Object.values(UNITS)) {
    assert.ok(Number.isFinite(u.length) && u.length > 0, `${u.id} invalid length`);
    assert.ok(Number.isFinite(u.width) && u.width > 0, `${u.id} invalid width`);
    assert.ok(Number.isFinite(u.radius) && u.radius > 0, `${u.id} invalid radius`);
    for (const hp of u.hardpoints) {
      assert.ok(Number.isFinite(hp.x) && Number.isFinite(hp.y), `${u.id} invalid hardpoint`);
    }
  }
});

test('dynamic fog-of-war conceals unspotted stationary and moving enemy fleets until covered by sensors or scouts', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  // Find a deep enemy sector outside Thanaric initial 1-hop sensor coverage
  const initialIntel = computeSectorVisibility(c, 'thanaric');
  assert.equal(initialIntel.visibility['thanaric_prime'], 'visible');
  assert.equal(initialIntel.visibility['vanati_prime'], 'unexplored');

  // Place a stationary enemy fleet in an unexplored world and a moving enemy fleet between two unexplored worlds
  const remoteSec = GALAXY_SECTORS.find(
    (s) => s.id !== 'vanati_prime' && initialIntel.visibility[s.id] === 'unexplored' &&
      s.neighbors.every((nb) => initialIntel.visibility[nb] === 'unexplored' && !initialIntel.sensorPing.has(nb))
  );
  assert.ok(remoteSec, 'Should find a deep unexplored sector for fog testing');
  const remoteNb = remoteSec.neighbors[0];

  const hiddenStationary = {
    id: 'enemy_hidden_stat',
    faction: 'vanati' as const,
    sectorId: remoteSec.id,
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 10,
    patrolMoonId: null,
    ships: [{ id: 'es1', unitId: 'sentinel', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 }],
  };
  const hiddenMoving = {
    id: 'enemy_hidden_move',
    faction: 'vanati' as const,
    sectorId: remoteSec.id,
    originSectorId: remoteSec.id,
    movingToSectorId: remoteNb,
    travelProgress: 0.45,
    travelDuration: 10,
    patrolMoonId: null,
    ships: [{ id: 'es2', unitId: 'sentinel', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 }],
  };

  assert.equal(isEnemyFleetVisible(hiddenStationary, 'thanaric', initialIntel), false);
  assert.equal(isEnemyFleetVisible(hiddenMoving, 'thanaric', initialIntel), false);

  // Even when previously explored (shrouded), enemy fleets remain concealed outside live sensors
  c.sectors[remoteSec.id].exploredBy.thanaric = true;
  const shroudedIntel = computeSectorVisibility(c, 'thanaric');
  assert.equal(shroudedIntel.visibility[remoteSec.id], 'shrouded');
  assert.equal(isEnemyFleetVisible(hiddenStationary, 'thanaric', shroudedIntel), false);
  assert.equal(isEnemyFleetVisible(hiddenMoving, 'thanaric', shroudedIntel), false);

  // Adding a scouting fleet (corvette/frigate) in a neighbor reveals the sector and moving enemy fleet
  const scoutFleet = {
    id: 'than_scout',
    faction: 'thanaric' as const,
    sectorId: remoteNb,
    originSectorId: null,
    movingToSectorId: null,
    travelProgress: 0,
    travelDuration: 10,
    patrolMoonId: null,
    ships: [{ id: 'sc1', unitId: 'lancer', hullRatio: 1, armorRatio: 1, shieldRatio: 1, subsystemEngine: 100, subsystemWeapon: 100 }],
  };
  c.fleets.push(scoutFleet);
  const scoutedIntel = computeSectorVisibility(c, 'thanaric');
  assert.equal(scoutedIntel.visibility[remoteSec.id], 'visible');
  assert.equal(isEnemyFleetVisible(hiddenStationary, 'thanaric', scoutedIntel), true);
  assert.equal(isEnemyFleetVisible(hiddenMoving, 'thanaric', scoutedIntel), true);

  // Removing the scout transitions the world back to shrouded and re-conceals enemy movements
  c.fleets = c.fleets.filter((f) => f.id !== 'than_scout');
  const postScoutIntel = computeSectorVisibility(c, 'thanaric');
  assert.equal(postScoutIntel.visibility[remoteSec.id], 'shrouded');
  assert.equal(isEnemyFleetVisible(hiddenStationary, 'thanaric', postScoutIntel), false);
  assert.equal(isEnemyFleetVisible(hiddenMoving, 'thanaric', postScoutIntel), false);

  // Owning a sector with a Sensor Array extends live visibility to neighbors and 2-hop ping
  const farNb = GALAXY_SECTORS.find(
    (s) => s.id === remoteSec.neighbors[1]
  ) ?? GALAXY_SECTORS.find((s) => s.id === remoteNb)!;
  c.sectors[farNb.id].owner = 'thanaric';
  c.sectors[farNb.id].structures.push('sensor_array');
  const sensorIntel = computeSectorVisibility(c, 'thanaric');
  assert.equal(sensorIntel.sensorSources.has(farNb.id), true);
  assert.equal(sensorIntel.visibility[remoteSec.id], 'visible');
  assert.equal(isEnemyFleetVisible(hiddenMoving, 'thanaric', sensorIntel), true);
});

test('kill camera target classification prioritizes bases, flagships, and capitals while ignoring small ships', () => {
  assert.equal(classifyKillCamTarget(UNITS['piercer']).priority, 'none');
  assert.equal(classifyKillCamTarget(UNITS['vindicator']).priority, 'none');
  assert.equal(classifyKillCamTarget(UNITS['sentinel']).priority, 'none');
  assert.equal(classifyKillCamTarget(UNITS['legatus']).priority, 'none');

  assert.equal(classifyKillCamTarget(UNITS['mars']).priority, 'none');

  const sov = classifyKillCamTarget(UNITS['sovereign']);
  assert.equal(sov.priority, 'capital');
  assert.equal(sov.weight, 1);

  const capUnits = Object.values(UNITS).filter((u) => u.shipClass === 'capital');
  assert.ok(capUnits.length > 0);
  for (const u of capUnits) {
    const cls = classifyKillCamTarget(u);
    assert.ok(cls.priority === 'capital' || cls.priority === 'flagship');
    assert.ok(cls.weight >= 1 && cls.weight <= 2);
  }

  for (const id of ['imperator', 'aurelius', 'alpha']) {
    const flagship = classifyKillCamTarget(UNITS[id]);
    assert.equal(flagship.priority, 'flagship', `${id} should be flagship`);
    assert.equal(flagship.weight, 2);
  }

  const base = classifyKillCamTarget(UNITS['thanaric_base']);
  assert.equal(base.priority, 'base');
  assert.equal(base.weight, 3);
});

test('all weapon categories, charging weapons, and unique per-ship loadouts are wired properly', () => {
  const requiredKinds = [
    'plasma',
    'ballistic',
    'energy',
    'laser',
    'emp',
    'ion',
    'railgun',
    'missile',
    'torpedo',
    'gravityBomb',
    'supercannon',
  ] as const;

  const equippedKinds = new Set<string>();
  const chargingWeaponsByFaction: Record<FactionId, Set<string>> = {
    thanaric: new Set(),
    vanati: new Set(),
    xyntaria: new Set(),
    dronos: new Set(),
    kurax: new Set(),
  };

  const loadoutSignaturesByFaction: Record<FactionId, Map<string, string>> = {
    thanaric: new Map(),
    vanati: new Map(),
    xyntaria: new Map(),
    dronos: new Map(),
    kurax: new Map(),
  };

  for (const id of PLAYABLE_UNIT_IDS) {
    const u = UNITS[id];
    const sig = [...u.hardpoints.map((h) => h.weaponId)].sort().join('|');
    const seen = loadoutSignaturesByFaction[u.faction];
    assert.ok(!seen.has(sig), `Duplicate weapon loadout in ${u.faction}: ${id} matches ${seen.get(sig)}`);
    seen.set(sig, id);

    for (const hp of u.hardpoints) {
      const w = WEAPONS[hp.weaponId];
      assert.ok(w, `Missing weapon ${hp.weaponId} on ${id}`);
      equippedKinds.add(w.kind);
      if (w.chargeTime && w.chargeTime > 0) {
        chargingWeaponsByFaction[u.faction].add(w.id);
      }
    }
  }

  for (const baseId of ['thanaric_base', 'vanati_base', 'xyntaria_base', 'dronos_base', 'kurax_base']) {
    const b = UNITS[baseId];
    for (const hp of b.hardpoints) {
      const w = WEAPONS[hp.weaponId];
      if (w) {
        equippedKinds.add(w.kind);
        if (w.chargeTime && w.chargeTime > 0) {
          chargingWeaponsByFaction[b.faction].add(w.id);
        }
      }
    }
  }

  for (const kind of requiredKinds) {
    assert.ok(equippedKinds.has(kind), `Weapon kind '${kind}' must be equipped on at least one ship`);
  }

  const totalCharging =
    chargingWeaponsByFaction.thanaric.size +
    chargingWeaponsByFaction.vanati.size +
    chargingWeaponsByFaction.xyntaria.size;
  assert.ok(totalCharging >= 6, `Expected at least 6 charging weapons across factions, got ${totalCharging}`);
  assert.ok(chargingWeaponsByFaction.thanaric.size >= 2, 'Thanaric should have multiple charging weapons');
  assert.ok(chargingWeaponsByFaction.vanati.size >= 2, 'Vanati should have multiple charging weapons');
  assert.ok(chargingWeaponsByFaction.xyntaria.size >= 1, 'Xyntaria should have charging weaponry');

  const empWeapons = Object.values(WEAPONS).filter((w) => w.kind === 'emp');
  assert.ok(empWeapons.length > 0, 'Must have EMP weapons');
  for (const w of empWeapons) {
    assert.ok(w.shieldMult >= 2.5, `${w.id} EMP shieldMult should be >= 2.5, got ${w.shieldMult}`);
    assert.ok((w.subsystemDamage ?? 0) > 0, `${w.id} EMP should inflict subsystem damage`);
    assert.ok((w.slowDuration ?? 0) > 0, `${w.id} EMP should apply slowDuration`);
  }

  const ballisticWeapons = Object.values(WEAPONS).filter((w) => w.kind === 'ballistic');
  assert.ok(ballisticWeapons.length > 0, 'Must have ballistic weapons');
  for (const w of ballisticWeapons) {
    assert.ok(w.shieldMult <= 0.85, `${w.id} ballistic shieldMult should be <= 0.85, got ${w.shieldMult}`);
    if (w.id.includes('flak') || w.id.includes('ciws')) {
      assert.ok(w.tracking >= 0.9, `${w.id} anti-fighter ballistic turret should have high tracking`);
    } else {
      assert.ok(w.armorMult >= 1.15, `${w.id} ballistic armorMult should be >= 1.15, got ${w.armorMult}`);
    }
  }
});

test('storage caps grow from planets, storage_vault structures, and tech, and clamp income', () => {
  assert.ok(STRUCTURES['storage_vault'], 'storage_vault structure must exist');
  const c = createInitialCampaign('thanaric', 'normal');
  const baseCaps = calculateFactionStorageCaps(c, 'thanaric');
  assert.ok(baseCaps.creditCap > 0 && baseCaps.alloyCap > 0);

  c.sectors['thanaric_prime'].structures.push('storage_vault');
  const vaultCaps = calculateFactionStorageCaps(c, 'thanaric');
  assert.ok(vaultCaps.creditCap > baseCaps.creditCap, 'storage_vault should increase creditCap');
  assert.ok(vaultCaps.alloyCap > baseCaps.alloyCap, 'storage_vault should increase alloyCap');

  // Claiming an extra sector should further expand caps
  c.sectors['iron_gate'].owner = 'thanaric';
  const sectorCaps = calculateFactionStorageCaps(c, 'thanaric');
  assert.ok(sectorCaps.creditCap > vaultCaps.creditCap, 'owning extra planet should increase creditCap');
  assert.ok(sectorCaps.alloyCap > vaultCaps.alloyCap, 'owning extra planet should increase alloyCap');

  // Step campaign clamps treasury to storage caps
  c.credits.thanaric = sectorCaps.creditCap + 9999;
  c.alloys.thanaric = sectorCaps.alloyCap + 9999;
  stepCampaign(c, 1);
  assert.equal(c.credits.thanaric, sectorCaps.creditCap);
  assert.equal(c.alloys.thanaric, sectorCaps.alloyCap);
});

test('all 10 orbital structures exist and research_lab / repair_bay / trade_hub / shield_generator apply real bonuses', () => {
  const required = [
    'defense_station',
    'orbital_shipyard',
    'sensor_array',
    'mining_station',
    'storage_vault',
    'military_academy',
    'research_lab',
    'shield_generator',
    'trade_hub',
    'repair_bay',
  ] as const;
  for (const id of required) {
    assert.ok(STRUCTURES[id], `Missing structure ${id}`);
    assert.ok(STRUCTURES[id].cost > 0, `${id} must have positive credit cost`);
    assert.ok(STRUCTURES[id].buildTime > 0, `${id} must have positive build time`);
  }

  const c = createInitialCampaign('thanaric', 'normal');
  const before = calculateFactionIncomeBreakdown(c, 'thanaric');
  c.sectors['thanaric_prime'].structures.push('research_lab', 'repair_bay', 'trade_hub', 'shield_generator');
  const after = calculateFactionIncomeBreakdown(c, 'thanaric');
  assert.ok(after.researchSpeedBonus > before.researchSpeedBonus, 'research_lab must boost researchSpeedBonus');
  assert.ok(after.repairBonus > before.repairBonus, 'repair_bay must boost repairBonus');
  assert.ok(after.grossCredits > before.grossCredits, 'new economy structures must boost credit income');
  assert.ok(after.sensorBonus > before.sensorBonus, 'research_lab and shield_generator must boost sensorBonus');
});

test('tech tree expansion adds nodes across all 5 branches for all 4 factions', () => {
  const totalAdded =
    TECH_TREE_EXPANSION.thanaric.length +
    TECH_TREE_EXPANSION.vanati.length +
    TECH_TREE_EXPANSION.xyntaria.length +
    TECH_TREE_EXPANSION.dronos.length;
  assert.ok(totalAdded >= 90, `Expected >= 90 expansion tech nodes across 4 factions, got ${totalAdded}`);
  for (const f of ['thanaric', 'vanati', 'xyntaria', 'dronos'] as const) {
    const branches = new Set(TECH_TREE[f].map((n) => n.branch));
    for (const b of ['hull', 'command', 'ordnance', 'logistics', 'systems']) {
      assert.ok(branches.has(b as never), `Missing tech branch ${b} for ${f}`);
    }
  }
});

test('comms expansion delivers 500+ lines per faction across all 4 factions and removes spreadsheet taunt', () => {
  assert.ok(countTotalExpandedLines('thanaric') >= 500, 'Thanaric must have >= 500 comms lines');
  assert.ok(countTotalExpandedLines('vanati') >= 500, 'Vanati must have >= 500 comms lines');
  assert.ok(countTotalExpandedLines('xyntaria') >= 500, 'Xyntaria must have >= 500 comms lines');
  assert.ok(countTotalExpandedLines('dronos') >= 500, 'Dronos must have >= 500 comms lines');
  const eventTypes = Object.keys(COMMS_EVENT_SPECS) as CommsEventType[];
  for (const f of ['thanaric', 'vanati', 'xyntaria', 'dronos'] as const) {
    for (const et of eventTypes) {
      for (const line of getExpandedLines(et, f)) {
        assert.ok(!line.toLowerCase().includes('spreadsheet'), `Forbidden corny line found: ${line}`);
      }
    }
  }
});

test('mid-route head-on fleet collision triggers deep-space battle without planetary base', () => {
  const c = createInitialCampaign('thanaric', 'normal');
  const pFleet = c.fleets.find((f) => f.faction === 'thanaric')!;
  const eFleet = c.fleets.find((f) => f.faction === 'vanati')!;
  const secA = 'thanaric_prime';
  const secB = 'iron_gate';
  pFleet.sectorId = secA;
  pFleet.originSectorId = secA;
  pFleet.movingToSectorId = secB;
  pFleet.travelProgress = 0.48;
  pFleet.travelDuration = 10;

  eFleet.sectorId = secB;
  eFleet.originSectorId = secB;
  eFleet.movingToSectorId = secA;
  eFleet.travelProgress = 0.48;
  eFleet.travelDuration = 10;

  stepCampaign(c, 0.2);
  assert.equal(c.pendingBattleKind, 'deep_space');
  assert.ok(c.pendingBattleFleetIds);
  const sim = buildDeepSpaceBattle(c, c.pendingBattleFleetIds![0], c.pendingBattleFleetIds![1], 'Test Intercept');
  assert.equal(sim.isDeepSpace, true);
  assert.equal(sim.ships.filter((s) => UNITS[s.unitId].shipClass === 'base').length, 0);
});

test('setupMultiSkirmish supports 6v6 teams with allied AI separated from player control', () => {
  const cfg = createDefaultMultiSkirmishConfig('thanaric', 6);
  const sim = new BattleSimulation({ playerFaction: 'thanaric', difficulty: 'normal', isDeepSpace: true });
  sim.setupMultiSkirmish(cfg);
  assert.ok(sim.ships.some((s) => s.faction === 'thanaric' && !s.isAlliedAi), 'Must have player-controlled ships');
  assert.ok(sim.ships.some((s) => s.faction === 'thanaric' && s.isAlliedAi), 'Must have allied AI ships in 6v6');
  assert.ok(sim.ships.some((s) => s.faction === 'vanati'), 'Must have enemy ships in 6v6');
  sim.selectAllPlayerUnits();
  assert.ok(sim.getSelectedShips().every((s) => !s.isAlliedAi), 'selectAllPlayerUnits must exclude allied AI');
});

test('checkCampaignWinner evaluates all 4 factions including Xyntaria and Dronos', () => {
  const c = createInitialCampaign('xyntaria', 'normal');
  assert.equal(c.sectors['xyntaria_prime'].owner, 'xyntaria');
  assert.equal(c.sectors['dronos_prime'].owner, 'dronos');
  assert.equal(checkCampaignWinner(c), null);

  // If Thanaric loses its home base, war continues
  c.sectors['thanaric_prime'].owner = 'xyntaria';
  c.sectors['thanaric_prime'].hasBase = false;
  assert.equal(checkCampaignWinner(c), null);

  // If Vanati loses its home base, war continues with Dronos still holding Foundry-01
  c.sectors['vanati_prime'].owner = 'xyntaria';
  c.sectors['vanati_prime'].hasBase = false;
  assert.equal(checkCampaignWinner(c), null);

  // Once Dronos also falls, Xyntaria wins
  c.sectors['dronos_prime'].owner = 'xyntaria';
  c.sectors['dronos_prime'].hasBase = false;
  assert.equal(checkCampaignWinner(c), 'xyntaria');
});

test('subsystem target priority trades hull/armor damage for focused engine, shield, or weapon disruption', () => {
  const targetDef = UNITS['legatus'];
  const plasma = WEAPONS['plasma_heavy'];

  const shieldFocused = applyDamage(
    { shield: 400, armor: 400, hull: 400, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, targetSubsystem: 'shields' }
  );
  const balancedShield = applyDamage(
    { shield: 400, armor: 400, hull: 400, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, targetSubsystem: 'balanced' }
  );
  assert.ok(shieldFocused.shieldDamage > balancedShield.shieldDamage, 'Shield priority must deal extra shield damage');

  const engFocused = applyDamage(
    { shield: 0, armor: 400, hull: 400, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, targetSubsystem: 'engines' }
  );
  const wpnFocused = applyDamage(
    { shield: 0, armor: 400, hull: 400, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, targetSubsystem: 'weapons' }
  );
  const balArmor = applyDamage(
    { shield: 0, armor: 400, hull: 400, timeSinceHit: 0, subsystemEngine: 100, subsystemWeapon: 100, marked: false },
    targetDef,
    plasma,
    100,
    { accuracyRoll: 0.01, targetSubsystem: 'balanced' }
  );
  assert.ok(engFocused.subsystemEngine < balArmor.subsystemEngine, 'Engine priority must drain engines faster');
  assert.ok(wpnFocused.subsystemWeapon < balArmor.subsystemWeapon, 'Weapon priority must drain weapons faster');
  assert.ok(engFocused.armorDamage < balArmor.armorDamage, 'Subsystem focus must trade off raw armor/hull damage');
});

test('BattleSimulation tracks damage dealt, live kill feed, and BattleSummary MVP & casualty reports', () => {
  const sim = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
    isDeepSpace: true,
  });
  const dread = sim.spawnShip('imperator', 'thanaric', 1000, 1000, 0)!;
  dread.selected = true;
  sim.setTargetPriority('weapons');
  assert.equal(sim.getActiveTargetPriority(), 'weapons');
  assert.equal(dread.targetPriority, 'weapons');

  const foe = sim.spawnShip('sentinel', 'vanati', 1120, 1000, Math.PI)!;
  foe.shield = 0;
  foe.armor = 10;
  foe.hull = 20;

  // Step briefly so dreadnought fires and destroys sentinel
  for (let i = 0; i < 60; i++) {
    sim.step(0.05);
    if (sim.killFeed.length > 0) break;
  }

  assert.ok(sim.damageDealtByFaction.thanaric > 0, 'Thanaric damage dealt must be recorded');
  assert.ok(sim.killFeed.length >= 1, 'Destroying enemy warship must log to kill feed');
  assert.equal(sim.killFeed[0].victimUnitId, 'sentinel');

  sim.winner = 'thanaric';
  const summary = sim.getSummary()!;
  assert.ok(summary.damageDealtByFaction.thanaric > 0);
  assert.ok(summary.mvpShips.length >= 1);
  assert.equal(summary.mvpShips[0].unitId, 'imperator');
  assert.ok(summary.casualties.some((c) => c.unitId === 'sentinel' && c.faction === 'vanati' && c.count === 1));
});

test('moons support 5 upgrade levels at 1/5 cost and match legacy maxed bonus at level 5', () => {
  const m = ECONOMY_CONFIG.moons;
  assert.equal(m.maxUpgradeLevel, 5);
  assert.equal(m.upgradeCreditCost, 52);
  assert.equal(m.upgradeAlloyCost, 9);
  assert.equal(m.militiaUpgradeBonus * m.maxUpgradeLevel, 45);
  assert.ok(Math.abs((1 + m.upgradeOutputStep * m.maxUpgradeLevel) - 1.6) < 1e-6);
  assert.ok(Math.abs((1 + m.upgradeFleetCapStep * m.maxUpgradeLevel) - 1.5) < 1e-6);
});





