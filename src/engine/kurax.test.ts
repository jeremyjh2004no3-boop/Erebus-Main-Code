import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FACTION_IDS,
  FACTION_IDS,
  FACTIONS,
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

test('Kurax Horde is secret and gated behind Dev Mode', () => {
  assert.equal(isSecretFaction('kurax'), true);
  assert.equal(isSecretFaction('thanaric'), false);
  assert.equal(FACTION_IDS.includes('kurax'), false);
  assert.equal(ALL_FACTION_IDS.includes('kurax'), true);
  assert.equal(getPlayableFactionIds(false).includes('kurax'), false);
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

