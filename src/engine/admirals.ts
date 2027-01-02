import type { CampaignState, FactionId, StrategicFleet } from '../data/types';
import { ALL_FACTION_IDS, FACTION_IDS } from '../data/factions';
import { PORTRAITS, type PortraitEntry, type PortraitRole } from '../data/portraits';
import { TECH_TREE } from '../data/techTree';

export interface AdmiralBonus {
  weaponDamageBonus: number;
  shieldBonus: number;
  armorBonus: number;
  fighterSpeedBonus: number;
  sensorBonus: number;
  shipSpeedBonus: number;
  upkeepReduction: number;
}

export interface AdmiralRankSpec {
  role: PortraitRole;
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  shortLabel: string;
  hireCost: number;
  maxCommandPoints: number;
  moraleBonus: number;
  accentColor: string;
  borderClass: string;
  textClass: string;
  defaultUnlocked: boolean;
  description: string;
}

/**
 * 5-tier Total War-style Admiral hierarchy unlocked via Tech Tree:
 * Soldiers (default) -> Pilots -> Admins -> Military Command -> Councils.
 */
export const MAX_ADMIRALS_PER_FLEET = 5;

export const ADMIRAL_HIERARCHY_ORDER: PortraitRole[] = [
  'soldier',
  'pilot',
  'admin',
  'command',
  'gov',
];

export const ADMIRAL_HIERARCHY: Record<PortraitRole, AdmiralRankSpec> = {
  soldier: {
    role: 'soldier',
    tier: 1,
    label: 'Soldiers',
    shortLabel: 'Infantry',
    hireCost: 140,
    maxCommandPoints: 16,
    moraleBonus: 4,
    accentColor: '#94a3b8',
    borderClass: 'border-slate-400',
    textClass: 'text-slate-300',
    defaultUnlocked: true,
    description: 'Frontline infantry officers. Low command limit and modest bonuses; available immediately.',
  },
  pilot: {
    role: 'pilot',
    tier: 2,
    label: 'Pilots',
    shortLabel: 'Flight Corps',
    hireCost: 260,
    maxCommandPoints: 24,
    moraleBonus: 7,
    accentColor: '#38bdf8',
    borderClass: 'border-sky-400',
    textClass: 'text-sky-300',
    defaultUnlocked: false,
    description: 'Veteran strike-wing aces expanding fleet capacity, speed, and fighter coordination.',
  },
  admin: {
    role: 'admin',
    tier: 3,
    label: 'Admins',
    shortLabel: 'Admin',
    hireCost: 420,
    maxCommandPoints: 34,
    moraleBonus: 10,
    accentColor: '#34d399',
    borderClass: 'border-emerald-400',
    textClass: 'text-emerald-300',
    defaultUnlocked: false,
    description: 'Sector administrators bringing larger command limits, shield resilience, and lower upkeep.',
  },
  command: {
    role: 'command',
    tier: 4,
    label: 'Military Command',
    shortLabel: 'Command',
    hireCost: 650,
    maxCommandPoints: 46,
    moraleBonus: 14,
    accentColor: '#fbbf24',
    borderClass: 'border-amber-400',
    textClass: 'text-amber-300',
    defaultUnlocked: false,
    description: 'Career fleet tacticians with major firepower, armor, sensor, and command point bonuses.',
  },
  gov: {
    role: 'gov',
    tier: 5,
    label: 'Councils',
    shortLabel: 'Council',
    hireCost: 960,
    maxCommandPoints: 64,
    moraleBonus: 20,
    accentColor: '#c084fc',
    borderClass: 'border-purple-400',
    textClass: 'text-purple-300',
    defaultUnlocked: false,
    description: 'Supreme faction councilors granting massive fleet capacity, morale aura, and elite bonuses.',
  },
};

