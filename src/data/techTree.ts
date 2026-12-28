import type { FactionId, TechNodeDef } from './types';
import { TECH_TREE_EXPANSION } from './techTreeExpansion';

/**
 * Starter ships unlocked at game start (Tier 0 — no research needed).
 * Cruisers, heavy destroyers, carriers, dreadnoughts, and advanced wings are
 * LOCKED behind the multi-tier faction Tech Tree below.
 */
export const STARTER_UNLOCKED_UNITS: Record<FactionId, readonly string[]> = {
  thanaric: ['sentinel', 'stalker', 'lancer', 'vindicator', 'piercer'],
  vanati: ['wasp', 'hornet', 'ghost', 'lynx'],
  xyntaria: ['talon', 'lightning', 'swift', 'sentry', 'watcher', 'concrete'],
};

export const TECH_TREE: Record<FactionId, TechNodeDef[]> = {
  thanaric: [
    // TIER 1
    {
      id: 'th_cruiser_doctrine',
      faction: 'thanaric',
      name: 'Line Cruiser Doctrine',
      description: 'Commission Imperial Legatus and Aegis line cruisers.',
      tier: 1,
      branch: 'hull',
      prereqs: [],
      creditCost: 260,
      alloyCost: 55,
      researchTime: 22,
      unlocksUnits: ['legatus', 'aegis'],
      effect: {},
    },
    {
      id: 'th_interdiction',
      faction: 'thanaric',
      name: 'Shock-Drive & Wings',
      description: 'Unlocks Hound interdiction frigates and Vulture interceptors.',
      tier: 1,
      branch: 'ordnance',
      prereqs: [],
      creditCost: 220,
      alloyCost: 40,
      researchTime: 18,
      unlocksUnits: ['hound', 'vulture'],
      effect: { sensorBonus: 0.1 },
    },
    // TIER 2
    {
      id: 'th_heavy_armor',
      faction: 'thanaric',
      name: 'Reinforced Thanarite Plating',
      description: '+20% Armor on all warships. Unlocks Praetor heavy cruisers.',
      tier: 2,
      branch: 'hull',
      prereqs: ['th_cruiser_doctrine'],
      creditCost: 420,
      alloyCost: 110,
      researchTime: 30,
      unlocksUnits: ['praetor'],
      effect: { armorBonus: 0.2 },
    },
    {
      id: 'th_strike_wings',
      faction: 'thanaric',
      name: 'Heavy Ordnance Wings',
      description: '+15% Weapon damage. Unlocks Aquilus heavy bombers.',
      tier: 2,
      branch: 'ordnance',
      prereqs: ['th_interdiction'],
      creditCost: 390,
      alloyCost: 95,
      researchTime: 28,
      unlocksUnits: ['aquilus'],
      effect: { weaponDamageBonus: 0.15 },
    },
    // TIER 3
    {
      id: 'th_battleship_frame',
      faction: 'thanaric',
      name: 'Capital Keel Program',
      description: 'Enables Shipyard construction of Mars and Victrix capital hulls.',
      tier: 3,
      branch: 'hull',
      prereqs: ['th_heavy_armor'],
      creditCost: 680,
      alloyCost: 210,
      researchTime: 42,
      unlocksUnits: ['mars', 'victrix'],
      effect: { buildSpeedBonus: 0.1 },
    },
    {
      id: 'th_carrier_ops',
      faction: 'thanaric',
      name: 'Imperial Shield Harmonics',
      description: '+20% Shield capacity. Unlocks the Aurelius Fleet Carrier.',
      tier: 3,
      branch: 'command',
      prereqs: ['th_heavy_armor', 'th_strike_wings'],
      creditCost: 760,
      alloyCost: 240,
      researchTime: 45,
      unlocksUnits: ['aurelius'],
      effect: { shieldBonus: 0.2 },
    },
    // TIER 4
    {
      id: 'th_dreadnoughts',
      faction: 'thanaric',
      name: 'Sovereign Siege Initiative',
      description: 'Authorizes Xeraphen Battlecruisers and Imperator Dreadnoughts.',
      tier: 4,
      branch: 'command',
      prereqs: ['th_battleship_frame', 'th_carrier_ops'],
      creditCost: 1120,
      alloyCost: 380,
      researchTime: 58,
      unlocksUnits: ['xeraphen', 'imperator'],
      effect: { weaponDamageBonus: 0.1 },
    },
    ...TECH_TREE_EXPANSION.thanaric,
  ],
  vanati: [
    // TIER 1
    {
      id: 'vx_cruiser_chassis',
      faction: 'vanati',
      name: 'Modular Cruiser Frames',
      description: 'Unlocks Falk carrier-cruisers and Bastion support frigates.',
      tier: 1,
      branch: 'hull',
      prereqs: [],
      creditCost: 250,
      alloyCost: 50,
      researchTime: 20,
      unlocksUnits: ['falk', 'bastion'],
      effect: {},
    },
    {
      id: 'vx_swarm_avionics',
      faction: 'vanati',
      name: 'Automated Hangar Logistics',
      description: '+15% Build speed & fighter speed. Unlocks Phantom interceptors and Mantis corvettes.',
      tier: 1,
      branch: 'ordnance',
      prereqs: [],
      creditCost: 230,
      alloyCost: 40,
      researchTime: 18,
      unlocksUnits: ['phantom', 'mantis'],
      effect: { buildSpeedBonus: 0.15, fighterSpeedBonus: 0.15 },
    },
    // TIER 2
    {
      id: 'vx_missile_salvo',
      faction: 'vanati',
      name: 'Jungseol Deep-Array Optics',
      description: '+25% Sensor range & +10% damage. Unlocks Striker missile cruisers.',
      tier: 2,
      branch: 'hull',
      prereqs: ['vx_cruiser_chassis'],
      creditCost: 400,
      alloyCost: 105,
      researchTime: 28,
      unlocksUnits: ['striker'],
      effect: { sensorBonus: 0.25, weaponDamageBonus: 0.1 },
    },
    {
      id: 'vx_black_projects',
      faction: 'vanati',
      name: 'Black-Ops Strike Craft',
      description: 'Unlocks Reaper bombers, Spectre stealth strikers, and Revenant shielded fighters.',
      tier: 2,
      branch: 'ordnance',
      prereqs: ['vx_swarm_avionics'],
      creditCost: 420,
      alloyCost: 100,
      researchTime: 28,
      unlocksUnits: ['reaper', 'spectre', 'revenant'],
      effect: {},
    },
    // TIER 3
    {
      id: 'vx_capital_foundry',
      faction: 'vanati',
      name: 'Nishimura Capacitor Grid',
      description: '+22% Shield capacity. Unlocks Defiler and Yongsa capital ships.',
      tier: 3,
      branch: 'hull',
      prereqs: ['vx_missile_salvo'],
      creditCost: 660,
      alloyCost: 205,
      researchTime: 40,
      unlocksUnits: ['defiler', 'yongsa'],
      effect: { shieldBonus: 0.22 },
    },
    {
      id: 'vx_carrier_command',
      faction: 'vanati',
      name: 'Autonomous Carrier AI',
      description: 'Unlocks Revered fabricator carriers and Alpha flagship carriers.',
      tier: 3,
      branch: 'command',
      prereqs: ['vx_missile_salvo', 'vx_black_projects'],
      creditCost: 780,
      alloyCost: 245,
      researchTime: 46,
      unlocksUnits: ['revered', 'alpha'],
      effect: { fighterSpeedBonus: 0.1 },
    },
    // TIER 4
    {
      id: 'vx_zanshin_apex',
      faction: 'vanati',
      name: 'Project Zanshin',
      description: 'Authorizes construction of the Zanshin Battleship with heavy ion artillery.',
      tier: 4,
      branch: 'command',
      prereqs: ['vx_capital_foundry', 'vx_carrier_command'],
      creditCost: 1080,
      alloyCost: 360,
      researchTime: 55,
      unlocksUnits: ['zanshin'],
      effect: { weaponDamageBonus: 0.12, armorBonus: 0.1 },
    },
    ...TECH_TREE_EXPANSION.vanati,
  ],
  xyntaria: [
    // TIER 1
    {
      id: 'xy_cruiser_doctrine',
      faction: 'xyntaria',
      name: 'Multi-Role Cruiser Program',
      description: 'Commissions Concord Multi-Role Cruisers for balanced line duty.',
      tier: 1,
      branch: 'hull',
      prereqs: [],
      creditCost: 255,
      alloyCost: 52,
      researchTime: 20,
      unlocksUnits: ['concord'],
      effect: {},
    },
    {
      id: 'xy_ordnance_escorts',
      faction: 'xyntaria',
      name: 'Missile Escort Tactics',
      description: 'Unlocks Spear Missile Corvettes and Hawk Missile Assault Frigates.',
      tier: 1,
      branch: 'ordnance',
      prereqs: [],
      creditCost: 225,
      alloyCost: 42,
      researchTime: 18,
      unlocksUnits: ['spear', 'hawk'],
      effect: { sensorBonus: 0.1 },
    },
    // TIER 2
    {
      id: 'xy_assault_cruisers',
      faction: 'xyntaria',
      name: 'Combined-Arms Cruisers',
      description: 'Unlocks Tempest Attack Cruisers and Reclaimer Support Cruisers.',
      tier: 2,
      branch: 'hull',
      prereqs: ['xy_cruiser_doctrine'],
      creditCost: 410,
      alloyCost: 105,
      researchTime: 28,
      unlocksUnits: ['tempest', 'reclaimer'],
      effect: { shieldBonus: 0.1 },
    },
    {
      id: 'xy_strike_doctrine',
      faction: 'xyntaria',
      name: 'Heavy Strike Craft',
      description: '+12% Weapon damage. Unlocks Hammerhead Bombers and Orca Gunships.',
      tier: 2,
      branch: 'ordnance',
      prereqs: ['xy_ordnance_escorts'],
      creditCost: 400,
      alloyCost: 95,
      researchTime: 28,
      unlocksUnits: ['hammerhead', 'orca'],
      effect: { weaponDamageBonus: 0.12 },
    },
    // TIER 3
    {
      id: 'xy_capital_escorts',
      faction: 'xyntaria',
      name: 'Federation Capital Keels',
      description: 'Authorizes Atlas Defensive Destroyers and Vanguard Battlecruisers.',
      tier: 3,
      branch: 'hull',
      prereqs: ['xy_assault_cruisers'],
      creditCost: 670,
      alloyCost: 205,
      researchTime: 40,
      unlocksUnits: ['atlas', 'vanguard'],
      effect: { armorBonus: 0.1 },
    },
    {
      id: 'xy_carrier_operations',
      faction: 'xyntaria',
      name: 'Fleet Carrier Coordination',
      description: 'Unlocks the Resolute Fleet Carrier and boosts hangar wing speed by 15%.',
      tier: 3,
      branch: 'command',
      prereqs: ['xy_assault_cruisers', 'xy_strike_doctrine'],
      creditCost: 770,
      alloyCost: 240,
      researchTime: 44,
      unlocksUnits: ['resolute'],
      effect: { fighterSpeedBonus: 0.15 },
    },
    // TIER 4
    {
      id: 'xy_sovereign_project',
      faction: 'xyntaria',
      name: 'Sovereign Line Initiative',
      description: 'Authorizes the Sovereign Heavy Battleship, flagship anchor of the Federation.',
      tier: 4,
      branch: 'command',
      prereqs: ['xy_capital_escorts', 'xy_carrier_operations'],
      creditCost: 1090,
      alloyCost: 365,
      researchTime: 56,
      unlocksUnits: ['sovereign'],
      effect: { shieldBonus: 0.15, weaponDamageBonus: 0.1 },
    },
    ...TECH_TREE_EXPANSION.xyntaria,
  ],
};

export function getTechNodeById(faction: FactionId, techId: string): TechNodeDef | undefined {
  return TECH_TREE[faction].find((n) => n.id === techId);
}

/**
 * Returns the TechNodeDef that unlocks `unitId`, or null if starter/base/structure.
 */
export function getUnlockTechForUnit(faction: FactionId, unitId: string): TechNodeDef | null {
  if (STARTER_UNLOCKED_UNITS[faction].includes(unitId)) return null;
  return TECH_TREE[faction].find((n) => n.unlocksUnits.includes(unitId)) ?? null;
}

export function isUnitUnlocked(faction: FactionId, unitId: string, completedTechs: string[]): boolean {
  if (unitId.endsWith('_base') || unitId.startsWith('defense_station_')) return true;
  if (STARTER_UNLOCKED_UNITS[faction].includes(unitId)) return true;
  const req = getUnlockTechForUnit(faction, unitId);
  if (!req) return false;
  return completedTechs.includes(req.id);
}

export function areTechPrereqsMet(faction: FactionId, techId: string, completedTechs: string[]): boolean {
  const node = getTechNodeById(faction, techId);
  if (!node) return false;
  return node.prereqs.every((p) => completedTechs.includes(p));
}
