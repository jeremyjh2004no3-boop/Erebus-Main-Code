import { FACTIONS } from '../data/factions';
import type { DominationScoreLimit } from '../data/skirmishPresets';
import type { FactionId, ShipClass } from '../data/types';

export interface DominationZoneState {
  id: 'alpha' | 'beta' | 'gamma' | 'delta';
  label: string;
  x: number;
  y: number;
  radius: number;
  owner: FactionId | null;
  /** Signed (-100..100 in 2-team mode) or 0..100 capture progress. */
  progress: number;
  contested: boolean;
  capturingFaction?: FactionId | null;
}

export interface DominationCompetitor {
  key: string;
  label: string;
  faction: FactionId;
  teamId: number;
  isPlayerSide: boolean;
}

export interface DominationTeamScoreEntry {
  key: string;
  label: string;
  faction: FactionId;
  teamId: number;
  score: number;
  zonesHeld: number;
  ratePerSec: number;
  isPlayerSide: boolean;
}

export interface DominationCaptureEvent {
  zoneId: DominationZoneState['id'];
  zoneLabel: string;
  faction: FactionId;
  previousOwner: FactionId | null;
  isPlayerSide: boolean;
}

export interface DominationHudState {
  enabled: boolean;
  scoreLimit: DominationScoreLimit;
  leadingKey: string | null;
  entries: DominationTeamScoreEntry[];
  playerRespawnSec: number;
  banner: {
    text: string;
    tone: 'allied' | 'hostile' | 'neutral';
    timer: number;
  } | null;
}

export interface DominationShipPresence {
  faction: FactionId;
  x: number;
  y: number;
  shipClass: ShipClass;
  isStarfighter?: boolean;
  dyingTimer: number;
}

export const DOMINATION_TICK_INTERVAL_SEC = 1.0;
export const DOMINATION_CAPTURE_CREDIT_BONUS = 150;
export const DOMINATION_ZONE_INCOME_PER_SEC = 10.0;
export const DOMINATION_RESPAWN_DELAY_SEC = 10.0;

/**
 * Returns the competing side key for a faction:
 * - In alliance/duel modes (1v1, 2v2): 'team_0' (player alliance) vs 'team_1' (enemy alliance)
 * - In free-for-all modes (1v1v1, 1v1v1v1): per-faction key ('fac_<faction>')
 */
export function getCompetitorKeyForFaction(
  faction: FactionId,
  teamByFaction: Partial<Record<FactionId, number>>,
  isFreeForAll: boolean,
): string {
  if (!isFreeForAll) {
    const team = teamByFaction[faction];
    if (team !== undefined) return `team_${team}`;
  }
  return `fac_${faction}`;
}

export function buildDominationCompetitors(params: {
  participatingFactions: FactionId[];
  playerFaction: FactionId;
  enemyFaction: FactionId;
  teamByFaction: Partial<Record<FactionId, number>>;
  isFreeForAll: boolean;
  isTwoVTwoAlliance: boolean;
}): DominationCompetitor[] {
  const { participatingFactions, playerFaction, enemyFaction, teamByFaction, isFreeForAll, isTwoVTwoAlliance } = params;
  if (!isFreeForAll) {
    return [
      {
        key: getCompetitorKeyForFaction(playerFaction, teamByFaction, false),
        label: isTwoVTwoAlliance ? 'Allied Fleet' : FACTIONS[playerFaction].shortName,
        faction: playerFaction,
        teamId: teamByFaction[playerFaction] ?? 0,
        isPlayerSide: true,
      },
      {
        key: getCompetitorKeyForFaction(enemyFaction, teamByFaction, false),
        label: isTwoVTwoAlliance ? 'Hostile Pact' : FACTIONS[enemyFaction].shortName,
        faction: enemyFaction,
        teamId: teamByFaction[enemyFaction] ?? 1,
        isPlayerSide: false,
      },
    ];
  }
  return participatingFactions.map((fac, idx) => ({
    key: getCompetitorKeyForFaction(fac, teamByFaction, true),
    label: FACTIONS[fac].shortName,
    faction: fac,
    teamId: teamByFaction[fac] ?? idx,
    isPlayerSide: fac === playerFaction,
  }));
}