export interface AdmiralProfile {
  id: string;
  faction: FactionId;
  role: PortraitRole;
  rankTier: 1 | 2 | 3 | 4 | 5;
  rankLabel: string;
  name: string;
  title: string;
  src: string;
  archetype: string;
  hireCost: number;
  maxCommandPoints: number;
  moraleBonus: number;
  accentColor: string;
  bonus: AdmiralBonus;
  perkLabels: string[];
}

const ROLE_ARCHETYPE_LABEL: Record<PortraitRole, string> = {
  soldier: 'Infantry Vanguard',
  pilot: 'Strike Wing Ace',
  admin: 'Fleet Quartermaster',
  command: 'Naval Tactician',
  gov: 'High Councilor',
};

export function getCommandShipUnitId(faction: FactionId): string {
  if (faction === 'thanaric') return 'thanaric_command_ship';
  if (faction === 'xyntaria') return 'xyntaria_command_ship';
  if (faction === 'dronos') return 'dronos_command_ship';
  if (faction === 'kurax') return 'kurax_command_ship';
  return 'vanati_command_ship';
}

function buildAdmiralBonus(role: PortraitRole, variantIdx: number): AdmiralBonus {
  const tierBoost = (variantIdx % 3) * 0.01;
  switch (role) {
    case 'soldier':
      return {
        weaponDamageBonus: 0.03,
        shieldBonus: 0,
        armorBonus: Number((0.05 + tierBoost).toFixed(3)),
        fighterSpeedBonus: 0,
        sensorBonus: 0,
        shipSpeedBonus: 0.02,
        upkeepReduction: 0,
      };
    case 'pilot':
      return {
        weaponDamageBonus: 0.05,
        shieldBonus: 0.02,
        armorBonus: 0,
        fighterSpeedBonus: Number((0.12 + tierBoost).toFixed(3)),
        sensorBonus: 50 + (variantIdx % 3) * 15,
        shipSpeedBonus: Number((0.06 + (variantIdx % 2) * 0.02).toFixed(3)),
        upkeepReduction: 0,
      };
    case 'admin':
      return {
        weaponDamageBonus: 0.04,
        shieldBonus: Number((0.07 + tierBoost).toFixed(3)),
        armorBonus: 0.07,
        fighterSpeedBonus: 0,
        sensorBonus: 70,
        shipSpeedBonus: 0.02,
        upkeepReduction: Number((0.12 + (variantIdx % 3) * 0.02).toFixed(3)),
      };
    case 'command':
      return {
        weaponDamageBonus: Number((0.12 + tierBoost).toFixed(3)),
        shieldBonus: 0.07,
        armorBonus: 0.06,
        fighterSpeedBonus: 0.04,
        sensorBonus: 110 + (variantIdx % 4) * 20,
        shipSpeedBonus: 0.04,
        upkeepReduction: 0.04,
      };
    case 'gov':
      return {
        weaponDamageBonus: Number((0.14 + tierBoost).toFixed(3)),
        shieldBonus: Number((0.15 + tierBoost).toFixed(3)),
        armorBonus: 0.1,
        fighterSpeedBonus: 0.08,
        sensorBonus: 130,
        shipSpeedBonus: 0.06,
        upkeepReduction: Number((0.1 + (variantIdx % 3) * 0.02).toFixed(3)),
      };
  }
}

export function formatAdmiralPerkLabels(bonus: AdmiralBonus): string[] {
  const labels: string[] = [];
  if (bonus.weaponDamageBonus > 0) labels.push(`+${Math.round(bonus.weaponDamageBonus * 100)}% Wpn`);
  if (bonus.shieldBonus > 0) labels.push(`+${Math.round(bonus.shieldBonus * 100)}% Shd`);
  if (bonus.armorBonus > 0) labels.push(`+${Math.round(bonus.armorBonus * 100)}% Arm`);
  if (bonus.fighterSpeedBonus > 0) labels.push(`+${Math.round(bonus.fighterSpeedBonus * 100)}% Wing`);
  if (bonus.shipSpeedBonus > 0) labels.push(`+${Math.round(bonus.shipSpeedBonus * 100)}% Spd`);
  if (bonus.sensorBonus > 0) labels.push(`+${Math.round(bonus.sensorBonus)} Sens`);
  if (bonus.upkeepReduction > 0) labels.push(`-${Math.round(bonus.upkeepReduction * 100)}% Upkp`);
  return labels;
}

