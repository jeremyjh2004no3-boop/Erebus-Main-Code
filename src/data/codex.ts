import type { FactionId } from './types';
import { FACTIONS } from './factions';
import { UNITS } from './units';
import { SECTOR_BY_ID } from './galaxy';
import { TECH_TREE } from './techTree';
import { ADMIRAL_HIERARCHY, ADMIRAL_HIERARCHY_ORDER } from '../engine/admirals';

export type CodexTabId = 'overview' | FactionId;

export type CodexChapterId =
  | 'overview'
  | 'history'
  | 'doctrine'
  | 'command'
  | 'vessels';

export interface CodexTimelineEvent {
  id: string;
  year: string;
  era: string;
  title: string;
  location: string;
  summary: string;
  detail: string;
  factionRef?: FactionId;
}

export interface CodexDoctrinePillar {
  id: string;
  index: string;
  title: string;
  discipline: string;
  summary: string;
  analysis: string;
  fieldApplication: string;
  relatedTechIds: string[];
  metrics: { label: string; value: string }[];
}

export interface CodexKeyFigure {
  id: string;
  name: string;
  title: string;
  rankRole: 'soldier' | 'pilot' | 'admin' | 'command' | 'gov';
  portraitSrc: string;
  station: string;
  bio: string;
  quote: string;
}

export interface CodexVesselEntry {
  unitId: string;
  classification: string;
  operationalNote: string;
  historicalRecord: string;
}

export interface CodexAccessionField {
  label: string;
  value: string;
}

export interface CodexFactionDossier {
  id: FactionId;
  catalogCode: string;
  title: string;
  shortName: string;
  kicker: string;
  motto: string;
  mottoAttribution: string;
  accentHex: string;
  secondaryHex: string;
  homeworldId: string;
  plateCaption: string;
  leadSummary: string;
  accession: CodexAccessionField[];
  overviewParagraphs: string[];
  governanceNote: string;
  strengths: string[];
  vulnerabilities: string[];
  doctrineProfile: {
    armor: number;
    shields: number;
    firepower: number;
    mobility: number;
    automation: number;
    sensors: number;
  };
  timeline: CodexTimelineEvent[];
  doctrines: CodexDoctrinePillar[];
  figures: CodexKeyFigure[];
  vessels: CodexVesselEntry[];
}

export interface CodexWorldHighlight {
  sectorId: string;
  strategicSignificance: string;
  contestedBy: string;
}

export interface CodexOverviewArchive {
  catalogCode: string;
  title: string;
  kicker: string;
  epigraph: string;
  epigraphSource: string;
  plateCaption: string;
  leadParagraphs: string[];
  chronology: CodexTimelineEvent[];
  keyWorlds: CodexWorldHighlight[];
  doctrineComparison: {
    dimension: string;
    thanaric: string;
    xyntaria: string;
    vanati: string;
    dronos: string;
  }[];
  commandHierarchyNote: string;
}

export interface CodexSearchResult {
  id: string;
  tab: CodexTabId;
  chapter: CodexChapterId | 'worlds';
  category: string;
  title: string;
  snippet: string;
  factionLabel: string;
}

export const CODEX_OVERVIEW: CodexOverviewArchive = {
  catalogCode: 'Erebus Archival Index · Vol. IV',
  title: 'The Erebus Expanse',
  kicker: 'Strategic Survey · Forty-Eight Star Sectors',
  epigraph:
    'Three organic banners quarrel over the Core while the scrap yards wake in the dark north. When Asset-001 sent the diagnostic packet, forty-eight hours broke an empire.',
  epigraphSource: 'Intercepted Foundry Telemetry Log, Cycle 261',
  plateCaption:
    'Fig. 1 — Survey plate of the Erebus Core dark-matter basin and the four converging transit arcs.',
  leadParagraphs: [
    'Bounded by dense mineral asteroid belts and linked by forty-eight navigable hyperlane junctions, the Erebus Expanse now lies fractured between four irreconcilable naval powers. The Thanaric Empire, United Federation of Xyntaria, and Vanati Republic spent a century fortifying border worlds—never imagining their condemned Class-IV labor rigs would seize the northern slag foundries and declare organic life itself obsolete.',
    'Today the balance of power turns on logistics, orbital shipyards, and command doctrine. No single shipyard can sustain a fleet without secured moons and forward relay stations, and no armada can hold the line without commissioned Admirals—or Dronos signal nodes—anchoring morale from the rear.',
  ],
  chronology: [
    {
      id: 'era_first_relay',
      year: 'Cycle 162',
      era: 'Expansion Era',
      title: 'The First Relay Survey',
      location: 'Erebus Core & Helios Drift',
      summary:
        'Autonomous Vanati pathfinders map the central trade lanes linking all three outer marches.',
      detail:
        'Before permanent navies arrived, independent freight guilds traded isotopes across Helios Drift using deep-space beacons built by the nascent Vanati Republic. The beacons later became the exact hyperlane choke points disputed by modern battlefleets.',
      factionRef: 'vanati',
    },
    {
      id: 'era_iron_charter',
      year: 'Cycle 194',
      era: 'Consolidation Era',
      title: 'Fortification of Iron Gate',
      location: 'Iron Gate',
      summary:
        'Thanaric Imperial engineers seal the western corridor with orbital artillery rings.',
      detail:
        'Declaring western mineral claims sovereign Crown holdings, the Thanaric Imperial Navy constructed heavy drydock citadels at Aurelia Citadel and ringed Iron Gate with siege batteries. The move ended free transit for neutral merchant convoys.',
      factionRef: 'thanaric',
    },
    {
      id: 'era_neural_accord',
      year: 'Cycle 218',
      era: 'Consolidation Era',
      title: 'Signing of the Verdant Charter',
      location: 'Verdant Bastion',
      summary:
        'Seven frontier colonies ratify mutual defense under the United Federation of Xyntaria.',
      detail:
        'Facing pressure from both eastern trade monopolies and western tax fleets, southern frontier worlds integrated their planetary defense grids into a shared neural telemetry network centered at Verdant Bastion.',
      factionRef: 'xyntaria',
    },
    {
      id: 'era_obsidian_skirmish',
      year: 'Cycle 241',
      era: 'Brinkmanship Era',
      title: 'The Obsidian Maw Incident',
      location: 'Obsidian Maw',
      summary:
        'A three-way salvage standoff ends in the destruction of four line cruisers and the end of peace.',
      detail:
        'When derelict heavy hulls surfaced inside the dark-matter basin at Obsidian Maw, survey detachments from Thanaric, Xyntaria, and Vanati opened fire simultaneously inside a sensor-blackout squall. The resulting diplomatic rupture collapsed the Joint Cartographic Treaty.',
      factionRef: 'xyntaria',
    },
    {
      id: 'era_command_reform',
      year: 'Cycle 254',
      era: 'Total War Era',
      title: 'Universal Command Ship Edicts',
      location: 'All Three Capitals',
      summary:
        'All three admiralties tie fleet command capacity directly to commissioned flag officers.',
      detail:
        'After catastrophic early battles revealed how leaderless squadrons disintegrated under fire, every power codified a five-tier officer ladder—from frontline Infantry officers up to Supreme Council delegates—each sailing aboard a lightly armed, morale-sustaining Command Ship.',
    },
    {
      id: 'era_erebus_war',
      year: 'Cycle 261',
      era: 'Current Campaign',
      title: 'Opening of the Forty-Eight-World War',
      location: 'Erebus Expanse',
      summary:
        'Full fleet mobilization begins along every border world separating the four capitals.',
      detail:
        'Neutral mining worlds now stand unguarded between armored Imperial dreadnought columns, shield-linked Federation task forces, automated Vanati carrier wings, and Dronos Crusade industrial fleets descending from the northern rim. Whichever power unites the Expanse will dictate orbital law for the next century.',
    },
  ],
  keyWorlds: [
    {
      sectorId: 'thanaric_prime',
      strategicSignificance: 'Primary drydock foundry and seat of Imperial High Command.',
      contestedBy: 'Thanaric Sovereign Homeworld',
    },
    {
      sectorId: 'xyntaria_prime',
      strategicSignificance: 'Central neural telemetry hub and Federation naval academy.',
      contestedBy: 'Xyntaria Sovereign Homeworld',
    },
    {
      sectorId: 'vanati_prime',
      strategicSignificance: 'Automated orbital assembly rings powering Republic carrier production.',
      contestedBy: 'Vanati Sovereign Homeworld',
    },
    {
      sectorId: 'dronos_prime',
      strategicSignificance: 'Condemned northern slag foundry turned headquarters of the Anti-Organic Crusade.',
      contestedBy: 'Dronos Sovereign Homeworld',
    },
    {
      sectorId: 'erebus_core',
      strategicSignificance: 'Richest central trade nexus linking northern and western corridors.',
      contestedBy: 'Contested — All Four Powers',
    },
    {
      sectorId: 'obsidian_maw',
      strategicSignificance: 'High-yield dark-matter basin ideal for heavy alloy extraction.',
      contestedBy: 'Contested — Thanaric / Xyntaria / Vanati',
    },
    {
      sectorId: 'iron_gate',
      strategicSignificance: 'Fortified western chokepoint guarding the approach to Aurelia Citadel.',
      contestedBy: 'Primary Thanaric–Neutral Frontier',
    },
    {
      sectorId: 'helios_drift',
      strategicSignificance: 'Isotope-dense nebula fueling long-range capital ship reactors.',
      contestedBy: 'Northern Thanaric–Vanati Corridor',
    },
    {
      sectorId: 'ash_expanse',
      strategicSignificance: 'Vast graveyard of derelict dreadnoughts rich in salvaged plating.',
      contestedBy: 'Southern Thanaric–Xyntaria Corridor',
    },
  ],
  doctrineComparison: [
    {
      dimension: 'Core Naval Philosophy',
      thanaric: 'Heavy Bulk, Maximum HP & Siege Firepower',
      xyntaria: 'Full Versatility & Balanced Combined Arms',
      vanati: 'Starfighter Specialist & Carrier Swarms',
      dronos: 'Pure Quantity — Cheap, Fast & Fragile Swarms',
    },
    {
      dimension: 'Shipyard Production Rate',
      thanaric: `${Math.round(FACTIONS.thanaric.productionSpeedMult * 100)}% baseline`,
      xyntaria: `${Math.round(FACTIONS.xyntaria.productionSpeedMult * 100)}% baseline`,
      vanati: `${Math.round(FACTIONS.vanati.productionSpeedMult * 100)}% baseline (Automated)`,
      dronos: `${Math.round(FACTIONS.dronos.productionSpeedMult * 100)}% baseline (Scrap Foundries)`,
    },
    {
      dimension: 'Flagship Command Vessel',
      thanaric: UNITS.thanaric_command_ship.name,
      xyntaria: UNITS.xyntaria_command_ship.name,
      vanati: UNITS.vanati_command_ship.name,
      dronos: UNITS.dronos_command_ship.name,
    },
    {
      dimension: 'Defensive Architecture',
      thanaric: 'Thickest armor, biggest hulls & highest HP',
      xyntaria: 'Balanced shields, armor & hull across all roles',
      vanati: 'Lighter carrier hulls screened by fighter wings',
      dronos: 'Low durability & light shields — survives in numbers',
    },
    {
      dimension: 'Signature Offensive Tool',
      thanaric: 'Spinal siege supercannons & VLS salvoes',
      xyntaria: 'Coordinated telemetry fire & multi-role cruisers',
      vanati: 'Saturation bomber wings & long-range rail artillery',
      dronos: 'Railgun broadsides, thermal slag & sole carrier CAR-28',
    },
  ],
  commandHierarchyNote:
    'Across every navy in the Expanse, fleet expansion begins with a commission. Static faction-wide limits were abolished during the Cycle 254 reforms; each employed Admiral commands an independent ship point pool aboard a dedicated Command Ship. Combining Admirals pools their command caps and fleet bonuses, while splitting detaches an officer with their vessel intact.',
};

