import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PORTRAITS, PORTRAITS_BY_FACTION_ROLE, type PortraitRole } from '../data/portraits';
import {
  ADMIN_RESEARCH_EVENTS,
  COMMS_EVENT_SPECS,
  CommsManager,
  FACTION_COMMS_ADVISORS,
  createCommsMessage,
} from './comms';
import { countTotalExpandedLines, getRivalSpecificLines } from './commsLinesExpansion';

test('all 240 portraits exist on disk and match faction/role structure', () => {
  assert.equal(PORTRAITS.length, 240);
  const roles: PortraitRole[] = ['command', 'pilot', 'soldier', 'admin', 'gov'];
  for (const faction of ['vanati', 'thanaric', 'xyntaria', 'dronos', 'kurax'] as const) {
    const expectedPerRole = faction === 'dronos' ? 8 : 10;
    for (const role of roles) {
      assert.equal(PORTRAITS_BY_FACTION_ROLE[faction][role].length, expectedPerRole);
      for (const p of PORTRAITS_BY_FACTION_ROLE[faction][role]) {
        const rx =
          faction === 'dronos'
            ? /^\/assets\/portraits\/dronos\/unit_\d{2}\.jpg$/
            : faction === 'kurax'
              ? /^\/assets\/portraits\/kurax\/(brood_seer|carapace_warden|skitter_kin)\.jpg$/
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

test('all 6 faction advisor portraits exist on disk and route combat vs admin/research while ignoring Dronos', () => {
  for (const faction of ['thanaric', 'vanati', 'xyntaria'] as const) {
    const { combat, admin } = FACTION_COMMS_ADVISORS[faction];
    for (const adv of [combat, admin]) {
      const diskPath = path.join(process.cwd(), 'public', adv.src.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing advisor asset: ${diskPath}`);
    }

    const battleMsg = createCommsMessage({
      eventType: 'player_heavy_losses',
      playerFaction: faction,
      now: 3000,
      rng: () => 0.1,
    });
    assert.equal(battleMsg.speakerId, combat.id);
    assert.equal(battleMsg.speakerName, combat.name);
    assert.equal(battleMsg.role, 'command');
    assert.equal(battleMsg.avatarSrc, combat.src);

    const winMsg = createCommsMessage({
      eventType: 'player_winning',
      playerFaction: faction,
      now: 4000,
      rng: () => 0.5,
    });
    assert.equal(winMsg.speakerId, combat.id);
    assert.equal(winMsg.role, 'command');

    for (const et of ADMIN_RESEARCH_EVENTS) {
      const adminMsg = createCommsMessage({
        eventType: et,
        playerFaction: faction,
        tokens: { unit: 'Cruiser', structure: 'Drydock', tech: 'Shields', moon: 'Luna' },
        now: 5000,
        rng: () => 0.3,
      });
      assert.equal(adminMsg.speakerId, admin.id, `${faction} ${et} should use admin advisor`);
      assert.equal(adminMsg.speakerName, admin.name);
      assert.equal(adminMsg.role, 'admin');
      assert.equal(adminMsg.avatarSrc, admin.src);
    }
  }

  // Hostile taunts from non-Dronos factions use their left-side combat advisor
  const hostile = createCommsMessage({
    eventType: 'enemy_taunt',
    playerFaction: 'xyntaria',
    enemyFaction: 'thanaric',
    now: 6000,
    rng: () => 0.2,
  });
  assert.equal(hostile.isHostile, true);
  assert.equal(hostile.speakerId, FACTION_COMMS_ADVISORS.thanaric.combat.id);
  assert.equal(hostile.speakerName, 'G. Adm. Yevgeny Orlov');

  // Dronos continues using its original PORTRAITS unit pool
  const dronosLoss = createCommsMessage({
    eventType: 'player_heavy_losses',
    playerFaction: 'dronos',
    now: 7000,
    rng: () => 0.0,
  });
  assert.equal(dronosLoss.faction, 'dronos');
  assert.ok(dronosLoss.role === 'soldier' || dronosLoss.role === 'pilot');
  assert.match(dronosLoss.avatarSrc, /^\/assets\/portraits\/dronos\/unit_\d{2}\.jpg$/);

  const dronosResearch = createCommsMessage({
    eventType: 'research_complete',
    playerFaction: 'dronos',
    tokens: { tech: 'Rail Coils' },
    now: 7500,
    rng: () => 0.0,
  });
  assert.match(dronosResearch.avatarSrc, /^\/assets\/portraits\/dronos\/unit_\d{2}\.jpg$/);
});

test('dialogue bank provides 500+ unique lines per faction and rival-specific lines for every pair', () => {
  const factions = ['thanaric', 'vanati', 'xyntaria', 'dronos'] as const;
  for (const f of factions) {
    assert.ok(countTotalExpandedLines(f) >= 500, `${f} has ${countTotalExpandedLines(f)} lines (need >= 500)`);
  }
  for (const speaker of factions) {
    for (const target of factions) {
      if (speaker === target) continue;
      const taunts = getRivalSpecificLines('enemy_taunt', speaker, target);
      assert.ok(taunts.length >= 6, `Expected >= 6 rival taunts for ${speaker} -> ${target}`);
    }
  }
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

