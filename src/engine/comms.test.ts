import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PORTRAITS, PORTRAITS_BY_FACTION_ROLE, type PortraitRole } from '../data/portraits';
import { COMMS_EVENT_SPECS, CommsManager, createCommsMessage } from './comms';

test('all 190 portraits exist on disk and match faction/role structure', () => {
  assert.equal(PORTRAITS.length, 190);
  const roles: PortraitRole[] = ['command', 'pilot', 'soldier', 'admin', 'gov'];
  for (const faction of ['vanati', 'thanaric', 'xyntaria', 'dronos'] as const) {
    const expectedPerRole = faction === 'dronos' ? 8 : 10;
    for (const role of roles) {
      assert.equal(PORTRAITS_BY_FACTION_ROLE[faction][role].length, expectedPerRole);
      for (const p of PORTRAITS_BY_FACTION_ROLE[faction][role]) {
        const rx =
          faction === 'dronos'
            ? /^\/assets\/portraits\/dronos\/unit_\d{2}\.jpg$/
            : new RegExp(`^/assets/portraits/${faction}/${role}_\\d\\.jpg$`);
        assert.match(p.src, rx);
        const diskPath = path.join(process.cwd(), 'public', p.src.replace(/^\//, ''));
        assert.equal(fs.existsSync(diskPath), true, `Missing portrait asset: ${diskPath}`);
      }
    }
  }
});

test('map capture uses allied naval commander and injects planet name', () => {
  const msg = createCommsMessage({
    eventType: 'sector_captured',
    playerFaction: 'vanati',
    tokens: { planet: 'Aurelia Citadel' },
    now: 1000,
    rng: () => 0.1,
  });
  assert.equal(msg.isHostile, false);
  assert.equal(msg.faction, 'vanati');
  assert.equal(msg.role, 'command');
  assert.equal(msg.text.includes('Aurelia Citadel'), true);
});

test('enemy taunt uses opposing faction portrait and supports explicit 3-faction enemyFaction routing', () => {
  const msg = createCommsMessage({
    eventType: 'enemy_taunt',
    playerFaction: 'thanaric',
    now: 2000,
    rng: () => 0.25,
  });
  assert.equal(msg.isHostile, true);
  assert.equal(msg.faction, 'vanati');
  assert.equal(msg.channelLabel.startsWith('HOSTILE'), true);
  assert.ok(COMMS_EVENT_SPECS.enemy_taunt.roles.includes(msg.role));

  const xynVsVanati = createCommsMessage({
    eventType: 'enemy_taunt',
    playerFaction: 'xyntaria',
    enemyFaction: 'vanati',
    now: 2100,
    rng: () => 0.3,
  });
  assert.equal(xynVsVanati.isHostile, true);
  assert.equal(xynVsVanati.faction, 'vanati');

  const mgr = new CommsManager({ minSpacingMs: 0, rng: () => 0.4 });
  const xynVsThan = mgr.trigger('enemy_taunt', 'xyntaria', {}, 3000, undefined, undefined, 'thanaric');
  assert.ok(xynVsThan);
  assert.equal(xynVsThan.faction, 'thanaric');
  assert.equal(xynVsThan.isHostile, true);
});

test('battle chatter maps losses and winning states to soldiers or pilots', () => {
  const lossMsg = createCommsMessage({
    eventType: 'player_heavy_losses',
    playerFaction: 'thanaric',
    now: 3000,
    rng: () => 0.0,
  });
  assert.equal(lossMsg.faction, 'thanaric');
  assert.equal(lossMsg.isHostile, false);
  assert.ok(lossMsg.role === 'soldier' || lossMsg.role === 'pilot');

  const winMsg = createCommsMessage({
    eventType: 'player_winning',
    playerFaction: 'vanati',
    now: 4000,
    rng: () => 0.5,
  });
  assert.equal(winMsg.faction, 'vanati');
  assert.equal(winMsg.isHostile, false);
  assert.ok(winMsg.role === 'soldier' || winMsg.role === 'pilot');
});

test('CommsManager enforces cooldowns, auto-expiry, and priority override', () => {
  const mgr = new CommsManager({ minSpacingMs: 2500, rng: () => 0.2 });

  const built = mgr.trigger('ship_built', 'vanati', { unit: 'Falk Cruiser' }, 1000);
  assert.ok(built);
  assert.equal(built.role, 'admin');
  assert.equal(built.text.includes('Falk Cruiser'), true);

  // Lower/equal priority inside spacing blocked
  const spam = mgr.trigger('ship_built', 'vanati', { unit: 'Wasp Fighter' }, 1500);
  assert.equal(spam, null);

  // Higher priority urgent event overrides immediately
  const capKill = mgr.trigger('enemy_capital_destroyed', 'vanati', { unit: 'Mars Destroyer' }, 1600);
  assert.ok(capKill);
  assert.equal(capKill.eventType, 'enemy_capital_destroyed');
  assert.equal(capKill.text.includes('Mars Destroyer'), true);

  // Lower priority cannot override active higher priority event
  const minor = mgr.trigger('player_winning', 'vanati', {}, 2200);
  assert.equal(minor, null);

  // Auto-expires after durationMs
  assert.equal(mgr.getActive(1600 + capKill.durationMs + 10), null);
});

test('forcedPortraitId overrides portrait and role for matching faction and falls back otherwise', () => {
  const override = createCommsMessage({
    eventType: 'battle_start',
    playerFaction: 'vanati',
    forcedPortraitId: 'vanati_pilot_3',
    now: 5000,
    rng: () => 0.1,
  });
  assert.equal(override.speakerId, 'vanati_pilot_3');
  assert.equal(override.faction, 'vanati');
  assert.equal(override.role, 'pilot');

  const enemyOverride = createCommsMessage({
    eventType: 'enemy_taunt',
    playerFaction: 'thanaric',
    forcedPortraitId: 'vanati_command_2',
    now: 6000,
    rng: () => 0.1,
  });
  assert.equal(enemyOverride.speakerId, 'vanati_command_2');
  assert.equal(enemyOverride.faction, 'vanati');
  assert.equal(enemyOverride.isHostile, true);

  // Mismatched faction portrait must fall back to a valid speaker portrait of the speaker's faction
  const mismatch = createCommsMessage({
    eventType: 'battle_start',
    playerFaction: 'vanati',
    forcedPortraitId: 'thanaric_gov_0',
    now: 7000,
    rng: () => 0.1,
  });
  assert.equal(mismatch.faction, 'vanati');
  assert.notEqual(mismatch.speakerId, 'thanaric_gov_0');
});