export function stepDominationCaptureZones(params: {
  zones: DominationZoneState[];
  ships: DominationShipPresence[];
  dt: number;
  teamByFaction: Partial<Record<FactionId, number>>;
  isFreeForAll: boolean;
  playerFaction: FactionId;
}): DominationCaptureEvent[] {
  const { zones, ships, dt, teamByFaction, isFreeForAll, playerFaction } = params;
  const events: DominationCaptureEvent[] = [];
  if (zones.length === 0 || dt <= 0) return events;

  const isPlayerAllied = (fac: FactionId): boolean => {
    if (fac === playerFaction) return true;
    if (isFreeForAll) return false;
    return (
      teamByFaction[fac] !== undefined &&
      teamByFaction[playerFaction] !== undefined &&
      teamByFaction[fac] === teamByFaction[playerFaction]
    );
  };

  for (const z of zones) {
    const weightsBySide = new Map<string, { weight: number; leadFaction: FactionId; leadWeight: number }>();
    const rSq = z.radius * z.radius;

    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.dyingTimer > 0 || s.isStarfighter || s.shipClass === 'base' || s.shipClass === 'structure') continue;
      const dx = s.x - z.x;
      const dy = s.y - z.y;
      if (dx * dx + dy * dy > rSq) continue;

      const w = s.shipClass === 'capital' ? 3 : s.shipClass === 'cruiser' ? 2 : 1;
      const sideKey = getCompetitorKeyForFaction(s.faction, teamByFaction, isFreeForAll);
      const existing = weightsBySide.get(sideKey);
      if (!existing) {
        weightsBySide.set(sideKey, { weight: w, leadFaction: s.faction, leadWeight: w });
      } else {
        existing.weight += w;
        // Prefer individual faction that brings higher tonnage inside the flag ring
        if (w >= existing.leadWeight) {
          existing.leadFaction = s.faction;
          existing.leadWeight = w;
        }
      }
    }

    z.contested = weightsBySide.size >= 2;
    if (z.contested || weightsBySide.size === 0) continue;

    const entry = weightsBySide.entries().next().value as [string, { weight: number; leadFaction: FactionId }];
    const [capSideKey, capData] = entry;
    const capFaction = capData.leadFaction;
    const rate = 12 + Math.min(28, capData.weight * 4.5);

    const ownerSideKey = z.owner ? getCompetitorKeyForFaction(z.owner, teamByFaction, isFreeForAll) : null;
    const capSign = isPlayerAllied(capFaction) ? 1 : -1;

    // 2-team duel/alliance supports clean signed progress (-100..+100); FFA uses 0..100 + capturingFaction
    if (!isFreeForAll) {
      const prevOwner = z.owner;
      const prevSign = prevOwner ? (isPlayerAllied(prevOwner) ? 1 : -1) : 0;
      const nextProgress = Math.max(-100, Math.min(100, z.progress + capSign * rate * dt));

      // Neutralized when crossing zero away from previous owner
      if (prevOwner && prevSign !== capSign && ((prevSign > 0 && nextProgress <= 0) || (prevSign < 0 && nextProgress >= 0))) {
        z.owner = null;
      }
      z.progress = nextProgress;
      z.capturingFaction = z.owner ? z.owner : Math.abs(nextProgress) > 0.5 ? capFaction : null;

      if (capSign > 0 && nextProgress >= 100 && z.owner !== capFaction) {
        if (!prevOwner || !isPlayerAllied(prevOwner)) {
          z.owner = capFaction;
          z.capturingFaction = capFaction;
          events.push({
            zoneId: z.id,
            zoneLabel: z.label,
            faction: capFaction,
            previousOwner: prevOwner,
            isPlayerSide: true,
          });
        }
      } else if (capSign < 0 && nextProgress <= -100 && z.owner !== capFaction) {
        if (!prevOwner || isPlayerAllied(prevOwner)) {
          z.owner = capFaction;
          z.capturingFaction = capFaction;
          events.push({
            zoneId: z.id,
            zoneLabel: z.label,
            faction: capFaction,
            previousOwner: prevOwner,
            isPlayerSide: false,
          });
        }
      }
    } else {
      // Free-for-all (1v1v1 / 1v1v1v1): 0..100 ownership & capturingFaction
      const prevOwner = z.owner;
      let mag = Math.abs(z.progress);
      if (z.owner && ownerSideKey !== capSideKey) {
        mag = Math.max(0, mag - rate * dt);
        if (mag <= 0.01) {
          mag = 0;
          z.owner = null;
          z.capturingFaction = capFaction;
        }
      } else if (!z.owner && z.capturingFaction && z.capturingFaction !== capFaction && mag > 0) {
        mag = Math.max(0, mag - rate * dt);
        if (mag <= 0.01) {
          mag = 0;
          z.capturingFaction = capFaction;
        }
      } else {
        z.capturingFaction = capFaction;
        mag = Math.min(100, mag + rate * dt);
        if (mag >= 100 && z.owner !== capFaction) {
          z.owner = capFaction;
          events.push({
            zoneId: z.id,
            zoneLabel: z.label,
            faction: capFaction,
            previousOwner: prevOwner,
            isPlayerSide: isPlayerAllied(capFaction),
          });
        }
      }
      z.progress = mag;
    }
  }

  return events;
}

