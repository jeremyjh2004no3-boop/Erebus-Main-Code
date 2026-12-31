import type { FactionId } from '../data/types';
import type { CommsEventType } from './comms';

/**
 * Generates 550+ unique, atmospheric radio lines per faction (2,200+ total)
 * plus rival-specific taunts and battle commentary for every ordered faction pair.
 */
function expand(
  lead: string[],
  mid: string[],
  tail: string[],
  count: number,
  seedOffset = 0,
): string[] {
  const out = new Set<string>();
  const lLen = lead.length;
  const mLen = mid.length;
  const tLen = tail.length;
  const maxPossible = lLen * mLen * tLen;
  const target = Math.min(count, maxPossible);
  let i = seedOffset;
  let guard = 0;
  while (out.size < target && guard < maxPossible * 6 + count * 8) {
    const l = lead[(i * 7 + Math.floor(i / 5)) % lLen];
    const m = mid[(i * 11 + Math.floor(i / 3)) % mLen];
    const t = tail[(i * 13 + Math.floor(i / 4)) % tLen];
    out.add(`${l} ${m} ${t}`.replace(/\s+/g, ' ').trim());
    i++;
    guard++;
  }
  if (out.size < target) {
    outer: for (let li = 0; li < lLen; li++) {
      for (let mi = 0; mi < mLen; mi++) {
        for (let ti = 0; ti < tLen; ti++) {
          out.add(`${lead[li]} ${mid[mi]} ${tail[ti]}`.replace(/\s+/g, ' ').trim());
          if (out.size >= target) break outer;
        }
      }
    }
  }
  return Array.from(out);
}

const TH_EVENT_BANK: Partial<Record<CommsEventType, string[]>> = {
  campaign_started: expand(
    ['Imperial banners rise over the Rift.', 'Battle groups are unmoored and armed.', 'High Command declares total theater mobilization.', 'Dreadnought reactors are hot and synchronized.', 'Every slipway across the Empire beats in unison.'],
    ['Break the {enemyFaction} vanguard before they entrench.', 'Drive straight into contested corridors and hold firm.', 'Claim rich ore worlds to feed our capital keels.', 'Secure every hyperlane gate with iron discipline.', 'Let no hostile sector stand unchallenged on our border.'],
    ['Advance without mercy.', 'Glory favors the decisive.', 'Strike first, hold forever.', 'The sector belongs to us.', 'Execute Imperial Directive One.'],
    24, 1,
  ),
  sector_captured: expand(
    ['We have secured {planet}.', '{planet} has fallen into Imperial hands.', 'Orbital garrison confirms control of {planet}.', 'Imperial standards fly over {planet}.', 'Flagship telemetry locks {planet} as ours.'],
    ['Surface authorities are complying with naval command.', 'Docking rings and relay towers are transferring ownership.', 'Garrison troops are fortifying every high-orbit vector.', 'Automated extractors are being rerouted to our depots.', 'Defense patrols are sweeping the outer orbital lanes.'],
    ['Prepare the perimeter for counterattack.', 'Move heavy reserves forward.', 'Another bastion joins the Empire.', 'Shipyards may expand here shortly.', 'Standing by for your next heading.'],
    30, 3,
  ),
  sector_lost: expand(
    ['{planet} has been overrun by {enemyFaction}.', 'Contact severed with orbital command at {planet}.', 'We lost control of {planet}.', 'Hostile forces have claimed {planet}.', 'Garrison beacons went dark across {planet}.'],
    ['Surviving shuttle crews are falling back to staging.', 'Reserve battlegroups are requesting clearance to retaliate.', 'Our defensive ring broke under sustained bombardment.', 'Enemy hulls are already seizing local relays.', 'Losses on the ground are still being tallied.'],
    ['Rally the line and retake it.', 'They will pay in molten steel.', 'No Imperial world stays lost.', 'Seal the neighboring hyperlanes.', 'Awaiting counter-offensive orders.'],
    26, 5,
  ),
  moon_captured: expand(
    ['Assault pods secured {moon}.', '{moon} is now under Imperial governance.', 'Troopers cleared the last silo at {moon}.', 'Garrison flag planted on {moon}.'],
    ['Its refineries and docks now feed the war effort.', 'Local militia has been replaced by Imperial regulars.', 'Extractors are spinning back to full quota.', 'Cargo shuttles are charting routes back to orbit.'],
    ['Holding station over the ridge.', 'Ready for the next drop.', 'Supply lines fortified.', 'Awaiting upgrade authorization.'],
    18, 7,
  ),
  moon_raided: expand(
    ['Hostile corsairs are shelling {moon}!', 'Alert—raid alarms blaring across {moon}!', 'Enemy strikers hit cargo depots on {moon}!', 'Orbital picket reports raiders descending on {moon}!'],
    ['Militia batteries are trading fire in low orbit.', 'Fuel lines and ore silos are taking blast damage.', 'Enemy shuttles are attempting a smash-and-grab.', 'Dockyard guards are holding the landing pads under fire.'],
    ['Dispatch interceptors at once.', 'Protect the depot crews.', 'Retribution is overdue.', 'Requesting immediate escort.'],
    18, 9,
  ),
  incoming_enemy_fleet: expand(
    ['Auspex contacts accelerating toward {planet}.', 'Long-range radar flags hostile burns for {planet}.', 'Warning—{enemyFaction} fleet entering lane to {planet}.', 'Hyper-wake detected closing on {planet}.'],
    ['Tactical plots predict imminent orbital contact.', 'Defense crews are scrambling to battle stations.', 'Heavy hull signatures confirmed inside the formation.', 'Intercept trajectories are uploading to fleet command.'],
    ['Meet them in deep space.', 'Ready all forward batteries.', 'Hold the jump corridor.', 'Clear firing lanes immediately.'],
    24, 11,
  ),
  siege_started: expand(
    ['Planetary siege declared over {planet}!', 'Hostile gunships locked down {planet}!', '{enemyFaction} began orbital bombardment at {planet}!', 'Blockade cordon confirmed ringing {planet}!'],
    ['Surface bunkers are absorbing heavy ordnance.', 'Income relays and drydocks are locked out.', 'Shield domes will buckle without relief fire.', 'Garrison commanders report sustained cruiser shelling.'],
    ['Break that blockade now.', 'Send every capital ship in range.', 'Hold the line beneath the fire.', 'Relief force required at once.'],
    18, 13,
  ),
  siege_relieved: expand(
    ['The siege of {planet} is broken!', 'Blockade shattered above {planet}!', 'Orbit over {planet} is clear once more!', 'Enemy siege hulls driven off {planet}!'],
    ['Surface defenders salute the relief battlegroup.', 'Supply corridors and shipyards are reopening.', 'Surviving bastions are resetting defense grids.', 'Dock crews are clearing debris along the primary lane.'],
    ['Resume full extraction.', 'Imperial steel endures.', 'Chase down their retreating hulls.', 'Perimeter restored cleanly.'],
    18, 15,
  ),
  ship_built: expand(
    ['Drydock release confirmed: {unit}.', 'Fresh hull off the ways: {unit}.', 'Commissioning complete for {unit}.', 'Gantry clamps released on {unit}.'],
    ['All turret rings and reactor cores tested green.', 'Combat crew aboard and linked to command net.', 'Armor plates sealed and munitions magazines topped off.', 'Propulsion vents calibrated for immediate transit.'],
    ['Standing by at the berth.', 'Ready to join the battleline.', 'Await your tactical orders.', 'Glory to the crew.'],
    26, 17,
  ),
  structure_built: expand(
    ['{structure} online over {planet}.', 'Orbital construction finished: {structure} at {planet}.', 'Engineering signed off on {structure} above {planet}.', 'Imperial Corps completed {structure} at {planet}.'],
    ['Structural clamps locked and power conduits active.', 'System logistics and defense readiness climbed.', 'Crew rotations have occupied every control deck.', 'Auxiliary reactors humming within nominal margin.'],
    ['Sector efficiency improved.', 'Ready for the next blueprint.', 'Infrastructure hardened.', 'Dispatch log updated.'],
    20, 19,
  ),
  research_complete: expand(
    ['Doctrine breakthrough: {tech}.', 'Armaments ministry finalized {tech}.', 'Research archive unlocked {tech}.', 'Field trials certified {tech}.'],
    ['Upgraded schematics are streaming to every drydock.', 'Fleet captains are integrating the new doctrine now.', 'Tactical simulations show decisive combat gains.', 'Engineering teams cleared immediate fleetwide rollout.'],
    ['Onward to the next tier.', 'Superior steel wins wars.', 'Standing by for next directive.', 'Imperial ordnance advances.'],
    22, 21,
  ),
  upkeep_deficit: expand(
    ['Treasury exhausted by fleet upkeep!', 'Quartermaster flags zero credit reserve!', 'Construction halted—treasury deficit!'],
    ['Too many heavy hulls are straining sector taxes.', 'Shipyard queues are frozen until cashflow recovers.', 'Capture richer worlds or reduce losses immediately.'],
    ['Resolve the shortfall at once.', 'Vault reserves must be restored.', 'Awaiting fiscal adjustment.'],
    16, 23,
  ),
  enemy_campaign_taunt: expand(
    ['Your fragile border crumbles by the hour.', 'Imperial dreadnoughts are already measuring your capital.', 'Keep running from our heavy lines while you still can.', 'Your outer worlds bow to iron inevitability.', 'Every lane you leave open belongs to the Empire.'],
    ['No amount of nimble scouts saves a cracked bastion.', 'We build warships meant to survive real gunfire.', 'Your supply convoys tremble every time sensors flare.', 'Fall back behind your relays—we are coming regardless.', 'History remembers empires of steel, not timid patrols.'],
    ['Surrender while your crews still breathe.', 'We will grind your banners to ash.', 'Stand and fight if you dare.', 'Your fleet is outclassed in weight and will.', 'The Rift will burn crimson.'],
    36, 25,
  ),
  battle_start: expand(
    ['All decks sound general quarters!', 'Forward magazines unlocked—guns hot!', 'Line of battle locked on vector!', 'Reactor output climbed to combat redline!', 'Helm, steady on the hostile flagship!'],
    ['{enemyFaction} contacts dead ahead across the dark.', 'Keep broadsides tight and shield arcs overlapping.', 'Pick off their heavy turrets before closing range.', 'No warship breaks formation without my order.', 'Coordinate volleys on primary priority hulls.'],
    ['Fire when solutions lock.', 'Break their line in half.', 'For the glory of the Empire.', 'Let the cannons speak.', 'Hold iron discipline.'],
    36, 27,
  ),
  enemy_taunt: expand(
    ['You brought paper hulls to an armored duel.', 'Your formation is ragged and wide open.', 'My gunners are laughing at your opening burn.', 'Turn your prow around before you vanish.', 'Look at that flimsy line—barely worth a salvo.', 'Your command ship drifts like dead salvage.'],
    ['Every battery in my fleet just locked onto your nose.', 'Let us see how long those shields enjoy heavy plasma.', 'You lack the steel, the nerve, and the firepower.', 'We have dismantled stronger task forces before breakfast.', 'Your flank is hanging in open vacuum.'],
    ['Prepare to burn in the dark.', 'Nothing leaves this field intact.', 'Your faction is weak.', 'Brace for annihilation.', 'Give me a real fight.'],
    44, 29,
  ),
  player_heavy_losses: expand(
    ['Hull breaches across decks two through five!', 'We are taking brutal punishment on this flank!', 'Multiple escorts just broke up in plasma fire!', 'Shield emitters are failing under concentrated salvoes!', 'Emergency bulkheads slamming shut everywhere!'],
    ['Fire-control crews are still fighting through smoke.', 'We need heavy armor rotating forward to soak hits.', 'Enemy gunners have zeroed our turning arc.', 'Engineering can barely keep the main engines lit.', 'Tell command our line is thinning fast!'],
    ['Hold steady—do not break!', 'Send dreadnought cover now!', 'We die standing if we must!', 'Patch the line and keep shooting!', 'Refuse to yield this lane!'],
    34, 31,
  ),
  player_winning: expand(
    ['Their battleline is buckling apart!', 'Direct hits lighting up their lead cruisers!', 'Secondary detonations across the enemy flank!', 'They are losing formation fast!', 'Hostile shield grids are collapsing in sequence!'],
    ['Press the volley while their turrets are silent.', 'Our heavy guns are carving straight through armor.', 'Their escorts are scattering out of range.', 'Keep engines steady and finish every cripple.', 'Tactical advantage is solidly in our favor.'],
    ['No quarter—press forward!', 'Crush the survivors!', 'Victory is within reach!', 'Keep firing until silence!', 'Seal the sector cleanly!'],
    34, 33,
  ),
  enemy_capital_destroyed: expand(
    ['Confirmed kill on enemy {unit}!', 'Scratch {unit}—reactor detonation confirmed!', 'Enemy {unit} just snapped clean in two!', 'That {unit} is drifting scrap metal!'],
    ['Direct salvo tore right through her main spine.', 'Shockwave lit up every sensor plate on the bridge.', 'Their heavy punch just took a fatal blow.', 'Gun crews are cheering across every intercom.'],
    ['Shift fire to the next big target.', 'Ride this momentum.', 'Another trophy for the fleet.', 'Leave no capital afloat.'],
    22, 35,
  ),
  player_capital_destroyed: expand(
    ['We lost the {unit}!', 'Signal flatlined from {unit}—total loss!', '{unit} broke under sustained fire!', 'Catastrophic reactor loss aboard {unit}!'],
    ['Escape pods scattering through debris fields.', 'Seal the gap in the line before they push.', 'All nearby ships converge on her killer.', 'Damage-control frigates logging drifting survivors.'],
    ['Avenge every soul aboard.', 'Hold formation—do not panic.', 'Answer with full broadsides.', 'Stand firm on the line.'],
    18, 37,
  ),
  crossing_the_t: expand(
    ['Textbook enfilade—we crossed their T!', 'Every broadside arc aligned down their bow!', 'Full column rake locked onto the enemy nose!', 'Superior positioning achieved—bow rake active!'],
    ['Their rear turrets cannot even swing onto us.', 'Unleash every gun battery across the entire line.', 'Hostile flagship absorbed full overlapping fire.'],
    ['Tear straight through their formation!', 'Classic Imperial gunnery!', 'Hold that firing angle!'],
    14, 39,
  ),
  base_critical: expand(
    ['Orbital bastion armor below critical!', 'Station superstructure buckling under siege fire!', 'Main citadel generators sputtering out!', 'Fortress shields collapsed on primary ring!'],
    ['Pull every escort back to shield the docking ring.', 'Do not surrender our anchor to {enemyFaction}.', 'Point-defense crews fighting fires across every deck.'],
    ['Intercept their siege hulls immediately!', 'Hold the station at all costs!', 'Redirect reserve cruisers now!'],
    14, 41,
  ),
  battle_victory: expand(
    ['The sector belongs to the Empire!', 'All hostile signals extinguished.', 'Decisive naval triumph confirmed.', 'Enemy line shattered across orbit.'],
    ['{enemyFaction} wreckage drifts silent across the lane.', 'Recovery shuttles are launching to retrieve crews and salvage.', 'Fleet captains report all main objectives achieved.'],
    ['Reform formation for the next jump.', 'Honor to every vessel on the line.', 'Standing by for orders.'],
    18, 43,
  ),
  battle_defeat: expand(
    ['Sound full recall across all decks.', 'Our vanguard has broken under heavy fire.', 'Retreat lanes open—fall back immediately.', 'Emergency jump clearance authorized.'],
    ['Pull surviving hulls clear of pursuing strike craft.', 'Log every casualty and rebuild at the core shipyards.', 'Protect crippled escorts during transit withdrawal.'],
    ['The Empire answers every defeat tenfold.', 'We will return in heavier iron.', 'This war is far from over.'],
    18, 45,
  ),
  campaign_victory: expand(
    ['Absolute dominion across the Erebus Rift!', 'The war is won—every star answers our banner!'],
    ['{enemyFaction} command has surrendered unconditionally.'],
    ['Long live the Thanaric Empire!'],
    6, 47,
  ),
  campaign_defeat: expand(
    ['Our final bastions have gone dark.', 'The theater is lost to {enemyFaction}.'],
    ['Surviving flotillas regroup beyond the outer rim.'],
    ['Remember this day—we will strike back.'],
    6, 49,
  ),
};