function toAdmiralProfile(entry: PortraitEntry): AdmiralProfile {
  const parts = entry.id.split('_');
  const idx = Number(parts[parts.length - 1]) || 0;
  const spec = ADMIRAL_HIERARCHY[entry.role];
  const bonus = buildAdmiralBonus(entry.role, idx);
  return {
    id: entry.id,
    faction: entry.faction,
    role: entry.role,
    rankTier: spec.tier,
    rankLabel: spec.label,
    name: entry.name,
    title: entry.title,
    src: entry.src,
    archetype: ROLE_ARCHETYPE_LABEL[entry.role],
    hireCost: spec.hireCost,
    maxCommandPoints: spec.maxCommandPoints,
    moraleBonus: spec.moraleBonus,
    accentColor: spec.accentColor,
    bonus,
    perkLabels: formatAdmiralPerkLabels(bonus),
  };
}

export const ADMIRALS: AdmiralProfile[] = PORTRAITS.map(toAdmiralProfile);
export const ADMIRAL_BY_ID: Record<string, AdmiralProfile> = Object.fromEntries(ADMIRALS.map((a) => [a.id, a]));

export function getAdmiralProfile(admiralId: string | null | undefined): AdmiralProfile | null {
  if (!admiralId) return null;
  return ADMIRAL_BY_ID[admiralId] ?? null;
}

export function getFactionAdmirals(faction: FactionId): AdmiralProfile[] {
  return ADMIRALS
    .filter((a) => a.faction === faction)
    .sort((a, b) => a.rankTier - b.rankTier || a.name.localeCompare(b.name));
}

export function getVisibleFactionsForDirectory(devModeEnabled: boolean): FactionId[] {
  return devModeEnabled ? [...ALL_FACTION_IDS] : [...FACTION_IDS];
}

export function getVisibleAdmiralsForDirectory(devModeEnabled: boolean): AdmiralProfile[] {
  if (devModeEnabled) return ADMIRALS;
  return ADMIRALS.filter((a) => a.faction !== 'kurax');
}

/**
 * Default starter Admiral for new campaigns — starts at Rank 1 (Soldiers).
 */
export function getDefaultAdmiralId(faction: FactionId, index = 0): string {
  const soldiers = ADMIRALS.filter((a) => a.faction === faction && a.role === 'soldier');
  const chosen = soldiers[index % Math.max(1, soldiers.length)] ?? ADMIRALS.find((a) => a.faction === faction);
  return chosen ? chosen.id : `${faction}_soldier_0`;
}

export function getAdmiralUnlockTech(faction: FactionId, role: PortraitRole) {
  if (ADMIRAL_HIERARCHY[role].defaultUnlocked) return null;
  return TECH_TREE[faction].find((n) => n.unlocksAdmiralRole === role) ?? null;
}

export function isAdmiralRoleUnlocked(
  faction: FactionId,
  role: PortraitRole,
  completedResearch: readonly string[],
): boolean {
  if (ADMIRAL_HIERARCHY[role].defaultUnlocked) return true;
  const tech = getAdmiralUnlockTech(faction, role);
  if (!tech) return false;
  return completedResearch.includes(tech.id);
}

/**
 * Returns normalized list of all Admiral IDs assigned to a fleet (supports legacy `admiralId`).
 */
