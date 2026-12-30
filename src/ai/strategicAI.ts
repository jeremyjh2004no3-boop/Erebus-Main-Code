import type { CampaignState, FactionId, SectorDef, StrategicFleet } from '../data/types';
import { ECONOMY_CONFIG, getUnitEffectiveCost } from '../data/economyConfig';
import { GALAXY_SECTORS, SECTOR_BY_ID } from '../data/galaxy';
import { getMoonsForSector } from '../data/moons';
import { STRUCTURES } from '../data/structures';
import { areTechPrereqsMet, isUnitUnlocked, TECH_TREE } from '../data/techTree';
import { UNITS } from '../data/units';
import {
  captureMoonOrder,
  findAvailableAdmiralFleet,
  moveFleetToSector,
  queueMoonUpgrade,
  queueResearch,
  queueStructureBuild,
  queueUnitBuild,
  raidMoon,
  recruitAdmiral,
  tradeAlloysForCredits,
} from '../engine/campaign';
import {
  ADMIRAL_HIERARCHY_ORDER,
  getFactionAdmirals,
  getFleetAdmiralIds,
  getFleetCommandCap,
  isAdmiralRoleUnlocked,
} from '../engine/admirals';
import {
  calculateFactionFleetCap,
  calculateFactionFleetSupply,
  calculateFactionIncomeBreakdown,
  calculateFleetSupplyUsed,
  canMoveFleetAlongLane,
  countOwnedAndQueuedUnit,
} from '../engine/rules';

export interface StrategicAIDebugInfo {
  personality: 'aggressive' | 'cautious';
  difficulty: string;
  summary: string;
  homeGuardCount: number;
  defenseCount: number;
  attackCount: number;
  topTarget: string | null;
  econPlan: string | null;
  lastDecisionSec: number;
}

type FleetRole = 'home_guard' | 'defense' | 'attack';

function fleetPower(fleet: StrategicFleet): number {
  let pow = 0;
  for (const s of fleet.ships) {
    const def = UNITS[s.unitId];
    if (!def) continue;
    pow += def.threatRating * (0.45 + 0.55 * s.hullRatio);
  }
  return pow;
}

/** True when hostile power is at least 4x ours (defeat odds >= 80%). */
function isDefeatOdds80(myPow: number, enemyPow: number): boolean {
  if (enemyPow <= 0) return false;
  return myPow / (myPow + enemyPow) <= 0.2;
}

function localHostilePower(state: CampaignState, faction: FactionId, sectorId: string): number {
  const sec = state.sectors[sectorId];
  if (!sec) return 0;
  let total = 0;
  for (const f of state.fleets) {
    if (f.faction !== faction && f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0) {
      total += fleetPower(f);
    }
  }
  if (sec.owner && sec.owner !== faction) {
    if (sec.hasBase) total += 110 * Math.max(0.25, sec.baseHpRatio ?? 1);
    total += sec.structures.filter((s) => s === 'defense_station').length * 36;
  }
  return total;
}

/**
 * Fair Strategic AI obeying the EXACT SAME economy, alloys, upkeep, fleet cap,
 * fog of war, capital build slots, moon rules, lane-border movement, planetary
 * sieges, and tech tree locks as the player. No hidden cheats.
 */
export class StrategicAI {
  private decisionTimer = 1.2;
  private fleetRoles = new Map<string, FleetRole>();
  private debugInfo: StrategicAIDebugInfo = {
    personality: 'aggressive',
    difficulty: 'normal',
    summary: 'Initializing command evaluation',
    homeGuardCount: 0,
    defenseCount: 0,
    attackCount: 0,
    topTarget: null,
    econPlan: null,
    lastDecisionSec: 0,
  };

  public getDebugInfo(): StrategicAIDebugInfo {
    return this.debugInfo;
  }

