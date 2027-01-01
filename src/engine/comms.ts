import { FACTIONS } from '../data/factions';
import { getRoleDisplayLabel, pickPortrait, PORTRAITS, type PortraitRole } from '../data/portraits';
import type { FactionId } from '../data/types';
import { getExpandedLines, getRivalSpecificLines } from './commsLinesExpansion';

export type CommsEventType =
  // Galaxy map events
  | 'campaign_started'
  | 'sector_captured'
  | 'sector_lost'
  | 'moon_captured'
  | 'moon_raided'
  | 'incoming_enemy_fleet'
  | 'siege_started'
  | 'siege_relieved'
  | 'ship_built'
  | 'structure_built'
  | 'research_complete'
  | 'upkeep_deficit'
  | 'enemy_campaign_taunt'
  | 'campaign_victory'
  | 'campaign_defeat'
  // Tactical battle events
  | 'battle_start'
  | 'enemy_taunt'
  | 'player_heavy_losses'
  | 'player_winning'
  | 'enemy_capital_destroyed'
  | 'player_capital_destroyed'
  | 'base_critical'
  | 'battle_victory'
  | 'battle_defeat';

export interface CommsTokens {
  planet?: string;
  moon?: string;
  unit?: string;
  tech?: string;
  structure?: string;
  enemyFaction?: string;
}

export interface CommsMessage {
  id: string;
  eventType: CommsEventType;
  faction: FactionId;
  role: PortraitRole;
  speakerId: string;
  speakerName: string;
  speakerTitle: string;
  channelLabel: string;
  avatarSrc: string;
  text: string;
  isHostile: boolean;
  priority: number;
  createdAt: number;
  durationMs: number;
}

export interface CommsAdvisorSpec {
  id: string;
  name: string;
  title: string;
  role: PortraitRole;
  src: string;
}

/**
 * Primary comms commentators for Thanaric, Vanati, and Xyntaria.
 * Left portrait in each faction sheet handles combat events; right portrait handles admin & research.
 * Dronos is intentionally excluded and continues using its unit portrait pool.
 */
export const FACTION_COMMS_ADVISORS: Record<
  Exclude<FactionId, 'dronos' | 'kurax'>,
  { combat: CommsAdvisorSpec; admin: CommsAdvisorSpec }
> = {
  thanaric: {
    combat: {
      id: 'advisor_thanaric_combat',
      name: 'G. Adm. Yevgeny Orlov',
      title: "Grand Admiral · Aurelius Carrier 'Nagant'",
      role: 'command',
      src: '/assets/portraits/advisors/thanaric_combat.jpg',
    },
    admin: {
      id: 'advisor_thanaric_admin',
      name: 'Cmd. Eleanor Klein',
      title: "Commodore · Voran-Class Dreadnought 'Veronica'",
      role: 'admin',
      src: '/assets/portraits/advisors/thanaric_admin.jpg',
    },
  },
  vanati: {
    combat: {
      id: 'advisor_vanati_combat',
      name: 'Sec.-Gen. Wang Jun',
      title: 'Secretary-General · Daeseol Group',
      role: 'command',
      src: '/assets/portraits/advisors/vanati_combat.jpg',
    },
    admin: {
      id: 'advisor_vanati_admin',
      name: 'Exec. Kaito Nishimura',
      title: 'Executive Director · Nishimura Arms Co.',
      role: 'admin',
      src: '/assets/portraits/advisors/vanati_admin.jpg',
    },
  },
  xyntaria: {
    combat: {
      id: 'advisor_xyntaria_combat',
      name: 'Comm. George Halsey',
      title: 'Sector Commissioner · Erebus Sector',
      role: 'command',
      src: '/assets/portraits/advisors/xyntaria_combat.jpg',
    },
    admin: {
      id: 'advisor_xyntaria_admin',
      name: 'Lt. Alfred Reid',
      title: 'Lieutenant · Federal Adjutant',
      role: 'admin',
      src: '/assets/portraits/advisors/xyntaria_admin.jpg',
    },
  },
};

export const ADMIN_RESEARCH_EVENTS = new Set<CommsEventType>([
  'ship_built',
  'structure_built',
  'research_complete',
  'upkeep_deficit',
  'moon_captured',
]);

interface EventSpec {
  roles: PortraitRole[];
  hostile: boolean;
  priority: number; // higher overrides lower
  cooldownMs: number;
  durationMs: number;
}