export function getFleetAdmiralIds(fleet: Pick<StrategicFleet, 'admiralId' | 'admiralIds'>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(fleet.admiralIds)) {
    for (const id of fleet.admiralIds) {
      if (id && !seen.has(id) && ADMIRAL_BY_ID[id]) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  if (fleet.admiralId && !seen.has(fleet.admiralId) && ADMIRAL_BY_ID[fleet.admiralId]) {
    out.push(fleet.admiralId);
  }
  return out;
}

export function syncFleetAdmiralFields(fleet: StrategicFleet, ids: string[]): void {
  const unique = Array.from(new Set(ids.filter((id) => Boolean(ADMIRAL_BY_ID[id]))));
  fleet.admiralIds = unique;
  fleet.admiralId = unique[0] ?? null;
}

export function getFleetCommandCap(fleet: Pick<StrategicFleet, 'admiralId' | 'admiralIds'>): number {
  let cap = 0;
  for (const id of getFleetAdmiralIds(fleet)) {
    cap += ADMIRAL_BY_ID[id]?.maxCommandPoints ?? 0;
  }
  return cap;
}

export function combineAdmiralBonuses(profiles: readonly AdmiralProfile[]): AdmiralBonus {
  const sum: AdmiralBonus = {
    weaponDamageBonus: 0,
    shieldBonus: 0,
    armorBonus: 0,
    fighterSpeedBonus: 0,
    sensorBonus: 0,
    shipSpeedBonus: 0,
    upkeepReduction: 0,
  };
  for (const p of profiles) {
    sum.weaponDamageBonus += p.bonus.weaponDamageBonus;
    sum.shieldBonus += p.bonus.shieldBonus;
    sum.armorBonus += p.bonus.armorBonus;
    sum.fighterSpeedBonus += p.bonus.fighterSpeedBonus;
    sum.sensorBonus += p.bonus.sensorBonus;
    sum.shipSpeedBonus += p.bonus.shipSpeedBonus;
    sum.upkeepReduction += p.bonus.upkeepReduction;
  }
  return {
    weaponDamageBonus: Number(Math.min(0.45, sum.weaponDamageBonus).toFixed(3)),
    shieldBonus: Number(Math.min(0.45, sum.shieldBonus).toFixed(3)),
    armorBonus: Number(Math.min(0.45, sum.armorBonus).toFixed(3)),
    fighterSpeedBonus: Number(Math.min(0.45, sum.fighterSpeedBonus).toFixed(3)),
    sensorBonus: Math.round(Math.min(420, sum.sensorBonus)),
    shipSpeedBonus: Number(Math.min(0.35, sum.shipSpeedBonus).toFixed(3)),
    upkeepReduction: Number(Math.min(0.45, sum.upkeepReduction).toFixed(3)),
  };
}

/**
 * Reassigns an officer directly to a fleet (used when managing existing hired Admirals).
 */
export function assignAdmiralToFleet(
  state: CampaignState,
  fleetId: string,
  admiralId: string | null,
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (fleet.delegated) {
    return 'Fleet is on Autonomous AI. Deactivate Auto AI before changing its Admiral.';
  }
  if (admiralId === null) {
    syncFleetAdmiralFields(fleet, []);
    return null;
  }
  const profile = getAdmiralProfile(admiralId);
  if (!profile) return 'Officer not found.';
  if (profile.faction !== fleet.faction) return 'Officer belongs to another faction.';

  const delegatedSource = state.fleets.find(
    (f) => f.faction === fleet.faction && f.id !== fleet.id && f.delegated && getFleetAdmiralIds(f).includes(admiralId)
  );
  if (delegatedSource) {
    return 'Admiral is commanding an Autonomous AI fleet. Deactivate Auto AI on that fleet first.';
  }

  for (const f of state.fleets) {
    if (f.faction === fleet.faction && f.id !== fleet.id) {
      const next = getFleetAdmiralIds(f).filter((id) => id !== admiralId);
      if (next.length !== getFleetAdmiralIds(f).length) {
        syncFleetAdmiralFields(f, next);
      }
    }
  }
  syncFleetAdmiralFields(fleet, [admiralId]);
  if (state.hiredAdmirals && !state.hiredAdmirals[fleet.faction].includes(admiralId)) {
    state.hiredAdmirals[fleet.faction].push(admiralId);
  }
  return null;
}
