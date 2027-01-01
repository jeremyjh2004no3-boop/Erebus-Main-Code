import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { FactionId, SectorDef } from '../data/types';
import { FACTION_IDS } from '../data/factions';
import { GALAXY_SECTORS } from '../data/galaxy';
import { UNITS } from '../data/units';
import { buildShipModel, type BuiltShipModel } from './shipModels';
import { getSectorArchetype } from './GalaxyMap3D';
import type { PlanetArchetype } from './proceduralTextures';

interface FleetSlot {
  unitId: string;
  targetLength: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  arrivalDelay: number;
  bobPhase: number;
  bobAmp: number;
}

// Engine trail & thruster palette per faction
const FACTION_THRUST_COLORS: Record<FactionId, { core: number; tail: number }> = {
  thanaric: { core: 0xffd088, tail: 0xe64a2e },
  xyntaria: { core: 0xc2ffe6, tail: 0x10d48a },
  vanati: { core: 0xe2f4ff, tail: 0x38bdf8 },
  dronos: { core: 0xffedd5, tail: 0xf97316 },
  kurax: { core: 0xf3e8ff, tail: 0xa855f7 },
};

// Expansive 30-ship armada rosters per faction using real 3D hull builders
const MENU_FLEET_ROSTERS: Record<FactionId, FleetSlot[]> = {
  thanaric: [
    // Capital spearhead
    { unitId: 'imperator', targetLength: 6.4, offsetX: 0.0, offsetY: 0.3, offsetZ: 0.0, arrivalDelay: 0.0, bobPhase: 0.2, bobAmp: 0.1 },
    { unitId: 'aurelius', targetLength: 5.5, offsetX: 5.2, offsetY: 2.2, offsetZ: -5.4, arrivalDelay: 0.28, bobPhase: 1.1, bobAmp: 0.12 },
    { unitId: 'xeraphen', targetLength: 5.2, offsetX: 6.6, offsetY: -2.0, offsetZ: 5.0, arrivalDelay: 0.42, bobPhase: 2.0, bobAmp: 0.11 },
    { unitId: 'imperator', targetLength: 5.0, offsetX: 11.4, offsetY: 0.9, offsetZ: -10.8, arrivalDelay: 0.65, bobPhase: 2.9, bobAmp: 0.1 },
    // Cruiser line
    { unitId: 'mars', targetLength: 3.9, offsetX: -4.2, offsetY: -1.1, offsetZ: -3.8, arrivalDelay: 0.15, bobPhase: 2.8, bobAmp: 0.14 },
    { unitId: 'legatus', targetLength: 3.9, offsetX: 2.1, offsetY: 3.1, offsetZ: 4.5, arrivalDelay: 0.5, bobPhase: 3.5, bobAmp: 0.13 },
    { unitId: 'praetor', targetLength: 3.7, offsetX: 9.8, offsetY: 0.4, offsetZ: -2.4, arrivalDelay: 0.72, bobPhase: 4.1, bobAmp: 0.12 },
    { unitId: 'mars', targetLength: 3.6, offsetX: 1.2, offsetY: -3.6, offsetZ: -7.2, arrivalDelay: 0.36, bobPhase: 0.5, bobAmp: 0.14 },
    { unitId: 'legatus', targetLength: 3.6, offsetX: 12.6, offsetY: 3.8, offsetZ: 3.2, arrivalDelay: 0.85, bobPhase: 1.7, bobAmp: 0.13 },
    { unitId: 'praetor', targetLength: 3.4, offsetX: 14.5, offsetY: -2.8, offsetZ: 8.2, arrivalDelay: 0.95, bobPhase: 4.9, bobAmp: 0.12 },
    // Frigate screen
    { unitId: 'vindicator', targetLength: 2.6, offsetX: -6.8, offsetY: 1.4, offsetZ: 2.4, arrivalDelay: 0.12, bobPhase: 0.7, bobAmp: 0.18 },
    { unitId: 'lancer', targetLength: 2.5, offsetX: -2.6, offsetY: -2.6, offsetZ: 3.6, arrivalDelay: 0.34, bobPhase: 1.9, bobAmp: 0.18 },
    { unitId: 'vindicator', targetLength: 2.5, offsetX: 8.6, offsetY: -2.6, offsetZ: -6.4, arrivalDelay: 0.82, bobPhase: 2.4, bobAmp: 0.17 },
    { unitId: 'lancer', targetLength: 2.4, offsetX: -1.4, offsetY: 4.2, offsetZ: -2.2, arrivalDelay: 0.25, bobPhase: 3.9, bobAmp: 0.18 },
    { unitId: 'vindicator', targetLength: 2.4, offsetX: 4.8, offsetY: -4.2, offsetZ: 2.0, arrivalDelay: 0.58, bobPhase: 5.1, bobAmp: 0.17 },
    { unitId: 'lancer', targetLength: 2.3, offsetX: 10.6, offsetY: 4.9, offsetZ: -4.4, arrivalDelay: 0.76, bobPhase: 0.3, bobAmp: 0.17 },
    { unitId: 'vindicator', targetLength: 2.3, offsetX: 7.4, offsetY: 1.1, offsetZ: 9.2, arrivalDelay: 0.62, bobPhase: 1.4, bobAmp: 0.17 },
    { unitId: 'lancer', targetLength: 2.2, offsetX: 16.0, offsetY: 0.2, offsetZ: -1.2, arrivalDelay: 1.02, bobPhase: 2.7, bobAmp: 0.18 },
    // Corvette & escort swarm
    { unitId: 'sentinel', targetLength: 1.8, offsetX: -8.6, offsetY: 0.3, offsetZ: -2.0, arrivalDelay: 0.08, bobPhase: 3.1, bobAmp: 0.22 },
    { unitId: 'stalker', targetLength: 1.75, offsetX: -5.4, offsetY: 3.1, offsetZ: -1.0, arrivalDelay: 0.22, bobPhase: 4.6, bobAmp: 0.21 },
    { unitId: 'sentinel', targetLength: 1.7, offsetX: -9.4, offsetY: -2.2, offsetZ: 4.0, arrivalDelay: 0.18, bobPhase: 5.6, bobAmp: 0.22 },
    { unitId: 'stalker', targetLength: 1.7, offsetX: -3.2, offsetY: 1.9, offsetZ: 6.4, arrivalDelay: 0.44, bobPhase: 1.0, bobAmp: 0.2 },
    { unitId: 'sentinel', targetLength: 1.65, offsetX: 3.8, offsetY: -3.1, offsetZ: 1.4, arrivalDelay: 0.56, bobPhase: 5.2, bobAmp: 0.22 },
    { unitId: 'stalker', targetLength: 1.65, offsetX: 13.4, offsetY: 2.2, offsetZ: 3.4, arrivalDelay: 0.9, bobPhase: 0.9, bobAmp: 0.21 },
    { unitId: 'sentinel', targetLength: 1.6, offsetX: 1.0, offsetY: -0.9, offsetZ: 7.4, arrivalDelay: 0.48, bobPhase: 2.2, bobAmp: 0.19 },
    { unitId: 'stalker', targetLength: 1.6, offsetX: -6.2, offsetY: 4.5, offsetZ: -5.6, arrivalDelay: 0.3, bobPhase: 3.4, bobAmp: 0.21 },
    { unitId: 'sentinel', targetLength: 1.55, offsetX: 6.0, offsetY: 5.1, offsetZ: 1.8, arrivalDelay: 0.68, bobPhase: 4.2, bobAmp: 0.2 },
    { unitId: 'stalker', targetLength: 1.55, offsetX: 11.2, offsetY: -4.4, offsetZ: -3.6, arrivalDelay: 0.88, bobPhase: 5.8, bobAmp: 0.2 },
    { unitId: 'sentinel', targetLength: 1.5, offsetX: -4.6, offsetY: -4.5, offsetZ: -6.4, arrivalDelay: 0.32, bobPhase: 1.8, bobAmp: 0.21 },
    { unitId: 'stalker', targetLength: 1.5, offsetX: 16.8, offsetY: -1.6, offsetZ: 4.8, arrivalDelay: 1.08, bobPhase: 2.6, bobAmp: 0.2 },
  ],
  xyntaria: [
    { unitId: 'sovereign', targetLength: 6.4, offsetX: 0.0, offsetY: 0.3, offsetZ: 0.0, arrivalDelay: 0.0, bobPhase: 0.4, bobAmp: 0.1 },
    { unitId: 'resolute', targetLength: 5.4, offsetX: 5.4, offsetY: 2.2, offsetZ: -5.2, arrivalDelay: 0.28, bobPhase: 1.3, bobAmp: 0.12 },
    { unitId: 'vanguard', targetLength: 5.1, offsetX: 6.4, offsetY: -1.9, offsetZ: 5.1, arrivalDelay: 0.42, bobPhase: 2.1, bobAmp: 0.11 },
    { unitId: 'sovereign', targetLength: 4.9, offsetX: 11.6, offsetY: 1.0, offsetZ: -10.4, arrivalDelay: 0.66, bobPhase: 3.1, bobAmp: 0.1 },
    { unitId: 'concord', targetLength: 3.9, offsetX: -4.0, offsetY: -1.2, offsetZ: -3.9, arrivalDelay: 0.15, bobPhase: 3.0, bobAmp: 0.14 },
    { unitId: 'tempest', targetLength: 3.8, offsetX: 2.4, offsetY: 3.0, offsetZ: 4.4, arrivalDelay: 0.5, bobPhase: 3.8, bobAmp: 0.13 },
    { unitId: 'atlas', targetLength: 3.7, offsetX: 9.8, offsetY: 0.5, offsetZ: -2.2, arrivalDelay: 0.72, bobPhase: 4.4, bobAmp: 0.12 },
    { unitId: 'concord', targetLength: 3.6, offsetX: 1.4, offsetY: -3.5, offsetZ: -7.0, arrivalDelay: 0.36, bobPhase: 0.6, bobAmp: 0.14 },
    { unitId: 'tempest', targetLength: 3.5, offsetX: 12.6, offsetY: 3.6, offsetZ: 3.4, arrivalDelay: 0.85, bobPhase: 1.8, bobAmp: 0.13 },
    { unitId: 'atlas', targetLength: 3.4, offsetX: 14.4, offsetY: -2.7, offsetZ: 8.0, arrivalDelay: 0.95, bobPhase: 4.8, bobAmp: 0.12 },
    { unitId: 'watcher', targetLength: 2.6, offsetX: -6.9, offsetY: 1.4, offsetZ: 2.4, arrivalDelay: 0.12, bobPhase: 0.8, bobAmp: 0.18 },
    { unitId: 'concrete', targetLength: 2.6, offsetX: -2.4, offsetY: -2.7, offsetZ: 3.6, arrivalDelay: 0.34, bobPhase: 1.7, bobAmp: 0.18 },
    { unitId: 'watcher', targetLength: 2.5, offsetX: 8.8, offsetY: -2.5, offsetZ: -6.2, arrivalDelay: 0.82, bobPhase: 2.6, bobAmp: 0.17 },
    { unitId: 'concrete', targetLength: 2.4, offsetX: -1.4, offsetY: 4.1, offsetZ: -2.1, arrivalDelay: 0.25, bobPhase: 4.0, bobAmp: 0.18 },
    { unitId: 'watcher', targetLength: 2.4, offsetX: 4.6, offsetY: -4.1, offsetZ: 2.0, arrivalDelay: 0.58, bobPhase: 5.2, bobAmp: 0.17 },
    { unitId: 'concrete', targetLength: 2.3, offsetX: 10.4, offsetY: 4.8, offsetZ: -4.2, arrivalDelay: 0.76, bobPhase: 0.4, bobAmp: 0.17 },
    { unitId: 'watcher', targetLength: 2.3, offsetX: 7.4, offsetY: 1.1, offsetZ: 9.0, arrivalDelay: 0.62, bobPhase: 1.5, bobAmp: 0.17 },
    { unitId: 'concrete', targetLength: 2.2, offsetX: 15.8, offsetY: 0.2, offsetZ: -1.2, arrivalDelay: 1.02, bobPhase: 2.8, bobAmp: 0.18 },
    { unitId: 'swift', targetLength: 1.8, offsetX: -8.6, offsetY: 0.2, offsetZ: -2.1, arrivalDelay: 0.08, bobPhase: 3.3, bobAmp: 0.22 },
    { unitId: 'sentry', targetLength: 1.75, offsetX: -5.2, offsetY: 3.1, offsetZ: -1.0, arrivalDelay: 0.22, bobPhase: 4.8, bobAmp: 0.21 },
    { unitId: 'swift', targetLength: 1.7, offsetX: -9.4, offsetY: -2.1, offsetZ: 3.8, arrivalDelay: 0.18, bobPhase: 5.4, bobAmp: 0.22 },
    { unitId: 'sentry', targetLength: 1.7, offsetX: -3.2, offsetY: 1.9, offsetZ: 6.2, arrivalDelay: 0.44, bobPhase: 1.1, bobAmp: 0.2 },
    { unitId: 'swift', targetLength: 1.65, offsetX: 3.9, offsetY: -3.1, offsetZ: 1.5, arrivalDelay: 0.56, bobPhase: 5.3, bobAmp: 0.22 },
    { unitId: 'sentry', targetLength: 1.65, offsetX: 13.4, offsetY: 2.2, offsetZ: 3.4, arrivalDelay: 0.9, bobPhase: 1.0, bobAmp: 0.21 },
    { unitId: 'swift', targetLength: 1.6, offsetX: 1.2, offsetY: -0.9, offsetZ: 7.4, arrivalDelay: 0.48, bobPhase: 2.4, bobAmp: 0.19 },
    { unitId: 'sentry', targetLength: 1.6, offsetX: -6.2, offsetY: 4.4, offsetZ: -5.5, arrivalDelay: 0.3, bobPhase: 3.5, bobAmp: 0.21 },
    { unitId: 'swift', targetLength: 1.55, offsetX: 6.1, offsetY: 5.0, offsetZ: 1.8, arrivalDelay: 0.68, bobPhase: 4.3, bobAmp: 0.2 },
    { unitId: 'sentry', targetLength: 1.55, offsetX: 11.2, offsetY: -4.4, offsetZ: -3.6, arrivalDelay: 0.88, bobPhase: 5.7, bobAmp: 0.2 },
    { unitId: 'swift', targetLength: 1.5, offsetX: -4.5, offsetY: -4.4, offsetZ: -6.2, arrivalDelay: 0.32, bobPhase: 1.9, bobAmp: 0.21 },
    { unitId: 'sentry', targetLength: 1.5, offsetX: 16.6, offsetY: -1.6, offsetZ: 4.8, arrivalDelay: 1.08, bobPhase: 2.7, bobAmp: 0.2 },
  ],
  vanati: [
    { unitId: 'alpha', targetLength: 6.5, offsetX: 0.0, offsetY: 0.3, offsetZ: 0.0, arrivalDelay: 0.0, bobPhase: 0.3, bobAmp: 0.1 },
    { unitId: 'zanshin', targetLength: 5.4, offsetX: 5.2, offsetY: 2.2, offsetZ: -5.3, arrivalDelay: 0.28, bobPhase: 1.2, bobAmp: 0.12 },
    { unitId: 'revered', targetLength: 5.2, offsetX: 6.6, offsetY: -1.8, offsetZ: 5.1, arrivalDelay: 0.42, bobPhase: 2.2, bobAmp: 0.11 },
    { unitId: 'alpha', targetLength: 5.0, offsetX: 11.5, offsetY: 0.9, offsetZ: -10.6, arrivalDelay: 0.66, bobPhase: 3.0, bobAmp: 0.1 },
    { unitId: 'defiler', targetLength: 3.9, offsetX: -4.2, offsetY: -1.2, offsetZ: -3.9, arrivalDelay: 0.15, bobPhase: 2.9, bobAmp: 0.14 },
    { unitId: 'falk', targetLength: 3.8, offsetX: 2.2, offsetY: 3.0, offsetZ: 4.5, arrivalDelay: 0.5, bobPhase: 3.6, bobAmp: 0.13 },
    { unitId: 'yongsa', targetLength: 3.8, offsetX: 9.8, offsetY: 0.5, offsetZ: -2.4, arrivalDelay: 0.72, bobPhase: 4.2, bobAmp: 0.12 },
    { unitId: 'defiler', targetLength: 3.6, offsetX: 1.3, offsetY: -3.6, offsetZ: -7.1, arrivalDelay: 0.36, bobPhase: 0.5, bobAmp: 0.14 },
    { unitId: 'falk', targetLength: 3.5, offsetX: 12.6, offsetY: 3.7, offsetZ: 3.3, arrivalDelay: 0.85, bobPhase: 1.7, bobAmp: 0.13 },
    { unitId: 'yongsa', targetLength: 3.4, offsetX: 14.5, offsetY: -2.8, offsetZ: 8.1, arrivalDelay: 0.95, bobPhase: 4.8, bobAmp: 0.12 },
    { unitId: 'striker', targetLength: 2.6, offsetX: -6.8, offsetY: 1.4, offsetZ: 2.3, arrivalDelay: 0.12, bobPhase: 0.7, bobAmp: 0.18 },
    { unitId: 'ghost', targetLength: 2.5, offsetX: -2.5, offsetY: -2.7, offsetZ: 3.5, arrivalDelay: 0.34, bobPhase: 1.8, bobAmp: 0.18 },
    { unitId: 'striker', targetLength: 2.5, offsetX: 8.7, offsetY: -2.4, offsetZ: -6.4, arrivalDelay: 0.82, bobPhase: 2.5, bobAmp: 0.17 },
    { unitId: 'ghost', targetLength: 2.4, offsetX: -1.4, offsetY: 4.1, offsetZ: -2.2, arrivalDelay: 0.25, bobPhase: 4.0, bobAmp: 0.18 },
    { unitId: 'striker', targetLength: 2.4, offsetX: 4.7, offsetY: -4.1, offsetZ: 2.0, arrivalDelay: 0.58, bobPhase: 5.1, bobAmp: 0.17 },
    { unitId: 'ghost', targetLength: 2.3, offsetX: 10.5, offsetY: 4.9, offsetZ: -4.2, arrivalDelay: 0.76, bobPhase: 0.3, bobAmp: 0.17 },
    { unitId: 'striker', targetLength: 2.3, offsetX: 7.4, offsetY: 1.1, offsetZ: 9.0, arrivalDelay: 0.62, bobPhase: 1.4, bobAmp: 0.17 },
    { unitId: 'ghost', targetLength: 2.2, offsetX: 15.8, offsetY: 0.2, offsetZ: -1.2, arrivalDelay: 1.02, bobPhase: 2.8, bobAmp: 0.18 },
    { unitId: 'wasp', targetLength: 1.8, offsetX: -8.6, offsetY: 0.2, offsetZ: -2.1, arrivalDelay: 0.08, bobPhase: 3.2, bobAmp: 0.22 },
    { unitId: 'hornet', targetLength: 1.75, offsetX: -5.4, offsetY: 3.1, offsetZ: -1.0, arrivalDelay: 0.22, bobPhase: 4.7, bobAmp: 0.21 },
    { unitId: 'wasp', targetLength: 1.7, offsetX: -9.4, offsetY: -2.1, offsetZ: 3.9, arrivalDelay: 0.18, bobPhase: 5.5, bobAmp: 0.22 },
    { unitId: 'hornet', targetLength: 1.7, offsetX: -3.2, offsetY: 1.9, offsetZ: 6.3, arrivalDelay: 0.44, bobPhase: 1.0, bobAmp: 0.2 },
    { unitId: 'wasp', targetLength: 1.65, offsetX: 4.0, offsetY: -3.1, offsetZ: 1.6, arrivalDelay: 0.56, bobPhase: 5.1, bobAmp: 0.22 },
    { unitId: 'hornet', targetLength: 1.65, offsetX: 13.4, offsetY: 2.2, offsetZ: 3.3, arrivalDelay: 0.9, bobPhase: 1.0, bobAmp: 0.21 },
    { unitId: 'wasp', targetLength: 1.6, offsetX: 1.2, offsetY: -0.9, offsetZ: 7.4, arrivalDelay: 0.48, bobPhase: 2.3, bobAmp: 0.19 },
    { unitId: 'hornet', targetLength: 1.6, offsetX: -6.2, offsetY: 4.4, offsetZ: -5.5, arrivalDelay: 0.3, bobPhase: 3.5, bobAmp: 0.21 },
    { unitId: 'wasp', targetLength: 1.55, offsetX: 6.0, offsetY: 5.0, offsetZ: 1.8, arrivalDelay: 0.68, bobPhase: 4.3, bobAmp: 0.2 },
    { unitId: 'hornet', targetLength: 1.55, offsetX: 11.2, offsetY: -4.4, offsetZ: -3.6, arrivalDelay: 0.88, bobPhase: 5.7, bobAmp: 0.2 },
    { unitId: 'wasp', targetLength: 1.5, offsetX: -4.6, offsetY: -4.4, offsetZ: -6.2, arrivalDelay: 0.32, bobPhase: 1.9, bobAmp: 0.21 },
    { unitId: 'hornet', targetLength: 1.5, offsetX: 16.6, offsetY: -1.6, offsetZ: 4.8, arrivalDelay: 1.08, bobPhase: 2.7, bobAmp: 0.2 },
  ],
  dronos: [
    { unitId: 'drn_29_colossus', targetLength: 6.4, offsetX: 0.0, offsetY: 0.3, offsetZ: 0.0, arrivalDelay: 0.0, bobPhase: 0.25, bobAmp: 0.1 },
    { unitId: 'drn_30_monolith', targetLength: 5.5, offsetX: 5.4, offsetY: 2.2, offsetZ: -5.2, arrivalDelay: 0.28, bobPhase: 1.15, bobAmp: 0.12 },
    { unitId: 'drn_27_swarm', targetLength: 5.1, offsetX: 6.6, offsetY: -1.9, offsetZ: 5.0, arrivalDelay: 0.42, bobPhase: 2.05, bobAmp: 0.11 },
    { unitId: 'drn_29_colossus', targetLength: 4.9, offsetX: 11.6, offsetY: 1.0, offsetZ: -10.5, arrivalDelay: 0.66, bobPhase: 2.95, bobAmp: 0.1 },
    { unitId: 'crs_16_broadside', targetLength: 3.9, offsetX: -4.2, offsetY: -1.2, offsetZ: -3.9, arrivalDelay: 0.15, bobPhase: 2.85, bobAmp: 0.14 },
    { unitId: 'crs_19_siege', targetLength: 3.8, offsetX: 2.4, offsetY: 3.0, offsetZ: 4.5, arrivalDelay: 0.5, bobPhase: 3.55, bobAmp: 0.13 },
    { unitId: 'dst_14_railgun', targetLength: 3.6, offsetX: 9.8, offsetY: 0.5, offsetZ: -2.4, arrivalDelay: 0.72, bobPhase: 4.15, bobAmp: 0.12 },
    { unitId: 'crs_16_broadside', targetLength: 3.6, offsetX: 1.3, offsetY: -3.6, offsetZ: -7.0, arrivalDelay: 0.36, bobPhase: 0.55, bobAmp: 0.14 },
    { unitId: 'crs_19_siege', targetLength: 3.5, offsetX: 12.6, offsetY: 3.6, offsetZ: 3.4, arrivalDelay: 0.85, bobPhase: 1.75, bobAmp: 0.13 },
    { unitId: 'dst_11_barrage', targetLength: 3.4, offsetX: 14.5, offsetY: -2.7, offsetZ: 8.1, arrivalDelay: 0.95, bobPhase: 4.85, bobAmp: 0.12 },
    { unitId: 'frg_05_lance', targetLength: 2.6, offsetX: -6.8, offsetY: 1.4, offsetZ: 2.4, arrivalDelay: 0.12, bobPhase: 0.75, bobAmp: 0.18 },
    { unitId: 'frg_09_volley', targetLength: 2.5, offsetX: -2.5, offsetY: -2.7, offsetZ: 3.6, arrivalDelay: 0.34, bobPhase: 1.85, bobAmp: 0.18 },
    { unitId: 'dst_11_barrage', targetLength: 2.7, offsetX: 8.7, offsetY: -2.4, offsetZ: -6.4, arrivalDelay: 0.82, bobPhase: 2.55, bobAmp: 0.17 },
    { unitId: 'frg_05_lance', targetLength: 2.4, offsetX: -1.4, offsetY: 4.1, offsetZ: -2.2, arrivalDelay: 0.25, bobPhase: 4.05, bobAmp: 0.18 },
    { unitId: 'frg_09_volley', targetLength: 2.4, offsetX: 4.7, offsetY: -4.1, offsetZ: 2.0, arrivalDelay: 0.58, bobPhase: 5.15, bobAmp: 0.17 },
    { unitId: 'frg_05_lance', targetLength: 2.3, offsetX: 10.5, offsetY: 4.8, offsetZ: -4.2, arrivalDelay: 0.76, bobPhase: 0.35, bobAmp: 0.17 },
    { unitId: 'frg_09_volley', targetLength: 2.3, offsetX: 7.4, offsetY: 1.1, offsetZ: 9.0, arrivalDelay: 0.62, bobPhase: 1.45, bobAmp: 0.17 },
    { unitId: 'frg_05_lance', targetLength: 2.2, offsetX: 15.8, offsetY: 0.2, offsetZ: -1.2, arrivalDelay: 1.02, bobPhase: 2.85, bobAmp: 0.18 },
    { unitId: 'crv_03_sentry', targetLength: 1.8, offsetX: -8.6, offsetY: 0.2, offsetZ: -2.1, arrivalDelay: 0.08, bobPhase: 3.15, bobAmp: 0.22 },
    { unitId: 'crv_04_striker', targetLength: 1.75, offsetX: -5.4, offsetY: 3.1, offsetZ: -1.0, arrivalDelay: 0.22, bobPhase: 4.65, bobAmp: 0.21 },
    { unitId: 'crv_03_sentry', targetLength: 1.7, offsetX: -9.4, offsetY: -2.1, offsetZ: 3.9, arrivalDelay: 0.18, bobPhase: 5.55, bobAmp: 0.22 },
    { unitId: 'crv_04_striker', targetLength: 1.7, offsetX: -3.2, offsetY: 1.9, offsetZ: 6.3, arrivalDelay: 0.44, bobPhase: 1.05, bobAmp: 0.2 },
    { unitId: 'crv_03_sentry', targetLength: 1.65, offsetX: 4.0, offsetY: -3.1, offsetZ: 1.6, arrivalDelay: 0.56, bobPhase: 5.15, bobAmp: 0.22 },
    { unitId: 'crv_04_striker', targetLength: 1.65, offsetX: 13.4, offsetY: 2.2, offsetZ: 3.3, arrivalDelay: 0.9, bobPhase: 1.05, bobAmp: 0.21 },
    { unitId: 'crv_03_sentry', targetLength: 1.6, offsetX: 1.1, offsetY: -0.9, offsetZ: 7.4, arrivalDelay: 0.48, bobPhase: 2.35, bobAmp: 0.19 },
    { unitId: 'crv_04_striker', targetLength: 1.6, offsetX: -6.2, offsetY: 4.4, offsetZ: -5.5, arrivalDelay: 0.3, bobPhase: 3.55, bobAmp: 0.21 },
    { unitId: 'crv_03_sentry', targetLength: 1.55, offsetX: 6.0, offsetY: 5.0, offsetZ: 1.8, arrivalDelay: 0.68, bobPhase: 4.35, bobAmp: 0.2 },
    { unitId: 'crv_04_striker', targetLength: 1.55, offsetX: 11.2, offsetY: -4.4, offsetZ: -3.6, arrivalDelay: 0.88, bobPhase: 5.75, bobAmp: 0.2 },
    { unitId: 'crv_03_sentry', targetLength: 1.5, offsetX: -4.6, offsetY: -4.4, offsetZ: -6.2, arrivalDelay: 0.32, bobPhase: 1.95, bobAmp: 0.21 },
    { unitId: 'crv_04_striker', targetLength: 1.5, offsetX: 16.6, offsetY: -1.6, offsetZ: 4.8, arrivalDelay: 1.08, bobPhase: 2.75, bobAmp: 0.2 },
  ],
  kurax: [
    { unitId: 'kel_oss', targetLength: 6.4, offsetX: 0.0, offsetY: 0.3, offsetZ: 0.0, arrivalDelay: 0.0, bobPhase: 0.2, bobAmp: 0.1 },
    { unitId: 'gor_maw', targetLength: 5.5, offsetX: 5.4, offsetY: 2.1, offsetZ: -5.2, arrivalDelay: 0.28, bobPhase: 1.1, bobAmp: 0.12 },
    { unitId: 'gor_trax', targetLength: 5.3, offsetX: 6.6, offsetY: -1.9, offsetZ: 5.0, arrivalDelay: 0.42, bobPhase: 2.0, bobAmp: 0.11 },
    { unitId: 'vor_oss', targetLength: 4.0, offsetX: -4.1, offsetY: -1.1, offsetZ: -3.7, arrivalDelay: 0.15, bobPhase: 2.8, bobAmp: 0.14 },
    { unitId: 'mor_oss', targetLength: 3.9, offsetX: 2.2, offsetY: 3.0, offsetZ: 4.6, arrivalDelay: 0.5, bobPhase: 3.5, bobAmp: 0.13 },
    { unitId: 'zul_trax', targetLength: 3.6, offsetX: 9.8, offsetY: 0.5, offsetZ: -2.4, arrivalDelay: 0.72, bobPhase: 4.15, bobAmp: 0.12 },
    { unitId: 'vor_kath', targetLength: 2.6, offsetX: -6.8, offsetY: 1.4, offsetZ: 2.4, arrivalDelay: 0.12, bobPhase: 0.75, bobAmp: 0.18 },
    { unitId: 'vex', targetLength: 2.5, offsetX: -2.5, offsetY: -2.7, offsetZ: 3.6, arrivalDelay: 0.34, bobPhase: 1.85, bobAmp: 0.18 },
    { unitId: 'kel_vec', targetLength: 2.4, offsetX: 4.7, offsetY: -4.1, offsetZ: 2.0, arrivalDelay: 0.58, bobPhase: 5.15, bobAmp: 0.17 },
    { unitId: 'kel_rak_corv', targetLength: 1.8, offsetX: -8.6, offsetY: 0.2, offsetZ: -2.1, arrivalDelay: 0.08, bobPhase: 3.15, bobAmp: 0.22 },
    { unitId: 'thrax', targetLength: 1.75, offsetX: -5.4, offsetY: 3.1, offsetZ: -1.0, arrivalDelay: 0.22, bobPhase: 4.65, bobAmp: 0.21 },
    { unitId: 'mor_vec', targetLength: 1.7, offsetX: -3.2, offsetY: 1.9, offsetZ: 6.3, arrivalDelay: 0.44, bobPhase: 1.05, bobAmp: 0.2 },
  ],
};

