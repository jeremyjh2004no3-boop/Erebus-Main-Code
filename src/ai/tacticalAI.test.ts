import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TacticalAI,
  chooseSkirmishReinforcement,
  chooseTargetPriorityForEnemy,
  classifyTacticalRole,
  computeCommandShipBacklineSlots,
  computeLayeredFormationAssignments,
  evaluateBattlePosture,
  getShipMaxCombatRange,
  pickRoleTarget,
  type LayeredFormationShip,
} from './tacticalAI';
import { normalizeAngle } from '../engine/movement';
import { BattleSimulation } from '../engine/simulation';
import { getCommandShipUnitId, getFactionAdmirals } from '../engine/admirals';
import { createDefaultMultiSkirmishConfig, resizeMultiSkirmishConfig } from '../data/skirmishPresets';
import { UNITS } from '../data/units';

test('evaluateBattlePosture knows when to recon, defend base, kite, flank, or retreat', () => {
  const recon = evaluateBattlePosture({
    myPower: 900,
    hostilePower: 900,
    defeatOdds: 0.5,
    difficulty: 'normal',
    personality: 'cautious',
    hasBase: true,
    baseUnderThreat: false,
    hasCarriers: true,
    avgHpFrac: 1,
    visibleHostileCount: 0,
    unidentifiedHostileCount: 4,
    openZoneCount: 2,
  });
  assert.equal(recon.plan, 'recon');
  assert.equal(recon.wantReconWings, true);

  const defend = evaluateBattlePosture({
    myPower: 1000,
    hostilePower: 950,
    defeatOdds: 0.49,
    difficulty: 'hard',
    personality: 'aggressive',
    hasBase: true,
    baseUnderThreat: true,
    hasCarriers: false,
    avgHpFrac: 0.9,
    visibleHostileCount: 5,
    unidentifiedHostileCount: 0,
    openZoneCount: 0,
  });
  assert.equal(defend.plan, 'defend');
  assert.equal(defend.formation, 'screen');

  const kite = evaluateBattlePosture({
    myPower: 600,
    hostilePower: 1000,
    defeatOdds: 0.62,
    difficulty: 'normal',
    personality: 'cautious',
    hasBase: true,
    baseUnderThreat: false,
    hasCarriers: false,
    avgHpFrac: 0.85,
    visibleHostileCount: 6,
    unidentifiedHostileCount: 0,
    openZoneCount: 0,
  });
  assert.equal(kite.plan, 'kite');

  const flank = evaluateBattlePosture({
    myPower: 1450,
    hostilePower: 1000,
    defeatOdds: 0.4,
    difficulty: 'hard',
    personality: 'aggressive',
    hasBase: true,
    baseUnderThreat: false,
    hasCarriers: false,
    avgHpFrac: 0.95,
    visibleHostileCount: 5,
    unidentifiedHostileCount: 0,
    openZoneCount: 0,
  });
  assert.equal(flank.plan, 'flank');
  assert.equal(flank.formation, 'wedge');

  const retreat = evaluateBattlePosture({
    myPower: 200,
    hostilePower: 1200,
    defeatOdds: 0.86,
    difficulty: 'hard',
    personality: 'cautious',
    hasBase: false,
    baseUnderThreat: false,
    hasCarriers: false,
    avgHpFrac: 0.4,
    visibleHostileCount: 5,
    unidentifiedHostileCount: 0,
    openZoneCount: 0,
  });
  assert.equal(retreat.plan, 'retreat');
});

