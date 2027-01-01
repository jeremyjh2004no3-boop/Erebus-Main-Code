import type { CampaignState, FactionId, SectorDef, StrategicFleet, StructureDef } from '../data/types';
import { ECONOMY_CONFIG, getUnitEffectiveCost } from '../data/economyConfig';
import { GALAXY_SECTORS, SECTOR_BY_ID } from '../data/galaxy';
import { getMoonsForSector } from '../data/moons';
import { STRUCTURES } from '../data/structures';
import { areTechPrereqsMet, isUnitUnlocked, TECH_TREE } from '../data/techTree';
import { UNITS } from '../data/units';
import {
  buyAlloysWithCredits,
  captureMoonOrder,
  combineFleetsInSector,
  findAvailableAdmiralFleet,
  fortifySectorWithAlloys,
  moveFleetToSector,
  queueMoonUpgrade,
  queueResearch,
  queueStructureBuild,
  queueUnitBuild,
  recruitAdmiral,
  repairFleetWithAlloys,
  toggleFleetBlockade,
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
  calculateFactionStorageCaps,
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

function sectorDefenseAndFleetPower(state: CampaignState, faction: FactionId, sectorId: string): number {
  const sec = state.sectors[sectorId];
  let total = 0;
  for (const f of state.fleets) {
    if (f.faction === faction && f.sectorId === sectorId && !f.movingToSectorId && f.ships.length > 0) {
      total += fleetPower(f);
    }
  }
  if (sec && sec.owner === faction) {
    if (sec.hasBase) total += 120 * Math.max(0.25, sec.baseHpRatio ?? 1);
    total += sec.structures.filter((s) => s === 'defense_station').length * 40;
  }
  return total;
}

function adjacentExploredHostilePower(state: CampaignState, faction: FactionId, sectorId: string): number {
  const secDef = SECTOR_BY_ID[sectorId];
  if (!secDef) return 0;
  let maxPow = 0;
  for (const nb of secDef.neighbors) {
    const nbSec = state.sectors[nb];
    if (!nbSec || !nbSec.exploredBy?.[faction]) continue;
    let nbPow = 0;
    for (const f of state.fleets) {
      if (f.faction !== faction && f.sectorId === nb && !f.movingToSectorId && f.ships.length > 0) {
        nbPow += fleetPower(f);
      }
    }
    if (nbPow > maxPow) maxPow = nbPow;
  }
  return maxPow;
}

function hasRepairDock(state: CampaignState, faction: FactionId, sectorId: string): boolean {
  const sec = state.sectors[sectorId];
  if (!sec || sec.owner !== faction) return false;
  return Boolean(sec.hasBase || sec.structures.includes('orbital_shipyard') || sec.structures.includes('repair_bay'));
}

function sectorHasFrontierUnrest(state: CampaignState, faction: FactionId, sectorId: string): boolean {
  const secDef = SECTOR_BY_ID[sectorId];
  const sec = state.sectors[sectorId];
  if (!secDef || !sec || sec.owner !== faction) return false;
  if (sec.captureProgress > 0) return true;
  const hasFrontierBorder = secDef.neighbors.some((nb) => state.sectors[nb]?.owner !== faction);
  if (!hasFrontierBorder) return false;
  return getMoonsForSector(sectorId).some((m) => {
    const ms = state.moons?.[m.id];
    return ms && ms.owner === faction && ms.unrestTimer > 4;
  });
}

/**
 * Finds the first hyperlane step toward a sector matching `predicate` within `maxHops`,
 * preventing fleets from sprinting across the entire galaxy on blind long-range marches.
 */
function findNextHopBounded(
  state: CampaignState,
  faction: FactionId,
  fromSectorId: string,
  predicate: (sectorId: string) => boolean,
  maxHops = 3,
  ownedOnlyTransit = false
): string | null {
  const startDef = SECTOR_BY_ID[fromSectorId];
  if (!startDef) return null;
  const visited = new Set<string>([fromSectorId]);
  const queue: Array<{ id: string; firstStep: string; dist: number }> = [];

  for (const nb of startDef.neighbors) {
    if (!canMoveFleetAlongLane(state, faction, fromSectorId, nb).allowed) continue;
    if (predicate(nb)) return nb;
    if (maxHops > 1) {
      const nbOwned = state.sectors[nb]?.owner === faction;
      if (!ownedOnlyTransit || nbOwned) {
        visited.add(nb);
        queue.push({ id: nb, firstStep: nb, dist: 1 });
      }
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= maxHops) continue;
    const curDef = SECTOR_BY_ID[cur.id];
    if (!curDef) continue;
    for (const nb of curDef.neighbors) {
      if (visited.has(nb)) continue;
      if (!canMoveFleetAlongLane(state, faction, cur.id, nb).allowed) continue;
      if (predicate(nb)) return cur.firstStep;
      const nbSec = state.sectors[nb];
      const canTraverse = ownedOnlyTransit
        ? nbSec?.owner === faction
        : nbSec?.owner === faction || nbSec?.exploredBy?.[faction];
      if (canTraverse) {
        visited.add(nb);
        queue.push({ id: nb, firstStep: cur.firstStep, dist: cur.dist + 1 });
      }
    }
  }
  return null;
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

    // Border, pocket consolidation & salient overextension evaluation
    const ownedNeighbors = secDef.neighbors.filter((nb) => state.sectors[nb]?.owner === aiFaction).length;
    const enemyNeighbors = secDef.neighbors.filter((nb) => {
      const own = state.sectors[nb]?.owner;
      return own !== null && own !== aiFaction;
    }).length;
    const exposurePenalty = enemyNeighbors * (personality === 'cautious' ? 15 : 7);
    const salientPenalty =
      sec.owner !== aiFaction && ownedNeighbors <= 1 && enemyNeighbors >= 2
        ? personality === 'cautious' ? 38 : 22
        : 0;
    const consolidateBonus = sec.owner !== aiFaction && ownedNeighbors >= 2 ? 16 : 0;

    let ownershipScore = 0;
    if (sec.owner === null) ownershipScore = 32;
    else if (sec.owner !== aiFaction) ownershipScore = personality === 'aggressive' ? 40 : 24;
    else ownershipScore = -50;

    // Urgency if an owned world is being captured or recovering from partial hostile capture
    const reliefBonus =
      sec.owner === aiFaction &&
      ((sec.capturingFaction && sec.capturingFaction !== aiFaction) || sec.captureProgress > 15)
        ? 115
        : 0;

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
    const adjacencyBonus = ownedNeighbors * 9;
    const threatPenalty = enemyThreat * (personality === 'cautious' ? 0.52 : 0.3);

    return (
      incomeScore +
      moonBonus +
      ownershipScore +
      reliefBonus +
      adjacencyBonus +
      consolidateBonus +
      fromMatch -
      exposurePenalty -
      salientPenalty -
      threatPenalty
    );
  }

  public update(state: CampaignState, dt: number, aiFactionArg?: FactionId): void {
    if (state.winner || state.pendingBattleSectorId) return;
    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;

    const personality: 'aggressive' | 'cautious' = state.aiPersonality ?? 'aggressive';
    const baseInterval = state.difficulty === 'hard' ? 1.2 : state.difficulty === 'normal' ? 1.85 : 2.8;
    // Slight deterministic jitter so updates never spike with other timers
    this.decisionTimer = baseInterval + Math.sin(state.elapsedTime * 1.7) * 0.2;

    const aiFaction: FactionId = aiFactionArg ?? (state.playerFaction === 'thanaric' ? 'vanati' : 'thanaric');
    const defaultHomeId =
      aiFaction === 'thanaric'
        ? 'thanaric_prime'
        : aiFaction === 'xyntaria'
          ? 'xyntaria_prime'
          : aiFaction === 'dronos'
            ? 'dronos_prime'
            : 'vanati_prime';

    const ownedSectors = GALAXY_SECTORS.filter((s) => state.sectors[s.id]?.owner === aiFaction);
    const allAiFleets = state.fleets.filter((f) => f.faction === aiFaction && f.ships.length > 0);
    if (ownedSectors.length === 0 && allAiFleets.length === 0) return;

    // Dynamically pick fallback capital if original homeworld was lost so AI never freezes mid-war!
    const capitalDef =
      (state.sectors[defaultHomeId]?.owner === aiFaction ? SECTOR_BY_ID[defaultHomeId] : undefined) ??
      ownedSectors.find((s) => state.sectors[s.id]?.hasBase) ??
      ownedSectors.find((s) => state.sectors[s.id]?.structures.includes('orbital_shipyard')) ??
      [...ownedSectors].sort((a, b) => b.income - a.income)[0];
    const homeId = capitalDef?.id ?? defaultHomeId;
    const home = state.sectors[homeId];

    const income = calculateFactionIncomeBreakdown(state, aiFaction);
    const caps = calculateFactionStorageCaps(state, aiFaction);

    // Balance treasury & alloy reserves cleanly
    if (state.credits[aiFaction] < 240 && (state.alloys?.[aiFaction] ?? 0) >= 240) {
      tradeAlloysForCredits(state, aiFaction, ECONOMY_CONFIG.alloyActions.sellBulkAmount);
    } else if (state.credits[aiFaction] < 180 && (state.alloys?.[aiFaction] ?? 0) >= 120) {
      tradeAlloysForCredits(state, aiFaction, ECONOMY_CONFIG.alloyActions.sellSmallAmount);
    } else if (
      state.credits[aiFaction] > caps.creditCap * 0.85 &&
      (state.alloys?.[aiFaction] ?? 0) < Math.min(180, caps.alloyCap * 0.65)
    ) {
      buyAlloysWithCredits(state, aiFaction);
    }

    const credits = state.credits[aiFaction];
    const alloys = state.alloys?.[aiFaction] ?? 0;
    let econPlan = 'Balanced expansion';

    // Consolidate any splintered idle AI fleets sitting in the same sector
    const idleCountBySector = new Map<string, number>();
    for (const f of allAiFleets) {
      if (!f.movingToSectorId && !f.delegated) {
        idleCountBySector.set(f.sectorId, (idleCountBySector.get(f.sectorId) ?? 0) + 1);
      }
    }
    for (const [secId, cnt] of idleCountBySector.entries()) {
      if (cnt > 1) {
        combineFleetsInSector(state, aiFaction, secId);
      }
    }

    // Emergency fortification & field repair using Alloys when border defenses or hulls take damage
    if (alloys >= ECONOMY_CONFIG.alloyActions.fortifyBaseCost + 35) {
      const damagedBaseSec = ownedSectors.find((s) => {
        const sc = state.sectors[s.id];
        return sc && sc.hasBase && (sc.baseHpRatio ?? 1) < 0.72;
      });
      if (damagedBaseSec) {
        if (!fortifySectorWithAlloys(state, aiFaction, damagedBaseSec.id)) {
          econPlan = `Fortifying base at ${damagedBaseSec.name}`;
        }
      }
    }

    // 1. Structures — develop defense-in-depth, repair docks, economy & intel (up to 2/tick)
    // Prioritize border/high-richness worlds first instead of blindly looping map array order
    const devOrder = [...ownedSectors].sort((a, b) => {
      const aBorder = a.neighbors.some((nb) => {
        const own = state.sectors[nb]?.owner;
        return own !== null && own !== aiFaction;
      });
      const bBorder = b.neighbors.some((nb) => {
        const own = state.sectors[nb]?.owner;
        return own !== null && own !== aiFaction;
      });
      return Number(bBorder) - Number(aBorder) || b.income - a.income;
    });

    let builtStructures = 0;
    for (const secDef of devOrder) {
      if (builtStructures >= 2) break;
      const sec = state.sectors[secDef.id];
      if (!sec || sec.isBesieged) continue;
      if (sec.structures.length >= secDef.buildSlots) continue;
      const queuedHere = state.buildQueues[aiFaction].some((q) => q.kind === 'structure' && q.sectorId === secDef.id);
      if (queuedHere) continue;

      const curCredits = state.credits[aiFaction];
      const curAlloys = state.alloys?.[aiFaction] ?? 0;
      const ownedNbCount = secDef.neighbors.filter((nb) => state.sectors[nb]?.owner === aiFaction).length;
      const isBorder = secDef.neighbors.some((nb) => {
        const own = state.sectors[nb]?.owner;
        return own !== null && own !== aiFaction;
      });

      const tryBuild = (stId: StructureDef['id'], label: string): boolean => {
        const def = STRUCTURES[stId];
        if (!def || curCredits < def.cost || curAlloys < def.alloyCost) return false;
        if (!queueStructureBuild(state, aiFaction, stId, secDef.id)) {
          econPlan = `${label} at ${secDef.name}`;
          builtStructures++;
          return true;
        }
        return false;
      };

      if (isBorder && !sec.structures.includes('defense_station') && tryBuild('defense_station', 'Defense Station')) {
        continue;
      }
      if (!sec.structures.includes('mining_station') && tryBuild('mining_station', 'Mining Station')) {
        continue;
      }
      if (
        isBorder &&
        sec.structures.includes('defense_station') &&
        !sec.structures.includes('shield_generator') &&
        tryBuild('shield_generator', 'Aegis Shield')
      ) {
        continue;
      }
      if (
        !sec.structures.includes('orbital_shipyard') &&
        secDef.richness !== 'low' &&
        tryBuild('orbital_shipyard', 'Orbital Shipyard')
      ) {
        continue;
      }
      if (
        isBorder &&
        (sec.hasBase || sec.structures.includes('orbital_shipyard')) &&
        !sec.structures.includes('repair_bay') &&
        tryBuild('repair_bay', 'Repair Dock')
      ) {
        continue;
      }
      if (
        !sec.structures.includes('military_academy') &&
        secDef.richness !== 'low' &&
        tryBuild('military_academy', 'Military Academy')
      ) {
        continue;
      }
      if (
        !isBorder &&
        ownedNbCount >= 2 &&
        !sec.structures.includes('trade_hub') &&
        tryBuild('trade_hub', 'Trade Relay')
      ) {
        continue;
      }
      if (
        !isBorder &&
        !sec.structures.includes('research_lab') &&
        tryBuild('research_lab', 'Research Nexus')
      ) {
        continue;
      }
      if (
        (curCredits > caps.creditCap * 0.72 || curAlloys > caps.alloyCap * 0.72) &&
        !sec.structures.includes('storage_vault') &&
        tryBuild('storage_vault', 'Supply Vault')
      ) {
        continue;
      }
      if (!sec.structures.includes('sensor_array') && tryBuild('sensor_array', 'Sensors')) {
        continue;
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

    // 3. Moon upgrades (5 levels) when surplus allows (favor interior / stable moons)
    if (credits >= ECONOMY_CONFIG.moons.upgradeCreditCost + 120 && alloys >= ECONOMY_CONFIG.moons.upgradeAlloyCost + 25) {
      for (const secDef of ownedSectors) {
        if (state.sectors[secDef.id]?.isBesieged) continue;
        const mDef = getMoonsForSector(secDef.id).find((m) => {
          const ms = state.moons?.[m.id];
          const lv = ms?.level ?? (ms?.upgraded ? ECONOMY_CONFIG.moons.maxUpgradeLevel : 0);
          return ms && ms.owner === aiFaction && lv < ECONOMY_CONFIG.moons.maxUpgradeLevel && ms.unrestTimer <= 0;
        });
        if (mDef) {
          queueMoonUpgrade(state, aiFaction, mDef.id);
          econPlan = `Upgrading moon ${mDef.name}`;
          break;
        }
      }
    }

    // 4. Recruit Admirals & build ships strictly obeying per-Admiral command limits across safe shipyards
    const cap = calculateFactionFleetCap(state, aiFaction);
    const used = calculateFactionFleetSupply(state, aiFaction);
    const reserveCredits = personality === 'cautious' ? 280 : 140;
    const canSustainUpkeep = income.netCredits > (personality === 'cautious' ? 2.5 : 0.8) || credits > reserveCredits + 220;

    const shipyardSectors = ownedSectors.filter((s) => {
      const sc = state.sectors[s.id];
      return sc && !sc.isBesieged && (sc.hasBase || sc.structures.includes('orbital_shipyard'));
    });
    const forwardShipyard = shipyardSectors.find((s) => s.id !== homeId);
    const buildHome =
      forwardShipyard && Math.random() < 0.55
        ? forwardShipyard.id
        : home && !home.isBesieged
          ? homeId
          : forwardShipyard?.id ?? homeId;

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

    const buildTargets = [buildHome, ...shipyardSectors.map((s) => s.id).filter((id) => id !== buildHome)].slice(0, 2);
    for (const yardId of buildTargets) {
      if (!canSustainUpkeep || state.sectors[yardId]?.isBesieged) continue;
      if (state.buildQueues[aiFaction].filter((q) => q.kind === 'unit').length >= 4) break;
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
        const { fleet: host } = findAvailableAdmiralFleet(state, aiFaction, yardId, sup);
        return (
          Boolean(host) &&
          state.credits[aiFaction] >= price.credits &&
          (state.alloys?.[aiFaction] ?? 0) >= price.alloys
        );
      });
      if (affordable.length > 0) {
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
        queueUnitBuild(state, aiFaction, affordable[0].id, yardId);
        econPlan = `Building ${affordable[0].name}`;
      }
    }

    // 5. Assign fleet roles: Home Guard, Defense, Attack
    const refreshedFleets = state.fleets.filter((f) => f.faction === aiFaction && f.ships.length > 0);
    const liveIds = new Set(refreshedFleets.map((f) => f.id));
    for (const id of this.fleetRoles.keys()) {
      if (!liveIds.has(id)) this.fleetRoles.delete(id);
    }

    let homeGuardCount = 0;
    let defenseCount = 0;
    let attackCount = 0;
    let topTarget: string | null = null;
    let summary = 'Holding territory';

    // Identify any owned sector needing urgent interception or capture recovery
    const besiegedOwned =
      ownedSectors.find((s) => {
        const sc = state.sectors[s.id];
        return sc && ((sc.capturingFaction && sc.capturingFaction !== aiFaction) || sc.captureProgress > 20);
      }) ?? null;

    const sortedByPower = [...refreshedFleets].sort((a, b) => fleetPower(b) - fleetPower(a));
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

    for (const fleet of refreshedFleets) {
      const role = this.fleetRoles.get(fleet.id) ?? 'attack';
      if (role === 'home_guard') homeGuardCount++;
      else if (role === 'defense') defenseCount++;
      else attackCount++;
    }

    // 6. Execute movement, stabilization & moon captures obeying lane-border rules
    const idleFleets = refreshedFleets.filter((f) => !f.movingToSectorId);
    for (const fleet of idleFleets) {
      const role = this.fleetRoles.get(fleet.id) ?? 'attack';
      const secDef = SECTOR_BY_ID[fleet.sectorId];
      if (!secDef) continue;
      const avgHull = fleet.ships.reduce((a, s) => a + s.hullRatio, 0) / Math.max(1, fleet.ships.length);

      // Capture unowned/hostile moons at current world
      const localMoons = getMoonsForSector(fleet.sectorId);
      const targetMoon = localMoons.find((m) => {
        const ms = state.moons?.[m.id];
        return ms && ms.owner !== aiFaction && !ms.capturingFaction;
      });
      if (targetMoon) {
        captureMoonOrder(state, aiFaction, targetMoon.id);
        summary = `Capturing moon ${targetMoon.name}`;
        continue;
      }

      // Emergency field repair if heavily damaged and surplus alloys exist
      if (avgHull < 0.55 && (state.alloys?.[aiFaction] ?? 0) >= ECONOMY_CONFIG.alloyActions.fieldRepairCost + 110) {
        repairFleetWithAlloys(state, fleet.id);
      }

      // If already orbiting a neutral or enemy planet, STAY FIRM until capture/siege completes
      // unless defeat odds are >= 80%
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

      // On friendly worlds, battered fleets repair at nearest dock instead of pushing into battle half-dead
      const repairThreshold = personality === 'cautious' ? 0.68 : 0.52;
      if (avgHull < repairThreshold && state.difficulty !== 'easy') {
        if (hasRepairDock(state, aiFaction, fleet.sectorId)) {
          summary = `Repairing fleet at ${secDef.name}`;
          continue;
        }
        const dockStep = findNextHopBounded(
          state,
          aiFaction,
          fleet.sectorId,
          (id) => hasRepairDock(state, aiFaction, id),
          3,
          true
        );
        if (dockStep) {
          moveFleetToSector(state, fleet.id, dockStep);
          summary = `Pulling battered fleet toward dock (${SECTOR_BY_ID[dockStep]?.name ?? dockStep})`;
          continue;
        }
      }

      // Stabilize newly captured frontier sectors showing unrest or lingering hostile capture progress
      if (curSec && curSec.owner === aiFaction && sectorHasFrontierUnrest(state, aiFaction, fleet.sectorId)) {
        const adjThreat = adjacentExploredHostilePower(state, aiFaction, fleet.sectorId);
        if (!curSec.hasBase && (curSec.captureProgress > 0 || adjThreat >= myPow * 0.65)) {
          toggleFleetBlockade(state, fleet.id, true);
          summary = `Stabilizing frontier at ${secDef.name}`;
          continue;
        }
      }

      // Relieve besieged owned world within 3 hops
      if (besiegedOwned) {
        const towardRelief = findNextHopBounded(
          state,
          aiFaction,
          fleet.sectorId,
          (id) => id === besiegedOwned.id,
          3,
          true
        );
        if (towardRelief) {
          moveFleetToSector(state, fleet.id, towardRelief);
          topTarget = besiegedOwned.name;
          summary = `Contesting capture at ${besiegedOwned.name}`;
          continue;
        }
      }

      // Home guard only stays pinned when owning <= 2 worlds or facing direct invasion
      if (role === 'home_guard' && !besiegedOwned && ownedSectors.length > 2 && fleet.ships.length < 4) {
        summary = 'Guarding capital sector';
        continue;
      }

      const showKuraxWormhole = state.playerFaction === 'kurax' || Boolean(state.sectors.kurax_wormhole?.owner);
      const allowedNeighbors = secDef.neighbors
        .map((id) => SECTOR_BY_ID[id])
        .filter(
          (nb): nb is SectorDef =>
            Boolean(nb) &&
            (!nb.hiddenUnlessDevMode || showKuraxWormhole) &&
            canMoveFleetAlongLane(state, aiFaction, fleet.sectorId, nb.id).allowed
        );

      if (allowedNeighbors.length === 0) continue;

      const hasAdjacentNeutral = allowedNeighbors.some((nb) => state.sectors[nb.id]?.owner === null);
      const minAttackShips =
        hasAdjacentNeutral && personality === 'aggressive'
          ? 2
          : state.difficulty === 'hard'
            ? personality === 'aggressive' ? 3 : 4
            : state.difficulty === 'normal'
              ? personality === 'aggressive' ? 3 : 5
              : 5;

      const adjThreatHere = adjacentExploredHostilePower(state, aiFaction, fleet.sectorId);
      const hasHostileNeighbor = secDef.neighbors.some((nb) => {
        const own = state.sectors[nb]?.owner;
        return own !== null && own !== aiFaction;
      });

      if (fleet.ships.length < minAttackShips || (personality === 'cautious' && adjThreatHere > myPow * 1.45 && !hasAdjacentNeutral)) {
        if (hasHostileNeighbor) {
          toggleFleetBlockade(state, fleet.id, true);
          summary = `Blockading lanes from ${secDef.name}`;
        } else {
          summary = `Massing fleet (${fleet.ships.length}/${minAttackShips})`;
        }
        continue;
      }

      // If interior fleet has no hostile/neutral neighbors and no besieged sectors, move toward nearest unstable/frontier owned sector (<= 3 hops)
      const hasDirectFrontierTarget = allowedNeighbors.some((nb) => {
        const nbSec = state.sectors[nb.id];
        return !nbSec || nbSec.owner !== aiFaction;
      });
      if (!hasDirectFrontierTarget) {
        const towardFrontier = findNextHopBounded(
          state,
          aiFaction,
          fleet.sectorId,
          (id) => {
            const sDef = SECTOR_BY_ID[id];
            const sc = state.sectors[id];
            if (!sDef || !sc) return false;
            if (sc.owner !== aiFaction) return true;
            return (
              sectorHasFrontierUnrest(state, aiFaction, id) ||
              sDef.neighbors.some((n) => state.sectors[n]?.owner !== aiFaction)
            );
          },
          3,
          true
        );
        if (towardFrontier) {
          moveFleetToSector(state, fleet.id, towardFrontier);
          topTarget = SECTOR_BY_ID[towardFrontier]?.name ?? null;
          summary = `Reinforcing border via ${SECTOR_BY_ID[towardFrontier]?.name ?? towardFrontier}`;
          continue;
        }
      }

      const scored = allowedNeighbors
        .map((nb) => {
          let score = this.scoreSectorTarget(state, aiFaction, nb, fleet.sectorId, personality);
          const nbState = state.sectors[nb.id];
          if (nbState?.exploredBy?.[aiFaction] && nbState.owner !== aiFaction) {
            const defPow = localHostilePower(state, aiFaction, nb.id);
            if (isDefeatOdds80(myPow, defPow) && state.difficulty !== 'easy') {
              score -= 180;
            }
          }
          // Prefer stabilizing allied/threatened border worlds over leaving exposed rear
          if (nbState?.owner === aiFaction && sectorHasFrontierUnrest(state, aiFaction, nb.id)) {
            score += 48;
          }
          if (nbState?.owner !== null && nbState?.owner !== aiFaction && getMoonsForSector(nb.id).length > 0) {
            score += 18;
          }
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
              : `Consolidating ${best.nb.name}`;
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
   * Consolidates border stability, repairs damaged hulls, reinforces understrength garrisons,
   * and expands cleanly along nearby connected lanes rather than rushing faraway planets.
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

    // Prioritize friendly worlds actively being captured or with lingering hostile capture progress
    const unstableOwned =
      GALAXY_SECTORS.find((s) => {
        const sc = state.sectors[s.id];
        return sc?.owner === pf && ((sc.capturingFaction && sc.capturingFaction !== pf) || sc.captureProgress > 15);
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

      const queuedForFleet = state.buildQueues[pf].filter(
        (q) => q.kind === 'unit' && q.targetFleetId === fleet.id
      );

      if (
        sec.owner === pf &&
        !sec.isBesieged &&
        (sec.hasBase || sec.structures.includes('orbital_shipyard')) &&
        used < cap &&
        queuedForFleet.length < 2 &&
        (!atCombatPower || queuedForFleet.length > 0)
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

      // 2. Capture unowned/hostile moons at the current planet (does not leave orbit)
      const targetMoon = getMoonsForSector(fleet.sectorId).find((m) => {
        const ms = state.moons?.[m.id];
        return ms && ms.owner !== pf && !ms.capturingFaction;
      });
      if (targetMoon) {
        captureMoonOrder(state, pf, targetMoon.id);
        continue;
      }

      // 3. HOLD ORBIT while any ship is actively under construction at this planet for this delegated fleet
      const hasPendingBuilds = state.buildQueues[pf].some(
        (q) => q.kind === 'unit' && q.targetFleetId === fleet.id && q.sectorId === fleet.sectorId
      );
      if (hasPendingBuilds) {
        continue;
      }

      const myPow = fleetPower(fleet);
      const avgHull = fleet.ships.reduce((a, s) => a + s.hullRatio, 0) / Math.max(1, fleet.ships.length);

      // 4. FIRM HOLD on neutral or enemy planets until capture/siege completes
      // (unless hostile power puts defeat odds >= 80%).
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
        continue;
      }

      // 5. Consolidate hull integrity before new campaigns: repair at dock or fall back up to 3 hops
      if (avgHull < 0.62) {
        if (hasRepairDock(state, pf, fleet.sectorId)) {
          continue;
        }
        const dockStep = findNextHopBounded(
          state,
          pf,
          fleet.sectorId,
          (id) => hasRepairDock(state, pf, id),
          3,
          true
        );
        if (dockStep) {
          moveFleetToSector(state, fleet.id, dockStep, undefined, true);
          continue;
        }
      }

      // 6. Stabilize current frontier planet first if it is newly flipped with moon unrest,
      // partial hostile capture progress, or strong adjacent hostile stacks
      const adjEnemyPowHere = adjacentExploredHostilePower(state, pf, fleet.sectorId);
      const isFrontierHere = secDef.neighbors.some((nb) => {
        const own = state.sectors[nb]?.owner;
        return own !== null && own !== pf;
      });
      if (
        sectorHasFrontierUnrest(state, pf, fleet.sectorId) &&
        !sec.hasBase &&
        (sec.captureProgress > 0 || !sec.structures.includes('defense_station') || adjEnemyPowHere >= myPow * 0.65)
      ) {
        toggleFleetBlockade(state, fleet.id, true, true);
        continue;
      }
      if (isFrontierHere && !sec.hasBase && !sec.structures.includes('defense_station') && adjEnemyPowHere > myPow * 1.25) {
        toggleFleetBlockade(state, fleet.id, true, true);
        continue;
      }

      // 7. Relieve besieged / destabilized owned worlds within 3 hops
      if (unstableOwned && unstableOwned.id !== fleet.sectorId) {
        const towardRelief = findNextHopBounded(
          state,
          pf,
          fleet.sectorId,
          (id) => id === unstableOwned.id,
          3,
          true
        );
        if (towardRelief) {
          moveFleetToSector(state, fleet.id, towardRelief, undefined, true);
          continue;
        }
      }

      // 8. Stabilize adjacent friendly border worlds with unrest or threatened unfortified borders
      const adjacentNeed = secDef.neighbors
        .map((id) => SECTOR_BY_ID[id])
        .filter((nb): nb is SectorDef => {
          if (!nb) return false;
          const nbSec = state.sectors[nb.id];
          if (!nbSec || nbSec.owner !== pf) return false;
          if (!canMoveFleetAlongLane(state, pf, fleet.sectorId, nb.id).allowed) return false;
          const localDef = sectorDefenseAndFleetPower(state, pf, nb.id);
          const adjThreat = adjacentExploredHostilePower(state, pf, nb.id);
          return sectorHasFrontierUnrest(state, pf, nb.id) || (adjThreat > localDef * 1.15 && localDef < myPow * 1.4);
        })
        .sort((a, b) => (state.sectors[b.id]?.captureProgress ?? 0) - (state.sectors[a.id]?.captureProgress ?? 0));
      if (adjacentNeed.length > 0 && !isFrontierHere) {
        moveFleetToSector(state, fleet.id, adjacentNeed[0].id, undefined, true);
        continue;
      }

      // 9. Autonomous consolidation & nearby expansion along valid hyperlanes (never rush faraway planets)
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

      // When in safe interior territory, step toward the nearest threatened border or close frontier (max 3 hops)
      // instead of running blind 8-hop sprints across the map.
      if (!nonFriendlyNeighbor) {
        const borderOrTargetStep =
          findNextHopBounded(
            state,
            pf,
            fleet.sectorId,
            (id) => {
              const sc = state.sectors[id];
              const sDef = SECTOR_BY_ID[id];
              if (!sc || !sDef) return false;
              if (sc.owner !== pf) return true;
              const adjThreat = adjacentExploredHostilePower(state, pf, id);
              const localDef = sectorDefenseAndFleetPower(state, pf, id);
              return sectorHasFrontierUnrest(state, pf, id) || adjThreat > localDef;
            },
            3,
            false
          ) ??
          findNextHopBounded(
            state,
            pf,
            fleet.sectorId,
            (id) => {
              const sDef = SECTOR_BY_ID[id];
              return Boolean(
                sDef &&
                  state.sectors[id]?.owner === pf &&
                  sDef.neighbors.some((n) => state.sectors[n]?.owner !== pf)
              );
            },
            4,
            true
          );

        if (borderOrTargetStep) {
          moveFleetToSector(state, fleet.id, borderOrTargetStep, undefined, true);
        }
        continue;
      }

      const scored = allowedNeighbors
        .map((nb) => {
          let score = this.scoreSectorTarget(state, pf, nb, fleet.sectorId, 'cautious');
          const nbState = state.sectors[nb.id];
          const hasHostileFleet = state.fleets.some(
            (f) => f.faction !== pf && f.sectorId === nb.id && !f.movingToSectorId && f.ships.length > 0
          );
          if (nbState?.owner === null) score += 52;
          else if (nbState?.owner !== pf || hasHostileFleet) score += 34;

          // Strong preference for consolidating pockets instead of poking thin deep salients
          const nbOwnedNbs = nb.neighbors.filter((n) => state.sectors[n]?.owner === pf).length;
          const nbEnemyNbs = nb.neighbors.filter((n) => {
            const o = state.sectors[n]?.owner;
            return o !== null && o !== pf;
          }).length;
          if (nbState?.owner !== pf && nbOwnedNbs >= 2) score += 28;
          if (nbState?.owner !== pf && nbOwnedNbs <= 1 && nbEnemyNbs >= 2) score -= 35;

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
      if (best && best.score > -65) {
        moveFleetToSector(state, fleet.id, best.nb.id, undefined, true);
      } else if (isFrontierHere) {
        toggleFleetBlockade(state, fleet.id, true, true);
      }
    }
  }
}
