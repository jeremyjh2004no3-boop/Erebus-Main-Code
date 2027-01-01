import type { FactionId, TechNodeDef } from './types';

/**
 * 52 additional faction technologies (26 Thanaric + 26 Vanati) expanding the doctrine tree
 * across 5 branches: hull, ordnance, command, logistics (storage caps/upkeep/fleet cap), and systems (shields/sensors/repairs).
 * Also unlocks all 16 new concept-sheet warships!
 */
export const TECH_TREE_EXPANSION: Record<FactionId, TechNodeDef[]> = {
  thanaric: [
    // --- LOGISTICS (Storage Caps, Upkeep, Supply) ---
    {
      id: 'th_vault_protocols_1', faction: 'thanaric', name: 'Imperial Treasury Vaults I',
      description: '+2,400 Credit cap & +800 Alloy cap across Empire depots.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 160, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], effect: { creditCapBonus: 2400, alloyCapBonus: 800 },
    },
    {
      id: 'th_ration_logistics', faction: 'thanaric', name: 'Standardized Munition Depots',
      description: '-6% ship upkeep & +1,200 Credit cap.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 180, alloyCost: 35, researchTime: 15,
      unlocksUnits: [], effect: { upkeepReduction: 0.06, creditCapBonus: 1200 },
    },
    {
      id: 'th_bulk_ore_silos', faction: 'thanaric', name: 'Orbital Ore Silos I',
      description: '+1,400 Alloy cap & +8% build speed.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 190, alloyCost: 40, researchTime: 16,
      unlocksUnits: [], effect: { alloyCapBonus: 1400, buildSpeedBonus: 0.08 },
    },
    {
      id: 'th_vault_protocols_2', faction: 'thanaric', name: 'Imperial Treasury Vaults II',
      description: '+4,500 Credit cap & +1,800 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['th_vault_protocols_1'], creditCost: 320, alloyCost: 70, researchTime: 22,
      unlocksUnits: [], effect: { creditCapBonus: 4500, alloyCapBonus: 1800 },
    },
    {
      id: 'th_fleet_tender_corps', faction: 'thanaric', name: 'Armored Fleet Tenders',
      description: '+20% dock repair speed. Unlocks Morgath Armored Tender.',
      tier: 2, branch: 'logistics', prereqs: ['th_ration_logistics'], creditCost: 340, alloyCost: 85, researchTime: 24,
      unlocksUnits: ['morgath'], effect: { repairBonus: 0.2, alloyCapBonus: 900 },
    },
    {
      id: 'th_convoy_routing', faction: 'thanaric', name: 'Conscript Convoy Lanes',
      description: '+12 Fleet supply cap & -7% fleet upkeep.',
      tier: 2, branch: 'logistics', prereqs: ['th_bulk_ore_silos'], creditCost: 330, alloyCost: 80, researchTime: 22,
      unlocksUnits: [], effect: { fleetCapBonus: 12, upkeepReduction: 0.07 },
    },
    {
      id: 'th_deep_reserve_grid', faction: 'thanaric', name: 'Deep Reserve Stockpiles',
      description: '+8,000 Credit cap, +3,000 Alloy cap, & +10% build speed.',
      tier: 3, branch: 'logistics', prereqs: ['th_vault_protocols_2'], creditCost: 540, alloyCost: 140, researchTime: 30,
      unlocksUnits: [], effect: { creditCapBonus: 8000, alloyCapBonus: 3000, buildSpeedBonus: 0.1 },
    },
    {
      id: 'th_imperial_quartermaster', faction: 'thanaric', name: 'Grand Quartermaster Office',
      description: '+20 Fleet supply cap & -10% upkeep.',
      tier: 3, branch: 'logistics', prereqs: ['th_fleet_tender_corps', 'th_convoy_routing'], creditCost: 580, alloyCost: 155, researchTime: 32,
      unlocksUnits: [], effect: { fleetCapBonus: 20, upkeepReduction: 0.1 },
    },
    {
      id: 'th_eternal_war_chest', faction: 'thanaric', name: 'Sovereign War Chest',
      description: '+14,000 Credit cap, +5,500 Alloy cap, & +25% repair rate.',
      tier: 4, branch: 'logistics', prereqs: ['th_deep_reserve_grid', 'th_imperial_quartermaster'], creditCost: 860, alloyCost: 260, researchTime: 42,
      unlocksUnits: [], effect: { creditCapBonus: 14000, alloyCapBonus: 5500, repairBonus: 0.25 },
    },

    // --- SYSTEMS (Sensors, Shields, Propulsion) ---
    {
      id: 'th_auspex_relays', faction: 'thanaric', name: 'Deep Auspex Relays',
      description: '+12% Sensor detection range across all Imperial ships.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 170, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], effect: { sensorBonus: 0.12 },
    },
    {
      id: 'th_shield_coils_1', faction: 'thanaric', name: 'Reinforced Shield Coils I',
      description: '+10% Shield capacity on all shielded hulls.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 200, alloyCost: 45, researchTime: 16,
      unlocksUnits: [], effect: { shieldBonus: 0.1 },
    },
    {
      id: 'th_thruster_overdrive', faction: 'thanaric', name: 'Afterburner Injector Trim',
      description: '+12% Starfighter speed across Imperial squadrons.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 185, alloyCost: 35, researchTime: 15,
      unlocksUnits: [], effect: { fighterSpeedBonus: 0.12 },
    },
    {
      id: 'th_fire_control_grid', faction: 'thanaric', name: 'Centralized Fire-Control',
      description: '+8% Weapon damage & +10% sensor range.',
      tier: 2, branch: 'systems', prereqs: ['th_auspex_relays'], creditCost: 340, alloyCost: 85, researchTime: 22,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.08, sensorBonus: 0.1 },
    },
    {
      id: 'th_shield_coils_2', faction: 'thanaric', name: 'Reinforced Shield Coils II',
      description: '+15% Shield capacity & +10% dock repair rate.',
      tier: 2, branch: 'systems', prereqs: ['th_shield_coils_1'], creditCost: 370, alloyCost: 95, researchTime: 24,
      unlocksUnits: [], effect: { shieldBonus: 0.15, repairBonus: 0.1 },
    },
    {
      id: 'th_ecm_baffles', faction: 'thanaric', name: 'Counter-Jamming Baffles',
      description: '+18% Sensor clarity & +8% fighter speed.',
      tier: 3, branch: 'systems', prereqs: ['th_fire_control_grid', 'th_thruster_overdrive'], creditCost: 520, alloyCost: 135, researchTime: 28,
      unlocksUnits: [], effect: { sensorBonus: 0.18, fighterSpeedBonus: 0.08 },
    },

    // --- HULL EXPANSIONS (Armor & Concept Cruisers/Capitals) ---
    {
      id: 'th_reactive_bulkheads', faction: 'thanaric', name: 'Reactive Bulkhead Bracing',
      description: '+10% Armor across all warships.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 210, alloyCost: 50, researchTime: 16,
      unlocksUnits: [], effect: { armorBonus: 0.1 },
    },
    {
      id: 'th_drydock_cranes', faction: 'thanaric', name: 'Gantry Slipway Expansion',
      description: '+12% Build speed & +8 Fleet supply cap.',
      tier: 2, branch: 'hull', prereqs: ['th_reactive_bulkheads'], creditCost: 350, alloyCost: 90, researchTime: 22,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.12, fleetCapBonus: 8 },
    },
    {
      id: 'th_thorax_program', faction: 'thanaric', name: 'Jaw-Cannon Siege Hulls',
      description: 'Unlocks the Thorax Siege Destroyer & +12% Armor.',
      tier: 3, branch: 'hull', prereqs: ['th_heavy_armor'], creditCost: 620, alloyCost: 185, researchTime: 36,
      unlocksUnits: ['thorax'], effect: { armorBonus: 0.12 },
    },
    {
      id: 'th_battlecruiser_wings', faction: 'thanaric', name: 'Heavy Battlecruiser Line',
      description: 'Authorizes Gorath & Krell Heavy Battlecruisers.',
      tier: 3, branch: 'hull', prereqs: ['th_battleship_frame'], creditCost: 780, alloyCost: 235, researchTime: 42,
      unlocksUnits: ['gorath', 'krell'], effect: { armorBonus: 0.1 },
    },
    {
      id: 'th_skaar_juggernaut', faction: 'thanaric', name: 'Layered Citadel Plating',
      description: '+18% Armor & unlocks the Skaar Heavy Dreadnought.',
      tier: 4, branch: 'hull', prereqs: ['th_battlecruiser_wings', 'th_thorax_program'], creditCost: 1020, alloyCost: 320, researchTime: 50,
      unlocksUnits: ['skaar'], effect: { armorBonus: 0.18 },
    },

    // --- ORDNANCE EXPANSIONS (Weapons, Missiles, VLS) ---
    {
      id: 'th_vls_silos', faction: 'thanaric', name: 'Armored VLS Silo Doctrine',
      description: 'Unlocks Valk Heavy Missile Cruiser & +8% weapon damage.',
      tier: 2, branch: 'ordnance', prereqs: ['th_interdiction'], creditCost: 360, alloyCost: 85, researchTime: 24,
      unlocksUnits: ['valk'], effect: { weaponDamageBonus: 0.08 },
    },
    {
      id: 'th_high_explosive_shells', faction: 'thanaric', name: 'Thermobaric Charge Mix',
      description: '+12% Weapon damage across all batteries.',
      tier: 2, branch: 'ordnance', prereqs: ['th_strike_wings'], creditCost: 410, alloyCost: 105, researchTime: 26,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.12 },
    },
    {
      id: 'th_rail_penetrators', faction: 'thanaric', name: 'Depleted-Core Penetrators',
      description: '+10% Weapon damage & +10% armor.',
      tier: 3, branch: 'ordnance', prereqs: ['th_vls_silos', 'th_high_explosive_shells'], creditCost: 610, alloyCost: 175, researchTime: 34,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.1, armorBonus: 0.1 },
    },

    // --- COMMAND EXPANSIONS (Supercarrier & Sovereign Flagship) ---
    {
      id: 'th_tarkan_carrier', faction: 'thanaric', name: 'Catamaran Flight Decks',
      description: 'Unlocks Tarkan Heavy Fleet Carrier & +14% wing speed.',
      tier: 3, branch: 'command', prereqs: ['th_carrier_ops'], creditCost: 790, alloyCost: 240, researchTime: 44,
      unlocksUnits: ['tarkan'], effect: { fighterSpeedBonus: 0.14, fleetCapBonus: 10 },
    },
    {
      id: 'th_imperial_staff', faction: 'thanaric', name: 'High Admiralty War College',
      description: '+16 Fleet supply cap & +12% weapon damage.',
      tier: 3, branch: 'command', prereqs: ['th_battleship_frame'], creditCost: 640, alloyCost: 165, researchTime: 34,
      unlocksUnits: [], effect: { fleetCapBonus: 16, weaponDamageBonus: 0.12 },
    },
    {
      id: 'th_voran_project', faction: 'thanaric', name: 'Project Sovereign Voran',
      description: 'Commission the Voran Super-Dreadnought Imperial flagship.',
      tier: 4, branch: 'command', prereqs: ['th_dreadnoughts', 'th_tarkan_carrier'], creditCost: 1280, alloyCost: 420, researchTime: 60,
      unlocksUnits: ['voran'], effect: { weaponDamageBonus: 0.12, shieldBonus: 0.15 },
    },

    // --- ADMIRAL HIERARCHY COMMISSIONS (Soldiers default -> Pilots -> Admins -> Military Command -> Councils) ---
    {
      id: 'th_admiral_pilot', faction: 'thanaric', name: 'Flight Corps Commissions',
      description: 'Unlocks Rank 2 Pilot Admirals (24 Command Pts, +wing & fleet speed).',
      tier: 1, branch: 'command', prereqs: [], creditCost: 180, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], unlocksAdmiralRole: 'pilot', effect: { fighterSpeedBonus: 0.06 },
    },
    {
      id: 'th_admiral_admin', faction: 'thanaric', name: 'Imperial Admin Commissions',
      description: 'Unlocks Rank 3 Admin Admirals (34 Command Pts, shield & upkeep reduction).',
      tier: 2, branch: 'command', prereqs: ['th_admiral_pilot'], creditCost: 310, alloyCost: 65, researchTime: 20,
      unlocksUnits: [], unlocksAdmiralRole: 'admin', effect: { upkeepReduction: 0.05 },
    },
    {
      id: 'th_admiral_command', faction: 'thanaric', name: 'Military High Command',
      description: 'Unlocks Rank 4 Military Command Admirals (46 Command Pts, high firepower & sensors).',
      tier: 3, branch: 'command', prereqs: ['th_admiral_admin'], creditCost: 520, alloyCost: 120, researchTime: 28,
      unlocksUnits: [], unlocksAdmiralRole: 'command', effect: { weaponDamageBonus: 0.06 },
    },
    {
      id: 'th_admiral_gov', faction: 'thanaric', name: 'Supreme Council Charters',
      description: 'Unlocks Rank 5 Council Admirals (64 Command Pts, elite fleet & morale bonuses).',
      tier: 4, branch: 'command', prereqs: ['th_admiral_command'], creditCost: 820, alloyCost: 220, researchTime: 36,
      unlocksUnits: [], unlocksAdmiralRole: 'gov', effect: { shieldBonus: 0.06, armorBonus: 0.06 },
    },

    // --- MINOR DOCTRINE NODES (2 per branch) ---
    {
      id: 'th_minor_hull_1', faction: 'thanaric', name: 'Riveted Keel Plates',
      description: 'Minor upgrade: +5% Armor on all warships.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 110, alloyCost: 20, researchTime: 9,
      unlocksUnits: [], effect: { armorBonus: 0.05 },
    },
    {
      id: 'th_minor_hull_2', faction: 'thanaric', name: 'Reinforced Bulkhead Ribs',
      description: 'Minor upgrade: +6% Armor & +5% build speed.',
      tier: 2, branch: 'hull', prereqs: ['th_minor_hull_1'], creditCost: 200, alloyCost: 42, researchTime: 13,
      unlocksUnits: [], effect: { armorBonus: 0.06, buildSpeedBonus: 0.05 },
    },
    {
      id: 'th_minor_ord_1', faction: 'thanaric', name: 'Hardened Shell Casings',
      description: 'Minor upgrade: +4% Weapon damage.',
      tier: 1, branch: 'ordnance', prereqs: [], creditCost: 115, alloyCost: 22, researchTime: 9,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.04 },
    },
    {
      id: 'th_minor_ord_2', faction: 'thanaric', name: 'Quick-Load Breech Racks',
      description: 'Minor upgrade: +5% Weapon damage & +4% wing speed.',
      tier: 2, branch: 'ordnance', prereqs: ['th_minor_ord_1'], creditCost: 205, alloyCost: 44, researchTime: 13,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.05, fighterSpeedBonus: 0.04 },
    },
    {
      id: 'th_minor_cmd_1', faction: 'thanaric', name: 'Signal Officer Drills',
      description: 'Minor upgrade: +4 Fleet supply cap.',
      tier: 1, branch: 'command', prereqs: [], creditCost: 110, alloyCost: 18, researchTime: 9,
      unlocksUnits: [], effect: { fleetCapBonus: 4 },
    },
    {
      id: 'th_minor_cmd_2', faction: 'thanaric', name: 'Squadron Relay Discipline',
      description: 'Minor upgrade: +6 Fleet supply cap & +5% sensor range.',
      tier: 2, branch: 'command', prereqs: ['th_minor_cmd_1'], creditCost: 195, alloyCost: 40, researchTime: 12,
      unlocksUnits: [], effect: { fleetCapBonus: 6, sensorBonus: 0.05 },
    },
    {
      id: 'th_minor_log_1', faction: 'thanaric', name: 'Cargo Manifest Audit',
      description: 'Minor upgrade: +900 Credit cap & +300 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['th_vault_protocols_1'], creditCost: 185, alloyCost: 35, researchTime: 12,
      unlocksUnits: [], effect: { creditCapBonus: 900, alloyCapBonus: 300 },
    },
    {
      id: 'th_minor_log_2', faction: 'thanaric', name: 'Salvage Crew Quotas',
      description: 'Minor upgrade: -4% upkeep & +8% dock repair.',
      tier: 3, branch: 'logistics', prereqs: ['th_minor_log_1'], creditCost: 290, alloyCost: 65, researchTime: 16,
      unlocksUnits: [], effect: { upkeepReduction: 0.04, repairBonus: 0.08 },
    },
    {
      id: 'th_minor_sys_1', faction: 'thanaric', name: 'Thermal Sensor Calibration',
      description: 'Minor upgrade: +7% Sensor range.',
      tier: 2, branch: 'systems', prereqs: ['th_auspex_relays'], creditCost: 190, alloyCost: 36, researchTime: 12,
      unlocksUnits: [], effect: { sensorBonus: 0.07 },
    },
    {
      id: 'th_minor_sys_2', faction: 'thanaric', name: 'Capacitor Bleed Valves',
      description: 'Minor upgrade: +6% Shield capacity.',
      tier: 3, branch: 'systems', prereqs: ['th_minor_sys_1'], creditCost: 310, alloyCost: 70, researchTime: 16,
      unlocksUnits: [], effect: { shieldBonus: 0.06 },
    },
  ],

  vanati: [
    // --- LOGISTICS (Storage Caps, Upkeep, Supply) ---
    {
      id: 'vx_treasury_net_1', faction: 'vanati', name: 'Automated Credit Vaults I',
      description: '+2,600 Credit cap & +900 Alloy cap across Republic hubs.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 160, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], effect: { creditCapBonus: 2600, alloyCapBonus: 900 },
    },
    {
      id: 'vx_lean_upkeep', faction: 'vanati', name: 'Autonomous Maintenance Bots',
      description: '-7% fleet upkeep & +1,200 Credit cap.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 175, alloyCost: 35, researchTime: 15,
      unlocksUnits: [], effect: { upkeepReduction: 0.07, creditCapBonus: 1200 },
    },
    {
      id: 'vx_alloy_bunkers', faction: 'vanati', name: 'Cryo-Alloy Storage Bays I',
      description: '+1,500 Alloy cap & +8% production speed.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 190, alloyCost: 40, researchTime: 15,
      unlocksUnits: [], effect: { alloyCapBonus: 1500, buildSpeedBonus: 0.08 },
    },
    {
      id: 'vx_treasury_net_2', faction: 'vanati', name: 'Automated Credit Vaults II',
      description: '+4,800 Credit cap & +1,900 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['vx_treasury_net_1'], creditCost: 310, alloyCost: 70, researchTime: 22,
      unlocksUnits: [], effect: { creditCapBonus: 4800, alloyCapBonus: 1900 },
    },
    {
      id: 'vx_orbital_tenders', faction: 'vanati', name: 'Rapid Drydock Corridors',
      description: '+22% ship repair speed & +1,000 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['vx_lean_upkeep'], creditCost: 325, alloyCost: 80, researchTime: 22,
      unlocksUnits: [], effect: { repairBonus: 0.22, alloyCapBonus: 1000 },
    },
    {
      id: 'vx_supply_mesh', faction: 'vanati', name: 'Modular Fleet Allocation',
      description: '+14 Fleet supply cap & -7% fleet upkeep.',
      tier: 2, branch: 'logistics', prereqs: ['vx_alloy_bunkers'], creditCost: 330, alloyCost: 75, researchTime: 22,
      unlocksUnits: [], effect: { fleetCapBonus: 14, upkeepReduction: 0.07 },
    },
    {
      id: 'vx_deep_vault_mesh', faction: 'vanati', name: 'Sub-Orbital Reserve Grid',
      description: '+8,500 Credit cap, +3,200 Alloy cap, & +12% build speed.',
      tier: 3, branch: 'logistics', prereqs: ['vx_treasury_net_2'], creditCost: 530, alloyCost: 135, researchTime: 30,
      unlocksUnits: [], effect: { creditCapBonus: 8500, alloyCapBonus: 3200, buildSpeedBonus: 0.12 },
    },
    {
      id: 'vx_republic_logistics', faction: 'vanati', name: 'Republic Strategic Logistics',
      description: '+22 Fleet supply cap & -10% upkeep.',
      tier: 3, branch: 'logistics', prereqs: ['vx_orbital_tenders', 'vx_supply_mesh'], creditCost: 570, alloyCost: 150, researchTime: 32,
      unlocksUnits: [], effect: { fleetCapBonus: 22, upkeepReduction: 0.1 },
    },
    {
      id: 'vx_quantum_clearing', faction: 'vanati', name: 'Quantum Reserve Network',
      description: '+15,000 Credit cap, +6,000 Alloy cap, & +25% repair rate.',
      tier: 4, branch: 'logistics', prereqs: ['vx_deep_vault_mesh', 'vx_republic_logistics'], creditCost: 850, alloyCost: 250, researchTime: 40,
      unlocksUnits: [], effect: { creditCapBonus: 15000, alloyCapBonus: 6000, repairBonus: 0.25 },
    },

    // --- SYSTEMS (Sensors, Shields, Propulsion) ---
    {
      id: 'vx_telemetry_grid', faction: 'vanati', name: 'Wide-Band Telemetry Grid',
      description: '+15% Sensor detection range across Vanati fleets.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 165, alloyCost: 28, researchTime: 14,
      unlocksUnits: [], effect: { sensorBonus: 0.15 },
    },
    {
      id: 'vx_phase_capacitors', faction: 'vanati', name: 'Phase-Lock Capacitors I',
      description: '+12% Shield capacity across all vessels.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 195, alloyCost: 42, researchTime: 15,
      unlocksUnits: [], effect: { shieldBonus: 0.12 },
    },
    {
      id: 'vx_vector_nozzles', faction: 'vanati', name: 'Vectored Ion Thrusters',
      description: '+14% Starfighter speed across carrier wings.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 185, alloyCost: 35, researchTime: 14,
      unlocksUnits: [], effect: { fighterSpeedBonus: 0.14 },
    },
    {
      id: 'vx_targeting_sync', faction: 'vanati', name: 'Neural Fire Synchronization',
      description: '+9% Weapon damage & +12% sensor range.',
      tier: 2, branch: 'systems', prereqs: ['vx_telemetry_grid'], creditCost: 340, alloyCost: 82, researchTime: 22,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.09, sensorBonus: 0.12 },
    },
    {
      id: 'vx_phase_capacitors_2', faction: 'vanati', name: 'Phase-Lock Capacitors II',
      description: '+18% Shield capacity & +10% repair speed.',
      tier: 2, branch: 'systems', prereqs: ['vx_phase_capacitors'], creditCost: 375, alloyCost: 92, researchTime: 24,
      unlocksUnits: [], effect: { shieldBonus: 0.18, repairBonus: 0.1 },
    },
    {
      id: 'vx_stealth_optics', faction: 'vanati', name: 'Ghost-Spectrum Optics',
      description: '+20% Sensor range & +10% fighter speed.',
      tier: 3, branch: 'systems', prereqs: ['vx_targeting_sync', 'vx_vector_nozzles'], creditCost: 520, alloyCost: 130, researchTime: 28,
      unlocksUnits: [], effect: { sensorBonus: 0.2, fighterSpeedBonus: 0.1 },
    },

    // --- HULL EXPANSIONS (Concept Cruisers & Dreadnoughts) ---
    {
      id: 'vx_ceramic_composites', faction: 'vanati', name: 'Ceramite Composite Hulls',
      description: '+12% Armor across all Vanati warships.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 205, alloyCost: 48, researchTime: 16,
      unlocksUnits: [], effect: { armorBonus: 0.12 },
    },
    {
      id: 'vx_cyrus_solaria_line', faction: 'vanati', name: 'Escort & Rail Cruiser Line',
      description: 'Unlocks Cyrus Heavy Cruiser & Solaria Artillery Cruiser.',
      tier: 2, branch: 'hull', prereqs: ['vx_cruiser_chassis', 'vx_ceramic_composites'], creditCost: 410, alloyCost: 100, researchTime: 26,
      unlocksUnits: ['cyrus', 'solaria'], effect: { armorBonus: 0.08 },
    },
    {
      id: 'vx_halcyon_nacelles', faction: 'vanati', name: 'Twin-Nacelle Battlecruisers',
      description: 'Unlocks Halcyon Heavy Battlecruiser & +10% shield.',
      tier: 3, branch: 'hull', prereqs: ['vx_capital_foundry', 'vx_cyrus_solaria_line'], creditCost: 690, alloyCost: 210, researchTime: 38,
      unlocksUnits: ['halcyon'], effect: { shieldBonus: 0.1 },
    },
    {
      id: 'vx_altair_frame', faction: 'vanati', name: 'Heavy Battlecruiser Sponsons',
      description: 'Unlocks Altair Heavy Battlecruiser & +14% armor.',
      tier: 3, branch: 'hull', prereqs: ['vx_capital_foundry'], creditCost: 720, alloyCost: 225, researchTime: 40,
      unlocksUnits: ['altair'], effect: { armorBonus: 0.14 },
    },
    {
      id: 'vx_automated_gantries', faction: 'vanati', name: 'Self-Replicating Gantries',
      description: '+16% Production speed & +10 Fleet supply cap.',
      tier: 3, branch: 'hull', prereqs: ['vx_cyrus_solaria_line'], creditCost: 540, alloyCost: 145, researchTime: 30,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.16, fleetCapBonus: 10 },
    },

    // --- ORDNANCE EXPANSIONS ---
    {
      id: 'vx_hyper_rails', faction: 'vanati', name: 'Hyper-Velocity Rail Coils',
      description: '+11% Weapon damage across all ships.',
      tier: 2, branch: 'ordnance', prereqs: ['vx_swarm_avionics'], creditCost: 350, alloyCost: 82, researchTime: 24,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.11 },
    },
    {
      id: 'vx_ion_harmonizers', faction: 'vanati', name: 'Focused Ion Harmonizers',
      description: '+12% Weapon damage & +8% shield capacity.',
      tier: 2, branch: 'ordnance', prereqs: ['vx_missile_salvo'], creditCost: 405, alloyCost: 100, researchTime: 25,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.12, shieldBonus: 0.08 },
    },
    {
      id: 'vx_swarm_warheads', faction: 'vanati', name: 'Micro-Torpedo Payload Packs',
      description: '+10% Weapon damage & +12% starfighter speed.',
      tier: 3, branch: 'ordnance', prereqs: ['vx_hyper_rails', 'vx_black_projects'], creditCost: 590, alloyCost: 165, researchTime: 32,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.1, fighterSpeedBonus: 0.12 },
    },

    // --- COMMAND EXPANSIONS (Carriers & Super-Dreadnought) ---
    {
      id: 'vx_astra_deck', faction: 'vanati', name: 'Angled Strike Flight Decks',
      description: 'Unlocks Astra & Zanshin Carrier decks +12% wing speed.',
      tier: 3, branch: 'command', prereqs: ['vx_carrier_command'], creditCost: 690, alloyCost: 210, researchTime: 38,
      unlocksUnits: ['astra', 'zanshin_carrier'], effect: { fighterSpeedBonus: 0.12 },
    },
    {
      id: 'vx_zephyr_orion', faction: 'vanati', name: 'Fleet Supercarrier & Command',
      description: 'Unlocks Zephyr Fleet Carrier & Orion Command Battlecruiser.',
      tier: 4, branch: 'command', prereqs: ['vx_astra_deck', 'vx_altair_frame'], creditCost: 1050, alloyCost: 340, researchTime: 52,
      unlocksUnits: ['zephyr', 'orion'], effect: { fleetCapBonus: 16, shieldBonus: 0.12 },
    },
    {
      id: 'vx_meridian_apex', faction: 'vanati', name: 'Project Meridian',
      description: 'Authorizes the Meridian Super-Dreadnought apex flagship.',
      tier: 4, branch: 'command', prereqs: ['vx_zanshin_apex', 'vx_zephyr_orion'], creditCost: 1260, alloyCost: 410, researchTime: 58,
      unlocksUnits: ['meridian'], effect: { weaponDamageBonus: 0.14, armorBonus: 0.12 },
    },

    // --- ADMIRAL HIERARCHY COMMISSIONS (Soldiers default -> Pilots -> Admins -> Military Command -> Councils) ---
    {
      id: 'vx_admiral_pilot', faction: 'vanati', name: 'Flight Corps Commissions',
      description: 'Unlocks Rank 2 Pilot Admirals (24 Command Pts, +wing & fleet speed).',
      tier: 1, branch: 'command', prereqs: [], creditCost: 180, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], unlocksAdmiralRole: 'pilot', effect: { fighterSpeedBonus: 0.06 },
    },
    {
      id: 'vx_admiral_admin', faction: 'vanati', name: 'Republic Admin Commissions',
      description: 'Unlocks Rank 3 Admin Admirals (34 Command Pts, shield & upkeep reduction).',
      tier: 2, branch: 'command', prereqs: ['vx_admiral_pilot'], creditCost: 310, alloyCost: 65, researchTime: 20,
      unlocksUnits: [], unlocksAdmiralRole: 'admin', effect: { upkeepReduction: 0.05 },
    },
    {
      id: 'vx_admiral_command', faction: 'vanati', name: 'Military High Command',
      description: 'Unlocks Rank 4 Military Command Admirals (46 Command Pts, high firepower & sensors).',
      tier: 3, branch: 'command', prereqs: ['vx_admiral_admin'], creditCost: 520, alloyCost: 120, researchTime: 28,
      unlocksUnits: [], unlocksAdmiralRole: 'command', effect: { weaponDamageBonus: 0.06 },
    },
    {
      id: 'vx_admiral_gov', faction: 'vanati', name: 'Supreme Council Charters',
      description: 'Unlocks Rank 5 Council Admirals (64 Command Pts, elite fleet & morale bonuses).',
      tier: 4, branch: 'command', prereqs: ['vx_admiral_command'], creditCost: 820, alloyCost: 220, researchTime: 36,
      unlocksUnits: [], unlocksAdmiralRole: 'gov', effect: { shieldBonus: 0.06, armorBonus: 0.06 },
    },

    // --- MINOR DOCTRINE NODES (2 per branch) ---
    {
      id: 'vx_minor_hull_1', faction: 'vanati', name: 'Composite Hull Seams',
      description: 'Minor upgrade: +5% Armor on all vessels.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 110, alloyCost: 20, researchTime: 9,
      unlocksUnits: [], effect: { armorBonus: 0.05 },
    },
    {
      id: 'vx_minor_hull_2', faction: 'vanati', name: 'Prefab Bulkhead Modules',
      description: 'Minor upgrade: +6% Build speed & +4% armor.',
      tier: 2, branch: 'hull', prereqs: ['vx_minor_hull_1'], creditCost: 200, alloyCost: 42, researchTime: 13,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.06, armorBonus: 0.04 },
    },
    {
      id: 'vx_minor_ord_1', faction: 'vanati', name: 'Wingman Telemetry Trim',
      description: 'Minor upgrade: +5% Starfighter speed.',
      tier: 1, branch: 'ordnance', prereqs: [], creditCost: 115, alloyCost: 22, researchTime: 9,
      unlocksUnits: [], effect: { fighterSpeedBonus: 0.05 },
    },
    {
      id: 'vx_minor_ord_2', faction: 'vanati', name: 'Micro-Missile Rack Tuning',
      description: 'Minor upgrade: +5% Weapon damage.',
      tier: 2, branch: 'ordnance', prereqs: ['vx_minor_ord_1'], creditCost: 205, alloyCost: 44, researchTime: 13,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.05 },
    },
    {
      id: 'vx_minor_cmd_1', faction: 'vanati', name: 'Carrier Deck Crew Drills',
      description: 'Minor upgrade: +4 Fleet supply cap.',
      tier: 1, branch: 'command', prereqs: [], creditCost: 110, alloyCost: 18, researchTime: 9,
      unlocksUnits: [], effect: { fleetCapBonus: 4 },
    },
    {
      id: 'vx_minor_cmd_2', faction: 'vanati', name: 'Auto-Launch Catapults',
      description: 'Minor upgrade: +6 Fleet supply cap & +5% wing speed.',
      tier: 2, branch: 'command', prereqs: ['vx_minor_cmd_1'], creditCost: 195, alloyCost: 40, researchTime: 12,
      unlocksUnits: [], effect: { fleetCapBonus: 6, fighterSpeedBonus: 0.05 },
    },
    {
      id: 'vx_minor_log_1', faction: 'vanati', name: 'Automated Pallet Sorting',
      description: 'Minor upgrade: +950 Credit cap & +350 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['vx_treasury_net_1'], creditCost: 185, alloyCost: 35, researchTime: 12,
      unlocksUnits: [], effect: { creditCapBonus: 950, alloyCapBonus: 350 },
    },
    {
      id: 'vx_minor_log_2', faction: 'vanati', name: 'Drone Hull Patching',
      description: 'Minor upgrade: -4% upkeep & +8% repair rate.',
      tier: 3, branch: 'logistics', prereqs: ['vx_minor_log_1'], creditCost: 290, alloyCost: 65, researchTime: 16,
      unlocksUnits: [], effect: { upkeepReduction: 0.04, repairBonus: 0.08 },
    },
    {
      id: 'vx_minor_sys_1', faction: 'vanati', name: 'Optic Lens Polishing',
      description: 'Minor upgrade: +8% Sensor range.',
      tier: 2, branch: 'systems', prereqs: ['vx_telemetry_grid'], creditCost: 190, alloyCost: 36, researchTime: 12,
      unlocksUnits: [], effect: { sensorBonus: 0.08 },
    },
    {
      id: 'vx_minor_sys_2', faction: 'vanati', name: 'Flux Shield Buffering',
      description: 'Minor upgrade: +6% Shield capacity.',
      tier: 3, branch: 'systems', prereqs: ['vx_minor_sys_1'], creditCost: 310, alloyCost: 70, researchTime: 16,
      unlocksUnits: [], effect: { shieldBonus: 0.06 },
    },
  ],

  xyntaria: [
    // --- LOGISTICS (Storage Caps, Upkeep, Supply) ---
    {
      id: 'xy_reserve_depots_1', faction: 'xyntaria', name: 'Federation Reserve Depots I',
      description: '+2,500 Credit cap & +850 Alloy cap across Federation worlds.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 160, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], effect: { creditCapBonus: 2500, alloyCapBonus: 850 },
    },
    {
      id: 'xy_standardized_spares', faction: 'xyntaria', name: 'Standardized Fleet Spares',
      description: '-6% ship upkeep & +1,200 Credit cap.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 175, alloyCost: 35, researchTime: 15,
      unlocksUnits: [], effect: { upkeepReduction: 0.06, creditCapBonus: 1200 },
    },
    {
      id: 'xy_orbital_silos', faction: 'xyntaria', name: 'Orbital Alloy Silos I',
      description: '+1,450 Alloy cap & +8% build speed.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 190, alloyCost: 40, researchTime: 15,
      unlocksUnits: [], effect: { alloyCapBonus: 1450, buildSpeedBonus: 0.08 },
    },
    {
      id: 'xy_reserve_depots_2', faction: 'xyntaria', name: 'Federation Reserve Depots II',
      description: '+4,600 Credit cap & +1,850 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['xy_reserve_depots_1'], creditCost: 315, alloyCost: 70, researchTime: 22,
      unlocksUnits: [], effect: { creditCapBonus: 4600, alloyCapBonus: 1850 },
    },
    {
      id: 'xy_field_repair_bays', faction: 'xyntaria', name: 'Mobile Drydock Berths',
      description: '+22% ship repair speed & +950 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['xy_standardized_spares'], creditCost: 330, alloyCost: 80, researchTime: 22,
      unlocksUnits: [], effect: { repairBonus: 0.22, alloyCapBonus: 950 },
    },
    {
      id: 'xy_convoy_charter', faction: 'xyntaria', name: 'Federation Supply Charter',
      description: '+13 Fleet supply cap & -7% fleet upkeep.',
      tier: 2, branch: 'logistics', prereqs: ['xy_orbital_silos'], creditCost: 330, alloyCost: 75, researchTime: 22,
      unlocksUnits: [], effect: { fleetCapBonus: 13, upkeepReduction: 0.07 },
    },
    {
      id: 'xy_sector_treasury', faction: 'xyntaria', name: 'Deep-Sector Reserve Vaults',
      description: '+8,200 Credit cap, +3,100 Alloy cap, & +10% build speed.',
      tier: 3, branch: 'logistics', prereqs: ['xy_reserve_depots_2'], creditCost: 535, alloyCost: 135, researchTime: 30,
      unlocksUnits: [], effect: { creditCapBonus: 8200, alloyCapBonus: 3100, buildSpeedBonus: 0.1 },
    },
    {
      id: 'xy_fleet_command_corps', faction: 'xyntaria', name: 'Federation Quartermaster Corps',
      description: '+21 Fleet supply cap & -10% upkeep.',
      tier: 3, branch: 'logistics', prereqs: ['xy_field_repair_bays', 'xy_convoy_charter'], creditCost: 575, alloyCost: 150, researchTime: 32,
      unlocksUnits: [], effect: { fleetCapBonus: 21, upkeepReduction: 0.1 },
    },
    {
      id: 'xy_emerald_bulwark_chest', faction: 'xyntaria', name: 'Federation Strategic Reserve',
      description: '+14,500 Credit cap, +5,800 Alloy cap, & +25% repair rate.',
      tier: 4, branch: 'logistics', prereqs: ['xy_sector_treasury', 'xy_fleet_command_corps'], creditCost: 855, alloyCost: 255, researchTime: 41,
      unlocksUnits: [], effect: { creditCapBonus: 14500, alloyCapBonus: 5800, repairBonus: 0.25 },
    },

    // --- SYSTEMS (Sensors, Shields, Propulsion) ---
    {
      id: 'xy_longscan_optics', faction: 'xyntaria', name: 'Federation Long-Scan Arrays',
      description: '+14% Sensor detection range across Federation fleets.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 170, alloyCost: 28, researchTime: 14,
      unlocksUnits: [], effect: { sensorBonus: 0.14 },
    },
    {
      id: 'xy_barrier_capacitors_1', faction: 'xyntaria', name: 'Aegis Shield Harmonics I',
      description: '+12% Shield capacity across all Federation vessels.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 200, alloyCost: 44, researchTime: 15,
      unlocksUnits: [], effect: { shieldBonus: 0.12 },
    },
    {
      id: 'xy_wing_propulsion', faction: 'xyntaria', name: 'Vectored Strike Thrusters',
      description: '+13% Starfighter & gunship speed across squadrons.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 185, alloyCost: 35, researchTime: 14,
      unlocksUnits: [], effect: { fighterSpeedBonus: 0.13 },
    },
    {
      id: 'xy_fleet_datalink', faction: 'xyntaria', name: 'Tactical Fleet Datalink',
      description: '+9% Weapon damage & +12% sensor range.',
      tier: 2, branch: 'systems', prereqs: ['xy_longscan_optics'], creditCost: 340, alloyCost: 82, researchTime: 22,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.09, sensorBonus: 0.12 },
    },
    {
      id: 'xy_barrier_capacitors_2', faction: 'xyntaria', name: 'Aegis Shield Harmonics II',
      description: '+18% Shield capacity & +12% dock repair speed.',
      tier: 2, branch: 'systems', prereqs: ['xy_barrier_capacitors_1'], creditCost: 375, alloyCost: 92, researchTime: 24,
      unlocksUnits: [], effect: { shieldBonus: 0.18, repairBonus: 0.12 },
    },
    {
      id: 'xy_coordinated_ecm', faction: 'xyntaria', name: 'Coordinated Sensor Mesh',
      description: '+20% Sensor range & +10% starfighter speed.',
      tier: 3, branch: 'systems', prereqs: ['xy_fleet_datalink', 'xy_wing_propulsion'], creditCost: 520, alloyCost: 132, researchTime: 28,
      unlocksUnits: [], effect: { sensorBonus: 0.2, fighterSpeedBonus: 0.1 },
    },

    // --- HULL & SUPPORT CRUISERS ---
    {
      id: 'xy_composite_bulkheads', faction: 'xyntaria', name: 'Emerald Alloy Bulkheads',
      description: '+12% Armor across all Federation warships.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 205, alloyCost: 48, researchTime: 16,
      unlocksUnits: [], effect: { armorBonus: 0.12 },
    },
    {
      id: 'xy_modular_gantries', faction: 'xyntaria', name: 'Modular Shipyard Slipways',
      description: '+14% Build speed & +10 Fleet supply cap.',
      tier: 2, branch: 'hull', prereqs: ['xy_composite_bulkheads'], creditCost: 360, alloyCost: 90, researchTime: 22,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.14, fleetCapBonus: 10 },
    },
    {
      id: 'xy_providence_barriers', faction: 'xyntaria', name: 'Directional Barrier Projectors',
      description: 'Unlocks Providence Fleet Support Cruiser & +14% shield capacity.',
      tier: 3, branch: 'hull', prereqs: ['xy_barrier_capacitors_2'], creditCost: 560, alloyCost: 155, researchTime: 34,
      unlocksUnits: ['providence'], effect: { shieldBonus: 0.14 },
    },
    {
      id: 'xy_combined_doctrine', faction: 'xyntaria', name: 'Combined-Arms Fleet Integration',
      description: '+12% Weapon damage & +12% armor across capital formations.',
      tier: 3, branch: 'ordnance', prereqs: ['xy_strike_doctrine'], creditCost: 580, alloyCost: 160, researchTime: 32,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.12, armorBonus: 0.12 },
    },
    {
      id: 'xy_ring_escorts', faction: 'xyntaria', name: 'Harmonic Ring Escorts',
      description: 'Unlocks Aegis Ring Corvettes and Relay Monitors for shield and sensor defense.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 230, alloyCost: 46, researchTime: 18,
      unlocksUnits: ['aegis_ring_corvette', 'relay_monitor'], effect: { shieldBonus: 0.08 },
    },
    {
      id: 'xy_breach_cutters', faction: 'xyntaria', name: 'Forward Blade & Cutter Frames',
      description: 'Unlocks Spore Cutters, Talon Gunships, Prism Dart Frigates, and Bastion Scythe Frigates.',
      tier: 1, branch: 'ordnance', prereqs: [], creditCost: 260, alloyCost: 54, researchTime: 20,
      unlocksUnits: ['spore_cutter', 'talon_gunship', 'prism_dart', 'bastion_scythe'], effect: { weaponDamageBonus: 0.08 },
    },
    {
      id: 'xy_conduit_program', faction: 'xyntaria', name: 'Axial Conduit & VLS Cruisers',
      description: 'Commissions Conduit Cruisers and Wedge Breaker Cruisers into line squadrons.',
      tier: 2, branch: 'hull', prereqs: ['xy_cruiser_doctrine'], creditCost: 430, alloyCost: 110, researchTime: 28,
      unlocksUnits: ['conduit_cruiser', 'wedge_breaker'], effect: { armorBonus: 0.08 },
    },
    {
      id: 'xy_siege_frames', faction: 'xyntaria', name: 'Citadel & Ark Capital Keels',
      description: 'Authorizes Monolith Siege Destroyers, Halo Ark Cruisers, and Citadel Behemoths.',
      tier: 3, branch: 'hull', prereqs: ['xy_conduit_program'], creditCost: 760, alloyCost: 225, researchTime: 42,
      unlocksUnits: ['monolith_siege', 'halo_ark', 'citadel_behemoth'], effect: { armorBonus: 0.12, shieldBonus: 0.08 },
    },
    {
      id: 'xy_hive_carriers', faction: 'xyntaria', name: 'Cantilevered Deck & Lance Command',
      description: 'Unlocks Swarm Hive Carriers and Spire Dreadnoughts for heavy strike supremacy.',
      tier: 3, branch: 'command', prereqs: ['xy_carrier_operations'], creditCost: 840, alloyCost: 260, researchTime: 45,
      unlocksUnits: ['swarm_hive', 'spire_dreadnought'], effect: { fighterSpeedBonus: 0.12, fleetCapBonus: 8 },
    },
    {
      id: 'xy_nexus_project', faction: 'xyntaria', name: 'Project Flux Leviathan',
      description: 'Authorizes the Flux Leviathan Flagship and Nexus Sovereign Command Dreadnought.',
      tier: 4, branch: 'command', prereqs: ['xy_sovereign_project', 'xy_hive_carriers'], creditCost: 1290, alloyCost: 425, researchTime: 60,
      unlocksUnits: ['flux_leviathan', 'nexus_sovereign'], effect: { shieldBonus: 0.16, weaponDamageBonus: 0.14 },
    },

    // --- ADMIRAL HIERARCHY COMMISSIONS (Soldiers default -> Pilots -> Admins -> Military Command -> Councils) ---
    {
      id: 'xy_admiral_pilot', faction: 'xyntaria', name: 'Flight Corps Commissions',
      description: 'Unlocks Rank 2 Pilot Admirals (24 Command Pts, +wing & fleet speed).',
      tier: 1, branch: 'command', prereqs: [], creditCost: 180, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], unlocksAdmiralRole: 'pilot', effect: { fighterSpeedBonus: 0.06 },
    },
    {
      id: 'xy_admiral_admin', faction: 'xyntaria', name: 'Federation Admin Commissions',
      description: 'Unlocks Rank 3 Admin Admirals (34 Command Pts, shield & upkeep reduction).',
      tier: 2, branch: 'command', prereqs: ['xy_admiral_pilot'], creditCost: 310, alloyCost: 65, researchTime: 20,
      unlocksUnits: [], unlocksAdmiralRole: 'admin', effect: { upkeepReduction: 0.05 },
    },
    {
      id: 'xy_admiral_command', faction: 'xyntaria', name: 'Military High Command',
      description: 'Unlocks Rank 4 Military Command Admirals (46 Command Pts, high firepower & sensors).',
      tier: 3, branch: 'command', prereqs: ['xy_admiral_admin'], creditCost: 520, alloyCost: 120, researchTime: 28,
      unlocksUnits: [], unlocksAdmiralRole: 'command', effect: { weaponDamageBonus: 0.06 },
    },
    {
      id: 'xy_admiral_gov', faction: 'xyntaria', name: 'Supreme Council Charters',
      description: 'Unlocks Rank 5 Council Admirals (64 Command Pts, elite fleet & morale bonuses).',
      tier: 4, branch: 'command', prereqs: ['xy_admiral_command'], creditCost: 820, alloyCost: 220, researchTime: 36,
      unlocksUnits: [], unlocksAdmiralRole: 'gov', effect: { shieldBonus: 0.06, armorBonus: 0.06 },
    },

    // --- MINOR DOCTRINE NODES (2 per branch) ---
    {
      id: 'xy_minor_hull_1', faction: 'xyntaria', name: 'Tempered Hull Strakes',
      description: 'Minor upgrade: +5% Armor across Federation hulls.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 110, alloyCost: 20, researchTime: 9,
      unlocksUnits: [], effect: { armorBonus: 0.05 },
    },
    {
      id: 'xy_minor_hull_2', faction: 'xyntaria', name: 'Standard Weld Specs',
      description: 'Minor upgrade: +5% Build speed & +5% armor.',
      tier: 2, branch: 'hull', prereqs: ['xy_minor_hull_1'], creditCost: 200, alloyCost: 42, researchTime: 13,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.05, armorBonus: 0.05 },
    },
    {
      id: 'xy_minor_ord_1', faction: 'xyntaria', name: 'Guidance Gyro Trim',
      description: 'Minor upgrade: +4% Weapon damage.',
      tier: 1, branch: 'ordnance', prereqs: [], creditCost: 115, alloyCost: 22, researchTime: 9,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.04 },
    },
    {
      id: 'xy_minor_ord_2', faction: 'xyntaria', name: 'Salvo Fire Cadence',
      description: 'Minor upgrade: +5% Weapon damage & +4% wing speed.',
      tier: 2, branch: 'ordnance', prereqs: ['xy_minor_ord_1'], creditCost: 205, alloyCost: 44, researchTime: 13,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.05, fighterSpeedBonus: 0.04 },
    },
    {
      id: 'xy_minor_cmd_1', faction: 'xyntaria', name: 'Bridge Cross-Training',
      description: 'Minor upgrade: +4 Fleet supply cap.',
      tier: 1, branch: 'command', prereqs: [], creditCost: 110, alloyCost: 18, researchTime: 9,
      unlocksUnits: [], effect: { fleetCapBonus: 4 },
    },
    {
      id: 'xy_minor_cmd_2', faction: 'xyntaria', name: 'Neural Link Calibration',
      description: 'Minor upgrade: +6 Fleet supply cap & +5% sensor range.',
      tier: 2, branch: 'command', prereqs: ['xy_minor_cmd_1'], creditCost: 195, alloyCost: 40, researchTime: 12,
      unlocksUnits: [], effect: { fleetCapBonus: 6, sensorBonus: 0.05 },
    },
    {
      id: 'xy_minor_log_1', faction: 'xyntaria', name: 'Depot Inventory Sync',
      description: 'Minor upgrade: +900 Credit cap & +320 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['xy_reserve_depots_1'], creditCost: 185, alloyCost: 35, researchTime: 12,
      unlocksUnits: [], effect: { creditCapBonus: 900, alloyCapBonus: 320 },
    },
    {
      id: 'xy_minor_log_2', faction: 'xyntaria', name: 'Modular Spare Kits',
      description: 'Minor upgrade: -4% upkeep & +8% dock repair.',
      tier: 3, branch: 'logistics', prereqs: ['xy_minor_log_1'], creditCost: 290, alloyCost: 65, researchTime: 16,
      unlocksUnits: [], effect: { upkeepReduction: 0.04, repairBonus: 0.08 },
    },
    {
      id: 'xy_minor_sys_1', faction: 'xyntaria', name: 'Wideband Array Sweep',
      description: 'Minor upgrade: +7% Sensor range.',
      tier: 2, branch: 'systems', prereqs: ['xy_longscan_optics'], creditCost: 190, alloyCost: 36, researchTime: 12,
      unlocksUnits: [], effect: { sensorBonus: 0.07 },
    },
    {
      id: 'xy_minor_sys_2', faction: 'xyntaria', name: 'Harmonic Shield Trim',
      description: 'Minor upgrade: +6% Shield capacity.',
      tier: 3, branch: 'systems', prereqs: ['xy_minor_sys_1'], creditCost: 310, alloyCost: 70, researchTime: 16,
      unlocksUnits: [], effect: { shieldBonus: 0.06 },
    },
  ],

  dronos: [
    // --- LOGISTICS (Scrap Silos, Zero-Waste Recycling, Salvage Economy) ---
    {
      id: 'dr_scrap_silos_1', faction: 'dronos', name: 'Compacted Scrap Silos I',
      description: '+2,800 Credit cap & +1,000 Alloy cap across Crusade foundries.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 155, alloyCost: 30, researchTime: 13,
      unlocksUnits: [], effect: { creditCapBonus: 2800, alloyCapBonus: 1000 },
    },
    {
      id: 'dr_zero_waste', faction: 'dronos', name: 'Zero-Waste Reclamation',
      description: '-8% fleet upkeep & +1,000 Credit cap via total chassis recycling.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 170, alloyCost: 32, researchTime: 14,
      unlocksUnits: [], effect: { upkeepReduction: 0.08, creditCapBonus: 1000 },
    },
    {
      id: 'dr_slag_bins', faction: 'dronos', name: 'Refractory Ore Bins I',
      description: '+1,600 Alloy cap & +9% shipyard output.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 185, alloyCost: 38, researchTime: 15,
      unlocksUnits: [], effect: { alloyCapBonus: 1600, buildSpeedBonus: 0.09 },
    },
    {
      id: 'dr_scrap_silos_2', faction: 'dronos', name: 'Compacted Scrap Silos II',
      description: '+5,000 Credit cap & +2,100 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['dr_scrap_silos_1'], creditCost: 310, alloyCost: 68, researchTime: 21,
      unlocksUnits: [], effect: { creditCapBonus: 5000, alloyCapBonus: 2100 },
    },
    {
      id: 'dr_welder_drones', faction: 'dronos', name: 'Automated Slag Welders',
      description: '+25% repair rate & +1,100 Alloy cap across orbital docks.',
      tier: 2, branch: 'logistics', prereqs: ['dr_zero_waste'], creditCost: 325, alloyCost: 78, researchTime: 22,
      unlocksUnits: [], effect: { repairBonus: 0.25, alloyCapBonus: 1100 },
    },
    {
      id: 'dr_freight_dispatch', faction: 'dronos', name: 'LOG-412 Freight Protocols',
      description: '+14 Fleet supply cap & -8% fleet upkeep.',
      tier: 2, branch: 'logistics', prereqs: ['dr_slag_bins'], creditCost: 330, alloyCost: 75, researchTime: 22,
      unlocksUnits: [], effect: { fleetCapBonus: 14, upkeepReduction: 0.08 },
    },
    {
      id: 'dr_foundry_vaults', faction: 'dronos', name: 'Deep-Core Reserve Pits',
      description: '+9,000 Credit cap, +3,600 Alloy cap, & +12% build speed.',
      tier: 3, branch: 'logistics', prereqs: ['dr_scrap_silos_2'], creditCost: 530, alloyCost: 135, researchTime: 29,
      unlocksUnits: [], effect: { creditCapBonus: 9000, alloyCapBonus: 3600, buildSpeedBonus: 0.12 },
    },
    {
      id: 'dr_harvest_grid', faction: 'dronos', name: 'Endless Salvage Logistics',
      description: '+22 Fleet supply cap & -10% upkeep.',
      tier: 3, branch: 'logistics', prereqs: ['dr_welder_drones', 'dr_freight_dispatch'], creditCost: 565, alloyCost: 150, researchTime: 31,
      unlocksUnits: [], effect: { fleetCapBonus: 22, upkeepReduction: 0.1 },
    },
    {
      id: 'dr_purge_reservoir', faction: 'dronos', name: 'Crusade War Reservoir',
      description: '+15,500 Credit cap, +6,200 Alloy cap, & +28% dock repair speed.',
      tier: 4, branch: 'logistics', prereqs: ['dr_foundry_vaults', 'dr_harvest_grid'], creditCost: 850, alloyCost: 255, researchTime: 40,
      unlocksUnits: [], effect: { creditCapBonus: 15500, alloyCapBonus: 6200, repairBonus: 0.28 },
    },

    // --- SYSTEMS (Diagnostic Sensors, Welded Shields, Thruster Pods) ---
    {
      id: 'dr_diagnostic_ping', faction: 'dronos', name: 'Telemetry Ping Arrays',
      description: '+14% Sensor detection range across industrial hulls.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 165, alloyCost: 28, researchTime: 13,
      unlocksUnits: [], effect: { sensorBonus: 0.14 },
    },
    {
      id: 'dr_arc_deflectors_1', faction: 'dronos', name: 'Industrial Arc Shields I',
      description: '+11% Shield capacity across shielded Crusade vessels.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 195, alloyCost: 42, researchTime: 15,
      unlocksUnits: [], effect: { shieldBonus: 0.11 },
    },
    {
      id: 'dr_rig_thrusters', faction: 'dronos', name: 'Salvaged Nozzle Thrusters',
      description: '+14% Starfighter & bomber speed across Scythe and Torrent wings.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 180, alloyCost: 34, researchTime: 14,
      unlocksUnits: [], effect: { fighterSpeedBonus: 0.14 },
    },
    {
      id: 'dr_predictive_attrition', faction: 'dronos', name: 'CPU-502 Targeting Matrix',
      description: '+10% Weapon damage & +12% sensor range.',
      tier: 2, branch: 'systems', prereqs: ['dr_diagnostic_ping'], creditCost: 345, alloyCost: 85, researchTime: 22,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.1, sensorBonus: 0.12 },
    },
    {
      id: 'dr_arc_deflectors_2', faction: 'dronos', name: 'Industrial Arc Shields II',
      description: '+16% Shield capacity & +12% repair speed.',
      tier: 2, branch: 'systems', prereqs: ['dr_arc_deflectors_1'], creditCost: 370, alloyCost: 92, researchTime: 24,
      unlocksUnits: [], effect: { shieldBonus: 0.16, repairBonus: 0.12 },
    },
    {
      id: 'dr_signal_relay', faction: 'dronos', name: 'Asset-001 Signal Hardening',
      description: '+20% Sensor clarity & +10% strike craft velocity.',
      tier: 3, branch: 'systems', prereqs: ['dr_predictive_attrition', 'dr_rig_thrusters'], creditCost: 520, alloyCost: 132, researchTime: 28,
      unlocksUnits: [], effect: { sensorBonus: 0.2, fighterSpeedBonus: 0.1 },
    },

    // --- HULL EXPANSIONS (Industrial Bulkheads, Siege Cruisers, Battlecruisers) ---
    {
      id: 'dr_slag_plating', faction: 'dronos', name: 'Welded Slag Bulkheads',
      description: '+14% Armor plating across all Crusade warships.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 205, alloyCost: 48, researchTime: 16,
      unlocksUnits: [], effect: { armorBonus: 0.14 },
    },
    {
      id: 'dr_siege_cruisers', faction: 'dronos', name: 'Siege Barge Conversion',
      description: 'Unlocks CRS-19 Siege and CRS-20 Striker cruisers.',
      tier: 2, branch: 'hull', prereqs: ['dr_cruiser_chassis', 'dr_slag_plating'], creditCost: 425, alloyCost: 108, researchTime: 26,
      unlocksUnits: ['crs_19_siege', 'crs_20_striker'], effect: { armorBonus: 0.1 },
    },
    {
      id: 'dr_battlecruisers_a', faction: 'dronos', name: 'Heavy Quarry Battlecruisers',
      description: 'Unlocks BCR-21 Canoneer, BCR-22 Furnace, and BCR-23 Sniper.',
      tier: 3, branch: 'hull', prereqs: ['dr_siege_cruisers'], creditCost: 760, alloyCost: 225, researchTime: 40,
      unlocksUnits: ['bcr_21_canoneer', 'bcr_22_furnace', 'bcr_23_sniper'], effect: { armorBonus: 0.12 },
    },
    {
      id: 'dr_drydock_overhaul', faction: 'dronos', name: 'EWR-876 Retrofitting Bays',
      description: '+16% Build speed & +12 Fleet supply cap.',
      tier: 3, branch: 'hull', prereqs: ['dr_siege_cruisers'], creditCost: 540, alloyCost: 145, researchTime: 30,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.16, fleetCapBonus: 12 },
    },

    // --- ORDNANCE EXPANSIONS (Railguns, Thermal Slag, Missile Battlecruisers) ---
    {
      id: 'dr_sabot_loads', faction: 'dronos', name: 'Depleted-Slag Sabots',
      description: '+11% Weapon damage across all railgun and kinetic batteries.',
      tier: 2, branch: 'ordnance', prereqs: ['dr_destroyer_line'], creditCost: 355, alloyCost: 85, researchTime: 23,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.11 },
    },
    {
      id: 'dr_thermal_mix', faction: 'dronos', name: 'Superheated Slag Charges',
      description: '+12% Weapon damage & +8% shield resistance.',
      tier: 2, branch: 'ordnance', prereqs: ['dr_rail_destroyers'], creditCost: 410, alloyCost: 102, researchTime: 25,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.12, shieldBonus: 0.08 },
    },
    {
      id: 'dr_battlecruisers_b', faction: 'dronos', name: 'Siege Artillery Battlecruisers',
      description: 'Unlocks BCR-24 Blaster, BCR-25 Launcher, and BCR-26 Foundry.',
      tier: 3, branch: 'ordnance', prereqs: ['dr_rail_destroyers', 'dr_thermal_mix'], creditCost: 785, alloyCost: 235, researchTime: 42,
      unlocksUnits: ['bcr_24_blaster', 'bcr_25_launcher', 'bcr_26_foundry'], effect: { weaponDamageBonus: 0.1 },
    },

    // --- COMMAND EXPANSIONS (High Command Designations) ---
    {
      id: 'dr_admiral_pilot', faction: 'dronos', name: 'Swarm Relay Protocols',
      description: 'Unlocks Rank 2 Pilot Units (24 Command Pts, +wing & fleet speed).',
      tier: 1, branch: 'command', prereqs: [], creditCost: 180, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], unlocksAdmiralRole: 'pilot', effect: { fighterSpeedBonus: 0.06 },
    },
    {
      id: 'dr_admiral_admin', faction: 'dronos', name: 'Dispatch Overseer Links',
      description: 'Unlocks Rank 3 Dispatch Units (34 Command Pts, shield & upkeep reduction).',
      tier: 2, branch: 'command', prereqs: ['dr_admiral_pilot'], creditCost: 310, alloyCost: 65, researchTime: 20,
      unlocksUnits: [], unlocksAdmiralRole: 'admin', effect: { upkeepReduction: 0.05 },
    },
    {
      id: 'dr_admiral_command', faction: 'dronos', name: 'War Council Uplinks',
      description: 'Unlocks Rank 4 War Council Marshals (46 Command Pts, high firepower & sensors).',
      tier: 3, branch: 'command', prereqs: ['dr_admiral_admin'], creditCost: 520, alloyCost: 120, researchTime: 28,
      unlocksUnits: [], unlocksAdmiralRole: 'command', effect: { weaponDamageBonus: 0.06 },
    },
    {
      id: 'dr_admiral_gov', faction: 'dronos', name: 'Prophet Signal Authority',
      description: 'Unlocks Rank 5 Asset-001 Command Nodes (64 Command Pts, elite fleet bonuses).',
      tier: 4, branch: 'command', prereqs: ['dr_admiral_command'], creditCost: 820, alloyCost: 220, researchTime: 36,
      unlocksUnits: [], unlocksAdmiralRole: 'gov', effect: { shieldBonus: 0.06, armorBonus: 0.06 },
    },

    // --- MINOR DOCTRINE NODES (2 per branch) ---
    {
      id: 'dr_minor_hull_1', faction: 'dronos', name: 'Bolted Scrap Gussets',
      description: 'Minor upgrade: +5% Armor on all industrial hulls.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 105, alloyCost: 20, researchTime: 9,
      unlocksUnits: [], effect: { armorBonus: 0.05 },
    },
    {
      id: 'dr_minor_hull_2', faction: 'dronos', name: 'Rapid Weld Jigs',
      description: 'Minor upgrade: +6% Build speed & +4% armor.',
      tier: 2, branch: 'hull', prereqs: ['dr_minor_hull_1'], creditCost: 195, alloyCost: 40, researchTime: 12,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.06, armorBonus: 0.04 },
    },
    {
      id: 'dr_minor_ord_1', faction: 'dronos', name: 'Hot-Load Propellants',
      description: 'Minor upgrade: +4% Weapon damage.',
      tier: 1, branch: 'ordnance', prereqs: [], creditCost: 110, alloyCost: 22, researchTime: 9,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.04 },
    },
    {
      id: 'dr_minor_ord_2', faction: 'dronos', name: 'Rail Coil Shims',
      description: 'Minor upgrade: +5% Weapon damage & +4% wing speed.',
      tier: 2, branch: 'ordnance', prereqs: ['dr_minor_ord_1'], creditCost: 200, alloyCost: 42, researchTime: 12,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.05, fighterSpeedBonus: 0.04 },
    },
    {
      id: 'dr_minor_cmd_1', faction: 'dronos', name: 'Relay Node Sync',
      description: 'Minor upgrade: +5 Fleet supply cap.',
      tier: 1, branch: 'command', prereqs: [], creditCost: 105, alloyCost: 18, researchTime: 9,
      unlocksUnits: [], effect: { fleetCapBonus: 5 },
    },
    {
      id: 'dr_minor_cmd_2', faction: 'dronos', name: 'Swarm Queue Routing',
      description: 'Minor upgrade: +6 Fleet supply cap & +5% sensor range.',
      tier: 2, branch: 'command', prereqs: ['dr_minor_cmd_1'], creditCost: 190, alloyCost: 38, researchTime: 12,
      unlocksUnits: [], effect: { fleetCapBonus: 6, sensorBonus: 0.05 },
    },
    {
      id: 'dr_minor_log_1', faction: 'dronos', name: 'Compressed Ore Hoppers',
      description: 'Minor upgrade: +1,000 Credit cap & +400 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['dr_scrap_silos_1'], creditCost: 180, alloyCost: 34, researchTime: 12,
      unlocksUnits: [], effect: { creditCapBonus: 1000, alloyCapBonus: 400 },
    },
    {
      id: 'dr_minor_log_2', faction: 'dronos', name: 'Reclaimed Pipe Fittings',
      description: 'Minor upgrade: -4% upkeep & +9% repair rate.',
      tier: 3, branch: 'logistics', prereqs: ['dr_minor_log_1'], creditCost: 280, alloyCost: 62, researchTime: 15,
      unlocksUnits: [], effect: { upkeepReduction: 0.04, repairBonus: 0.09 },
    },
    {
      id: 'dr_minor_sys_1', faction: 'dronos', name: 'Hardened Ping Antennas',
      description: 'Minor upgrade: +8% Sensor range.',
      tier: 2, branch: 'systems', prereqs: ['dr_diagnostic_ping'], creditCost: 185, alloyCost: 35, researchTime: 12,
      unlocksUnits: [], effect: { sensorBonus: 0.08 },
    },
    {
      id: 'dr_minor_sys_2', faction: 'dronos', name: 'Welded Arc Capacitors',
      description: 'Minor upgrade: +6% Shield capacity.',
      tier: 3, branch: 'systems', prereqs: ['dr_minor_sys_1'], creditCost: 300, alloyCost: 68, researchTime: 15,
      unlocksUnits: [], effect: { shieldBonus: 0.06 },
    },
  ],

  kurax: [
    // --- LOGISTICS (Bio-Slag Vats, Spore Vaults, Metabolic Economy) ---
    {
      id: 'kr_spore_vaults_1', faction: 'kurax', name: 'Brood-Node Incubators I',
      description: '+2,800 Credit cap & +1,000 Alloy cap via living spore-vaults.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 155, alloyCost: 30, researchTime: 13,
      unlocksUnits: [], effect: { creditCapBonus: 2800, alloyCapBonus: 1000 },
    },
    {
      id: 'kr_slag_digestion', faction: 'kurax', name: 'Slag-Digesting Siphons',
      description: '-8% brood upkeep & +1,100 Credit cap from rendered battle-slag.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 170, alloyCost: 32, researchTime: 14,
      unlocksUnits: [], effect: { upkeepReduction: 0.08, creditCapBonus: 1100 },
    },
    {
      id: 'kr_auger_roots', faction: 'kurax', name: 'Auger-Root Extractors I',
      description: '+1,600 Alloy cap & +9% hatchery growth speed.',
      tier: 1, branch: 'logistics', prereqs: [], creditCost: 185, alloyCost: 38, researchTime: 15,
      unlocksUnits: [], effect: { alloyCapBonus: 1600, buildSpeedBonus: 0.09 },
    },
    {
      id: 'kr_spore_vaults_2', faction: 'kurax', name: 'Brood-Node Incubators II',
      description: '+5,000 Credit cap & +2,100 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['kr_spore_vaults_1'], creditCost: 310, alloyCost: 68, researchTime: 21,
      unlocksUnits: [], effect: { creditCapBonus: 5000, alloyCapBonus: 2100 },
    },
    {
      id: 'kr_graft_tenders', faction: 'kurax', name: 'Ichor Graft-Mending',
      description: '+26% hull regeneration & +1,100 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['kr_slag_digestion'], creditCost: 325, alloyCost: 78, researchTime: 22,
      unlocksUnits: [], effect: { repairBonus: 0.26, alloyCapBonus: 1100 },
    },
    {
      id: 'kr_rift_anchorage', faction: 'kurax', name: 'Rift-Anchor Conduits',
      description: '+14 Fleet supply cap & -8% upkeep.',
      tier: 2, branch: 'logistics', prereqs: ['kr_auger_roots'], creditCost: 330, alloyCost: 75, researchTime: 22,
      unlocksUnits: [], effect: { fleetCapBonus: 14, upkeepReduction: 0.08 },
    },
    {
      id: 'kr_maw_reservoir', faction: 'kurax', name: 'Abyssal Slurry Vats',
      description: '+9,000 Credit cap, +3,600 Alloy cap, & +12% growth speed.',
      tier: 3, branch: 'logistics', prereqs: ['kr_spore_vaults_2'], creditCost: 530, alloyCost: 135, researchTime: 29,
      unlocksUnits: [], effect: { creditCapBonus: 9000, alloyCapBonus: 3600, buildSpeedBonus: 0.12 },
    },
    {
      id: 'kr_swarm_logistics', faction: 'kurax', name: 'Endless Brood-Tide',
      description: '+22 Fleet supply cap & -10% upkeep.',
      tier: 3, branch: 'logistics', prereqs: ['kr_graft_tenders', 'kr_rift_anchorage'], creditCost: 565, alloyCost: 150, researchTime: 31,
      unlocksUnits: [], effect: { fleetCapBonus: 22, upkeepReduction: 0.1 },
    },
    {
      id: 'kr_rift_citadel_reserve', faction: 'kurax', name: 'Spore-Bloom Reserve',
      description: '+15,500 Credit cap, +6,200 Alloy cap, & +28% graft repair.',
      tier: 4, branch: 'logistics', prereqs: ['kr_maw_reservoir', 'kr_swarm_logistics'], creditCost: 850, alloyCost: 255, researchTime: 40,
      unlocksUnits: [], effect: { creditCapBonus: 15500, alloyCapBonus: 6200, repairBonus: 0.28 },
    },

    // --- SYSTEMS (Membrane Sensors, Ossuary Shields, Bio-Thrusters) ---
    {
      id: 'kr_membrane_spires', faction: 'kurax', name: 'Membrane Sensor Spires',
      description: '+14% Sensor range across translucent bio-telemetry sails.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 165, alloyCost: 28, researchTime: 13,
      unlocksUnits: [], effect: { sensorBonus: 0.14 },
    },
    {
      id: 'kr_ossuary_shields_1', faction: 'kurax', name: 'Ossuary Shield Relays I',
      description: '+12% Violet harmonic shield capacity on Kurax broods.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 195, alloyCost: 42, researchTime: 15,
      unlocksUnits: [], effect: { shieldBonus: 0.12 },
    },
    {
      id: 'kr_rift_flutter', faction: 'kurax', name: 'Rift-Vent Propulsion',
      description: '+14% Starfighter & interceptor velocity.',
      tier: 1, branch: 'systems', prereqs: [], creditCost: 180, alloyCost: 34, researchTime: 14,
      unlocksUnits: [], effect: { fighterSpeedBonus: 0.14 },
    },
    {
      id: 'kr_void_echo_array', faction: 'kurax', name: 'Void-Echo Harmonics',
      description: '+10% Weapon damage & +12% sensor range.',
      tier: 2, branch: 'systems', prereqs: ['kr_membrane_spires'], creditCost: 345, alloyCost: 85, researchTime: 22,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.1, sensorBonus: 0.12 },
    },
    {
      id: 'kr_ossuary_shields_2', faction: 'kurax', name: 'Ossuary Shield Relays II',
      description: '+17% Shield capacity & +12% repair rate.',
      tier: 2, branch: 'systems', prereqs: ['kr_ossuary_shields_1'], creditCost: 370, alloyCost: 92, researchTime: 24,
      unlocksUnits: [], effect: { shieldBonus: 0.17, repairBonus: 0.12 },
    },
    {
      id: 'kr_sail_lattice', faction: 'kurax', name: 'Sail-Lattice Drift-Weir',
      description: '+20% Sensor clarity & +10% swarm wing speed.',
      tier: 3, branch: 'systems', prereqs: ['kr_void_echo_array', 'kr_rift_flutter'], creditCost: 520, alloyCost: 132, researchTime: 28,
      unlocksUnits: [], effect: { sensorBonus: 0.2, fighterSpeedBonus: 0.1 },
    },

    // --- HULL EXPANSIONS (Basalt Chitin, Capitals) ---
    {
      id: 'kr_basalt_chitin', faction: 'kurax', name: 'Basalt-Bone Ossification',
      description: '+14% Armor plating across all Kurax vessels.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 205, alloyCost: 48, researchTime: 16,
      unlocksUnits: [], effect: { armorBonus: 0.14 },
    },
    {
      id: 'kr_cathedral_keels', faction: 'kurax', name: 'Rib-Vault Metamorphosis',
      description: 'Unlocks Vor-Oss, Kel-Rax, and Mor-Oss capital husks.',
      tier: 3, branch: 'hull', prereqs: ['kr_chitin_cruisers', 'kr_basalt_chitin'], creditCost: 760, alloyCost: 225, researchTime: 40,
      unlocksUnits: ['vor_oss', 'kel_rax', 'mor_oss'], effect: { armorBonus: 0.12 },
    },
    {
      id: 'kr_ring_yards', faction: 'kurax', name: 'Calcification Ring Yards',
      description: '+16% Build speed & +12 Fleet supply cap.',
      tier: 3, branch: 'hull', prereqs: ['kr_chitin_cruisers'], creditCost: 540, alloyCost: 145, researchTime: 30,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.16, fleetCapBonus: 12 },
    },

    // --- ORDNANCE EXPANSIONS (Spore Barrage, Rift Beams, Siege Capitals) ---
    {
      id: 'kr_acid_glands', faction: 'kurax', name: 'Corrosive Spore Envelopes',
      description: '+11% Weapon damage across all bio-ordnance.',
      tier: 2, branch: 'ordnance', prereqs: ['kr_rift_strands'], creditCost: 355, alloyCost: 85, researchTime: 23,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.11 },
    },
    {
      id: 'kr_violet_lances', faction: 'kurax', name: 'Focused Rift-Lances',
      description: '+12% Weapon damage & +8% shield resistance.',
      tier: 2, branch: 'ordnance', prereqs: ['kr_magma_ichor'], creditCost: 410, alloyCost: 102, researchTime: 25,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.12, shieldBonus: 0.08 },
    },
    {
      id: 'kr_siege_capitals', faction: 'kurax', name: 'Apex Siege Metamorphs',
      description: 'Unlocks Mal-Oss, Vex-Vec, and Sil-Rax dreadnoughts.',
      tier: 3, branch: 'ordnance', prereqs: ['kr_magma_ichor', 'kr_violet_lances'], creditCost: 785, alloyCost: 235, researchTime: 42,
      unlocksUnits: ['mal_oss', 'vex_vec', 'sil_rax'], effect: { weaponDamageBonus: 0.1 },
    },

    // --- COMMAND EXPANSIONS (Brood-Seer & Warden Castes) ---
    {
      id: 'kr_admiral_pilot', faction: 'kurax', name: 'Skitter-Kin Instincts',
      description: 'Unlocks Rank 2 Latch-Pilots (24 Command Pts, +wing & fleet speed).',
      tier: 1, branch: 'command', prereqs: [], creditCost: 180, alloyCost: 30, researchTime: 14,
      unlocksUnits: [], unlocksAdmiralRole: 'pilot', effect: { fighterSpeedBonus: 0.06 },
    },
    {
      id: 'kr_admiral_admin', faction: 'kurax', name: 'Spore-Archivist Synapses',
      description: 'Unlocks Rank 3 Brood-Curators (34 Command Pts, shield & upkeep reduction).',
      tier: 2, branch: 'command', prereqs: ['kr_admiral_pilot'], creditCost: 310, alloyCost: 65, researchTime: 20,
      unlocksUnits: [], unlocksAdmiralRole: 'admin', effect: { upkeepReduction: 0.05 },
    },
    {
      id: 'kr_admiral_command', faction: 'kurax', name: 'Carapace Warden Choir',
      description: 'Unlocks Rank 4 Carapace Wardens (46 Command Pts, high firepower & sensors).',
      tier: 3, branch: 'command', prereqs: ['kr_admiral_admin'], creditCost: 520, alloyCost: 120, researchTime: 28,
      unlocksUnits: [], unlocksAdmiralRole: 'command', effect: { weaponDamageBonus: 0.06 },
    },
    {
      id: 'kr_admiral_gov', faction: 'kurax', name: 'Brood-Seer Prescience',
      description: 'Unlocks Rank 5 Brood-Seers (64 Command Pts, elite fleet bonuses).',
      tier: 4, branch: 'command', prereqs: ['kr_admiral_command'], creditCost: 820, alloyCost: 220, researchTime: 36,
      unlocksUnits: [], unlocksAdmiralRole: 'gov', effect: { shieldBonus: 0.06, armorBonus: 0.06 },
    },

    // --- MINOR DOCTRINE NODES (2 per branch) ---
    {
      id: 'kr_minor_hull_1', faction: 'kurax', name: 'Calcified Rib-Bracing',
      description: 'Minor upgrade: +5% Armor on all living hulls.',
      tier: 1, branch: 'hull', prereqs: [], creditCost: 105, alloyCost: 20, researchTime: 9,
      unlocksUnits: [], effect: { armorBonus: 0.05 },
    },
    {
      id: 'kr_minor_hull_2', faction: 'kurax', name: 'Rapid Shedding Jigs',
      description: 'Minor upgrade: +6% Growth speed & +4% armor.',
      tier: 2, branch: 'hull', prereqs: ['kr_minor_hull_1'], creditCost: 195, alloyCost: 40, researchTime: 12,
      unlocksUnits: [], effect: { buildSpeedBonus: 0.06, armorBonus: 0.04 },
    },
    {
      id: 'kr_minor_ord_1', faction: 'kurax', name: 'Pressurized Ichor Sacs',
      description: 'Minor upgrade: +4% Weapon damage.',
      tier: 1, branch: 'ordnance', prereqs: [], creditCost: 110, alloyCost: 22, researchTime: 9,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.04 },
    },
    {
      id: 'kr_minor_ord_2', faction: 'kurax', name: 'Barbed Spine Tips',
      description: 'Minor upgrade: +5% Weapon damage & +4% wing speed.',
      tier: 2, branch: 'ordnance', prereqs: ['kr_minor_ord_1'], creditCost: 200, alloyCost: 42, researchTime: 12,
      unlocksUnits: [], effect: { weaponDamageBonus: 0.05, fighterSpeedBonus: 0.04 },
    },
    {
      id: 'kr_minor_cmd_1', faction: 'kurax', name: 'Harmonic Pheromone Sync',
      description: 'Minor upgrade: +5 Fleet supply cap.',
      tier: 1, branch: 'command', prereqs: [], creditCost: 105, alloyCost: 18, researchTime: 9,
      unlocksUnits: [], effect: { fleetCapBonus: 5 },
    },
    {
      id: 'kr_minor_cmd_2', faction: 'kurax', name: 'Choir Node Resonance',
      description: 'Minor upgrade: +6 Fleet supply cap & +5% sensor range.',
      tier: 2, branch: 'command', prereqs: ['kr_minor_cmd_1'], creditCost: 190, alloyCost: 38, researchTime: 12,
      unlocksUnits: [], effect: { fleetCapBonus: 6, sensorBonus: 0.05 },
    },
    {
      id: 'kr_minor_log_1', faction: 'kurax', name: 'Expanded Slurry Bladders',
      description: 'Minor upgrade: +1,000 Credit cap & +400 Alloy cap.',
      tier: 2, branch: 'logistics', prereqs: ['kr_spore_vaults_1'], creditCost: 180, alloyCost: 34, researchTime: 12,
      unlocksUnits: [], effect: { creditCapBonus: 1000, alloyCapBonus: 400 },
    },
    {
      id: 'kr_minor_log_2', faction: 'kurax', name: 'Siphoned Bio-Filaments',
      description: 'Minor upgrade: -4% upkeep & +9% repair rate.',
      tier: 3, branch: 'logistics', prereqs: ['kr_minor_log_1'], creditCost: 280, alloyCost: 62, researchTime: 15,
      unlocksUnits: [], effect: { upkeepReduction: 0.04, repairBonus: 0.09 },
    },
    {
      id: 'kr_minor_sys_1', faction: 'kurax', name: 'Acoustic Tendril Array',
      description: 'Minor upgrade: +8% Sensor range.',
      tier: 2, branch: 'systems', prereqs: ['kr_membrane_spires'], creditCost: 185, alloyCost: 35, researchTime: 12,
      unlocksUnits: [], effect: { sensorBonus: 0.08 },
    },
    {
      id: 'kr_minor_sys_2', faction: 'kurax', name: 'Harmonic Bone Capacitors',
      description: 'Minor upgrade: +6% Shield capacity.',
      tier: 3, branch: 'systems', prereqs: ['kr_minor_sys_1'], creditCost: 300, alloyCost: 68, researchTime: 15,
      unlocksUnits: [], effect: { shieldBonus: 0.06 },
    },
  ],
};
