import type { CampaignState, FactionId } from '../data/types';
import { PORTRAITS, type PortraitEntry, type PortraitRole } from '../data/portraits';

export interface AdmiralBonus {
  weaponDamageBonus: number;
  shieldBonus: number;
  armorBonus: number;
  fighterSpeedBonus: number;
  sensorBonus: number;
  shipSpeedBonus: number;
  upkeepReduction: number;
}

export interface AdmiralProfile {
  id: string;
  faction: FactionId;
  role: PortraitRole;
  name: string;
  title: string;
  src: string;
  archetype: string;
  bonus: AdmiralBonus;
  perkLabels: string[];
}

const ROLE_ARCHETYPE_LABEL: Record<PortraitRole, string> = {
  command: 'Fleet Tactician',
  gov: 'Aegis Strategist',
  pilot: 'Strike Wing Ace',
  soldier: 'Ironclad Vanguard',
  admin: 'Quartermaster',
};

function buildAdmiralBonus(role: PortraitRole, variantIdx: number): AdmiralBonus {
  // Deterministic subtle variation by portrait index while keeping role identity primary
  const tierBoost = (variantIdx % 3) * 0.015;
  switch (role) {
    case 'command':
      return {
        weaponDamageBonus: Number((0.12 + tierBoost).toFixed(3)),
        shieldBonus: 0.04,
        armorBonus: 0,
        fighterSpeedBonus: 0,
        sensorBonus: 120 + (variantIdx % 4) * 30,
        shipSpeedBonus: 0,
        upkeepReduction: 0,
      };
    case 'gov':
      return {
        weaponDamageBonus: 0.04,
        shieldBonus: Number((0.15 + tierBoost).toFixed(3)),
        armorBonus: 0.06,
        fighterSpeedBonus: 0,
        sensorBonus: 60,
        shipSpeedBonus: 0,
        upkeepReduction: 0,
      };
    case 'pilot':
      return {
        weaponDamageBonus: 0.04,
        shieldBonus: 0,
        armorBonus: 0,
        fighterSpeedBonus: Number((0.16 + tierBoost).toFixed(3)),
        sensorBonus: 80,
        shipSpeedBonus: Number((0.1 + (variantIdx % 2) * 0.02).toFixed(3)),
        upkeepReduction: 0,
      };
    case 'soldier':
      return {
        weaponDamageBonus: 0.06,
        shieldBonus: 0,
        armorBonus: Number((0.16 + tierBoost).toFixed(3)),
        fighterSpeedBonus: 0,
        sensorBonus: 0,
        shipSpeedBonus: 0.04,
        upkeepReduction: 0,
      };
    case 'admin':
      return {
        weaponDamageBonus: 0,
        shieldBonus: 0.08,
        armorBonus: 0.08,
        fighterSpeedBonus: 0,
        sensorBonus: 90,
        shipSpeedBonus: 0,
        upkeepReduction: Number((0.18 + (variantIdx % 3) * 0.03).toFixed(3)),
      };
  }
}

export function formatAdmiralPerkLabels(bonus: AdmiralBonus): string[] {
  const labels: string[] = [];
  if (bonus.weaponDamageBonus > 0) labels.push(`+${Math.round(bonus.weaponDamageBonus * 100)}% Wpn Dmg`);
  if (bonus.shieldBonus > 0) labels.push(`+${Math.round(bonus.shieldBonus * 100)}% Shields`);
  if (bonus.armorBonus > 0) labels.push(`+${Math.round(bonus.armorBonus * 100)}% Armor`);
  if (bonus.fighterSpeedBonus > 0) labels.push(`+${Math.round(bonus.fighterSpeedBonus * 100)}% Fighter Spd`);
  if (bonus.shipSpeedBonus > 0) labels.push(`+${Math.round(bonus.shipSpeedBonus * 100)}% Fleet Spd`);
  if (bonus.sensorBonus > 0) labels.push(`+${Math.round(bonus.sensorBonus)} Sensors`);
  if (bonus.upkeepReduction > 0) labels.push(`-${Math.round(bonus.upkeepReduction * 100)}% Fleet Upkeep`);
  return labels;
}

function toAdmiralProfile(entry: PortraitEntry): AdmiralProfile {
  const parts = entry.id.split('_');
  const idx = Number(parts[parts.length - 1]) || 0;
  const bonus = buildAdmiralBonus(entry.role, idx);
  return {
    id: entry.id,
    faction: entry.faction,
    role: entry.role,
    name: entry.name,
    title: entry.title,
    src: entry.src,
    archetype: ROLE_ARCHETYPE_LABEL[entry.role],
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
  return ADMIRALS.filter((a) => a.faction === faction);
}

export function getDefaultAdmiralId(faction: FactionId, index = 0): string {
  const commands = ADMIRALS.filter((a) => a.faction === faction && a.role === 'command');
  const chosen = commands[index % Math.max(1, commands.length)] ?? ADMIRALS.find((a) => a.faction === faction);
  return chosen ? chosen.id : `${faction}_command_0`;
}

export function assignAdmiralToFleet(
  state: CampaignState,
  fleetId: string,
  admiralId: string | null,
): string | null {
  const fleet = state.fleets.find((f) => f.id === fleetId);
  if (!fleet) return 'Fleet not found.';
  if (admiralId === null) {
    fleet.admiralId = null;
    return null;
  }
  const profile = ADMIRAL_BY_ID[admiralId];
  if (!profile) return 'Officer not found.';
  if (profile.faction !== fleet.faction) return 'Officer belongs to another faction.';

  // Ensure each officer commands at most one active fleet
  for (const f of state.fleets) {
    if (f.faction === fleet.faction && f.admiralId === admiralId && f.id !== fleet.id) {
      f.admiralId = null;
    }
  }
  fleet.admiralId = admiralId;
  return null;
}