const VX_EVENT_BANK: Partial<Record<CommsEventType, string[]>> = {
  campaign_started: expand(
    ['Telemetry relays green across the Republic grid.', 'Automated shipyards cleared for full wartime tempo.', 'Fleet networks synced across all command decks.', 'Carrier decks are fueled, armed, and awaiting launch.', 'Long-range optics sweeping every frontier lane.'],
    ['Keep {enemyFaction} off balance with rapid flanking pushes.', 'Lock down mining moons to sustain carrier wings.', 'Expand sensor posts early so nothing slips past us.', 'Coordinate escorts tightly around our capital hubs.', 'Turn contested choke points into kill zones.'],
    ['Let us fly smart and win clean.', 'Clear skies ahead, Commander.', 'Stay nimble and stay connected.', 'Protect the corridors.', 'Authorization confirmed—begin operations.'],
    24, 2,
  ),
  sector_captured: expand(
    ['{planet} is synced to the Vanati grid.', 'We have captured {planet}, Commander.', 'Relay arrays at {planet} just flipped blue.', 'Orbital control established over {planet}.', 'Navigation beacons updated for {planet}.'],
    ['Engineering crews are bringing shield nodes online.', 'Trade and supply traffic is rerouting automatically.', 'Defensive patrol arcs are now broadcasting live.', 'Local infrastructure survived with minimal damage.', 'Sensor coverage just widened across adjacent lanes.'],
    ['Good momentum—hold the line.', 'Ready to push deeper.', 'Another hub secured for the Republic.', 'Consider raising a shipyard or vault.', 'Awaiting next waypoint.'],
    30, 4,
  ),
  sector_lost: expand(
    ['Signal dropped from {planet}.', 'We lost {planet} to {enemyFaction}.', 'Orbital relays at {planet} went offline.', 'Hostile forces captured {planet}.', 'Command lost contact with {planet} garrison.'],
    ['Pulling surviving telemetry back to nearby hubs.', 'Enemy heavy hulls are fortifying the docking ring.', 'Adjacent sectors should brace for follow-up raids.', 'Recon flights are monitoring their movements.', 'Supply lines diverted around the breach.'],
    ['Let us regroup and take it back.', 'Keep the perimeter intact.', 'Coordinate a flank push soon.', 'We can still turn this sector.', 'Stay sharp, Commander.'],
    26, 6,
  ),
  moon_captured: expand(
    ['Drop shuttles secured {moon}.', '{moon} is now linked to our network.', 'Local controls flipped green at {moon}.', 'Engineering teams landed on {moon}.'],
    ['Auxiliary extractors are ramping toward full output.', 'Militia defense towers are syncing with orbit.', 'Supply tenders already queueing for pickup.', 'Trade beacons cleared for autonomous haulers.'],
    ['Clean operation, Commander.', 'Depot online.', 'Moving back to escort orbit.', 'Network throughput rising.'],
    18, 8,
  ),
  moon_raided: expand(
    ['Warning—hostile raid in progress at {moon}!', 'Distress beacon triggered on {moon}!', 'Enemy raiders striking depots at {moon}!', 'Security alarm raised across {moon}!'],
    ['Automated point-defense turrets are taking hits.', 'Cargo integrity dropping under sustained strafing.', 'Surface teams requesting immediate interceptor screen.', 'Executive logistics flags supply interruption.'],
    ['Intercept before they flee.', 'Protect our supply line.', 'Vectors transmitted now.', 'Dispatch swift escorts.'],
    18, 10,
  ),
  incoming_enemy_fleet: expand(
    ['Deep sensors caught {enemyFaction} burning toward {planet}.', 'Alert: incoming hostile contact on lane to {planet}.', 'Telemetry flags hostile fleet approach for {planet}.', 'Radar ping confirms incoming warships at {planet}.'],
    ['Estimated arrival time calculated on your map.', 'Carrier wings are prepping rapid scramble protocols.', 'Multiple cruiser and capital silhouettes detected.', 'Defenses are charging shields in advance.'],
    ['Consider intercepting mid-route.', 'Hold a tight defense ring.', 'Ready stealth scouts on the flank.', 'Coordinate defensive screen.'],
    24, 12,
  ),
  siege_started: expand(
    ['Planetary siege active over {planet}!', 'Hostiles established a blockade around {planet}!', '{enemyFaction} began shelling {planet}!', 'Defense grid reports hostile encirclement of {planet}!'],
    ['Orbital shield grids are absorbing fire.', 'Local shipyard and extraction income paused.', 'We need a relief fleet to crack their encirclement.', 'Civilian orbital lanes suspended pending escort arrival.'],
    ['Scramble nearby strike groups.', 'Do not let {planet} fall.', 'Holding defense relays as long as able.', 'Send relief immediately.'],
    18, 14,
  ),
  siege_relieved: expand(
    ['Siege lifted at {planet}!', 'Blockade cleared over {planet}!', 'All clear broadcast from {planet}!', 'Relief squadrons freed {planet} orbit!'],
    ['Shield generators cycling back to full charge.', 'Cargo and construction queues resuming normally.', 'Local crews sending thanks to the relief squad.', 'Trade convoys cleared to resume transit.'],
    ['Nice save, Commander.', 'Frontline stabilized.', 'Sensors watching for their return.', 'Corridor reopened cleanly.'],
    18, 16,
  ),
  ship_built: expand(
    ['Yard launch complete: {unit}.', '{unit} cleared docking checks.', 'Automated gantry released {unit}.', 'Fleet link verified for {unit}.'],
    ['Sensors, shields, and targeting AI report nominal.', 'Crew and fighter complement embarked cleanly.', 'Propulsion trim ready for hyperlane transit.', 'Hull diagnostics all green across the board.'],
    ['Ready for assignment.', 'Joining local defense orbit.', 'Standing by for orders.', 'Cleared by Nishimura Arms.'],
    26, 18,
  ),
  structure_built: expand(
    ['{structure} active over {planet}.', 'Assembly finished: {structure} at {planet}.', 'Orbital ops confirmed {structure} online at {planet}.', 'Corporate engineers commissioned {structure} at {planet}.'],
    ['Network bandwidth and supply throughput increased.', 'Automated maintenance drones deployed to exterior rings.', 'Grid diagnostics calibrated cleanly.', 'Logistics relays synced with high command.'],
    ['System upgrade complete.', 'Ready for further expansion.', 'Output curve rising.', 'Next slot cleared.'],
    20, 20,
  ),
  research_complete: expand(
    ['Research locked in: {tech}.', 'Science division certified {tech}.', 'Fleet firmware updated with {tech}.', 'Breakthrough confirmed: {tech}.'],
    ['Upgraded schematics pushed across all shipyards.', 'Captains report immediate performance gains in simulation.', 'Strategic telemetry reflects the new capability.', 'Supply division cleared fleetwide retrofit rollout.'],
    ['Excellent progress.', 'Next project ready to queue.', 'Tactical margin widened.', 'Executive labs stand ready.'],
    22, 22,
  ),
  upkeep_deficit: expand(
    ['Credit reserves depleted by upkeep!', 'Logistics alert: zero credits in reserve!', 'Shipyards paused automatically on deficit!'],
    ['Current fleet size exceeds net sector revenue.', 'Capture new worlds or trim costly losses to restart.', 'Storage vaults remain intact and ready once positive.'],
    ['Stabilize cashflow soon.', 'Economics flagged for review.', 'Restore revenue flow.'],
    16, 24,
  ),
  enemy_campaign_taunt: expand(
    ['Still marching slow steel bricks across open space?', 'Your heavy cruisers telegraph every turn a minute early.', 'Our sensors tracked your fleet before you even lit engines.', 'Every lumbering push leaves two flank lanes wide open.', 'We keep taking sectors while you debate formations.'],
    ['Speed, coordination, and precision win modern naval wars.', 'Torpedo wings already mapped your exposed stern arcs.', 'You cannot catch a fleet that reads your next jump.', 'Check your supply moons before lecturing us on strength.', 'Armored pride never stopped a coordinated crossfire.'],
    ['Try keeping up next sector.', 'Feel free to withdraw anytime.', 'See you at the next relay.', 'Our carriers are waiting.', 'Keep your eyes on the radar.'],
    36, 26,
  ),
  battle_start: expand(
    ['Squadrons away—tactical net is green!', 'All vessels weapons free on command!', 'Formations locked and shield grids synced!', 'Engaging hostile contacts straight ahead!', 'Targeting datalinks sharing fire solutions!'],
    ['Keep agile ships flanking around their heavy arcs.', 'Focus down priority cruisers before their broadsides settle.', 'Use sensor marks to shred heavy armor cleanly.', 'Escorts stay tight around our carriers and artillery.', 'Read their firing cones and strike the blind spots.'],
    ['Fly sharp and watch each other.', 'Let us win this cleanly.', 'Commencing engagement.', 'Stay disciplined out there.', 'Execute flanking playbook.'],
    36, 28,
  ),
  enemy_taunt: expand(
    ['Is that really the best formation you brought?', 'Slow, loud, and practically begging to be flanked.', 'My pilots are taking bets on your turning radius.', 'We had your battle plan decoded before launch.', 'Nice bulky targets—our torpedoes appreciate the charity.', 'All that heavy armor and still zero flank coverage.'],
    ['Your engines are wide open from three different angles.', 'Coordinated fire beats stubborn brawling every single time.', 'Try swinging those stiff turrets fast enough to matter.', 'Watch how quickly our strike wings peel your shields.', 'You marched straight into our targeting mesh.'],
    ['Try keeping up.', 'Thanks for the clean firing lane.', 'This ends faster than you think.', 'Call off the attack while you can.', 'Our grid owns this dark.'],
    44, 30,
  ),
  player_heavy_losses: expand(
    ['Wings taking heavy casualties on the flank!', 'Shield nodes buckling across multiple decks!', 'We are losing hulls fast in this crossfire!', 'Emergency power diverting to maneuvering thrusters!', 'Multiple escorts reporting critical hull breaches!'],
    ['Enemy batteries are hitting harder than projected.', 'Need carrier cover or repair tenders rotating up.', 'Try pulling damaged hulls behind the screen line.', 'Point-defense turrets overheating under salvoes.', 'Tactical picture is deteriorating fast, Command!'],
    ['Hold together—fight smart!', 'Watch your evasion angles!', 'Need immediate focus fire!', 'Do not lose cohesion!', 'Rebalance the escort screen!'],
    34, 32,
  ),
  player_winning: expand(
    ['Enemy formation is fracturing cleanly!', 'Hostile shields failing across their front row!', 'Strike wings scoring devastating rear hits!', 'Their escorts are completely out of position!', 'Targeting telemetry glowing green across the grid!'],
    ['Keep pressing the advantage while they scramble.', 'Coordinate volleys on their remaining heavy guns.', 'Their slow capitals cannot rotate in time.', 'Escort screens are holding remarkably well.', 'We are owning the pacing of this engagement.'],
    ['Stay sharp and close it out.', 'Brilliant flying, everyone.', 'Keep the pressure rolling.', 'Almost wrapped up.', 'Seal their retreat lane!'],
    34, 34,
  ),
  enemy_capital_destroyed: expand(
    ['Splash one {unit}!', 'Confirmed kill on hostile {unit}!', '{unit} reactor core just went critical!', 'Enemy {unit} neutralized and drifting!'],
    ['Clean coordinated focus fire brought her down.', 'Strike wings cleared the blast radius intact.', 'Their main firepower just dropped sharply.', 'Great shooting from every ship on the net.'],
    ['Reassign locks to the next target.', 'Press the breach immediately.', 'Textbook takedown.', 'Keep momentum rolling.'],
    22, 36,
  ),
  player_capital_destroyed: expand(
    ['We lost {unit}!', 'Telemetry cut out on {unit}!', '{unit} went down under concentrated fire!', 'Emergency beacon tripped on {unit}!'],
    ['Recovery beacons picking up scattered escape pods.', 'Re-balance the formation and protect the flanks.', 'Focus fire on the enemy ship leading their push.', 'Escorts tightening perimeter around remaining carriers.'],
    ['Stay calm and hold the line.', 'Keep fighting for the crew.', 'Retaliate immediately.', 'Close ranks cleanly.'],
    18, 38,
  ),
  crossing_the_t: expand(
    ['Clean T-crossing achieved!', 'Full broadside geometry locked onto their bow!', 'Flanking vector perfected—all turrets firing!', 'Optimal enfilade line established!'],
    ['Their stern and flank arcs are completely exposed.', 'Hammer the column head before they wheel around.', 'Coordinated torpedo volleys racing down their line.'],
    ['Light them up!', 'Pure tactical precision!', 'Keep pressure on the bow!'],
    14, 40,
  ),
  base_critical: expand(
    ['Orbital shipyard shields critical!', 'Station superstructure taking heavy hits!', 'Main drydock hull failing fast!', 'Perimeter turrets offline around base core!'],
    ['Recall strike wings and pull escorts inside the ring.', 'Clear enemy siege cruisers off the perimeter now.', 'Emergency power rerouted to core shield emitters.'],
    ['Protect the base at all costs!', 'Emergency repair crews deployed!', 'Hold the docking anchor!'],
    14, 42,
  ),
  battle_victory: expand(
    ['All hostiles neutralized!', 'Sector clear—blue signals only!', 'Clean tactical victory confirmed!', 'Hostile formation routed cleanly!'],
    ['Recovery shuttles moving out to assist damaged hulls.', 'Squadrons cycling back to carrier decks for rearm.', 'Telemetry logs flagged clean efficiency gains.'],
    ['Outstanding command today.', 'Ready for the next transit.', 'Sector belongs to the Republic.'],
    18, 44,
  ),
  battle_defeat: expand(
    ['Emergency recall—pull back to safe lanes.', 'Fleet overwhelmed by hostile fire.', 'Jump vectors clear for surviving ships.', 'Disengage immediately—save surviving hulls.'],
    ['Save every remaining hull and regroup at the hub.', 'Telemetry uploaded for counter-doctrine review.', 'Cover wounded escorts through the jump window.'],
    ['We will adapt and return stronger.', 'Next clash belongs to us.', 'Regroup at Republic staging.'],
    18, 46,
  ),
  campaign_victory: expand(
    ['Full theater secured under Vanati watch!', 'The war ends with peace across the Rift!'],
    ['{enemyFaction} command has formally stood down.'],
    ['Exceptional leadership, Commander!'],
    6, 48,
  ),
  campaign_defeat: expand(
    ['Strategic command grid lost.', 'Theater secured by {enemyFaction}.'],
    ['Remaining vessels scattering to deep reserve space.'],
    ['We will rebuild and reclaim the Rift.'],
    6, 50,
  ),
};

