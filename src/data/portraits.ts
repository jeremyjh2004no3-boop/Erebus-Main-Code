import type { FactionId } from './types';

export type PortraitRole = 'command' | 'pilot' | 'soldier' | 'admin' | 'gov';

export interface PortraitEntry {
  id: string;
  faction: FactionId;
  role: PortraitRole;
  name: string;
  title: string;
  src: string;
}

export const ROLE_LABELS: Record<PortraitRole, string> = {
  command: 'High Command',
  pilot: 'Flight Corps',
  soldier: 'Frontline Infantry',
  admin: 'Administration',
  gov: 'High Council',
};

const PORTRAIT_ROSTER: Record<FactionId, Record<PortraitRole, Array<[string, string]>>> = {
  // Vanati Republic — personnel & leaders
  vanati: {
    command: [
      ['Admiral Zhang', 'Heavy Dreadnought Commander'],
      ['Fleet-Com. Choi', 'Naval Commander'],
      ['Capt. Nakamura', 'Veteran Cruiser Captain'],
      ['Admiral Rao', 'Senior Fleet Commander'],
      ['Capt. Tran', 'Destroyer Captain'],
      ['Commodore Lee', 'Fleet Coordinator'],
      ['Capt. Wijaya', 'Naval Captain'],
      ['Fleet-Com. Syed', 'Bridge Commander'],
      ['Capt. Chen', 'Carrier Captain'],
      ['Admiral Okada', 'Senior Naval Officer'],
    ],
    pilot: [
      ['Ace Pilot Wang', 'Starfighter Ace'],
      ['Pilot Park', 'Interceptor Pilot'],
      ['Pilot Nguyen', 'Drop-Ship Pilot'],
      ['Ace Pilot Takahashi', 'Interceptor Ace'],
      ['Mech Pilot Lim', 'Walker Operator'],
      ['Pilot Chandra', 'Aerospace Pilot'],
      ['Flight Sgt. Kim', 'Transport Pilot'],
      ['Ace Pilot Ho', 'Fighter Ace'],
      ['Pilot Singh', 'Strike Pilot'],
      ['Pilot Chen', 'Starfighter Pilot'],
    ],
    soldier: [
      ['Sgt. Phoenix Ma', 'Vanguard Squad Leader'],
      ['Capt. Jang', 'Frontline Commander'],
      ['Lt. Pham', 'Commando Leader'],
      ['Sgt. Shiba', 'Frontline Sergeant'],
      ['Capt. Gunawan', 'Assault Commander'],
      ['Sgt. Khan', 'Veteran Marine'],
      ['Lt. Yoshida', 'Recon Commander'],
      ['Cpl. Lin', 'Shock Infantry Leader'],
      ['Sgt. Agarwal', 'Heavy Infantry Leader'],
      ['Capt. Wu', 'Vanguard Marine Captain'],
    ],
    admin: [
      ['Governor Zhao', 'Planetary Governor'],
      ['Director Min', 'Supply Chief'],
      ['Minister Syafei', 'Infrastructure Director'],
      ['Governor Inoue', 'Sector Administrator'],
      ['Logistics Gen. Leong', 'Transport Director'],
      ['Director Tran', 'Supply Director'],
      ['Administrator Hu', 'Civil Logistics Chief'],
      ['Governor Suzuki', 'Orbital Governor'],
      ['Director Kumar', 'Resource Director'],
      ['Logistics Chief Tang', 'Transport Fleet Director'],
    ],
    gov: [
      ['Chancellor Chen', 'Senior Republic Statesman'],
      ['Councilor Nguyen', 'Republic Councilor'],
      ['Grand Marshal Park', 'Veteran General'],
      ['High Admiral Tanaka', 'Fleet Commander'],
      ['Senator Kim', 'Senior Republic Senator'],
      ['Admiral Wong', 'Naval Commander'],
      ['Councilor Liu', 'Assembly Speaker'],
      ['Strategist Sato', 'High-Command Tactician'],
      ['Prefect Harsono', 'Planetary Administrator'],
      ['Envoy Thai', 'Diplomatic Envoy'],
    ],
  },
  thanaric: {
    pilot: [
      ['Ace Pilot Vex', 'Assault Wing Lead'],
      ['Pilot Kraul', 'Strike Interceptor'],
      ['Operator Bron', 'Siege Craft Pilot'],
      ['Flight Com. Syren', 'Squadron Commander'],
      ['Ace Pilot Drax', 'Vanguard Ace'],
      ['Pilot Rezan', 'Raider Flight Lead'],
      ['Pilot Skar', 'Heavy Frame Pilot'],
      ['Pilot Tarkov', 'Escort Wingman'],
      ['Flight Sgt. Jor', 'Carrier Wing Lead'],
      ['Ace Pilot Kor', 'Imperial Interceptor'],
    ],
    soldier: [
      ['Sgt. Krok', 'Shock Squad Leader'],
      ['Trooper Balk', 'Heavy Shock-Trooper'],
      ['Cpl. Sark', 'Boarding Specialist'],
      ['Sgt. Vandor', 'Garrison Sergeant'],
      ['Breacher Krail', 'Assault Breacher'],
      ['Sgt. Nyx', 'Marine Veteran'],
      ['Trooper Gor', 'Siege Infantry'],
      ['Cpl. Svein', 'Void Marine'],
      ['Sgt. Mourn', 'Frontline Sergeant'],
      ['Trooper Zev', 'Orbital Trooper'],
    ],
    admin: [
      ['Governor Krov', 'Imperial Governor'],
      ['Director Balk', 'War Materiel Chief'],
      ['Minister Bron', 'Industrial Minister'],
      ['Governor Valk', 'Sector Prefect'],
      ['Supervisor Tarkan', 'Shipyard Overseer'],
      ['Logistics Com. Jor', 'Fleet Quartermaster'],
      ['Director Skar', 'Alloy Extraction Chief'],
      ['Procurement Dir. Vor', 'Ordnance Supply'],
      ['Governor Thorn', 'Fortress Administrator'],
      ['Minister Zal', 'Imperial Logistics'],
    ],
    command: [
      ['Grand Marshal Gorath', 'Supreme Warlord'],
      ['Admiral Skaar', 'Battlefleet Commander'],
      ['General Vandor', 'Armada Operations'],
      ['Strategist Kraven', 'Imperial Tactician'],
      ['Admiral Solok', 'Dreadnought Captain'],
      ['General Morvak', 'Siege Commander'],
      ['War-Lord Tark', 'Vanguard Marshal'],
      ['Admiral Braga', 'Taskforce Admiral'],
      ['Field Marshal Krell', 'Frontline Commander'],
      ['General Zev', 'Naval Strike Lead'],
    ],
    gov: [
      ['Emperor Voran', 'Imperial Sovereign'],
      ['Chancellor Kraul', 'Imperial Chancellery'],
      ['Governor Sarkis', 'High Commissar'],
      ['Minister Velka', 'State Directorate'],
      ['Envoy Malak', 'Imperial Legate'],
      ['Director Krell', 'War Council Director'],
      ['Governor Morgath', 'Core Worlds Viceroy'],
      ['Minister Balkor', 'Armaments Council'],
      ['High Arbiter Vex', 'Imperial Tribunal'],
      ['Envoy Tarova', 'Crown Emissary'],
    ],
  },
  // United Federation of Xyntaria — Presidency, Command, Infantry, Pilots, Logistics
  xyntaria: {
    command: [
      ['High Marshal Gorath', 'Veteran Commander'],
      ['Fleet Admiral Skaar', 'Dreadnought Commander'],
      ['General Vandor', 'Augmented Field General'],
      ['Strategist Kraven', 'Cyber-Tactician'],
      ['Admiral Solok', 'Naval Commander'],
      ['General Morvak', 'Assault General'],
      ['War-Marshal Tark', 'Armored Marshal'],
      ['Admiral Braga', 'Fleet Commander'],
      ['General Krell', 'High Field Commander'],
      ['General Zev', 'Tech Field Commander'],
    ],
    pilot: [
      ['Ace Pilot Vex', 'Starfighter Ace'],
      ['Pilot Kraul', 'Drop-Ship Pilot'],
      ['Mech Operator Bron', 'Heavy Walker Pilot'],
      ['Flight Com. Syren', 'Squadron Leader'],
      ['Ace Pilot Drax', 'Interceptor Pilot'],
      ['Pilot Rezan', 'Bomber Pilot'],
      ['Mech Pilot Skar', 'Walker Operator'],
      ['Pilot Tarkov', 'Fighter Pilot'],
      ['Flight Sgt. Jor', 'Transport Pilot'],
      ['Ace Pilot Kor', 'Interceptor Ace'],
    ],
    soldier: [
      ['Sgt. Krok', 'Frontline Squad Leader'],
      ['Shock-Trooper Balk', 'Heavy Assault Trooper'],
      ['Cpl. Sark', 'Trench Combatant'],
      ['Sgt. Vandor', 'Trench Veteran'],
      ['Breacher Krail', 'Heavy Assault Breacher'],
      ['Sgt. Nyx', 'Assault Squad Leader'],
      ['Trooper Gor', 'Shock Infantryman'],
      ['Cpl. Svein', 'Scout Trooper'],
      ['Sgt. Mourn', 'Heavy Trooper'],
      ['Trooper Zev', 'Vanguard Soldier'],
    ],
    admin: [
      ['Governor Krov', 'Sector Governor'],
      ['Director Balk', 'Logistics Chief'],
      ['Minister Bron', 'Resource Extraction Head'],
      ['Governor Valk', 'Planetary Governor'],
      ['Supervisor Tarkan', 'Munitions Chief'],
      ['Logistics Com. Jor', 'Supply Marshal'],
      ['Director Skar', 'Orbital Transport Director'],
      ['Procurement Dir. Vor', 'Supply Director'],
      ['Governor Thorn', 'Sector Warden'],
      ['Minister Zal', 'Infrastructure Director'],
    ],
    gov: [
      ['President Valerian Krov', 'Supreme Federation Leader'],
      ['Vice President Tavor', 'Chief Executive'],
      ['Chief Councilor Vex', 'Legislative Leader'],
      ['Minister Sark', 'Intelligence Minister'],
      ['Federation Envoy Gorath', 'High Diplomat'],
      ['Councilor Nyx', 'High Councilor'],
      ['Minister Vandor', 'Security Minister'],
      ['Chief Justice Krell', 'Judicial Official'],
      ['Councilor Morgath', 'Senior Council Leader'],
      ['Envoy Tarova', 'Federation Diplomat'],
    ],
  },
};