export function stepDominationScoring(params: {
  zones: DominationZoneState[];
  competitors: DominationCompetitor[];
  scores: Record<string, number>;
  tickTimer: number;
  dt: number;
  scoreLimit: DominationScoreLimit;
  teamByFaction: Partial<Record<FactionId, number>>;
  isFreeForAll: boolean;
}): {
  nextTickTimer: number;
  winnerFaction: FactionId | null;
  leadingKey: string | null;
  heldCounts: Record<string, number>;
  tickAwarded: boolean;
} {
  const { zones, competitors, scores, dt, scoreLimit, teamByFaction, isFreeForAll } = params;
  let tickTimer = params.tickTimer + dt;

  const heldCounts: Record<string, number> = {};
  for (const c of competitors) heldCounts[c.key] = 0;
  for (const z of zones) {
    if (!z.owner) continue;
    const ownerKey = getCompetitorKeyForFaction(z.owner, teamByFaction, isFreeForAll);
    heldCounts[ownerKey] = (heldCounts[ownerKey] ?? 0) + 1;
  }

  let tickAwarded = false;
  while (tickTimer >= DOMINATION_TICK_INTERVAL_SEC) {
    tickTimer -= DOMINATION_TICK_INTERVAL_SEC;
    tickAwarded = true;
    for (const c of competitors) {
      const held = heldCounts[c.key] ?? 0;
      if (held > 0) {
        scores[c.key] = Math.min(scoreLimit, (scores[c.key] ?? 0) + held);
      }
    }
  }

  let leadingKey: string | null = null;
  let bestScore = -1;
  let tied = false;
  let winnerFaction: FactionId | null = null;

  for (const c of competitors) {
    const sc = scores[c.key] ?? 0;
    if (sc > bestScore) {
      bestScore = sc;
      leadingKey = c.key;
      tied = false;
    } else if (sc === bestScore) {
      tied = true;
    }
    if (sc >= scoreLimit && !winnerFaction) {
      winnerFaction = c.faction;
    }
  }

  // Break simultaneous scoreLimit finish by higher held zone count, then competitor order
  const winnersAtLimit = competitors.filter((c) => (scores[c.key] ?? 0) >= scoreLimit);
  if (winnersAtLimit.length > 1) {
    winnersAtLimit.sort((a, b) => (heldCounts[b.key] ?? 0) - (heldCounts[a.key] ?? 0));
    winnerFaction = winnersAtLimit[0].faction;
  }

  return {
    nextTickTimer: tickTimer,
    winnerFaction,
    leadingKey: tied ? null : leadingKey,
    heldCounts,
    tickAwarded,
  };
}
