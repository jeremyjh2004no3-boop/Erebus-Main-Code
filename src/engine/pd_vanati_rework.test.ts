import test from 'node:test';
import assert from 'node:assert/strict';
import { BattleSimulation } from './simulation';
import { canWeaponTargetShip, isAntiFighterWeapon } from './rules';
import { UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import { FACTION_BALANCE } from '../data/factionBalance';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';

test('only dedicated PD, flak, and anti-fighter weapons can target starfighters from warships', () => {
  const piercer = UNITS.piercer;
  const lynx = UNITS.lynx;
  const legatus = UNITS.legatus;
  const imperator = UNITS.imperator;
  const falk = UNITS.falk;

  // Heavy / capital / main guns must NEVER target starfighters when fired by warships
  assert.equal(isAntiFighterWeapon(WEAPONS.imperator_howitzer), false);
  assert.equal(canWeaponTargetShip(imperator, WEAPONS.imperator_howitzer, lynx), false);
  assert.equal(canWeaponTargetShip(imperator, WEAPONS.thanaric_supercannon, lynx), false);
  assert.equal(canWeaponTargetShip(legatus, WEAPONS.plasma_heavy, lynx), false);
  assert.equal(canWeaponTargetShip(falk, WEAPONS.falk_pulse_energy, piercer), false);
  assert.equal(canWeaponTargetShip(falk, WEAPONS.falk_seeker_missiles, piercer), false);

  // Dedicated PD / flak / CIWS screeners MUST target starfighters
  for (const wId of [
    'point_defense',
    'sentinel_vulcan_ciws',
    'vindicator_pd_laser',
    'wasp_energy_gatling',
    'falk_flak_ballistic',
    'aegis_laser_screen',
    'alpha_emp_flak',
    'concrete_pd_array',
  ]) {
    const w = WEAPONS[wId];
    assert.ok(w, `Missing weapon ${wId}`);
    assert.equal(isAntiFighterWeapon(w), true, `${wId} must be flagged anti-fighter`);
    assert.equal(canWeaponTargetShip(falk, w, piercer), true, `${wId} must target enemy starfighters`);
  }

  // Starfighters can always engage both enemy starfighters and enemy warships
  assert.equal(canWeaponTargetShip(piercer, WEAPONS.piercer_dual_autocannon, lynx), true);
  assert.equal(canWeaponTargetShip(piercer, WEAPONS.piercer_dual_autocannon, falk), true);
  assert.equal(canWeaponTargetShip(UNITS.aquilus, WEAPONS.aquilus_torpedoes, legatus), true);
});

test('live battle enforces PD-only targeting against starfighters while screening ships shred incoming wings', () => {
  // 1. Non-PD heavy warship cannot target or damage starfighters in live sim
  const simNoPd = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
  });
  simNoPd.revealAll = true;
  simNoPd.ships.length = 0;

  const marauder = simNoPd.spawnShip('legatus', 'thanaric', 1800, 2000, 0);
  const enemyLynx = simNoPd.spawnShip('lynx', 'vanati', 2250, 2000, Math.PI);
  assert.ok(marauder && enemyLynx);
  // Strip any PD turret from legatus to verify heavy non-PD weapons never target/hit starfighters
  marauder.turrets = marauder.turrets.filter((t) => !isAntiFighterWeapon(WEAPONS[t.weaponId]));
  assert.ok(marauder.turrets.length > 0, 'Legatus must retain heavy main turrets');
  enemyLynx.order = 'defend';
  enemyLynx.orderX = enemyLynx.x;
  enemyLynx.orderY = enemyLynx.y;
  enemyLynx.turrets.length = 0;

  for (let i = 0; i < 480; i++) {
    simNoPd.step(1 / 60);
  }
  assert.equal(enemyLynx.hull, enemyLynx.maxHull, 'Non-PD heavy ship must deal zero hull damage to starfighter');
  assert.equal(enemyLynx.armor, enemyLynx.maxArmor, 'Non-PD heavy ship must deal zero armor damage to starfighter');
  assert.equal(marauder.targetId, null, 'Non-PD heavy ship must not lock starfighters as target');

  // 2. Screening PD ship (Sentinel) locks onto and destroys starfighters cleanly
  const simScreen = new BattleSimulation({
    playerFaction: 'thanaric',
    enemyFaction: 'vanati',
    difficulty: 'normal',
  });
  simScreen.revealAll = true;
  simScreen.ships.length = 0;

  const sentinel = simScreen.spawnShip('sentinel', 'thanaric', 2000, 2000, 0);
  const targetLynx = simScreen.spawnShip('lynx', 'vanati', 2350, 2000, Math.PI);
  assert.ok(sentinel && targetLynx);
  targetLynx.order = 'defend';
  targetLynx.orderX = targetLynx.x;
  targetLynx.orderY = targetLynx.y;
  targetLynx.turrets.length = 0;

  for (let i = 0; i < 720; i++) {
    simScreen.step(1 / 60);
    if (!simScreen.ships.some((s) => s.id === targetLynx.id && s.dyingTimer <= 0)) break;
  }
  const aliveTarget = simScreen.ships.find((s) => s.id === targetLynx.id && s.dyingTimer <= 0);
  assert.equal(aliveTarget, undefined, 'Sentinel anti-fighter screening ship must destroy incoming starfighters');
});