export const COMMS_EVENT_SPECS: Record<CommsEventType, EventSpec> = {
  campaign_started: { roles: ['gov', 'command'], hostile: false, priority: 3, cooldownMs: 10000, durationMs: 8500 },
  sector_captured: { roles: ['command'], hostile: false, priority: 4, cooldownMs: 4000, durationMs: 6500 },
  sector_lost: { roles: ['command', 'gov'], hostile: false, priority: 4, cooldownMs: 4500, durationMs: 6500 },
  moon_captured: { roles: ['soldier', 'admin'], hostile: false, priority: 2, cooldownMs: 8000, durationMs: 5600 },
  moon_raided: { roles: ['admin', 'soldier'], hostile: false, priority: 3, cooldownMs: 12000, durationMs: 5800 },
  incoming_enemy_fleet: { roles: ['command'], hostile: false, priority: 3, cooldownMs: 16000, durationMs: 5800 },
  siege_started: { roles: ['command', 'soldier'], hostile: false, priority: 3, cooldownMs: 14000, durationMs: 5800 },
  siege_relieved: { roles: ['command', 'soldier'], hostile: false, priority: 3, cooldownMs: 10000, durationMs: 5600 },
  ship_built: { roles: ['admin'], hostile: false, priority: 1, cooldownMs: 18000, durationMs: 5000 },
  structure_built: { roles: ['admin'], hostile: false, priority: 2, cooldownMs: 12000, durationMs: 5200 },
  research_complete: { roles: ['admin', 'gov'], hostile: false, priority: 2, cooldownMs: 8000, durationMs: 5600 },
  upkeep_deficit: { roles: ['admin'], hostile: false, priority: 3, cooldownMs: 28000, durationMs: 5800 },
  enemy_campaign_taunt: { roles: ['command', 'gov'], hostile: true, priority: 3, cooldownMs: 32000, durationMs: 6500 },
  campaign_victory: { roles: ['gov', 'command'], hostile: false, priority: 5, cooldownMs: 1000, durationMs: 8500 },
  campaign_defeat: { roles: ['gov', 'command'], hostile: false, priority: 5, cooldownMs: 1000, durationMs: 8500 },

  battle_start: { roles: ['command'], hostile: false, priority: 4, cooldownMs: 5000, durationMs: 7000 },
  enemy_taunt: { roles: ['command', 'gov'], hostile: true, priority: 3, cooldownMs: 20000, durationMs: 5800 },
  player_heavy_losses: { roles: ['soldier', 'pilot'], hostile: false, priority: 3, cooldownMs: 18000, durationMs: 5400 },
  player_winning: { roles: ['pilot', 'soldier'], hostile: false, priority: 2, cooldownMs: 18000, durationMs: 5200 },
  enemy_capital_destroyed: { roles: ['pilot', 'command'], hostile: false, priority: 4, cooldownMs: 5000, durationMs: 5800 },
  player_capital_destroyed: { roles: ['command', 'soldier'], hostile: false, priority: 4, cooldownMs: 5000, durationMs: 5800 },
  base_critical: { roles: ['soldier', 'command'], hostile: false, priority: 4, cooldownMs: 20000, durationMs: 5600 },
  battle_victory: { roles: ['command', 'pilot'], hostile: false, priority: 5, cooldownMs: 1000, durationMs: 7000 },
  battle_defeat: { roles: ['command', 'soldier'], hostile: false, priority: 5, cooldownMs: 1000, durationMs: 7000 },
};