// All real planetary sectors from the project (exclude star, black hole, asteroid belts)
const PLANET_CANDIDATES: Array<{
  sector: SectorDef;
  archetype: PlanetArchetype;
  hasRing: boolean;
  dualRing: boolean;
}> = GALAXY_SECTORS.map((sector) => {
  const info = getSectorArchetype(sector);
  return {
    sector,
    archetype: info.archetype,
    hasRing: info.hasRing,
    dualRing: Boolean(info.dualRing),
  };
}).filter(
  (p) =>
    !p.sector.isWormhole &&
    p.archetype !== 'star' &&
    p.archetype !== 'black_hole' &&
    p.archetype !== 'asteroid_belt'
);

// Seamless 3D value noise for pinch-free spherical planet textures
function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(iz, 2147483647) +
    Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = n000 + (n100 - n000) * fx;
  const nx10 = n010 + (n110 - n010) * fx;
  const nx01 = n001 + (n101 - n001) * fx;
  const nx11 = n011 + (n111 - n011) * fx;
  const nxy0 = nx00 + (nx10 - nx00) * fy;
  const nxy1 = nx01 + (nx11 - nx01) * fy;
  return nxy0 + (nxy1 - nxy0) * fz;
}

function fbm3(sx: number, sy: number, sz: number, freq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let mul = freq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(sx * mul, sy * mul, sz * mul, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    mul *= 2.04;
  }
  return sum / norm;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [
    Math.max(0, Math.min(255, Math.round((r + m) * 255))),
    Math.max(0, Math.min(255, Math.round((g + m) * 255))),
    Math.max(0, Math.min(255, Math.round((b + m) * 255))),
  ];
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function createMenuPlanetTextures(
  archetype: PlanetArchetype,
  hue: number,
  seed: number,
  maxAniso: number
): {
  albedo: THREE.CanvasTexture;
  heightMap: THREE.CanvasTexture;
  specMask: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  ringTex: THREE.CanvasTexture;
  flareTex: THREE.CanvasTexture;
  atmoColor: THREE.Color;
  dawnColor: THREE.Color;
  ringColor: THREE.Color;
} {
  // High-resolution crisp equirectangular planet textures (NO cloud layer!)
  const W = 1024;
  const H = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(W, H);

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = W;
  heightCanvas.height = H;
  const hCtx = heightCanvas.getContext('2d')!;
  const hImg = hCtx.createImageData(W, H);

  const specCanvas = document.createElement('canvas');
  specCanvas.width = W;
  specCanvas.height = H;
  const sCtx = specCanvas.getContext('2d')!;
  const sImg = sCtx.createImageData(W, H);

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = W;
  emissiveCanvas.height = H;
  const eCtx = emissiveCanvas.getContext('2d')!;
  const eImg = eCtx.createImageData(W, H);

  // Archetype-driven atmospheric & ring tinting
  const atmoColor = new THREE.Color(0x3ba0ff);
  const dawnColor = new THREE.Color(0xffb45c);
  const ringColor = new THREE.Color(0xc8e0f8);

  if (archetype === 'verdant_world') {
    atmoColor.setHex(0x32b5ff);
    dawnColor.setHex(0xffc97a);
  } else if (archetype === 'industrial_world') {
    atmoColor.setHex(0xc88a58);
    dawnColor.setHex(0xff9a48);
    ringColor.setHex(0xdcbba0);
  } else if (archetype === 'fortified_world') {
    atmoColor.setHex(0xc96b4e);
    dawnColor.setHex(0xffaa56);
    ringColor.setHex(0xd8b4a0);
  } else if (archetype === 'broken_planet') {
    atmoColor.setHex(0xd45b38);
    dawnColor.setHex(0xff8c42);
    ringColor.setHex(0xbf8c74);
  } else if (archetype === 'gas_giant') {
    const [ar, ag, ab] = hslToRgb(hue, 0.72, 0.62);
    atmoColor.setRGB(ar / 255, ag / 255, ab / 255);
    const [rr, rg, rb] = hslToRgb(hue + 14, 0.25, 0.82);
    ringColor.setRGB(rr / 255, rg / 255, rb / 255);
  } else if (archetype === 'ice_world') {
    atmoColor.setHex(0x70d0ff);
    dawnColor.setHex(0xffddaa);
    ringColor.setHex(0xdcf2ff);
  } else if (archetype === 'desert_world') {
    atmoColor.setHex(0xd49b62);
    dawnColor.setHex(0xffbe72);
    ringColor.setHex(0xe0c4a4);
  }

  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const lat = Math.abs(v - 0.5) * 2;

    for (let x = 0; x < W; x++) {
      const u = x / W;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);
      const idx = (y * W + x) * 4;

      const base = fbm3(sx, sy, sz, 2.35, 6, seed);
      const ridge = 1.0 - Math.abs(fbm3(sx + 0.31, sy - 0.19, sz + 0.44, 4.1, 4, seed + 19) * 2.0 - 1.0);
      const micro = fbm3(sx - 0.14, sy + 0.27, sz - 0.08, 10.5, 3, seed + 71);
      const moist = fbm3(sx + 0.62, sy + 0.11, sz - 0.37, 2.8, 4, seed + 43);

      let r = 20;
      let g = 40;
      let b = 70;
      let heightVal = Math.round(base * 255);
      let specVal = 0;
      let er = 0;
      let eg = 0;
      let eb = 0;

      if (archetype === 'gas_giant') {
        // Rich banded turbulent Jovian atmosphere with swirling oval vortices
        const warp = (base - 0.5) * 0.26 + (micro - 0.5) * 0.05;
        const bandCoord = sy * 11.5 + warp * 10.5;
        const band1 = Math.sin(bandCoord) * 0.5 + 0.5;
        const band2 = Math.cos(bandCoord * 2.15 + ridge * 2.2) * 0.5 + 0.5;
        const storm = Math.max(0, Math.min(1, 1.0 - Math.hypot((u - 0.62) * 5.2, (v - 0.56) * 9.0)));
        const hShift = (band1 - 0.5) * 24 + (band2 - 0.5) * 14 + storm * 18;
        const lum = 0.28 + band1 * 0.3 + band2 * 0.14 + (ridge - 0.5) * 0.08;
        const sat = 0.46 + band2 * 0.24 + storm * 0.16;
        [r, g, b] = hslToRgb(hue + hShift, Math.min(0.85, sat), Math.min(0.84, lum));
        heightVal = clampByte(110 + band1 * 80 + ridge * 45 + storm * 40);
        specVal = 24;
      } else if (archetype === 'broken_planet') {
        // Shattered volcanic crust veined with blazing incandescent magma rivers
        const crackNoise = Math.abs(fbm3(sx, sy, sz, 4.4, 5, seed + 131) * 2.0 - 1.0);
        const crust = base * 0.58 + ridge * 0.3 + micro * 0.12;
        const fissure = Math.max(0, 1.0 - crackNoise * 9.2);
        const deepLava = Math.pow(fissure, 1.5);
        r = clampByte(34 + crust * 72);
        g = clampByte(26 + crust * 50);
        b = clampByte(24 + crust * 44);
        heightVal = clampByte(crust * 220 * (1.0 - deepLava * 0.65));
        specVal = clampByte((1.0 - deepLava) * 28);
        if (deepLava > 0.12) {
          er = clampByte(255 * Math.min(1, deepLava * 1.4));
          eg = clampByte(120 * Math.pow(deepLava, 1.15));
          eb = clampByte(26 * Math.pow(deepLava, 2.2));
        }
      } else if (archetype === 'ice_world') {
        // Glacial sapphire seas beneath fractured crystalline ice continents
        const seaLevel = 0.44;
        if (base < seaLevel) {
          const d = Math.max(0, Math.min(1, (seaLevel - base) / 0.22));
          r = clampByte(18 * (1 - d) + 5 * d + (micro - 0.5) * 14);
          g = clampByte(108 * (1 - d) + 40 * d + (micro - 0.5) * 20);
          b = clampByte(168 * (1 - d) + 92 * d + (micro - 0.5) * 22);
          heightVal = 60;
          specVal = 235;
        } else {
          const hNorm = Math.min(1, (base - seaLevel) / 0.35);
          const crack = Math.pow(ridge, 3.0) * 38;
          r = clampByte(142 + hNorm * 82 + (micro - 0.5) * 24 - crack * 0.65);
          g = clampByte(174 + hNorm * 64 + (micro - 0.5) * 20 - crack * 0.35);
          b = clampByte(206 + hNorm * 46 + (micro - 0.5) * 18);
          heightVal = clampByte(95 + hNorm * 130 + ridge * 30);
          specVal = clampByte(90 + hNorm * 55);
        }
      } else if (archetype === 'industrial_world' || archetype === 'fortified_world') {
        // Armored ecumenopolis / foundry crust ringed with sprawling night-side city grids
        const oceanMask = archetype === 'fortified_world' ? base < 0.38 : base < 0.34;
        if (oceanMask) {
          r = clampByte(18 + micro * 18);
          g = clampByte(30 + micro * 22);
          b = clampByte(42 + micro * 28);
          heightVal = 40;
          specVal = 190;
        } else {
          const hNorm = Math.min(1, (base - 0.36) / 0.44);
          const [tr, tg, tb] = hslToRgb(
            archetype === 'fortified_world' ? hue : hue + 6,
            0.22 + moist * 0.14,
            0.18 + hNorm * 0.24 + (ridge - 0.5) * 0.08
          );
          r = clampByte(tr + (micro - 0.5) * 22);
          g = clampByte(tg + (micro - 0.5) * 18);
          b = clampByte(tb + (micro - 0.5) * 16);
          heightVal = clampByte(70 + hNorm * 140 + ridge * 45);
          specVal = clampByte(42 + ridge * 35);

          // Structured urban arterial lighting grid
          const gridU = Math.abs(Math.sin(theta * 36 + moist * 6.0));
          const gridV = Math.abs(Math.sin(phi * 32 + base * 5.0));
          const corridor = gridU > 0.94 || gridV > 0.95 ? 1.0 : 0.0;
          const urban = fbm3(sx, sy, sz, 7.2, 3, seed + 211);
          if (urban > 0.54 && lat < 0.78) {
            const spark = hash3(x * 3, y * 5, 11, seed);
            const lit = corridor * 0.7 + (spark > 0.7 ? 0.9 : spark > 0.52 ? 0.4 : 0.0);
            if (lit > 0.15) {
              const warmth = archetype === 'fortified_world' ? 0.58 : 0.78;
              er = clampByte(255 * Math.min(1, lit));
              eg = clampByte(255 * Math.min(1, lit) * warmth);
              eb = clampByte(255 * Math.min(1, lit) * 0.34);
            }
          }
        }
      } else if (archetype === 'desert_world') {
        // Ochre dune seas, etched canyon mesas, and crisp polar dust-ice caps
        const mesa = Math.min(1, Math.max(0, (base - 0.34) / 0.45));
        const strata = Math.sin(mesa * 22.0 + micro * 4.0) * 0.5 + 0.5;
        const polarIce = lat + (base - 0.5) * 0.2 > 0.87;
        if (polarIce) {
          r = clampByte(212 + micro * 28);
          g = clampByte(208 + micro * 26);
          b = clampByte(202 + micro * 24);
          heightVal = clampByte(170 + ridge * 60);
          specVal = 70;
        } else {
          const [dr, dg, db] = hslToRgb(
            hue + (strata - 0.5) * 14,
            0.38 + moist * 0.18,
            0.24 + mesa * 0.28 + (ridge - 0.5) * 0.08
          );
          r = clampByte(dr + (micro - 0.5) * 26);
          g = clampByte(dg + (micro - 0.5) * 20);
          b = clampByte(db + (micro - 0.5) * 16);
          heightVal = clampByte(45 + mesa * 155 + ridge * 55);
          specVal = 16;
        }
        if (lat < 0.65 && base > 0.42 && base < 0.58) {
          const cluster = fbm3(sx, sy, sz, 9.0, 2, seed + 307);
          const spark = hash3(x * 2, y * 3, 7, seed);
          if (cluster > 0.65 && spark > 0.72) {
            er = 255;
            eg = 196;
            eb = 112;
          }
        }
      } else {
        // verdant_world — lush continental topography, sapphire seas, alpine snow peaks, coastal lights
        const seaLevel = 0.5;
        const isPolar = lat + (base - 0.5) * 0.24 + (micro - 0.5) * 0.06 > 0.86;
        if (isPolar) {
          r = clampByte(208 + micro * 40);
          g = clampByte(220 + micro * 32);
          b = clampByte(234 + micro * 20);
          heightVal = clampByte(185 + ridge * 55);
          specVal = 95;
        } else if (base < seaLevel) {
          const depth = Math.max(0, Math.min(1, (seaLevel - base) / 0.22));
          const swirl = (micro - 0.5) * 14;
          r = clampByte(18 * (1 - depth) + 4 * depth + swirl * 0.35);
          g = clampByte(116 * (1 - depth) + 34 * depth + swirl * 0.7);
          b = clampByte(174 * (1 - depth) + 88 * depth + swirl * 0.9);
          heightVal = 36;
          specVal = 242;
        } else {
          const hNorm = Math.min(1, (base - seaLevel) / 0.26);
          const microD = (micro - 0.5) * 28;
          const mtn = Math.pow(ridge, 1.8) * 30;
          if (hNorm < 0.06) {
            r = clampByte(86 + moist * 24 + microD * 0.5);
            g = clampByte(108 + moist * 20 + microD * 0.5);
            b = clampByte(74 + microD * 0.35);
          } else if (hNorm > 0.62) {
            const snowMix = Math.max(0, (hNorm - 0.68) / 0.32);
            const rock = 92 + micro * 44;
            r = clampByte(rock * (1 - snowMix) + 224 * snowMix);
            g = clampByte((rock - 2) * (1 - snowMix) + 230 * snowMix);
            b = clampByte((rock + 6) * (1 - snowMix) + 240 * snowMix);
          } else if (moist > 0.44) {
            r = clampByte(24 + hNorm * 30 + microD * 0.6 - mtn * 0.2);
            g = clampByte(74 + moist * 42 + hNorm * 14 + microD * 0.7 - mtn * 0.15);
            b = clampByte(44 + hNorm * 16 + microD * 0.35);
          } else {
            r = clampByte(102 + hNorm * 44 + microD * 0.85 - mtn * 0.2);
            g = clampByte(90 + hNorm * 30 + microD * 0.75 - mtn * 0.2);
            b = clampByte(68 + hNorm * 18 + microD * 0.6 - mtn * 0.15);
          }
          heightVal = clampByte(68 + hNorm * 130 + ridge * 55);
          specVal = 18;

          if (lat < 0.74 && hNorm < 0.42) {
            const cluster = fbm3(sx, sy, sz, 7.6, 3, seed + 173);
            const coastalBoost = hNorm < 0.16 ? 0.18 : 0;
            if (cluster + coastalBoost > 0.68) {
              const spark = hash3(x * 3, y * 5, 19, seed);
              if (spark > 0.76) {
                er = 255;
                eg = 204;
                eb = 118;
              } else if (spark > 0.58) {
                er = 165;
                eg = 128;
                eb = 68;
              }
            }
          }
        }
      }

      aImg.data[idx] = r;
      aImg.data[idx + 1] = g;
      aImg.data[idx + 2] = b;
      aImg.data[idx + 3] = 255;

      hImg.data[idx] = heightVal;
      hImg.data[idx + 1] = heightVal;
      hImg.data[idx + 2] = heightVal;
      hImg.data[idx + 3] = 255;

      sImg.data[idx] = specVal;
      sImg.data[idx + 1] = specVal;
      sImg.data[idx + 2] = specVal;
      sImg.data[idx + 3] = 255;

      eImg.data[idx] = er;
      eImg.data[idx + 1] = eg;
      eImg.data[idx + 2] = eb;
      eImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  // Banded icy planetary ring texture (radial gradient mapped along U)
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 512;
  ringCanvas.height = 16;
  const rCtx = ringCanvas.getContext('2d')!;
  for (let x = 0; x < 512; x++) {
    const t = x / 511;
    const edgeFade = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const bands =
      0.55 +
      0.28 * Math.sin(t * 62) +
      0.18 * Math.sin(t * 147 + 1.2) +
      0.14 * Math.cos(t * 21);
    const cassini = t > 0.56 && t < 0.62 ? 0.1 : 1.0;
    const innerGap = t > 0.24 && t < 0.27 ? 0.24 : 1.0;
    const alpha = Math.max(0, Math.min(1, edgeFade * bands * cassini * innerGap * 0.64));
    const lum = Math.floor(178 + 64 * bands);
    rCtx.fillStyle = `rgba(${lum - 6}, ${lum}, ${Math.min(255, lum + 16)}, ${alpha.toFixed(3)})`;
    rCtx.fillRect(x, 0, 1, 16);
  }

  // Soft radially feathered sunrise core flare sprite (zero box edges!)
  const flareCanvas = document.createElement('canvas');
  flareCanvas.width = 512;
  flareCanvas.height = 512;
  const fCtx = flareCanvas.getContext('2d')!;
  const grad = fCtx.createRadialGradient(256, 256, 1, 256, 256, 240);
  grad.addColorStop(0.0, 'rgba(255,255,252,1.0)');
  grad.addColorStop(0.05, 'rgba(255,244,210,0.95)');
  grad.addColorStop(0.14, 'rgba(255,204,126,0.48)');
  grad.addColorStop(0.32, 'rgba(130,185,255,0.16)');
  grad.addColorStop(0.6, 'rgba(70,120,210,0.03)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  fCtx.fillStyle = grad;
  fCtx.fillRect(0, 0, 512, 512);

  // Fully feathered elliptical anamorphic streak
  fCtx.save();
  fCtx.translate(256, 256);
  fCtx.scale(1.0, 0.048);
  const streakGrad = fCtx.createRadialGradient(0, 0, 2, 0, 0, 240);
  streakGrad.addColorStop(0.0, 'rgba(255,250,235,0.85)');
  streakGrad.addColorStop(0.24, 'rgba(220,234,255,0.42)');
  streakGrad.addColorStop(0.6, 'rgba(140,190,255,0.11)');
  streakGrad.addColorStop(1.0, 'rgba(140,190,255,0.0)');
  fCtx.fillStyle = streakGrad;
  fCtx.beginPath();
  fCtx.arc(0, 0, 240, 0, Math.PI * 2);
  fCtx.fill();
  fCtx.restore();

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.anisotropy = maxAniso;

  const heightMap = new THREE.CanvasTexture(heightCanvas);
  heightMap.wrapS = THREE.RepeatWrapping;

  const specMask = new THREE.CanvasTexture(specCanvas);
  specMask.wrapS = THREE.RepeatWrapping;

  const emissive = new THREE.CanvasTexture(emissiveCanvas);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = THREE.RepeatWrapping;

  const ringTex = new THREE.CanvasTexture(ringCanvas);
  ringTex.colorSpace = THREE.SRGBColorSpace;
  ringTex.anisotropy = maxAniso;

  const flareTex = new THREE.CanvasTexture(flareCanvas);
  flareTex.colorSpace = THREE.SRGBColorSpace;

  return { albedo, heightMap, specMask, emissive, ringTex, flareTex, atmoColor, dawnColor, ringColor };
}

function normalizeShipAndMeasureStern(
  model: BuiltShipModel,
  unitId: string,
  targetLength: number
): { sternLocalX: number; hullLengthLocal: number; halfWidthLocal: number; halfHeightLocal: number } {
  model.shieldMesh.visible = false;
  model.body.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.body.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && !m.userData.isAfterburner && !m.userData.isDecal && m !== model.shieldMesh) {
      box.expandByObject(m);
    }
  });
  if (box.isEmpty()) box.setFromObject(model.body);

  const size = new THREE.Vector3();
  box.getSize(size);
  const rawLen = Math.max(size.x, size.y, size.z, UNITS[unitId]?.length ?? 1, 1);
  const s = targetLength / rawLen;
  model.root.scale.setScalar(s);
  return {
    sternLocalX: box.min.x,
    hullLengthLocal: Math.max(2, size.x),
    halfWidthLocal: Math.max(0.5, size.z * 0.5),
    halfHeightLocal: Math.max(0.5, size.y * 0.5),
  };
}

