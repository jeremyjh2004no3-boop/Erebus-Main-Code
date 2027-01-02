import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FACTION_IDS,
  FACTION_IDS,
  FACTIONS,
  getAiFactionIds,
  getPlayableFactionIds,
  isSecretFaction,
} from '../data/factions';
import { KURAX_SHIPS } from '../data/kuraxShips';
import { PORTRAITS } from '../data/portraits';
import { SECTOR_BY_ID, SECTOR_SYSTEM_POSITIONS } from '../data/galaxy';
import { TECH_TREE, STARTER_UNLOCKED_UNITS } from '../data/techTree';
import { UNITS } from '../data/units';
import { createInitialCampaign, moveFleetToSector } from './campaign';
import { getCommandShipUnitId } from './admirals';

test('Kurax Horde is user-selectable while strictly excluded from AI faction pools', () => {
  assert.equal(isSecretFaction('kurax'), true);
  assert.equal(isSecretFaction('thanaric'), false);
  assert.equal(FACTION_IDS.includes('kurax'), false);
  assert.equal(getAiFactionIds().includes('kurax'), false);
  assert.equal(ALL_FACTION_IDS.includes('kurax'), true);
  assert.equal(getPlayableFactionIds(false).includes('kurax'), true);
  assert.equal(getPlayableFactionIds(true).includes('kurax'), true);
  assert.equal(FACTIONS.kurax.name, 'Kurax Horde');
  assert.equal(getCommandShipUnitId('kurax'), 'kurax_command_ship');
  assert.ok(UNITS.kurax_command_ship, 'kurax_command_ship must exist in UNITS');
});

test('Kurax Horde has 30 living vessels plus base and defense station, all accounted for in tech tree', () => {
  const ids = Object.keys(KURAX_SHIPS);
  const livingIds = ids.filter((id) => id !== 'kurax_base' && id !== 'defense_station_kurax');
  assert.equal(livingIds.length, 30, `Expected 30 living Kurax vessels, got ${livingIds.length}`);
  assert.ok(UNITS.kurax_base, 'kurax_base missing from UNITS');
  assert.ok(UNITS.defense_station_kurax, 'defense_station_kurax missing from UNITS');

  const unlockedSet = new Set<string>(STARTER_UNLOCKED_UNITS.kurax);
  for (const node of TECH_TREE.kurax) {
    for (const uid of node.unlocksUnits ?? []) {
      unlockedSet.add(uid);
    }
  }
  const missing = livingIds.filter((id) => !unlockedSet.has(id));
  assert.deepEqual(missing, [], `Kurax vessels missing from starter/tech tree: ${missing.join(', ')}`);
});

test('Kurax Horde has 50 named identities with zero serial codes in display names', () => {
  const kuraxPortraits = PORTRAITS.filter((p) => p.faction === 'kurax');
  assert.equal(kuraxPortraits.length, 50, `Expected 50 Kurax portraits, got ${kuraxPortraits.length}`);

  const serialPattern = /\b(?:BR|SR|CW|SK)-\d+/i;
  for (const p of kuraxPortraits) {
    assert.equal(serialPattern.test(p.name), false, `Serial code leaked into Kurax display name: ${p.name}`);
    assert.ok(p.src.startsWith('/assets/portraits/kurax/'), `Unexpected Kurax portrait path: ${p.src}`);
  }
});

test('Kurax Rift wormhole sits on far edge connected exclusively to Helios with 2-minute transit', () => {
  const rift = SECTOR_BY_ID.kurax_wormhole;
  assert.ok(rift, 'kurax_wormhole sector missing');
  assert.equal(rift.isWormhole, true);
  assert.equal(rift.hiddenUnlessDevMode, true);
  assert.deepEqual(rift.neighbors, ['helios_drift'], 'Kurax Rift must connect exclusively to helios_drift');
  assert.equal(
    SECTOR_BY_ID.erebus_core.neighbors.includes('kurax_wormhole'),
    false,
    'erebus_core must not connect directly to kurax_wormhole'
  );
  assert.ok(
    SECTOR_BY_ID.helios_drift.neighbors.includes('kurax_wormhole'),
    'helios_drift must link symmetrically back to kurax_wormhole'
  );

  const pos = SECTOR_SYSTEM_POSITIONS.kurax_wormhole;
  assert.ok(pos, 'kurax_wormhole 3D position missing');
  const distFromCore = Math.hypot(pos.x, pos.z);
  assert.ok(distFromCore > 1200, `Expected far-edge wormhole distance > 1200, got ${distFromCore}`);
});