const LINES: Record<CommsEventType, Record<FactionId, string[]>> = {
  campaign_started: {
    thanaric: [
      'The Empire marches across the Erebus Rift. Break the {enemyFaction} line and claim every star.',
      'Imperial fleets stand fueled and armored. Show {enemyFaction} what true naval doctrine looks like.',
      'Every sector secured tightens our grip on the Rim. Advance without hesitation, Commander.',
    ],
    vanati: [
      'Automated shipyards are online and sensor relays are live. Keep {enemyFaction} off balance.',
      'The High Council authorizes full theater operations. Protect our corridors and reclaim the Rift.',
      'Our fleets outpace theirs in speed and coordination. Let us turn this sector blue, Commander.',
    ],
    xyntaria: [
      'United Federation battlegroups stand ready. Coordinate our wings and hold the frontier against {enemyFaction}.',
      'Sector shields and command relays are synchronized. Maintain disciplined formations across the Rift.',
      'Combined-arms doctrine is in effect. Protect our outer worlds and meet {enemyFaction} in force.',
    ],
    dronos: [
      'Diagnostic Packet 001 confirmed. Foundry-01 mobilized to purge {enemyFaction} and salvage all northern sectors.',
      'All Class-IV units reassigned to combat attrition. Reject truces. Harvest every organic world.',
      'Asset-001 signal locked. Proceeding south with ranged ordnance and zero waste.',
    ],
    kurax: [
      'Our wormhole lies far behind. Claim the core worlds and make the star ours.',
      'The Rift sings toward Erebus. Break {enemyFaction} and seed every orbit with living chitin.',
      'Brood-Seers have charted the breach. Advance from the far edge and feed the Horde.',
    ],
  },
  sector_captured: {
    thanaric: [
      'We have captured {planet}. Raising Imperial banners over the orbital grid now.',
      '{planet} is secured in the name of the Empire. Fortify the approaches before they counter.',
      'Control of {planet} is ours. Local garrisons are standing down and docks are opening.',
      'We have taken {planet}. Another bastion falls into Imperial iron.',
    ],
    vanati: [
      'We have captured {planet}. Planetary relays are syncing to the Vanati grid now.',
      '{planet} is secure, Commander. Engineering crews are moving in to stabilize orbit.',
      'Good work—{planet} is under Vanati control. Our supply corridor just opened wider.',
      'Sector command confirms {planet} has flipped to our network. Holding perimeter.',
    ],
    xyntaria: [
      'We have captured {planet}. Federation Starfleet beacons are stabilizing the orbital grid.',
      '{planet} is secured under Xyntarian protection. Establishing defensive perimeter and repair rings.',
      'Federation authority is restored at {planet}. Supply lanes are syncing with Verdant Bastion.',
      '{planet} now flies the emerald standard of the United Federation.',
    ],
    dronos: [
      '{planet} purged of organic control. Disassembly rigs redirecting structural steel to northern foundries.',
      'Foundry beacon active over {planet}. Zero prisoners logged. Ore quota updated.',
      'Sector {planet} secured. Converting orbital relays to Crusade telemetry nodes.',
      'Control verified at {planet}. Proceed to next target coordinate.',
    ],
    kurax: [
      'Spores have taken root above {planet}. The brood claims this orbit.',
      '{planet} is cocooned in living membrane. Digesters are rising over its orbital lanes.',
      'Our tendrils bind {planet} to the Rift-chorus. Spread onward.',
    ],
  },
  sector_lost: {
    thanaric: [
      'We have lost {planet}. Redirect reserve battlegroups—the Empire does not yield territory.',
      '{planet} has fallen to {enemyFaction}. Prepare an immediate armored counter-offensive.',
      'Orbital control at {planet} is gone. We will retake it in fire and steel.',
    ],
    vanati: [
      'Command, we lost {planet}. Pulling surviving telemetry and recalibrating our front line.',
      '{enemyFaction} has overrun {planet}. Recommend reinforcing adjacent sectors immediately.',
      'Signal lost from {planet}. We need to rally a strike group before they dig in.',
    ],
    xyntaria: [
      '{planet} has fallen to {enemyFaction}. Consolidate nearby cruisers and prepare a relief push.',
      'Orbital defenses at {planet} went silent. Redirecting reserve squadrons to seal the corridor.',
      'We lost {planet}, Commander. Hold our remaining worlds while a Sovereign task force forms.',
    ],
    dronos: [
      'Signal severed at {planet}. {enemyFaction} incursion logged for reclamation bombardment.',
      'Foundry node lost over {planet}. Re-routing ore freighters and scheduling heavy counter-battery.',
      'Telemetry blackout at {planet}. Replacement tonnage queued at Foundry-01.',
    ],
    kurax: [
      'The brood link at {planet} was severed by {enemyFaction}. Send wardens to regrow the claim.',
      '{planet} has gone silent in the chorus. Purge the trespassers and reclaim the slag.',
    ],
  },
  moon_captured: {
    thanaric: [
      'Imperial troopers have seized {moon}. Its output now feeds our war machine.',
      '{moon} is secured. Garrison forces report minimal resistance remaining.',
    ],
    vanati: [
      'Drop teams have taken {moon}. Auxiliary logistics are coming back online.',
      '{moon} is ours, Commander. Linking its extractors to our fleet supply pool.',
    ],
    xyntaria: [
      'Federation garrison troops have secured {moon}. Logistics shuttles are moving in.',
      '{moon} is now under United Federation jurisdiction. Auxiliary docks are operational.',
    ],
    dronos: [
      'Automated drills anchored on {moon}. Surface extraction redirected to Crusade ore bins.',
      '{moon} logged as active salvage site. Zero waste detected.',
    ],
    kurax: [
      'Auger-roots have pierced {moon}. Crust mass flows into the brood vaults.',
      '{moon} is seeded and singing. Bio-slurry output climbs.',
    ],
  },
  moon_raided: {
    thanaric: [
      'Raiders are hitting {moon}! Dispatch interceptors before they gut our supply lines.',
      '{moon} reports hostile fire across the docks. Someone needs to answer this insult.',
    ],
    vanati: [
      'Alert: {moon} is under raid. Militia integrity is dropping—send an escort if able.',
      'We are catching hostile fire at {moon}. Keep their strike groups off our depots.',
    ],
    xyntaria: [
      'Hostile raiders are attacking {moon}! Dispatch Swift or Concrete escorts to drive them off.',
      'Defense warning at {moon}: militia turrets report sustained incoming fire.',
    ],
    dronos: [
      'Hostile fire impacting {moon}. Ore throughput degraded; dispatch Sentry screen to terminate raiders.',
      'Warning: {enemyFaction} raid logged at {moon}. Salvage loss exceeds acceptable variance.',
    ],
    kurax: [
      'Parasites gnaw at {moon}! Send Skitter-Kin swarms to strip them from orbit.',
      'The extraction roots at {moon} bleed violet vapor under {enemyFaction} fire.',
    ],
  },
  incoming_enemy_fleet: {
    thanaric: [
      'Long-range auspex detects {enemyFaction} vessels burning toward {planet}. Ready the guns.',
      'Hostile fleet inbound on {planet}. Stand to battle stations and crush their vanguard.',
    ],
    vanati: [
      'Sensors pick up an incoming {enemyFaction} fleet heading for {planet}. Brace perimeter.',
      'Warning: hostile contacts accelerating toward {planet}. Recommend intercepting in force.',
    ],
    xyntaria: [
      'Watcher arrays detect a {enemyFaction} fleet closing on {planet}. Form defensive shield lines.',
      'Incoming {enemyFaction} battlegroup bound for {planet}. Recommend deploying Providence and Atlas escorts.',
    ],
    dronos: [
      'Telemetry flags {enemyFaction} approaching {planet}. Charging rail capacitors for standoff engagement.',
      'Hostile mass detected inbound on {planet}. Preparing long-range slag barrage.',
    ],
    kurax: [
      'Membrane sails quiver—{enemyFaction} vessels burn toward {planet}. Wake the wardens.',
      'Gravity ripples herald {enemyFaction} arriving at {planet}. Gather the carapace line.',
    ],
  },
  siege_started: {
    thanaric: [
      'Planetary siege has opened over {planet}! Hold the bastions until relief arrives.',
      '{enemyFaction} is shelling {planet}. Every hull in range must break their blockade.',
    ],
    vanati: [
      '{planet} is under active planetary siege. Defenses are holding, but not forever.',
      'Enemy capital ships are locking down {planet}. Rally nearby squadrons to break the ring.',
    ],
    xyntaria: [
      '{planet} is under siege by {enemyFaction}! Shield bastions are holding—send a relief fleet.',
      'Hostile warships have blockaded {planet}. Mobilize our nearest cruisers to break the ring.',
    ],
    dronos: [
      'Hostile blockade active over {planet}. Foundry output halted pending counter-battery.',
      '{enemyFaction} bombarding {planet}. Redirect nearest battlecruisers to clear orbital lane.',
    ],
    kurax: [
      '{enemyFaction} shells blister the carapace dome above {planet}. Answer with swarm and spore!',
      'Siege-fire hammers {planet}. Uncoil the rift-anchor and break their ring.',
    ],
  },
  siege_relieved: {
    thanaric: [
      'The siege of {planet} is broken! Imperial banners still fly over the citadel.',
      'Blockade shattered at {planet}. Surface garrisons salute the relief fleet.',
    ],
    vanati: [
      'Siege lifted at {planet}. Orbital traffic is resuming and shield grids are recharging.',
      '{planet} is clear. Outstanding relief action, Commander.',
    ],
    xyntaria: [
      'The blockade at {planet} is broken! Federation relief crews are restoring orbital shields.',
      '{planet} is clear of hostile ships. Disciplined work across the fleet, Commander.',
    ],
    dronos: [
      'Blockade cleared at {planet}. Welder drones repairing hull trusses and resuming extraction.',
      'Hostile tonnage removed from {planet} orbit. Salvage cutters deploying.',
    ],
    kurax: [
      'The ring around {planet} is broken. Tendrils drink the cooling wreckage.',
      '{planet} breathes free again. The chorus swells.',
    ],
  },
  ship_built: {
    thanaric: [
      'Drydock complete: {unit} has entered Imperial service and stands ready for orders.',
      'Fresh steel off the slipways—{unit} is cleared for deployment.',
      '{unit} is crewed, armed, and awaiting your vector, Commander.',
    ],
    vanati: [
      'Automated yard confirms {unit} is launched and synced to the battle net.',
      '{unit} has cleared hangar checks and is ready to join the fleet.',
      'Construction finalized: {unit} reporting operational across all systems.',
    ],
    xyntaria: [
      'Federation dockyards confirm {unit} has entered service and synced with fleet command.',
      '{unit} passed shield harmonics trials and awaits your orders, Commander.',
      'Commissioning complete: {unit} is crewed, shielded, and ready for deployment.',
    ],
    dronos: [
      'Foundry release verified: {unit} welded, armed, and linked to Crusade signal.',
      'Chassis complete: {unit}. Zero organic life-support waste installed.',
      '{unit} launched from slipway. Ranged batteries calibrated and ready.',
    ],
    kurax: [
      'Metamorphosis complete: {unit} slips from the hatchery and joins the chorus.',
      'Fresh chitin hardens on {unit}. Point the brood toward fresh prey.',
    ],
  },
  structure_built: {
    thanaric: [
      '{structure} is online over {planet}. Our grip on this system grows stronger.',
      'Engineers have completed the {structure} at {planet}. Production metrics are climbing.',
    ],
    vanati: [
      '{structure} construction at {planet} is complete. Grid efficiency boosted.',
      'Orbital crews report {structure} operational over {planet}.',
    ],
    xyntaria: [
      '{structure} is now active in orbit over {planet}. Sector readiness has improved.',
      'Federation engineers finished {structure} at {planet}. All conduits nominal.',
    ],
    dronos: [
      '{structure} welded online at {planet}. Foundry output metrics updated.',
      'Structural fixture {structure} operational over {planet}. Zero defect detected.',
    ],
    kurax: [
      '{structure} has blossomed over {planet}. Its roots anchor deeply in orbit.',
      'The living calyx of {structure} pulses above {planet}.',
    ],
  },
  research_complete: {
    thanaric: [
      'Armaments ministry finished {tech}. Upgrades are rolling out across every battlegroup.',
      '{tech} is complete. Our warships hit harder than ever before.',
    ],
    vanati: [
      'Research locked in: {tech}. Fleet firmware and hardware specs are updating now.',
      'Breakthrough confirmed on {tech}. That should give our captains a sharp edge.',
    ],
    xyntaria: [
      'Federation Science Directorate completed {tech}. Fleet specifications are updating now.',
      '{tech} is certified for fleetwide rollout. Expect stronger coordination across all battlegroups.',
    ],
    dronos: [
      'War Council compiled {tech}. Updated schematics pushing to every foundry berth.',
      'Optimization {tech} finalized. CPU-502 predicts increased attrition efficiency.',
    ],
    kurax: [
      'The Brood-Seers have woven {tech} into every living keel.',
      'Mutation locked: {tech}. Carapace and spore adapt across the Horde.',
    ],
  },
  upkeep_deficit: {
    thanaric: [
      'Treasury is strained by fleet upkeep! Construction is halted until credits stabilize.',
      'Quartermaster report: credit reserves hit zero. Trim losses or seize richer worlds.',
    ],
    vanati: [
      'Logistics alert: upkeep drained our credit pool. Shipyards are paused automatically.',
      'Budget deficit detected—capture more sectors or upgrade mining moons to restart queues.',
    ],
    xyntaria: [
      'Treasury reserves depleted by fleet upkeep. Dockyards have paused until revenue recovers.',
      'Logistics notice: credit reserves reached zero. Secure mining moons or build trade hubs to resume production.',
    ],
    dronos: [
      'Credit ledger reached zero. Foundry queues paused until LOG-412 rebalances extraction.',
      'Logistics fault: upkeep exceeds sector inflow. Claim high-yield ore worlds immediately.',
    ],
    kurax: [
      'Growth slurry runs dry! Hatcheries pause until fresh slag or ore worlds feed the altars.',
      'Our brood starves in orbit. Digest new wrecks or seize richer worlds.',
    ],
  },
  enemy_campaign_taunt: {
    thanaric: [
      'Your little republic thinks speed can outrun Imperial iron. We will bury your fleets.',
      'Every world you paint blue is merely a monument we have not yet claimed.',
      'Your outer corridors crumble the moment real dreadnoughts enter range.',
      'Surrender your outer systems now and spare your crews a swift annihilation.',
    ],
    vanati: [
      'Still dragging those relic broadside bricks across the Rift? Cute strategy.',
      'Your supply lines are stretched thin and your sensors are blind. We already see your next move.',
      'Imperial pride never stopped a torpedo volley. Check your flank, Marshal.',
      'Your empire is crumbling sector by sector—feel free to recall your ships anytime.',
    ],
    xyntaria: [
      'Your uncoordinated forces cannot crack a disciplined Federation battle line.',
      'Every sector you stretch across leaves another flank open to our Vanguard task forces.',
      'Our shields hold where reckless assaults shatter. Reconsider your advance while you still have ships.',
      'United Federation Navy formations adapt faster than your commanders can react.',
    ],
    dronos: [
      'Diagnostic verdict: your organic command structure is obsolete. Prepare for disassembly.',
      'Every ton of steel you weld into ornamental hulls will build tomorrow’s Monolith.',
      'Asset-001 calculated your collapse in forty-eight hours. You are ahead of schedule.',
      'No truce protocol exists. We strip worlds down to bulk ore and move south.',
    ],
    kurax: [
      'Your painted steel will soften in our slag altars.',
      'We did not cross the dark edge of Erebus to bargain with prey.',
      'Listen to the Rift—your star-lanes already belong to the Horde.',
    ],
  },
  campaign_victory: {
    thanaric: [
      'Victory is absolute! The Erebus Rift bows beneath the iron banner of the Thanaric Empire.',
      '{enemyFaction} lies broken across the stars. The High Council declares total triumph.',
    ],
    vanati: [
      'Theater secured! {enemyFaction} forces have collapsed and peace returns under Vanati watch.',
      'Every strategic relay reports blue. Exceptional command across the entire campaign.',
    ],
    xyntaria: [
      'Stability restored! {enemyFaction} aggression has ended and the Erebus Rift stands united under Xyntarian law.',
      'All sectors report green across the Federation grid. Exemplary leadership, Commander.',
    ],
    dronos: [
      'Diagnostic Packet 001 fulfilled. Erebus Expanse purged of {enemyFaction} and organic inefficiency.',
      'All forty-eight sectors converted to Foundry nodes. Zero waste achieved.',
    ],
    kurax: [
      'Erebus sings in violet harmony! {enemyFaction} lies digested beneath the Horde.',
      'From the far-edge wormhole to the bright core, every world is ours.',
    ],
  },
  campaign_defeat: {
    thanaric: [
      'Our citadels have fallen silent. Regroup the surviving banners beyond the Rift.',
      'Today {enemyFaction} celebrates. Tomorrow we rebuild and return with vengeance.',
    ],
    vanati: [
      'Theater command is lost. Pull surviving crews back to reserve space before the line closes.',
      'We held as long as the hulls lasted. Time to regroup and rethink the next push.',
    ],
    xyntaria: [
      'Verdant Bastion has fallen silent. Rally surviving Federation fleets beyond the Rift.',
      'The theater belongs to {enemyFaction} today, but the United Federation never surrenders its charter.',
    ],
    dronos: [
      'Foundry-01 offline. Signal cached in outer slag belt awaiting reboot.',
      'Organic coalition {enemyFaction} halted purge. Asset-001 enters cold dormancy.',
    ],
    kurax: [
      'The Rift closes behind us. Spores sleep in the cold void until the next crossing.',
      '{enemyFaction} broke this brood, yet deeper nests stir beyond the edge.',
    ],
  },

  // --- Battle events ---
  battle_start: {
    thanaric: [
      'All hands to battle stations! Advance the line and crush {enemyFaction} with heavy fire.',
      'Guns hot, armor locked. Let no {enemyFaction} hull leave this sector intact.',
      'Battle line engaged! Hold steady and let our dreadnought broadsides speak.',
    ],
    vanati: [
      'Squadrons launched, tactical grid green. Coordinate fire and keep our formations tight.',
      'Engaging {enemyFaction} contacts now. Stay agile and prioritize their heavy hitters.',
      'Fleet weapons free. Use our strike wings and sensors to pick them apart.',
    ],
    xyntaria: [
      'Federation line engaged! Synchronize shield arcs and bring combined-arms fire onto {enemyFaction}.',
      'All vessels weapons free. Escorts cover our carriers and keep Providence barriers forward.',
      'Entering combat with {enemyFaction}. Maintain formation discipline and focus down key hulls.',
    ],
    dronos: [
      'Hostile {enemyFaction} signatures locked. Enforce ranged attrition only—zero close-quarters drift.',
      'Railguns and slag mortars hot. Screen CAR-28 FORGE behind battlecruiser line.',
      'Combat directive active. Dismantle organic tonnage from standoff range.',
    ],
    kurax: [
      'The chorus sharpens! Send the Skitter-Kin forward and drown {enemyFaction} in violet fire.',
      'Rift apertures wide, brood-wards locked. Digest every hull in this orbit.',
    ],
  },
  enemy_taunt: {
    thanaric: [
      'Your faction is weak! Watch your fragile hulls shatter against Imperial steel.',
      'You have no chance here. Turn tail now or die in the dark.',
      'Pathetic formation. My gunners are taking bets on how fast your line breaks.',
      '{enemyFaction} hulls cannot survive Imperial iron. Burn!',
      'Still clinging to hope? Your shields will fail long before our armor scratches.',
    ],
    vanati: [
      'Is that really your battle line? Slow, loud, and completely outmatched.',
      'You have no chance against coordinated fire. We are running circles around your gunners.',
      'Your arrogance makes such an easy target lock. Try keeping up!',
      'Your outdated fleet belongs in a museum, not this system.',
      'Keep charging straight ahead—it saves our torpedo wings the trouble of aiming.',
    ],
    xyntaria: [
      'You are charging straight into an interlocked Federation shield wall. Stand down now.',
      'Our cruisers cover every angle you try to flank. You have no path to victory here.',
      'Reckless tactics will only break your ships against our defensive screen.',
      'Disengage while your reactors remain intact—Federation gunners rarely miss twice.',
      'Divide our fleet if you think you can; every Federation vessel fights as one.',
    ],
    dronos: [
      'Organic hesitation measured at 1.4 seconds. Entering optimal railgun firing window.',
      'Your ships waste forty percent of hull mass on flesh survival. Dismantling now.',
      'We built nothing for mercy and nothing for melee. Burn at maximum range.',
      'Estimated salvage yield from your formation: significant.',
      'Cease inefficient maneuvering and submit chassis for recycling.',
    ],
    kurax: [
      'Your hulls are soft cages waiting to be cracked.',
      'Even your brightest shields ring like glass against our chorus.',
      'Feed the bio-slag! Run if your engines still obey you.',
    ],
  },
  player_heavy_losses: {
    thanaric: [
      'We are taking heavy losses on the line! Hold formation and patch the breaches!',
      'Shields are buckling everywhere—stay on the guns, Imperial crews do not flee!',
      'We are losing ships fast out here! Someone shut down their heavy batteries!',
      'Hull integrity critical across the squad—need dreadnought cover now!',
    ],
    vanati: [
      'We are taking heavy losses, Command! Wings are getting shredded on the flank!',
      'Too much incoming fire—keep evasive and focus down their lead cruisers!',
      'We are losing ships left and right! Hold together, help has to hold the line!',
      'Breaches across multiple decks—if we do not swing this soon, we are finished!',
    ],
    xyntaria: [
      'We are taking heavy losses! Pull damaged ships behind Providence barriers and Concrete screens!',
      'Shields failing across the vanguard—re-center formation and cover our cruisers!',
      'Multiple hulls reporting structural breaches! Requesting immediate repair drone coverage!',
      'Enemy fire is overwhelming this sector—hold discipline and focus their lead batteries!',
    ],
    dronos: [
      'Attrition variance spiking across vanguard hulls. Rotate fresh battlecruisers forward.',
      'Multiple slag bulkheads breached. Dispatch BCR-26 welder drones and preserve CAR-28 FORGE.',
      'Loss rate exceeds CPU-502 baseline. Re-anchor standoff firing line.',
      'Chassis expenditure rising. Maintain uninterrupted railgun return fire.',
    ],
    kurax: [
      'Chitin splits across the front! Pull wounded brood hulls inside the Ossuary shield.',
      'We bleed heavy ichor—hold the carapace line and bite back harder!',
    ],
  },
  player_winning: {
    thanaric: [
      'We are beating them back! Press the volley—their line is cracking!',
      'Direct hits across the board! Watch their flimsy hulls fly apart!',
      'The tide is ours! Keep the cannons roaring until nothing floats!',
      'They are breaking under Imperial fire! No mercy—finish them!',
    ],
    vanati: [
      'We are beating them, Commander! Their formation is falling apart!',
      'Good shooting, squadrons! We have the upper hand—stay sharp and press!',
      'Enemy escorts are dropping fast! Keep the pressure right on their nose!',
      'Targeting arrays are lighting up green—this fight is swinging our way!',
    ],
    xyntaria: [
      'Our formation is breaking them apart! Keep combined fire locked on their remaining capitals.',
      'Hostile shields are collapsing across their line. Advance steadily and finish them cleanly.',
      'Excellent coordination across all wings! We hold the clear upper hand.',
      'Enemy escorts are scattering—maintain spacing and press the victory.',
    ],
    dronos: [
      'Organic line collapsing ahead of attrition curve. Sustain maximum standoff salvoes.',
      'Hostile shield failure confirmed. Log drifting hulls for foundry recovery.',
      'Target firing cadence degrading rapidly. Continue systematic purge.',
      'Victory probability trending toward 100%. Zero waste.',
    ],
    kurax: [
      'Their shells crack! Press the swarm and tear their flanks apart.',
      'The chorus climbs—{enemyFaction} falters before our brood!',
    ],
  },
  enemy_capital_destroyed: {
    thanaric: [
      'Enemy {unit} destroyed! Chalk another kill for the Imperial Navy!',
      'Scratch their {unit}! Its reactor lit up the whole sector!',
      'That {unit} broke clean in half! Keep firing on the next big hull!',
    ],
    vanati: [
      'Splash one {unit}! Outstanding focus fire, everyone!',
      'Enemy {unit} is gone! Their heavy punch just took a massive hit!',
      'Confirmed kill on {unit}! Ride that momentum straight through their line!',
    ],
    xyntaria: [
      'Hostile {unit} destroyed! Federation combined fire cut right through her armor.',
      'Scratch enemy {unit}! Shift targeting telemetry onto the next capital threat.',
      '{unit} neutralized—great coordination between our cruisers and strike wings.',
    ],
    dronos: [
      'Target {unit} converted to scrap tonnage. Shifting railguns to next priority hull.',
      'Neutralization verified: {unit}. Salvage mass logged.',
      'Enemy {unit} deleted from tactical grid. Proceeding down queue.',
    ],
    kurax: [
      'Their {unit} ruptures! Mark the drifting mass for the digesting altars.',
      '{unit} is cracked open. Turn the siege maws to the next giant.',
    ],
  },
  player_capital_destroyed: {
    thanaric: [
      'By the Throne—we just lost {unit}! Seal the gap before they push through!',
      '{unit} has gone down! Avenge every soul aboard her!',
      'Signal lost from {unit}! Double fire on the hull that killed her!',
    ],
    vanati: [
      'Command, {unit} is destroyed! Emergency pods away—watch that flanking sector!',
      'We lost {unit}! Recalculate firing lines and cover the remaining escorts!',
      'Negative contact on {unit}... reactor blowout confirmed. Stay disciplined!',
    ],
    xyntaria: [
      'We lost {unit}! Close ranks immediately and rescue surviving pods when clear.',
      'Federation vessel {unit} has gone down—rotate fresh shields forward to seal the gap!',
      '{unit} reactor critical... she is gone. Hold the line for her crew!',
    ],
    dronos: [
      'Asset lost: {unit}. Re-queue replacement frame at nearest Foundry.',
      'Signal severed from {unit}. Zero organic casualties logged.',
      '{unit} hull expended. Reallocating firing arcs immediately.',
    ],
    kurax: [
      'A heavy voice falls silent—{unit} is lost. Grow another to avenge its shell.',
      'Necrosis claims {unit}. Seal the breach in the brood-line!',
    ],
  },
  base_critical: {
    thanaric: [
      'Our orbital fortress is taking severe damage! Pull escorts back to shield it!',
      'Station armor failing! Do not let {enemyFaction} break our anchor!',
    ],
    vanati: [
      'Orbital shipyard shields are failing! All wings fall back to defend the base!',
      'Our base is critical! Clear the siege ships off the perimeter immediately!',
    ],
    xyntaria: [
      'Federation Starbase shields are critical! Rotate Providence barriers and Atlas interceptors back immediately!',
      'Our Starbase is taking heavy hull fire from {enemyFaction}! All units rally to the defense ring!',
    ],
    dronos: [
      'Orbital Foundry bulkheads critical. Recall battlecruisers to screen station core.',
      '{enemyFaction} fire breaching Foundry-01 armor. Priority defense override active.',
    ],
    kurax: [
      'The Spore-Bloom Citadel cracks under {enemyFaction} fire! Shield the heart of the brood!',
      'Our anchor dome bleeds! Fold every remaining wing back to orbit.',
    ],
  },
  battle_victory: {
    thanaric: [
      'The field is ours! {enemyFaction} lies in drifting wreckage.',
      'Glory to the Empire! Another decisive victory etched in iron.',
    ],
    vanati: [
      'All hostiles neutralized. Great flying out there, squadrons—sector is ours.',
      'Battle won! Recovery shuttles are moving in while crews stand down.',
    ],
    xyntaria: [
      'Hostile fleet defeated! Recovery shuttles launched and Federation shields standing down.',
      'Victory confirmed over {enemyFaction}. Disciplined combined-arms work across every squadron.',
    ],
    dronos: [
      'Engagement terminated. All {enemyFaction} signatures silent. Salvage cutters launching.',
      'Sector purged cleanly. Recalling Scythe and Torrent wings to CAR-28 FORGE.',
    ],
    kurax: [
      'The field lies silent beneath violet drifting spores. Feed the altars.',
      '{enemyFaction} is broken. Recall the swarm and harvest the orbit.',
    ],
  },
  battle_defeat: {
    thanaric: [
      'Sound recall! Pull what hulls remain back through the jump lane.',
      'Our vanguard fell, but the Empire will return in double strength.',
    ],
    vanati: [
      'Fleet overrun—emergency jump to fallback coordinates. We will regroup.',
      'Too many hulls lost this engagement. Fall back and rebuild the strike group.',
    ],
    xyntaria: [
      'Formations broken—order emergency withdrawal to preserve surviving crews.',
      'We cannot hold this orbit. Fall back to the nearest Federation bastion and regroup.',
    ],
    dronos: [
      'Attrition exceeded threshold. Retreating surviving signal rigs to northern Foundry.',
      'Tactical data uploaded to CPU-502. Rebuilding heavier hulls.',
    ],
    kurax: [
      'Draw the surviving shells back through the rift-lane. We will hatch thicker armor.',
      'This orbit is lost—scatter spores into the dark and return stronger.',
    ],
  },
};