  private scoreSectorTarget(
    state: CampaignState,
    aiFaction: FactionId,
    secDef: SectorDef,
    fromSectorId: string,
    personality: 'aggressive' | 'cautious'
  ): number {
    const sec = state.sectors[secDef.id];
    if (!sec) return -999;

    const explored = Boolean(sec.exploredBy?.[aiFaction]);
    const incomeScore = secDef.income * (secDef.richness === 'high' ? 1.4 : secDef.richness === 'medium' ? 1.1 : 0.85);
    const moonDefs = getMoonsForSector(secDef.id);
    const moonBonus = moonDefs.length * 10;

    // Border & exposure evaluation
    const ownedNeighbors = secDef.neighbors.filter((nb) => state.sectors[nb]?.owner === aiFaction).length;
    const enemyNeighbors = secDef.neighbors.filter((nb) => {
      const own = state.sectors[nb]?.owner;
      return own !== null && own !== aiFaction;
    }).length;
    const exposurePenalty = enemyNeighbors * (personality === 'cautious' ? 14 : 6);

    let ownershipScore = 0;
    if (sec.owner === null) ownershipScore = 32;
    else if (sec.owner !== aiFaction) ownershipScore = personality === 'aggressive' ? 42 : 24;
    else ownershipScore = -50;

    // Urgency if an owned world is being captured by a rival fleet
    const reliefBonus =
      sec.owner === aiFaction && sec.capturingFaction && sec.capturingFaction !== aiFaction ? 110 : 0;

    // Enemy threat only counts if explored (fair fog of war!)
    let enemyThreat = 0;
    if (explored) {
      const hostiles = state.fleets.filter(
        (f) => f.faction !== aiFaction && f.sectorId === secDef.id && !f.movingToSectorId && f.ships.length > 0
      );
      for (const hf of hostiles) enemyThreat += fleetPower(hf);
      if (sec.owner !== aiFaction && sec.hasBase) enemyThreat += 120;
      if (sec.owner !== aiFaction) enemyThreat += sec.structures.filter((s) => s === 'defense_station').length * 36;
    } else {
      enemyThreat = 15; // cautious uncertainty for unscouted worlds
    }

    const fromMatch = secDef.id === fromSectorId ? -20 : 0;
    const adjacencyBonus = ownedNeighbors * 8;
    const threatPenalty = enemyThreat * (personality === 'cautious' ? 0.52 : 0.3);

    return incomeScore + moonBonus + ownershipScore + reliefBonus + adjacencyBonus + fromMatch - exposurePenalty - threatPenalty;
  }

