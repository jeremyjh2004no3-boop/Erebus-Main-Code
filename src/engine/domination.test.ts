import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDominationCompetitors,
  stepDominationCaptureZones,
  stepDominationScoring,
  type DominationZoneState,
} from './domination';
import { DOMINATION_SCORE_OPTIONS, normalizeDominationScoreLimit } from '../data/skirmishPresets';

test('normalizeDominationScoreLimit accepts 100/200/300/400/500 and defaults safely', () => {
  assert.deepEqual([...DOMINATION_SCORE_OPTIONS], [100, 200, 300, 400, 500]);
  for (const limit of DOMINATION_SCORE_OPTIONS) {
    assert.equal(normalizeDominationScoreLimit(limit), limit);
  }
  assert.equal(normalizeDominationScoreLimit(undefined), 200);
  assert.equal(normalizeDominationScoreLimit(999), 200);
});

test('stepDominationCaptureZones flips flags cleanly, pauses while contested, and ignores starfighters', () => {
  const zones: DominationZoneState[] = [
    { id: 'alpha', label: 'ALPHA', x: 1000, y: 1000, radius: 460, owner: null, progress: 0, contested: false },
  ];
  const teamByFaction = { vanati: 0, thanaric: 1 } as const;

  // Starfighter alone inside zone should not capture
  const fighterEvents = stepDominationCaptureZones({
    zones,
    ships: [{ faction: 'vanati', x: 1000, y: 1000, shipClass: 'fighter', isStarfighter: true, dyingTimer: 0 }],
    dt: 5,
    teamByFaction,
    isFreeForAll: false,
    playerFaction: 'vanati',
  });
  assert.equal(fighterEvents.length, 0);
  assert.equal(zones[0].owner, null);
  assert.equal(zones[0].progress, 0);

  // Two opposing warships inside zone trigger Contested and freeze progress
  stepDominationCaptureZones({
    zones,
    ships: [
      { faction: 'vanati', x: 1000, y: 1000, shipClass: 'cruiser', dyingTimer: 0 },
      { faction: 'thanaric', x: 1050, y: 1000, shipClass: 'cruiser', dyingTimer: 0 },
    ],
    dt: 4,
    teamByFaction,
    isFreeForAll: false,
    playerFaction: 'vanati',
  });
  assert.equal(zones[0].contested, true);
  assert.equal(zones[0].progress, 0);

  // Uncontested Vanati capital caps Alpha cleanly
  const capEvents = stepDominationCaptureZones({
    zones,
    ships: [{ faction: 'vanati', x: 1000, y: 1000, shipClass: 'capital', dyingTimer: 0 }],
    dt: 5,
    teamByFaction,
    isFreeForAll: false,
    playerFaction: 'vanati',
  });
  assert.equal(zones[0].contested, false);
  assert.equal(zones[0].owner, 'vanati');
  assert.equal(capEvents.length, 1);
  assert.equal(capEvents[0].zoneLabel, 'ALPHA');
  assert.equal(capEvents[0].isPlayerSide, true);

  // Hostile cruiser must neutralize first before flipping to Thanaric
  stepDominationCaptureZones({
    zones,
    ships: [{ faction: 'thanaric', x: 1000, y: 1000, shipClass: 'cruiser', dyingTimer: 0 }],
    dt: 5,
    teamByFaction,
    isFreeForAll: false,
    playerFaction: 'vanati',
  });
  assert.equal(zones[0].owner, null, 'Alpha should neutralize before enemy completes capture');
  const flipEvents = stepDominationCaptureZones({
    zones,
    ships: [{ faction: 'thanaric', x: 1000, y: 1000, shipClass: 'cruiser', dyingTimer: 0 }],
    dt: 5,
    teamByFaction,
    isFreeForAll: false,
    playerFaction: 'vanati',
  });
  assert.equal(zones[0].owner, 'thanaric');
  assert.equal(flipEvents.length, 1);
  assert.equal(flipEvents[0].isPlayerSide, false);
});

test('stepDominationScoring awards +1 pt/sec per held zone and declares winner at target limit', () => {
  const teamByFaction = { vanati: 0, thanaric: 1 } as const;
  const competitors = buildDominationCompetitors({
    participatingFactions: ['vanati', 'thanaric'],
    playerFaction: 'vanati',
    enemyFaction: 'thanaric',
    teamByFaction,
    isFreeForAll: false,
    isTwoVTwoAlliance: false,
  });
  const scores: Record<string, number> = { team_0: 96, team_1: 80 };
  const zones: DominationZoneState[] = [
    { id: 'alpha', label: 'ALPHA', x: 0, y: 0, radius: 460, owner: 'vanati', progress: 100, contested: false },
    { id: 'beta', label: 'BETA', x: 0, y: 0, radius: 460, owner: 'vanati', progress: 100, contested: false },
    { id: 'gamma', label: 'GAMMA', x: 0, y: 0, radius: 460, owner: 'thanaric', progress: -100, contested: false },
  ];

  // 1 second elapsed: team_0 holds 2 flags -> +2 (98), team_1 holds 1 flag -> +1 (81)
  const r1 = stepDominationScoring({
    zones,
    competitors,
    scores,
    tickTimer: 0,
    dt: 1.0,
    scoreLimit: 100,
    teamByFaction,
    isFreeForAll: false,
  });
  assert.equal(scores.team_0, 98);
  assert.equal(scores.team_1, 81);
  assert.equal(r1.winnerFaction, null);

  // Another 1 second elapsed: team_0 hits 100 and wins Domination!
  const r2 = stepDominationScoring({
    zones,
    competitors,
    scores,
    tickTimer: r1.nextTickTimer,
    dt: 1.0,
    scoreLimit: 100,
    teamByFaction,
    isFreeForAll: false,
  });
  assert.equal(scores.team_0, 100);
  assert.equal(r2.winnerFaction, 'vanati');
});

test('FFA 1v1v1 Domination captures and scores independently for all 3 factions', () => {
  const zones: DominationZoneState[] = [
    { id: 'alpha', label: 'ALPHA', x: 0, y: 0, radius: 460, owner: null, progress: 0, contested: false },
    { id: 'beta', label: 'BETA', x: 5000, y: 0, radius: 460, owner: null, progress: 0, contested: false },
  ];
  const teamByFaction = { thanaric: 0, vanati: 1, xyntaria: 2 } as const;
  stepDominationCaptureZones({
    zones,
    ships: [
      { faction: 'xyntaria', x: 0, y: 0, shipClass: 'capital', dyingTimer: 0 },
      { faction: 'vanati', x: 5000, y: 0, shipClass: 'capital', dyingTimer: 0 },
    ],
    dt: 6,
    teamByFaction,
    isFreeForAll: true,
    playerFaction: 'thanaric',
  });
  assert.equal(zones[0].owner, 'xyntaria');
  assert.equal(zones[1].owner, 'vanati');
});