test('computeCommandShipBacklineSlots keeps multiple Admiral Command Ships backline and well separated', () => {
  const slots = computeCommandShipBacklineSlots({
    commandShips: [
      { id: 1, x: 700, y: 2450 },
      { id: 2, x: 710, y: 2470 },
      { id: 3, x: 705, y: 2490 },
    ],
    anchorX: 640,
    anchorY: 2500,
    combatCenterX: 3100,
    combatCenterY: 2500,
    threatX: 5200,
    threatY: 2500,
    worldW: 8400,
    worldH: 5000,
  });

  const s1 = slots.get(1)!;
  const s2 = slots.get(2)!;
  const s3 = slots.get(3)!;
  assert.ok(s1 && s2 && s3);

  // Must remain behind combat center toward friendly backline
  assert.ok(s1.x < 3100 && s2.x < 3100 && s3.x < 3100, 'Command Ships must hold behind combat line');

  // Pairwise spacing between Command Ships must remain wide (>= 320px) so they never stack
  const d12 = Math.hypot(s1.x - s2.x, s1.y - s2.y);
  const d23 = Math.hypot(s2.x - s3.x, s2.y - s3.y);
  const d13 = Math.hypot(s1.x - s3.x, s1.y - s3.y);
  assert.ok(d12 >= 320, `Expected CMD 1 & 2 separated >= 320px, got ${d12}`);
  assert.ok(d23 >= 320, `Expected CMD 2 & 3 separated >= 320px, got ${d23}`);
  assert.ok(d13 >= 600, `Expected CMD 1 & 3 separated >= 600px, got ${d13}`);
});

test('idle and delegated BattleSimulation Command Ships spread into separated backline lanes', () => {
  const sim = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'normal' });
  const adms = getFactionAdmirals('thanaric').slice(0, 3);
  const cmdUnitId = getCommandShipUnitId('thanaric');

  const c1 = sim.spawnShip(cmdUnitId, 'thanaric', 900, 2400, 0, { admiralId: adms[0].id })!;
  const c2 = sim.spawnShip(cmdUnitId, 'thanaric', 920, 2420, 0, { admiralId: adms[1].id })!;
  const c3 = sim.spawnShip(cmdUnitId, 'thanaric', 910, 2440, 0, { admiralId: adms[2].id })!;
  sim.spawnShip('legatus', 'thanaric', 2600, 2400, 0);
  sim.spawnShip('falk', 'vanati', 5400, 2400, Math.PI);

  // Delegate two of them and leave one idle -> step physics and TacticalAI
  c1.delegatedAdmiralId = adms[0].id;
  c2.delegatedAdmiralId = adms[1].id;
  const ai = new TacticalAI();
  ai.update(sim, 3.0);
  for (let i = 0; i < 40; i++) sim.step(0.05);

  const d12 = Math.hypot(c1.orderX - c2.orderX, c1.orderY - c2.orderY);
  const d23 = Math.hypot(c2.orderX - c3.orderX, c2.orderY - c3.orderY);
  assert.ok(d12 >= 300, `Delegated CMD slots bunched: ${d12}`);
  assert.ok(c1.orderX < 2600 && c2.orderX < 2600 && c3.orderX < 2600, 'Command Ships must hold backline');
  assert.ok(d23 >= 150 || Math.hypot(c1.orderX - c3.orderX, c1.orderY - c3.orderY) >= 250);
});

test('computeLayeredFormationAssignments layers vanguard ahead of line/artillery/carriers and withdraws battered shields', () => {
  const ships: LayeredFormationShip[] = [
    { id: 10, unitId: 'imperator', role: 'vanguard', radius: 44, maxWeaponRange: 750, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true },
    { id: 11, unitId: 'legatus', role: 'line', radius: 26, maxWeaponRange: 650, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true },
    { id: 12, unitId: 'aurelius', role: 'carrier', radius: 46, maxWeaponRange: 600, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true },
    { id: 13, unitId: 'imperator', role: 'vanguard', radius: 44, maxWeaponRange: 750, hpFrac: 0.35, shieldFrac: 0.05, hasShields: true },
  ];
  const posture = evaluateBattlePosture({
    myPower: 1200,
    hostilePower: 1000,
    defeatOdds: 0.45,
    difficulty: 'hard',
    personality: 'aggressive',
    hasBase: true,
    baseUnderThreat: false,
    hasCarriers: true,
    avgHpFrac: 0.85,
    visibleHostileCount: 4,
    unidentifiedHostileCount: 0,
    openZoneCount: 0,
  });

  const ord = computeLayeredFormationAssignments({
    ships,
    anchorX: 600,
    anchorY: 2500,
    threatX: 5200,
    threatY: 2500,
    focusTargetId: 99,
    openZones: [],
    posture,
    vipId: 12,
    worldW: 8400,
    worldH: 5000,
  });

  const van = ord.get(10)!;
  const line = ord.get(11)!;
  const car = ord.get(12)!;
  const wounded = ord.get(13)!;

  assert.ok(van.orderX > line.orderX, `Vanguard (${van.orderX}) should deploy ahead of second-line (${line.orderX})`);
  assert.ok(line.orderX > car.orderX, `Second-line (${line.orderX}) should deploy ahead of carrier (${car.orderX})`);
  assert.equal(wounded.isDisengaging, true, 'Battered warship with depleted shields should pull back to recover');
  assert.equal(wounded.order, 'defend');
  assert.ok(wounded.orderX < line.orderX, 'Disengaging warship must step behind the battleline');
});