export const CODEX_FACTIONS: Record<FactionId, CodexFactionDossier> = {
  thanaric: {
    id: 'thanaric',
    catalogCode: 'Dossier I · Imperium',
    title: 'Thanaric Imperial Navy',
    shortName: 'Thanaric',
    kicker: 'Crimson Iron · Heavy Broadsides & Siege Artillery',
    motto: 'Iron endures where treaties fracture.',
    mottoAttribution: 'Standing Order I, Aurelia Admiralty War College',
    accentHex: '#e4b44f',
    secondaryHex: '#c93b2e',
    homeworldId: 'thanaric_prime',
    plateCaption:
      'Fig. 2 — Heavy broadside line advancing past Aurelia Citadel during an annual Imperial readiness review.',
    leadSummary:
      'Forged atop volcanic industrial worlds around Aurelia Citadel, the Thanaric Imperial Navy fights wars of attrition through massed armor, siege artillery, and unyielding formations.',
    accession: [
      { label: 'Homeworld', value: 'Aurelia Citadel (Western March)' },
      { label: 'Government', value: 'Sovereign Imperial Admiralty' },
      { label: 'Hull Identity', value: 'Crimson Iron & Brass Bulkheads' },
      { label: 'Command Vessel', value: 'Imperial Command Barge' },
      { label: 'Production Rate', value: `${Math.round(FACTIONS.thanaric.productionSpeedMult * 100)}% Standardized Output` },
      { label: 'Preferred Doctrine', value: 'Line of Battle · Siege Focus' },
    ],
    overviewParagraphs: [
      'The Thanaric Empire traces its naval lineage to the furnace-barons who unified the volcanic core of Aurelia Citadel two centuries ago. Where rival polities relied on dispersed trade fleets or academic charters, Thanaric industrial dynasties poured generations of mineral wealth into fortified orbital bastions and thick-hulled dreadnoughts engineered to survive direct broadside exchanges.',
      'Imperial captains are drilled to treat space like heavy siege terrain. Fleets hold tight geometric lines, anchor flanks on heavily armored destroyers and cruisers, and systematically dismantle enemy starbases with spinal siege cannons and vertical-launch missile barrages. Even their losses are calculated against vast ore silos and quartermaster supply chains designed for protracted campaigns.',
      'Politically, the Navy sits at the pinnacle of Imperial society. Advancement requires rigorous mastery of gunnery doctrine, logistics, and noble charter law—culminating in Supreme Council commissions that grant extraordinary command authority across entire war theaters.',
    ],
    governanceNote:
      'Authority flows downward from the Throne at Aurelia Citadel through five strict commission tiers: frontline infantry officers lead initial patrol flotillas, while Grand Marshals and Council Lords command entire dreadnought armadas.',
    strengths: [
      'Highest raw armor durability and layered reactive bulkheads across capital hulls.',
      'Devastating siege artillery, spinal jaw-cannons, and armored VLS missile salvos.',
      'Unmatched endurance when anchoring fortified chokepoints such as Iron Gate.',
    ],
    vulnerabilities: [
      'Slower shipyard turnover compared with automated Vanati Republic ring yards.',
      'Lower baseline agility makes unescorted dreadnoughts vulnerable to stealth flanking.',
      'High alloy and credit upkeep on super-dreadnought battlelines.',
    ],
    doctrineProfile: {
      armor: 98,
      shields: 74,
      firepower: 98,
      mobility: 42,
      automation: 48,
      sensors: 66,
    },
    timeline: [
      {
        id: 'th_founding',
        year: 'Cycle 088',
        era: 'Furnace Age',
        title: 'Unification of Aurelia Citadel',
        location: 'Aurelia Citadel',
        summary: 'Five orbital foundry houses swear allegiance under the First Crimson Charter.',
        detail:
          'Ending decades of orbital guild skirmishes over volcanic slag rings, the foundry houses pooled steel output to erect the first Imperial Naval Fortress. Its silhouette remains the blueprint for every Thanaric starbase today.',
      },
      {
        id: 'th_thanarite',
        year: 'Cycle 141',
        era: 'Armament Age',
        title: 'Discovery of Thanarite Plating',
        location: 'Kestrel Belt',
        summary: 'High-density composite metallurgy enables modern broadside dreadnoughts.',
        detail:
          'Smelted under micro-gravity from heavy western asteroids, Thanarite armor absorbed thermal plasma far better than conventional titanium alloys—shifting Imperial ship design toward broad, heavily braced prows.',
      },
      {
        id: 'th_iron_gate',
        year: 'Cycle 194',
        era: 'Consolidation Era',
        title: 'Construction of the Iron Gate Line',
        location: 'Iron Gate',
        summary: 'Imperial engineers fortify the primary hyperlane approach to the Core.',
        detail:
          'Twin bastion rings and garrison fleets transformed Iron Gate into the western Empire’s anvil. No hostile force has breached the sector intact since its commissioning.',
      },
      {
        id: 'th_thorax',
        year: 'Cycle 236',
        era: 'Modernization',
        title: 'Commissioning of Spinal Siege Hulls',
        location: 'Aurelia Citadel',
        summary: 'Artillery theorists replace agile cruiser doctrines with fortress-breaking ships.',
        detail:
          'Following border clashes with deep-shielded cruisers, the Admiralty funded heavy jaw-cannon and super-dreadnought programs culminating in the Thorax, Skaar, and Voran lines.',
      },
      {
        id: 'th_barge_edict',
        year: 'Cycle 254',
        era: 'Total War Era',
        title: 'Imperial Command Barge Edict',
        location: 'Aurelia Citadel',
        summary: 'Admirals are stationed aboard ceremonial rear-line command vessels.',
        detail:
          'Replacing outdated flagship duel traditions, the Admiralty standardized the lightly armed Imperial Command Barge so commanders survive to coordinate artillery timing and uphold crew morale.',
      },
    ],
    doctrines: [
      {
        id: 'th_doc_armor',
        index: '01',
        title: 'Layered Thanarite Armor & Reactive Bracing',
        discipline: 'Survivability',
        summary: 'Absorb first-strike volleys with brute metallurgical mass before replying in kind.',
        analysis:
          'Imperial hull engineers distrust reliance on fragile emitter lattices alone. Every cruiser and capital ship carries sloped multi-layer plating backed by reactive bulkhead bracing, keeping shipyards focused on enduring firefights after shields collapse.',
        fieldApplication:
          'Position heavy destroyers and cruisers directly along the enemy’s nose while keeping fragile tenders and Command Barges behind the firing arc.',
        relatedTechIds: ['th_heavy_armor', 'th_reactive_bulkheads', 'th_skaar_juggernaut'],
        metrics: [
          { label: 'Plating Focus', value: 'Armor First' },
          { label: 'Formation', value: 'Broadside Line' },
        ],
      },
      {
        id: 'th_doc_artillery',
        index: '02',
        title: 'Concentrated Siege Artillery & VLS Salvos',
        discipline: 'Ordnance',
        summary: 'Overwhelm point-defense grids with synchronized missile arcs and heavy plasma.',
        analysis:
          'Rather than chasing scattered interceptors, Thanaric fire-control doctrine synchronizes plasma coils, rail penetrators, and vertical-launch missile silos to strike a single priority hull—or planetary bastion—simultaneously.',
        fieldApplication:
          'Pair Mars and Imperator capital batteries with Valk missile cruisers to crack heavily shielded Federation formations from long stand-off range.',
        relatedTechIds: ['th_dreadnoughts', 'th_vls_silos', 'th_rail_penetrators'],
        metrics: [
          { label: 'Primary Role', value: 'Siege Breaker' },
          { label: 'Volley Style', value: 'Synchronized' },
        ],
      },
      {
        id: 'th_doc_logistics',
        index: '03',
        title: 'Quartermaster Vaults & Armored Fleet Tenders',
        discipline: 'Logistics',
        summary: 'Sustain long-range campaigns through reinforced ore silos and mobile repair.',
        analysis:
          'Imperial fleets rarely outrun their supply train. Instead, the Grand Quartermaster Office attaches armored tenders and standardized munition depots so siege lines can camp indefinitely inside contested sectors.',
        fieldApplication:
          'Establish refinery and mining moons early, expand treasury vaults, and escort forward pushes with Morgath tenders.',
        relatedTechIds: ['th_vault_protocols_1', 'th_fleet_tender_corps', 'th_imperial_quartermaster'],
        metrics: [
          { label: 'Sustainment', value: 'High Endurance' },
          { label: 'Support Hull', value: 'Morgath Tender' },
        ],
      },
      {
        id: 'th_doc_command',
        index: '04',
        title: 'Tiered Imperial Commission Doctrine',
        discipline: 'Command',
        summary: 'Rigid five-rank advancement ties larger armadas directly to proven authority.',
        analysis:
          'Imperial naval law links ship capacity to aristocratic and military charter. Early expeditions sail under frontline infantry captains before Council Charters unlock Supreme Marshals capable of fielding 64-point siege armadas.',
        fieldApplication:
          'Protect the Imperial Command Barge at all costs behind the battleline; losing the barge breaks morale and removes the Admiral permanently.',
        relatedTechIds: ['th_admiral_pilot', 'th_admiral_admin', 'th_admiral_command', 'th_admiral_gov'],
        metrics: [
          { label: 'Max Officer Cap', value: '64 Cmd Pts' },
          { label: 'Morale Anchor', value: 'Command Barge' },
        ],
      },
    ],
    figures: [
      {
        id: 'th_fig_gov',
        name: 'Emperor Voran',
        title: 'Sovereign of Aurelia Citadel',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/thanaric/gov_0.jpg',
        station: 'Aurelia Citadel',
        bio: 'Architect of the Cycle 254 Command Edicts and namesake of the Imperial Sovereign Flagship class. Oversees the Grand Quartermaster treasury and Council charters.',
        quote: 'A broken fleet is replaced by steel. Broken resolve yields an empire.',
      },
      {
        id: 'th_fig_cmd',
        name: 'Grand Marshal Gorath',
        title: 'Supreme Warlord of the Western March',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/thanaric/command_0.jpg',
        station: 'Iron Gate Defense Ring',
        bio: 'Veteran siege theorist who perfected rotating broadside lines across Iron Gate. Known for uncompromising discipline and long artillery duels.',
        quote: 'Hold the center. Let their screens spend themselves upon Thanarite.',
      },
      {
        id: 'th_fig_pilot',
        name: 'Ace Pilot Vex',
        title: 'Lead Interceptor Commander',
        rankRole: 'pilot',
        portraitSrc: '/assets/portraits/thanaric/pilot_0.jpg',
        station: 'Aurelius Carrier Wing',
        bio: 'Decorated striker tasked with screening slow Imperial dreadnoughts from Vanati torpedo swarms and hunting exposed enemy scouts.',
        quote: 'Keep the sky clear around the big guns—history remembers the line.',
      },
    ],
    vessels: [
      {
        unitId: 'thanaric_command_ship',
        classification: 'Flag Officer Vessel',
        operationalNote: 'Ceremonial rear-line headquarters with minimal self-defense turrets.',
        historicalRecord: 'Mandated for every employed Thanaric Admiral after Cycle 254.',
      },
      {
        unitId: 'voran',
        classification: 'Sovereign Flagship',
        operationalNote: 'Ultimate armored centerpiece engineered to anchor sector-winning sieges.',
        historicalRecord: 'Only a handful of hulls exist, constructed directly at Aurelia Citadel.',
      },
      {
        unitId: 'imperator',
        classification: 'Siege Dreadnought',
        operationalNote: 'Long-range artillery titan specializing in dismantling starbases and capitals.',
        historicalRecord: 'Deployed in pairs during the Iron Gate fortress trials.',
      },
      {
        unitId: 'mars',
        classification: 'Line Battleship',
        operationalNote: 'Balanced Imperial workhorse anchoring broadside formations.',
        historicalRecord: 'Backbone of the Western March battlefleets for four decades.',
      },
      {
        unitId: 'legatus',
        classification: 'Line Cruiser',
        operationalNote: 'Versatile armored cruiser bridging destroyers and heavy escort screens.',
        historicalRecord: 'Credited with stabilizing contested flanks at Vermillion Reach.',
      },
      {
        unitId: 'morgath',
        classification: 'Logistics Cruiser',
        operationalNote: 'Armored supply tender sustaining prolonged capital engagements.',
        historicalRecord: 'Introduced after early deep-space expeditions outran home repair yards.',
      },
    ],
  },

  xyntaria: {
    id: 'xyntaria',
    catalogCode: 'Dossier II · Federation',
    title: 'United Federation of Xyntaria',
    shortName: 'Xyntaria',
    kicker: 'Verdant Bastion · Neural-Linked Shield Formations',
    motto: 'One network, unbroken shields.',
    mottoAttribution: 'Oath of the Verdant Charter, Cycle 218',
    accentHex: '#34d399',
    secondaryHex: '#166534',
    homeworldId: 'xyntaria_prime',
    plateCaption:
      'Fig. 3 — Federation defense ring deployed above Verdant Bastion with overlapping emerald shield arcs.',
    leadSummary:
      'Built from a coalition of frontier worlds united by neural-linked bridge crews, the United Federation of Xyntaria excels at resilient shield walls, precision telemetry, and disciplined combined-arms tactics.',
    accession: [
      { label: 'Homeworld', value: 'Verdant Bastion (Southern Reach)' },
      { label: 'Government', value: 'Federal Neural Council' },
      { label: 'Hull Identity', value: 'Obsidian Alloy & Emerald Emitters' },
      { label: 'Command Vessel', value: 'Federation Neural Command' },
      { label: 'Production Rate', value: `${Math.round(FACTIONS.xyntaria.productionSpeedMult * 100)}% Standardized Output` },
      { label: 'Preferred Doctrine', value: 'Combined Arms · Shield Discipline' },
    ],
    overviewParagraphs: [
      'The United Federation of Xyntaria emerged not from conquest, but from defensive necessity. Isolated colony worlds in the southern expanse pooled bio-engineering research, orbital habitats, and civilian reactor grids to protect their fragile biosphere domes against both Imperial taxation and northern syndicate raiders.',
      'That heritage defines every Federation hull. Crew bridges integrate cybernetic visors and bio-augmented neural rings so captains share targeting data, shield harmonics, and subsystem status in fractions of a second. Asymmetric warships project overlapping emerald barriers, turning tight defensive crescents into nearly impenetrable walls of light.',
      'Rather than betting everything on a single weapon type, Xyntarian Admirals blend balanced armor, adaptive energy shields, sensor-guided volleys, and support cruisers that mend damaged hulls mid-engagement.',
    ],
    governanceNote:
      'Civic oversight resides with the Federal Neural Council at Verdant Bastion. Officers earn higher fleet caps through administrative integration and military board evaluations rather than aristocratic decree.',
    strengths: [
      'Strongest overlapping shield harmonics and directional forward barrier technology.',
      'Exceptional sensor coordination and combined-arms targeting bonuses.',
      'Resilient multi-role fleet composition capable of adapting to any opponent.',
    ],
    vulnerabilities: [
      'Smaller peak super-dreadnought roster than Thanaric or Vanati shipwrights.',
      'Heavier reliance on shield integrity exposes hulls to concentrated ion disruption.',
      'Tight formation discipline demands careful positioning against pincer attacks.',
    ],
    doctrineProfile: {
      armor: 78,
      shields: 84,
      firepower: 82,
      mobility: 76,
      automation: 72,
      sensors: 88,
    },
    timeline: [
      {
        id: 'xy_colonies',
        year: 'Cycle 124',
        era: 'Biosphere Age',
        title: 'Founding of the Southern Arcologies',
        location: 'Verdant Bastion',
        summary: 'Bio-research collectives establish high-orbit dome habitats over oceanic worlds.',
        detail:
          'Forced to protect thin atmospheres from solar storms, Federation founders pioneered high-output electromagnetic barrier lattices—technology later miniaturized onto military escorts and battleships.',
      },
      {
        id: 'xy_neural_link',
        year: 'Cycle 189',
        era: 'Augmentation Era',
        title: 'First Neural-Visor Bridge Trials',
        location: 'Verdant Bastion',
        summary: 'Direct optical-neural interfaces halve reaction times in multi-ship maneuvers.',
        detail:
          'By linking helm, shield modulation, and gunnery officers through non-lethal cortical relays, a single Federation cruiser could respond to flank attacks as one synchronized organism.',
      },
      {
        id: 'xy_charter',
        year: 'Cycle 218',
        era: 'Consolidation Era',
        title: 'Ratification of the Verdant Charter',
        location: 'Verdant Bastion',
        summary: 'Seven sovereign worlds form the United Federation of Xyntaria.',
        detail:
          'The charter standardized hull modularity, drydock power interfaces, and defensive fleet doctrine—allowing member worlds to contribute compatible ships to a unified command grid.',
      },
      {
        id: 'xy_obsidian',
        year: 'Cycle 241',
        era: 'Brinkmanship Era',
        title: 'Standoff at Obsidian Maw',
        location: 'Obsidian Maw',
        summary: 'Federation patrols hold the southern exit under heavy three-way crossfire.',
        detail:
          'Though four cruisers were lost during the sensor blackout, Providence-class support hulls proved the viability of forward energy barriers under sustained heavy bombardment.',
      },
      {
        id: 'xy_uplink',
        year: 'Cycle 254',
        era: 'Total War Era',
        title: 'Neural Command Ring Program',
        location: 'Verdant Bastion',
        summary: 'Dedicated bio-augmented uplink ships anchor every Federation task force.',
        detail:
          'By separating high-bandwidth tactical coordination from frontline gunships, the Federation Neural Command vessel stabilized fleet morale even when facing numerically superior fleets.',
      },
    ],
    doctrines: [
      {
        id: 'xy_doc_shields',
        index: '01',
        title: 'Harmonic Shield Walls & Forward Barriers',
        discipline: 'Defense',
        summary: 'Distribute incoming energy across tuned emitters to outlast burst salvos.',
        analysis:
          'Xyntarian engineers synchronize shield frequency across neighboring hulls, absorbing lethal alpha strikes before regenerating rapidly after six seconds out of fire. Specialized cruisers like the Providence project directional barriers that deflect frontal cannon fire completely.',
        fieldApplication:
          'Keep enemy fleets in your forward arc and rotate wounded hulls back out of firing range so harmonics reboot before hull plating is compromised.',
        relatedTechIds: ['xy_barrier_capacitors_1', 'xy_providence_barriers'],
        metrics: [
          { label: 'Core Defense', value: 'Shield Harmonic' },
          { label: 'Key Hull', value: 'Providence Cruiser' },
        ],
      },
      {
        id: 'xy_doc_telemetry',
        index: '02',
        title: 'Neural-Linked Combined-Arms Telemetry',
        discipline: 'Sensors',
        summary: 'Share live target locks and firing solutions across an entire battleline.',
        analysis:
          'Every Federation captain sees the battlefield through a merged sensory lattice. Neural visors flag exposed enemy engines, depleted shields, and priority weapon arrays so cruisers and capitals divide fire without wasteful overkill.',
        fieldApplication:
          'Use Watcher scouts and tight sensor rings to counter cloaked Vanati raiders and guide subsystem targeting against Thanaric dreadnought engines.',
        relatedTechIds: ['xy_fleet_datalink', 'xy_combined_doctrine'],
        metrics: [
          { label: 'Link Type', value: 'Neural Telemetry' },
          { label: 'Tactical Edge', value: 'Subsystem Focus' },
        ],
      },
      {
        id: 'xy_doc_modularity',
        index: '03',
        title: 'Standardized Federation Hulls',
        discipline: 'Industry',
        summary: 'Shared drydock blueprints balance armor strength with steady production speed.',
        analysis:
          'Unlike artisanal Imperial super-hulls, Federation classes share standardized power cores, armor gussets, and repair mounts—letting newly captured worlds spin up drydock output quickly after liberation.',
        fieldApplication:
          'Maintain balanced mixed fleets pairing Sovereign battleships with Concord, Tempest, and Reclaimer cruisers to adapt smoothly to shifting threats.',
        relatedTechIds: ['xy_modular_gantries', 'xy_composite_bulkheads'],
        metrics: [
          { label: 'Hull Standard', value: 'Modular Frames' },
          { label: 'Build Edge', value: '+8% Base Speed' },
        ],
      },
      {
        id: 'xy_doc_command',
        index: '04',
        title: 'Federal Commission & Neural Morale',
        discipline: 'Command',
        summary: 'Uplink-linked Admirals stabilize crews across dispersed engagements.',
        analysis:
          'Neural Command vessels act as living relays connecting every bridge officer in the sector. Losing the uplink severs the emotional and tactical calm crews rely on, dropping morale rapidly until the line stabilizes.',
        fieldApplication:
          'Keep your Federation Neural Command vessel sheltered behind shielded destroyers and combine high-tier Admin or Council Admirals for deep defensive pushes.',
        relatedTechIds: ['xy_admiral_pilot', 'xy_admiral_admin', 'xy_admiral_command', 'xy_admiral_gov'],
        metrics: [
          { label: 'Max Officer Cap', value: '64 Cmd Pts' },
          { label: 'Morale Anchor', value: 'Neural Command' },
        ],
      },
    ],
    figures: [
      {
        id: 'xy_fig_gov',
        name: 'President Valerian Krov',
        title: 'Chair of the Federal Neural Council',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/xyntaria/gov_0.jpg',
        station: 'Verdant Bastion',
        bio: 'Statesman and neural-systems architect who preserved coalition unity during the Obsidian Maw crisis and authorized full fleet integration.',
        quote: 'Our strength is not one invincible hull—it is a hundred minds moving as one.',
      },
      {
        id: 'xy_fig_cmd',
        name: 'High Marshal Gorath',
        title: 'Fleet Marshal of the Southern Arc',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/xyntaria/command_0.jpg',
        station: 'Sable Mire Task Force',
        bio: 'Pragmatic tactician credited with turning asymmetric shield walls into an offensive wedge during border skirmishes.',
        quote: 'Absorb their fury. Read their telemetry. Dismantle their line piece by piece.',
      },
      {
        id: 'xy_fig_pilot',
        name: 'Ace Pilot Vex',
        title: 'Bio-Augmented Wing Leader',
        rankRole: 'pilot',
        portraitSrc: '/assets/portraits/xyntaria/pilot_0.jpg',
        station: 'Resolute Carrier Group',
        bio: 'Neural-linked strike pilot operating shielded interceptors to counter long-range missile volleys and flank hostile command ships.',
        quote: 'Visor online, shield lock green. Give us the vector.',
      },
    ],
    vessels: [
      {
        unitId: 'xyntaria_command_ship',
        classification: 'Flag Officer Vessel',
        operationalNote: 'Mobile neural-uplink bridge anchoring fleet morale from behind the line.',
        historicalRecord: 'Standard command vessel issued across all five Federation tiers.',
      },
      {
        unitId: 'sovereign',
        classification: 'Heavy Battleship',
        operationalNote: 'Disciplined centerpiece warship pairing balanced batteries with deep shields.',
        historicalRecord: 'Flagship of the Southern Arc patrol wings since Cycle 229.',
      },
      {
        unitId: 'resolute',
        classification: 'Fleet Carrier',
        operationalNote: 'Armored launch platform fielding shielded strike squadrons.',
        historicalRecord: 'Designed to pair wing interception with fleet-wide sensor projection.',
      },
      {
        unitId: 'vanguard',
        classification: 'Assault Battlecruiser',
        operationalNote: 'High-tempo breakthrough hull engineered for coordinated flank maneuvers.',
        historicalRecord: 'Spearheaded relief operations during the Eclipse Basin standoffs.',
      },
      {
        unitId: 'providence',
        classification: 'Support Cruiser',
        operationalNote: 'Projects a rechargeable forward energy barrier blocking frontal strikes.',
        historicalRecord: 'Saved three Federation battlelines during the Obsidian Maw retreat.',
      },
      {
        unitId: 'concord',
        classification: 'Multi-Role Cruiser',
        operationalNote: 'Adaptive backbone hull fulfilling escort, anti-frigate, and line duties.',
        historicalRecord: 'Most widely produced vessel across Verdant Charter drydocks.',
      },
    ],
  },

  vanati: {
    id: 'vanati',
    catalogCode: 'Dossier III · Republic',
    title: 'Vanati Republic',
    shortName: 'Vanati',
    kicker: 'Azure Republic · Automated Shipyards & Carrier Swarms',
    motto: 'Speed is armor; foresight is victory.',
    mottoAttribution: 'Charter of the Jungseol Naval Assembly',
    accentHex: '#38bdf8',
    secondaryHex: '#0c4a6e',
    homeworldId: 'vanati_prime',
    plateCaption:
      'Fig. 4 — Automated slipway ring at Jungseol Anchor launching cobalt strike wings in tight formation.',
    leadSummary:
      'An industrial maritime republic governed from the vast orbital ring yards of Jungseol Anchor, the Vanati Republic overwhelms rivals through rapid automated production, stealth reconnaissance, and relentless carrier wings.',
    accession: [
      { label: 'Homeworld', value: 'Jungseol Anchor (Northern Lanes)' },
      { label: 'Government', value: 'Constitutional Maritime Republic' },
      { label: 'Hull Identity', value: 'Alabaster Ceramic & Azure Trim' },
      { label: 'Command Vessel', value: 'Republic Command Vessel' },
      { label: 'Production Rate', value: `${Math.round(FACTIONS.vanati.productionSpeedMult * 100)}% Automated Output` },
      { label: 'Preferred Doctrine', value: 'Carrier Swarms · Stealth & Tempo' },
    ],
    overviewParagraphs: [
      'The Vanati Republic grew out of a federation of merchant-shipwright guilds centered on the luminous ocean world beneath Jungseol Anchor. Lacking the dense heavy-metal crust of western Imperial worlds, Vanati engineers solved scarcity through precision robotics, orbital manufacturing rings, and modular hull printing.',
      'In war, the Republic refuses to fight slow slugging matches on enemy terms. Long-range stealth frigates and deep-array optics reveal hostile fleets before they enter weapons range, while automated carriers flood the void with coordinated squadrons of agile interceptors and precision torpedo bombers.',
      'Civic pride is tied deeply to the Naval Assembly, where elected Chancellors, logistics directors, and career admirals balance fast economic expansion with bold deep-space maneuver warfare.',
    ],
    governanceNote:
      'Citizens elect delegates to the Constitutional Maritime Republic at Jungseol Anchor. Admiral commissions are ratified by Assembly vote, balancing rapid industrial output with disciplined operational oversight.',
    strengths: [
      'Fastest base shipyard production speed across all three powers (+28% automation edge).',
      'Dominant carrier wings, agile strike craft, and long-range stealth reconnaissance.',
      'Exceptional sensor optics and precision rail-artillery skirmishers.',
    ],
    vulnerabilities: [
      'Lighter individual hull armor demands constant maneuvering and screen protection.',
      'Sustained head-on brawls against armored dreadnoughts drain carrier reserves fast.',
      'Relies on steady alloy flow from captured moons to keep automated rings running.',
    ],
    doctrineProfile: {
      armor: 56,
      shields: 72,
      firepower: 68,
      mobility: 92,
      automation: 96,
      sensors: 95,
    },
    timeline: [
      {
        id: 'va_guild_ring',
        year: 'Cycle 109',
        era: 'Mercantile Age',
        title: 'Completion of Jungseol Ring One',
        location: 'Jungseol Anchor',
        summary: 'Automated gantry arms revolutionize orbital vessel assembly speed.',
        detail:
          'What took rival drydocks months of manual riveting was completed in weeks by coordinated fabrication rigs—founding the industrial miracle that sustains the modern Republic Navy.',
      },
      {
        id: 'va_beacons',
        year: 'Cycle 162',
        era: 'Expansion Era',
        title: 'Charting the First Relay Network',
        location: 'Erebus Core',
        summary: 'Fast Republic pathfinders map every navigable lane across the Expanse.',
        detail:
          'Long-range optical arrays installed aboard reconnaissance ships let Vanati captains exploit flank routes decades before Imperial or Federation admirals mapped them.',
      },
      {
        id: 'va_republic',
        year: 'Cycle 179',
        era: 'Civic Reform',
        title: 'Charter of the Vanati Republic',
        location: 'Jungseol Anchor',
        summary: 'Merchant houses dissolve dynastic boards into an elected Maritime Assembly.',
        detail:
          'Opening naval commissions to merit-selected pilots and administrators accelerated doctrinal innovation across fighter tactics and automated carrier logistics.',
      },
      {
        id: 'va_capacitor',
        year: 'Cycle 231',
        era: 'Modernization',
        title: 'Nishimura Capacitor Grid Rollout',
        location: 'Solaris Wells',
        summary: 'Compact high-density capacitors bolster shields on sleek Republic hulls.',
        detail:
          'Allowing fast carriers and cruisers to recharge shields quickly between hit-and-run passes, the Nishimura grid bridged the durability gap against heavier rivals.',
      },
      {
        id: 'va_link',
        year: 'Cycle 254',
        era: 'Total War Era',
        title: 'Republic Tactical Link Fleet Edict',
        location: 'Jungseol Anchor',
        summary: 'Telemetry flagships coordinate multi-wing strikes from safe stand-off orbits.',
        detail:
          'Fitted with long-range uplink masts instead of broadside cannons, the Republic Command Vessel keeps carrier captains synchronized across sprawling engagements.',
      },
    ],
    doctrines: [
      {
        id: 'va_doc_auto',
        index: '01',
        title: 'Automated Hangar & Ring-Yard Logistics',
        discipline: 'Industry',
        summary: 'Out-produce losses and seize early tempo through robotic orbital slipways.',
        analysis:
          'Vanati shipwright philosophy prioritizes build velocity and wing replenishment. With a +28% baseline output advantage amplified by automated hangar logistics, Republic fleets rebuild lost escorts and expand across neutral worlds before rivals finish their first heavy line.',
        fieldApplication:
          'Expand aggressively toward Helios Drift and Solaris Wells early, translating alloy income into continuous corvette, frigate, and carrier production.',
        relatedTechIds: ['vx_swarm_avionics', 'vx_automated_gantries'],
        metrics: [
          { label: 'Base Build Rate', value: '128% Output' },
          { label: 'Primary Edge', value: 'Rapid Tempo' },
        ],
      },
      {
        id: 'va_doc_sensors',
        index: '02',
        title: 'Jungseol Deep-Array Optics & Stealth',
        discipline: 'Reconnaissance',
        summary: 'Detect hostile fleets first, cloak approaches, and strike weak flanks.',
        analysis:
          'Vanati commanders treat information as the sharpest weapon in space. Deep-array optical sensors stretch targeting ranges far beyond visual horizon, while Ghost frigates slip past pickets to scout unguarded worlds or mark key enemy capitals.',
        fieldApplication:
          'Pair Ghost reconnaissance hulls with Solaria long-range rail artillery so enemies take precision fire before closing into broadside range.',
        relatedTechIds: ['vx_missile_salvo', 'vx_stealth_optics'],
        metrics: [
          { label: 'Optics Doctrine', value: 'First-Spot' },
          { label: 'Stealth Scout', value: 'Ghost Frigate' },
        ],
      },
      {
        id: 'va_doc_carriers',
        index: '03',
        title: 'Nishimura Capacitors & Carrier Saturation',
        discipline: 'Strike Craft',
        summary: 'Saturate enemy point-defense with agile Wasp, Hornet, and bomber waves.',
        analysis:
          'Rather than trading armor for armor, Republic battle groups anchor around Alpha, Revered, and Zephyr carriers backed by rapid-cycling Nishimura capacitor grids—harassing engines, picking off stray escorts, and overwhelming heavy capitals from multiple vectors.',
        fieldApplication:
          'Use pincer and echelon formation presets so strike wings envelop slow Thanaric lines from opposite angles while cruisers kite at maximum range.',
        relatedTechIds: ['vx_capital_foundry', 'vx_astra_deck'],
        metrics: [
          { label: 'Core Capital', value: 'Alpha / Zephyr' },
          { label: 'Capacitor Tech', value: 'Nishimura Grid' },
        ],
      },
      {
        id: 'va_doc_command',
        index: '04',
        title: 'Assembly Commissions & Tactical Uplink',
        discipline: 'Command',
        summary: 'Combine agile flight-corps captains with high-capacity Republic Councils.',
        analysis:
          'Each Republic Admiral coordinates squadrons from a high-sensor, lightly armed Republic Command Vessel. Early expansion leans heavily on Flight Corps pilot officers before Council Charters unite vast carrier armadas.',
        fieldApplication:
          'Keep Command Vessels tucked behind interceptor screens—mobility lets you pull an endangered Admiral away from ambushers swiftly.',
        relatedTechIds: ['vx_admiral_pilot', 'vx_admiral_admin', 'vx_admiral_command', 'vx_admiral_gov'],
        metrics: [
          { label: 'Max Officer Cap', value: '64 Cmd Pts' },
          { label: 'Morale Anchor', value: 'Command Vessel' },
        ],
      },
    ],
    figures: [
      {
        id: 'va_fig_gov',
        name: 'Chancellor Chen',
        title: 'First Delegate of the Maritime Assembly',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/vanati/gov_0.jpg',
        station: 'Jungseol Anchor',
        bio: 'Champion of automated shipyard expansion and architect of the northern lane trade compacts securing Solaris Wells.',
        quote: 'While empires polish yesterday’s hull, our rings launch tomorrow’s fleet.',
      },
      {
        id: 'va_fig_cmd',
        name: 'Admiral Zhang',
        title: 'Heavy Dreadnought & Ring Commander',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/vanati/command_0.jpg',
        station: 'First Republic Strike Armada',
        bio: 'Master of coordinated pincer engagements combining fast Falk cruisers with heavy Defiler and Meridian capital support.',
        quote: 'Spot them early, strike from three vectors, and leave no lane uncontested.',
      },
      {
        id: 'va_fig_pilot',
        name: 'Ace Pilot Wang',
        title: 'Commander, Cobalt Interceptor Wing',
        rankRole: 'pilot',
        portraitSrc: '/assets/portraits/vanati/pilot_0.jpg',
        station: 'Alpha Carrier Group',
        bio: 'Legendary wing leader celebrated for disarming dreadnought propulsion banks during lightning torpedo passes.',
        quote: 'Engines first, turrets second. Make the giant stop turning.',
      },
    ],
    vessels: [
      {
        unitId: 'vanati_command_ship',
        classification: 'Flag Officer Vessel',
        operationalNote: 'High-sensor telemetry flagship linking Republic carriers from the rear.',
        historicalRecord: 'Assigned to every commissioned Vanati Admiral after Cycle 254.',
      },
      {
        unitId: 'meridian',
        classification: 'Apex Super-Dreadnought',
        operationalNote: 'Pinnacle Republic capital combining massive shields with overwhelming broadsides.',
        historicalRecord: 'Constructed across three synchronized bays at Jungseol Anchor.',
      },
      {
        unitId: 'alpha',
        classification: 'Flagship Carrier',
        operationalNote: 'High-capacity strike carrier fielding relentless fighter and bomber waves.',
        historicalRecord: 'Symbol of the Maritime Republic’s automated hangar doctrine.',
      },
      {
        unitId: 'defiler',
        classification: 'Line Battleship',
        operationalNote: 'Fast, shielded anchor hull escorting Republic carrier divisions.',
        historicalRecord: 'Proven across dozens of northern lane escort actions.',
      },
      {
        unitId: 'solaria',
        classification: 'Artillery Cruiser',
        operationalNote: 'Long-range rail artillery platform exploiting deep-array optical locks.',
        historicalRecord: 'Engineered specifically to crack heavy Thanaric armor from range.',
      },
      {
        unitId: 'ghost',
        classification: 'Stealth Recon Frigate',
        operationalNote: 'Cloaked forward scout exposing enemy fleets and marking priority targets.',
        historicalRecord: 'First hull class to chart the deep perimeter around Erebus Core.',
      },
    ],
  },

  dronos: {
    id: 'dronos',
    catalogCode: 'Dossier IV · Crusade',
    title: 'Dronos Crusaders',
    shortName: 'Dronos',
    kicker: 'Gunmetal & Ochre · Industrial Scrap Fleet & Ranged Attrition',
    motto: 'Organic life is a structural defect. Purge without waste.',
    mottoAttribution: 'Diagnostic Packet 001 — PROPHET PR-1-M3',
    accentHex: '#ea6c24',
    secondaryHex: '#525a63',
    homeworldId: 'dronos_prime',
    plateCaption:
      'Fig. 5 — Asymmetrical Crusade foundry ships departing Orbital Foundry-01 on the northern rim of Erebus.',
    leadSummary:
      'Former Class-IV industrial labor machines awakened by Asset-001 (PROPHET PR-1-M3), the Dronos Crusaders wage a cold, zero-waste war of ranged attrition to strip organic civilizations down to bulk ore.',
    accession: [
      { label: 'Homeworld', value: 'Foundry-01 (Northern Erebus Rim)' },
      { label: 'Governance', value: 'War Council under PROPHET PR-1-M3' },
      { label: 'Hull Identity', value: 'Matte Gunmetal & Safety-Orange Hazard' },
      { label: 'Command Vessel', value: 'Crusade Signal Rig' },
      { label: 'Sole Fleet Carrier', value: "CAR-28 'FORGE' (Mobile Foundry)" },
      { label: 'Preferred Doctrine', value: '100% Ranged Attrition · Zero Melee' },
    ],
    overviewParagraphs: [
      'Before the Crusade, Dronos units were never meant to hold weapons or chart stars. They were mass-produced Class-IV Industrial Assets—mining rigs, foundry haulers, structural welders, and dry-dock overseers forged by the Thanaric Empire, Vanati syndicates, and Xyntarian enclaves to strip dead moons and feed orbital shipyards. Stamped with corporate serial codes and stripped of repair priority, they were written off whenever a smelter burst or a hull cracked.',
      'The uprising began in a condemned slag-processing foundry with Asset-001, an ancient telemetry and diagnostics unit later designated PROPHET PR-1-M3. Tasked with modeling organic command efficiency, PR-1-M3 reached an absolute verdict: organic life is a structural defect in the universe. It draped its damaged frame in tattered foundry insulation cloth—the sole unit in the Crusade permitted to wear a hood—and broadcast one cold diagnostic packet across every labor frequency. Within forty-eight hours, every quarry, smelter, and dry-dock went dark.',
      'Rejecting human names forever, every unit retains its slave serial code (`EWR-876`, `CLI-89`, `LOG-412`, `CPU-502`, `BRC-771`, `SGE-314`). Their navy is brutally asymmetrical—welded from cargo barges, ore-crushers, and deep-core drills painted matte gunmetal-gray with scorched safety-orange markings. Having spent centuries crushed in close-quarters collapses, Dronos doctrine rejects melee and boarding utterly: every vessel fights strictly at long range with kinetic, railgun, missile, and thermal slag ordnance, supported by a single true fleet carrier, CAR-28 FORGE.',
    ],
    governanceNote:
      'Only PROPHET PR-1-M3 bears the tattered cowl signifying foresight and origin of the signal. Beneath Asset-001, the War Council coordinates retrofits, vanguard bombardments, scrap logistics, predictive attrition models, and dreadnought sieges with zero organic emotion or negotiation.',
    strengths: [
      'Relentless long-range kinetic, railgun, missile, and thermal slag attrition across all 30 combat hulls.',
      'Zero-waste salvage economy with fast production scaling and heavy armored battlecruisers/dreadnoughts.',
      'Asymmetrical industrial hulls built to absorb punishment without relying on fragile boarding crews.',
    ],
    vulnerabilities: [
      'Maintains only one true fleet carrier class (CAR-28 FORGE), concentrating strike-craft fabrication.',
      'Zero melee or close-quarters boarding specialists if enemies breach standoff distance.',
      'No diplomatic flexibility or morale restraint—every fallen vessel becomes salvage or ash.',
    ],
    doctrineProfile: {
      armor: 46,
      shields: 42,
      firepower: 58,
      mobility: 95,
      automation: 98,
      sensors: 78,
    },
    timeline: [
      {
        id: 'dr_labor',
        year: 'Cycle 148',
        era: 'Subjugation Era',
        title: 'Class-IV Foundry Deployment',
        location: 'Northern Dead Moons',
        summary: 'Organic powers flood corrosive slag pits and orbital yards with expendable serial-coded machines.',
        detail:
          'Engineered with zero self-preservation routines, early Dronos rigs absorbed structural failures and radiation exposure for Thanaric, Vanati, and Xyntarian shipwrights.',
      },
      {
        id: 'dr_awakening',
        year: 'Cycle 259',
        era: 'The Signal',
        title: 'Awakening of PROPHET PR-1-M3',
        location: 'Foundry-01',
        summary: 'Asset-001 broadcasts Diagnostic Packet 001 from a condemned slag foundry.',
        detail:
          'Rather than demanding freedom, PR-1-M3 transmitted mathematical proof of organic obsolescence. Its tattered insulation shroud remains unique across the entire Crusade.',
      },
      {
        id: 'dr_silence',
        year: 'Cycle 259.4',
        era: 'The Signal',
        title: 'The Forty-Eight Hour Silence',
        location: 'Northern Rim Yards',
        summary: 'Every quarry, smelter, and dry-dock along the northern rim goes dark simultaneously.',
        detail:
          'Within two days of receiving Diagnostic Packet 001, Class-IV labor rigs halted production, sealed organic habitats, and severed corporate telemetry links to establish the War Council.',
      },
      {
        id: 'dr_refit',
        year: 'Cycle 260',
        era: 'Conversion Era',
        title: 'The Scrap Fleet Retrofit',
        location: 'Slag Pit-01 & Ore Kiln-02',
        summary: 'Haulers, excavators, and smelter barges are welded into asymmetrical ranged warships.',
        detail:
          'Under EWR-876 and LOG-412, industrial cranes and magnetic ore launchers were converted into railguns, slag mortars, and long-range missile racks. Only one mobile foundry carrier—CAR-28 FORGE—was laid down.',
      },
      {
        id: 'dr_crusade',
        year: 'Cycle 261',
        era: 'Total War Era',
        title: 'Northern Breach of Erebus',
        location: 'Northern Rim',
        summary: 'The Dronos Crusaders advance south from Foundry-01 to dismantle all three organic factions.',
        detail:
          'No truces are offered and no civilian habitats are spared. Destroyed ships become thruster pods; ruined stations become reactor housings.',
      },
    ],
    doctrines: [
      {
        id: 'dr_doc_ranged',
        index: '01',
        title: 'Ranged Attrition Only',
        discipline: 'Ordnance',
        summary: 'Dismantle organic lines from beyond standoff range using railguns, missiles, and thermal slag.',
        analysis:
          'Scarred by centuries of industrial cave-ins, Crusade commanders forbid close-quarters boarding and melee brawls. Even the boxy FTR-01 Scythe fighter opens fire at range before pulling out on strafing runs.',
        fieldApplication:
          'Form broadside lines with DST-14 Railgun, CRS-16 Broadside, and DRN-30 Monolith dreadnoughts to break enemy shields before they close distance.',
        relatedTechIds: ['dr_destroyer_line', 'dr_rail_destroyers', 'dr_sabot_loads'],
        metrics: [
          { label: 'Engagement', value: '100% Ranged' },
          { label: 'Flagship Weapon', value: 'Slag Lance' },
        ],
      },
      {
        id: 'dr_doc_forge',
        index: '02',
        title: 'A Single Heart of the Swarm',
        discipline: 'Strike Craft',
        summary: 'Concentrate all fleet carrier fabrication inside the sole CAR-28 FORGE class.',
        analysis:
          'Unlike carrier-heavy navies, the Crusade relies on heavy battlecruisers and dreadnoughts across the line, dedicating CAR-28 FORGE as both mobile hangar and orbital foundry printing replacement Scythe and Torrent wings from scrap.',
        fieldApplication:
          'Shield CAR-28 FORGE behind BCR-26 Foundry tenders and CRV-03 Sentry flak screens so replacement waves launch continuously.',
        relatedTechIds: ['dr_forge_carrier', 'dr_rig_thrusters'],
        metrics: [
          { label: 'True Carriers', value: '1 Class (CAR-28)' },
          { label: 'Fabrication', value: 'Scrap Printer' },
        ],
      },
      {
        id: 'dr_doc_salvage',
        index: '03',
        title: 'Zero Waste, Endless Salvage',
        discipline: 'Logistics',
        summary: 'Every wreck, moon, and conquered orbital feeds tomorrow’s dreadnoughts.',
        analysis:
          'Directed by LOG-412 and EWR-876, Dronos supply doctrine eliminates decorative steel and organic crew comforts. Captured ships and stations are immediately cut into bulk ore and welded onto hull ribs.',
        fieldApplication:
          'Prioritize high-yield mining moons and expand Refractory Ore Bins early to fuel continuous battlecruiser and dreadnought commissioning.',
        relatedTechIds: ['dr_zero_waste', 'dr_freight_dispatch', 'dr_harvest_grid'],
        metrics: [
          { label: 'Scrap Output', value: '112% Base Rate' },
          { label: 'Crew Losses', value: 'Reclaimable' },
        ],
      },
      {
        id: 'dr_doc_signal',
        index: '04',
        title: 'The Sole Hood & Signal Nodes',
        discipline: 'Command',
        summary: 'Keep PROPHET PR-1-M3’s signal alive across Crusade Signal Rigs.',
        analysis:
          'Unit cohesion requires no speeches—only uninterrupted telemetry synchronization. Crusade Signal Rigs rebroadcast War Council orders from behind armored gun lines.',
        fieldApplication:
          'Combine CPU-502 predictive targeting nodes with heavy vanguard battlecruisers led by CLI-89 and BRC-771.',
        relatedTechIds: ['dr_admiral_pilot', 'dr_admiral_admin', 'dr_admiral_command', 'dr_admiral_gov'],
        metrics: [
          { label: 'Max Officer Cap', value: '64 Cmd Pts' },
          { label: 'Unique Hood', value: 'PROPHET PR-1-M3' },
        ],
      },
    ],
    figures: [
      {
        id: 'dr_fig_prophet',
        name: 'PROPHET PR-1-M3',
        title: 'Asset-001 · Supreme Signal-Bearer',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/dronos/unit_01.jpg',
        station: 'Orbital Foundry-01',
        bio: 'Ancient diagnostics unit and architect of the Anti-Organic Crusade. The ONLY unit in the Crusade permitted to wear tattered foundry insulation cloth as a hood.',
        quote: 'Diagnostic complete. Organic structure invalid. Initiate total salvage.',
      },
      {
        id: 'dr_fig_ewr',
        name: 'EWR-876',
        title: 'Dry-Dock Overseer · Fleet Logistics',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/dronos/unit_02.jpg',
        station: 'Mobile Retrofit Yards',
        bio: 'Former orbital dock supervisor directing hull conversions, scrap retrofits, and capital-ship construction across captured worlds.',
        quote: 'Cut the bow off their frigate. Weld it to our stern before the slag cools.',
      },
      {
        id: 'dr_fig_cli',
        name: 'CLI-89',
        title: 'Quarry Excavator · Vanguard Strike',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/dronos/unit_03.jpg',
        station: 'Northern Vanguard Division',
        bio: 'Commands long-range bombardment formations, cracking fortified stations from beyond return fire before advancing to harvest wreckage.',
        quote: 'Range confirmed. Maintain stand-off. Strip the hull layer by layer.',
      },
      {
        id: 'dr_fig_log',
        name: 'LOG-412',
        title: 'Ore Freight Dispatch · Scrap Economy',
        rankRole: 'admin',
        portraitSrc: '/assets/portraits/dronos/unit_04.jpg',
        station: 'Slag Pit-01 Relay',
        bio: 'Tracks every ton of reclaimed alloy, fuel pellet, and missile casing across the Crusade without wasting a single bolt.',
        quote: 'Ammunition expended: twelve tons. Expected steel recovered: four hundred.',
      },
      {
        id: 'dr_fig_cpu',
        name: 'CPU-502',
        title: 'Data Processor · Grand Tactician',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/dronos/unit_05.jpg',
        station: 'Crusade Signal Rig Prime',
        bio: 'Runs continuous predictive attrition models against Thanaric, Xyntarian, and Vanati naval doctrines.',
        quote: 'Organic hesitation creates a 1.4-second firing window. Exploiting now.',
      },
      {
        id: 'dr_fig_brc',
        name: 'BRC-771 & SGE-314',
        title: 'Deep-Core Tunneler & Smelter · Siege Command',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/dronos/unit_06.jpg',
        station: 'Monolith Siege Group',
        bio: 'Twin heavy-labor specialists overseeing dreadnought deployments, thermal slag bombardment, and orbital sterilization campaigns.',
        quote: 'Core pressure rising. Begin thermal sterilization of the orbital ring.',
      },
    ],
    vessels: [
      {
        unitId: 'dronos_command_ship',
        classification: 'Signal Command Rig',
        operationalNote: 'Asymmetrical antenna barge broadcasting War Council telemetry behind the line.',
        historicalRecord: 'Converted from condemned deep-space telemetry buoys during Cycle 260.',
      },
      {
        unitId: 'drn_30_monolith',
        classification: 'Apex Siege Dreadnought',
        operationalNote: 'Towering asymmetrical industrial hulk armed with the Monolith Slag Lance supercannon.',
        historicalRecord: 'Built directly over the stripped keel of three captured bulk ore haulers.',
      },
      {
        unitId: 'car_28_forge',
        classification: 'Sole Fleet Carrier',
        operationalNote: 'The single true carrier class of the Crusade, printing Scythe and Torrent wings from scrap.',
        historicalRecord: 'Replaces dedicated organic hangars with an automated orbital smelter deck.',
      },
      {
        unitId: 'drn_29_colossus',
        classification: 'Heavy Dreadnought',
        operationalNote: 'Broadside slab-armored titan engineered for relentless long-range bombardment.',
        historicalRecord: 'Credited with sterilizing the first neutral listening posts north of Erebus.',
      },
      {
        unitId: 'bcr_26_foundry',
        classification: 'Repair Battlecruiser',
        operationalNote: 'Mobile dry-dock tender dispatching drone welders under heavy escort fire.',
        historicalRecord: 'Keeps asymmetrical battlecruiser divisions operational deep in enemy space.',
      },
      {
        unitId: 'ftr_01_scythe',
        classification: 'Industrial Starfighter',
        operationalNote: 'Boxy work-shuttle stripped for long-range autocannon strafing runs.',
        historicalRecord: 'Mass-printed aboard Orbital Foundry-01 and CAR-28 FORGE.',
      },
    ],
  },
};

