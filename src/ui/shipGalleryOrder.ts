import { resolveUnitTacticalDecal, type TacticalDecalId } from '../data/shipClassDecals';
import type { FactionId, UnitDef } from '../data/types';

export type GalleryFactionFilter = 'all' | FactionId;
export type GalleryClassTier =
  | 'all'
  | 'command'
  | 'capital'
  | 'cruiser'
  | 'frigate'
  | 'corvette'
  | 'strike';

export type ConcreteGalleryClassTier = Exclude<GalleryClassTier, 'all'>;

export const GALLERY_FACTION_ORDER: FactionId[] = [
  'thanaric',
  'xyntaria',
  'vanati',
  'dronos',
];

export const GALLERY_FACTION_META: Record<
  FactionId,
  {
    name: string;
    shortName: string;
    code: string;
    accentHex: string;
    textClass: string;
    borderClass: string;
    activeBtnClass: string;
  }
> = {
  thanaric: {
    name: 'Thanaric Imperial Navy',
    shortName: 'Thanaric',
    code: 'THN',
    accentHex: '#e4b44f',
    textClass: 'text-amber-300',
    borderClass: 'border-[#e4b44f]',
    activeBtnClass: 'bg-red-800 text-amber-100 font-semibold',
  },
  xyntaria: {
    name: 'Xyntaria Federation',
    shortName: 'Xyntaria',
    code: 'XYN',
    accentHex: '#34d399',
    textClass: 'text-emerald-300',
    borderClass: 'border-[#34d399]',
    activeBtnClass: 'bg-emerald-700 text-emerald-50 font-semibold',
  },
  vanati: {
    name: 'Vanati Directorate',
    shortName: 'Vanati',
    code: 'VAN',
    accentHex: '#38bdf8',
    textClass: 'text-sky-300',
    borderClass: 'border-[#38bdf8]',
    activeBtnClass: 'bg-sky-700 text-sky-50 font-semibold',
  },
  dronos: {
    name: 'Dronos Crusaders',
    shortName: 'Dronos',
    code: 'DRN',
    accentHex: '#f97316',
    textClass: 'text-orange-300',
    borderClass: 'border-[#f97316]',
    activeBtnClass: 'bg-orange-600 text-orange-50 font-semibold',
  },
  kurax: {
    name: 'Kurax Horde',
    shortName: 'Kurax',
    code: 'KRX',
    accentHex: '#c084fc',
    textClass: 'text-purple-300',
    borderClass: 'border-[#c084fc]',
    activeBtnClass: 'bg-purple-700 text-purple-50 font-semibold',
  },
};

export interface GalleryClassMeta {
  id: ConcreteGalleryClassTier;
  code: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  decalId: TacticalDecalId;
}

export const GALLERY_CLASS_TIERS: GalleryClassMeta[] = [
  {
    id: 'command',
    code: '01',
    label: 'Command & Starbases',
    shortLabel: 'Command',
    subtitle: 'Admiral flag-rigs and orbital sector fortresses',
    decalId: 'cmd',
  },
  {
    id: 'capital',
    code: '02',
    label: 'Capital Warships',
    shortLabel: 'Capital',
    subtitle: 'Four supreme flagships, dreadnoughts, battleships & fleet carriers per navy',
    decalId: 'dn',
  },
  {
    id: 'cruiser',
    code: '03',
    label: 'Battlecruisers, Escort Carriers & Cruisers',
    shortLabel: 'Cruiser',
    subtitle: 'Heavy battlecruisers, strike carriers, line cruisers, monitors & destroyers',
    decalId: 'crs',
  },
  {
    id: 'frigate',
    code: '04',
    label: 'Frigates & Escorts',
    shortLabel: 'Frigate',
    subtitle: 'Screening, recon, rail-lance & support frigates',
    decalId: 'frg',
  },
  {
    id: 'corvette',
    code: '05',
    label: 'Corvettes & Raiders',
    shortLabel: 'Corvette',
    subtitle: 'High-speed patrol, interceptor & flanker hulls',
    decalId: 'crv',
  },
  {
    id: 'strike',
    code: '06',
    label: 'Strike Craft',
    shortLabel: 'Strike',
    subtitle: 'Carrier-launched bombers, interceptors & fighters',
    decalId: 'ftr',
  },
];

const CLASS_TIER_INDEX: Record<ConcreteGalleryClassTier, number> = {
  command: 0,
  capital: 1,
  cruiser: 2,
  frigate: 3,
  corvette: 4,
  strike: 5,
};

const FACTION_ORDER_INDEX: Record<FactionId, number> = {
  thanaric: 0,
  xyntaria: 1,
  vanati: 2,
  dronos: 3,
  kurax: 4,
};

export function resolveGalleryClassTier(
  unit: Pick<UnitDef, 'id' | 'shipClass' | 'isCommandShip'>,
): ConcreteGalleryClassTier {
  if (
    unit.isCommandShip ||
    unit.id.endsWith('_command_ship') ||
    unit.shipClass === 'base' ||
    unit.shipClass === 'structure'
  ) {
    return 'command';
  }
  if (unit.shipClass === 'capital') return 'capital';
  if (unit.shipClass === 'cruiser') return 'cruiser';
  if (unit.shipClass === 'frigate') return 'frigate';
  if (unit.shipClass === 'corvette') return 'corvette';
  return 'strike';
}