test('Vanati rework upgrades Falk carrier-cruiser, deep carrier standoff, and fast hangar rebuilds', () => {
  const falk = UNITS.falk;
  const falkTotalFighters = falk.hangars.reduce((sum, h) => sum + h.squadronSize * h.squadronCount, 0);
  assert.ok(falkTotalFighters >= 4, `Falk Cruiser must field at least 4 Lynx craft, got ${falkTotalFighters}`);
  assert.ok(FACTION_BALANCE.vanati.carrierExtraSquadron, 'Vanati fleet carriers must field an extra squadron');
  assert.ok(FACTION_BALANCE.vanati.hangarRebuildTimeMult <= 0.65, 'Vanati hangar rebuild multiplier must support wave swarms');

  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });
  sim.revealAll = true;
  sim.ships.length = 0;

  const carrier = sim.spawnShip('alpha', 'vanati', 1500, 2000, 0);
  const target = sim.spawnShip('imperator', 'thanaric', 3300, 2000, Math.PI);
  assert.ok(carrier && target);
  target.order = 'defend';
  target.orderX = target.x;
  target.orderY = target.y;
  target.speed = 0;
  target.turrets.length = 0;

  // Verify carrier approaches to long-range standoff (>=1300px) without closing into brawl range
  carrier.order = 'attack';
  carrier.orderTargetId = target.id;
  for (let i = 0; i < 600; i++) {
    sim.step(1 / 60);
  }
  const dist = Math.hypot(carrier.x - target.x, carrier.y - target.y);
  assert.ok(dist >= 1300, `Dedicated Vanati fleet carrier must maintain long-range standoff (>=1300px), got ${dist.toFixed(1)}`);

  // Verify hangar rebuild timer clears well under the old 8s minimum clamp
  const hangar = carrier.hangars[0];
  assert.ok(hangar && hangar.rebuildTime < 6, `Alpha carrier rebuildTime should be < 6s, got ${hangar?.rebuildTime}`);
  const activeLynx = sim.ships.filter((s) => s.carrierId === carrier.id && s.dyingTimer <= 0);
  assert.ok(activeLynx.length >= 6, `Alpha fleet carrier should maintain massive active Lynx wings, got ${activeLynx.length}`);
});

test('default audio mix keeps soundtrack subdued below gun and battle SFX', () => {
  assert.ok(DEFAULT_GAME_SETTINGS.musicVolume <= 0.25, 'Default music volume must stay <= 0.25 so weapons cut through');
  assert.ok(DEFAULT_GAME_SETTINGS.sfxVolume >= 0.85, 'Default battle SFX volume must remain prominent');
});

test('carriers aggro enemies at 4000-5000px and dispatch fighter swarms forward while staying in the rear', () => {
  const sim = new BattleSimulation({
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    difficulty: 'normal',
  });
  sim.revealAll = true;
  sim.ships.length = 0;

  // Place carrier 3800px away from target (inside 4500px aggro range, well beyond gun range)
  const carrier = sim.spawnShip('alpha', 'vanati', 1200, 2500, 0);
  const target = sim.spawnShip('imperator', 'thanaric', 5000, 2500, Math.PI);
  assert.ok(carrier && target);
  target.order = 'defend';
  target.orderX = target.x;
  target.orderY = target.y;
  target.speed = 0;
  target.turrets.length = 0;

  const startDist = Math.hypot(carrier.x - target.x, carrier.y - target.y);
  for (let i = 0; i < 900; i++) {
    sim.step(1 / 60);
  }
  const endDist = Math.hypot(carrier.x - target.x, carrier.y - target.y);
  const wings = sim.ships.filter((s) => s.carrierId === carrier.id && s.dyingTimer <= 0);
  const advancedWings = wings.filter((w) => w.x > carrier.x + 1200 && w.targetId === target.id);
  assert.equal(carrier.targetId, target.id, 'Carrier must aggro enemy warship at 3800px using fighter attack range');
  assert.ok(endDist >= 1800, `Carrier must hold rear standoff (>=1800px), got ${endDist.toFixed(1)} (start ${startDist.toFixed(1)})`);
  assert.ok(advancedWings.length >= 4, `Carrier must send starfighter wings far forward toward aggroed enemy, got ${advancedWings.length}/${wings.length}`);
});