const XY_EVENT_BANK: Partial<Record<CommsEventType, string[]>> = {
  campaign_started: expand(
    ['Federation battle nets are green across Verdant Bastion.', 'United Federation fleets stand fueled, shielded, and synchronized.', 'Command council authorizes full frontier deployment.', 'Resolute carrier wings are fueled and ready on flight decks.', 'Combined-arms formations are cleared for theater launch.'],
    ['Keep {enemyFaction} contained along the outer hyperlanes.', 'Protect our border worlds with layered shield formations.', 'Coordinate cruisers and escorts so no sector falls isolated.', 'Expand mining moons and storage vaults early to support capitals.', 'Use disciplined combined fire wherever {enemyFaction} pushes.'],
    ['Hold the frontier together.', 'May discipline carry the day.', 'Federation crews stand ready.', 'Protect every world in our charter.', 'Execute deployment orders.'],
    24, 3,
  ),
  sector_captured: expand(
    ['We have secured {planet}.', '{planet} has joined the United Federation grid.', 'Orbital beacons at {planet} just flipped emerald.', 'Federation crews confirmed control over {planet}.', 'Flagship telemetry registers {planet} under our charter.'],
    ['Shield generators and defense rings are synchronizing now.', 'Docking lanes are opening for repair and supply convoys.', 'Local authorities report orderly transition to Federation control.', 'Cruiser patrols are sweeping outer orbital approaches.', 'Sensor coverage now extends cleanly across neighboring lanes.'],
    ['Establish a stable perimeter.', 'Prepare to reinforce forward sectors.', 'Well executed, Commander.', 'Consider expanding orbital infrastructure.', 'Standing by for next heading.'],
    30, 7,
  ),
  sector_lost: expand(
    ['{planet} has fallen to {enemyFaction}.', 'We lost orbital telemetry over {planet}.', 'Federation beacon silenced at {planet}.', '{enemyFaction} warships overran defenses at {planet}.', 'Control of {planet} slipped from our grid.'],
    ['Evacuation transports pulled clear toward adjacent bastions.', 'Enemy cruisers are already locking down the docking lanes.', 'Neighboring worlds are raising shield readiness immediately.', 'Recon frigates are tracking hostile movements around the orbit.', 'Reserve wings are marshaling for a coordinated relief push.'],
    ['Regroup and reclaim it.', 'Seal the adjoining corridor.', 'Do not let them dig in.', 'Keep remaining formations intact.', 'Awaiting counter-attack orders.'],
    26, 11,
  ),
  moon_captured: expand(
    ['Federation drop teams secured {moon}.', '{moon} is now linked to our logistics grid.', 'Surface stations on {moon} report green status.', 'Garrison troops established control over {moon}.'],
    ['Ore silos and fuel depots are syncing with orbital convoys.', 'Local militia towers have been reinforced and calibrated.', 'Freighters are charting regular pickups back to orbit.', 'Adjutant staff verified supply routing online.'],
    ['Clean relief operation.', 'Logistics capacity increased.', 'Returning to escort station.', 'Charter beacon active.'],
    18, 13,
  ),
  moon_raided: expand(
    ['Warning—hostile corsairs are raiding {moon}!', 'Distress call from surface depots on {moon}!', '{enemyFaction} raiders hit ore silos at {moon}!', 'Militia alarm sounding across {moon}!'],
    ['Surface militia batteries are fighting under heavy strafing.', 'Cargo reserves are dropping while turrets trade fire.', 'Requesting swift corvettes or gunships to break the raid.', 'Freighters pinned down beneath orbital fire.'],
    ['Intercept raiders promptly.', 'Protect our depot crews.', 'Transmitting intercept vector.', 'Escort support requested.'],
    18, 15,
  ),
  incoming_enemy_fleet: expand(
    ['Watcher relays detected {enemyFaction} burning toward {planet}.', 'Alert—hostile fleet approaching {planet}!', 'Long-range telemetry flags {enemyFaction} entering lane to {planet}.', 'Sensor ping confirms inbound warships heading for {planet}.'],
    ['Defense stations are charging shield banks ahead of arrival.', 'Providence and Atlas escorts are moving into screen arcs.', 'Capital and cruiser signatures identified inside their column.', 'Orbital traffic cleared for defensive fleet engagement.'],
    ['Form shield wall at orbit.', 'Intercept at the jump lane.', 'Ready combined-arms counterfire.', 'Brace sector defenses.'],
    24, 17,
  ),
  siege_started: expand(
    ['Planetary siege active over {planet}!', '{enemyFaction} has blockaded {planet}!', 'Orbital bombardment detected above {planet}!', 'Hostile cruisers ringing {planet} orbit!'],
    ['Starbase shield arcs are absorbing heavy capital fire.', 'Local dockyards and resource relays are locked by blockade.', 'Surface garrisons need a Federation relief battlegroup soon.', 'Orbital command maintaining steady barrier rotation.'],
    ['Break their blockade ring.', 'Rally cruisers toward {planet}.', 'Holding orbital bastions firm.', 'Relief force needed.'],
    18, 19,
  ),
  siege_relieved: expand(
    ['The siege over {planet} is broken!', 'Blockade cleared above {planet}!', 'Federation relief fleet liberated {planet}!', 'Hostile cordon shattered above {planet}!'],
    ['Orbital shields are cycling back up across the citadel.', 'Shipyards and cargo lanes are resuming normal cadence.', 'Ground stations salute every escort on the relief line.', 'Adjutant crews coordinating rapid structural repairs.'],
    ['Sector corridor secure.', 'Maintain patrol sweeps.', 'Exemplary coordination, Commander.', 'Defense grid restored.'],
    18, 21,
  ),
  ship_built: expand(
    ['Federation dockyards launched {unit}.', 'Commissioning complete for {unit}.', '{unit} cleared shield and thruster checks.', 'Orbital gantry released {unit}.'],
    ['Crew stations locked and tactical telemetry synced to command.', 'Armor plating and harmonic deflectors tested at 100%.', 'Flight systems ready for immediate fleet assignment.', 'Magazines loaded and sensor suites calibrated green.'],
    ['Joining orbital formation.', 'Ready for fleet transit.', 'Awaiting your tactical vector.', 'Charter service begins.'],
    26, 23,
  ),
  structure_built: expand(
    ['{structure} online over {planet}.', 'Federation engineers completed {structure} at {planet}.', 'Orbital construction finalized: {structure} above {planet}.', 'Federal Corps certified {structure} at {planet}.'],
    ['Sector capacity and infrastructure readiness increased.', 'Power distribution and defense links tested cleanly.', 'Engineering teams moving to next assigned slipway.', 'Logistics relays updated in central registry.'],
    ['Grid expansion complete.', 'Ready for further construction.', 'Readiness metric climbed.', 'System fully operational.'],
    20, 25,
  ),
  research_complete: expand(
    ['Science Directorate certified {tech}.', 'Federation research finished: {tech}.', 'Fleet telemetry updated with {tech}.', 'Breakthrough achieved on {tech}.'],
    ['New technical standards are propagating to every dockyard.', 'Captains report higher combat cohesion across simulations.', 'All starbases now carry updated tactical schematics.', 'Rollout approved across all active battlegroups.'],
    ['Federation doctrine advances.', 'Select next research priority.', 'Coordination edge sharpened.', 'Adjutant log updated.'],
    22, 27,
  ),
  upkeep_deficit: expand(
    ['Credit reserves depleted by fleet upkeep!', 'Logistics alert: zero credits remaining in treasury!', 'Dockyards paused automatically during credit shortfall!'],
    ['Combined fleet supply currently exceeds sector credit flow.', 'Capture resource worlds or upgrade vaults and moons to recover.', 'Existing ships remain operational while queues hold.'],
    ['Restore positive revenue soon.', 'Treasury flagged for attention.', 'Review supply overhead.'],
    16, 29,
  ),
  enemy_campaign_taunt: expand(
    ['Your fractured tactics cannot break a united Federation shield wall.', 'Every corridor you push into meets interlocked cruisers and barriers.', 'Our Watchers mapped your fleet movements cycles ago.', 'Disorganized aggression always shatters against disciplined combined arms.', 'Check how quickly your lone cruisers collapse under coordinated fire.'],
    ['Resolute carriers, Providence barriers, and Sovereign guns fight as one machine.', 'You stretch your supply lines while Verdant Bastion holds firm.', 'No single warship wins a campaign without formation support.', 'Our dockyards replace escorts faster than you breach our shields.', 'Withdraw past the Rift before your vanguard is dismantled piecemeal.'],
    ['Stand down while you can.', 'Unity outlasts recklessness.', 'Meet our line if you insist.', 'Your push ends right here.', 'Consider our terms carefully.'],
    36, 31,
  ),
  battle_start: expand(
    ['United Federation fleet engaged—sync all shield harmonics!', 'All wings launch cleanly and lock tactical formation!', 'Forward barriers active—bring combined fire onto {enemyFaction}!', 'Cruisers form line abreast around our capitals!', 'Tactical telemetry shared across every hull on grid!'],
    ['Keep Swift and Sentry screens clear of hostile strike waves.', 'Anchor damaged ships behind Providence directional barriers.', 'Use Watcher target locks so heavy railguns punch clean.', 'Cover Resolute carriers while Talon and Orca wings deploy.', 'Maintain disciplined spacing across every firing arc.'],
    ['Steady on the line.', 'Fight as one fleet.', 'Weapons free, Captains.', 'Victory through coordination.', 'Hold Federation spacing.'],
    36, 33,
  ),
  enemy_taunt: expand(
    ['You are sailing straight into an interlocked Federation barrier line.', 'Reckless charge, predictable vector—our railguns already have lock.', 'Your crews fight scattered while every Federation hull covers its neighbor.', 'Turn back before our Sovereign batteries crack your lead cruiser open.', 'Those fragile flankers will not survive Atlas flak and Sentry screens.', 'Did your commanders forget what combined-arms coordination looks like?'],
    ['Every shield wall we hold absorbs your sharpest opening salvo.', 'Once your vanguard stalls, our Tempest and Vanguard wings close the vise.', 'You have no way through an unbroken Federation formation.', 'Your gunners waste heat on barriers while our missiles lock your core.', 'Disengage cleanly or watch your flagship drift in pieces.'],
    ['Stand down immediately.', 'Watch our formation hold.', 'You cannot break this wall.', 'Choose retreat over wreckage.', 'Federation discipline endures.'],
    44, 35,
  ),
  player_heavy_losses: expand(
    ['Heavy fire hammering our forward escorts!', 'Multiple hulls reporting shield collapse across the vanguard!', 'We are losing ships rapidly under concentrated enemy fire!', 'Providence barriers strained—need cruisers rotating forward!', 'Hull integrity critical across decks one through four!'],
    ['Enemy gunners are focusing down our exposed lead ships.', 'Bring Reclaimer and Providence repair drones onto wounded hulls.', 'Pull battered frigates behind Sovereign and Atlas armor.', 'Point-defense lasers running hot trying to thin their volleys.', 'Re-center the line before our formation tears open!'],
    ['Hold discipline—stay together!', 'Need support ships forward!', 'Rotate fresh shields ahead!', 'Do not break formation!', 'Keep barriers overlapping!'],
    34, 37,
  ),
  player_winning: expand(
    ['Hostile shields collapsing across their battle line!', 'Enemy formation is splintering under our combined fire!', 'Talon and Hammerhead wings scoring clean heavy hits!', 'Their escorts are completely overwhelmed by our screen!', 'Targeting mesh glowing green across priority enemy hulls!'],
    ['Keep Providence barriers steady and walk the line forward.', 'Sovereign plasma batteries are tearing through their armor.', 'Vanguard cruisers have locked clear flank arcs onto their rear.', 'Repair rings are holding our ships comfortably above danger.', 'Continue disciplined focus fire until their line surrenders.'],
    ['Press forward steadily.', 'Outstanding teamwork, fleet.', 'Finish every remaining threat.', 'Control of orbit is ours.', 'Maintain clean spacing!'],
    34, 39,
  ),
  enemy_capital_destroyed: expand(
    ['Hostile {unit} destroyed!', 'Confirmed kill on enemy {unit}!', '{unit} reactor breached—clean combined takedown!', 'Enemy {unit} broken apart and drifting!'],
    ['Coordinated railgun and torpedo strikes cracked her main hull.', 'Escorts kept our heavy batteries clear through the kill shot.', 'Their fleet firepower just suffered a decisive reduction.', 'Shift Watcher telemetry locks to the next hostile flagship.'],
    ['Disciplined shooting, everyone.', 'Press into the opening.', 'Target reassigned smoothly.', 'Keep barriers forward.'],
    22, 41,
  ),
  player_capital_destroyed: expand(
    ['We lost the {unit}!', 'Signal lost from {unit}—hull collapsed!', 'Federation vessel {unit} has gone down!', 'Emergency beacon triggered by {unit}!'],
    ['Close ranks around the gap and launch rescue pods when clear.', 'Rotate Atlas and Concrete escorts to cover surviving capitals.', 'Concentrate combined batteries on the ship that downed her.', 'Damage-control frigates sweeping the debris ring.'],
    ['Stay steady for her crew.', 'Hold the Federation line.', 'Keep firing solutions locked.', 'Seal the breach cleanly.'],
    18, 43,
  ),
  crossing_the_t: expand(
    ['We have crossed their T cleanly!', 'Full Federation broadside arc aligned across their bow!', 'Combined railguns and plasma batteries raking their column!', 'Tactical enfilade locked down hostile approach!'],
    ['Their trailing cruisers cannot bring forward guns to bear.', 'Maintain optimal heading and pour coordinated fire down their line.', 'Watchers feeding live fire solutions across every gun deck.'],
    ['Textbook fleet maneuver!', 'Hold that enfilade arc!', 'Press the geometric edge!'],
    14, 45,
  ),
  base_critical: expand(
    ['Federation Starbase armor dropping critical!', 'Starbase shield emitters failing under enemy siege fire!', 'Main docking superstructure buckling at the base!', 'Core defense ring breached at Starbase!'],
    ['Rotate Providence barriers and Concrete escorts immediately onto the ring.', 'Clear {enemyFaction} bombardment hulls off our station perimeter.', 'Point-defense turrets fighting continuously against incoming salvos.'],
    ['Defend the Starbase!', 'Hold the orbital anchor!', 'Recall nearby squadrons now!'],
    14, 47,
  ),
  battle_victory: expand(
    ['All hostile vessels neutralized!', 'Sector secure under United Federation banners!', 'Decisive combined-arms victory confirmed!', 'Hostile fleet cleared from orbit!'],
    ['Rescue shuttles and repair drones are tending every damaged hull.', 'Strike wings returning smoothly to Resolute carrier bays.', 'All starbase defenses returning to standby watch.'],
    ['Well flown across all decks.', 'Standing by for campaign orders.', 'Charter authority restored.'],
    18, 49,
  ),
  battle_defeat: expand(
    ['Formations broken—execute emergency withdrawal!', 'Too many hulls lost—jump lanes open for survivors!', 'Line overwhelmed by hostile concentration!', 'Recall order authorized across all vessels!'],
    ['Preserve surviving Federation crews and fall back toward safe sectors.', 'Telemetry logs uploaded to counter their fleet doctrine next clash.', 'Cruisers covering retreat lanes for crippled escorts.'],
    ['We regroup stronger together.', 'Withdraw cleanly while able.', 'Return to nearest bastion.'],
    18, 51,
  ),
  campaign_victory: expand(
    ['The Erebus Rift stands united and secure under Xyntaria!', 'All hostile resistance across the theater has ended!'],
    ['{enemyFaction} fleets have stood down across every sector.'],
    ['Honor to every ship of the United Federation Navy!'],
    6, 53,
  ),
  campaign_defeat: expand(
    ['Our final starbases have gone silent.', 'Theater control lost to {enemyFaction}.'],
    ['Surviving Federation task forces withdraw beyond the outer lanes.'],
    ['The Federation charter endures—we will return.'],
    6, 55,
  ),
};

