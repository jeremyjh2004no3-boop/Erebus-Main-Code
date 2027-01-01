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
    'Bounded by dense mineral asteroid belts and linked by forty-eight navigable hyperlane junctions, the Erebus Expanse now lies fractured between four irreconcilable naval powers. The Thanaric Empire, United Federation of Xyntaria, and Vanati Corporate Directorate spent a century fortifying border worlds—never imagining their condemned Class-IV labor rigs would seize the northern slag foundries and declare organic life itself obsolete.',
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
      strategicSignificance: 'Capital stronghold of Foinix in the Xeraphen System and seat of House Xeraphen.',
      contestedBy: 'Thanaric Sovereign Homeworld',
    },
    {
      sectorId: 'xyntaria_prime',
      strategicSignificance: 'Capital world of Eudora in the Xyntaria System and seat of the Federal Assembly.',
      contestedBy: 'Xyntaria Sovereign Homeworld',
    },
    {
      sectorId: 'vanati_prime',
      strategicSignificance: 'Corporate capital of Sintra Nova and automated assembly heart of the Directorate.',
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
      thanaric: 'Imperial Ironclad Warfare — heavy armor & forward siege batteries',
      xyntaria: 'Unified Fleet Operations — balanced combined-arms versatility',
      vanati: 'Automated Carrier Warfare — drone swarms, speed & rail artillery',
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
    title: 'Thanaric Empire',
    shortName: 'Thanaric',
    kicker: 'House Xeraphen · Imperial Ironclad Warfare & Thanarite Might',
    motto: 'Iron endures where treaties fracture.',
    mottoAttribution: 'Standing Order I, Foinix Imperial War College',
    accentHex: '#e4b44f',
    secondaryHex: '#c93b2e',
    homeworldId: 'thanaric_prime',
    plateCaption:
      'Fig. 2 — Heavy ironclad battleline departing Foinix in the Xeraphen System under House Xeraphen banners.',
    leadSummary:
      'One of the oldest and most formidable imperial civilizations in known space, ruled from Foinix by Emperor Dieter Xeraphen and sustained by the divine inheritance of Thanarites.',
    accession: [
      { label: 'Capital / System', value: 'Foinix (Xeraphen System)' },
      { label: 'Government', value: 'Absolute Hereditary Monarchy (House Xeraphen)' },
      { label: 'Ruling Sovereign', value: 'Emperor Dieter Xeraphen' },
      { label: 'Strategic Material', value: 'Thanarites (Divine Inheritance)' },
      { label: 'Production Rate', value: `${Math.round(FACTIONS.thanaric.productionSpeedMult * 100)}% Standardized Output` },
      { label: 'Preferred Doctrine', value: 'Imperial Ironclad Warfare' },
    ],
    overviewParagraphs: [
      'The Thanaric Empire is one of the oldest and most powerful imperial civilizations in known space, ruled by the ancient House Xeraphen. Its origins trace back to the aftermath of an ancient celestial catastrophe, when surviving populations settled within the resource-rich Xeraphen System. Over generations, competing territories gradually unified under House Xeraphen, establishing an imperial dynasty that has ruled for over a millennium from its capital, Foinix—the political, cultural, and military heart of the Empire.',
      'Under Emperor Dieter Xeraphen, the Empire maintains an absolute hereditary monarchy in which the Emperor holds supreme authority over the state, its institutions, and its armed forces, supported by powerful aristocratic houses, imperial ministers, and military commanders. Thanarian society rests upon Imperial Supremacy, Militarism, and Imperial Order. Thanarites are regarded not merely as an industrial resource, but as a divine inheritance symbolizing the Empire’s historical destiny and reinforcing the authority of House Xeraphen.',
      'The Imperial Navy embodies these principles through Imperial Ironclad Warfare. Its warships carry massive armor plating, powerful energy shields, heavy artillery, and formidable forward-facing weapon batteries designed to dismantle enemy formations through direct engagements and concentrated firepower. Yet this doctrine carries weaknesses: Thanaric vessels are expensive, relatively slow, and vulnerable to highly mobile enemies or sustained fighter attacks. With valuable meteorite remnants discovered in the Erebus System, Emperor Dieter Xeraphen intends to secure its resources, capture its installations, and tolerate no rival equal.',
    ],
    governanceNote:
      'Supreme authority radiates from Emperor Dieter Xeraphen and House Xeraphen at Foinix through aristocratic houses, imperial ministers, and the five-tier naval commission ladder culminating in Council Lords who command entire dreadnought armadas.',
    strengths: [
      'Massive Thanarite armor plating, powerful shields, and formidable forward-facing batteries.',
      'Devastating siege artillery, spinal jaw-cannons, and synchronized VLS missile salvos.',
      'Unmatched durability in direct engagements and fortified chokepoints such as Iron Gate.',
    ],
    vulnerabilities: [
      'Expensive hulls with slower shipyard turnover than automated Vanati Directorate rings.',
      'Relatively slow maneuvers leave unescorted dreadnoughts exposed to mobile flankers.',
      'Vulnerable to sustained starfighter and torpedo swarms without disciplined escort screens.',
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
        year: 'Millennium Past',
        era: 'Catastrophe Age',
        title: 'Unification Under House Xeraphen',
        location: 'Foinix, Xeraphen System',
        summary: 'Survivors of an ancient celestial catastrophe rally beneath House Xeraphen.',
        detail:
          'Over generations, rival settlements across the Xeraphen System consolidated under House Xeraphen, establishing an absolute hereditary dynasty and raising Foinix as the imperial capital.',
      },
      {
        id: 'th_thanarite',
        year: 'Cycle 141',
        era: 'Armament Age',
        title: 'Discovery of Thanarites',
        location: 'Xeraphen System',
        summary: 'Sacred high-density Thanarite ore becomes the foundation of Imperial metallurgy.',
        detail:
          'Revered as a divine inheritance rather than mere industrial ore, Thanarite composite armor enabled the massive forward-braced prows and reactive bulkheads that define Imperial Ironclad Warfare.',
      },
      {
        id: 'th_iron_gate',
        year: 'Cycle 194',
        era: 'Consolidation Era',
        title: 'Construction of the Iron Gate Line',
        location: 'Iron Gate',
        summary: 'Imperial engineers fortify the primary hyperlane approach toward the Core.',
        detail:
          'Twin bastion rings and garrison fleets turned Iron Gate into the Empire’s western anvil, projecting Imperial Order across the surrounding marches.',
      },
      {
        id: 'th_thorax',
        year: 'Cycle 236',
        era: 'Modernization',
        title: 'Commissioning of Spinal Siege Hulls',
        location: 'Foinix',
        summary: 'Artillery theorists standardize fortress-breaking dreadnought classes.',
        detail:
          'Refining Imperial Ironclad Warfare against shielded rivals, the Admiralty commissioned the Thorax, Skaar, Imperator, and Voran lines to concentrate overwhelming forward firepower.',
      },
      {
        id: 'th_erebus_edict',
        year: 'Cycle 254',
        era: 'Total War Era',
        title: 'Erebus Expedition & Command Barge Edict',
        location: 'Foinix',
        summary: 'Emperor Dieter Xeraphen orders mobilization to secure Erebus meteorite remnants.',
        detail:
          'Alongside the Imperial Command Barge edict preserving flag officers behind the line, House Xeraphen committed its battlefleets to establish undisputed imperial authority in Erebus.',
      },
    ],
    doctrines: [
      {
        id: 'th_doc_armor',
        index: '01',
        title: 'Imperial Ironclad Warfare & Thanarite Plating',
        discipline: 'Survivability',
        summary: 'Absorb first-strike volleys with massive armor mass and forward-facing strength.',
        analysis:
          'Every cruiser and capital ship carries sloped multi-layer Thanarite plating backed by reactive bulkhead bracing and heavy energy shields, engineered to dominate direct engagements even after prolonged bombardment.',
        fieldApplication:
          'Anchor your formation with heavy prows pointed toward the enemy fleet while sheltering tenders and Command Barges behind the firing line.',
        relatedTechIds: ['th_heavy_armor', 'th_reactive_bulkheads', 'th_skaar_juggernaut'],
        metrics: [
          { label: 'Core Doctrine', value: 'Ironclad Warfare' },
          { label: 'Formation', value: 'Broadside Line' },
        ],
      },
      {
        id: 'th_doc_artillery',
        index: '02',
        title: 'Concentrated Siege Artillery & VLS Salvos',
        discipline: 'Ordnance',
        summary: 'Dismantle enemy formations with synchronized heavy artillery and missile arcs.',
        analysis:
          'Rather than dispersing shots across nimble scouts, Thanaric fire-control synchronizes plasma coils, rail penetrators, and vertical-launch missile silos to shatter priority capitals and orbital bastions simultaneously.',
        fieldApplication:
          'Pair Mars and Imperator capital batteries with Valk missile cruisers to break shielded Federation lines from stand-off range.',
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
        summary: 'Sustain expensive ironclad campaigns through secured silos and mobile tenders.',
        analysis:
          'Because Imperial warships demand vast ore and credit investment, the Grand Quartermaster Office attaches armored tenders and standardized munition depots so siege lines hold contested sectors indefinitely.',
        fieldApplication:
          'Secure mining and refinery moons early, expand treasury vaults, and escort forward pushes with Morgath tenders.',
        relatedTechIds: ['th_vault_protocols_1', 'th_fleet_tender_corps', 'th_imperial_quartermaster'],
        metrics: [
          { label: 'Sustainment', value: 'High Endurance' },
          { label: 'Support Hull', value: 'Morgath Tender' },
        ],
      },
      {
        id: 'th_doc_command',
        index: '04',
        title: 'Dynastic Order & Tiered Commission Ladder',
        discipline: 'Command',
        summary: 'Rigid five-rank advancement binds fleet capacity to loyalty and House Xeraphen.',
        analysis:
          'Imperial naval law links ship capacity to aristocratic and military charter. Early expeditions sail under frontline officers before Council Charters unlock Grand Marshals commanding 64-point siege armadas.',
        fieldApplication:
          'Protect the Imperial Command Barge behind the battleline; losing the barge fractures morale and removes the officer permanently.',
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
        name: 'Emperor Dieter Xeraphen',
        title: 'Absolute Monarch of the Thanaric Empire',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/thanaric/gov_0.jpg',
        station: 'Imperial Palace, Foinix',
        bio: 'Ruling sovereign of House Xeraphen overseeing the Imperial ministries, aristocratic houses, and the Erebus expedition to secure the region’s meteorite remnants.',
        quote: 'Erebus is not merely ore. It is the measure of House Xeraphen’s destiny.',
      },
      {
        id: 'th_fig_cmd',
        name: 'Grand Marshal Gorath',
        title: 'Supreme Warlord of the Western March',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/thanaric/command_0.jpg',
        station: 'Iron Gate Defense Ring',
        bio: 'Veteran practitioner of Imperial Ironclad Warfare who perfected rotating heavy artillery lines across Iron Gate.',
        quote: 'Hold the center. Let their screens spend themselves upon Thanarite.',
      },
      {
        id: 'th_fig_pilot',
        name: 'Ace Pilot Vex',
        title: 'Lead Interceptor Commander',
        rankRole: 'pilot',
        portraitSrc: '/assets/portraits/thanaric/pilot_0.jpg',
        station: 'Aurelius Carrier Wing',
        bio: 'Decorated striker tasked with screening slow Imperial dreadnoughts from sustained fighter attacks and torpedo swarms.',
        quote: 'Keep the sky clear around the big guns—history remembers the line.',
      },
    ],
    vessels: [
      {
        unitId: 'thanaric_command_ship',
        classification: 'Flag Officer Vessel',
        operationalNote: 'Ceremonial rear-line headquarters coordinating Imperial Ironclad lines.',
        historicalRecord: 'Mandated for every employed Thanaric Admiral after Cycle 254.',
      },
      {
        unitId: 'voran',
        classification: 'Sovereign Siege Monster',
        operationalNote: 'Monstrous horned dreadnought cradling the Extinction Siege Lance and unleashing seismic dread pulses across the frontline.',
        historicalRecord: 'Laid down in the sovereign drydocks of Foinix under House Xeraphen charter.',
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
    kicker: 'Eudora · Constitutional Republic & Unified Fleet Operations',
    motto: 'One network, unbroken shields.',
    mottoAttribution: 'Charter of the Federal Assembly, Eudora',
    accentHex: '#34d399',
    secondaryHex: '#166534',
    homeworldId: 'xyntaria_prime',
    plateCaption:
      'Fig. 3 — Unified Federation task force deployed above Eudora with overlapping emerald barrier arcs.',
    leadSummary:
      'Founded by survivors of the Great Exodus from Earth and the Old World, the United Federation of Xyntaria governs from Eudora under President Alexander Renaud and deploys balanced combined-arms fleets through Unified Fleet Operations.',
    accession: [
      { label: 'Capital / System', value: 'Eudora (Xyntaria System)' },
      { label: 'Government', value: 'Constitutional Federal Republic' },
      { label: 'Head of State', value: 'President Alexander Renaud' },
      { label: 'Legislature & Courts', value: 'Senate, House & Federal Supreme Court' },
      { label: 'Production Rate', value: `${Math.round(FACTIONS.xyntaria.productionSpeedMult * 100)}% Standardized Output` },
      { label: 'Preferred Doctrine', value: 'Unified Fleet Operations' },
    ],
    overviewParagraphs: [
      'The United Federation of Xyntaria traces its heritage to the Great Exodus from Earth—remembered in Federation archives as the Old World—when colonial fleets crossed deep space to settle the fertile Xyntaria System. Establishing their capital on Eudora, the descendants of those pioneers built a constitutional federal republic committed to shared defense, technological stewardship, and democratic representation.',
      'Executive authority rests with President Alexander Renaud alongside a bicameral Federal Assembly—composed of the Senate and the House of Representatives—balanced by an independent Federal Supreme Court. Bio-augmented neural links connect Xyntarian bridge crews across capital ships and escorts alike, enabling split-second telemetry sharing and overlapping emerald shield harmonics.',
      'In combat, the Federation practices Unified Fleet Operations: balanced combined-arms task forces blending adaptable multi-role cruisers, directional forward shields, sensor coordination, and disciplined strike wings. Rather than gambling on extreme fragility or sluggish mass, Xyntarian Admirals preserve cohesion so every ship amplifies its neighbors.',
    ],
    governanceNote:
      'Democratic oversight flows from the Federal Assembly and Federal Supreme Court at Eudora under President Alexander Renaud. Officer commissions advance through merit boards and administrative integration across the five-tier Admiral ladder.',
    strengths: [
      'Overlapping emerald shield harmonics and directional forward barrier technology.',
      'Unified Fleet Operations telemetry bonuses linking escorts, cruisers, and capitals.',
      'Adaptable, modular fleet roster capable of countering both heavy siege lines and swarms.',
    ],
    vulnerabilities: [
      'Fewer specialized extreme-range super-artillery hulls than Thanaric dreadnought lines.',
      'Reliance on coordinated shield integrity exposes scattered ships to ion disruption.',
      'Maintaining tight combined-arms discipline requires careful positioning against pincers.',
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
        year: 'Exodus Era',
        era: 'Great Exodus',
        title: 'Departure from the Old World & Founding of Eudora',
        location: 'Eudora, Xyntaria System',
        summary: 'Colony arks escaping Earth establish the first permanent Federation capital.',
        detail:
          'Preserving records of the Old World inside orbital archives, the Great Exodus settlers founded Eudora and turned high-output electromagnetic barrier lattices into the cornerstone of planetary and naval defense.',
      },
      {
        id: 'xy_neural_link',
        year: 'Cycle 189',
        era: 'Augmentation Era',
        title: 'First Neural-Visor Bridge Trials',
        location: 'Eudora',
        summary: 'Direct optical-neural interfaces halve reaction times in multi-ship maneuvers.',
        detail:
          'Linking helm, shield modulation, and gunnery officers through cortical relays enabled every task force to coordinate as one synchronized network.',
      },
      {
        id: 'xy_charter',
        year: 'Cycle 218',
        era: 'Consolidation Era',
        title: 'Ratification of the Federal Constitution',
        location: 'Eudora',
        summary: 'Member worlds establish the bicameral Federal Assembly and Federal Supreme Court.',
        detail:
          'Standardizing drydock interfaces and hull modularity across the Xyntaria System, the Senate and House of Representatives unified regional militias under Unified Fleet Operations.',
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
        location: 'Eudora',
        summary: 'President Alexander Renaud authorizes uplink ships for every Federation task force.',
        detail:
          'Separating high-bandwidth tactical coordination from frontline gunships stabilized fleet morale across long campaigns in the Erebus Expanse.',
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
          'Xyntarian engineers synchronize shield frequency across neighboring hulls, absorbing lethal alpha strikes before regenerating rapidly out of fire. Specialized cruisers like the Providence project directional barriers that deflect frontal cannon fire.',
        fieldApplication:
          'Keep enemy fleets in your forward arc and rotate wounded hulls back so harmonics reboot before armor plating is breached.',
        relatedTechIds: ['xy_barrier_capacitors_1', 'xy_providence_barriers'],
        metrics: [
          { label: 'Core Defense', value: 'Shield Harmonic' },
          { label: 'Key Hull', value: 'Providence Cruiser' },
        ],
      },
      {
        id: 'xy_doc_telemetry',
        index: '02',
        title: 'Unified Fleet Operations Telemetry',
        discipline: 'Sensors',
        summary: 'Share live target locks and firing solutions across an entire battleline.',
        analysis:
          'Every Federation captain sees the battlefield through a merged sensory lattice. Neural visors flag exposed engines, depleted shields, and priority weapon arrays so cruisers and capitals divide fire without wasteful overkill.',
        fieldApplication:
          'Use Watcher scouts and sensor rings to expose cloaked raiders and coordinate subsystem strikes against dreadnought engines.',
        relatedTechIds: ['xy_fleet_datalink', 'xy_combined_doctrine'],
        metrics: [
          { label: 'Doctrine', value: 'Unified Ops' },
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
          'Federation classes share standardized power cores, armor gussets, and repair mounts—letting newly secured worlds spin up drydock output quickly after liberation.',
        fieldApplication:
          'Field balanced mixed fleets pairing Sovereign battleships with Concord, Tempest, and Reclaimer cruisers to adapt to any threat.',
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
          'Neural Command vessels act as living relays connecting every bridge officer in the sector. Losing the uplink severs the tactical calm crews rely on, dropping morale rapidly until the line stabilizes.',
        fieldApplication:
          'Keep Federation Neural Command vessels sheltered behind shielded destroyers and combine high-tier officers for deep pushes.',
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
        name: 'President Alexander Renaud',
        title: 'President of the United Federation of Xyntaria',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/xyntaria/gov_0.jpg',
        station: 'Federal Capitol, Eudora',
        bio: 'Elected leader presiding over the Federal Assembly—Senate and House of Representatives—and guardian of the Old World Exodus charter during the Erebus conflict.',
        quote: 'From the Old World we carried law, science, and unity. We will not surrender them at Erebus.',
      },
      {
        id: 'xy_fig_cmd',
        name: 'High Marshal Marcus Vale',
        title: 'Fleet Marshal of the Southern Arc',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/xyntaria/command_0.jpg',
        station: 'Sable Mire Task Force',
        bio: 'Pragmatic tactician credited with turning Unified Fleet Operations shield walls into adaptable offensive wedges.',
        quote: 'Absorb their fury. Read their telemetry. Dismantle their line piece by piece.',
      },
      {
        id: 'xy_fig_pilot',
        name: 'Ace Pilot Nadia Kest',
        title: 'Bio-Augmented Wing Leader',
        rankRole: 'pilot',
        portraitSrc: '/assets/portraits/xyntaria/pilot_0.jpg',
        station: 'Resolute Carrier Group',
        bio: 'Neural-linked strike pilot operating shielded interceptors to counter missile volleys and flank hostile command ships.',
        quote: 'Visor online, shield lock green. Give us the vector.',
      },
    ],
    vessels: [
      {
        unitId: 'xyntaria_command_ship',
        classification: 'Flag Officer Vessel',
        operationalNote: 'Mobile neural-uplink bridge anchoring Unified Fleet Operations morale.',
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
        historicalRecord: 'Most widely produced vessel across Eudora and frontier drydocks.',
      },
    ],
  },

  vanati: {
    id: 'vanati',
    catalogCode: 'Dossier III · Directorate',
    title: 'Vanati Corporate Directorate',
    shortName: 'Vanati',
    kicker: 'Daeseol Group · Automated Carrier Warfare & Sinbiloun Industry',
    motto: 'Speed is armor; foresight is profit.',
    mottoAttribution: 'Board Directive IV, Sintra Nova Directorate',
    accentHex: '#38bdf8',
    secondaryHex: '#0c4a6e',
    homeworldId: 'vanati_prime',
    plateCaption:
      'Fig. 4 — Automated slipway ring at Sintra Nova launching cobalt strike wings manufactured by Jungseol Shipyards.',
    leadSummary:
      'A corporate oligarchy originating from Sintra Nova in the Sintra System, steered by Daeseol Group and cyborg Chairman Choi Taegyu, deploying Automated Carrier Warfare fueled by Sinbiloun refinement.',
    accession: [
      { label: 'Capital / System', value: 'Sintra Nova (Sintra System)' },
      { label: 'Government', value: 'Corporate Oligarchy (Corporate Directorate)' },
      { label: 'Executive Chair', value: 'Chairman Choi Taegyu (Daeseol Group)' },
      { label: 'Key Material', value: 'Sinbiloun (Celestial Remnant Alloy)' },
      { label: 'Production Rate', value: `${Math.round(FACTIONS.vanati.productionSpeedMult * 100)}% Automated Output` },
      { label: 'Preferred Doctrine', value: 'Automated Carrier Warfare' },
    ],
    overviewParagraphs: [
      'The Vanati Corporate Directorate, commonly known as the Vanati Corporation, is a powerful corporate civilization originating from the Sintra System. Its foundations emerged through the consolidation of influential conglomerates, financial institutions, and technological enterprises—transforming its capital, Sintra Nova, into an industrial powerhouse governed by the Corporate Directorate rather than monarchs or elected chambers.',
      'At the center of this system stands Daeseol Group, led by Chairman Choi Taegyu. Daeseol’s rise was forged by the refinement of Sinbiloun, a highly valuable material derived from ancient celestial remnants. Its industrial applications vaulted Daeseol to supremacy, while its hazardous properties exacted a lasting personal toll on Taegyu, who became a cyborg after suffering severe injuries from Sinbiloun exposure. Strategic shipbuilding and ordnance are anchored by Jungseol Shipyards and Nishimura Arms Company.',
      'Driven by Corporate Capitalism, Technological Advancement, and Economic Supremacy, Vanati wages war through Automated Carrier Warfare. Instead of slugging out battles of attrition with heavy ironclads, Directorate fleets rely on robotic shipyard velocity, deep-array stealth optics, long-range rail artillery, and relentless automated carrier wings to outpace, flank, and overwhelm rivals economically and tactically.',
    ],
    governanceNote:
      'Political and military authority is concentrated among member conglomerates of the Corporate Directorate at Sintra Nova, led by Chairman Choi Taegyu and Daeseol Group. Officer commissions operate as executive fleet charters ratified by the board.',
    strengths: [
      'Fastest automated shipyard production rate powered by Jungseol Shipyards ring infrastructure.',
      'Dominant Automated Carrier Warfare doctrine with stealth recon and agile strike wings.',
      'High-output Nishimura Arms Company capacitors and precision long-range rail artillery.',
    ],
    vulnerabilities: [
      'Lighter individual hull plating requires constant maneuvering and fighter screens.',
      'Sustained head-on brawls against Thanaric ironclads drain carrier wing reserves rapidly.',
      'Depends on uninterrupted Sinbiloun and alloy convoys to keep automated rings fed.',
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
        era: 'Consolidation Age',
        title: 'Founding of Jungseol Shipyards',
        location: 'Sintra Nova',
        summary: 'Automated gantry arms revolutionize orbital vessel assembly speed.',
        detail:
          'Backed by Sintra System conglomerates, Jungseol Shipyards introduced robotic ring slipways that cut capital assembly times in half and established Vanati’s manufacturing supremacy.',
      },
      {
        id: 'va_sinbiloun',
        year: 'Cycle 162',
        era: 'Industrial Era',
        title: 'Daeseol Refinement of Sinbiloun',
        location: 'Sintra Nova',
        summary: 'Daeseol Group unlocks industrial refinement of celestial remnant Sinbiloun.',
        detail:
          'Refining Sinbiloun cemented Daeseol Group’s dominance across the Corporate Directorate, though catastrophic exposure injuries forced Chairman Choi Taegyu into permanent cybernetic reconstruction.',
      },
      {
        id: 'va_directorate',
        year: 'Cycle 179',
        era: 'Corporate Reform',
        title: 'Charter of the Corporate Directorate',
        location: 'Sintra Nova',
        summary: 'Major conglomerates formalize oligarchic rule over the Sintra System.',
        detail:
          'Unifying finance, logistics, and defense manufacturing under one board empowered rapid reinvestment into Automated Carrier Warfare and deep-space relay networks.',
      },
      {
        id: 'va_capacitor',
        year: 'Cycle 231',
        era: 'Modernization',
        title: 'Nishimura Capacitor Grid Rollout',
        location: 'Solaris Wells',
        summary: 'Nishimura Arms Company delivers rapid-cycling shield capacitors.',
        detail:
          'Enabling fast carriers and rail cruisers to recover shields between hit-and-run passes, Nishimura hardware narrowed the durability gap against heavier rivals.',
      },
      {
        id: 'va_link',
        year: 'Cycle 254',
        era: 'Total War Era',
        title: 'Automated Carrier Warfare Mandate',
        location: 'Sintra Nova',
        summary: 'Telemetry flagships coordinate multi-wing strikes from safe stand-off orbits.',
        detail:
          'Equipped with high-bandwidth uplink arrays, Vanati Command Vessels keep automated carrier divisions synchronized across sprawling engagements.',
      },
    ],
    doctrines: [
      {
        id: 'va_doc_auto',
        index: '01',
        title: 'Automated Hangar & Jungseol Ring Logistics',
        discipline: 'Industry',
        summary: 'Out-produce losses and seize early tempo through robotic orbital slipways.',
        analysis:
          'Built around Jungseol Shipyards automation, Vanati shipwright philosophy maximizes build velocity and wing replenishment—rebuilding lost escorts and seizing neutral worlds before rivals finish heavy dreadnoughts.',
        fieldApplication:
          'Expand aggressively toward resource moons early, turning Sinbiloun and alloy income into continuous carrier and escort output.',
        relatedTechIds: ['vx_swarm_avionics', 'vx_automated_gantries'],
        metrics: [
          { label: 'Base Build Rate', value: '128% Output' },
          { label: 'Primary Edge', value: 'Rapid Tempo' },
        ],
      },
      {
        id: 'va_doc_sensors',
        index: '02',
        title: 'Deep-Array Optics & Stealth Recon',
        discipline: 'Reconnaissance',
        summary: 'Detect hostile fleets first, cloak approaches, and strike weak flanks.',
        analysis:
          'Information is corporate leverage. Deep-array optical sensors extend target locks beyond enemy visual horizons while Ghost frigates slip past pickets to mark priority capitals.',
        fieldApplication:
          'Pair Ghost reconnaissance hulls with Solaria long-range rail artillery so enemies absorb precision fire before closing into broadside range.',
        relatedTechIds: ['vx_missile_salvo', 'vx_stealth_optics'],
        metrics: [
          { label: 'Optics Doctrine', value: 'First-Spot' },
          { label: 'Stealth Scout', value: 'Ghost Frigate' },
        ],
      },
      {
        id: 'va_doc_carriers',
        index: '03',
        title: 'Automated Carrier Warfare & Nishimura Tech',
        discipline: 'Strike Craft',
        summary: 'Saturate enemy point-defense with agile Wasp, Hornet, and bomber waves.',
        analysis:
          'Anchored by Alpha, Revered, and Zephyr carriers backed by Nishimura Arms Company capacitor grids, Directorate task forces swarm engines, pick off isolated escorts, and envelop heavy capitals from multiple vectors.',
        fieldApplication:
          'Use pincer and echelon formation presets so strike wings hit slow ironclads from opposite angles while cruisers kite at maximum range.',
        relatedTechIds: ['vx_capital_foundry', 'vx_astra_deck'],
        metrics: [
          { label: 'Core Doctrine', value: 'Carrier Warfare' },
          { label: 'Capacitor Tech', value: 'Nishimura Grid' },
        ],
      },
      {
        id: 'va_doc_command',
        index: '04',
        title: 'Directorate Charters & Tactical Uplink',
        discipline: 'Command',
        summary: 'Combine agile flight-corps captains with high-capacity executive fleets.',
        analysis:
          'Each Vanati Admiral coordinates automated wings from a high-sensor, lightly armed Command Vessel chartered by the Corporate Directorate at Sintra Nova.',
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
        name: 'Chairman Choi Taegyu',
        title: 'Chair of Daeseol Group & Corporate Directorate',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/vanati/gov_0.jpg',
        station: 'Daeseol Tower, Sintra Nova',
        bio: 'Cyborg industrialist whose leadership of Daeseol Group and refinement of Sinbiloun reshaped the Sintra System into the dominant corporate oligarchy.',
        quote: 'Sinbiloun took my flesh and gave Vanati the future. Calculate your odds accordingly.',
      },
      {
        id: 'va_fig_cmd',
        name: 'Admiral Zhang',
        title: 'Heavy Dreadnought & Ring Commander',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/vanati/command_0.jpg',
        station: 'First Directorate Strike Armada',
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
        operationalNote: 'High-sensor telemetry flagship linking Automated Carrier Warfare divisions.',
        historicalRecord: 'Assigned to every commissioned Vanati Admiral after Cycle 254.',
      },
      {
        unitId: 'meridian',
        classification: 'Battleship-Carrier Hybrid',
        operationalNote: 'Pinnacle Directorate capital uniting the Meridian Prism Cannon super-accelerator with full fighter and bomber carrier bays.',
        historicalRecord: 'Constructed across three synchronized bays by Jungseol Shipyards.',
      },
      {
        unitId: 'alpha',
        classification: 'Flagship Carrier',
        operationalNote: 'High-capacity strike carrier fielding relentless fighter and bomber waves.',
        historicalRecord: 'Symbol of Daeseol Group’s Automated Carrier Warfare doctrine.',
      },
      {
        unitId: 'defiler',
        classification: 'Heavy Line Battlecruiser',
        operationalNote: 'Fast, shielded anchor hull escorting Directorate carrier divisions.',
        historicalRecord: 'Proven across dozens of northern lane escort actions.',
      },
      {
        unitId: 'solaria',
        classification: 'Artillery Cruiser',
        operationalNote: 'Long-range rail artillery platform exploiting deep-array optical locks.',
        historicalRecord: 'Engineered by Nishimura Arms Company to crack heavy Thanaric armor.',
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
        classification: 'Self-Repairing Dreadnought',
        operationalNote: 'Towering asymmetrical industrial hulk that continuously welds its own armor and hull in battle while charging the Monolith Slag Lance.',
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
  kurax: {
    id: 'kurax',
    catalogCode: 'ARCHIVE // CLASSIFIED-K0',
    title: 'Kurax Horde',
    shortName: 'Kurax',
    kicker: 'Extragalactic Bio-Invasion Swarm · Dev Mode Archive',
    motto: 'What the void breaks, the brood digests and remembers.',
    mottoAttribution: 'Brood-Seer Qel’zabbath · First Rift-Crossing',
    accentHex: '#a855f7',
    secondaryHex: '#c084fc',
    homeworldId: 'kurax_wormhole',
    plateCaption: 'Living bone-and-basalt breach-citadel anchored beyond the far outer rim of Erebus.',
    leadSummary:
      'An extragalactic organic armada grown from calcified bone-gray plating, bruised basalt chitin, and violet-purple bioluminescence. Emerging from a far-edge wormhole beyond Erebus, the Kurax Horde digests wreckage into Bio-Slag and bypasses traditional industrial shipyards entirely.',
    accession: [
      { label: 'Classification', value: 'Secret Faction (Dev Mode)' },
      { label: 'Origin Point', value: 'Kurax Rift (Far Outer Rim)' },
      { label: 'Architecture', value: 'Calcified Bone & Basalt Chitin' },
      { label: 'Energy Signature', value: 'Muted Violet-Purple Bioluminescence' },
      { label: 'Command Castes', value: 'Brood-Seers · Carapace Wardens · Skitter-Kin' },
    ],
    overviewParagraphs: [
      'No Imperial survey, Directorate probe, or Federation chronicle predicted the fissure that tore open far beyond the edge of Erebus. What drifted out possessed neither serial stamps nor gantry scaffolds—only calcified rib-vaults, bruised volcanic carapace, and violet conduit veins pulsing like living nerves.',
      'Every Kurax vessel and structure carries a metabolic footprint. Where Dronos Crusaders weld scrap onto drydock trusses, Kurax Hatcheries grow interceptors and escorts straight from biomass and ore. Where Thanaric bastions rely on static tungsten bulkheads, Carapace Bastion Domes regenerate chip damage while venting acidic violet vapor.',
      'Bound to a single far-flung wormhole with direct lanes plunging straight into Erebus and Helios, the Horde must strike inward immediately—turning central trade worlds into brood-incubators before the four native powers unite against the breach.',
    ],
    governanceNote:
      'Command flows down three organic castes: ten Brood-Seers navigate rifts and weave harmonic strategy, fifteen Carapace Wardens anchor line fleets and siege formations, and twenty-five Skitter-Kin swarm skirmishes, harvest slag, and tend living hulls.',
    strengths: [
      'High-range hive carriers (Gor-Trax, Thrax-Vec) project massive fighter swarms',
      'Living regeneration and ossuary violet harmonic shielding',
      'Far-edge wormhole entry creates unpredictable flank pressure on Erebus & Helios',
    ],
    vulnerabilities: [
      'Membrane sensors and translucent sails suffer under focused kinetic fire',
      'Exposed initial wormhole foothold forces immediate expansion into the core',
      'Sustained thermal siege saturation overwhelms violet shield relays',
    ],
    doctrineProfile: {
      armor: 78,
      shields: 74,
      firepower: 84,
      mobility: 76,
      automation: 88,
      sensors: 82,
    },
    timeline: [
      {
        id: 'kr_t1',
        year: 'UNKNOWN',
        era: 'Pre-Rift',
        title: 'Drift Beyond the Outer Void',
        location: 'Extragalactic Dark',
        summary: 'Brood-Seer Qel’zabbath charts gravity ripples radiating from the Erebus central star.',
        detail: 'Guided by acoustic tendrils and suspended lodestones, the sleeping hive armada coils outside galactic charting range for centuries.',
        factionRef: 'kurax',
      },
      {
        id: 'kr_t2',
        year: 'EY-419',
        era: 'First Breach',
        title: 'Opening of the Kurax Rift',
        location: 'Kurax Rift',
        summary: 'A Rift-Anchor Beacon pins open a violent violet wormhole at the farthest edge of Erebus.',
        detail: 'The Spore-Bloom Citadel coalesces inside the breach, immediately opening two unstable lanes toward Erebus and Helios.',
        factionRef: 'kurax',
      },
      {
        id: 'kr_t3',
        year: 'EY-419',
        era: 'Incursion',
        title: 'Descent Into the Core',
        location: 'Erebus / Helios Corridor',
        summary: 'Vanguard Vor-Ket swarms and Gor-Trax hive carriers push straight toward the central worlds.',
        detail: 'Forced to abandon isolation, the Horde begins digesting neutral wreckage into growth slurry before native fleets realize the wormhole exists.',
        factionRef: 'kurax',
      },
      {
        id: 'kr_t4',
        year: 'EY-420',
        era: 'Bio-Siege',
        title: 'First Slag-Altar Harvests',
        location: 'Outer Rift',
        summary: 'Slag-Digesting Siphon Altars render shattered escorts into dense growth slurry.',
        detail: 'Carapace Wardens establish forward Calcification Ring Yards around conquered asteroid scars, depriving Dronos tenders of salvage loops.',
        factionRef: 'kurax',
      },
      {
        id: 'kr_t5',
        year: 'EY-421',
        era: 'Metamorphosis',
        title: 'Awakening of Kel-Oss',
        location: 'Central Theater',
        summary: 'The calcified monolith Kel-Oss emerges from the breach to anchor the Horde vanguard.',
        detail: 'Paired with harmonic Ossuary Shield Relays and Gor-Maw siege titans, the Kurax Horde commits to total conquest of the Erebus star system.',
        factionRef: 'kurax',
      },
    ],
    doctrines: [
      {
        id: 'kr_d1',
        index: '01',
        title: 'Metabolic Fleet Growth',
        discipline: 'Bio-Logistics',
        summary: 'Replace industrial drydocks with Spore-Bloom Hatcheries and Calcification Ring Yards.',
        analysis: 'Units germinate from digested Bio-Slag and deep-crust ore rather than prefabricated hulls, rewarding aggressive post-battle salvage denial.',
        fieldApplication: 'Push early into Erebus or Helios to sustain continuous swarm incubation.',
        relatedTechIds: ['kr_spore_vaults_1', 'kr_ring_yards'],
        metrics: [
          { label: 'Hull Origin', value: 'Living Biomass' },
          { label: 'Citadel Yield', value: 'Swarm Incubation' },
        ],
      },
      {
        id: 'kr_d2',
        index: '02',
        title: 'Stand-Off Hive Swarms',
        discipline: 'Carrier Warfare',
        summary: 'Gor-Trax and Thrax-Vec hive carriers stay rear while flooding sectors with Vor-Ket wings.',
        analysis: 'Extended starfighter aggro envelopes let brood carriers saturate enemies before heavy siege leviathans close in.',
        fieldApplication: 'Screen carriers with Vor-Kath and Zul-Trax while swarms dismantle flankers.',
        relatedTechIds: ['kr_brood_carriers', 'kr_rift_flutter'],
        metrics: [
          { label: 'Carrier Range', value: '4,500+ Aggro' },
          { label: 'Strike Craft', value: 'Vor-Ket / Gor-Val' },
        ],
      },
      {
        id: 'kr_d3',
        index: '03',
        title: 'Harmonic Ossuary Defense',
        discipline: 'Fortification',
        summary: 'Carapace Bastion Domes and Ossuary Shield Relays fold violet barriers over regenerating hulls.',
        analysis: 'Living chitin absorbs burst kinetic strikes and mends chip damage between volleys, forcing opponents into sustained thermal siege.',
        fieldApplication: 'Anchor conquered Erebus choke worlds with layered domes and shield relays.',
        relatedTechIds: ['kr_chitin_cruisers', 'kr_magma_ichor'],
        metrics: [
          { label: 'Defense Layer', value: 'Violet Harmonic' },
          { label: 'Counterplay', value: 'Thermal Saturation' },
        ],
      },
      {
        id: 'kr_d4',
        index: '04',
        title: 'Rift-Breach Attrition',
        discipline: 'Strategic Reach',
        summary: 'Far-edge wormhole staging forces an immediate lunge into Erebus or Helios.',
        analysis: 'Rift-Anchor Beacons stabilize non-lane crossings while Brood-Node Incubators poison close-range boarding craft if breached.',
        fieldApplication: 'Bypass outer-rim skirmishes to seize central worlds before rival empires unite.',
        relatedTechIds: ['kr_leviathans', 'kr_rift_strands'],
        metrics: [
          { label: 'Entry Vector', value: 'Kurax Rift' },
          { label: 'Apex Hulls', value: 'Kel-Oss / Gor-Maw' },
        ],
      },
    ],
    figures: [
      {
        id: 'kr_f1',
        name: 'Qel’zabbath',
        title: 'Brood-Seer · Rift-Prophet',
        rankRole: 'gov',
        portraitSrc: '/assets/portraits/kurax/brood_seer.jpg',
        station: 'Kurax Rift · Spore-Bloom Citadel',
        bio: 'Crown-frill ossification and split amber prescience lenses guide the entire Horde through non-lane gravity breaches.',
        quote: 'The star calls. Open the maw and drink its light.',
      },
      {
        id: 'kr_f2',
        name: 'Brontoth',
        title: 'Carapace Warden · Line-Warden',
        rankRole: 'command',
        portraitSrc: '/assets/portraits/kurax/carapace_warden.jpg',
        station: 'Vanguard Breach Group',
        bio: 'Anchored behind a heavy brow-shield, Brontoth directs carapace line walls and volcanic ichor barrages.',
        quote: 'Let their shells shatter on our bone.',
      },
      {
        id: 'kr_f3',
        name: 'Slagwump',
        title: 'Skitter-Kin · Grazer-Drone Lead',
        rankRole: 'soldier',
        portraitSrc: '/assets/portraits/kurax/skitter_kin.jpg',
        station: 'Bio-Slag Harvester Wing',
        bio: 'Leads expendable skitter-packs sweeping derelict fields and feeding growth slurry back to the hatcheries.',
        quote: 'No wreck left cold. No shard left unchewed.',
      },
    ],
    vessels: [
      {
        unitId: 'kurax_command_ship',
        classification: 'Brood-Seer Synapse Ark',
        operationalNote: 'Central neural ark projecting violet harmonic resonance across allied Kurax broods.',
        historicalRecord: 'First entity to emerge intact through the Kurax Rift.',
      },
      {
        unitId: 'kel_oss',
        classification: 'Apex Rift Leviathan',
        operationalNote: 'Fractured floating monolith channeling concentrated rift-beams from across the battlefield.',
        historicalRecord: 'Recorded only in encrypted dev-mode reconnaissance archives.',
      },
      {
        unitId: 'gor_maw',
        classification: 'Siege Vortex Leviathan',
        operationalNote: 'Armored volcanic maw unleashing crushing vortex and ichor barrages.',
        historicalRecord: 'Grown inside the deepest gravity trench of the far breach.',
      },
      {
        unitId: 'gor_trax',
        classification: 'Spore-Womb Hive Carrier',
        operationalNote: 'Stays back at extreme aggro range while releasing relentless Vor-Ket interceptor swarms.',
        historicalRecord: 'Core carrier anchor of every Kurax incursion wing.',
      },
      {
        unitId: 'vor_ket',
        classification: 'Rift-Interceptor',
        operationalNote: 'Swept bone-crescent interceptor firing violet plasma shards through tight turns.',
        historicalRecord: 'Mass-grown continuously inside Spore-Bloom Hatcheries.',
      },
    ],
  },
};

export const CODEX_FACTION_ORDER: FactionId[] = ['thanaric', 'xyntaria', 'vanati', 'dronos', 'kurax'];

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