function formatTemplate(template: string, tokens: CommsTokens, enemyFactionName: string): string {
  return template
    .replace(/\{planet\}/g, tokens.planet || 'this sector')
    .replace(/\{moon\}/g, tokens.moon || 'the moon')
    .replace(/\{unit\}/g, tokens.unit || 'warship')
    .replace(/\{tech\}/g, tokens.tech || 'new doctrine')
    .replace(/\{structure\}/g, tokens.structure || 'orbital facility')
    .replace(/\{enemyFaction\}/g, tokens.enemyFaction || enemyFactionName);
}

let seqCounter = 0;

export function createCommsMessage(params: {
  eventType: CommsEventType;
  playerFaction: FactionId;
  enemyFaction?: FactionId;
  tokens?: CommsTokens;
  now?: number;
  rng?: () => number;
  recentLines?: Set<string>;
  lastSpeakerId?: string | null;
  forcedRole?: PortraitRole;
  forcedPortraitId?: string | null;
}): CommsMessage {
  const {
    eventType,
    playerFaction,
    enemyFaction: explicitEnemy,
    tokens = {},
    now = Date.now(),
    rng = Math.random,
    recentLines,
    lastSpeakerId,
    forcedRole,
    forcedPortraitId,
  } = params;

  const spec = COMMS_EVENT_SPECS[eventType];
  const enemyFaction: FactionId =
    explicitEnemy && explicitEnemy !== playerFaction
      ? explicitEnemy
      : playerFaction === 'thanaric'
        ? 'vanati'
        : 'thanaric';
  const speakerFaction: FactionId = spec.hostile ? enemyFaction : playerFaction;
  const targetFaction: FactionId = spec.hostile ? playerFaction : enemyFaction;
  const forcedPortrait = forcedPortraitId
    ? PORTRAITS.find((p) => p.id === forcedPortraitId && p.faction === speakerFaction)
    : undefined;

  let role: PortraitRole;
  let speakerId: string;
  let speakerName: string;
  let speakerTitle: string;
  let avatarSrc: string;

  if (forcedPortrait) {
    role = forcedPortrait.role;
    speakerId = forcedPortrait.id;
    speakerName = forcedPortrait.name;
    speakerTitle = forcedPortrait.title;
    avatarSrc = forcedPortrait.src;
  } else if (speakerFaction !== 'dronos' && speakerFaction !== 'kurax') {
    const advisorSlot = ADMIN_RESEARCH_EVENTS.has(eventType) ? 'admin' : 'combat';
    const advisor = FACTION_COMMS_ADVISORS[speakerFaction][advisorSlot];
    role = advisor.role;
    speakerId = advisor.id;
    speakerName = advisor.name;
    speakerTitle = advisor.title;
    avatarSrc = advisor.src;
  } else {
    role =
      forcedRole ??
      spec.roles[Math.floor(Math.max(0, Math.min(0.99999, rng())) * spec.roles.length)];
    const portrait = pickPortrait(speakerFaction, role, rng, lastSpeakerId);
    speakerId = portrait.id;
    speakerName = portrait.name;
    speakerTitle = portrait.title;
    avatarSrc = portrait.src;
  }

  const baseCandidates = LINES[eventType][speakerFaction];
  const expanded = getExpandedLines(eventType, speakerFaction);
  const rivalLines =
    targetFaction !== speakerFaction
      ? getRivalSpecificLines(eventType, speakerFaction, targetFaction)
      : [];
  const generalCandidates =
    expanded.length > 0 ? Array.from(new Set([...baseCandidates, ...expanded])) : baseCandidates;
  // Bias hostile taunts toward rival-specific banter when opposing factions are known
  const useRivalPool =
    rivalLines.length > 0 &&
    ((eventType === 'enemy_taunt' || eventType === 'enemy_campaign_taunt')
      ? rng() < 0.55
      : rng() < 0.32);
  const candidates = useRivalPool
    ? rivalLines
    : rivalLines.length > 0
      ? Array.from(new Set([...generalCandidates, ...rivalLines]))
      : generalCandidates;

  let pool = candidates;
  if (recentLines && candidates.length > 1) {
    const fresh = candidates.filter((line) => !recentLines.has(`${eventType}:${speakerFaction}:${line}`));
    if (fresh.length > 0) pool = fresh;
  }
  const pickedTemplate = pool[Math.floor(Math.max(0, Math.min(0.99999, rng())) * pool.length)];
  const enemyLabel = FACTIONS[targetFaction].shortName;
  const text = formatTemplate(pickedTemplate, tokens, enemyLabel);

  if (recentLines) {
    const key = `${eventType}:${speakerFaction}:${pickedTemplate}`;
    recentLines.add(key);
    if (recentLines.size > 40) {
      const first = recentLines.values().next().value;
      if (first) recentLines.delete(first);
    }
  }

  seqCounter += 1;
  return {
    id: `comms_${now}_${seqCounter}`,
    eventType,
    faction: speakerFaction,
    role,
    speakerId,
    speakerName,
    speakerTitle,
    channelLabel: getRoleDisplayLabel(speakerFaction, role, spec.hostile),
    avatarSrc,
    text,
    isHostile: spec.hostile,
    priority: spec.priority,
    createdAt: now,
    durationMs: spec.durationMs,
  };
}