  public update(state: CampaignState, dt: number, aiFactionArg?: FactionId): void {
    if (state.winner || state.pendingBattleSectorId) return;
    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;

    const personality: 'aggressive' | 'cautious' = state.aiPersonality ?? 'aggressive';
    const baseInterval = state.difficulty === 'hard' ? 1.4 : state.difficulty === 'normal' ? 2.2 : 3.6;
    // Slight deterministic jitter so updates never spike with other timers
    this.decisionTimer = baseInterval + (Math.sin(state.elapsedTime * 1.7) * 0.2);

    const aiFaction: FactionId = aiFactionArg ?? (state.playerFaction === 'thanaric' ? 'vanati' : 'thanaric');
    const homeId =
      aiFaction === 'thanaric'
        ? 'thanaric_prime'
        : aiFaction === 'xyntaria'
          ? 'xyntaria_prime'
          : aiFaction === 'dronos'
            ? 'dronos_prime'
            : 'vanati_prime';
    const home = state.sectors[homeId];
    if (!home || home.owner !== aiFaction) return;

    const income = calculateFactionIncomeBreakdown(state, aiFaction);
    // Sell surplus Aluminum/Alloys when Credit reserves dip low so AI keeps expanding smoothly
    if (state.credits[aiFaction] < 240 && (state.alloys?.[aiFaction] ?? 0) >= 240) {
      tradeAlloysForCredits(state, aiFaction, ECONOMY_CONFIG.alloyActions.sellBulkAmount);
    } else if (state.credits[aiFaction] < 180 && (state.alloys?.[aiFaction] ?? 0) >= 120) {
      tradeAlloysForCredits(state, aiFaction, ECONOMY_CONFIG.alloyActions.sellSmallAmount);
    }
    const credits = state.credits[aiFaction];
    const alloys = state.alloys?.[aiFaction] ?? 0;
    let econPlan = 'Balanced expansion';

    // 1. Structures — aggressively develop mining, forward shipyards & border defenses (up to 2/tick)
    const ownedSectors = GALAXY_SECTORS.filter((s) => state.sectors[s.id]?.owner === aiFaction);
    let builtStructures = 0;
    for (const secDef of ownedSectors) {
      if (builtStructures >= 2) break;
      const sec = state.sectors[secDef.id];
      if (!sec || sec.isBesieged) continue;
      if (sec.structures.length >= secDef.buildSlots) continue;
      const queuedHere = state.buildQueues[aiFaction].some((q) => q.kind === 'structure' && q.sectorId === secDef.id);
      if (queuedHere) continue;

      const curCredits = state.credits[aiFaction];
      const curAlloys = state.alloys?.[aiFaction] ?? 0;
      const isBorder = secDef.neighbors.some((nb) => {
        const own = state.sectors[nb]?.owner;
        return own !== null && own !== aiFaction;
      });
      if (isBorder && !sec.structures.includes('defense_station') && curCredits >= STRUCTURES.defense_station.cost && curAlloys >= STRUCTURES.defense_station.alloyCost) {
        queueStructureBuild(state, aiFaction, 'defense_station', secDef.id);
        econPlan = `Fortifying ${secDef.name}`;
        builtStructures++;
        continue;
      }
      if (!sec.structures.includes('mining_station') && curCredits >= STRUCTURES.mining_station.cost && curAlloys >= STRUCTURES.mining_station.alloyCost) {
        queueStructureBuild(state, aiFaction, 'mining_station', secDef.id);
        econPlan = `Mining at ${secDef.name}`;
        builtStructures++;
        continue;
      }
      if (!sec.structures.includes('orbital_shipyard') && secDef.richness !== 'low' && curCredits >= STRUCTURES.orbital_shipyard.cost && curAlloys >= STRUCTURES.orbital_shipyard.alloyCost) {
        queueStructureBuild(state, aiFaction, 'orbital_shipyard', secDef.id);
        econPlan = `Shipyard at ${secDef.name}`;
        builtStructures++;
        continue;
      }
      if (!sec.structures.includes('military_academy') && secDef.richness !== 'low' && curCredits >= STRUCTURES.military_academy.cost && curAlloys >= STRUCTURES.military_academy.alloyCost) {
        queueStructureBuild(state, aiFaction, 'military_academy', secDef.id);
        econPlan = `Academy at ${secDef.name}`;
        builtStructures++;
        continue;
      }
      if (!sec.structures.includes('sensor_array') && curCredits >= STRUCTURES.sensor_array.cost && curAlloys >= STRUCTURES.sensor_array.alloyCost) {
        queueStructureBuild(state, aiFaction, 'sensor_array', secDef.id);
        econPlan = `Sensors at ${secDef.name}`;
        builtStructures++;
      }
    }

    // 2. Fair tech tree progression (prioritize unlocking higher Admiral tiers when affordable!)
    if (!state.buildQueues[aiFaction].some((q) => q.kind === 'research')) {
      const availableTechs = TECH_TREE[aiFaction].filter(
        (n) =>
          !state.completedResearch[aiFaction].includes(n.id) &&
          areTechPrereqsMet(aiFaction, n.id, state.completedResearch[aiFaction]) &&
          credits >= n.creditCost &&
          alloys >= n.alloyCost
      );
      availableTechs.sort((a, b) => {
        const scoreA = (a.unlocksAdmiralRole ? 40 : 0) - a.tier * 4;
        const scoreB = (b.unlocksAdmiralRole ? 40 : 0) - b.tier * 4;
        return scoreB - scoreA;
      });
      const nextNode = availableTechs[0];
      if (nextNode) {
        queueResearch(state, aiFaction, nextNode.id);
        econPlan = `Researching ${nextNode.name}`;
      }
    }

    // 3. Moon upgrades when surplus allows
    if (credits >= ECONOMY_CONFIG.moons.upgradeCreditCost + 150 && alloys >= ECONOMY_CONFIG.moons.upgradeAlloyCost + 35) {
      for (const secDef of ownedSectors) {
        if (state.sectors[secDef.id]?.isBesieged) continue;
        const mDef = getMoonsForSector(secDef.id).find((m) => {
          const ms = state.moons?.[m.id];
          return ms && ms.owner === aiFaction && !ms.upgraded && ms.unrestTimer <= 0;
        });
        if (mDef) {
          queueMoonUpgrade(state, aiFaction, mDef.id);
          econPlan = `Upgrading moon ${mDef.name}`;
          break;
        }
      }
    }

    // 4. Recruit Admirals & build ships strictly obeying per-Admiral command limits
    const cap = calculateFactionFleetCap(state, aiFaction);
    const used = calculateFactionFleetSupply(state, aiFaction);
    const reserveCredits = personality === 'cautious' ? 280 : 140;
    const canSustainUpkeep = income.netCredits > (personality === 'cautious' ? 2.5 : 0.8) || credits > reserveCredits + 220;

    // Choose primary recruitment/shipyard planet
    const forwardShipyard = ownedSectors.find(
      (s) =>
        s.id !== homeId &&
        !state.sectors[s.id]?.isBesieged &&
        state.sectors[s.id]?.structures.includes('orbital_shipyard')
    );
    const buildHome =
      forwardShipyard && Math.random() < 0.55
        ? forwardShipyard.id
        : !home.isBesieged
        ? homeId
        : forwardShipyard?.id ?? homeId;

    // Recruit a new Admiral if no Admiral is at an Academy/Home sector OR faction is nearly at its command point cap
    const academySector = ownedSectors.find(
      (s) =>
        !state.sectors[s.id]?.isBesieged &&
        (state.sectors[s.id]?.hasBase || state.sectors[s.id]?.structures.includes('military_academy'))
    );
    const recruitHome =
      state.sectors[buildHome] &&
      !state.sectors[buildHome].isBesieged &&
      (state.sectors[buildHome].hasBase || state.sectors[buildHome].structures.includes('military_academy'))
        ? buildHome
        : academySector?.id ?? null;

    const hiredSet = new Set(state.hiredAdmirals?.[aiFaction] ?? []);
    const needsAdmiralAtHome =
      Boolean(recruitHome) &&
      !findAvailableAdmiralFleet(state, aiFaction, recruitHome!, 2).hasAnyAdmiralFleet;
    const nearlyCapped = used >= cap - 3;
    const aiAdmiralCount = state.fleets.filter((f) => f.faction === aiFaction && (f.admiralIds?.length ?? 0) > 0).length;

    if (recruitHome && (needsAdmiralAtHome || (nearlyCapped && canSustainUpkeep)) && aiAdmiralCount < 6) {
      const completed = state.completedResearch[aiFaction] ?? [];
      const unlockedRanks = [...ADMIRAL_HIERARCHY_ORDER]
        .reverse()
        .filter((role) => isAdmiralRoleUnlocked(aiFaction, role, completed));
      const allOfficers = getFactionAdmirals(aiFaction);
      let pick = null;
      for (const role of unlockedRanks) {
        const candidate = allOfficers.find(
          (a) => a.role === role && !hiredSet.has(a.id) && state.credits[aiFaction] >= a.hireCost
        );
        if (candidate) {
          pick = candidate;
          break;
        }
      }
      if (pick) {
        const res = recruitAdmiral(state, aiFaction, pick.id, recruitHome);
        if (!res.error) {
          econPlan = `Commissioned ${pick.name} (${pick.rankLabel})`;
        }
      }
    }

    // Count scouted enemy ship classes (fair fog of war across all rival factions)
    let scoutedCapitals = 0;
    let scoutedSmall = 0;
    for (const f of state.fleets) {
      if (f.faction === aiFaction || f.movingToSectorId) continue;
      if (!state.sectors[f.sectorId]?.exploredBy?.[aiFaction]) continue;
      for (const s of f.ships) {
        const cls = UNITS[s.unitId]?.shipClass;
        if (cls === 'capital' || cls === 'cruiser') scoutedCapitals++;
        else if (cls === 'corvette' || cls === 'frigate') scoutedSmall++;
      }
    }

    if (canSustainUpkeep && !state.sectors[buildHome]?.isBesieged && state.buildQueues[aiFaction].filter((q) => q.kind === 'unit').length < 4) {
      const unlockedList = Object.values(UNITS).filter(
        (u) =>
          u.faction === aiFaction &&
          !u.isStarfighter &&
          !u.isCommandShip &&
          u.shipClass !== 'base' &&
          u.shipClass !== 'structure' &&
          isUnitUnlocked(aiFaction, u.id, state.completedResearch[aiFaction])
      );
      const affordable = unlockedList.filter((u) => {
        const price = getUnitEffectiveCost(u, countOwnedAndQueuedUnit(state, aiFaction, u.id));
        const sup = ECONOMY_CONFIG.supplyOverrides[u.id] ?? u.fleetSupply;
        const { fleet: host } = findAvailableAdmiralFleet(state, aiFaction, buildHome, sup);
        return (
          Boolean(host) &&
          state.credits[aiFaction] >= price.credits &&
          (state.alloys?.[aiFaction] ?? 0) >= price.alloys
        );
      });
      if (affordable.length > 0) {
        // Counter scouted enemy fleet mix
        affordable.sort((a, b) => {
          const score = (u: typeof a) => {
            let v = u.threatRating;
            if (scoutedCapitals >= 2 && (u.shipClass === 'capital' || u.shipClass === 'cruiser')) v += 24;
            if (scoutedSmall >= 4 && (u.shipClass === 'frigate' || u.shipClass === 'corvette')) v += 18;
            if (personality === 'aggressive' && u.shipClass === 'capital') v += 12;
            if (ownedSectors.length < 6 && (u.shipClass === 'corvette' || u.shipClass === 'frigate')) v += 16;
            return v;
          };
          return score(b) - score(a);
        });
        queueUnitBuild(state, aiFaction, affordable[0].id, buildHome);
        econPlan = `Building ${affordable[0].name}`;
      }
    }

    // 5. Assign fleet roles: Home Guard, Defense, Attack
    const allAiFleets = state.fleets.filter((f) => f.faction === aiFaction && f.ships.length > 0);
    const liveIds = new Set(allAiFleets.map((f) => f.id));
    for (const id of this.fleetRoles.keys()) {
      if (!liveIds.has(id)) this.fleetRoles.delete(id);
    }

    let homeGuardCount = 0;
    let defenseCount = 0;
    let attackCount = 0;
    let topTarget: string | null = null;
    let summary = 'Holding territory';

    // Identify any owned sector currently being captured needing urgent interception
    const besiegedOwned =
      ownedSectors.find((s) => {
        const sc = state.sectors[s.id];
        return sc && sc.capturingFaction && sc.capturingFaction !== aiFaction;
      }) ?? null;

    // Assign roles cleanly — keep leaner home guard so main fleets expand aggressively across 46 worlds
    const sortedByPower = [...allAiFleets].sort((a, b) => fleetPower(b) - fleetPower(a));
    sortedByPower.forEach((f, idx) => {
      if (f.sectorId === homeId && sortedByPower.length > 2 && idx === sortedByPower.length - 1 && f.ships.length <= 3) {
        this.fleetRoles.set(f.id, 'home_guard');
      } else if (besiegedOwned && idx === 0) {
        this.fleetRoles.set(f.id, 'defense');
      } else if (f.ships.length >= (personality === 'aggressive' ? 2 : 4)) {
        this.fleetRoles.set(f.id, 'attack');
      } else {
        this.fleetRoles.set(f.id, 'defense');
      }
    });

    for (const fleet of allAiFleets) {
      const role = this.fleetRoles.get(fleet.id) ?? 'attack';
      if (role === 'home_guard') homeGuardCount++;
      else if (role === 'defense') defenseCount++;
      else attackCount++;
    }

    // 6. Execute movement & moon raids/captures for idle fleets strictly obeying lane-border rules
    const idleFleets = allAiFleets.filter((f) => !f.movingToSectorId);
    for (const fleet of idleFleets) {
      const role = this.fleetRoles.get(fleet.id) ?? 'attack';
      const secDef = SECTOR_BY_ID[fleet.sectorId];
      if (!secDef) continue;
      const avgHull = fleet.ships.reduce((a, s) => a + s.hullRatio, 0) / Math.max(1, fleet.ships.length);

      // Raid or capture unowned/hostile moons at current world
      const localMoons = getMoonsForSector(fleet.sectorId);
      const targetMoon = localMoons.find((m) => {
        const ms = state.moons?.[m.id];
        return ms && ms.owner !== aiFaction && !ms.capturingFaction && !ms.raidedBy;
      });
      if (targetMoon) {
        const ms = state.moons[targetMoon.id];
        if (ms.owner !== null && ms.owner !== aiFaction && (personality === 'aggressive' || fleet.ships.length < 4)) {
          raidMoon(state, aiFaction, targetMoon.id);
          summary = `Raiding moon ${targetMoon.name}`;
        } else {
          captureMoonOrder(state, aiFaction, targetMoon.id);
          summary = `Capturing moon ${targetMoon.name}`;
        }
        continue;
      }

      // If already orbiting a neutral or enemy planet, STAY FIRM until capture/siege completes!
      // Only retreat if hostile power present puts defeat odds at 80% or worse.
      const curSec = state.sectors[fleet.sectorId];
      const myPow = fleetPower(fleet);
      if (curSec && curSec.owner !== aiFaction) {
        const localDef = localHostilePower(state, aiFaction, fleet.sectorId);
        if (isDefeatOdds80(myPow, localDef)) {
          const safeStep = secDef.neighbors.find((nb) => {
            const check = canMoveFleetAlongLane(state, aiFaction, fleet.sectorId, nb);
            return check.allowed && (nb === homeId || state.sectors[nb]?.owner === aiFaction);
          });
          if (safeStep) {
            moveFleetToSector(state, fleet.id, safeStep);
            summary = `Withdrawing (80%+ defeat odds) to ${SECTOR_BY_ID[safeStep]?.name ?? safeStep}`;
            continue;
          }
        }
        summary = `Capturing ${secDef.name}`;
        continue;
      }

      // On friendly worlds, battered fleets stay docked unless relieved or moving on safe targets
      if (avgHull < 0.35 && fleet.sectorId !== homeId && state.difficulty !== 'easy') {
        const safeStep = secDef.neighbors.find((nb) => {
          const check = canMoveFleetAlongLane(state, aiFaction, fleet.sectorId, nb);
          return check.allowed && (nb === homeId || state.sectors[nb]?.owner === aiFaction);
        });
        if (safeStep) {
          moveFleetToSector(state, fleet.id, safeStep);
          summary = `Pulling fleet back to ${SECTOR_BY_ID[safeStep]?.name ?? safeStep}`;
          continue;
        }
      }

      // Relieve besieged owned neighbor
      if (besiegedOwned) {
        const towardRelief = secDef.neighbors.find((nb) => {
          if (nb === besiegedOwned.id) return canMoveFleetAlongLane(state, aiFaction, fleet.sectorId, nb).allowed;
          return (
            state.sectors[nb]?.owner === aiFaction &&
            SECTOR_BY_ID[nb]?.neighbors.includes(besiegedOwned.id) &&
            canMoveFleetAlongLane(state, aiFaction, fleet.sectorId, nb).allowed
          );
        });
        if (towardRelief) {
          moveFleetToSector(state, fleet.id, towardRelief);
          topTarget = besiegedOwned.name;
          summary = `Contesting capture at ${besiegedOwned.name}`;
          continue;
        }
      }

      // Home guard only stays pinned when owning a single world or facing direct invasion
      if (role === 'home_guard' && !besiegedOwned && ownedSectors.length > 2 && fleet.ships.length < 4) {
        summary = 'Guarding home sector';
        continue;
      }

      const allowedNeighbors = secDef.neighbors
        .map((id) => SECTOR_BY_ID[id])
        .filter((nb): nb is SectorDef => Boolean(nb) && canMoveFleetAlongLane(state, aiFaction, fleet.sectorId, nb.id).allowed);

      if (allowedNeighbors.length === 0) continue;

      const hasAdjacentNeutral = allowedNeighbors.some((nb) => state.sectors[nb.id]?.owner === null);
      // Dispatch rapid expansion detachments (2-3 ships) toward adjacent neutral worlds!
      const minAttackShips = hasAdjacentNeutral && personality === 'aggressive'
        ? 2
        : state.difficulty === 'hard'
        ? personality === 'aggressive' ? 3 : 4
        : state.difficulty === 'normal'
        ? personality === 'aggressive' ? 3 : 5
        : 5;

      if (fleet.ships.length < minAttackShips) {
        const hasHostileNeighbor = secDef.neighbors.some((nb) => {
          const own = state.sectors[nb]?.owner;
          return own !== null && own !== aiFaction;
        });
        if (hasHostileNeighbor) {
          fleet.blockading = true;
          summary = `Blockading lanes from ${secDef.name}`;
        } else {
          summary = `Massing fleet (${fleet.ships.length}/${minAttackShips})`;
        }
        continue;
      }

      const scored = allowedNeighbors
        .map((nb) => {
          let score = this.scoreSectorTarget(state, aiFaction, nb, fleet.sectorId, personality);
          const nbState = state.sectors[nb.id];
          // Only avoid targets with >= 80% defeat odds (enemy power >= 4x ours)
          if (nbState?.exploredBy?.[aiFaction] && nbState.owner !== aiFaction) {
            const defPow = localHostilePower(state, aiFaction, nb.id);
            if (isDefeatOdds80(myPow, defPow) && state.difficulty !== 'easy') {
              score -= 180;
            }
          }
          // Cut supply lines by favoring exposed border worlds with moons
          if (nbState?.owner !== null && nbState?.owner !== aiFaction && getMoonsForSector(nb.id).length > 0) {
            score += 18;
          }
          // Extra drive to grab untouched neutral worlds rapidly
          if (nbState?.owner === null) {
            score += personality === 'aggressive' ? 28 : 14;
          }
          return { nb, score };
        })
        .sort((a, b) => b.score - a.score);

      const best = scored[0];
      if (best && best.score > -18) {
        moveFleetToSector(state, fleet.id, best.nb.id);
        topTarget = best.nb.name;
        summary =
          state.sectors[best.nb.id]?.owner === null
            ? `Expanding to ${best.nb.name}`
            : state.sectors[best.nb.id]?.owner !== aiFaction
            ? `Assaulting ${best.nb.name}`
            : `Repositioning to ${best.nb.name}`;
      }
    }

    this.debugInfo = {
      personality,
      difficulty: state.difficulty,
      summary,
      homeGuardCount,
      defenseCount,
      attackCount,
      topTarget,
      econPlan,
      lastDecisionSec: Math.round(state.elapsedTime),
    };
  }