function createEngineTrailMaterial(coreHex: number, tailHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(coreHex) },
      uTail: { value: new THREE.Color(tailHex) },
      uTime: { value: 0 },
      uBoost: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uCore;
      uniform vec3 uTail;
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        // vUv.x runs 0 at nozzle -> 1 at distant tail tip
        float along = clamp(vUv.x, 0.0, 1.0);
        float across = abs(vUv.y - 0.5) * 2.0;
        float coreFalloff = pow(max(0.0, 1.0 - across), 2.4);
        float lengthFade = pow(max(0.0, 1.0 - along), 1.85);
        float shimmer = 0.86 + 0.14 * sin(uTime * 16.0 - along * 22.0);
        vec3 col = mix(uCore, uTail, smoothstep(0.0, 0.48, along));
        float alpha = coreFalloff * lengthFade * shimmer * clamp(uBoost, 0.25, 1.6);
        gl_FragColor = vec4(col * 1.45, alpha * 0.82);
      }
    `,
  });
}

// Reusable scratch vectors outside render loop
const _sunDir = new THREE.Vector3();
const _fleetDir = new THREE.Vector3();

export function MainMenuBackdrop3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Randomly choose one of the 4 factions on every load
    const arrivingFaction: FactionId =
      FACTION_IDS[Math.floor(Math.random() * FACTION_IDS.length)];

    // Randomly choose ANY real planet available in the project
    const pickedPlanet =
      PLANET_CANDIDATES[Math.floor(Math.random() * PLANET_CANDIDATES.length)];
    const planetSeed = Math.floor(Math.random() * 9000) + pickedPlanet.sector.planetHue * 31;

    // Software WebGL detection per Three.js skill
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x02040a, 1);

    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x02040a);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const FOV = 42;
    const camZ = 38;
    const camera = new THREE.PerspectiveCamera(FOV, width / Math.max(1, height), 0.2, 480);
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, -14);

    // Compute exact planet X so strictly ~66% of the planet's visible diameter is on-screen on the left edge!
    const planetRadius = 16.5;
    const planetZ = -14.0;
    const planetCenter = new THREE.Vector3(-24.0, -0.8, planetZ);

    const updatePlanetFraming = (vw: number, vh: number) => {
      const aspect = vw / Math.max(1, vh);
      const dist = camZ - planetZ; // 52 units from camera
      const halfH = dist * Math.tan(THREE.MathUtils.degToRad(FOV * 0.5));
      const halfW = halfH * aspect;
      // Show ~66% of planet diameter on the left side -> crop left 34% off-screen
      const cx = -halfW + 0.32 * planetRadius;
      planetCenter.set(cx, -0.6, planetZ);
    };
    updatePlanetFraming(width, height);

    // === DEEP STARFIELD ===
    const starCount = 2400;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const colorTmp = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const r = 120 + Math.random() * 150;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 24;

      const huePick = Math.random();
      if (huePick < 0.22) colorTmp.setHSL(0.6, 0.45, 0.78 + Math.random() * 0.22);
      else if (huePick < 0.35) colorTmp.setHSL(0.1, 0.55, 0.78 + Math.random() * 0.2);
      else colorTmp.setHSL(0.58, 0.12, 0.55 + Math.random() * 0.45);
      starColors[i * 3] = colorTmp.r;
      starColors[i * 3 + 1] = colorTmp.g;
      starColors[i * 3 + 2] = colorTmp.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // === CINEMATIC LIGHTING ===
    const sunLight = new THREE.DirectionalLight(0xfff0d0, 3.6);
    sunLight.position.set(30, 14, 6);
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x7ab8f5, 0x10182a, 1.05);
    scene.add(hemiLight);

    const thrustPalette = FACTION_THRUST_COLORS[arrivingFaction];
    const rimLight = new THREE.DirectionalLight(
      new THREE.Color(thrustPalette.tail).lerp(new THREE.Color(0x93c5fd), 0.55),
      1.25
    );
    rimLight.position.set(-16, 10, 26);
    scene.add(rimLight);

    // === RANDOMIZED HIGH-DETAIL PLANET GROUP (NO CLOUDS!) ===
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const pTex = createMenuPlanetTextures(
      pickedPlanet.archetype,
      pickedPlanet.sector.planetHue,
      planetSeed,
      maxAniso
    );

    const planetGroup = new THREE.Group();
    planetGroup.position.copy(planetCenter);
    planetGroup.rotation.z = THREE.MathUtils.degToRad(14.0);
    planetGroup.rotation.x = THREE.MathUtils.degToRad(9.0);
    scene.add(planetGroup);

    const initialSunDir = new THREE.Vector3(0.84, 0.3, -0.36).normalize();

    // Custom PBR-inspired terminator + bump-relief normal perturbation + night lights shader
    const planetMat = new THREE.ShaderMaterial({
      uniforms: {
        uAlbedo: { value: pTex.albedo },
        uHeight: { value: pTex.heightMap },
        uSpecMask: { value: pTex.specMask },
        uEmissive: { value: pTex.emissive },
        uSunDir: { value: initialSunDir.clone() },
        uAtmoCol: { value: pTex.atmoColor.clone() },
        uDawnCol: { value: pTex.dawnColor.clone() },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uAlbedo;
        uniform sampler2D uHeight;
        uniform sampler2D uSpecMask;
        uniform sampler2D uEmissive;
        uniform vec3 uSunDir;
        uniform vec3 uAtmoCol;
        uniform vec3 uDawnCol;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // Procedural tangent-space bump relief from high-res heightmap (zero extra vertex cost!)
          float texelX = 1.0 / 1024.0;
          float texelY = 1.0 / 512.0;
          float hC = texture2D(uHeight, vUv).r;
          float hR = texture2D(uHeight, vUv + vec2(texelX * 1.4, 0.0)).r;
          float hU = texture2D(uHeight, vUv + vec2(0.0, texelY * 1.4)).r;
          vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4, 0.0, 0.0));
          vec3 B = normalize(cross(N, T));
          vec3 Nb = normalize(N - (T * (hR - hC) + B * (hU - hC)) * 2.0);

          float ndlGeom = dot(N, L);
          float ndlBump = dot(Nb, L);
          float dayFactor = smoothstep(-0.06, 0.16, ndlGeom);
          float dawnBand = exp(-pow((ndlGeom + 0.01) / 0.055, 2.0));

          vec3 albedo = texture2D(uAlbedo, vUv).rgb;
          float specMask = texture2D(uSpecMask, vUv).r;
          vec3 emissive = texture2D(uEmissive, vUv).rgb;

          vec3 litColor = albedo * (0.08 + 1.65 * max(0.0, ndlBump));
          vec3 dawnTint = uDawnCol * dawnBand * 0.26;

          // Specular ocean / ice / polished metal sun glint
          vec3 H = normalize(L + V);
          float spec = pow(max(0.0, dot(Nb, H)), 42.0) * specMask * max(0.0, ndlGeom + 0.08);
          vec3 specCol = vec3(1.0, 0.94, 0.82) * spec * 0.85;

          // Night-side lights / molten lava fissures stay vivid on dark hemisphere
          float nightMask = smoothstep(0.08, -0.18, ndlGeom);
          vec3 nightCol = albedo * vec3(0.025, 0.042, 0.085) + emissive * (0.45 + 1.55 * nightMask);

          // Inner horizon Rayleigh rim
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.4);
          vec3 atmoRim = mix(uAtmoCol, uDawnCol, dawnBand * 0.55) * fresnel * (0.14 + 1.25 * dayFactor);

          vec3 finalCol = mix(nightCol, litColor + specCol, dayFactor) + dawnTint + atmoRim;
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const planetGeo = new THREE.SphereGeometry(planetRadius, 72, 54);
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetGroup.add(planetMesh);

    // === REALISTIC ORBITAL WAR-FLASH PARTICLES (reduced 50%: 240 -> 120) ===
    const warCount = 120;
    const warPositions = new Float32Array(warCount * 3);
    const warSeeds = new Float32Array(warCount * 3); // x: speed, y: phase, z: baseSize
    const warKinds = new Float32Array(warCount); // 0: crisp impact, 1: double-burst barrage, 2: sustained ember
    // Anchor flashes into 9 realistic theater fronts along contested mid-latitude belts
    const frontCenters: Array<{ lon: number; lat: number; spread: number }> = [];
    for (let f = 0; f < 9; f++) {
      frontCenters.push({
        lon: (f / 9) * Math.PI * 2 + (Math.random() - 0.5) * 0.42,
        lat: (Math.random() - 0.5) * 1.05,
        spread: 0.14 + Math.random() * 0.22,
      });
    }
    for (let i = 0; i < warCount; i++) {
      let lon: number;
      let lat: number;
      if (Math.random() < 0.8) {
        const front = frontCenters[i % frontCenters.length];
        const g1 = (Math.random() + Math.random() - 1.0) * front.spread;
        const g2 = (Math.random() + Math.random() - 1.0) * front.spread * 0.72;
        lon = front.lon + g1;
        lat = Math.max(-1.12, Math.min(1.12, front.lat + g2));
      } else {
        lon = Math.random() * Math.PI * 2;
        lat = (Math.random() - 0.5) * 1.28;
      }
      const r = planetRadius * 1.012;
      warPositions[i * 3] = r * Math.cos(lat) * Math.cos(lon);
      warPositions[i * 3 + 1] = r * Math.sin(lat);
      warPositions[i * 3 + 2] = r * Math.cos(lat) * Math.sin(lon);

      const roll = Math.random();
      const kind = roll < 0.55 ? 0 : roll < 0.85 ? 1 : 2;
      warKinds[i] = kind;
      // Slower, staggered cadences with realistic brief dark pauses between orbital detonations
      warSeeds[i * 3] = kind === 2 ? 0.24 + Math.random() * 0.20 : 0.34 + Math.random() * 0.42;
      warSeeds[i * 3 + 1] = Math.random() * 100.0;
      warSeeds[i * 3 + 2] = kind === 0 ? 11.0 + Math.random() * 7.0 : kind === 1 ? 14.0 + Math.random() * 8.5 : 16.0 + Math.random() * 8.0;
    }
    const warGeo = new THREE.BufferGeometry();
    warGeo.setAttribute('position', new THREE.BufferAttribute(warPositions, 3));
    warGeo.setAttribute('aSeed', new THREE.BufferAttribute(warSeeds, 3));
    warGeo.setAttribute('aKind', new THREE.BufferAttribute(warKinds, 1));

    const warMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: initialSunDir.clone() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed;
        attribute float aKind;
        uniform float uTime;
        uniform vec3 uSunDir;
        varying float vFlash;
        varying float vTemp;
        varying float vFacing;
        varying float vNightBoost;
        void main() {
          float cycle = fract(uTime * aSeed.x + aSeed.y);
          float flash = 0.0;
          float temp = 0.0;

          if (aKind < 0.5) {
            // Brief orbital flak / kinetic impact: instant white-hot spike -> amber fade
            float rise = smoothstep(0.0, 0.018, cycle);
            float decay = exp(-cycle * 8.5);
            flash = rise * decay * step(cycle, 0.34);
            temp = clamp(exp(-cycle * 6.8), 0.0, 1.0);
          } else if (aKind < 1.5) {
            // Double-burst heavy bombardment strike with secondary ignition
            float b1 = smoothstep(0.0, 0.018, cycle) * exp(-cycle * 7.2) * step(cycle, 0.36);
            float c2 = max(0.0, cycle - 0.085);
            float b2 = smoothstep(0.0, 0.018, c2) * exp(-c2 * 8.2) * step(0.085, cycle) * step(cycle, 0.42) * 0.82;
            flash = max(b1, b2);
            temp = clamp(max(exp(-cycle * 5.8), exp(-c2 * 6.5) * 0.90 * step(0.085, cycle)), 0.0, 1.0);
          } else {
            // Sustained thermal detonation / burning firestorm ember tail
            float rise = smoothstep(0.0, 0.03, cycle);
            float decay = exp(-cycle * 4.4);
            flash = rise * decay * step(cycle, 0.50) * 0.88;
            temp = clamp(exp(-cycle * 3.8), 0.0, 1.0);
          }

          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec3 N = normalize(mat3(modelMatrix) * position);
          vec3 V = normalize(cameraPosition - wp.xyz);
          // Hide flashes on far hemisphere cleanly
          vFacing = smoothstep(-0.04, 0.18, dot(N, V));
          // Stronger pop on the dark/terminator hemisphere while remaining clearly visible on sunlit worlds
          float dayFactor = smoothstep(-0.14, 0.30, dot(N, normalize(uSunDir)));
          vNightBoost = mix(1.45, 0.82, dayFactor);
          vFlash = flash;
          vTemp = temp;

          vec4 mv = viewMatrix * wp;
          gl_Position = projectionMatrix * mv;
          float expand = 0.82 + flash * (aKind > 1.5 ? 1.55 : 1.32);
          gl_PointSize = aSeed.z * expand * (46.0 / max(1.0, -mv.z));
        }
      `,
      fragmentShader: `
        varying float vFlash;
        varying float vTemp;
        varying float vFacing;
        varying float vNightBoost;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0 || vFlash < 0.01 || vFacing < 0.01) discard;
          // Crisp hot core + atmospheric Mie scatter bloom
          float core = exp(-d * d * 9.5);
          float bloom = exp(-d * d * 2.8);
          float scatter = pow(max(0.0, 1.0 - d), 2.2);

          // Blackbody cooling ramp: white-gold ignition -> orange-amber -> deep cooling ember
          vec3 emberCol = vec3(0.88, 0.16, 0.02);
          vec3 amberCol = vec3(1.0, 0.56, 0.12);
          vec3 hotCol = vec3(1.0, 0.96, 0.82);

          float localTemp = clamp(vTemp * (0.48 + 0.82 * core), 0.0, 1.0);
          vec3 col = mix(emberCol, amberCol, smoothstep(0.08, 0.48, localTemp));
          col = mix(col, hotCol, smoothstep(0.56, 0.94, localTemp));

          float intensity = (core * 1.45 + bloom * 0.65 + scatter * 0.30) * vFlash * vFacing * vNightBoost;
          gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
        }
      `,
    });
    const warPoints = new THREE.Points(warGeo, warMat);
    planetMesh.add(warPoints); // Attached to planetMesh so war flashes spin WITH the continents!

    // Soft Outer Rayleigh Atmospheric Halo (feathers cleanly to 0.0 at outer edge!)
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: initialSunDir.clone() },
        uAtmoCol: { value: pTex.atmoColor.clone() },
        uDawnCol: { value: pTex.dawnColor.clone() },
      },
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uAtmoCol;
        uniform vec3 uDawnCol;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float viewDepth = max(0.0, dot(-N, V));
          float halo = pow(viewDepth, 3.8) * 1.75;
          float ndl = dot(N, normalize(uSunDir));
          float sunSide = smoothstep(-0.35, 0.65, ndl);
          float dawn = exp(-pow((ndl - 0.1) / 0.36, 2.0));
          vec3 col = mix(uAtmoCol, uDawnCol, dawn * 0.5);
          gl_FragColor = vec4(col, clamp(halo * (0.14 + 0.86 * sunSide), 0.0, 0.92));
        }
      `,
    });
    const atmoGeo = new THREE.SphereGeometry(planetRadius * 1.16, 56, 40);
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    planetGroup.add(atmoMesh);

    // Optional single/dual planetary rings matching the randomized planet's real archetype
    const ringDisposables: Array<{ dispose: () => void }> = [];
    if (pickedPlanet.hasRing || pickedPlanet.archetype === 'gas_giant') {
      const makeRing = (innerMult: number, outerMult: number, opacity: number) => {
        const inner = planetRadius * innerMult;
        const outer = planetRadius * outerMult;
        const geo = new THREE.RingGeometry(inner, outer, 96, 1);
        const rPos = geo.attributes.position;
        const rUv = geo.attributes.uv;
        for (let i = 0; i < rPos.count; i++) {
          const rx = rPos.getX(i);
          const ry = rPos.getY(i);
          rUv.setXY(i, (Math.hypot(rx, ry) - inner) / (outer - inner), 0.5);
        }
        const mat = new THREE.MeshBasicMaterial({
          map: pTex.ringTex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity,
          depthWrite: false,
          color: pTex.ringColor,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = Math.PI / 2 - 0.16;
        mesh.rotation.y = 0.22;
        planetGroup.add(mesh);
        ringDisposables.push(geo, mat);
      };
      makeRing(1.28, 1.88, 0.52);
      if (pickedPlanet.dualRing) {
        makeRing(1.98, 2.26, 0.28);
      }
    }

    // === INCREASED VOLUMETRIC SUN GODRAYS + FLARE (zero box edges!) ===
    const godrayGeo = new THREE.PlaneGeometry(92, 92);
    const godrayMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: pTex.dawnColor.clone().lerp(new THREE.Color(0xfff6dc), 0.55) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float ang = atan(p.y, p.x);
          // Multi-frequency radial crepuscular sunbeams slowly drifting around sunrise limb
          float rays1 = pow(0.5 + 0.5 * sin(ang * 11.0 + uTime * 0.08), 5.0);
          float rays2 = pow(0.5 + 0.5 * sin(ang * 17.0 - uTime * 0.05 + 1.4), 7.0);
          float rays3 = pow(0.5 + 0.5 * cos(ang * 5.0 + 0.8 + uTime * 0.03), 3.0);
          float streak = rays1 * 0.55 + rays2 * 0.45 + rays3 * 0.28;

          // Strong glow near core, smoothly dissolving to 0.0 at r = 0.98 (zero hard edges!)
          float radial = pow(max(0.0, 1.0 - r), 2.35);
          float core = exp(-r * r * 28.0) * 0.72;
          float alpha = (streak * radial * 0.85 + core) * smoothstep(1.0, 0.72, r);
          vec3 col = mix(uColor, vec3(1.0, 0.98, 0.9), clamp(core * 0.85, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.08, clamp(alpha, 0.0, 0.86));
        }
      `,
    });
    const godrayMesh = new THREE.Mesh(godrayGeo, godrayMat);
    scene.add(godrayMesh);

    const flareMat = new THREE.SpriteMaterial({
      map: pTex.flareTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.78,
    });
    const sunFlare = new THREE.Sprite(flareMat);
    sunFlare.scale.set(16.5, 16.5, 1);
    scene.add(sunFlare);

    const syncSunAnchor = () => {
      // Pin the sunrise godrays & core right on the upper-right horizon limb of the planet
      const sx = planetCenter.x + planetRadius * 0.79;
      const sy = planetCenter.y + planetRadius * 0.56;
      const sz = planetCenter.z - 2.2;
      godrayMesh.position.set(sx, sy, sz - 0.6);
      sunFlare.position.set(sx, sy, sz);
    };
    syncSunAnchor();

    // === MASSIVE 30-SHIP ARRIVING ARMADA WITH ENGINE TRAILS ===
    const fleetGroup = new THREE.Group();
    scene.add(fleetGroup);

    const trailMat = createEngineTrailMaterial(thrustPalette.core, thrustPalette.tail);
    const trailGeo = new THREE.PlaneGeometry(1.0, 1.0);
    // Shift geometry so X=0 sits right at the ship stern and X=-1 extends cleanly aft!
    trailGeo.translate(-0.5, 0, 0);
    // Flip UV.x so vUv.x = 0 at stern (X=0) and 1 at tail tip (X=-1)
    const tUv = trailGeo.attributes.uv;
    for (let i = 0; i < tUv.count; i++) {
      tUv.setX(i, 1.0 - tUv.getX(i));
    }

    const roster = MENU_FLEET_ROSTERS[arrivingFaction];
    const ships: Array<{
      model: BuiltShipModel;
      slot: FleetSlot;
      basePos: THREE.Vector3;
      spawnOffset: THREE.Vector3;
      approachYaw: number;
      approachPitch: number;
      hullLengthLocal: number;
      hullRadiusLocal: number;
    }> = [];

    const avgTarget = new THREE.Vector3();
    for (const slot of roster) {
      const built = buildShipModel(slot.unitId, arrivingFaction);
      const { sternLocalX, hullLengthLocal, halfWidthLocal, halfHeightLocal } =
        normalizeShipAndMeasureStern(built, slot.unitId, slot.targetLength * 0.88);

      // Attach crossed additive engine trails directly into EVERY real engineNozzle mouth in root space!
      if (built.engineNozzles.length > 0) {
        const trailLenBase = Math.max(hullLengthLocal * 0.68, hullLengthLocal * 0.52);
        for (const n of built.engineNozzles) {
          const r = Math.max(0.25, n.radius);
          const trailLen = Math.max(r * 11.0, trailLenBase * 0.92);
          const trailW = Math.max(r * 2.15, 0.45);
          // Slight forward tuck (+r * 0.25) embeds the trail origin flush inside the glowing thruster bell
          const ox = n.offset.x + r * 0.25;
          const oy = n.offset.y;
          const oz = n.offset.z;

          const hTrail = new THREE.Mesh(trailGeo, trailMat);
          hTrail.position.set(ox, oy, oz);
          hTrail.scale.set(trailLen, trailW, 1);
          hTrail.rotation.x = Math.PI * 0.5;
          built.root.add(hTrail);

          const vTrail = new THREE.Mesh(trailGeo, trailMat);
          vTrail.position.set(ox, oy, oz);
          vTrail.scale.set(trailLen * 0.88, trailW * 0.85, 1);
          built.root.add(vTrail);
        }
      } else {
        // Fallback anchored directly to solid hull stern (never detached behind afterburner box!)
        const trailLen = Math.max(2.0, hullLengthLocal * 0.65);
        const trailW = Math.max(0.45, halfWidthLocal * 0.68);
        const ox = sternLocalX + hullLengthLocal * 0.02;

        const hTrail = new THREE.Mesh(trailGeo, trailMat);
        hTrail.position.set(ox, 0, 0);
        hTrail.scale.set(trailLen, trailW, 1);
        hTrail.rotation.x = Math.PI * 0.5;
        built.root.add(hTrail);

        const vTrail = new THREE.Mesh(trailGeo, trailMat);
        vTrail.position.set(ox, 0, 0);
        vTrail.scale.set(trailLen * 0.88, Math.max(0.35, halfHeightLocal * 0.65), 1);
        built.root.add(vTrail);
      }

      // Sweeping formation positioned cleanly between the cropped left planet and the right-side menu
      const basePos = new THREE.Vector3(
        -0.4 + slot.offsetX * 0.74,
        -0.8 + slot.offsetY * 1.05,
        5.2 + slot.offsetZ * 0.88
      );

      // Aim gracefully toward the contested dawn limb of the planet
      const targetLook = new THREE.Vector3(
        planetCenter.x + planetRadius * 0.58,
        planetCenter.y + 2.4,
        planetCenter.z + 4.8
      );
      _fleetDir.copy(targetLook).sub(basePos).normalize();
      avgTarget.add(_fleetDir);
      const approachYaw = Math.atan2(-_fleetDir.z, _fleetDir.x);
      const approachPitch = Math.atan2(_fleetDir.y, Math.hypot(_fleetDir.x, _fleetDir.z));

      built.root.rotation.order = 'YXZ';
      built.root.rotation.y = approachYaw;
      built.root.rotation.z = approachPitch;

      const spawnOffset = _fleetDir.clone().multiplyScalar(-18 - slot.arrivalDelay * 14);
      built.root.position.copy(basePos).add(spawnOffset);

      fleetGroup.add(built.root);
      ships.push({
        model: built,
        slot,
        basePos,
        spawnOffset,
        approachYaw,
        approachPitch,
        hullLengthLocal,
        hullRadiusLocal: Math.max(halfWidthLocal, halfHeightLocal),
      });
    }
    avgTarget.normalize();

    // === LOCALIZED HYPERSPACE JUMP STREAKS (ONLY around each ship, disappears after 2.0s!) ===
    const streaksPerShip = 10;
    const headColor = new THREE.Color(thrustPalette.core).lerp(new THREE.Color(0xffffff), 0.65);
    const tailColor = new THREE.Color(thrustPalette.tail).lerp(new THREE.Color(0x60a5fa), 0.38);

    const localHyperMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shipHyperDisposables: THREE.BufferGeometry[] = [];
    const shipHyperGroups: Array<{ seg: THREE.LineSegments; driftPerSec: number }> = [];

    for (let sIdx = 0; sIdx < ships.length; sIdx++) {
      const entry = ships[sIdx];
      const shipLenLocal = Math.max(2, entry.hullLengthLocal);
      const shipRadLocal = Math.max(0.8, entry.hullRadiusLocal * 1.15);

      const posArr = new Float32Array(streaksPerShip * 6);
      const colArr = new Float32Array(streaksPerShip * 6);
      for (let k = 0; k < streaksPerShip; k++) {
        const ang = (k / streaksPerShip) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const rad = shipRadLocal * (0.95 + Math.random() * 0.85);
        const ry = Math.sin(ang) * rad;
        const rz = Math.cos(ang) * rad;
        const headX = shipLenLocal * (0.35 + Math.random() * 0.55);
        const tailX = headX - shipLenLocal * (1.5 + Math.random() * 1.9);

        posArr[k * 6] = headX;
        posArr[k * 6 + 1] = ry;
        posArr[k * 6 + 2] = rz;
        posArr[k * 6 + 3] = tailX;
        posArr[k * 6 + 4] = ry;
        posArr[k * 6 + 5] = rz;

        const bright = 0.65 + Math.random() * 0.35;
        colArr[k * 6] = headColor.r * bright;
        colArr[k * 6 + 1] = headColor.g * bright;
        colArr[k * 6 + 2] = headColor.b * bright;
        colArr[k * 6 + 3] = tailColor.r * bright * 0.05;
        colArr[k * 6 + 4] = tailColor.g * bright * 0.05;
        colArr[k * 6 + 5] = tailColor.b * bright * 0.05;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      const segs = new THREE.LineSegments(geo, localHyperMat);
      entry.model.root.add(segs);
      shipHyperDisposables.push(geo);
      shipHyperGroups.push({ seg: segs, driftPerSec: shipLenLocal * 0.55 });
    }

    // Subtle cursor-driven camera parallax (zero React re-renders)
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / (window.innerWidth || 1) - 0.5) * 2;
      pointerTarget.y = (e.clientY / (window.innerHeight || 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      updatePlanetFraming(nw, nh);
      planetGroup.position.copy(planetCenter);
      syncSunAnchor();
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    const startTime = performance.now();
    let lastNow = startTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const elapsed = (now - startTime) * 0.001;

      // Damped mouse camera drift
      const damp = 1 - Math.exp(-3.5 * dt);
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * damp;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * damp;

      camera.position.set(
        pointerCurrent.x * 1.25 + Math.sin(elapsed * 0.14) * 0.3,
        -pointerCurrent.y * 0.72 + Math.cos(elapsed * 0.11) * 0.22,
        camZ
      );
      camera.lookAt(pointerCurrent.x * 0.38, -pointerCurrent.y * 0.22, planetZ);

      // Slow planetary spin revolving into dawn
      planetMesh.rotation.y = elapsed * 0.022 + 0.7;
      stars.rotation.y = elapsed * 0.0025;

      // Update shaders — balanced day/night hemispheres + crisp golden dawn terminator
      const sunSweep = Math.sin(elapsed * 0.045) * 0.12;
      _sunDir.set(0.84, 0.3, -0.36 + sunSweep).normalize();
      planetMat.uniforms.uSunDir.value.copy(_sunDir);
      atmoMat.uniforms.uSunDir.value.copy(_sunDir);
      sunLight.position.copy(_sunDir).multiplyScalar(38);
      warMat.uniforms.uTime.value = elapsed;
      warMat.uniforms.uSunDir.value.copy(_sunDir);
      godrayMat.uniforms.uTime.value = elapsed;
      trailMat.uniforms.uTime.value = elapsed;

      // Engine trail flares hotter during initial hyperspace deceleration, settles to glowing cruise burn
      const arrivalBurn = 0.78 + Math.exp(-elapsed * 0.55) * 0.75;
      trailMat.uniforms.uBoost.value = arrivalBurn;

      // Breathing pulse on sunrise flare
      const flareScale = 16.0 + Math.sin(elapsed * 0.9) * 1.1;
      sunFlare.scale.set(flareScale, flareScale, 1);

      // Localized per-ship hyperspace wake streaks: bright on arrival, fade out & disappear strictly after 2.0s!
      const hyperOpacity = elapsed < 2.0 ? Math.max(0, 1.0 - Math.pow(elapsed / 2.0, 2.2)) : 0;
      localHyperMat.opacity = hyperOpacity * 0.92;
      const showHyper = elapsed < 2.0;
      for (let i = 0; i < shipHyperGroups.length; i++) {
        const { seg, driftPerSec } = shipHyperGroups[i];
        seg.visible = showHyper;
        if (showHyper) {
          seg.position.x = -elapsed * driftPerSec;
        }
      }

      // Massive fleet smooth hyperspace exit + slow cruise toward the contested planet
      const marchCycle = (elapsed * 0.46) % 34;
      for (let i = 0; i < ships.length; i++) {
        const entry = ships[i];
        const tLocal = Math.max(0, elapsed - entry.slot.arrivalDelay);
        const arrivalEase = 1 - Math.exp(-tLocal * 0.85);
        const bob = Math.sin(elapsed * 0.65 + entry.slot.bobPhase) * entry.slot.bobAmp;
        const driftForward = marchCycle * 0.34;

        const fx = Math.cos(entry.approachYaw);
        const fz = -Math.sin(entry.approachYaw);
        const fy = Math.sin(entry.approachPitch);

        entry.model.root.position.set(
          entry.basePos.x + entry.spawnOffset.x * (1 - arrivalEase) + fx * driftForward,
          entry.basePos.y + entry.spawnOffset.y * (1 - arrivalEase) + fy * driftForward + bob,
          entry.basePos.z + entry.spawnOffset.z * (1 - arrivalEase) + fz * driftForward
        );
        entry.model.root.rotation.x = Math.sin(elapsed * 0.38 + entry.slot.bobPhase) * 0.024;
        entry.model.root.rotation.y = entry.approachYaw;
        entry.model.root.rotation.z = entry.approachPitch;

        const glowPulse = 0.9 + 0.16 * Math.sin(elapsed * 4.5 + i * 1.1);
        for (const eg of entry.model.engineGlows) {
          eg.scale.z = glowPulse;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);

      // Dispose strictly locally owned resources (never corrupt shared cached faction ship materials!)
      starGeo.dispose();
      starMat.dispose();
      planetGeo.dispose();
      planetMat.dispose();
      warGeo.dispose();
      warMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      godrayGeo.dispose();
      godrayMat.dispose();
      flareMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      localHyperMat.dispose();
      for (const g of shipHyperDisposables) g.dispose();
      for (const d of ringDisposables) d.dispose();
      pTex.albedo.dispose();
      pTex.heightMap.dispose();
      pTex.specMask.dispose();
      pTex.emissive.dispose();
      pTex.ringTex.dispose();
      pTex.flareTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="main-menu-3d-backdrop"
      className="fixed inset-0 w-full h-full pointer-events-none"
    />
  );
}
