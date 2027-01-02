import type { UnitDef } from './types';

export type TacticalDecalId =
  | 'ftr'
  | 'bmb'
  | 'crv'
  | 'frg'
  | 'dst'
  | 'crs'
  | 'bcr'
  | 'bb'
  | 'cv'
  | 'cap'
  | 'cmd'
  | 'dn'
  | 'mon'
  | 'bst'
  | 'rcn'
  | 'flg';

export interface DecalVectorShape {
  kind: 'path';
  d: string;
  mode: 'fill' | 'stroke' | 'evenodd';
  strokeWidth?: number;
  opacity?: number;
}

export interface TacticalDecalSpec {
  id: TacticalDecalId;
  code: string;
  label: string;
  shapes: DecalVectorShape[];
}

/**
 * 16 Naval Tactical Class Decals (24x24 viewBox) faithfully matching the
 * "EREBUS SYSTEM // NAVAL TACTICAL CLASS DECALS" combat identification sheet.
 */
export const TACTICAL_DECALS: Record<TacticalDecalId, TacticalDecalSpec> = {
  ftr: {
    id: 'ftr',
    code: 'FTR',
    label: 'Starfighter',
    shapes: [
      // Central delta fuselage + swept main wings + tail stabilizers
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M12 1.8 L14.4 9.5 L20.8 14.8 L20.8 17.1 L14.3 14.4 L13.8 18.8 L16.2 21.4 L14.2 21.8 L12 19.6 L9.8 21.8 L7.8 21.4 L10.2 18.8 L9.7 14.4 L3.2 17.1 L3.2 14.8 L9.6 9.5 Z M12 5.4 L10.9 10.6 L12 12.2 L13.1 10.6 Z',
      },
      // Twin forward wing-pylon spikes
      { kind: 'path', mode: 'fill', d: 'M6.8 9.2 L7.8 12.5 L6.2 13 Z M17.2 9.2 L17.8 13 L16.2 12.5 Z' },
    ],
  },
  bmb: {
    id: 'bmb',
    code: 'BMB',
    label: 'Bomber',
    shapes: [
      // Wide swept heavy bomber flying wing with cockpit cutout
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M12 2.4 L14.5 7.4 L21.6 11.4 L21.2 14.2 L14.7 11.8 L13.7 14.8 L12 14.1 L10.3 14.8 L9.3 11.8 L2.8 14.2 L2.4 11.4 L9.5 7.4 Z M12 5.6 L10.9 8.2 L12 10.2 L13.1 8.2 Z',
      },
      // Three dropped ordnance bombs beneath the wings
      {
        kind: 'path',
        mode: 'fill',
        d: 'M7.2 15.2 L8.3 15.2 L8.5 18.4 L7.75 20.4 L7 18.4 Z M11.35 16.3 L12.65 16.3 L12.85 19.7 L12 21.8 L11.15 19.7 Z M15.7 15.2 L16.8 15.2 L17 18.4 L16.25 20.4 L15.5 18.4 Z',
      },
    ],
  },
  crv: {
    id: 'crv',
    code: 'CRV',
    label: 'Corvette',
    shapes: [
      // Sleek arrowhead dart with chevron notch + twin angled fins
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M12 2.2 L15.3 12.4 L20.4 16.6 L19.6 18.2 L14.8 16.2 L12 21.6 L9.2 16.2 L4.4 18.2 L3.6 16.6 L8.7 12.4 Z M12 8.2 L10.2 12.2 L12 11.1 L13.8 12.2 Z',
      },
    ],
  },
  frg: {
    id: 'frg',
    code: 'FRG',
    label: 'Frigate',
    shapes: [
      // Elongated diamond hull with inner 4-point star emblem & rear swept fins
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M12 2.0 L16.1 11.2 L20.1 15.4 L19.2 16.9 L15.7 15.2 L12 22.0 L8.3 15.2 L4.8 16.9 L3.9 15.4 L7.9 11.2 Z M12 5.4 L9.5 11.3 L12 17.8 L14.5 11.3 Z',
      },
      // Inner 4-point star inside cutout + twin tail stingers
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 8.4 L12.7 10.6 L14.5 11.3 L12.7 12.0 L12 14.2 L11.3 12.0 L9.5 11.3 L11.3 10.6 Z M7.5 18.2 L9.5 17.1 L9.9 19.8 L7.4 20.6 Z M16.5 18.2 L16.6 20.6 L14.1 19.8 L14.5 17.1 Z',
      },
    ],
  },
  dst: {
    id: 'dst',
    code: 'DST',
    label: 'Destroyer',
    shapes: [
      // Twin upper armored chevrons
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 2.6 L17.4 6.2 L17.4 8.5 L12 4.9 L6.6 8.5 L6.6 6.2 Z M12 6.5 L17.4 10.1 L17.4 12.4 L12 8.8 L6.6 12.4 L6.6 10.1 Z',
      },
      // Heavy downward armored wedge spearhead
      { kind: 'path', mode: 'fill', d: 'M6.6 13.7 L12 10.6 L17.4 13.7 L12 21.4 Z' },
      // Twin sharp flank lightning bolts
      {
        kind: 'path',
        mode: 'fill',
        d: 'M3.2 13.2 L5.3 15.8 L4.1 16.0 L5.8 18.8 L3.0 15.4 L4.1 15.2 Z M20.8 13.2 L19.9 15.2 L21.0 15.4 L18.2 18.8 L19.9 16.0 L18.7 15.8 Z',
      },
    ],
  },
  crs: {
    id: 'crs',
    code: 'CRS',
    label: 'Cruiser',
    shapes: [
      // Rotated square diamond frame
      { kind: 'path', mode: 'stroke', strokeWidth: 1.7, d: 'M12 2.8 L21.2 12 L12 21.2 L2.8 12 Z' },
      // Center vertical spear/arrow + base chevrons
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 5.6 L14.4 9.5 L12.8 9.5 L12.8 16.2 L11.2 16.2 L11.2 9.5 L9.6 9.5 Z M12 15.3 L15.2 17.5 L15.2 18.9 L12 16.7 L8.8 18.9 L8.8 17.5 Z',
      },
      // Side equal-bars (=)
      {
        kind: 'path',
        mode: 'fill',
        d: 'M6.3 10.6 H9.6 V11.7 H6.3 Z M6.3 12.6 H9.6 V13.7 H6.3 Z M14.4 10.6 H17.7 V11.7 H14.4 Z M14.4 12.6 H17.7 V13.7 H14.4 Z',
      },
    ],
  },
  bcr: {
    id: 'bcr',
    code: 'BCR',
    label: 'Battlecruiser',
    shapes: [
      // Shield frame behind crossed spears
      { kind: 'path', mode: 'stroke', strokeWidth: 1.4, d: 'M6.6 6.8 H17.4 V13.2 C17.4 16.7 12 19.6 12 19.6 C12 19.6 6.6 16.7 6.6 13.2 Z' },
      // Crossed twin lances
      {
        kind: 'path',
        mode: 'fill',
        d: 'M5.2 18.2 L16.4 6.2 L18.5 4.2 L17.3 7.5 L6.4 19.3 Z M18.8 18.2 L7.6 6.2 L5.5 4.2 L6.7 7.5 L17.6 19.3 Z',
      },
      // Lower triple chevrons
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 13.9 L14.4 15.6 L14.4 16.8 L12 15.1 L9.6 16.8 L9.6 15.6 Z M12 16.4 L14.2 18.0 L14.2 19.1 L12 17.6 L9.8 19.1 L9.8 18.0 Z',
      },
    ],
  },
  bb: {
    id: 'bb',
    code: 'BB',
    label: 'Battleship',
    shapes: [
      // Heavy flat-top outer shield frame
      { kind: 'path', mode: 'stroke', strokeWidth: 1.8, d: 'M5.0 4.2 H19.0 V13.4 C19.0 17.5 12 20.6 12 20.6 C12 20.6 5.0 17.5 5.0 13.4 Z' },
      // Inner armored chevrons
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 6.6 L16.8 9.8 L16.8 12.2 L12 9.0 L7.2 12.2 L7.2 9.8 Z M12 11.4 L16.8 14.6 L16.8 16.9 L12 13.8 L7.2 16.9 L7.2 14.6 Z M12 15.8 L14.6 17.5 L12 19.0 L9.4 17.5 Z',
      },
    ],
  },
  cv: {
    id: 'cv',
    code: 'CV',
    label: 'Carrier',
    shapes: [
      // Swept side wings
      { kind: 'path', mode: 'fill', d: 'M6.6 11.4 L2.2 14.8 L2.2 17.0 L6.0 15.6 Z M17.4 11.4 L21.8 14.8 L21.8 17.0 L18.0 15.6 Z' },
      // Angled trapezoid flight deck hull outline
      { kind: 'path', mode: 'stroke', strokeWidth: 1.7, d: 'M8.5 5.2 H15.5 L18.2 18.6 H5.8 Z' },
      // Diagonal launch arrow + deck dashes
      {
        kind: 'path',
        mode: 'fill',
        d: 'M11.4 6.6 H12.6 V8.6 H11.4 Z M8.1 17.2 L13.8 10.6 L12.3 10.4 L15.9 9.0 L15.2 12.7 L14.5 11.4 L9.2 17.8 Z',
      },
    ],
  },
  cap: {
    id: 'cap',
    code: 'CAP',
    label: 'Capital',
    shapes: [
      // 3 top stars
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 2.2 L12.5 3.6 L14.0 3.6 L12.8 4.4 L13.2 5.8 L12 4.9 L10.8 5.8 L11.2 4.4 L10.0 3.6 L11.5 3.6 Z M7.7 4.2 L8.1 5.2 L9.2 5.2 L8.3 5.8 L8.6 6.8 L7.7 6.2 L6.8 6.8 L7.1 5.8 L6.2 5.2 L7.3 5.2 Z M16.3 4.2 L16.7 5.2 L17.8 5.2 L16.9 5.8 L17.2 6.8 L16.3 6.2 L15.4 6.8 L15.7 5.8 L14.8 5.2 L15.9 5.2 Z',
      },
      // Winged diamond emblem
      {
        kind: 'path',
        mode: 'fill',
        d: 'M2.2 8.2 L8.4 10.8 L7.2 14.8 L3.6 12.6 Z M21.8 8.2 L20.4 12.6 L16.8 14.8 L15.6 10.8 Z M12 7.5 L16.3 12.8 L12 21.2 L7.7 12.8 Z',
      },
      // Bright inner core cutout lines via dark stroke/overlay look -> instead use evenodd star inside diamond!
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M12 8.8 L15.2 12.8 L12 19.2 L8.8 12.8 Z M12 10.2 L12.6 12.1 L14.4 12.8 L12.6 13.5 L12 15.6 L11.4 13.5 L9.6 12.8 L11.4 12.1 Z',
        opacity: 0.35,
      },
    ],
  },
  cmd: {
    id: 'cmd',
    code: 'CMD',
    label: 'Command Ship',
    shapes: [
      // Outer compass ring
      { kind: 'path', mode: 'stroke', strokeWidth: 1.5, d: 'M12 5.8 A6.2 6.2 0 1 1 11.99 5.8 Z' },
      // Compass cardinal & diagonal spokes + side command wings
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 2.0 L13.1 6.0 H10.9 Z M12 22.0 L13.1 18.0 H10.9 Z M2.0 10.0 L7.2 10.8 L6.8 13.4 L2.6 12.8 Z M22.0 10.0 L21.4 12.8 L17.2 13.4 L16.8 10.8 Z M5.5 5.5 L8.6 7.8 L7.8 8.6 Z M18.5 5.5 L16.2 8.6 L15.4 7.8 Z M5.5 18.5 L7.8 15.4 L8.6 16.2 Z M18.5 18.5 L15.4 16.2 L16.2 15.4 Z',
      },
      // Center 5-point command star
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 8.6 L12.9 11.0 L15.4 11.0 L13.4 12.5 L14.1 15.0 L12 13.5 L9.9 15.0 L10.6 12.5 L8.6 11.0 L11.1 11.0 Z',
      },
    ],
  },
  dn: {
    id: 'dn',
    code: 'DN',
    label: 'Dreadnought',
    shapes: [
      // Hexagonal armored perimeter
      { kind: 'path', mode: 'stroke', strokeWidth: 1.7, d: 'M12 2.8 L19.6 7.1 V16.4 L12 20.8 L4.4 16.4 V7.1 Z' },
      // Towering armored spire & flanking shoulders
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 5.0 L14.1 9.0 V15.4 H9.9 V9.0 Z M6.7 10.0 L9.0 8.5 V15.2 H6.7 Z M17.3 10.0 V15.2 H15.0 V8.5 Z M7.0 16.2 L12 18.7 L17.0 16.2 L17.0 17.5 L12 20.0 L7.0 17.5 Z',
      },
    ],
  },
  mon: {
    id: 'mon',
    code: 'MON',
    label: 'Monitor / Siege',
    shapes: [
      // Wide siege tripod/gantry frame
      {
        kind: 'path',
        mode: 'fill',
        d: 'M2.8 19.6 L5.6 12.6 H8.4 L9.0 14.3 H6.8 L5.3 18.0 H9.4 V19.6 Z M21.2 19.6 H14.6 V18.0 H18.7 L17.2 14.3 H15.0 L15.6 12.6 H18.4 Z',
      },
      // Vertical siege shell & circular breech
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M12 3.2 L13.8 9.2 V14.6 C14.5 15.2 14.8 16.2 14.4 17.2 L13.4 18.6 H10.6 L9.6 17.2 C9.2 16.2 9.5 15.2 10.2 14.6 V9.2 Z M12 14.4 A1.7 1.7 0 1 0 12 17.8 A1.7 1.7 0 1 0 12 14.4 Z',
      },
    ],
  },
  bst: {
    id: 'bst',
    code: 'BST',
    label: 'Bastion / Station',
    shapes: [
      // 8-cogged orbital fortress gear ring
      {
        kind: 'path',
        mode: 'evenodd',
        d: 'M10.4 2.4 H13.6 L14.0 4.6 C14.8 4.8 15.5 5.1 16.1 5.5 L17.9 4.2 L20.1 6.4 L18.8 8.2 C19.2 8.8 19.5 9.5 19.7 10.3 L21.9 10.7 V13.9 L19.7 14.3 C19.5 15.1 19.2 15.8 18.8 16.4 L20.1 18.2 L17.9 20.4 L16.1 19.1 C15.5 19.5 14.8 19.8 14.0 20.0 L13.6 22.2 H10.4 L10.0 20.0 C9.2 19.8 8.5 19.5 7.9 19.1 L6.1 20.4 L3.9 18.2 L5.2 16.4 C4.8 15.8 4.5 15.1 4.3 14.3 L2.1 13.9 V10.7 L4.3 10.3 C4.5 9.5 4.8 8.8 5.2 8.2 L3.9 6.4 L6.1 4.2 L7.9 5.5 C8.5 5.1 9.2 4.8 10.0 4.6 Z M12 7.5 A4.8 4.8 0 1 0 12 17.1 A4.8 4.8 0 1 0 12 7.5 Z',
      },
      // Center reticle dot
      { kind: 'path', mode: 'fill', d: 'M12 10.4 A1.9 1.9 0 1 1 11.99 10.4 Z' },
    ],
  },
  rcn: {
    id: 'rcn',
    code: 'RCN',
    label: 'Recon / Scout',
    shapes: [
      // Outer radar circle + diagonal sweep needle top-right
      { kind: 'path', mode: 'stroke', strokeWidth: 1.4, d: 'M12 5.4 A6.6 6.6 0 1 1 11.99 5.4 Z' },
      // Winged sensor eye + sweep triangle + speed streaks
      {
        kind: 'path',
        mode: 'fill',
        d: 'M2.8 8.8 L8.6 10.8 L8.2 13.6 L3.6 12.2 Z M21.2 8.8 L20.4 12.2 L15.8 13.6 L15.4 10.8 Z M12 8.8 A3.2 3.2 0 1 1 11.99 8.8 Z M14.2 9.4 L18.6 4.4 L16.2 10.4 Z M5.0 18.8 L8.8 15.2 L9.5 16.0 L5.8 19.6 Z M7.5 20.4 L10.4 17.5 L11.0 18.2 L8.2 21.0 Z',
      },
    ],
  },
  flg: {
    id: 'flg',
    code: 'FLG',
    label: 'Flagship',
    shapes: [
      // Shield crest + 3 stars on top + double chevron inside
      { kind: 'path', mode: 'stroke', strokeWidth: 1.5, d: 'M7.5 6.8 H16.5 V12.5 C16.5 15.8 12 18.2 12 18.2 C12 18.2 7.5 15.8 7.5 12.5 Z' },
      {
        kind: 'path',
        mode: 'fill',
        d: 'M12 8.2 L12.5 9.4 L13.8 9.4 L12.8 10.1 L13.1 11.4 L12 10.6 L10.9 11.4 L11.2 10.1 L10.2 9.4 L11.5 9.4 Z M9.2 9.8 L9.6 10.6 L10.5 10.6 L9.8 11.1 L10.0 12.0 L9.2 11.5 L8.4 12.0 L8.6 11.1 L7.9 10.6 L8.8 10.6 Z M14.8 9.8 L15.2 10.6 L16.1 10.6 L15.4 11.1 L15.6 12.0 L14.8 11.5 L14.0 12.0 L14.2 11.1 L13.5 10.6 L14.4 10.6 Z M12 12.2 L15.1 14.2 L15.1 15.7 L12 13.7 L8.9 15.7 L8.9 14.2 Z',
      },
      // Laurel wreaths framing left and right
      {
        kind: 'path',
        mode: 'stroke',
        strokeWidth: 1.6,
        d: 'M6.2 7.4 C3.4 9.8 3.2 15.6 6.8 18.8 C8.5 20.1 10.5 20.7 11.5 20.8 M17.8 7.4 C20.6 9.8 20.8 15.6 17.2 18.8 C15.5 20.1 13.5 20.7 12.5 20.8',
      },
      {
        kind: 'path',
        mode: 'fill',
        d: 'M4.0 10.2 L5.4 11.2 L4.2 12.2 Z M3.6 13.2 L5.1 14.0 L4.1 15.2 Z M4.9 16.2 L6.5 16.7 L5.7 18.0 Z M20.0 10.2 L19.8 12.2 L18.6 11.2 Z M20.4 13.2 L19.9 15.2 L18.9 14.0 Z M19.1 16.2 L18.3 18.0 L17.5 16.7 Z',
      },
    ],
  },
};

