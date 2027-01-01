import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ShipRoleDecal } from './proceduralTextures';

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

/**
 * Shared hero ship building toolkit passed directly from shipModels.ts so all
 * concept and command ships share the exact same beveled extrusions, decals,
 * bridge citadels, casemates, radar dishes, runways, and Mach afterburners
 * as the original flagship models (Mars, Imperator, Alpha).
 */
export interface HeroBuilderKit {
  addEngine: (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    len: number,
  ) => void;
  makeExtrudedPolyXZ: (
    pts: [number, number][],
    thickness: number,
    bevel?: number,
  ) => THREE.BufferGeometry;
  makeExtrudedSymHull: (
    halfPts: [number, number][],
    thickness: number,
    bevelSize?: number,
    bevelThickness?: number,
  ) => THREE.BufferGeometry;
  addBridgeTower: (
    parent: THREE.Object3D,
    x: number,
    yBase: number,
    z: number,
    len: number,
    width: number,
    height: number,
  ) => void;
  addBroadsideCasemates: (
    parent: THREE.Object3D,
    xStart: number,
    xEnd: number,
    y: number,
    zHalf: number,
    count: number,
    scale?: number,
  ) => void;
  addRadiatorFin: (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    len: number,
    height: number,
  ) => void;
  addRadarDish: (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale?: number,
  ) => void;
  addWindowStrip: (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    lenX: number,
    count: number,
    height?: number,
  ) => void;
  addVentralKeel: (
    parent: THREE.Object3D,
    len: number,
    depth: number,
    width: number,
    x: number,
    yTop: number,
  ) => void;
  addDecalPlate: (
    parent: THREE.Object3D,
    tex: THREE.CanvasTexture,
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotY?: number,
    opaque?: boolean,
  ) => THREE.Mesh;
  addSideDecalPlate: (
    parent: THREE.Object3D,
    tex: THREE.CanvasTexture,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    side: 1 | -1,
  ) => THREE.Mesh;
  getFactionDecal: (kind?: 'emblem') => THREE.CanvasTexture;
  getRoleCrest: (role: ShipRoleDecal) => THREE.CanvasTexture;
  getStrip: (kind: 'chevron' | 'pennant' | 'reactor_warn') => THREE.CanvasTexture;
  getHullId: (code: string, sublabel?: string) => THREE.CanvasTexture;
  getRunwayTex: (bayCode?: string) => THREE.CanvasTexture;
}

type BuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
) => void;

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  parent: THREE.Object3D,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/**
 * Exact non-overlapping unscaled turret deck height for each concept ship.
 * Synced carefully to sit flush on top of each beveled armor hull/deck.
 */
export function getConceptShipTurretDeckY(unitId: string): number | null {
  switch (unitId) {
    case 'solaria': return 4.2;
    case 'cyrus': return 4.0;
    case 'astra': return 5.2;
    case 'zephyr': return 5.4;
    case 'halcyon': return 4.8;
    case 'altair': return 5.6;
    case 'orion': return 6.0;
    case 'meridian': return 6.6;
    case 'valk': return 5.4;
    case 'morgath': return 4.9;
    case 'thorax': return 5.8;
    case 'gorath': return 6.4;
    case 'krell': return 6.6;
    case 'tarkan': return 5.2;
    case 'skaar': return 7.2;
    case 'voran': return 9.1;
    default: return null;
  }
}

/** Sleek curved Vanati Republic holo-dome command bridge matching Republic Command Vessel. */
function addVanatiHoloDome(
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  x: number,
  yBase: number,
  z: number,
  scale: number,
  withHaloRing = true,
  withMast = true,
): void {
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(5.0 * scale, 6.4 * scale, 2.2 * scale, 16),
    mats.hullDark,
  );
  plinth.position.set(x, yBase + 1.1 * scale, z);
  body.add(plinth);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(5.5 * scale, 5.5 * scale, 0.52 * scale, 16),
    mats.trim,
  );
  collar.position.set(x, yBase + 2.0 * scale, z);
  body.add(collar);

  const domeMat = mats.cockpit ?? mats.energyAccent;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.9 * scale, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    domeMat,
  );
  dome.position.set(x, yBase + 2.2 * scale, z);
  body.add(dome);

  if (withHaloRing) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(6.1 * scale, 0.36 * scale, 10, 32),
      mats.energyAccent,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, yBase + 2.35 * scale, z);
    body.add(ring);
    glows.push(ring);
  }

  if (withMast) {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 * scale, 0.42 * scale, 6.6 * scale, 8),
      mats.trim,
    );
    mast.position.set(x, yBase + 6.4 * scale, z);
    body.add(mast);
  }

  // Forward observation slit strip
  box(1.1 * scale, 0.72 * scale, 4.4 * scale, x + 4.9 * scale, yBase + 1.2 * scale, z, mats.windowGlow, body);
}

/** Add a sleek tapered Vanati Republic wing outrigger nacelle on swept pylons. */
function addVanatiOutrigger(
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
  side: 1 | -1,
  zCenter: number,
  xFront: number,
  xBack: number,
  halfWidth: number,
  thickness: number,
  pylonXFront: number,
  pylonXBack: number,
  zInnerAttach: number,
  withEngine = true,
): void {
  const s = side;
  const zIn = zCenter - s * halfWidth;
  const zOut = zCenter + s * halfWidth;
  const len = xFront - xBack;

  // Swept aerodynamic pylon strut
  const pylonPts: [number, number][] = [
    [pylonXFront, zInnerAttach],
    [pylonXFront - len * 0.14, zIn],
    [pylonXBack - len * 0.08, zIn],
    [pylonXBack, zInnerAttach],
  ];
  if (s < 0) pylonPts.reverse();
  const pylon = new THREE.Mesh(kit.makeExtrudedPolyXZ(pylonPts, thickness * 0.56, 0.42), mats.hullDark);
  pylon.position.y = -0.2;
  body.add(pylon);

  // Sleek needle-tipped outrigger fuselage
  const nacellePts: [number, number][] = [
    [xFront, zCenter],
    [xFront - len * 0.24, zOut],
    [xBack + len * 0.16, zOut],
    [xBack, zCenter + s * halfWidth * 0.25],
    [xBack + len * 0.04, zIn],
    [xFront - len * 0.30, zIn],
  ];
  if (s < 0) nacellePts.reverse();
  const nacelle = new THREE.Mesh(kit.makeExtrudedPolyXZ(nacellePts, thickness, 0.55), mats.hull);
  nacelle.position.y = 0.15;
  body.add(nacelle);

  // Dark slate dorsal inlay + glowing cyan conduit rail
  const cx = (xFront + xBack) * 0.5;
  box(len * 0.62, 0.5, halfWidth * 0.96, cx - len * 0.04, thickness * 0.5 + 0.32, zCenter, mats.accent, body);
  const strip = box(len * 0.68, 0.38, 0.85, cx, thickness * 0.5 + 0.62, zCenter, mats.energyAccent, body);
  glows.push(strip);

  // Forward telemetry blade fin
  const blade = box(len * 0.20, 0.8, 0.72, xFront - len * 0.10, 0.45, zCenter, mats.trim, body);
  blade.rotation.y = s * -0.14;

  kit.addWindowStrip(body, cx - len * 0.06, 0.45, zOut + s * 0.28, len * 0.42, 7, 0.55);

  if (withEngine) {
    kit.addEngine(body, xBack - 0.5, 0.2, zCenter, Math.max(2.0, halfWidth * 0.56), Math.max(5.0, halfWidth * 1.4));
  }
}

function addTwinForkSpinalChannel(
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  xStart: number,
  xEnd: number,
  y: number,
  width: number,
  coils: number,
): void {
  const len = xEnd - xStart;
  const cx = (xStart + xEnd) * 0.5;
  box(len, 4.4, width, cx, y - 0.2, 0, mats.hullDark, body);
  for (let i = 0; i < coils; i++) {
    const t = coils > 1 ? i / (coils - 1) : 0.5;
    const x = xStart + 6 + (len - 12) * t;
    box(2.8, 5.2, width + 2.8, x, y + 0.3, 0, mats.energyAccent, body);
  }
  const muzzle = new THREE.Mesh(
    new THREE.CylinderGeometry(width * 0.34, width * 0.38, 12, 12),
    mats.energyAccent,
  );
  muzzle.rotation.z = Math.PI / 2;
  muzzle.position.set(xEnd - 2, y + 0.2, 0);
  body.add(muzzle);
  glows.push(muzzle);
}