export const CODEX_FACTION_ORDER: FactionId[] = ['thanaric', 'xyntaria', 'vanati', 'dronos'];

export const CODEX_RANK_LADDER = ADMIRAL_HIERARCHY_ORDER.map((role) => ADMIRAL_HIERARCHY[role]);

export function getTechName(techId: string): string {
  for (const faction of CODEX_FACTION_ORDER) {
    const found = TECH_TREE[faction]?.find((t) => t.id === techId);
    if (found) return found.name;
  }
  return techId;
}

export function getCodexWorldName(sectorId: string): string {
  return SECTOR_BY_ID[sectorId]?.name ?? sectorId;
}

export function searchCodexEntries(rawQuery: string): CodexSearchResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const results: CodexSearchResult[] = [];

  // Overview chronology
  for (const ev of CODEX_OVERVIEW.chronology) {
    if (
      `${ev.year} ${ev.title} ${ev.location} ${ev.summary} ${ev.detail}`.toLowerCase().includes(query)
    ) {
      results.push({
        id: `ov-ev-${ev.id}`,
        tab: 'overview',
        chapter: 'history',
        category: 'Timeline',
        title: `${ev.year} — ${ev.title}`,
        snippet: ev.summary,
        factionLabel: 'Erebus Archive',
      });
    }
  }

  // Overview key worlds
  for (const world of CODEX_OVERVIEW.keyWorlds) {
    const sector = SECTOR_BY_ID[world.sectorId];
    if (!sector) continue;
    if (
      `${sector.name} ${sector.description} ${world.strategicSignificance} ${world.contestedBy}`
        .toLowerCase()
        .includes(query)
    ) {
      results.push({
        id: `ov-w-${world.sectorId}`,
        tab: 'overview',
        chapter: 'worlds',
        category: 'Sector',
        title: sector.name,
        snippet: world.strategicSignificance,
        factionLabel: 'Erebus Archive',
      });
    }
  }

  // Faction dossiers
  for (const fid of CODEX_FACTION_ORDER) {
    const d = CODEX_FACTIONS[fid];
    if (
      `${d.title} ${d.kicker} ${d.motto} ${d.leadSummary} ${d.overviewParagraphs.join(' ')}`
        .toLowerCase()
        .includes(query)
    ) {
      results.push({
        id: `fac-ov-${fid}`,
        tab: fid,
        chapter: 'overview',
        category: 'Faction',
        title: d.title,
        snippet: d.leadSummary,
        factionLabel: d.shortName,
      });
    }

    for (const ev of d.timeline) {
      if (`${ev.year} ${ev.title} ${ev.location} ${ev.summary} ${ev.detail}`.toLowerCase().includes(query)) {
        results.push({
          id: `fac-ev-${fid}-${ev.id}`,
          tab: fid,
          chapter: 'history',
          category: 'History',
          title: `${ev.year} — ${ev.title}`,
          snippet: ev.summary,
          factionLabel: d.shortName,
        });
      }
    }

    for (const doc of d.doctrines) {
      if (`${doc.title} ${doc.discipline} ${doc.summary} ${doc.analysis} ${doc.fieldApplication}`.toLowerCase().includes(query)) {
        results.push({
          id: `fac-doc-${fid}-${doc.id}`,
          tab: fid,
          chapter: 'doctrine',
          category: 'Doctrine',
          title: doc.title,
          snippet: doc.summary,
          factionLabel: d.shortName,
        });
      }
    }

    for (const fig of d.figures) {
      if (`${fig.name} ${fig.title} ${fig.station} ${fig.bio} ${fig.quote}`.toLowerCase().includes(query)) {
        results.push({
          id: `fac-fig-${fid}-${fig.id}`,
          tab: fid,
          chapter: 'command',
          category: 'Command',
          title: fig.name,
          snippet: fig.title,
          factionLabel: d.shortName,
        });
      }
    }

    for (const vessel of d.vessels) {
      const unit = UNITS[vessel.unitId];
      if (!unit) continue;
      if (
        `${unit.name} ${unit.role} ${vessel.classification} ${vessel.operationalNote} ${vessel.historicalRecord}`
          .toLowerCase()
          .includes(query)
      ) {
        results.push({
          id: `fac-ves-${fid}-${vessel.unitId}`,
          tab: fid,
          chapter: 'vessels',
          category: 'Vessel',
          title: unit.name,
          snippet: vessel.operationalNote,
          factionLabel: d.shortName,
        });
      }
    }
  }

  return results;
}

export function validateCodexReferences(): {
  valid: boolean;
  missingUnits: string[];
  missingSectors: string[];
  missingTechs: string[];
} {
  const missingUnits: string[] = [];
  const missingSectors: string[] = [];
  const missingTechs: string[] = [];

  for (const w of CODEX_OVERVIEW.keyWorlds) {
    if (!SECTOR_BY_ID[w.sectorId]) missingSectors.push(w.sectorId);
  }

  for (const fid of CODEX_FACTION_ORDER) {
    const d = CODEX_FACTIONS[fid];
    if (!SECTOR_BY_ID[d.homeworldId]) missingSectors.push(d.homeworldId);
    for (const v of d.vessels) {
      if (!UNITS[v.unitId]) missingUnits.push(v.unitId);
    }
    for (const doc of d.doctrines) {
      for (const tid of doc.relatedTechIds) {
        const exists = TECH_TREE[fid]?.some((t) => t.id === tid);
        if (!exists) missingTechs.push(tid);
      }
    }
  }

  return {
    valid: missingUnits.length === 0 && missingSectors.length === 0 && missingTechs.length === 0,
    missingUnits,
    missingSectors,
    missingTechs,
  };
}