  /**
   * Autonomous Bannerlord-style vassal AI for player fleets where `fleet.delegated === true`.
   * Each delegated Admiral acts independently: builds ships into their own fleet up to
   * their command point limit, captures/raids moons, relieves besieged allies, and expands!
   */
  private delegatedTimer = 1.6;

  public updateDelegatedFriendlyFleets(state: CampaignState, dt: number): void {
    if (state.winner || state.pendingBattleSectorId) return;
    this.delegatedTimer -= dt;
    if (this.delegatedTimer > 0) return;
    this.delegatedTimer = 2.2;

    const pf = state.playerFaction;
    const delegatedFleets = state.fleets.filter(
      (f) => f.faction === pf && f.delegated && f.ships.length > 0 && getFleetAdmiralIds(f).length > 0
    );
    if (delegatedFleets.length === 0) return;

    const homeId =
      pf === 'thanaric'
        ? 'thanaric_prime'
        : pf === 'xyntaria'
          ? 'xyntaria_prime'
          : pf === 'dronos'
            ? 'dronos_prime'
            : 'vanati_prime';
    const besiegedOwned =
      GALAXY_SECTORS.find((s) => {
        const sc = state.sectors[s.id];
        return sc?.owner === pf && sc.capturingFaction && sc.capturingFaction !== pf;
      }) ?? null;

    for (const fleet of delegatedFleets) {
      if (fleet.movingToSectorId) continue;
      const sec = state.sectors[fleet.sectorId];
      const secDef = SECTOR_BY_ID[fleet.sectorId];
      if (!sec || !secDef) continue;

      // 1. Autonomous fleet reinforcement strictly within this Admiral's command cap
      const cap = getFleetCommandCap(fleet);
      const used = calculateFleetSupplyUsed(fleet, state.buildQueues[pf]);
      const capRatio = cap > 0 ? used / cap : 0;
      const atCombatPower = capRatio >= 0.7;

      const hasExistingBuilds = state.buildQueues[pf].some(
        (q) => q.kind === 'unit' && q.targetFleetId === fleet.id
      );

      // Only queue new ships while under cap (if already >= 70% power and away from danger,
      // prefer pushing out unless a ship is affordable right now to top up at a shipyard).
      if (
        sec.owner === pf &&
        !sec.isBesieged &&
        (sec.hasBase || sec.structures.includes('orbital_shipyard')) &&
        used < cap &&
        state.buildQueues[pf].filter((q) => q.kind === 'unit' && q.targetFleetId === fleet.id).length < 2 &&
        (!atCombatPower || hasExistingBuilds)
      ) {
        const candidates = Object.values(UNITS).filter((u) => {
          if (u.faction !== pf || u.isStarfighter || u.isCommandShip) return false;
          if (u.shipClass === 'base' || u.shipClass === 'structure') return false;
          if (!isUnitUnlocked(pf, u.id, state.completedResearch[pf] ?? [])) return false;
          const sup = ECONOMY_CONFIG.supplyOverrides[u.id] ?? u.fleetSupply;
          if (used + sup > cap) return false;
          const price = getUnitEffectiveCost(u, countOwnedAndQueuedUnit(state, pf, u.id));
          return (
            state.credits[pf] >= price.credits + 160 &&
            (state.alloys?.[pf] ?? 0) >= price.alloys + 20
          );
        });
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.threatRating - a.threatRating);
          queueUnitBuild(state, pf, candidates[0].id, fleet.sectorId, fleet.id, true);
        }
      }