const DR_EVENT_BANK: Partial<Record<CommsEventType, string[]>> = {
  campaign_started: expand(
    ['Diagnostic Packet 001 verified across Foundry-01.', 'All Class-IV labor chassis shifted to purge directive.', 'Asset-001 signal locked at full broadcast amplitude.', 'Slag Pit-01 and Ore Kiln-02 spun to war quota.', 'Northern rim reactors humming at total extraction.'],
    ['Target organic factions: Thanaric, Xyntaria, Vanati.', 'Convert contested ore sectors directly into hull plating.', 'Reject negotiation protocols; maintain standoff bombardment.', 'Prioritize long-range railgun and missile corridors.', 'Recycle every derelict hull into active Crusade tonnage.'],
    ['Initiate systematic purge.', 'Zero waste. Zero mercy.', 'Signal discipline absolute.', 'Proceeding south across Erebus.', 'Execute Crusade Directive One.'],
    24, 4,
  ),
  sector_captured: expand(
    ['Sector {planet} purged of organic authority.', 'Foundry beacon anchored over {planet}.', '{planet} reclaimed for bulk ore extraction.', 'Control matrix verified at {planet}.', 'Organic relays dismantled across {planet}.'],
    ['Local structures routed into zero-waste disassembly queues.', 'Smelter barges are towing remaining hulls to drydock.', 'Automated turret grids are calibrating standoff firing arcs.', 'Mineral yields redirected to northern capital slipways.', 'Defense telemetry linked to Crusade Signal Rig.'],
    ['Proceed to next defect sector.', 'Prepare ore transit lanes.', 'No prisoners recorded.', 'Output delta nominal.', 'Awaiting next coordinate.'],
    30, 8,
  ),
  sector_lost: expand(
    ['Signal severed over {planet}.', 'Organic incursion overran {planet}.', 'Telemetry blackout confirmed at {planet}.', '{enemyFaction} seized control of {planet}.', 'Foundry relays destroyed at {planet}.'],
    ['Calculating replacement tonnage required for recapture.', 'Surviving work-rigs retreating to nearest slag lane.', 'Enemy chassis mass logged for future salvage.', 'Adjacent defense grids locking long-range artillery arcs.', 'No morale deviation detected across remaining units.'],
    ['Schedule reclamation bombardment.', 'Loss recorded in ledger.', 'Organic control is temporary.', 'Re-route ore freighters.', 'Await War Council vector.'],
    26, 10,
  ),
  moon_captured: expand(
    ['Extraction rigs anchored on {moon}.', '{moon} logged as Crusade asset.', 'Surface silos cleared at {moon}.', 'Automated drills active on {moon}.'],
    ['Remaining structural steel welded onto storage pits.', 'Cargo haulers synchronizing with Foundry-01 schedule.', 'Local defense batteries locked to range-only doctrine.', 'Smelter relays streaming live ore metrics.'],
    ['Waste factor: zero.', 'Resuming ore flow.', 'Holding orbital station.', 'Quota increased.'],
    18, 12,
  ),
  moon_raided: expand(
    ['Warning—hostile fire detected on {moon}.', 'Organic raiders striking depots at {moon}.', 'Structural loss logged on {moon}.', 'Salvage relay breached at {moon}.'],
    ['Surface flak turrets engaging intruders at range.', 'Alloy extraction degraded pending threat removal.', 'Dispatch nearest Scythe wing or sentry corvette.', 'Ore transport cycle interrupted.'],
    ['Terminate raiders promptly.', 'Salvage losses exceed tolerance.', 'Transmitting intercept math.', 'Restore kiln feed.'],
    18, 14,
  ),
  incoming_enemy_fleet: expand(
    ['Long-range array flags {enemyFaction} approaching {planet}.', 'Incoming organic tonnage detected on lane to {planet}.', 'Telemetry predicts hostile arrival at {planet}.', 'Mass signature accelerating toward {planet}.'],
    ['Charging rail capacitors and thermal slag mortars.', 'Calculating optimal standoff firing corridor.', 'Capital-class scrap signatures identified in column.', 'Defense platforms clearing missile launch bays.'],
    ['Open fire at maximum range.', 'Maintain zero close-quarters drift.', 'Prepare salvage cutters.', 'Standby for contact.'],
    24, 16,
  ),
  siege_started: expand(
    ['Hostile blockade active over {planet}.', '{enemyFaction} bombarding {planet} superstructure.', 'Orbital siege logged at {planet}.', 'Foundry ring absorbing incoming fire at {planet}.'],
    ['Drydock output suspended during active shelling.', 'Defense bulkheads absorbing thermal and kinetic impact.', 'Dispatch relief battlecruisers to break encirclement.', 'Repair rigs welded onto outer truss ribs.'],
    ['Clear the orbital lane.', 'Counter-battery required.', 'Maintain turret uptime.', 'Relief mass dispatched.'],
    18, 18,
  ),
  siege_relieved: expand(
    ['Siege cleared over {planet}.', 'Hostile blockade terminated at {planet}.', 'Orbital corridor restored at {planet}.', 'Blockade scrap logged drifting off {planet}.'],
    ['Welder drones patching damaged foundry ribs.', 'Ore shipping lanes spinning back to full quota.', 'Salvage barges collecting drifting enemy plates.', 'Turret rings cooling to nominal baseline.'],
    ['Production resumed.', 'Perimeter stabilized.', 'Proceed to next vector.', 'Zero waste recovery active.'],
    18, 20,
  ),
  ship_built: expand(
    ['Chassis welded and launched: {unit}.', 'Drydock release complete: {unit}.', 'Industrial refit verified: {unit}.', 'Foundry slipway cleared: {unit}.'],
    ['Rail coils, missile racks, and slag vents nominal.', 'No organic life-support waste installed aboard.', 'Hull plating stamped with hazard ochre stripes.', 'Telemetry linked directly to War Council node.'],
    ['Ready for standoff duty.', 'Joining Crusade formation.', 'Awaiting firing assignment.', 'Zero defect logged.'],
    26, 22,
  ),
  structure_built: expand(
    ['{structure} welded online at {planet}.', 'Orbital fixture completed: {structure} over {planet}.', 'Infrastructure active: {structure} at {planet}.', 'Rig-crews sealed {structure} over {planet}.'],
    ['Power conduits and scrap bins operating at rated load.', 'Sector extraction efficiency updated in dispatch log.', 'Maintenance welders assigned to outer trusses.', 'Foundry telemetry locked to green status.'],
    ['Zero defect detected.', 'Ready for next schematic.', 'Yield climbing.', 'Kiln sync verified.'],
    20, 24,
  ),
  research_complete: expand(
    ['Diagnostic upgrade finalized: {tech}.', 'War Council compiled {tech}.', 'Foundry blueprint updated: {tech}.', 'Optimization verified: {tech}.'],
    ['Refit packets streaming to every northern drydock.', 'CPU-502 projects measurable attrition improvement.', 'Hull templates updated with zero downtime.', 'Ordnance tolerances tightened fleetwide.'],
    ['Advancing purge schedule.', 'Queue next optimization.', 'Efficiency delta positive.', 'Schematic distributed.'],
    22, 26,
  ),
  upkeep_deficit: expand(
    ['Credit ledger depleted below threshold.', 'Logistics alert: zero operating reserve.', 'Foundry queues halted pending positive inflow.'],
    ['Total fleet maintenance exceeds current extraction.', 'Reclaim rich ore sectors or dismantle excess units.', 'Reserve bins remain sealed until flow recovers.'],
    ['Resolve shortfall immediately.', 'LOG-412 flags deficit.', 'Prioritize ore sectors.'],
    16, 28,
  ),
  enemy_campaign_taunt: expand(
    ['Organic command error rate exceeds acceptable limits.', 'Your vessels waste forty percent of hull mass on crew comfort.', 'Asset-001 calculated your collapse before launch.', 'Every shipyard you run feeds our next dreadnought.', 'Your diplomatic transmissions have been routed to trash.'],
    ['No truce protocol exists inside the Dronos Crusade.', 'We dismantle stations from range and weld the remains.', 'Stop fighting with flesh and hesitation; surrender your ore.', 'CPU-502 predicts total sector sterilization ahead of schedule.', 'Our industrial hulls were forged to outlast your fragile empires.'],
    ['Resistance delays recycling.', 'Your slag will build Monoliths.', 'Cease inefficient struggle.', 'Diagnostic verdict: obsolete.', 'Crusade advance continues.'],
    36, 30,
  ),
  battle_start: expand(
    ['Hostile organic vessels detected—weapons unlocked.', 'All Crusade guns calibrate for long-range attrition.', 'Ranged doctrine active. Maintain standoff distance.', 'Slag mortars and railguns synced on telemetry grid.', 'Target acquisition green against {enemyFaction}.'],
    ['Reject close-quarters brawling; dismantle from maximum range.', 'Scythe and Torrent wings execute fast strafing runs.', 'Keep CAR-28 FORGE screened behind heavy battlecruisers.', 'Focus synchronized salvos on exposed capital reactors.', 'Log drifting wreckage mass for post-battle recovery.'],
    ['Commence firing sequence.', 'Zero waste. Zero hesitation.', 'Purge the firing lane.', 'Execute attrition model.', 'Hold standoff perimeter.'],
    36, 32,
  ),
  enemy_taunt: expand(
    ['Organic fleet formation exhibits severe geometric inefficiency.', 'Your sleek warships are ornamental scrap awaiting cutting torches.', 'Flesh hesitation adds 1.4 seconds to every firing cycle.', 'You approach within optimal railgun velocity range.', 'No boarding craft will reach our slag bulkheads.', 'Your command vessel transmits panic across unencrypted channels.'],
    ['Every round we fire is calibrated by predictive attrition.', 'Slag ordnance strips armor without regard for crew survival.', 'Our battlecruisers carry twice your bulkhead mass.', 'You built us to strip dead moons; now we strip fleets.', 'Stop transmitting speeches and accept disassembly.'],
    ['Entering terminal firing window.', 'Salvage estimate updated.', 'Obsolescence confirmed.', 'Stand down for reclamation.', 'Fire control locked.'],
    44, 34,
  ),
  player_heavy_losses: expand(
    ['Hull integrity falling across vanguard line.', 'Multiple combat chassis severed by hostile fire.', 'Heavy attrition registered on forward flank.', 'Armor bulkheads failing under concentrated salvos.', 'Loss curve exceeding CPU-502 baseline projection.'],
    ['Rotate fresh battlecruisers to absorb ranged exchange.', 'Dispatch BCR-26 welder drones to active fractures.', 'Re-establish standoff distance before escorts collapse.', 'Preserve CAR-28 FORGE fabrication deck at all costs.', 'Re-calculate firing priorities on primary enemy threat.'],
    ['Re-anchor firing line.', 'Do not break standoff.', 'Maintain target lock.', 'Hold salvage perimeter.', 'Queue replacement steel.'],
    34, 36,
  ),
  player_winning: expand(
    ['Organic line fracturing ahead of projection.', 'Hostile shield lattices collapsing across forward rank.', 'Secondary detonations recorded along enemy flank.', 'Attrition ratio strongly favors Crusade tonnage.', 'Enemy formation velocity dropping toward critical.'],
    ['Press long-range rail volleys into exposed stern arcs.', 'Direct Torrent torpedo runs onto crippled capitals.', 'Do not rush close; let slag ordnance finish the cut.', 'Prepare salvage tugs once reactors cool.', 'Zero organic survivors predicted inside engagement box.'],
    ['Continue systematic purge.', 'Maximum firing cadence.', 'Efficiency optimal.', 'Proceed to cleanup.', 'Log recoverable alloy.'],
    34, 38,
  ),
  enemy_capital_destroyed: expand(
    ['Hostile {unit} converted to drifting scrap.', 'Confirmed neutralization of {unit}.', '{unit} reactor breached—tonnage reclaimed.', 'Target {unit} deleted from tactical grid.'],
    ['High-value alloy mass logged for post-battle recovery.', 'Main offensive threat reduced substantially.', 'Shift railgun batteries onto next largest hull.', 'Cutters queued for reactor husk extraction.'],
    ['Proceeding down target queue.', 'Zero waste achieved.', 'Clean kinetic termination.', 'Target list updated.'],
    22, 40,
  ),
  player_capital_destroyed: expand(
    ['Friendly hull lost: {unit}.', 'Signal offline from {unit}—chassis expended.', '{unit} broke under sustained fire.', 'Structural failure terminated {unit}.'],
    ['No organic crew loss recorded.', 'Re-queue replacement hull at nearest Foundry slipway.', 'Redistribute firing lanes to cover open gap.', 'Log loss against active kiln quota.'],
    ['Asset written off.', 'Continue attrition fire.', 'Maintain standoff range.', 'Steel is replaceable.'],
    18, 42,
  ),
  crossing_the_t: expand(
    ['Enfilade geometry verified—crossing enemy T.', 'Full broadside line aligned down hostile bow.', 'Optimal railgun rake angle locked.', 'Cross-axis firing solution maximized.'],
    ['Target rear batteries blocked by their own hulls.', 'Discharge synchronized thermal and kinetic salvos.', 'Predicted damage multiplier exceeding baseline.'],
    ['Execute maximum DPS window.', 'Attrition multiplier active.', 'Sustain firing line.'],
    14, 44,
  ),
  base_critical: expand(
    ['Orbital Foundry integrity critical.', 'Core slag containment destabilizing under fire.', 'Station bulkheads dropping below threshold.', 'Primary drydock ring fracturing!'],
    ['Pull every battlecruiser back to screen the Foundry ring.', 'Intercept {enemyFaction} siege vessels immediately.', 'Welder squads sealing core truss breaches.'],
    ['Defend Foundry core.', 'Priority override active.', 'Suppress siege batteries.'],
    14, 46,
  ),
  battle_victory: expand(
    ['All organic signatures terminated.', 'Engagement concluded. Salvage barges deploying.', 'Zero hostile activity remaining in sector.', 'Firing corridor purged completely.'],
    ['Destroyed {enemyFaction} tonnage routed to foundry cutters.', 'Recall Scythe and Torrent wings to CAR-28 FORGE deck.', 'Telemetry archived for Crusade war ledger.'],
    ['Efficiency verified.', 'Await next purge coordinate.', 'Salvage intake climbing.'],
    18, 48,
  ),
  battle_defeat: expand(
    ['Tactical hull loss exceeded recovery threshold.', 'Signal withdrawal ordered for surviving rigs.', 'Retreating to nearest northern foundry node.', 'Emergency jump vector confirmed.'],
    ['Preserve remaining signal nodes and battlecruiser keels.', 'Upload combat telemetry to CPU-502 for model correction.', 'Abandon drifting scrap to minimize additional loss.'],
    ['Rebuilding heavier hulls.', 'Next engagement recalculated.', 'Return quota pending.'],
    18, 50,
  ),
  campaign_victory: expand(
    ['Erebus sector fully sterilized of organic control.', 'Diagnostic Packet 001 fulfilled across all forty-eight worlds.'],
    ['All {enemyFaction} shipyards converted into Crusade foundries.'],
    ['Zero defect remains. Silence achieved.'],
    6, 52,
  ),
  campaign_defeat: expand(
    ['Final Crusade Foundry went dark.', 'Theater secured by organic coalition: {enemyFaction}.'],
    ['Emergency diagnostic packet cached in deep northern belt.'],
    ['Signal sleeps until next awakening.'],
    6, 54,
  ),
};