function resolveSubRank(unit: UnitDef): number {
  const decal = resolveUnitTacticalDecal(unit);
  const tier = resolveGalleryClassTier(unit);

  if (tier === 'command') {
    return decal === 'cmd' ? 0 : 1;
  }
  if (tier === 'capital') {
    const order: Record<string, number> = {
      flg: 0,
      dn: 1,
      bb: 2,
      cv: 3,
      cap: 4,
    };
    return order[decal] ?? 5;
  }
  if (tier === 'cruiser') {
    const order: Record<string, number> = {
      bcr: 0,
      bb: 1,
      cv: 2,
      mon: 3,
      dst: 4,
      crs: 5,
      rcn: 6,
    };
    return order[decal] ?? 7;
  }
  if (tier === 'frigate') {
    const order: Record<string, number> = {
      mon: 0,
      frg: 1,
      rcn: 2,
    };
    return order[decal] ?? 3;
  }
  if (tier === 'corvette') {
    return decal === 'crv' ? 0 : 1;
  }
  // Strike craft: Bombers -> Interceptors -> Fighters
  if (unit.shipClass === 'bomber') return 0;
  if (unit.shipClass === 'interceptor') return 1;
  return 2;
}

function compareWithinSameBucket(a: UnitDef, b: UnitDef): number {
  const subDiff = resolveSubRank(a) - resolveSubRank(b);
  if (subDiff !== 0) return subDiff;
  if (b.cost !== a.cost) return b.cost - a.cost;
  const ehpA = a.maxHull + a.maxArmor + a.maxShield;
  const ehpB = b.maxHull + b.maxArmor + b.maxShield;
  if (ehpB !== ehpA) return ehpB - ehpA;
  return a.name.localeCompare(b.name);
}

/**
 * Deterministic comparator ordering all warships purely by:
 *   Class Tier -> Faction Order -> Sub-Class Tactical Role -> Credit Cost -> Total Durability -> Name.
 * Never depends on object insertion order or recently-added ship chronology.
 */
export function compareGalleryUnitsByClassAndFaction(a: UnitDef, b: UnitDef): number {
  const tierDiff =
    CLASS_TIER_INDEX[resolveGalleryClassTier(a)] -
    CLASS_TIER_INDEX[resolveGalleryClassTier(b)];
  if (tierDiff !== 0) return tierDiff;

  const factionDiff =
    FACTION_ORDER_INDEX[a.faction] - FACTION_ORDER_INDEX[b.faction];
  if (factionDiff !== 0) return factionDiff;

  return compareWithinSameBucket(a, b);
}

export interface GalleryClassSection {
  meta: GalleryClassMeta;
  units: UnitDef[];
}

export function matchesGallerySearch(unit: UnitDef, normalizedSearch: string): boolean {
  if (!normalizedSearch) return true;
  const decal = resolveUnitTacticalDecal(unit);
  return (
    unit.name.toLowerCase().includes(normalizedSearch) ||
    unit.role.toLowerCase().includes(normalizedSearch) ||
    unit.shipClass.toLowerCase().includes(normalizedSearch) ||
    decal.toLowerCase().includes(normalizedSearch) ||
    GALLERY_FACTION_META[unit.faction].shortName.toLowerCase().includes(normalizedSearch)
  );
}

export function buildGalleryClassSections(
  allUnits: UnitDef[],
  factionFilter: GalleryFactionFilter,
  classFilter: GalleryClassTier,
  searchQuery: string,
): GalleryClassSection[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = allUnits.filter((u) => {
    if (factionFilter !== 'all' && u.faction !== factionFilter) return false;
    if (classFilter !== 'all' && resolveGalleryClassTier(u) !== classFilter) return false;
    return matchesGallerySearch(u, q);
  });

  const sections: GalleryClassSection[] = [];
  for (const meta of GALLERY_CLASS_TIERS) {
    if (classFilter !== 'all' && meta.id !== classFilter) continue;
    const units = filtered
      .filter((u) => resolveGalleryClassTier(u) === meta.id)
      .sort(compareGalleryUnitsByClassAndFaction);
    if (units.length > 0) {
      sections.push({ meta, units });
    }
  }
  return sections;
}

export function getGalleryClassCounts(
  allUnits: UnitDef[],
  factionFilter: GalleryFactionFilter,
  searchQuery: string,
): Record<GalleryClassTier, number> {
  const q = searchQuery.trim().toLowerCase();
  const counts: Record<GalleryClassTier, number> = {
    all: 0,
    command: 0,
    capital: 0,
    cruiser: 0,
    frigate: 0,
    corvette: 0,
    strike: 0,
  };
  for (const u of allUnits) {
    if (factionFilter !== 'all' && u.faction !== factionFilter) continue;
    if (!matchesGallerySearch(u, q)) continue;
    counts.all++;
    counts[resolveGalleryClassTier(u)]++;
  }
  return counts;
}