test('chooseSkirmishReinforcement preserves economy when leading/capped and counter-buys missing roles when behind', () => {
  const deck = ['mars', 'legatus', 'sentinel', 'vindicator'];

  // Leading strongly with modest credits: preserve economic reserve instead of overspending
  const holdCash = chooseSkirmishReinforcement({
    deckUnitIds: deck,
    credits: 220,
    myPower: 1500,
    hostilePower: 900,
    myActiveCount: 12,
    hostileCount: 8,
    vanguardCount: 4,
    reconCount: 2,
    escortCount: 2,
    vipCount: 1,
    unidentifiedEnemyCount: 0,
    reserveCount: 0,
  });
  assert.equal(holdCash, null, 'Should preserve credits when holding strong lead instead of impulse-buying cheap ships');

  // Outnumbered and lacking vanguard: spend immediately on heavy tank
  const buyTank = chooseSkirmishReinforcement({
    deckUnitIds: deck,
    credits: 700,
    myPower: 500,
    hostilePower: 1100,
    myActiveCount: 3,
    hostileCount: 8,
    vanguardCount: 0,
    reconCount: 1,
    escortCount: 1,
    vipCount: 1,
    unidentifiedEnemyCount: 0,
    reserveCount: 0,
  });
  assert.equal(buyTank, 'mars', 'Should buy frontline Mars Destroyer when vanguard is missing and behind');

  // Needs recon when contacts unidentified and zero scouts on field
  const buyRecon = chooseSkirmishReinforcement({
    deckUnitIds: ['ghost', 'falk'],
    credits: 350,
    myPower: 500,
    hostilePower: 800,
    myActiveCount: 4,
    hostileCount: 6,
    vanguardCount: 2,
    reconCount: 0,
    escortCount: 1,
    vipCount: 0,
    unidentifiedEnemyCount: 4,
    reserveCount: 0,
  });
  assert.equal(buyRecon, 'ghost', 'Should prioritize recon ship when zero scouts and enemies unidentified');
});