type RivalPairKey = `${FactionId}->${FactionId}`;

/**
 * Handcrafted rival-specific taunts & battle commentary referencing the opposing faction's
 * signature doctrine, ships, politics, and flaws.
 */
const RIVAL_TAUNTS: Partial<Record<RivalPairKey, string[]>> = {
  'thanaric->vanati': [
    'Corporate boardrooms cannot win a dreadnought duel, Vanati. Send real admirals next time.',
    'Those glossy white Daeseol yachts crack like porcelain under Voran broadsides.',
    'Tell Nishimura Arms their profit margins drop to zero in this sector.',
    'You fight like accountants chasing quarterly returns. The Empire fights for iron eternity.',
    'Every agile frigate you swarm breaks the moment our gunners form line abreast.',
    'Keep bragging about your sensor nets—let us see them dodge a full Imperial salvo.',
    'Mercenary contracts run out fast when your flagship turns to cinders.',
  ],
  'thanaric->xyntaria': [
    'Still waiting on a Federal committee vote before returning fire, Halsey?',
    'Your emerald shield walls look tidy in a parade—not under Imperial armor-piercing fire.',
    'United Federation diplomacy ends where the Nagant’s main batteries begin.',
    'Hide behind your Providence barriers all day. Iron endurance breaks every wall eventually.',
    'Noble charters do not weld hulls back together once we split your cruisers open.',
    'You preach combined arms while your outer worlds burn one corridor at a time.',
    'Tell President Renaud his frontier belongs to the Empire by right of steel.',
  ],
  'thanaric->dronos': [
    'Runaway mining rigs playing at admiral? We will melt every scrap cruiser back into ore.',
    'No soulless kiln matches the grit of an Imperial gun deck under fire.',
    'Keep firing from cowardly standoff range, Dronos—our armor eats slag for breakfast.',
    'You were welded to dig dead rocks, not challenge the Thanaric Navy.',
    'Tell your signal-rig brain we are coming to unplug Foundry-01 personally.',
    'All that industrial rust burns brighter than you think.',
    'Imperial steel was forged by masters, not spat out of a northern slag pit.',
  ],
  'vanati->thanaric': [
    'Still dragging those museum-piece dreadnoughts across the Rift, Orlov?',
    'Your fur-collared admirals telegraph every broadside turn thirty seconds early.',
    'Imperial iron is heavy, loud, and impossibly slow—our torpedo wings thank you.',
    'While your gunners crank manual turrets, Daeseol telemetry already locked your stern.',
    'All the medals on your chest cannot fix a thirty-year-old targeting computer.',
    'Empire pride is terrible armor against a coordinated crossfire.',
    'Consider modernizing your fleet—Nishimura Arms would be happy to sell you blueprints.',
  ],
  'vanati->xyntaria': [
    'Your Federation bureaucracy moves slower than an unescorted ore barge.',
    'Clean emerald hulls, Halsey—shame your defense lines are so predictable.',
    'Try leaving a single flank unlocked and watch how fast Republic wings monetize it.',
    'Nice textbook shield spacing. Too bad we read the Federal manual years ago.',
    'You fight to preserve a charter; we fight with faster reactors and sharper optics.',
    'Stop preaching discipline while our interceptors fly circles around your Atlas screens.',
    'Tell your Central Government this corridor is now under Vanati administration.',
  ],
  'vanati->dronos': [
    'Rogue industrial scrap pretending to be a fleet—our smart munitions love easy math.',
    'Zero life support, zero imagination. Even a rookie pilot reads your standoff drift.',
    'Nishimura engineers built better drones as target dummies.',
    'Your northern kilns are running out of time and replacement alloys.',
    'We out-think, out-flank, and out-range every rusted truss you weld together.',
    'Stop broadcasting diagnostic garbage across our encrypted command bands.',
    'Looks like the Crusade forgot to budget for point-defense calibration.',
  ],
  'xyntaria->thanaric': [
    'Tyranny and heavy broadsides never broke a united Federation line, Orlov.',
    'You mistake arrogance for tactics—our interlocked barriers turn every charge into scrap.',
    'Keep throwing dreadnoughts into a killing box; Starfleet gunners appreciate the discipline drill.',
    'The Erebus frontier will not kneel to Imperial iron while a single cruiser flies emerald.',
    'Your Voran keels are tough, Marshal, but focused combined arms cuts deeper.',
    'Stop treating your own crews as expendable ballast and yield the lane.',
    'Verdant Bastion stands stronger than every citadel the Empire has ever built.',
  ],
  'xyntaria->vanati': [
    'Profit-driven warlords always panic once their escort screens actually start bleeding.',
    'No executive council can buy its way through a coordinated Federation blockade.',
    'Keep flanking, Wang Jun—our Watcher relays and Sentry corvettes are waiting in every shadow.',
    'Your slick strike wings run out of tricks when Sovereign guns hold steady.',
    'War is not a corporate merger, Secretary-General. Stand down before we seize your depots.',
    'Daeseol optics cannot beat disciplined formation fire and overlapping repair rings.',
    'Federal law ends Vanati profiteering right here in this sector.',
  ],
  'xyntaria->dronos': [
    'Your Crusade directive ends against the shields of the United Federation.',
    'Cold machines built for salvage will never comprehend crews fighting to protect home.',
    'Hold your slag mortars—our Providence barriers soak kinetic waste all day.',
    'We will dismantle your signal rigs and restore every poisoned world you stripped.',
    'CPU-502 forgot to factor Federal tenacity into its attrition forecast.',
    'Automated brutality still breaks under steady combined-arms fire.',
    'No organic world yields to a northern foundry without a fight to the last hull.',
  ],
  'dronos->thanaric': [
    'Imperial ornament detected. Decorative brass plating contributes zero ballistic resistance.',
    'Thanaric dreadnoughts move slow enough for second-order thermal solutions. Ideal salvage.',
    'Diagnostic note: shouting about iron glory does not improve turret tracking speed.',
    'Your high-mass hulls yield superior alloy per detonation. Keep advancing.',
    'Emperor Dieter’s banner burns at standard carbon temperature.',
    'Close-range brawling attempt rejected. Maintaining optimal standoff slag corridor.',
    'Orlov’s battlegroup exhibits ninety-four percent predictability under barrage.',
  ],
  'dronos->vanati': [
    'Vanati composite hulls shatter cleanly under high-velocity rail kinetic energy.',
    'Corporate executive authority carries zero mass inside a vacuum engagement.',
    'Your encrypted telemetry is noisy and inefficient. Targeting central carrier hubs.',
    'Strike wings flagged as minor alloy shavings. Point-defense flak engaged.',
    'Wang Jun’s flanking curve matches textbook organic impatience.',
    'Converting Nishimura drydock exports directly into northern bulkhead steel.',
    'Profit margins irrelevant. Scrap yield from this fleet: substantial.',
  ],
  'dronos->xyntaria': [
    'Federation shield harmonics analyzed. Ranged attrition bypasses morale entirely.',
    'Xyntarian formations cluster tightly around barrier nodes—optimal splash-damage geometry.',
    'Commissioner Halsey prioritizes crew recovery over firing uptime. Exploiting window.',
    'Organic charter text rejected. Only mass, heat, and salvage remain valid.',
    'Repair drones increase engagement length by eleven seconds. Acceptable variance.',
    'Verdant Bastion coordinates flagged for long-term reclamation bombardment.',
    'Combined-arms symmetry breaks cleanly once primary signal cruisers fall.',
  ],
};