export const CONCEPT_SHIP_BUILDERS: Record<string, BuilderFn> = {
  // ======================= VANATI REPUBLIC =======================
  // Authentic sleek trimaran / catamaran / winged / holo-dome fleet DNA
  // matching Republic Command Vessel (vanati_command_ship) & Alpha Carrier.

  solaria: (_u, body, mats, glows, kit) => {
    // Sleek needle-nosed TRIMARAN long-range rail artillery cruiser
    const center = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [60, 0],
          [46, 3.6],
          [16, 7.6],
          [-34, 8.8],
          [-46, 5.2],
          [-46, 0],
        ],
        5.8,
        0.9,
        0.75,
      ),
      mats.hull,
    );
    body.add(center);

    // Long forward exposed rail-accelerator spine & cyan capacitor rings
    box(52, 2.2, 4.4, 24, 1.8, 0, mats.hullDark, body);
    for (const rx of [16, 28, 40, 50]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.36, 8, 20), mats.energyAccent);
      coil.rotation.y = Math.PI / 2;
      coil.position.set(rx, 1.6, 0);
      body.add(coil);
      glows.push(coil);
    }

    // Swept aerodynamic trimaran outrigger nacelles with wide open space
    for (const s of [-1, 1] as const) {
      addVanatiOutrigger(body, mats, glows, kit, s, s * 17.5, 16, -42, 3.6, 3.4, 2, -26, s * 7.8, true);
      kit.addRadiatorFin(body, -28, 2.4, s * 12.2, 16, 3.8);
      kit.addDecalPlate(body, kit.getHullId('CA-11', 'SOLARIA'), 8.8, 3.8, -14, 2.35, s * 17.5);
      kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 5.2, 5.2, -12, 2.4, s * 12.5);
    }

    kit.addVentralKeel(body, 54, 3.2, 6.5, -10, -2.8);
    kit.addEngine(body, -47, 0.2, 0, 3.6, 7.6);
    addVanatiHoloDome(body, mats, glows, -20, 3.1, 0, 0.85, true, true);
    kit.addRadarDish(body, -36, 3.2, 0, 0.72);
    kit.addDecalPlate(body, kit.getRoleCrest('cruiser'), 6.2, 6.2, 0, 3.1, 0);
    kit.addDecalPlate(body, kit.getStrip('chevron'), 18, 2.8, 12, 3.1, 0);
  },

  cyrus: (_u, body, mats, glows, kit) => {
    // Graceful FORWARD-SWEPT winged diplomatic/escort cruiser
    const hull = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [54, 0],
          [38, 5.8],
          [8, 10.6],
          [-28, 10.2],
          [-46, 5.8],
          [-46, 0],
        ],
        5.6,
        0.95,
        0.8,
      ),
      mats.hull,
    );
    body.add(hull);

    // Sculpted upper spine deck
    const spine = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [40, 0],
          [16, 6.6],
          [-26, 6.8],
          [-36, 4.0],
          [-36, 0],
        ],
        1.8,
        0.4,
        0.35,
      ),
      mats.hullDark,
    );
    spine.position.y = 3.0;
    body.add(spine);

    // Dramatic swept forward gull-wings & slim wingtip escort nacelles
    for (const s of [-1, 1] as const) {
      const wingPts: [number, number][] = [
        [24, s * 22.8],
        [4, s * 24.4],
        [-24, s * 10.2],
        [4, s * 9.6],
      ];
      if (s < 0) wingPts.reverse();
      const wing = new THREE.Mesh(kit.makeExtrudedPolyXZ(wingPts, 1.8, 0.35), mats.hull);
      wing.position.y = 0.4;
      body.add(wing);

      // Glowing cyan leading-edge trim along swept wings
      const edge = box(24, 0.55, 1.0, 12, 1.55, s * 17.8, mats.energyAccent, body);
      edge.rotation.y = s * -0.58;
      glows.push(edge);

      // Slim wingtip escort pod
      addVanatiOutrigger(body, mats, glows, kit, s, s * 22.8, 34, -14, 2.8, 2.8, 12, -10, s * 18.0, true);
      kit.addBroadsideCasemates(body, -14, 14, 1.2, 10.6, 2, 0.78);
      kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 5.8, 5.8, 2, 1.6, s * 15.8);
      kit.addSideDecalPlate(body, kit.getHullId('CL-08', 'CYRUS'), 9.2, 3.0, -4, 0.5, s * 25.8, s);
    }

    kit.addVentralKeel(body, 52, 3.0, 7.2, -6, -2.8);
    kit.addEngine(body, -47, 0.2, 0, 3.8, 7.8);
    addVanatiHoloDome(body, mats, glows, -18, 3.8, 0, 0.88, true, false);
    kit.addRadarDish(body, 14, 3.9, 0, 0.76);
    kit.addDecalPlate(body, kit.getRoleCrest('cruiser'), 6.6, 6.6, 28, 3.0, 0);
    kit.addDecalPlate(body, kit.getHullId('CL-08', 'CYRUS'), 9.2, 4.2, -32, 3.9, 0);
  },

  astra: (_u, body, mats, glows, kit) => {
    // Sleek OPEN-CHANNEL CATAMARAN Strike Carrier (little sister to Alpha Carrier!)
    for (const s of [-1, 1] as const) {
      const hullPts: [number, number][] = [
        [62, s * 7.8],
        [48, s * 16.5],
        [14, s * 24.8],
        [-48, s * 24.8],
        [-60, s * 17.5],
        [-60, s * 8.2],
      ];
      if (s < 0) hullPts.reverse();
      const hull = new THREE.Mesh(kit.makeExtrudedPolyXZ(hullPts, 7.4, 1.1), mats.hull);
      body.add(hull);

      // Slate wing ribs & cyan launch trim rail
      box(70, 2.4, 6.8, -6, 4.6, s * 17.4, mats.hullDark, body);
      const rail = box(48, 0.8, 1.2, 16, 4.5, s * 9.8, mats.energyAccent, body);
      glows.push(rail);
      kit.addRadiatorFin(body, -42, 4.6, s * 22.8, 18, 4.6);
      kit.addWindowStrip(body, 12, 1.4, s * 24.9, 34, 6, 0.6);

      // Twin stern catamaran engines
      kit.addEngine(body, -60.5, 0.2, s * 17.5, 3.6, 7.8);
      kit.addEngine(body, -60.5, 0.2, s * 11.2, 3.0, 6.6);
    }

    // Long OPEN recessed illuminated central flight deck runway
    box(112, 1.8, 16.5, -2, -1.6, 0, mats.deck, body);
    kit.addDecalPlate(body, kit.getRunwayTex('05'), 108, 15.6, -2, -0.62, 0, 0, true);
    // Overhead launch gantry arches framing the open channel (anchored into twin hulls)
    for (const gx of [-32, 18, 44]) {
      const span = gx >= 40 ? 29 : 24;
      const legZ = gx >= 40 ? 13.0 : 10.6;
      box(4.2, 1.5, span, gx, 6.4, 0, mats.turretMetal, body);
      box(2.0, 0.5, span - 4, gx, 7.3, 0, mats.energyAccent, body);
      for (const s of [-1, 1] as const) {
        box(3.8, 3.2, 2.6, gx, 4.6, s * legZ, mats.hullDark, body);
      }
    }
    // Cross-bracing ventral trusses beneath open channel
    for (const kx of [-38, -8, 22]) {
      box(7.0, 3.0, 24, kx, -4.4, 0, mats.hullDark, body);
    }

    // Sleek starboard holo-dome command island (no boxy Thanaric tower!)
    addVanatiHoloDome(body, mats, glows, -12, 5.8, 17.4, 0.88, true, true);
    kit.addRadarDish(body, 18, 5.8, -17.4, 0.9);

    const cvCrest = kit.getRoleCrest('carrier');
    const emblem = kit.getFactionDecal('emblem');
    const id = kit.getHullId('CVL-05', 'ASTRA');
    for (const s of [-1, 1] as const) {
      kit.addDecalPlate(body, cvCrest, 9.2, 9.2, 38, 3.9, s * 14.2);
      kit.addDecalPlate(body, emblem, 7.8, 7.8, -48, 3.9, s * 16.2);
      kit.addDecalPlate(body, id, 10.5, 4.8, -26, 5.9, s * 17.4);
      kit.addSideDecalPlate(body, id, 13.5, 3.8, 12, 1.0, s * 25.4, s);
    }
  },

  zephyr: (_u, body, mats, glows, kit) => {
    // Monumental TRIPLE-HULL TRIMARAN Supercarrier — unmistakable Vanati!
    // Sleek central diplomatic spine hull
    const center = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [74, 0],
          [56, 6.2],
          [20, 9.4],
          [-50, 9.4],
          [-68, 5.6],
          [-70, 0],
        ],
        7.8,
        1.1,
        0.95,
      ),
      mats.hull,
    );
    body.add(center);

    // TWO wide outboard floating catamaran flight decks with open air channels!
    for (const s of [-1, 1] as const) {
      const deckPts: [number, number][] = [
        [64, s * 17.5],
        [48, s * 32.5],
        [-52, s * 32.5],
        [-68, s * 24.0],
        [-68, s * 15.5],
        [44, s * 15.5],
      ];
      if (s < 0) deckPts.reverse();
      const flightHull = new THREE.Mesh(kit.makeExtrudedPolyXZ(deckPts, 5.8, 0.9), mats.hull);
      flightHull.position.y = 0.2;
      body.add(flightHull);

      // Recessed runway deck with real catapult markings
      box(114, 0.9, 14.2, -2, 3.3, s * 24.0, mats.deck, body);
      kit.addDecalPlate(body, kit.getRunwayTex(s < 0 ? '09' : '10'), 108, 13.2, -2, 3.82, s * 24.0, 0, true);
      // Connecting aerodynamic bridge trusses across open channels
      for (const tx of [-42, -8, 28]) {
        box(10.5, 2.8, 14.5, tx, -1.2, s * 12.2, mats.hullDark, body);
      }
      // Illuminated outer wing rail + radiator fins + cabin windows
      const rail = box(90, 0.9, 1.5, -2, 3.5, s * 32.0, mats.energyAccent, body);
      glows.push(rail);
      kit.addRadiatorFin(body, -50, 4.4, s * 30.8, 20, 5.6);
      kit.addWindowStrip(body, 6, 0.6, s * 32.6, 56, 9, 0.68);
      kit.addEngine(body, -68.5, 0.2, s * 24.0, 4.4, 9.2);
      kit.addEngine(body, -68.5, 0.2, s * 18.0, 3.4, 7.2);
    }

    kit.addVentralKeel(body, 96, 4.6, 12, -8, -4.0);
    kit.addEngine(body, -70.5, 0.2, 0, 4.8, 9.8);
    // Grand central holo-dome command sphere + dual telemetry dishes
    addVanatiHoloDome(body, mats, glows, -18, 4.1, 0, 1.38, true, true);
    kit.addRadarDish(body, 22, 4.2, 0, 1.0);
    kit.addRadarDish(body, -48, 4.2, 0, 0.92);

    const emblem = kit.getFactionDecal('emblem');
    const crest = kit.getRoleCrest('carrier');
    const id = kit.getHullId('CV-09', 'ZEPHYR');
    kit.addDecalPlate(body, crest, 10.5, 10.5, 42, 4.1, 0);
    kit.addDecalPlate(body, id, 12, 5.4, 6, 4.1, 0);
    for (const s of [-1, 1] as const) {
      kit.addDecalPlate(body, emblem, 8.2, 8.2, -52, 3.4, s * 24.0);
      kit.addSideDecalPlate(body, id, 15, 4.6, 20, 1.2, s * 33.0, s);
    }
  },

  halcyon: (_u, body, mats, glows, kit) => {
    // Ultra-sleek QUAD-WINGED elongated-nacelle Vanati strike battlecruiser
    const center = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [70, 0],
          [52, 4.8],
          [18, 9.6],
          [-38, 10.2],
          [-56, 6.2],
          [-56, 0],
        ],
        6.8,
        1.05,
        0.85,
      ),
      mats.hull,
    );
    body.add(center);

    // Long forward lance channel with glowing cyan stabilizer rings
    box(58, 2.2, 5.2, 30, 2.0, 0, mats.hullDark, body);
    for (const rx of [22, 38, 54]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.42, 8, 24), mats.energyAccent);
      coil.rotation.y = Math.PI / 2;
      coil.position.set(rx, 1.8, 0);
      body.add(coil);
      glows.push(coil);
    }

    // Iconic massive FULL-LENGTH outboard blue ion nacelles on swept dihedral struts
    for (const s of [-1, 1] as const) {
      addVanatiOutrigger(body, mats, glows, kit, s, s * 24.8, 36, -54, 4.8, 4.8, 10, -28, s * 9.0, true);
      // Secondary mid-wing sleek blade fin
      const finPts: [number, number][] = [
        [34, s * 11.2],
        [18, s * 18.8],
        [-18, s * 18.8],
        [-28, s * 11.2],
      ];
      if (s < 0) finPts.reverse();
      const fin = new THREE.Mesh(kit.makeExtrudedPolyXZ(finPts, 1.8, 0.35), mats.accent);
      fin.position.y = 0.8;
      body.add(fin);

      kit.addBroadsideCasemates(body, -20, 18, 1.6, 10.4, 3, 0.88);
      kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 7.4, 7.4, -10, 2.9, s * 24.8);
      kit.addDecalPlate(body, kit.getHullId('BC-06', 'HALCYON'), 11, 4.6, 14, 2.9, s * 24.8);
      kit.addSideDecalPlate(body, kit.getHullId('BC-06', 'HALCYON'), 13, 3.8, -6, 0.8, s * 30.1, s);
    }

    kit.addVentralKeel(body, 66, 3.8, 8.5, -10, -3.4);
    kit.addEngine(body, -57, 0.2, 0, 4.2, 8.8);
    addVanatiHoloDome(body, mats, glows, -26, 3.6, 0, 1.05, true, true);
    kit.addRadarDish(body, -44, 3.6, 0, 0.85);
    kit.addDecalPlate(body, kit.getRoleCrest('battlecruiser'), 7.8, 7.8, 2, 3.7, 0);
  },

  altair: (_u, body, mats, glows, kit) => {
    // Broad-winged CATAMARAN Republic Dreadnought cradling a glowing plasma-core channel
    for (const s of [-1, 1] as const) {
      const bladePts: [number, number][] = [
        [74, s * 6.5],
        [52, s * 16.5],
        [10, s * 23.8],
        [-50, s * 23.8],
        [-64, s * 15.8],
        [-64, s * 6.8],
      ];
      if (s < 0) bladePts.reverse();
      const blade = new THREE.Mesh(kit.makeExtrudedPolyXZ(bladePts, 8.2, 1.2), mats.hull);
      body.add(blade);

      // Painted slate dorsal armor inlay & glowing cyan conduit
      const platePts: [number, number][] = [
        [56, s * 8.6],
        [14, s * 19.6],
        [-42, s * 19.6],
        [-48, s * 9.8],
      ];
      if (s < 0) platePts.reverse();
      const plate = new THREE.Mesh(kit.makeExtrudedPolyXZ(platePts, 1.5, 0.35), mats.accent);
      plate.position.y = 4.4;
      body.add(plate);

      const rail = box(68, 0.9, 1.5, 4, 5.4, s * 13.8, mats.energyAccent, body);
      glows.push(rail);

      // Outer swept wing stabilizers
      addVanatiOutrigger(body, mats, glows, kit, s, s * 29.8, 12, -52, 3.4, 3.8, -6, -34, s * 21.8, true);
      kit.addBroadsideCasemates(body, -26, 26, 2.0, 24.0, 4, 1.0);
      kit.addWindowStrip(body, 14, 1.8, s * 23.8, 40, 7, 0.68);
      kit.addEngine(body, -64.5, 0.2, s * 14.5, 4.2, 9.0);

      kit.addDecalPlate(body, kit.getRoleCrest('dreadnought'), 9.5, 9.5, 18, 5.45, s * 14.5);
      kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 8.2, 8.2, -32, 5.45, s * 15.2);
      kit.addSideDecalPlate(body, kit.getHullId('BB-15', 'ALTAIR'), 14, 4.6, 22, 1.4, s * 24.5, s);
    }

    // Open central energy bridge trusses + floating cyan plasma-core sphere
    for (const tx of [-42, -14, 36]) {
      box(11, 4.0, 18, tx, -1.8, 0, mats.hullDark, body);
    }
    const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(5.6, 1), mats.energyAccent);
    coreOrb.position.set(12, 2.8, 0);
    body.add(coreOrb);
    glows.push(coreOrb);
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.62, 10, 28), mats.trim);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.set(12, 2.8, 0);
    body.add(coreRing);

    // Aft curved cross-deck supporting the grand holo-dome
    box(30, 5.2, 22, -40, 2.2, 0, mats.hullDark, body);
    addVanatiHoloDome(body, mats, glows, -40, 4.8, 0, 1.25, true, true);
    kit.addRadarDish(body, 36, 0.4, 0, 0.95);
    kit.addDecalPlate(body, kit.getHullId('BB-15', 'ALTAIR'), 12, 5.6, 36, 0.4, 0);
  },

  orion: (_u, body, mats, glows, kit) => {
    // Grand FLEET TRIMARAN Flagship — monumental big-brother to Republic Command Vessel!
    const center = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [78, 0],
          [58, 7.6],
          [18, 12.8],
          [-50, 13.6],
          [-68, 8.2],
          [-68, 0],
        ],
        8.6,
        1.25,
        1.0,
      ),
      mats.hull,
    );
    body.add(center);

    // Sculpted upper spine deck
    const spine = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [62, 0],
          [26, 8.8],
          [-46, 9.6],
          [-58, 6.2],
          [-58, 0],
        ],
        2.4,
        0.55,
        0.45,
      ),
      mats.hullDark,
    );
    spine.position.y = 4.6;
    body.add(spine);

    // Twin monumental sculpted outrigger battle-hulls with negative space
    for (const s of [-1, 1] as const) {
      addVanatiOutrigger(body, mats, glows, kit, s, s * 28.5, 48, -60, 6.2, 6.0, 20, -34, s * 11.8, true);
      kit.addRadiatorFin(body, -42, 4.8, s * 21.8, 22, 6.0);
      kit.addBroadsideCasemates(body, -28, 30, 2.2, 34.8, 4, 1.05);
      kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 8.8, 8.8, -6, 3.6, s * 28.5);
      kit.addDecalPlate(body, kit.getHullId('BB-18', 'ORION'), 12, 5.4, 20, 3.6, s * 28.5);
      kit.addDecalPlate(body, kit.getStrip('chevron'), 22, 3.2, -32, 3.6, s * 28.5);
      kit.addSideDecalPlate(body, kit.getHullId('BB-18', 'ORION'), 15, 4.8, 12, 1.2, s * 35.0, s);
    }

    kit.addVentralKeel(body, 88, 4.8, 14, -8, -4.4);
    kit.addEngine(body, -69, 0.2, 0, 5.2, 10.6);
    // Grand sky-blue tactical holo-dome command sphere with concentric orbital rings!
    addVanatiHoloDome(body, mats, glows, -18, 5.8, 0, 1.56, true, true);
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(13.2, 0.45, 10, 40), mats.trim);
    outerHalo.rotation.x = Math.PI / 2;
    outerHalo.position.set(-18, 9.2, 0);
    body.add(outerHalo);

    kit.addRadarDish(body, -48, 5.8, 0, 1.05);
    kit.addDecalPlate(body, kit.getRoleCrest('dreadnought'), 10.5, 10.5, 36, 5.9, 0);
    kit.addDecalPlate(body, kit.getHullId('BB-18', 'ORION'), 13, 5.8, 16, 5.9, 0);
  },

  meridian: (_u, body, mats, glows, kit) => {
    // Apex BATTLESHIP-CARRIER HYBRID — Armored Celestial Halo Super-Dreadnought!
    const center = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [88, 0],
          [68, 9.2],
          [26, 15.6],
          [-58, 16.4],
          [-78, 10.6],
          [-80, 0],
        ],
        10.4,
        1.5,
        1.25,
      ),
      mats.hull,
    );
    body.add(center);

    // Layered stepped armored battleship carapace breaking up the central hull
    const upperCarapace = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [72, 0],
          [52, 7.6],
          [18, 12.2],
          [-54, 13.0],
          [-68, 7.4],
          [-70, 0],
        ],
        2.6,
        0.55,
        0.45,
      ),
      mats.accent,
    );
    upperCarapace.position.y = 5.4;
    body.add(upperCarapace);

    // Armored solid midship wing-bridges firmly anchoring both outer carrier nacelles
    // (also forms thick solid gun-deck plating directly beneath ion & plasma turrets!)
    const wingDeckF = box(40, 6.2, 62, 4, 0.2, 0, mats.hullDark, body);
    wingDeckF.name = 'meridian_wing_fwd';
    box(36, 1.8, 56, -20, 4.4, 0, mats.hullDark, body);
    box(16, 1.2, 64, 10, 5.4, 0, mats.hull, body);
    box(16, 1.2, 64, -18, 5.4, 0, mats.hull, body);

    // === HERO CENTERPIECE: Recessed Armored PRISM REACTOR CORE (mid-bow!) ===
    box(24, 5.4, 17.5, 11, 4.2, 0, mats.hullDark, body);
    box(20, 1.2, 13.5, 11, 6.2, 0, mats.deck, body);
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(4.8, 1), mats.energyAccent);
    coreCrystal.position.set(11, 8.6, 0);
    body.add(coreCrystal);
    glows.push(coreCrystal);
    const coreRingA = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.55, 10, 32), mats.trim);
    coreRingA.position.set(11, 8.6, 0);
    coreRingA.rotation.x = Math.PI / 2;
    body.add(coreRingA);
    const coreRingB = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.52, 8, 28), mats.energyAccent);
    coreRingB.position.set(11, 8.6, 0);
    coreRingB.rotation.y = Math.PI / 2;
    body.add(coreRingB);
    glows.push(coreRingB);
    const coreWellRim = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.45, 8, 24), mats.energyAccent);
    coreWellRim.rotation.x = Math.PI / 2;
    coreWellRim.position.set(11, 7.2, 0);
    body.add(coreWellRim);
    glows.push(coreWellRim);
    for (const cx of [3, 19]) {
      for (const s of [-1, 1] as const) {
        box(3.2, 5.8, 3.0, cx, 7.6, s * 7.6, mats.turretMetal, body);
        const clampArm = box(4.6, 1.6, 2.2, cx + (cx < 11 ? 2.4 : -2.4), 10.6, s * 5.8, mats.hullDark, body);
        clampArm.rotation.y = s * (cx < 11 ? -0.6 : 0.6);
      }
    }

    // Heavy segmented armored Gravity-Lens HALO RING with 8 clamping bulkhead nodes
    const ringHull = new THREE.Mesh(new THREE.TorusGeometry(49.0, 2.8, 12, 64), mats.hullDark);
    ringHull.rotation.x = Math.PI / 2;
    ringHull.position.set(-2, 0.2, 0);
    body.add(ringHull);
    const ringArmor = new THREE.Mesh(new THREE.TorusGeometry(51.4, 1.1, 8, 64), mats.hull);
    ringArmor.rotation.x = Math.PI / 2;
    ringArmor.position.set(-2, 0.9, 0);
    body.add(ringArmor);
    const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(49.0, 1.15, 10, 64), mats.energyAccent);
    ringGlow.rotation.x = Math.PI / 2;
    ringGlow.position.set(-2, 2.3, 0);
    body.add(ringGlow);
    glows.push(ringGlow);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(26.0, 0.72, 10, 44), mats.trim);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.set(-2, 5.2, 0);
    body.add(innerRing);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const clampNode = box(
        5.8, 4.4, 7.4,
        -2 + Math.cos(a) * 49.0, 1.0, Math.sin(a) * 49.0,
        i % 2 === 0 ? mats.turretMetal : mats.hullDark,
        body,
      );
      clampNode.rotation.y = -a;
      const nodeGlow = box(
        2.0, 1.2, 7.8,
        -2 + Math.cos(a) * 49.0, 3.0, Math.sin(a) * 49.0,
        mats.energyAccent,
        body,
      );
      nodeGlow.rotation.y = -a;
      glows.push(nodeGlow);
    }

    // Twin colossal ARMORED CARRIER-BATTLESHIP OUTRIGGER NACelles with glowing flight bays!
    for (const s of [-1, 1] as const) {
      addVanatiOutrigger(body, mats, glows, kit, s, s * 33.5, 58, -74, 7.2, 7.4, 28, -42, s * 13.5, true);
      // Heavy outer armor skirt & beveled side ribs making the pods look tanky
      box(98, 2.6, 3.2, -6, 1.2, s * 41.2, mats.hullDark, body);
      for (const rx of [-44, -22, 0, 22, 42]) {
        box(4.2, 8.2, 2.6, rx, 2.0, s * 41.4, mats.turretMetal, body);
        box(3.4, 1.4, 12.2, rx, 6.2, s * 33.5, mats.hullDark, body);
      }
      // Illuminated carrier launch flight deck runway strips!
      const deckStrip = kit.addDecalPlate(
        body,
        kit.getRunwayTex(s > 0 ? 'BAY-A' : 'BAY-B'),
        52, 8.2, -8, 6.85, s * 33.5,
      );
      deckStrip.renderOrder = 3;
      const launchEdge = box(54, 0.5, 0.7, -8, 6.95, s * 38.0, mats.energyAccent, body);
      glows.push(launchEdge);
      const launchEdgeIn = box(54, 0.5, 0.7, -8, 6.95, s * 29.0, mats.energyAccent, body);
      glows.push(launchEdgeIn);

      // Diagonal heavy armor ring-struts tying hull -> nacelle -> halo ring
      const strutF = box(4.6, 2.6, 16.0, 20, 0.4, s * 42.0, mats.hullDark, body);
      strutF.rotation.y = s * -0.4;
      const strutA = box(4.6, 2.6, 16.0, -24, 0.4, s * 42.0, mats.hullDark, body);
      strutA.rotation.y = s * 0.4;

      // Dorsal armored spine rails, heavy bow cheek plates & illuminated forward blade seams
      box(56, 1.2, 2.4, 34, 6.6, s * 9.0, mats.trim, body);
      box(18, 6.8, 3.6, 62, 1.0, s * 9.6, mats.hullDark, body);
      const bowCheek = box(24, 1.8, 3.4, 54, 6.0, s * 6.8, mats.hullDark, body);
      bowCheek.rotation.y = s * -0.22;
      const bowGlow = box(20, 0.9, 1.1, 56, 6.6, s * 5.8, mats.energyAccent, body);
      bowGlow.rotation.y = s * -0.22;
      glows.push(bowGlow);
      // Aft flank carapace armor rib
      box(28, 2.0, 3.2, -52, 6.4, s * 11.4, mats.hullDark, body);

      // Armored bridge-side capacitor fins
      const capFin = box(22, 6.0, 2.4, -34, 8.8, s * 14.5, mats.hullDark, body);
      capFin.rotation.x = s * -0.25;
      const capGlow = box(18, 1.0, 0.9, -34, 11.4, s * 15.2, mats.energyAccent, body);
      glows.push(capGlow);

      kit.addBroadsideCasemates(body, -38, 38, 2.6, 40.2, 6, 1.2);
      kit.addRadiatorFin(body, -54, 5.8, s * 24.5, 28, 7.6);
      kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 9.8, 9.8, 42, 6.9, s * 33.5);
      kit.addDecalPlate(body, kit.getHullId('SBB-01', 'MERIDIAN'), 13.5, 6.0, -48, 6.9, s * 33.5);
      kit.addSideDecalPlate(body, kit.getHullId('SBB-01', 'MERIDIAN'), 16, 5.4, 14, 1.4, s * 42.2, s);
    }

    // Forward suspended prism-core lance accelerator with armored focus-ring jaws
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(6.4, 0), mats.energyAccent);
    prism.scale.set(1.9, 0.8, 0.8);
    prism.position.set(70, 2.0, 0);
    body.add(prism);
    glows.push(prism);
    for (const fx of [42, 54, 66]) {
      const fRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.48, 8, 20), mats.turretMetal);
      fRing.rotation.y = Math.PI / 2;
      fRing.position.set(fx, 2.0, 0);
      body.add(fRing);
    }
    addTwinForkSpinalChannel(body, mats, glows, 22, 66, 1.2, 5.6, 6);

    // Reinforced turret barbette ring under forward heavy railgun (30, 0)
    const barbette = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.8, 2.2, 10), mats.turretMetal);
    barbette.position.set(30, 6.2, 0);
    body.add(barbette);

    // Armored stern engine hood & 5-nozzle Vanati propulsion cluster
    box(16, 4.2, 26, -76, 5.4, 0, mats.hullDark, body);
    kit.addVentralKeel(body, 112, 3.4, 18, -10, -5.2);
    // === VENTRAL UNDERSIDE: Downward Prism Core Lens, Belly Cross-Ribs & Nacelle Drop Bays ===
    box(24, 4.2, 19.5, 11, -7.2, 0, mats.hullDark, body);
    const vCoreRing = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.78, 8, 24), mats.trim);
    vCoreRing.rotation.x = Math.PI / 2;
    vCoreRing.position.set(11, -9.4, 0);
    body.add(vCoreRing);
    const vCore = new THREE.Mesh(new THREE.OctahedronGeometry(4.9, 1), mats.energyAccent);
    vCore.scale.set(1.0, 0.58, 1.0);
    vCore.position.set(11, -9.2, 0);
    body.add(vCore);
    glows.push(vCore);
    // Transverse armored belly ribs tying center hull to both carrier outrigger nacelles
    for (const rx of [-44, -22, -2, 20, 40]) {
      box(4.6, 3.8, 66, rx, -6.4, 0, mats.hullDark, body);
      if (rx < 25) {
        const bellySlit = box(2.2, 1.4, 14, rx, -8.5, 0, mats.energyAccent, body);
        glows.push(bellySlit);
      }
    }
    // Ventral glowing keel plasma rail & armored bow chin skeg
    const vSpine = box(86, 1.4, 2.8, -14, -9.0, 0, mats.energyAccent, body);
    glows.push(vSpine);
    box(26, 4.2, 11.0, 56, -5.4, 0, mats.turretMetal, body);
    for (const s of [-1, 1] as const) {
      // Ventral carrier nacelle armored bay doors, ribs & glowing launch-guide strips
      box(68, 2.0, 12.2, -8, -4.2, s * 33.5, mats.hullDark, body);
      const vBayRail = box(54, 1.1, 1.6, -8, -5.2, s * 36.2, mats.energyAccent, body);
      glows.push(vBayRail);
      const vBayRailIn = box(54, 1.1, 1.6, -8, -5.2, s * 30.8, mats.energyAccent, body);
      glows.push(vBayRailIn);
      for (const rx of [-36, -16, 4, 24]) {
        box(3.4, 2.4, 14.0, rx, -4.8, s * 33.5, mats.turretMetal, body);
      }
      // Forward & aft broadside flank armor ribs & glowing sensor trench
      box(28, 3.6, 2.8, 54, -0.4, s * 11.4, mats.hullDark, body);
      const bowSideSlit = box(22, 1.4, 1.2, 54, -0.2, s * 12.6, mats.energyAccent, body);
      glows.push(bowSideSlit);
      for (const bx of [44, 56, 68]) {
        box(2.6, 8.2, 2.2, bx, 0.2, s * 10.6, mats.turretMetal, body);
      }
      box(22, 6.2, 2.4, -64, -0.2, s * 14.8, mats.hullDark, body);
    }

    kit.addEngine(body, -80.5, 0.6, -10.5, 4.0, 10.2);
    kit.addEngine(body, -80.5, 0.6, -5.2, 4.6, 11.2);
    kit.addEngine(body, -80.5, 0.6, 0, 6.2, 12.8);
    kit.addEngine(body, -80.5, 0.6, 5.2, 4.6, 11.2);
    kit.addEngine(body, -80.5, 0.6, 10.5, 4.0, 10.2);

    // Towering sovereign holo-dome command citadel inside an armored bastion collar
    const bastionBase = new THREE.Mesh(new THREE.CylinderGeometry(13.0, 15.2, 4.2, 8), mats.hullDark);
    bastionBase.position.set(-28, 7.6, 0);
    body.add(bastionBase);
    addVanatiHoloDome(body, mats, glows, -28, 8.8, 0, 1.92, true, true);
    kit.addRadarDish(body, -60, 6.8, 0, 1.25);
    kit.addDecalPlate(body, kit.getRoleCrest('dreadnought'), 11.4, 11.4, 42, 6.85, 0);
  },

  // ======================= THANARIC EMPIRE =======================

  valk: (_u, body, mats, _glows, kit) => {
    // Heavy brutalist VLS missile cruiser with sculpted chamfered ironclad hull
    const hull = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [56, 0],
          [48, 9.5],
          [24, 17.2],
          [-34, 18.8],
          [-48, 15.0],
          [-52, 7.5],
          [-52, 0],
        ],
        8.6,
        1.5,
        1.3,
      ),
      mats.hull,
    );
    body.add(hull);

    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [46, s * 3.0],
            [20, s * 14.4],
            [-36, s * 15.6],
            [-40, s * 5.0],
          ],
          1.8,
          0.45,
        ),
        mats.accent,
      );
      plate.position.y = 4.6;
      body.add(plate);
      box(38, 0.8, 1.5, 4, 5.7, s * 13.6, mats.trim, body);
      // Ribbed armored VLS missile silo banks
      for (const x of [-18, -2, 14, 30]) {
        box(10.8, 1.6, 7.6, x, 5.4, s * 7.8, mats.hullDark, body);
        box(8.8, 0.45, 5.8, x, 6.3, s * 7.8, mats.trim, body);
        box(7.2, 0.25, 0.9, x, 6.55, s * 7.8, mats.energyAccent, body);
      }
      kit.addRadiatorFin(body, -38, 4.4, s * 15.0, 14, 4.8);
      kit.addWindowStrip(body, 6, 1.8, s * 18.0, 28, 5, 0.62);
    }

    kit.addVentralKeel(body, 74, 4.2, 14, -4, -4.1);
    kit.addBroadsideCasemates(body, -24, 18, 2.0, 17.6, 4, 1.0);
    box(14, 5.4, 7.4, 52, 0.2, 0, mats.hullDark, body);
    box(12, 1.0, 2.4, 52, 5.1, 0, mats.trim, body);

    kit.addBridgeTower(body, -34, 5.2, 0, 20, 15, 12.2);
    kit.addRadarDish(body, -14, 5.8, 0, 0.85);

    for (const z of [-10.5, 0, 10.5]) {
      kit.addEngine(body, -52, 0.4, z, z === 0 ? 4.4 : 3.7, 8.0);
    }

    const crest = kit.getRoleCrest('missile');
    const emblem = kit.getFactionDecal('emblem');
    const warn = kit.getStrip('reactor_warn');
    const id = kit.getHullId('CG-14', 'VALK');
    kit.addDecalPlate(body, crest, 8.4, 8.4, 6, 5.5, 0);
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, id, 9.5, 4.6, 26, 5.65, s * 12.8);
      kit.addDecalPlate(body, warn, 28, 2.0, -4, 4.85, s * 16.5);
      kit.addDecalPlate(body, emblem, 6.2, 6.2, -38, 4.85, s * 13.8);
      kit.addSideDecalPlate(body, id, 12, 4.6, 12, 1.4, s * 18.6, s as 1 | -1);
    }
  },

  morgath: (_u, body, mats, _glows, kit) => {
    // Armored industrial fleet tender with sculpted prow, crimson cargo pods & gantry arches
    const hull = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [56, 0],
          [48, 12.5],
          [32, 20.5],
          [-40, 21.5],
          [-54, 16.5],
          [-56, 8.5],
          [-56, 0],
        ],
        8.2,
        1.4,
        1.2,
      ),
      mats.hullDark,
    );
    body.add(hull);

    // Armored cargo container pods with crimson bands & brass frames
    for (const x of [-18, 8, 32]) {
      for (const s of [-1, 1]) {
        const pod = new THREE.Mesh(
          kit.makeExtrudedPolyXZ(
            [
              [x + 9.5, s * 4.5],
              [x + 9.5, s * 16.8],
              [x - 9.5, s * 16.8],
              [x - 9.5, s * 4.5],
            ],
            5.6,
            0.7,
          ),
          mats.hull,
        );
        pod.position.y = 4.2;
        body.add(pod);
        box(18.5, 1.0, 12.4, x, 5.2, s * 10.6, mats.accent, body);
        box(17.5, 0.5, 2.0, x, 7.2, s * 10.6, mats.trim, body);
      }
    }

    // Overhead industrial gantry arches
    for (const gx of [-5, 20]) {
      box(2.8, 9.0, 2.6, gx, 4.4, -19.2, mats.trim, body);
      box(2.8, 9.0, 2.6, gx, 4.4, 19.2, mats.trim, body);
      box(3.0, 1.8, 40.2, gx, 9.0, 0, mats.trim, body);
      box(2.0, 0.8, 36, gx, 10.0, 0, mats.hullDark, body);
    }

    kit.addVentralKeel(body, 82, 4.4, 18, -4, -3.8);
    kit.addRadiatorFin(body, -42, 4.6, 17.5, 16, 4.8);
    kit.addRadiatorFin(body, -42, 4.6, -17.5, 16, 4.8);
    kit.addBridgeTower(body, -40, 4.6, 0, 20, 15, 13.0);
    kit.addRadarDish(body, -24, 5.2, 0, 0.9);

    for (const z of [-12, 0, 12]) {
      kit.addEngine(body, -56, 0.2, z, z === 0 ? 4.5 : 3.9, 8.2);
    }

    const crest = kit.getRoleCrest('repair');
    const emblem = kit.getFactionDecal('emblem');
    const warn = kit.getStrip('reactor_warn');
    const id = kit.getHullId('AR-07', 'MORGATH');
    kit.addDecalPlate(body, crest, 8.8, 8.8, 38, 7.2, 0);
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, id, 10, 4.8, 32, 7.2, s * 10.6);
      kit.addDecalPlate(body, warn, 28, 2.0, -4, 4.45, s * 19.2);
      kit.addDecalPlate(body, emblem, 6.8, 6.8, -18, 7.2, s * 10.6);
      kit.addSideDecalPlate(body, id, 13, 4.8, 12, 1.4, s * 21.4, s as 1 | -1);
    }
  },

  thorax: (_u, body, mats, glows, kit) => {
    // Brutal twin-jaw Imperial siege destroyer framing glowing spinal cannon
    for (const s of [-1, 1]) {
      const fork = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [62, s * 4.5],
            [58, s * 14.5],
            [18, s * 21.5],
            [-32, s * 24.5],
            [-54, s * 20.0],
            [-58, s * 10.0],
            [-56, s * 4.0],
          ],
          9.6,
          1.4,
        ),
        mats.hull,
      );
      body.add(fork);

      const plate = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [52, s * 6.8],
            [18, s * 17.5],
            [-28, s * 19.5],
            [-36, s * 9.5],
            [10, s * 7.8],
          ],
          2.2,
          0.5,
        ),
        mats.accent,
      );
      plate.position.y = 5.2;
      body.add(plate);
      box(46, 0.9, 1.8, 22, 6.4, s * 10.8, mats.trim, body);
      box(11, 5.4, 3.8, 62, -0.2, s * 8.6, mats.turretMetal, body);
      kit.addRadiatorFin(body, -42, 4.8, s * 18.0, 16, 5.2);
      kit.addWindowStrip(body, 12, 2.0, s * 19.5, 34, 6, 0.68);
    }

    box(76, 8.8, 16, -22, -0.3, 0, mats.hullDark, body);
    addTwinForkSpinalChannel(body, mats, glows, 6, 56, 0.6, 5.8, 5);
    kit.addVentralKeel(body, 74, 4.6, 15, -8, -4.6);
    kit.addBroadsideCasemates(body, -22, 26, 2.0, 21.5, 4, 1.05);

    kit.addBridgeTower(body, -38, 5.6, 0, 22, 16, 13.8);
    kit.addRadarDish(body, -18, 6.0, 13, 0.9);
    kit.addRadarDish(body, -18, 6.0, -13, 0.9);

    for (const z of [-15, -5.5, 5.5, 15]) {
      kit.addEngine(body, -58, 0.4, z, Math.abs(z) < 8 ? 4.4 : 3.9, 8.6);
    }

    const crest = kit.getRoleCrest('destroyer');
    const emblem = kit.getFactionDecal('emblem');
    const warn = kit.getStrip('reactor_warn');
    const id = kit.getHullId('DD-12', 'THORAX');
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, crest, 10.2, 10.2, 8, 6.45, s * 13.5);
      kit.addDecalPlate(body, id, 10.5, 5.0, 38, 6.45, s * 10.2);
      kit.addDecalPlate(body, warn, 38, 2.0, 24, 5.2, s * 5.8);
      kit.addDecalPlate(body, emblem, 7.6, 7.6, -42, 5.2, s * 17.6);
      kit.addSideDecalPlate(body, id, 12.5, 4.8, 20, 1.6, s * 20.8, s as 1 | -1);
    }
  },

  gorath: (_u, body, mats, _glows, kit) => {
    // Broadside Imperial heavy battlecruiser with sculpted armored prow & crimson deck plates
    const hull = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [70, 0],
          [60, 10.5],
          [26, 22.8],
          [-38, 25.0],
          [-58, 20.0],
          [-64, 11.0],
          [-64, 0],
        ],
        10.4,
        1.6,
        1.4,
      ),
      mats.hull,
    );
    body.add(hull);

    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [56, s * 3.5],
            [22, s * 18.8],
            [-36, s * 20.6],
            [-46, s * 7.5],
          ],
          2.2,
          0.55,
        ),
        mats.accent,
      );
      plate.position.y = 5.4;
      body.add(plate);
      box(52, 1.0, 1.8, 12, 6.6, s * 15.8, mats.trim, body);

      // Heavy armored side casemate sponsons
      box(62, 6.8, 7.2, -4, 0.2, s * 24.4, mats.hullDark, body);
      box(48, 1.6, 1.4, -4, 4.0, s * 26.8, mats.accent, body);
      kit.addRadiatorFin(body, -48, 5.2, s * 18.0, 20, 6.0);
      kit.addWindowStrip(body, 14, 2.4, s * 23.8, 46, 8, 0.72);
    }

    kit.addVentralKeel(body, 96, 5.0, 18, -8, -5.0);
    kit.addBroadsideCasemates(body, -32, 34, 2.2, 23.6, 5, 1.15);
    box(86, 2.4, 12, -2, 5.6, 0, mats.hullDark, body);
    box(26, 0.9, 2.2, 28, 6.9, 0, mats.trim, body);

    kit.addBridgeTower(body, -42, 6.2, 0, 26, 19, 15.6);
    kit.addRadarDish(body, -14, 7.0, 12, 1.0);
    kit.addRadarDish(body, -14, 7.0, -12, 1.0);

    for (const z of [-16, -6, 6, 16]) {
      kit.addEngine(body, -64, 0.4, z, Math.abs(z) < 8 ? 4.8 : 4.2, 9.6);
    }

    const crest = kit.getRoleCrest('battlecruiser');
    const pennant = kit.getStrip('pennant');
    const id = kit.getHullId('BC-09', 'GORATH');
    kit.addDecalPlate(body, crest, 10.5, 10.5, 6, 7.0, 0);
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, id, 11.8, 5.6, 36, 6.65, s * 11.4);
      kit.addDecalPlate(body, pennant, 28, 3.8, -18, 6.65, s * 18.0);
      kit.addSideDecalPlate(body, id, 14.5, 5.2, 24, 1.8, s * 24.4, s as 1 | -1);
    }
  },

  krell: (_u, body, mats, glows, kit) => {
    // Iconic twin-prow Imperial assault battlecruiser with ribbed armor bulkheads
    for (const s of [-1, 1]) {
      const fork = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [70, s * 4.5],
            [66, s * 14.8],
            [26, s * 23.0],
            [-32, s * 26.8],
            [-58, s * 22.0],
            [-64, s * 11.0],
            [-62, s * 4.0],
          ],
          10.6,
          1.5,
        ),
        mats.hull,
      );
      body.add(fork);

      const plate = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [58, s * 6.8],
            [22, s * 18.6],
            [-28, s * 21.4],
            [-38, s * 9.8],
            [12, s * 8.2],
          ],
          2.2,
          0.55,
        ),
        mats.accent,
      );
      plate.position.y = 5.5;
      body.add(plate);
      box(48, 1.0, 1.8, 22, 6.7, s * 11.0, mats.trim, body);
      // Heavy ribbed armor buttresses along broadsides
      for (const rx of [-38, -20, -2, 16]) {
        box(5.4, 11.0, 3.2, rx, 0, s * 25.0, mats.hullDark, body);
        box(3.8, 1.0, 3.6, rx, 5.7, s * 25.0, mats.trim, body);
      }
      kit.addRadiatorFin(body, -48, 5.2, s * 18.8, 20, 6.0);
      kit.addWindowStrip(body, 22, 2.2, s * 22.2, 42, 7, 0.72);
    }

    box(86, 9.2, 15, -24, -0.4, 0, mats.hullDark, body);
    addTwinForkSpinalChannel(body, mats, glows, 8, 64, 0.8, 5.6, 5);
    kit.addVentralKeel(body, 90, 5.0, 17, -10, -5.0);
    kit.addBroadsideCasemates(body, -30, 32, 2.4, 23.6, 5, 1.15);

    kit.addBridgeTower(body, -42, 6.0, 0, 26, 19, 15.8);
    kit.addRadarDish(body, -14, 7.0, 13, 1.0);
    kit.addRadarDish(body, -14, 7.0, -13, 1.0);

    for (const z of [-17, -6, 6, 17]) {
      kit.addEngine(body, -64, 0.4, z, Math.abs(z) < 9 ? 4.9 : 4.2, 9.6);
    }

    const crest = kit.getRoleCrest('battlecruiser');
    const emblem = kit.getFactionDecal('emblem');
    const pennant = kit.getStrip('pennant');
    const warn = kit.getStrip('reactor_warn');
    const id = kit.getHullId('BC-12', 'KRELL');
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, crest, 11.8, 11.8, 12, 6.75, s * 14.5);
      kit.addDecalPlate(body, id, 12.2, 5.8, 42, 6.75, s * 10.6);
      kit.addDecalPlate(body, pennant, 26, 3.8, -20, 6.75, s * 18.8);
      kit.addDecalPlate(body, warn, 52, 2.2, 32, 5.65, s * 5.6);
      kit.addDecalPlate(body, emblem, 8.2, 8.2, -50, 5.65, s * 20.0);
      kit.addSideDecalPlate(body, id, 14.5, 5.2, 24, 1.8, s * 22.8, s as 1 | -1);
    }
  },

  tarkan: (_u, body, mats, _glows, kit) => {
    // Monumental twin-prow Imperial armored fleet carrier with catapult runway deck
    const hull = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [72, 0],
          [66, 20],
          [44, 30.8],
          [-50, 30.8],
          [-68, 22],
          [-72, 12],
          [-72, 0],
        ],
        9.4,
        1.6,
        1.5,
      ),
      mats.hull,
    );
    body.add(hull);

    // Armored port-center flight deck runway with crisp Imperial catapult markings
    box(126, 1.2, 30, -2, 4.7, -8.5, mats.deck, body);
    kit.addDecalPlate(body, kit.getRunwayTex('11'), 118, 27, -2, 5.38, -8.5, 0, true);
    // Heavy overhead armor gantry ribs across flight deck
    for (const gx of [-40, 2, 42]) {
      box(4.6, 2.6, 32, gx, 6.2, -8.5, mats.hullDark, body);
      box(3.2, 0.7, 32.8, gx, 7.6, -8.5, mats.trim, body);
    }

    // Crimson side armor skirts & gold trim rails
    for (const s of [-1, 1]) {
      box(108, 2.4, 3.6, -4, 1.4, s * 30.8, mats.accent, body);
      box(100, 0.9, 1.8, -4, 2.9, s * 31.6, mats.trim, body);
      box(44, 2.8, 1.4, 6, -1.8, s * 31.2, mats.energyAccent, body);
      kit.addWindowStrip(body, 2, 0.4, s * 31.2, 62, 9, 0.72);
    }
    kit.addVentralKeel(body, 108, 4.8, 26, -6, -4.6);

    // Starboard heavy armored Imperial command citadel island
    box(52, 3.0, 14.5, -16, 5.2, 19.6, mats.hullDark, body);
    box(46, 1.1, 11.8, -16, 6.9, 19.6, mats.accent, body);
    kit.addBridgeTower(body, -20, 7.4, 19.6, 24, 13.5, 14.5);
    kit.addRadarDish(body, 2, 7.2, 19.6, 1.0);
    kit.addRadiatorFin(body, -52, 5.2, 22.0, 20, 5.8);

    // 5 shrouded heavy Imperial Mach engines
    for (const z of [-22, -11, 0, 11, 22]) {
      kit.addEngine(body, -72, 0, z, Math.abs(z) < 12 ? 4.8 : 4.0, 9.2);
    }

    const cvCrest = kit.getRoleCrest('carrier');
    const emblem = kit.getFactionDecal('emblem');
    const pennant = kit.getStrip('pennant');
    const id = kit.getHullId('CV-11', 'TARKAN');
    kit.addDecalPlate(body, id, 13.5, 6.4, 42, 5.15, 19.2);
    kit.addDecalPlate(body, pennant, 30, 4.0, 14, 5.15, 25.0);
    kit.addDecalPlate(body, cvCrest, 12, 12, -52, 5.15, 19.5);
    kit.addDecalPlate(body, emblem, 9.5, 9.5, 52, 5.15, 16.5);
    kit.addSideDecalPlate(body, id, 16, 5.8, 26, 1.8, 31.6, 1);
    kit.addSideDecalPlate(body, id, 16, 5.8, 26, 1.8, -31.6, -1);
  },

  skaar: (_u, body, mats, _glows, kit) => {
    // Ultra-armored layered siege dreadnought juggernaut
    const hull = new THREE.Mesh(
      kit.makeExtrudedSymHull(
        [
          [78, 0],
          [72, 14.5],
          [32, 26.8],
          [-40, 31.2],
          [-66, 26.0],
          [-74, 14.5],
          [-74, 0],
        ],
        12.0,
        1.7,
        1.6,
      ),
      mats.hull,
    );
    body.add(hull);

    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [68, s * 4.0],
            [26, s * 22.0],
            [-36, s * 25.5],
            [-50, s * 10.2],
          ],
          2.6,
          0.6,
        ),
        mats.accent,
      );
      plate.position.y = 6.2;
      body.add(plate);
      box(60, 1.1, 2.2, 20, 7.6, s * 15.8, mats.trim, body);

      // Massive armored reactor flank sponsons
      box(58, 8.6, 9.2, -20, 2.4, s * 29.8, mats.hullDark, body);
      box(36, 2.2, 1.8, -20, 5.2, s * 33.8, mats.energyAccent, body);
      box(48, 1.4, 2.0, -20, 7.2, s * 29.8, mats.trim, body);
      kit.addRadiatorFin(body, -58, 6.2, s * 22.5, 24, 7.0);
      kit.addWindowStrip(body, 18, 2.8, s * 27.2, 54, 9, 0.85);
    }

    // Brutal armored siege prow vents
    box(16, 8.6, 24, 74, 0.2, 0, mats.hullDark, body);
    box(4.5, 5.2, 16, 82.2, 0.4, 0, mats.energyAccent, body);
    kit.addVentralKeel(body, 108, 5.6, 22, -10, -5.6);
    kit.addBroadsideCasemates(body, -36, 40, 2.6, 28.0, 6, 1.25);

    box(96, 3.0, 16, -2, 6.4, 0, mats.hullDark, body);
    box(30, 1.0, 2.6, 36, 8.1, 0, mats.trim, body);

    kit.addBridgeTower(body, -48, 7.2, 0, 32, 23, 18.8);
    kit.addRadarDish(body, -16, 8.0, 16, 1.15);
    kit.addRadarDish(body, -16, 8.0, -16, 1.15);

    for (const z of [-22, -11, 0, 11, 22]) {
      kit.addEngine(body, -74, 0.4, z, Math.abs(z) < 12 ? 5.4 : 4.5, 10.6);
    }

    const crest = kit.getRoleCrest('dreadnought');
    const emblem = kit.getFactionDecal('emblem');
    const pennant = kit.getStrip('pennant');
    const warn = kit.getStrip('reactor_warn');
    const id = kit.getHullId('BB-19', 'SKAAR');
    kit.addDecalPlate(body, crest, 14, 14, 6, 8.1, 0);
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, id, 13.8, 6.6, 42, 7.65, s * 13.5);
      kit.addDecalPlate(body, pennant, 32, 4.4, -22, 7.65, s * 21.8);
      kit.addDecalPlate(body, warn, 48, 2.2, 16, 6.45, s * 25.2);
      kit.addDecalPlate(body, emblem, 9.8, 9.8, -56, 6.45, s * 22.8);
      kit.addSideDecalPlate(body, id, 16.5, 6.0, 26, 2.2, s * 27.6, s as 1 | -1);
    }
  },

  voran: (_u, body, mats, glows, kit) => {
    // MONSTROUS Sovereign Super-Dreadnought — Horned Twin-Jaw Imperial Leviathan
    for (const s of [-1, 1]) {
      // Widened, brutal swept twin-jaw hull with jagged shoulder flare
      const fork = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [104, s * 5.0],
            [94, s * 17.5],
            [40, s * 34.0],
            [-46, s * 42.5],
            [-86, s * 34.0],
            [-92, s * 18.0],
            [-90, s * 4.5],
          ],
          14.6,
          1.9,
        ),
        mats.hull,
      );
      body.add(fork);

      // Raised crimson-accent upper armor carapace supporting all turret batteries cleanly
      const plate = new THREE.Mesh(
        kit.makeExtrudedPolyXZ(
          [
            [86, s * 8.2],
            [30, s * 28.5],
            [-40, s * 36.5],
            [-76, s * 26.0],
            [-74, s * 10.5],
            [18, s * 9.6],
          ],
          3.0,
          0.7,
        ),
        mats.accent,
      );
      plate.position.y = 7.6;
      body.add(plate);
      box(78, 1.4, 2.6, 36, 9.4, s * 15.2, mats.trim, body);

      // Savage prow ram-blades & glowing jaw mandibles framing the Extinction Siege Lance
      box(26, 9.6, 7.6, 100, -0.4, s * 10.6, mats.hullDark, body);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(5.8, 22, 4), mats.turretMetal);
      tusk.rotation.z = -Math.PI / 2;
      tusk.rotation.x = Math.PI / 4;
      tusk.scale.set(1.0, 1.15, 0.92);
      tusk.position.set(112, -0.2, s * 10.6);
      body.add(tusk);
      const jawGlow = box(76, 2.2, 1.8, 62, 1.2, s * 5.6, mats.energyAccent, body);
      glows.push(jawGlow);

      // Brutal flared armored shoulder buttresses & dark-iron flank ribs with magma vents
      box(68, 11.4, 11.4, -18, 4.8, s * 39.2, mats.hullDark, body);
      box(34, 2.6, 2.2, -18, 10.6, s * 40.2, mats.trim, body);
      const flankMagma = box(54, 2.2, 1.8, -18, 4.2, s * 44.6, mats.energyAccent, body);
      glows.push(flankMagma);
      for (const rx of [-44, -22, 0, 22]) {
        box(4.8, 12.6, 3.8, rx, 3.8, s * 39.6, mats.turretMetal, body);
      }

      // Swept demonic crown-horn armor fins flaring tall and proud beside the citadel bridge
      const horn = box(32, 22.0, 4.8, -58, 21.0, s * 19.8, mats.hullDark, body);
      horn.rotation.z = 0.36;
      horn.rotation.x = s * 0.32;
      const hornEdge = box(28, 2.0, 1.6, -54, 28.0, s * 21.6, mats.energyAccent, body);
      hornEdge.rotation.z = 0.36;
      hornEdge.rotation.x = s * 0.32;
      glows.push(hornEdge);

      kit.addRadiatorFin(body, -68, 7.6, s * 28.5, 30, 9.6);
      kit.addWindowStrip(body, 28, 3.4, s * 33.4, 68, 12, 1.0);
    }

    // Colossal spinal keel, armored deck rib arches spanning the Extinction Lance canyon
    box(134, 13.6, 21.5, -30, -0.6, 0, mats.hullDark, body);
    addTwinForkSpinalChannel(body, mats, glows, 4, 98, 1.4, 8.8, 9);
    // Segmented dreadnought spinal ribcage bridging the molten lance trench
    for (const ax of [18, 42, 66]) {
      box(5.6, 2.8, 22.0, ax, 8.4, 0, mats.hullDark, body);
      box(3.2, 0.9, 23.0, ax, 9.9, 0, mats.trim, body);
    }
    const muzzleCore = box(10, 6.2, 8.4, 92, 0.8, 0, mats.energyAccent, body);
    glows.push(muzzleCore);
    kit.addVentralKeel(body, 142, 4.0, 28, -10, -7.2);
    // === VENTRAL UNDERSIDE: Dreadnought Ribcage Belly, Glowing Extinction Trench & Bow Chin Keel ===
    const vLanceTrench = box(116, 2.2, 5.2, 8, -11.4, 0, mats.energyAccent, body);
    glows.push(vLanceTrench);
    box(28, 5.4, 18.0, 74, -8.4, 0, mats.turretMetal, body);
    for (const rx of [-58, -32, -6, 20, 46, 70]) {
      box(5.8, 5.2, rx > 35 ? 36 : 56, rx, -9.2, 0, mats.hullDark, body);
      box(2.8, 1.4, rx > 35 ? 34 : 52, rx, -11.9, 0, mats.trim, body);
    }
    for (const s of [-1, 1] as const) {
      // Ventral magma radiator vents & armored flank strake ribs
      box(52, 2.8, 9.6, -18, -7.8, s * 24.5, mats.hullDark, body);
      const vMagma = box(40, 1.6, 3.2, -18, -9.4, s * 24.5, mats.energyAccent, body);
      glows.push(vMagma);
      // Forward broadside armored belt, vertical ribs & magma slit covering previously bare bow flank
      box(54, 4.2, 4.0, 52, -3.2, s * 26.8, mats.hullDark, body);
      const bowBeltGlow = box(44, 1.8, 1.6, 52, -1.2, s * 28.6, mats.energyAccent, body);
      glows.push(bowBeltGlow);
      for (const rx of [28, 48, 68]) {
        box(3.8, 11.4, 3.6, rx, -0.4, s * 26.0, mats.turretMetal, body);
      }
      // Lower rear armored skirt strake
      box(66, 3.2, 4.8, -28, -5.2, s * 39.2, mats.turretMetal, body);
    }
    kit.addBroadsideCasemates(body, -46, 54, 3.0, 38.2, 7, 1.4);

    // Towering Imperial Dread-Cathedral Citadel Spire & dorsal spine blades
    kit.addBridgeTower(body, -54, 8.4, 0, 44, 30, 27.0);
    for (const sx of [-18, -32, -46]) {
      const spine = box(10, 6.2, 2.8, sx, 11.4, 0, mats.hullDark, body);
      spine.rotation.z = -0.35;
    }
    const bridgeVisor = box(4.2, 2.4, 16.0, -32.5, 29.0, 0, mats.energyAccent, body);
    glows.push(bridgeVisor);
    kit.addRadarDish(body, -20, 10.0, 22, 1.35);
    kit.addRadarDish(body, -20, 10.0, -22, 1.35);

    // Armored overhanging stern engine cowling hood & oversized 6-nozzle engine bank
    box(20, 5.4, 66, -86, 7.6, 0, mats.hullDark, body);
    box(16, 1.2, 62, -86, 10.5, 0, mats.trim, body);
    for (const z of [-28, -17, -6, 6, 17, 28]) {
      kit.addEngine(body, -92, 0.8, z, Math.abs(z) < 12 ? 6.2 : 5.1, 13.4);
    }

    const crest = kit.getRoleCrest('dreadnought');
    const emblem = kit.getFactionDecal('emblem');
    const pennant = kit.getStrip('pennant');
    const warn = kit.getStrip('reactor_warn');
    const id = kit.getHullId('SBB-02', 'VORAN');
    for (const s of [-1, 1]) {
      kit.addDecalPlate(body, crest, 18, 18, 20, 9.85, s * 20.4);
      kit.addDecalPlate(body, id, 16, 7.6, 58, 9.85, s * 13.5);
      kit.addDecalPlate(body, pennant, 40, 5.2, -34, 9.85, s * 27.2);
      kit.addDecalPlate(body, warn, 82, 2.8, 42, 7.95, s * 7.6);
      kit.addDecalPlate(body, emblem, 12.0, 12.0, -70, 7.95, s * 29.4);
      kit.addSideDecalPlate(body, id, 21, 7.4, 34, 2.6, s * 34.4, s as 1 | -1);
    }
  },
};