const FLAGSHIP_IDS = new Set([
  'voran',
  'meridian',
  'flux_leviathan',
  'drn_30_monolith',
  'kel_oss',
]);

const DREADNOUGHT_IDS = new Set([
  'imperator',
  'skaar',
  'nexus_sovereign',
  'drn_27_swarm',
  'drn_29_colossus',
  'gor_maw',
  'mal_oss',
  'vex_vec',
]);

const CARRIER_IDS = new Set([
  'aurelius',
  'revered',
  'astra',
  'zephyr',
  'zanshin_carrier',
  'tarkan',
  'resolute',
  'swarm_hive',
  'car_28_forge',
  'alpha',
  'gor_trax',
  'thrax_vec',
]);

const MONITOR_SIEGE_IDS = new Set([
  'monolith_siege',
  'thorax',
  'bcr_26_foundry',
  'dst_15_blast',
  'crs_19_siege',
  'frg_07_bombard',
]);

const RECON_IDS = new Set([
  'ghost',
  'watcher',
  'lancer',
  'hornet',
  'frg_08_hunter',
  'relay_monitor',
]);

const BATTLECRUISER_IDS = new Set([
  'xeraphen',
  'halcyon',
  'gorath',
  'krell',
  'orion',
  'altair',
  'spire_dreadnought',
  'citadel_behemoth',
  'defiler',
  'vanguard',
  'bcr_21_canoneer',
  'bcr_22_furnace',
  'bcr_23_sniper',
  'bcr_24_blaster',
  'bcr_25_launcher',
  'vor_oss',
  'kel_rax',
  'sil_rax',
]);