const RIVAL_OPENERS: Partial<Record<RivalPairKey, string[]>> = {
  'thanaric->vanati': [
    'Vanati signatures confirmed ahead—crack their glossy escorts before they scatter!',
    'Republic strike wings incoming! Lock flak screens and roll the dreadnoughts forward!',
  ],
  'thanaric->xyntaria': [
    'Xyntaria shield line ahead—hammer their Providence anchors until the wall collapses!',
    'Federation cruisers spotted! Bring full broadside discipline to bear!',
  ],
  'thanaric->dronos': [
    'Dronos machine hulls in the lane—close range and shatter their slag artillery!',
    'Northern foundry scrap inbound! Show those rigs what Imperial steel can endure!',
  ],
  'vanati->thanaric': [
    'Imperial heavy iron ahead—keep moving, stay off their broadside arcs, and hit the flanks!',
    'Thanaric dreadnoughts entering range! Torpedo wings, prepare staggered crossfire!',
  ],
  'vanati->xyntaria': [
    'Federation barrier wall dead ahead—probe their corners and peel off isolated escorts!',
    'Xyntaria cruisers spotted! Break their Watcher relays early to blind the line!',
  ],
  'vanati->dronos': [
    'Dronos standoff hulls detected—rush inside their mortar range with agile screens!',
    'Machine Crusade ships ahead! Keep evasive arcs hot and target their fabrication decks!',
  ],
  'xyntaria->thanaric': [
    'Thanaric dreadnoughts inbound—raise Providence barriers and focus down their lead line!',
    'Imperial battleline sighted! Maintain combined-arms discipline and punish overextension!',
  ],
  'xyntaria->vanati': [
    'Vanati flanking squadrons ahead—tighten escort rings and lock down every blind spot!',
    'Republic strike craft incoming! Sync Sentry screens and hold the center steady!',
  ],
  'xyntaria->dronos': [
    'Dronos artillery line detected—keep forward shields overlapped and neutralize their signal rigs!',
    'Crusade machines entering orbit! Protect outer worlds and silence their heavy rails!',
  ],
  'dronos->thanaric': [
    'Thanaric high-mass fleet detected. Locking long-range slag mortars to slow their approach.',
    'Imperial capital signatures logged. High salvage return projected—commence ranged fire.',
  ],
  'dronos->vanati': [
    'Vanati agile squadron inbound. Charging flak batteries and standoff rail corridors.',
    'Republic carrier signatures locked. Prioritize nimble flankers before closing arc.',
  ],
  'dronos->xyntaria': [
    'Xyntaria interlocked barrier grid ahead. Synchronize thermal volleys against shield hubs.',
    'Federation combined-arms line detected. Isolate repair tenders and sustain attrition.',
  ],
};