test('TacticalAI commands 3rd/4th rival factions in 1v1v1v1 and allied AI in 2v2', () => {
  const base1 = createDefaultMultiSkirmishConfig('thanaric', 1, undefined, undefined, 'vanati');
  const cfg4 = resizeMultiSkirmishConfig(base1, 1, 'thanaric', 'vanati', undefined, '1v1v1v1');
  const sim4 = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    thirdFaction: cfg4.thirdFactionSlot?.faction ?? 'xyntaria',
    fourthFaction: cfg4.fourthFactionSlot?.faction ?? 'dronos',
    isFourWay: true,
    difficulty: 'normal',
  });
  sim4.setupMultiSkirmish(cfg4);
  sim4.credits.xyntaria = 2400;
  sim4.credits.dronos = 2400;

  const countXBefore = sim4.getActiveWarshipCount('xyntaria');
  const countDBefore = sim4.getActiveWarshipCount('dronos');

  const ai = new TacticalAI();
  ai.update(sim4, 3.0);

  // 3rd and 4th factions should actively summon reinforcements / manage fleets in Skirmish
  assert.ok(
    sim4.getActiveWarshipCount('xyntaria') >= countXBefore &&
      (sim4.getActiveWarshipCount('xyntaria') > countXBefore ||
        sim4.reinforcementReserves.xyntaria.length > 0 ||
        sim4.credits.xyntaria < 2400),
    'Third faction must receive TacticalAI reinforcement and command updates in 1v1v1v1',
  );
  assert.ok(
    sim4.getActiveWarshipCount('dronos') >= countDBefore &&
      (sim4.getActiveWarshipCount('dronos') > countDBefore ||
        sim4.reinforcementReserves.dronos.length > 0 ||
        sim4.credits.dronos < 2400),
    'Fourth faction must receive TacticalAI reinforcement and command updates in 1v1v1v1',
  );

  const xCarrier = sim4.ships.find(
    (s) =>
      s.faction === 'xyntaria' &&
      UNITS[s.unitId].hangars.length > 0 &&
      UNITS[s.unitId].shipClass !== 'base' &&
      UNITS[s.unitId].shipClass !== 'structure',
  );
  if (xCarrier) {
    assert.equal(xCarrier.order, 'defend', '3rd faction AI carrier should anchor rear defense position');
  }

  // Verify 2v2 allied AI (e.g. xyntaria allied with thanaric) also receives active AI command & economy decisions
  const cfg2v2 = resizeMultiSkirmishConfig(base1, 2, 'thanaric', 'vanati', undefined, '2v2');
  const ally2Fac = cfg2v2.allies[1].faction;
  const enemy2Fac = cfg2v2.enemies[1].faction;
  const sim2v2 = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    thirdFaction: ally2Fac,
    fourthFaction: enemy2Fac,
    difficulty: 'normal',
  });
  sim2v2.setupMultiSkirmish(cfg2v2);
  sim2v2.credits[ally2Fac] = 2400;
  const allyBefore = sim2v2.getActiveWarshipCount(ally2Fac);
  const ai2 = new TacticalAI();
  ai2.update(sim2v2, 3.0);
  assert.ok(
    sim2v2.getActiveWarshipCount(ally2Fac) > allyBefore ||
      sim2v2.reinforcementReserves[ally2Fac].length > 0 ||
      sim2v2.credits[ally2Fac] < 2400,
    '2v2 Allied AI commander should also manage Skirmish reinforcements and orders',
  );
});

test('deployed starfighters patrol mother ship by default, hold fire in Recon Mode while detecting/reporting, and AI can toggle recon', () => {
  const sim = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'hard' });
  const carrier = sim.spawnShip('aurelius', 'thanaric', 900, 2000, 0)!;
  // Place enemy cruiser beyond carrier base sensor reach (1010 * 1.65 = 1666px < 1950px)
  const distantFoe = sim.spawnShip('falk', 'vanati', 2850, 2000, Math.PI)!;
  const initialFoeTotalHp = distantFoe.shield + distantFoe.armor + distantFoe.hull;

  // Wings launch patrolling their mother ship by default
  const wings = sim.ships.filter((s) => s.carrierId === carrier.id);
  assert.ok(wings.length > 0, 'Carrier must spawn starfighter wings');
  for (const w of wings) {
    assert.equal(Boolean(w.reconMode), false);
    assert.equal(w.order, 'escort');
    assert.equal(w.orderTargetId, carrier.id);
    assert.ok(Math.hypot(w.x - carrier.x, w.y - carrier.y) <= 350);
  }

  // Step briefly in patrol mode: wings stay patrolling carrier, distant foe remains undetected
  for (let i = 0; i < 20; i++) sim.step(0.05);
  assert.equal(distantFoe.detected, false, 'While patrolling mother ship, distant enemy remains undetected');

  // Toggle Recon Mode ON via carrier
  let reportedTargets = 0;
  sim.onReconReport = () => {
    reportedTargets++;
  };
  const reconActive = sim.toggleFighterRecon([carrier]);
  assert.equal(reconActive, true);
  for (const w of wings) {
    assert.equal(w.reconMode, true);
  }

  // Advance simulation ~12s: recon fighters sweep out to detect enemy & report it, WITHOUT firing a single shot!
  const wingIds = new Set(wings.map((w) => w.id));
  for (let i = 0; i < 240; i++) {
    sim.step(0.05);
    for (const w of wings) {
      assert.equal(w.targetId, null, 'Recon starfighter must NEVER acquire an attack target');
    }
    const reconProj = sim.projectiles.filter((p) => wingIds.has(p.sourceId));
    assert.equal(reconProj.length, 0, 'Recon starfighters must NOT fire projectiles while holding fire');
  }

  assert.equal(distantFoe.shield + distantFoe.armor + distantFoe.hull, initialFoeTotalHp, 'Recon fighters must deal zero damage');
  assert.equal(distantFoe.detected, true, 'Recon sweep should detect distant hostile ship');
  assert.ok(sim.reconContactCount >= 1 && reportedTargets >= 1, 'Recon sweep should report detected contact');

  // Verify AI carrier also toggles fighter recon when enemies are undetected and carrier is safe
  const aiSim = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'hard' });
  const playerSub = aiSim.spawnShip('ghost', 'thanaric', 900, 2000, 0)!;
  playerSub.cloaked = true;
  const enemyCarrier = aiSim.spawnShip('alpha', 'vanati', 5800, 2000, Math.PI)!;
  assert.ok(enemyCarrier, 'Expected valid Vanati carrier alpha');
  const ai = new TacticalAI();
  ai.update(aiSim, 3.0);
  const aiHasFighterWing = enemyCarrier.hangars.some((h) => UNITS[h.unitId]?.shipClass === 'fighter');
  assert.equal(aiHasFighterWing, true);
  assert.equal(Boolean(enemyCarrier.reconMode), true, 'AI carrier with fighter wings should deploy recon when hostiles undetected');
});

