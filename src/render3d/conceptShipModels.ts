import * as THREE from 'three';
import type { UnitDef } from '../data/types';

/** Minimal material pack shape matching shipModels.ts FactionMaterialPack. */
export interface ConceptMaterialPack {
  hull: THREE.MeshStandardMaterial;
  hullDark: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshBasicMaterial;
  engineGlow: THREE.MeshBasicMaterial;
  energyAccent: THREE.MeshBasicMaterial;
  empGlow: THREE.MeshBasicMaterial;
  turretMetal: THREE.MeshStandardMaterial;
  cockpit?: THREE.Material;
  isThanaric: boolean;
}

type BuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
) => void;

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  parent: THREE.Group,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addEngineCluster(
  parent: THREE.Group,
  glows: THREE.Mesh[],
  mats: ConceptMaterialPack,
  xStern: number,
  y: number,
  zOffsets: number[],
  w = 2.6,
  h = 2.2,
  d = 2.6,
): void {
  for (const z of zOffsets) {
    box(d * 1.4, h * 1.15, w * 1.15, xStern + d * 0.4, y, z, mats.hullDark, parent);
    const g = box(d * 0.55, h * 0.72, w * 0.72, xStern - d * 0.35, y, z, mats.engineGlow, parent);
    glows.push(g);
  }
}

function addCommandBridge(
  parent: THREE.Group,
  mats: ConceptMaterialPack,
  x: number,
  deckY: number,
  z: number,
  scale = 1,
  tall = false,
): void {
  const h1 = 2.8 * scale;
  const h2 = (tall ? 3.2 : 2.2) * scale;
  const h3 = (tall ? 2.4 : 1.6) * scale;
  box(10 * scale, h1, 8.5 * scale, x, deckY + h1 / 2, z, mats.hullDark, parent);
  box(7.2 * scale, h2, 6.2 * scale, x - 0.6 * scale, deckY + h1 + h2 / 2, z, mats.hull, parent);
  box(4.8 * scale, h3, 5.2 * scale, x - 0.4 * scale, deckY + h1 + h2 + h3 / 2, z, mats.hullDark, parent);
  // Forward bridge viewport strip sitting cleanly on the front face
  box(0.5 * scale, 0.7 * scale, 4.4 * scale, x + 2.1 * scale, deckY + h1 + h2 + h3 * 0.55, z, mats.windowGlow, parent);
  // Sensor mast
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.42 * scale, (tall ? 4.8 : 2.8) * scale, 6),
    mats.trim,
  );
  mast.position.set(x - 0.8 * scale, deckY + h1 + h2 + h3 + (tall ? 2.4 : 1.4) * scale, z);
  parent.add(mast);
}

function addFlightDeckRunway(
  parent: THREE.Group,
  mats: ConceptMaterialPack,
  length: number,
  width: number,
  deckY: number,
  zCenter: number,
  stripeColorMat: THREE.Material,
): void {
  box(length, 0.55, width, 0, deckY + 0.28, zCenter, mats.deck, parent);
  // Painted / glowing launch guide rails along the runway
  box(length * 0.88, 0.16, 0.85, length * 0.02, deckY + 0.62, zCenter - width * 0.24, stripeColorMat, parent);
  box(length * 0.88, 0.16, 0.85, length * 0.02, deckY + 0.62, zCenter + width * 0.24, stripeColorMat, parent);
  // Armored edge trim curbs
  box(length * 0.96, 0.72, 1.1, 0, deckY + 0.4, zCenter - width / 2 + 0.55, mats.trim, parent);
  box(length * 0.96, 0.72, 1.1, 0, deckY + 0.4, zCenter + width / 2 - 0.55, mats.trim, parent);
}

function addHullWindows(
  parent: THREE.Group,
  mats: ConceptMaterialPack,
  xStart: number,
  xEnd: number,
  y: number,
  zHalf: number,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    const x = xStart + (xEnd - xStart) * t;
    box(2.2, 0.5, 0.28, x, y, -zHalf, mats.windowGlow, parent);
    box(2.2, 0.5, 0.28, x, y, zHalf, mats.windowGlow, parent);
  }
}