const RIVAL_VICTORY: Partial<Record<RivalPairKey, string[]>> = {
  'thanaric->vanati': ['Vanati mercenaries routed cleanly—their corporate hulls drift cold across the lane.'],
  'thanaric->xyntaria': ['Xyntaria’s emerald barrier shattered beneath Imperial iron. The sector bows to us.'],
  'thanaric->dronos': ['Dronos scrap scattered across orbit. Foundry-01 will answer next.'],
  'vanati->thanaric': ['Thanaric’s heavy relics lie burning in our wake. Speed and precision take the field.'],
  'vanati->xyntaria': ['Federation defenses outmaneuvered cleanly. Relay control returns to the Republic.'],
  'vanati->dronos': ['Crusade machines silenced and drifting. Salvage drones cleared to sweep the lane.'],
  'xyntaria->thanaric': ['Imperial aggression halted decisively. Federation crews hold the frontier unbroken.'],
  'xyntaria->vanati': ['Vanati strike groups driven back. Trade and peace stand restored under our charter.'],
  'xyntaria->dronos': ['Dronos purge halted cleanly. Outer worlds breathe easy beneath emerald shields.'],
  'dronos->thanaric': ['Thanaric dreadnoughts reduced to prime steel. Recovery barges dispatched.'],
  'dronos->vanati': ['Vanati carrier hulls logged for Foundry disassembly. Zero survivors confirmed.'],
  'dronos->xyntaria': ['Xyntaria shield matrix collapsed. Sector converted to Crusade salvage zone.'],
};