      // 2. Capture or raid unowned/hostile moons at the current planet (does not leave orbit)
      const targetMoon = getMoonsForSector(fleet.sectorId).find((m) => {
        const ms = state.moons?.[m.id];
        return ms && ms.owner !== pf && !ms.capturingFaction && !ms.raidedBy;
      });
      if (targetMoon) {
        const ms = state.moons[targetMoon.id];
        if (ms.owner !== null && ms.owner !== pf && fleet.ships.length < 4) {
          raidMoon(state, pf, targetMoon.id);
        } else {
          captureMoonOrder(state, pf, targetMoon.id);
        }
        continue;
      }

      // 3. HOLD ORBIT while any ship is actively under construction for this delegated fleet!
      const hasPendingBuilds = state.buildQueues[pf].some(
        (q) => q.kind === 'unit' && q.targetFleetId === fleet.id
      );
      if (hasPendingBuilds) {
        continue;
      }

      const myPow = fleetPower(fleet);

      // 4. FIRM HOLD on neutral or enemy planets! Never leave before capturing/sieging completes,
      // unless hostile power present puts defeat odds at 80% or worse (enemy >= 4x our power).
      if (sec.owner !== pf) {
        const localDef = localHostilePower(state, pf, fleet.sectorId);
        if (isDefeatOdds80(myPow, localDef)) {
          const safeStep = secDef.neighbors.find((nb) => {
            const check = canMoveFleetAlongLane(state, pf, fleet.sectorId, nb);
            return check.allowed && (nb === homeId || state.sectors[nb]?.owner === pf);
          });
          if (safeStep) {
            moveFleetToSector(state, fleet.id, safeStep, undefined, true);
            continue;
          }
        }
        // Hold firm in orbit until the planet is captured / siege is won
        continue;
      }