test('Kurax campaign spawns at Kurax Rift with base and fleet; non-Kurax campaigns leave it dormant', () => {
  const kuraxCamp = createInitialCampaign('kurax', 'normal');
  assert.equal(kuraxCamp.sectors.kurax_wormhole.owner, 'kurax');
  assert.equal(kuraxCamp.sectors.kurax_wormhole.hasBase, true);
  assert.equal(kuraxCamp.sectors.kurax_wormhole.baseUnitId, 'kurax_base');
  const kuraxFleets = kuraxCamp.fleets.filter((f) => f.faction === 'kurax');
  assert.ok(kuraxFleets.length >= 1, 'Kurax should start with at least 1 fleet');
  assert.equal(kuraxFleets[0].sectorId, 'kurax_wormhole');

  const dispatchRes = moveFleetToSector(kuraxCamp, kuraxFleets[0].id, 'helios_drift');
  assert.equal(dispatchRes, null, `Expected valid dispatch to helios_drift, got ${dispatchRes}`);
  assert.equal(kuraxFleets[0].travelDuration, 120, 'Wormhole transit to Helios must take 2 minutes (120s) at 1x speed');

  const badCamp = createInitialCampaign('kurax', 'normal');
  const badFleet = badCamp.fleets.find((f) => f.faction === 'kurax')!;
  const badDispatch = moveFleetToSector(badCamp, badFleet.id, 'erebus_core');
  assert.notEqual(badDispatch, null, 'Kurax must not be able to jump straight to erebus_core');

  const thanaricCamp = createInitialCampaign('thanaric', 'normal');
  assert.equal(thanaricCamp.sectors.kurax_wormhole.owner, null);
  assert.equal(thanaricCamp.fleets.some((f) => f.faction === 'kurax'), false);
});

test('Kurax attack abilities (subsystem_disable, shield_disrupt, shield_project, supercannon) fire with violet VFX', async () => {
  const { BattleSimulation } = await import('./simulation');
  const { WEAPONS } = await import('../data/weapons');

  const sim = new BattleSimulation({ playerFaction: 'kurax', enemyFaction: 'thanaric', difficulty: 'normal', isDemo: true });
  sim.ships = [];
  const gorMaw = sim.spawnShip('gor_maw', 'kurax', 0, 0, 0)!;
  const thrax = sim.spawnShip('thrax', 'kurax', 0, 60, 0)!;
  const vorOss = sim.spawnShip('vor_oss', 'kurax', 0, -60, 0)!;
  const target = sim.spawnShip('mars', 'thanaric', 360, 0, Math.PI)!;
  assert.ok(gorMaw && thrax && vorOss && target, 'All test ships must spawn');
  vorOss.shield = vorOss.maxShield * 0.5;
  gorMaw.shield = gorMaw.maxShield * 0.5;

  // Trigger abilities via step
  sim.step(0.05);
  assert.ok(target.slowTimer > 0, 'Gor-Maw Abyssal Pull (subsystem_disable) should slow nearby target');
  assert.ok(target.subsystemEngine < 100, 'Gor-Maw Abyssal Pull should disrupt enemy engine subsystem');
  assert.ok(target.shield < target.maxShield, 'Thrax Harmonic Drain (shield_disrupt) should bleed enemy shields');
  assert.ok(
    sim.beams.some((b) => b.kind === 'shield_tether' && b.color === '#c084fc'),
    'Vor-Oss Ossuary Harmonic Veil should emit a violet shield tether (#c084fc)',
  );
  assert.ok(
    sim.rings.some((r) => r.color === '#a855f7'),
    'Kurax gravity/drain abilities should emit violet rings (#a855f7)',
  );
  assert.equal(WEAPONS.kr_ossuary_prism.color, '#c084fc', 'Ossuary Rift Super-Maw weapon color must be violet');
  assert.ok(thrax.id !== gorMaw.id);
});