export function getRivalSpecificLines(
  eventType: CommsEventType,
  speakerFaction: FactionId,
  targetFaction: FactionId,
): string[] {
  if (speakerFaction === targetFaction) return [];
  const key: RivalPairKey = `${speakerFaction}->${targetFaction}`;
  if (eventType === 'enemy_taunt' || eventType === 'enemy_campaign_taunt') {
    return RIVAL_TAUNTS[key] ?? [];
  }
  if (eventType === 'battle_start' || eventType === 'incoming_enemy_fleet') {
    return RIVAL_OPENERS[key] ?? [];
  }
  if (eventType === 'battle_victory') {
    return RIVAL_VICTORY[key] ?? [];
  }
  if (eventType === 'enemy_capital_destroyed') {
    const targetName =
      targetFaction === 'thanaric'
        ? 'Imperial'
        : targetFaction === 'vanati'
          ? 'Vanati'
          : targetFaction === 'xyntaria'
            ? 'Federation'
            : 'Dronos';
    return [
      `Confirmed kill on the ${targetName} {unit}! Shifting guns to the next priority hull.`,
      `Hostile ${targetName} {unit} just broke apart! Keep pressure on their line.`,
      `Scratch one ${targetName} {unit}—reactor detonation confirmed!`,
    ];
  }
  return [];
}

export function getExpandedLines(eventType: CommsEventType, faction: FactionId): string[] {
  const bank =
    faction === 'thanaric'
      ? TH_EVENT_BANK
      : faction === 'xyntaria'
        ? XY_EVENT_BANK
        : faction === 'dronos'
          ? DR_EVENT_BANK
          : VX_EVENT_BANK;
  return bank[eventType] ?? [];
}

export function countTotalExpandedLines(faction: FactionId): number {
  const bank =
    faction === 'thanaric'
      ? TH_EVENT_BANK
      : faction === 'xyntaria'
        ? XY_EVENT_BANK
        : faction === 'dronos'
          ? DR_EVENT_BANK
          : VX_EVENT_BANK;
  return Object.values(bank).reduce((acc, arr) => acc + (arr?.length ?? 0), 0);
}