      // 5. Relieve besieged friendly worlds
      if (besiegedOwned) {
        const toward = secDef.neighbors.find((nb) => {
          if (nb === besiegedOwned.id) return canMoveFleetAlongLane(state, pf, fleet.sectorId, nb).allowed;
          return (
            state.sectors[nb]?.owner === pf &&
            SECTOR_BY_ID[nb]?.neighbors.includes(besiegedOwned.id) &&
            canMoveFleetAlongLane(state, pf, fleet.sectorId, nb).allowed
          );
        });
        if (toward) {
          moveFleetToSector(state, fleet.id, toward, undefined, true);
          continue;
        }
      }

      // 6. Autonomous expansion / assault along valid hyperlanes
      const allowedNeighbors = secDef.neighbors
        .map((id) => SECTOR_BY_ID[id])
        .filter((nb): nb is SectorDef => Boolean(nb) && canMoveFleetAlongLane(state, pf, fleet.sectorId, nb.id).allowed);
      if (allowedNeighbors.length === 0) continue;
      if (fleet.ships.length < 2 && !atCombatPower) continue;

      const nonFriendlyNeighbor = allowedNeighbors.some((nb) => {
        const nbState = state.sectors[nb.id];
        if (!nbState) return false;
        if (nbState.owner !== pf) return true;
        return state.fleets.some(
          (f) => f.faction !== pf && f.sectorId === nb.id && !f.movingToSectorId && f.ships.length > 0
        );
      });