/**
 * Exact non-overlapping unscaled turret deck height for each concept ship.
 * Placed cleanly above the flat weapon deck and well away from elevated bridges/engines.
 */
export function getConceptShipTurretDeckY(unitId: string): number | null {
  switch (unitId) {
    case 'solaria': return 4.6;
    case 'cyrus': return 4.8;
    case 'astra': return 4.5;
    case 'zephyr': return 4.8;
    case 'halcyon': return 5.4;
    case 'altair': return 5.8;
    case 'orion': return 6.2;
    case 'meridian': return 6.8;
    case 'valk': return 5.0;
    case 'morgath': return 4.9;
    case 'thorax': return 5.5;
    case 'gorath': return 6.0;
    case 'krell': return 6.1;
    case 'tarkan': return 5.0;
    case 'skaar': return 6.8;
    case 'voran': return 7.4;
    default: return null;
  }
}

export const CONCEPT_SHIP_BUILDERS: Record<string, BuilderFn> = {
  // ======================= VANATI REPUBLIC =======================
  solaria: (_u, body, mats, glows) => {
    // Sleek split-bow railgun artillery cruiser
    box(52, 6.2, 22, -16, 0, 0, mats.hull, body);
    // Split twin forward accelerator prongs framing central energy rail channel
    box(50, 5.2, 6.8, 28, -0.2, -7.8, mats.hull, body);
    box(50, 5.2, 6.8, 28, -0.2, 7.8, mats.hull, body);
    box(46, 2.2, 3.6, 24, 0.2, 0, mats.hullDark, body);
    box(40, 1.1, 1.2, 26, 1.1, 0, mats.energyAccent, body);
    // Accent stripes along flanks
    box(38, 1.4, 23.0, -14, 1.5, 0, mats.accent, body);
    // Raised aft weapon deck & bridge well clear of forward gun mount (x=38)
    box(34, 2.4, 17, -18, 3.4, 0, mats.hullDark, body);
    addCommandBridge(body, mats, -26, 4.6, 0, 0.95, true);
    // Outboard flared engine nacelles
    box(24, 5.8, 6.6, -34, 0.2, -14.2, mats.hull, body);
    box(24, 5.8, 6.6, -34, 0.2, 14.2, mats.hull, body);
    addEngineCluster(body, glows, mats, -48, 0.2, [-14.2, -5.2, 5.2, 14.2], 3.2, 2.8, 2.8);
    addHullWindows(body, mats, -30, 8, 1.6, 11.2, 6);
  },

  cyrus: (_u, body, mats, glows) => {
    // Classic angular Vanati heavy escort cruiser
    box(66, 6.8, 24, -4, 0, 0, mats.hull, body);
    // Angled armored prow
    const prow = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 15.5, 32, 4), mats.hull);
    prow.rotation.z = -Math.PI / 2;
    prow.rotation.x = Math.PI / 4;
    prow.scale.set(1, 0.44, 1.12);
    prow.position.set(36, -0.2, 0);
    body.add(prow);
    box(52, 1.4, 25.0, -2, 1.6, 0, mats.accent, body);
    // Side armored sponsons
    box(28, 4.8, 5.2, 4, 0, -14.8, mats.hullDark, body);
    box(28, 4.8, 5.2, 4, 0, 14.8, mats.hullDark, body);
    // Flat deck + bridge placed at stern-center so turrets at x=28, 4, -22 stay clear
    box(46, 2.2, 18, -6, 3.7, 0, mats.hull, body);
    addCommandBridge(body, mats, -34, 4.4, 0, 1.0, true);
    addEngineCluster(body, glows, mats, -46, 0, [-9.5, 0, 9.5], 3.6, 3.0, 2.8);
    addHullWindows(body, mats, -26, 22, 1.8, 12.2, 7);
  },

  astra: (_u, body, mats, glows) => {
    // Asymmetrical flat-deck strike carrier with starboard island bridge
    box(112, 7.2, 44, -2, -0.5, 0, mats.hull, body);
    // Slight forward bevel
    box(18, 5.4, 34, 54, -0.6, 0, mats.hullDark, body);
    // Illuminated ventral hangar glow bays on port side
    box(28, 2.6, 1.4, -4, -1.6, -22.2, mats.energyAccent, body);
    // Main flat runway on port-center leaving starboard island completely separate
    addFlightDeckRunway(body, mats, 108, 30, 3.1, -6.5, mats.energyAccent);
    // Starboard command island tower
    box(26, 1.6, 11, -10, 3.9, 17, mats.hullDark, body);
    addCommandBridge(body, mats, -12, 4.7, 17, 1.05, true);
    // Accent stripes
    box(92, 1.4, 45.0, -4, 0.8, 0, mats.accent, body);
    addEngineCluster(body, glows, mats, -60, -0.5, [-15, -5, 5, 15], 4.2, 3.2, 3.2);
  },

  zephyr: (_u, body, mats, glows) => {
    // Massive dual-runway fleet supercarrier
    box(134, 8.2, 54, -2, -0.8, 0, mats.hull, body);
    box(16, 6.2, 44, 66, -1.0, 0, mats.hullDark, body);
    // Dual illuminated launch runways
    addFlightDeckRunway(body, mats, 128, 19, 3.4, -13, mats.energyAccent);
    addFlightDeckRunway(body, mats, 128, 19, 3.4, 13, mats.energyAccent);
    // Narrow armored spine + tall starboard command bridge
    box(116, 1.8, 5.2, -2, 3.8, 0, mats.hullDark, body);
    addCommandBridge(body, mats, -22, 4.7, 18, 1.2, true);
    // Hangar side vents
    box(36, 3.0, 1.2, 8, -1.8, -27.2, mats.energyAccent, body);
    box(36, 3.0, 1.2, 8, -1.8, 27.2, mats.energyAccent, body);
    addEngineCluster(body, glows, mats, -72, -0.8, [-20, -10, 0, 10, 20], 4.6, 3.8, 3.6);
    addHullWindows(body, mats, -48, 42, 0.6, 27.2, 9);
  },

  halcyon: (_u, body, mats, glows) => {
    // Sleek battlecruiser with twin oversized outboard ion engine nacelles
    box(108, 8.2, 28, 4, 0, 0, mats.hull, body);
    // Armored split bow rail channel
    box(24, 6.6, 6.5, 58, -0.2, -7.8, mats.hull, body);
    box(24, 6.6, 6.5, 58, -0.2, 7.8, mats.hull, body);
    box(20, 2.4, 4.2, 54, 0, 0, mats.energyAccent, body);
    // Accent deck strip
    box(86, 2.6, 22, -2, 4.1, 0, mats.hullDark, body);
    box(78, 1.4, 29.0, 4, 1.8, 0, mats.accent, body);
    // Twin huge outboard ion-thrust nacelles clearly separated by struts
    for (const side of [-1, 1]) {
      box(16, 4.2, 8.5, -24, 0.2, side * 16.5, mats.hullDark, body);
      box(44, 9.2, 10.2, -32, 0.4, side * 22.8, mats.hull, body);
      box(40, 2.2, 10.8, -32, 2.6, side * 22.8, mats.accent, body);
      const glowRing = box(2.4, 6.4, 6.8, -54.8, 0.4, side * 22.8, mats.engineGlow, body);
      glows.push(glowRing);
    }
    addCommandBridge(body, mats, -40, 5.2, 0, 1.15, true);
    addEngineCluster(body, glows, mats, -52, 0, [-7, 7], 4.0, 3.4, 3.0);
    addHullWindows(body, mats, -32, 34, 1.6, 14.2, 8);
  },

  altair: (_u, body, mats, glows) => {
    // Broad-shouldered Vanati dreadnought with angled wing sponsons
    box(114, 9.2, 34, -2, 0, 0, mats.hull, body);
    // Split heavy bow hull
    box(32, 7.2, 9.5, 56, -0.3, -9.2, mats.hull, body);
    box(32, 7.2, 9.5, 56, -0.3, 9.2, mats.hull, body);
    box(24, 3.2, 5.0, 52, 0, 0, mats.energyAccent, body);
    // Wide armored shoulder wing-sponsons
    for (const side of [-1, 1]) {
      box(46, 6.2, 12.5, -14, -0.4, side * 21.8, mats.hullDark, body);
      box(38, 2.0, 10.5, -14, 3.0, side * 21.8, mats.accent, body);
    }
    // Flat stepped weapon deck well clear of rear bridge
    box(76, 2.8, 26, 2, 4.4, 0, mats.hullDark, body);
    addCommandBridge(body, mats, -44, 5.6, 0, 1.28, true);
    addEngineCluster(body, glows, mats, -64, 0, [-19, -8, 8, 19], 4.6, 3.8, 3.6);
    addHullWindows(body, mats, -38, 38, 1.8, 17.2, 9);
  },

  orion: (_u, body, mats, glows) => {
    // Double-prowed Admiral command battleship
    box(118, 9.6, 40, -6, 0, 0, mats.hull, body);
    // Iconic sleek double-prong command bow
    box(46, 7.6, 10.2, 52, -0.2, -10.8, mats.hull, body);
    box(46, 7.6, 10.2, 52, -0.2, 10.8, mats.hull, body);
    box(36, 3.0, 4.8, 48, 0.3, 0, mats.hullDark, body);
    box(32, 1.4, 2.2, 50, 1.6, 0, mats.energyAccent, body);
    // Stepped armored dorsal superstructure
    box(78, 3.0, 28, -4, 4.8, 0, mats.hullDark, body);
    box(106, 1.8, 41.2, -4, 1.6, 0, mats.accent, body);
    // Elevated admiral spire bridge positioned cleanly aft of turrets
    addCommandBridge(body, mats, -46, 6.2, 0, 1.4, true);
    // Quad-pod armored engine bank
    addEngineCluster(body, glows, mats, -68, 0.4, [-16, -6, 6, 16], 5.0, 4.2, 4.0);
    addHullWindows(body, mats, -42, 40, 2.2, 20.3, 10);
  },

  meridian: (_u, body, mats, glows) => {
    // Apex Vanati Super-Dreadnought — monumental stepped wedge flagship
    box(134, 11.2, 48, -6, 0, 0, mats.hull, body);
    // Twin massive armored accelerator prongs framing supercannon throat
    box(48, 9.0, 12.2, 62, -0.2, -12.6, mats.hull, body);
    box(48, 9.0, 12.2, 62, -0.2, 12.6, mats.hull, body);
    box(44, 4.6, 5.2, 58, 0, 0, mats.hullDark, body);
    box(42, 2.2, 3.0, 62, 0, 0, mats.energyAccent, body);
    // Broadside armored blisters
    box(66, 6.8, 6.2, -6, -0.4, -26.8, mats.hullDark, body);
    box(66, 6.8, 6.2, -6, -0.4, 26.8, mats.hullDark, body);
    // Stepped armored dorsal deck & trim
    box(92, 3.4, 34, -4, 5.2, 0, mats.hullDark, body);
    box(118, 2.0, 49.0, -4, 2.0, 0, mats.accent, body);
    // Sovereign tower placed behind all forward/mid turrets
    addCommandBridge(body, mats, -54, 6.8, 0, 1.55, true);
    addEngineCluster(body, glows, mats, -76, 0, [-20, -10, 0, 10, 20], 5.4, 4.8, 4.4);
    addHullWindows(body, mats, -48, 48, 2.8, 24.3, 12);
  },

  // ======================= THANARIC EMPIRE =======================
  valk: (_u, body, mats, glows) => {
    // Chunky slab-armored VLS missile cruiser
    box(94, 8.6, 32, 0, 0, 0, mats.hull, body);
    // Ribbed vertical-launch missile silo blocks along dorsal hull
    for (let x = -22; x <= 28; x += 12) {
      box(9.2, 2.6, 12, x, 4.5, -7.8, mats.hullDark, body);
      box(9.2, 2.6, 12, x, 4.5, 7.8, mats.hullDark, body);
      box(7.2, 0.4, 9.6, x, 5.9, -7.8, mats.accent, body);
      box(7.2, 0.4, 9.6, x, 5.9, 7.8, mats.accent, body);
    }
    // Armored nose ram & crimson hazard stripe
    box(14, 7.2, 26, 48, -0.4, 0, mats.hullDark, body);
    box(86, 1.8, 33.0, 0, 1.4, 0, mats.accent, body);
    addCommandBridge(body, mats, -38, 4.4, 0, 0.95, false);
    addEngineCluster(body, glows, mats, -50, 0, [-10, 0, 10], 4.2, 3.6, 3.4);
  },

  morgath: (_u, body, mats, glows) => {
    // Industrial armored fleet tender with cargo pods & overhead gantry cranes
    box(102, 7.4, 38, -2, -1.0, 0, mats.hullDark, body);
    // Six massive armored cargo containers seated cleanly along port & starboard bays
    for (const x of [-20, 4, 28]) {
      for (const side of [-1, 1]) {
        box(18, 6.2, 13.5, x, 2.4, side * 10.5, mats.hull, body);
        box(18.6, 1.1, 14.0, x, 2.6, side * 10.5, mats.accent, body);
      }
    }
    // Overhead yellow/trim industrial gantry bridge frames clearing containers
    for (const x of [-8, 16]) {
      box(2.2, 8.8, 2.2, x, 3.4, -18.2, mats.trim, body);
      box(2.2, 8.8, 2.2, x, 3.4, 18.2, mats.trim, body);
      box(2.2, 1.8, 38.6, x, 8.0, 0, mats.trim, body);
    }
    addCommandBridge(body, mats, -42, 3.0, 0, 1.1, true);
    addEngineCluster(body, glows, mats, -55, -0.4, [-12, 0, 12], 4.4, 3.8, 3.4);
  },

  thorax: (_u, body, mats, glows) => {
    // Heavy twin-jaw armored siege destroyer cradling crimson spinal cannon
    box(76, 9.2, 40, -18, 0, 0, mats.hull, body);
    // Twin thick armored forward jaw prongs
    box(46, 8.2, 12.2, 36, -0.2, -13.2, mats.hull, body);
    box(46, 8.2, 12.2, 36, -0.2, 13.2, mats.hull, body);
    // Crimson inner jaw radiator strips
    box(40, 3.8, 1.4, 36, 0, -6.6, mats.energyAccent, body);
    box(40, 3.8, 1.4, 36, 0, 6.6, mats.energyAccent, body);
    // Glowing spinal siege emitter core
    box(24, 5.2, 7.6, 26, 0, 0, mats.hullDark, body);
    box(16, 3.4, 4.6, 36, 0, 0, mats.engineGlow, body);
    // Heavy armored crimson stripes & flank sponsons
    box(66, 2.0, 42.0, -18, 2.0, 0, mats.accent, body);
    addCommandBridge(body, mats, -42, 4.8, 0, 1.1, false);
    addEngineCluster(body, glows, mats, -59, 0, [-14, -4, 4, 14], 4.4, 3.8, 3.6);
  },

  gorath: (_u, body, mats, glows) => {
    // Heavy slab-armored broadside battlecruiser
    box(118, 10.2, 42, -2, 0, 0, mats.hull, body);
    box(22, 8.4, 32, 58, -0.2, 0, mats.hullDark, body);
    // Heavy stepped broadside armor belts
    box(86, 4.2, 46.5, -4, -0.4, 0, mats.hullDark, body);
    box(92, 1.8, 47.0, -4, 2.1, 0, mats.accent, body);
    // Weapon deck flat top clear of rear citadel
    box(82, 2.4, 30, 4, 4.8, 0, mats.hullDark, body);
    addCommandBridge(body, mats, -46, 5.2, 0, 1.25, true);
    addEngineCluster(body, glows, mats, -64, 0, [-15, -5, 5, 15], 4.8, 4.2, 3.8);
    addHullWindows(body, mats, -40, 38, 2.8, 23.4, 8);
  },

  krell: (_u, body, mats, glows) => {
    // Twin-prow armored dreadnought-battlecruiser with heavy ribbed casemates
    box(92, 10.2, 44, -14, 0, 0, mats.hull, body);
    // Chunky twin-forked armored prow blocks
    box(46, 8.6, 13.5, 42, -0.2, -13.0, mats.hull, body);
    box(46, 8.6, 13.5, 42, -0.2, 13.0, mats.hull, body);
    box(40, 1.8, 14.2, 42, 2.4, -13.0, mats.accent, body);
    box(40, 1.8, 14.2, 42, 2.4, 13.0, mats.accent, body);
    // Armored rib bulkheads along sides
    for (let x = -40; x <= 14; x += 14) {
      box(6.2, 10.8, 47.8, x, 0, 0, mats.hullDark, body);
    }
    box(76, 2.6, 30, -6, 4.8, 0, mats.hullDark, body);
    addCommandBridge(body, mats, -48, 5.4, 0, 1.28, true);
    addEngineCluster(body, glows, mats, -64, 0, [-16, -6, 6, 16], 5.0, 4.4, 3.8);
  },

  tarkan: (_u, body, mats, glows) => {
    // Catamaran twin-prow armored carrier with bold crimson launch stripe
    box(134, 8.8, 56, -2, -0.8, 0, mats.hullDark, body);
    // Wide armored flat carrier deck
    addFlightDeckRunway(body, mats, 128, 34, 3.6, -7.5, mats.accent);
    // Centerline glowing crimson runway light strip
    box(118, 0.22, 1.2, 2, 4.28, -7.5, mats.engineGlow, body);
    // Starboard heavy armored citadel island
    box(38, 3.4, 14, -16, 4.8, 19, mats.hull, body);
    addCommandBridge(body, mats, -18, 6.5, 19, 1.18, true);
    // Bold armored side skirts
    box(112, 5.2, 58.2, -4, -1.2, 0, mats.hull, body);
    box(100, 1.4, 58.8, -4, 0.8, 0, mats.accent, body);
    addEngineCluster(body, glows, mats, -72, -0.4, [-21, -11, 0, 11, 21], 4.8, 4.0, 3.8);
  },

  skaar: (_u, body, mats, glows) => {
    // Ultra-chunky layered brick dreadnought
    box(132, 11.4, 50, -4, 0, 0, mats.hull, body);
    // Blunt armored siege prow with crimson vents
    box(20, 9.6, 40, 64, -0.2, 0, mats.hullDark, body);
    box(4, 5.2, 22, 74.2, 0, 0, mats.engineGlow, body);
    // Tiered upper armor casemate belt
    box(102, 4.0, 38, -2, 5.0, 0, mats.hullDark, body);
    box(118, 2.2, 52.0, -4, 1.8, 0, mats.accent, body);
    // Massive outboard reactor blocks
    for (const side of [-1, 1]) {
      box(48, 8.6, 8.6, -26, 0.4, side * 27.6, mats.hullDark, body);
      box(32, 2.8, 9.2, -26, 1.2, side * 27.6, mats.energyAccent, body);
    }
    addCommandBridge(body, mats, -52, 6.8, 0, 1.4, true);
    addEngineCluster(body, glows, mats, -74, 0, [-20, -10, 0, 10, 20], 5.2, 4.6, 4.2);
  },

  voran: (_u, body, mats, glows) => {
    // Monumental Sovereign Super-Dreadnought Imperial flagship
    box(142, 12.6, 54, -8, 0, 0, mats.hull, body);
    // Massive twin-jaw armored prow cradling the Sovereign Siege Supercannon
    box(48, 10.6, 14.5, 62, -0.2, -14.8, mats.hull, body);
    box(48, 10.6, 14.5, 62, -0.2, 14.8, mats.hull, body);
    box(42, 6.4, 7.6, 56, 0, 0, mats.hullDark, body);
    box(34, 3.6, 4.2, 68, 0, 0, mats.engineGlow, body);
    // Layered citadel side armor blocks
    for (const side of [-1, 1]) {
      box(78, 8.4, 8.5, -16, 0, side * 29.8, mats.hullDark, body);
      box(72, 2.2, 9.2, -16, 2.8, side * 29.8, mats.accent, body);
    }
    // Raised armored weapon deck
    box(96, 3.6, 38, -4, 5.6, 0, mats.hullDark, body);
    box(122, 2.4, 55.6, -6, 2.4, 0, mats.accent, body);
    // Towering Sovereign command citadel well clear of every turret
    addCommandBridge(body, mats, -58, 7.4, 0, 1.65, true);
    addEngineCluster(body, glows, mats, -82, 0.2, [-24, -12, 0, 12, 24], 5.8, 5.2, 4.6);
    addHullWindows(body, mats, -52, 44, 3.2, 27.3, 12);
  },
};