test('computeLayeredFormationAssignments separates crowded slots, detaches agile line contesters for zones, and kites threatened carriers', () => {
  const posture = evaluateBattlePosture({
    myPower: 1100,
    hostilePower: 1000,
    defeatOdds: 0.47,
    difficulty: 'hard',
    personality: 'aggressive',
    hasBase: true,
    baseUnderThreat: false,
    hasCarriers: true,
    avgHpFrac: 0.9,
    visibleHostileCount: 4,
    unidentifiedHostileCount: 0,
    openZoneCount: 1,
  });

  const ships: LayeredFormationShip[] = [
    { id: 1, unitId: 'imperator', role: 'vanguard', radius: 44, maxWeaponRange: 750, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true },
    { id: 2, unitId: 'mars', role: 'vanguard', radius: 40, maxWeaponRange: 700, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true },
    { id: 3, unitId: 'legatus', role: 'line', radius: 26, maxWeaponRange: 650, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true, x: 2500, y: 1200 },
    { id: 4, unitId: 'vindicator', role: 'line', radius: 22, maxWeaponRange: 600, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true, x: 3200, y: 900 },
    { id: 5, unitId: 'aurelius', role: 'carrier', radius: 46, maxWeaponRange: 600, hpFrac: 0.95, shieldFrac: 0.9, hasShields: true, x: 1600, y: 2500 },
  ];

  const ord = computeLayeredFormationAssignments({
    ships,
    anchorX: 600,
    anchorY: 2500,
    threatX: 5400,
    threatY: 2500,
    focusTargetId: 99,
    openZones: [{ x: 3400, y: 800 }],
    posture,
    vipId: 5,
    worldW: 8400,
    worldH: 5000,
    // Place hostile right beside carrier (1600, 2500) to force kiting away (-X)
    hostiles: [{ x: 1920, y: 2500 }],
    avoidObstacles: [{ x: 2800, y: 2500, minDist: 260 }],
  });

  // Agile line ship #4 nearest the zone should detach cleanly to capture the open zone
  const zoneRunner = ord.get(4)!;
  assert.equal(zoneRunner.order, 'move');
  assert.ok(Math.hypot(zoneRunner.orderX - 3400, zoneRunner.orderY - 800) < 120, 'Closest agile ship should contest open capture zone');

  // Threatened carrier (#5) should kite backward (-X away from hostile at x=1920)
  const car = ord.get(5)!;
  assert.ok(car.orderX < 1500, `Threatened carrier should kite backward away from threat, got orderX=${car.orderX}`);

  // All non-escort slots must maintain wide pairwise spacing (>= 150px)
  const placed = Array.from(ord.values()).filter((o) => o.order !== 'escort');
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const d = Math.hypot(placed[i].orderX - placed[j].orderX, placed[i].orderY - placed[j].orderY);
      assert.ok(d >= 150, `Formation slots ${placed[i].id} & ${placed[j].id} too close: ${d.toFixed(1)}`);
    }
  }
});