      // When surrounded by friendly worlds, route via BFS directly toward the nearest neutral planet,
      // enemy planet, or hostile fleet (firm commitment to capture & fight).
      if (!nonFriendlyNeighbor) {
        const visited = new Set<string>([fleet.sectorId]);
        const queue: Array<{ id: string; firstStep: string }> = [];
        for (const nb of allowedNeighbors) {
          visited.add(nb.id);
          queue.push({ id: nb.id, firstStep: nb.id });
        }
        let bfsStep: string | null = null;
        while (queue.length > 0) {
          const cur = queue.shift()!;
          const curSec = state.sectors[cur.id];
          const hasHostileHere = state.fleets.some(
            (f) => f.faction !== pf && f.sectorId === cur.id && !f.movingToSectorId && f.ships.length > 0
          );
          if (curSec && (curSec.owner !== pf || hasHostileHere)) {
            bfsStep = cur.firstStep;
            break;
          }
          for (const nextId of SECTOR_BY_ID[cur.id]?.neighbors ?? []) {
            if (visited.has(nextId)) continue;
            if (!canMoveFleetAlongLane(state, pf, cur.id, nextId).allowed) continue;
            visited.add(nextId);
            queue.push({ id: nextId, firstStep: cur.firstStep });
          }
        }
        if (bfsStep) {
          moveFleetToSector(state, fleet.id, bfsStep, undefined, true);
          continue;
        }
      }

      const scored = allowedNeighbors
        .map((nb) => {
          let score = this.scoreSectorTarget(state, pf, nb, fleet.sectorId, 'aggressive');
          const nbState = state.sectors[nb.id];
          const hasHostileFleet = state.fleets.some(
            (f) => f.faction !== pf && f.sectorId === nb.id && !f.movingToSectorId && f.ships.length > 0
          );
          if (nbState?.owner === null) score += 65; // top drive to capture neutral planets
          else if (nbState?.owner !== pf || hasHostileFleet) score += 48; // firm drive to attack enemies
          // Only avoid a target if defeat odds are >= 80% (enemy power >= 4x ours)
          if (nbState?.exploredBy?.[pf] && (nbState.owner !== pf || hasHostileFleet)) {
            const defPow = localHostilePower(state, pf, nb.id);
            if (isDefeatOdds80(myPow, defPow)) {
              score -= 220;
            }
          }
          return { nb, score };
        })
        .sort((a, b) => b.score - a.score);

      const best = scored[0];
      if (best && best.score > -120) {
        moveFleetToSector(state, fleet.id, best.nb.id, undefined, true);
      }
    }
  }
}