const ROLES: PortraitRole[] = ['command', 'pilot', 'soldier', 'admin', 'gov'];
const FACTIONS: FactionId[] = ['vanati', 'thanaric', 'xyntaria'];

export const PORTRAITS: PortraitEntry[] = [];
export const PORTRAITS_BY_FACTION_ROLE: Record<FactionId, Record<PortraitRole, PortraitEntry[]>> = {
  vanati: { command: [], pilot: [], soldier: [], admin: [], gov: [] },
  thanaric: { command: [], pilot: [], soldier: [], admin: [], gov: [] },
  xyntaria: { command: [], pilot: [], soldier: [], admin: [], gov: [] },
};

for (const faction of FACTIONS) {
  for (const role of ROLES) {
    const entries = PORTRAIT_ROSTER[faction][role];
    entries.forEach(([name, title], idx) => {
      const entry: PortraitEntry = {
        id: `${faction}_${role}_${idx}`,
        faction,
        role,
        name,
        title,
        src: `/assets/portraits/${faction}/${role}_${idx}.jpg`,
      };
      PORTRAITS.push(entry);
      PORTRAITS_BY_FACTION_ROLE[faction][role].push(entry);
    });
  }
}

export function pickPortrait(
  faction: FactionId,
  role: PortraitRole,
  rng: () => number = Math.random,
  excludeId?: string | null,
): PortraitEntry {
  const pool = PORTRAITS_BY_FACTION_ROLE[faction][role];
  const filtered = excludeId && pool.length > 1 ? pool.filter((p) => p.id !== excludeId) : pool;
  const idx = Math.floor(Math.max(0, Math.min(0.99999, rng())) * filtered.length);
  return filtered[idx];
}

export function getRoleDisplayLabel(faction: FactionId, role: PortraitRole, isHostile: boolean): string {
  const prefix = isHostile
    ? faction === 'thanaric'
      ? 'IMPERIAL'
      : faction === 'xyntaria'
        ? 'FEDERATION'
        : 'VANATI'
    : role === 'gov'
      ? 'COUNCIL'
      : role === 'admin'
        ? 'LOGISTICS'
        : role === 'pilot'
          ? 'FLIGHT WING'
          : role === 'soldier'
            ? 'INFANTRY'
            : 'COMMAND';
  const roleLabel =
    role === 'gov'
      ? faction === 'thanaric'
        ? 'Imperial State'
        : faction === 'xyntaria'
          ? 'Federation Senate'
          : 'Republic Council'
      : ROLE_LABELS[role];
  return isHostile ? `HOSTILE · ${prefix} ${roleLabel.toUpperCase()}` : `COMMS · ${roleLabel.toUpperCase()}`;
}