test('Kurax Horde rebalance enforces fleet supply tiers, competitive bomber DPS, weapon hierarchy, and apex Kel-Oss', async () => {
  const { WEAPONS } = await import('../data/weapons');
  const { FACTION_BALANCE } = await import('../data/factionBalance');

  const weaponBaseDps = (id: string) => {
    const w = WEAPONS[id];
    const burst = w.burstCount || 1;
    const cycle = w.cooldown + (w.chargeTime || 0) + (burst - 1) * (w.burstInterval || 0);
    return (w.damage * burst) / cycle;
  };
  const unitEffDps = (id: string) => {
    const u = UNITS[id];
    const mult = u.isStarfighter ? FACTION_BALANCE.kurax.starfighterDamageMult : FACTION_BALANCE.kurax.warshipDamageMult;
    return u.hardpoints.reduce((sum, hp) => sum + weaponBaseDps(hp.weaponId), 0) * mult;
  };
  const unitEhp = (id: string) => {
    const u = UNITS[id];
    return u.maxShield + u.maxArmor + u.maxHull;
  };

  assert.equal(UNITS.vor_ket.fleetSupply, 0);
  assert.equal(UNITS.gor_val.fleetSupply, 0);
  for (const u of Object.values(UNITS).filter((x) => x.faction === 'kurax' && x.shipClass === 'corvette')) {
    assert.equal(u.fleetSupply, 1, `Corvette ${u.id} should cost 1 fleetSupply`);
  }
  for (const u of Object.values(UNITS).filter((x) => x.faction === 'kurax' && x.shipClass === 'frigate' && x.id !== 'kurax_command_ship')) {
    assert.equal(u.fleetSupply, 2, `Frigate ${u.id} should cost 2 fleetSupply`);
  }

  assert.ok(unitEffDps('gor_val') >= 50, `Expected Gor-Val bomber DPS >= 50, got ${unitEffDps('gor_val').toFixed(1)}`);
  assert.ok(WEAPONS.kr_spore_bomb.range >= 680, 'Gor-Val spore bomb range should be >= 680');

  assert.ok(
    weaponBaseDps('kr_vortex_maw') > weaponBaseDps('kr_rift_beam'),
    'Abyssal Vortex Cannon must out-DPS Void-Rib Rift Lance'
  );
  assert.ok(WEAPONS.kr_ossuary_prism.range >= 1950, 'Ossuary Rift Super-Maw range should rival peer supercannons');
  assert.ok((WEAPONS.kr_ossuary_prism.subsystemDamage ?? 0) > 0, 'Ossuary Rift Super-Maw should deal subsystem damage');

  const prismCarriers = Object.values(UNITS)
    .filter((u) => u.faction === 'kurax' && u.hardpoints.some((hp) => hp.weaponId === 'kr_ossuary_prism'))
    .map((u) => u.id);
  assert.deepEqual(prismCarriers, ['kel_oss'], 'kr_ossuary_prism must be exclusive to apex Kel-Oss');

  const kuraxCruisers = Object.values(UNITS).filter((u) => u.faction === 'kurax' && u.shipClass === 'cruiser');
  for (const c of kuraxCruisers) {
    assert.ok(unitEhp('kel_oss') > unitEhp(c.id), `kel_oss EHP must exceed cruiser ${c.id}`);
    assert.ok(unitEffDps('kel_oss') > unitEffDps(c.id), `kel_oss DPS must exceed cruiser ${c.id}`);
  }
});

test('Kurax Horde strictly caps capitals to 4 warships including flagship Kel-Oss', async () => {
  const { resolveUnitTacticalDecal } = await import('../data/shipClassDecals');
  const kuraxCaps = Object.values(UNITS).filter((u) => u.faction === 'kurax' && u.shipClass === 'capital');
  assert.equal(kuraxCaps.length, 4, `Expected 4 Kurax capitals, got ${kuraxCaps.length}`);
  const flagships = kuraxCaps.filter((u) => resolveUnitTacticalDecal(u) === 'flg');
  assert.deepEqual(flagships.map((u) => u.id), ['kel_oss'], 'Kel-Oss must be the sole Kurax flagship');
  const dreads = kuraxCaps.filter((u) => resolveUnitTacticalDecal(u) === 'dn').map((u) => u.id).sort();
  assert.deepEqual(dreads, ['gor_maw', 'mal_oss', 'vex_vec']);
  for (const id of ['vor_oss', 'gor_trax', 'kel_rax', 'thrax_vec', 'mor_oss', 'sil_rax']) {
    assert.equal(UNITS[id].shipClass, 'cruiser', `${id} should be classified under cruiser tier`);
  }
  assert.equal(resolveUnitTacticalDecal(UNITS.vor_oss), 'bcr');
  assert.equal(resolveUnitTacticalDecal(UNITS.kel_rax), 'bcr');
  assert.equal(resolveUnitTacticalDecal(UNITS.sil_rax), 'bcr');
  assert.equal(resolveUnitTacticalDecal(UNITS.gor_trax), 'cv');
  assert.equal(resolveUnitTacticalDecal(UNITS.thrax_vec), 'cv');
});
