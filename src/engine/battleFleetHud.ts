import type { FactionId, ShipClass } from '../data/types';
import { UNITS } from '../data/units';
import { getAdmiralProfile } from './admirals';

export interface BattleRosterShipInput {
  id: number;
  unitId: string;
  faction: FactionId;
  hull: number;
  maxHull: number;
  selected: boolean;
  isAlliedAi?: boolean;
  dyingTimer: number;
  isCommandShip?: boolean;
  admiralId?: string | null;
  delegatedAdmiralId?: string | null;
}

export interface BattleRosterUnitGroup {
  unitId: string;
  name: string;
  shipClass: ShipClass;
  classRank: number;
  count: number;
  selectedCount: number;
  avgHullPct: number;
  commandShipCount: number;
}

export interface BattleAdmiralInput {
  admiralId: string;
  name: string;
  rankLabel: string;
  accentColor: string;
  commandCap: number;
  usedPoints: number;
  alive: boolean;
  commandShipId?: number;
}

export type ReinforcementFilterMode = 'all' | 'affordable' | 'capital' | 'cruiser' | 'escort';

const SHIP_CLASS_RANK: Record<ShipClass, number> = {
  capital: 0,
  cruiser: 1,
  frigate: 2,
  corvette: 3,
  bomber: 4,
  fighter: 5,
  interceptor: 6,
  base: 7,
  structure: 8,
};

/**
 * Groups active player-controllable battle ships by `unitId`, preserving GalaxyView's
 * class-first sort order (Capitals -> Cruisers -> Frigates -> Corvettes -> Fighters).
 */
export function groupBattleRosterUnits(
  ships: readonly BattleRosterShipInput[],
  playerFaction: FactionId,
  options: { selectedOnly?: boolean; includeFightersWhenUnselected?: boolean } = {},
): BattleRosterUnitGroup[] {
  const { selectedOnly = false, includeFightersWhenUnselected = false } = options;
  const map = new Map<
    string,
    {
      unitId: string;
      name: string;
      shipClass: ShipClass;
      classRank: number;
      count: number;
      selectedCount: number;
      hullSum: number;
      commandShipCount: number;
    }
  >();

  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.faction !== playerFaction || s.isAlliedAi || s.dyingTimer > 0) continue;
    const def = UNITS[s.unitId];
    if (!def || def.shipClass === 'base' || def.shipClass === 'structure') continue;
    if (selectedOnly && !s.selected) continue;
    if (!selectedOnly && !s.selected && def.isStarfighter && !includeFightersWhenUnselected) continue;

    const hullRatio = Math.max(0, Math.min(1, s.hull / Math.max(1, s.maxHull)));
    const existing = map.get(s.unitId);
    if (existing) {
      existing.count += 1;
      if (s.selected) existing.selectedCount += 1;
      existing.hullSum += hullRatio;
      if (s.isCommandShip) existing.commandShipCount += 1;
    } else {
      map.set(s.unitId, {
        unitId: s.unitId,
        name: def.name,
        shipClass: def.shipClass,
        classRank: SHIP_CLASS_RANK[def.shipClass] ?? 9,
        count: 1,
        selectedCount: s.selected ? 1 : 0,
        hullSum: hullRatio,
        commandShipCount: s.isCommandShip ? 1 : 0,
      });
    }
  }

  return Array.from(map.values())
    .map((g) => ({
      unitId: g.unitId,
      name: g.name,
      shipClass: g.shipClass,
      classRank: g.classRank,
      count: g.count,
      selectedCount: g.selectedCount,
      avgHullPct: Math.round((g.hullSum / Math.max(1, g.count)) * 100),
      commandShipCount: g.commandShipCount,
    }))
    .sort((a, b) => a.classRank - b.classRank || b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Orders battle Admirals with highest rankTier first (Main Admiral on far left),
 * breaking ties with alive before fallen, then higher command cap.
 */
export function orderBattleAdmirals<T extends BattleAdmiralInput>(admirals: readonly T[]): T[] {
  return [...admirals].sort((a, b) => {
    const tierA = getAdmiralProfile(a.admiralId)?.rankTier ?? 0;
    const tierB = getAdmiralProfile(b.admiralId)?.rankTier ?? 0;
    if (tierB !== tierA) return tierB - tierA;
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    return b.commandCap - a.commandCap;
  });
}

/**
 * Filters a Skirmish 10-ship reinforcement loadout by class/affordability dropdown option.
 */
export function filterReinforcementDeck(
  unitIds: readonly string[],
  filter: ReinforcementFilterMode,
  credits: number,
): string[] {
  return unitIds.filter((uid) => {
    const def = UNITS[uid];
    if (!def) return false;
    switch (filter) {
      case 'affordable':
        return credits >= def.cost;
      case 'capital':
        return def.shipClass === 'capital';
      case 'cruiser':
        return def.shipClass === 'cruiser';
      case 'escort':
        return def.shipClass === 'frigate' || def.shipClass === 'corvette' || Boolean(def.isStarfighter);
      case 'all':
      default:
        return true;
    }
  });
}

/**
 * Computes which player ship IDs should become selected when clicking a hull thumbnail card
 * in the Battle HUD Fleet Selection dock:
 * - If nothing is selected, or clicking a unitId not currently selected: select all living ships of `unitId`.
 * - If Shift is held: toggle all living ships of `unitId` into or out of the current selection.
 * - If multiple unit types are selected and `unitId` is among them: narrow selection to `unitId`.
 * - If only `unitId` is already selected: expand/ensure all living ships of `unitId` are selected.
 */
export function computeShipIdsForCardClick(
  ships: readonly BattleRosterShipInput[],
  playerFaction: FactionId,
  clickedUnitId: string,
  shiftKey: boolean,
): Set<number> {
  const controllable = ships.filter((s) => {
    if (s.faction !== playerFaction || s.isAlliedAi || s.dyingTimer > 0) return false;
    const def = UNITS[s.unitId];
    return Boolean(def && def.shipClass !== 'base' && def.shipClass !== 'structure');
  });

  const matchingIds = new Set(controllable.filter((s) => s.unitId === clickedUnitId).map((s) => s.id));
  const currentlySelected = controllable.filter((s) => s.selected);
  const currentIds = new Set(currentlySelected.map((s) => s.id));

  if (shiftKey) {
    const allMatchingSelected = matchingIds.size > 0 && Array.from(matchingIds).every((id) => currentIds.has(id));
    const next = new Set(currentIds);
    if (allMatchingSelected) {
      for (const id of matchingIds) next.delete(id);
    } else {
      for (const id of matchingIds) next.add(id);
    }
    return next;
  }

  const selectedOfType = currentlySelected.filter((s) => s.unitId === clickedUnitId);
  const selectedUnitTypes = new Set(currentlySelected.map((s) => s.unitId));

  if (selectedUnitTypes.size > 1 && selectedOfType.length > 0) {
    return new Set(selectedOfType.map((s) => s.id));
  }
  return matchingIds;
}