test('pickRoleTarget and chooseTargetPriorityForEnemy tailor targeting by tactical role and telemetry', () => {
  const candidates = [
    { id: 1, x: 2600, y: 2100, shipClass: 'corvette', threatRating: 25, hpFrac: 0.9, shieldFrac: 0.8, hasHangars: false, isMarked: false, speed: 60, isStarfighter: false },
    { id: 2, x: 3400, y: 2200, shipClass: 'capital', threatRating: 120, hpFrac: 0.85, shieldFrac: 0.9, hasHangars: true, isMarked: false, speed: 24, isStarfighter: false },
  ];

  const artPick = pickRoleTarget({
    role: 'artillery',
    shipX: 2100,
    shipY: 2200,
    maxWeaponRange: 1450,
    anchorX: 800,
    anchorY: 2200,
    candidates,
  });
  assert.equal(artPick?.id, 2, 'Artillery should focus enemy capital/carrier over screening corvette');

  const escPick = pickRoleTarget({
    role: 'escort',
    shipX: 1600,
    shipY: 2200,
    maxWeaponRange: 500,
    anchorX: 800,
    anchorY: 2200,
    vipPos: { x: 2350, y: 2150 },
    candidates,
  });
  assert.equal(escPick?.id, 1, 'Escort should intercept corvette threatening friendly VIP');

  assert.equal(
    chooseTargetPriorityForEnemy({ shield: 200, maxShield: 300, hull: 400, maxHull: 400, subsystemEngine: 100, subsystemWeapon: 100, speed: 26, isCarrier: false, isCapitalOrBase: true }),
    'shields',
  );
  assert.equal(
    chooseTargetPriorityForEnemy({ shield: 0, maxShield: 300, hull: 400, maxHull: 400, subsystemEngine: 95, subsystemWeapon: 100, speed: 48, isCarrier: true, isCapitalOrBase: true }),
    'engines',
  );
  assert.equal(
    chooseTargetPriorityForEnemy({ shield: 0, maxShield: 300, hull: 350, maxHull: 400, subsystemEngine: 20, subsystemWeapon: 95, speed: 22, isCarrier: false, isCapitalOrBase: true }),
    'weapons',
  );
  assert.equal(
    chooseTargetPriorityForEnemy({ shield: 0, maxShield: 0, hull: 60, maxHull: 400, subsystemEngine: 20, subsystemWeapon: 20, speed: 22, isCarrier: false, isCapitalOrBase: true }),
    'balanced',
  );
});

test('BattleSimulation keeps defending allies anchored against rear attackers and aims spinal dreadnoughts bow-on', () => {
  const sim = new BattleSimulation({ playerFaction: 'thanaric', enemyFaction: 'vanati', difficulty: 'hard' });
  sim.revealAll = true;

  const anchor = sim.spawnShip('mars', 'thanaric', 2100, 2000, 0)!;
  anchor.order = 'defend';
  anchor.orderX = 2100;
  anchor.orderY = 2000;

  // Spawn attacking allies astern outside combined OBB hull lengths (Mars halfLength ~270, Voran ~372)
  const attacker1 = sim.spawnShip('legatus', 'thanaric', 1500, 1980, 0)!;
  const spinalDread = sim.spawnShip('voran', 'thanaric', 1100, 2220, Math.PI * 0.45)!;
  const foe = sim.spawnShip('defiler', 'vanati', 3200, 2000, Math.PI)!;

  attacker1.order = 'attack';
  attacker1.orderTargetId = foe.id;
  spinalDread.order = 'attack';
  spinalDread.orderTargetId = foe.id;

  // Step 10 seconds as attacker overtakes past defending anchor and Voran turns to engage
  for (let i = 0; i < 200; i++) sim.step(0.05);

  const anchorMove = Math.hypot(anchor.x - 2100, anchor.y - 2000);
  assert.ok(anchorMove < 65, `Defending Mars should hold station instead of charging or being pushed by allies (moved ${anchorMove.toFixed(1)}px)`);

  const toFoe = Math.atan2(foe.y - spinalDread.y, foe.x - spinalDread.x);
  const bowOffset = Math.abs(normalizeAngle(spinalDread.angle - toFoe));
  assert.ok(bowOffset < 0.45, `Spinal Voran dreadnought should aim bow-on toward foe (offset ${bowOffset.toFixed(2)} rad)`);
});