const BATTLESHIP_IDS = new Set([
  'zanshin',
  'sovereign',
]);

const DESTROYER_IDS = new Set([
  'victrix',
  'yongsa',
  'atlas',
  'mars',
  'dst_11_barrage',
  'dst_12_hammer',
  'dst_13_slagger',
  'dst_14_railgun',
]);

export function resolveUnitTacticalDecal(
  unit: Pick<UnitDef, 'id' | 'shipClass' | 'role' | 'name' | 'isCommandShip'>
): TacticalDecalId {
  if (unit.isCommandShip || unit.id.endsWith('_command_ship')) return 'cmd';
  if (unit.shipClass === 'base' || unit.shipClass === 'structure') return 'bst';
  if (unit.shipClass === 'bomber') return 'bmb';
  if (unit.shipClass === 'fighter' || unit.shipClass === 'interceptor') return 'ftr';

  if (FLAGSHIP_IDS.has(unit.id)) return 'flg';
  if (DREADNOUGHT_IDS.has(unit.id)) return 'dn';
  if (CARRIER_IDS.has(unit.id)) return 'cv';
  if (MONITOR_SIEGE_IDS.has(unit.id)) return 'mon';
  if (RECON_IDS.has(unit.id)) return 'rcn';
  if (BATTLECRUISER_IDS.has(unit.id)) return 'bcr';
  if (BATTLESHIP_IDS.has(unit.id)) return 'bb';
  if (DESTROYER_IDS.has(unit.id)) return 'dst';

  const roleLower = unit.role.toLowerCase();
  const nameLower = unit.name.toLowerCase();
  if (roleLower.includes('recon') || roleLower.includes('scout')) return 'rcn';
  if (roleLower.includes('siege') || nameLower.includes('siege') || nameLower.includes('monitor')) return 'mon';
  if (nameLower.includes('dreadnought')) return 'dn';
  if (nameLower.includes('carrier')) return 'cv';
  if (nameLower.includes('battlecruiser')) return 'bcr';
  if (nameLower.includes('battleship')) return 'bb';
  if (nameLower.includes('destroyer')) return 'dst';

  if (unit.shipClass === 'capital') return 'cap';
  if (unit.shipClass === 'cruiser') return 'crs';
  if (unit.shipClass === 'frigate') return 'frg';
  if (unit.shipClass === 'corvette') return 'crv';
  return 'cap';
}