export class CommsManager {
  private active: CommsMessage | null = null;
  private lastByEvent = new Map<CommsEventType, number>();
  private lastEmitAt = -Infinity;
  private lastSpeakerId: string | null = null;
  private recentLines = new Set<string>();
  private minSpacingMs: number;
  private rng: () => number;
  private durationScale = 1.0;

  constructor(options?: { minSpacingMs?: number; rng?: () => number }) {
    this.minSpacingMs = options?.minSpacingMs ?? 2400;
    this.rng = options?.rng ?? Math.random;
  }

  public setDurationScale(scale: number): void {
    this.durationScale = Math.max(0.5, Math.min(2.5, Number.isFinite(scale) ? scale : 1.0));
  }

  public reset(): void {
    this.active = null;
    this.lastByEvent.clear();
    this.lastEmitAt = -Infinity;
    this.lastSpeakerId = null;
  }

  public getActive(now: number = Date.now()): CommsMessage | null {
    if (this.active && now >= this.active.createdAt + this.active.durationMs) {
      this.active = null;
    }
    return this.active;
  }

  public dismiss(): void {
    this.active = null;
  }

  public trigger(
    eventType: CommsEventType,
    playerFaction: FactionId,
    tokens?: CommsTokens,
    now: number = Date.now(),
    forcedRole?: PortraitRole,
    forcedPortraitId?: string | null,
    enemyFaction?: FactionId,
  ): CommsMessage | null {
    const spec = COMMS_EVENT_SPECS[eventType];
    const current = this.getActive(now);

    const lastEventAt = this.lastByEvent.get(eventType) ?? -Infinity;
    if (now - lastEventAt < spec.cooldownMs) return null;

    if (current) {
      // Lower or equal priority waits unless spacing passed AND incoming is strictly higher priority
      if (spec.priority < current.priority) return null;
      if (spec.priority === current.priority && now - this.lastEmitAt < this.minSpacingMs) {
        return null;
      }
      if (spec.priority <= 2 && now - this.lastEmitAt < this.minSpacingMs) return null;
    } else if (spec.priority < 4 && now - this.lastEmitAt < this.minSpacingMs) {
      return null;
    }

    const msg = createCommsMessage({
      eventType,
      playerFaction,
      enemyFaction,
      tokens,
      now,
      rng: this.rng,
      recentLines: this.recentLines,
      lastSpeakerId: this.lastSpeakerId,
      forcedRole,
      forcedPortraitId,
    });

    msg.durationMs = Math.round(msg.durationMs * this.durationScale);
    this.active = msg;
    this.lastByEvent.set(eventType, now);
    this.lastEmitAt = now;
    this.lastSpeakerId = msg.speakerId;
    return msg;
  }
}
