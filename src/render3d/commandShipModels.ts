import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { HeroBuilderKit } from './conceptShipModels';

export interface CommandShipMaterialPack {
  hull: THREE.MeshStandardMaterial;
  hullDark: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshBasicMaterial;
  engineGlow: THREE.MeshBasicMaterial;
  energyAccent: THREE.MeshBasicMaterial;
  empGlow: THREE.MeshBasicMaterial;
  cockpit: THREE.MeshPhysicalMaterial;
  turretMetal: THREE.MeshStandardMaterial;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildThanaricCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Monumental beveled Thanaric citadel hull matching Imperator craft
  const baseHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.96, 0],
        [hl * 0.92, hw * 0.24],
        [hl * 0.58, hw * 0.52],
        [hl * 0.24, hw * 0.62],
        [-hl * 0.08, hw * 0.92],
        [-hl * 0.54, hw * 0.96],
        [-hl * 0.88, hw * 0.72],
        [-hl * 0.96, hw * 0.44],
        [-hl * 0.96, 0],
      ],
      6.6,
      1.1,
      0.9,
    ),
    mats.hull,
  );
  baseHull.castShadow = true;
  baseHull.receiveShadow = true;
  body.add(baseHull);

  // Armored dorsal citadel upper deck
  const upperDeck = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.84, 0],
        [hl * 0.72, hw * 0.30],
        [hl * 0.16, hw * 0.50],
        [-hl * 0.44, hw * 0.64],
        [-hl * 0.78, hw * 0.48],
        [-hl * 0.80, 0],
      ],
      2.6,
      0.7,
      0.5,
    ),
    mats.hullDark,
  );
  upperDeck.position.y = 3.2;
  body.add(upperDeck);

  // Deep ventral keel & armored sub-belly
  kit.addVentralKeel(body, L * 0.78, 5.2, W * 0.36, -hl * 0.04, -3.2);

  // Blunt gilded Imperial ram prow bulkhead
  const prowPlate = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.98, 0],
        [hl * 0.92, hw * 0.26],
        [hl * 0.64, hw * 0.42],
        [hl * 0.58, 0],
      ],
      5.4,
      0.55,
      0.5,
    ),
    mats.trim,
  );
  prowPlate.position.y = 0.2;
  body.add(prowPlate);

  // Crimson command banner wings + gold trim rails + dorsal armor inlays
  const crestTex = kit.getRoleCrest('dreadnought');
  const emblemTex = kit.getFactionDecal('emblem');
  const idTex = kit.getHullId('CMD-01', 'LEGATE');
  const pennantTex = kit.getStrip('pennant');
  const warnTex = kit.getStrip('reactor_warn');

  for (const s of [-1, 1]) {
    const wingPts: [number, number][] = [
      [hl * 0.44, s * hw * 0.28],
      [hl * 0.18, s * hw * 0.54],
      [-hl * 0.16, s * hw * 0.86],
      [-hl * 0.58, s * hw * 0.88],
      [-hl * 0.72, s * hw * 0.56],
      [-hl * 0.66, s * hw * 0.30],
    ];
    if (s < 0) wingPts.reverse();
    const bannerWing = new THREE.Mesh(kit.makeExtrudedPolyXZ(wingPts, 1.35, 0.35), mats.accent);
    bannerWing.position.y = 3.95;
    body.add(bannerWing);

    // Swept gold edge trim rail
    addBox(body, L * 0.34, 0.85, 1.15, -hl * 0.34, 4.75, s * hw * 0.82, mats.trim);
    addBox(body, L * 0.48, 0.65, 1.35, hl * 0.18, 4.65, s * hw * 0.38, mats.trim);

    // Tall Imperial signal fin flanking bridge
    kit.addRadiatorFin(body, -hl * 0.30, 8.2, s * hw * 0.38, L * 0.22, 6.2);
    const finMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 7.2, 6), mats.trim);
    finMast.position.set(-hl * 0.34, 13.0, s * hw * 0.38);
    body.add(finMast);

    // Glowing deckside window gallery strips
    kit.addWindowStrip(body, hl * 0.12, 1.4, s * hw * 0.62, L * 0.26, 7, 0.7);
    kit.addWindowStrip(body, -hl * 0.32, 1.4, s * hw * 0.96, L * 0.32, 8, 0.7);

    // Ceremonial gold reactor vents along inner dorsal trench
    for (let i = 0; i < 3; i++) {
      addBox(body, L * 0.08, 0.65, 2.2, hl * (0.08 + i * 0.14), 4.72, s * hw * 0.16, mats.windowGlow);
    }

    // Hero decals flush on crimson wing decks & hull broadsides
    const eSz = Math.min(11.5, W * 0.24);
    kit.addDecalPlate(body, emblemTex, eSz, eSz, -hl * 0.28, 4.98, s * hw * 0.56);
    kit.addDecalPlate(body, pennantTex, L * 0.22, 4.2, hl * 0.22, 4.98, s * hw * 0.34, s * -0.22);
    kit.addDecalPlate(body, idTex, eSz * 0.98, eSz * 0.46, hl * 0.44, 4.98, s * hw * 0.26);
    kit.addDecalPlate(body, crestTex, eSz * 0.62, eSz * 0.62, -hl * 0.62, 4.98, s * hw * 0.58);
    kit.addSideDecalPlate(body, idTex, Math.min(16, L * 0.18), 4.8, -hl * 0.32, 0.4, s * (hw * 0.97 + 0.55), s as 1 | -1);
  }

  // Forward recessed reactor warning strip
  kit.addDecalPlate(body, warnTex, 3.8, W * 0.32, hl * 0.58, 4.98, 0, Math.PI / 2);

  // Broadside armored casemate batteries
  kit.addBroadsideCasemates(body, -hl * 0.56, -hl * 0.10, 0.8, hw * 0.90, 3, 0.82);

  // Elevated ceremonial bridge tower & glowing golden holo-beacon
  kit.addBridgeTower(body, -hl * 0.22, 4.5, 0, L * 0.26, W * 0.32, 8.8);
  kit.addRadarDish(body, hl * 0.08, 4.8, 0, 0.95);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 4.3, 2.2, 6), mats.trim);
  crown.position.set(-hl * 0.22, 13.8, 0);
  body.add(crown);

  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.32, 8, 24), mats.energyAccent);
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.set(-hl * 0.22, 14.9, 0);
  body.add(beaconRing);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.15, 0), mats.energyAccent);
  beacon.position.set(-hl * 0.22, 16.4, 0);
  body.add(beacon);

  // Quad shrouded Mach afterburner pods matching Imperator
  for (const zOff of [-hw * 0.38, -hw * 0.14, hw * 0.14, hw * 0.38]) {
    kit.addEngine(body, -hl * 0.98, 0.6, zOff, Math.abs(zOff) < hw * 0.2 ? 3.2 : 2.5, 7.2);
  }
}

function buildVanatiCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Sleek alabaster-white Republic diplomatic/tactical trimaran center hull
  const centerHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.99, 0],
        [hl * 0.80, hw * 0.14],
        [hl * 0.34, hw * 0.28],
        [-hl * 0.64, hw * 0.32],
        [-hl * 0.94, hw * 0.20],
        [-hl * 0.94, 0],
      ],
      5.0,
      0.85,
      0.7,
    ),
    mats.hull,
  );
  centerHull.castShadow = true;
  centerHull.receiveShadow = true;
  body.add(centerHull);

  // Sculpted upper spine deck
  const spineDeck = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.82, 0],
        [hl * 0.42, hw * 0.19],
        [-hl * 0.58, hw * 0.22],
        [-hl * 0.80, hw * 0.14],
        [-hl * 0.80, 0],
      ],
      1.9,
      0.45,
      0.4,
    ),
    mats.hullDark,
  );
  spineDeck.position.y = 2.65;
  body.add(spineDeck);

  kit.addVentralKeel(body, L * 0.66, 3.8, W * 0.18, -hl * 0.04, -2.5);

  const emblemTex = kit.getFactionDecal('emblem');
  const crestTex = kit.getRoleCrest('carrier');
  const idTex = kit.getHullId('CMD-02', 'CONSUL');
  const chevTex = kit.getStrip('chevron');

  // Swept trimaran wing pylons & outrigger nacelles
  for (const s of [-1, 1]) {
    const pylonPts: [number, number][] = [
      [hl * 0.24, s * hw * 0.24],
      [hl * 0.02, s * hw * 0.72],
      [-hl * 0.34, s * hw * 0.74],
      [-hl * 0.48, s * hw * 0.26],
    ];
    if (s < 0) pylonPts.reverse();
    const pylon = new THREE.Mesh(kit.makeExtrudedPolyXZ(pylonPts, 2.0, 0.38), mats.hullDark);
    pylon.position.y = 0.2;
    body.add(pylon);

    // Sleek tapered outer outrigger hull
    const outriggerPts: [number, number][] = [
      [hl * 0.58, s * hw * 0.80],
      [hl * 0.26, s * hw * 0.96],
      [-hl * 0.58, s * hw * 0.96],
      [-hl * 0.80, s * hw * 0.82],
      [-hl * 0.78, s * hw * 0.66],
      [hl * 0.18, s * hw * 0.66],
    ];
    if (s < 0) outriggerPts.reverse();
    const outrigger = new THREE.Mesh(kit.makeExtrudedPolyXZ(outriggerPts, 3.1, 0.5), mats.hull);
    outrigger.position.y = 0.3;
    body.add(outrigger);

    // Painted slate armor plate & cyan energy strip along outrigger spine
    addBox(body, L * 0.52, 0.48, W * 0.11, -hl * 0.08, 2.05, s * hw * 0.81, mats.accent);
    addBox(body, L * 0.56, 0.35, 0.75, -hl * 0.04, 2.38, s * hw * 0.81, mats.energyAccent);

    // Forward diplomatic telemetry blade
    const blade = addBox(body, L * 0.18, 0.9, 0.85, hl * 0.52, 0.9, s * hw * 0.80, mats.trim);
    blade.rotation.y = s * -0.14;

    // Dorsal radiator vane fins
    kit.addRadiatorFin(body, -hl * 0.46, 2.8, s * hw * 0.62, L * 0.18, 3.2);

    // Outrigger glowing cabin windows
    kit.addWindowStrip(body, -hl * 0.06, 0.8, s * hw * 0.97, L * 0.36, 9, 0.55);

    // Naval Republic markings on outriggers & pylon decks
    const eSz = Math.min(8.5, W * 0.17);
    kit.addDecalPlate(body, emblemTex, eSz, eSz, -hl * 0.02, 2.48, s * hw * 0.50);
    kit.addDecalPlate(body, idTex, eSz * 1.1, eSz * 0.48, -hl * 0.34, 2.48, s * hw * 0.81);
    kit.addDecalPlate(body, chevTex, L * 0.18, 3.6, hl * 0.18, 2.48, s * hw * 0.81);
    kit.addSideDecalPlate(body, idTex, Math.min(14, L * 0.16), 3.4, -hl * 0.12, 0.4, s * (hw * 0.96 + 0.58), s as 1 | -1);
  }

  // Forward hull ID crest
  kit.addDecalPlate(body, crestTex, 7.2, 7.2, hl * 0.46, 4.02, 0);
  kit.addDecalPlate(body, idTex, 9.6, 4.2, hl * 0.24, 4.02, 0);

  // Central sky-blue tactical holo-dome command bridge
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 7.2, 2.6, 16), mats.hullDark);
  plinth.position.set(-hl * 0.12, 4.8, 0);
  body.add(plinth);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 0.55, 16), mats.trim);
  collar.position.set(-hl * 0.12, 5.8, 0);
  body.add(collar);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4.6, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.cockpit,
  );
  dome.position.set(-hl * 0.12, 6.0, 0);
  body.add(dome);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.44, 10, 32), mats.energyAccent);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-hl * 0.12, 6.1, 0);
  body.add(ring);

  // Secondary telemetry radar & comms mast
  kit.addRadarDish(body, -hl * 0.44, 3.9, 0, 0.9);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 7.8, 8), mats.trim);
  mast.position.set(-hl * 0.12, 10.6, 0);
  body.add(mast);

  // Twin side bridge observation slits flush on plinth flanks
  for (const s of [-1, 1] as const) {
    kit.addWindowStrip(body, -hl * 0.12, 4.7, s * 6.5, 4.8, 4, 0.65);
  }

  // Sleek cyan-blue Republic Mach engines
  kit.addEngine(body, -hl * 0.95, 0.8, 0, 3.1, 7.0);
  kit.addEngine(body, -hl * 0.80, 0.5, hw * 0.80, 2.0, 5.2);
  kit.addEngine(body, -hl * 0.80, 0.5, -hw * 0.80, 2.0, 5.2);
}

function buildXyntariaCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // makeExtrudedPolyXZ rotates (x, y) -> (x, 0, -y), so negate Z to align with +Z attachments
  const toXZ = (pts: [number, number][]): [number, number][] =>
    pts.map(([x, z]): [number, number] => [x, -z]).reverse();

  // Asymmetric beveled obsidian & emerald neural command hub hull
  const mainPts: [number, number][] = [
    [hl * 0.90, -hw * 0.06],
    [hl * 0.72, hw * 0.28],
    [-hl * 0.12, hw * 0.46],
    [-hl * 0.84, hw * 0.34],
    [-hl * 0.94, 0],
    [-hl * 0.86, -hw * 0.42],
    [-hl * 0.24, -hw * 0.52],
    [hl * 0.46, -hw * 0.38],
  ];
  const mainHull = new THREE.Mesh(kit.makeExtrudedPolyXZ(toXZ(mainPts), 5.8, 0.95), mats.hull);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  body.add(mainHull);

  // Port heavy asymmetric sensor keel arm
  const portPts: [number, number][] = [
    [hl * 0.98, hw * 0.52],
    [hl * 0.94, hw * 0.76],
    [hl * 0.22, hw * 0.92],
    [-hl * 0.84, hw * 0.88],
    [-hl * 0.92, hw * 0.52],
    [-hl * 0.18, hw * 0.38],
  ];
  const portArm = new THREE.Mesh(kit.makeExtrudedPolyXZ(toXZ(portPts), 3.8, 0.65), mats.hullDark);
  portArm.position.y = 0.2;
  body.add(portArm);

  // Starboard beveled stabilizer vane
  const stbdPts: [number, number][] = [
    [hl * 0.28, -hw * 0.44],
    [-hl * 0.18, -hw * 0.92],
    [-hl * 0.68, -hw * 0.88],
    [-hl * 0.78, -hw * 0.46],
  ];
  const stbdVane = new THREE.Mesh(kit.makeExtrudedPolyXZ(toXZ(stbdPts), 2.5, 0.45), mats.accent);
  stbdVane.position.y = 0.4;
  body.add(stbdVane);

  kit.addVentralKeel(body, L * 0.72, 4.4, W * 0.32, -hl * 0.08, -2.9);

  // Emerald trim armor rails, stepped upper armor decks & neural data conduits
  const portDeckPts: [number, number][] = [
    [hl * 0.84, hw * 0.56],
    [hl * 0.78, hw * 0.74],
    [hl * 0.18, hw * 0.84],
    [-hl * 0.74, hw * 0.80],
    [-hl * 0.80, hw * 0.56],
    [-hl * 0.14, hw * 0.44],
  ];
  const portDeck = new THREE.Mesh(kit.makeExtrudedPolyXZ(toXZ(portDeckPts), 1.4, 0.35), mats.accent);
  portDeck.position.y = 2.15;
  body.add(portDeck);

  const dorsalPlinthPts: [number, number][] = [
    [hl * 0.56, -hw * 0.04],
    [hl * 0.40, hw * 0.24],
    [-hl * 0.22, hw * 0.32],
    [-hl * 0.68, hw * 0.22],
    [-hl * 0.72, -hw * 0.24],
    [-hl * 0.18, -hw * 0.38],
    [hl * 0.36, -hw * 0.26],
  ];
  const dorsalPlinth = new THREE.Mesh(kit.makeExtrudedPolyXZ(toXZ(dorsalPlinthPts), 2.2, 0.45), mats.hullDark);
  dorsalPlinth.position.y = 3.2;
  body.add(dorsalPlinth);

  addBox(body, L * 0.74, 0.55, 0.88, hl * 0.04, 3.05, hw * 0.66, mats.energyAccent);
  addBox(body, L * 0.54, 0.55, 0.95, -hl * 0.16, 4.35, -hw * 0.24, mats.trim);
  addBox(body, L * 0.36, 0.55, 0.85, -hl * 0.36, 2.0, -hw * 0.70, mats.trim);
  addBox(body, L * 0.28, 0.42, 0.62, hl * 0.46, 3.25, hw * 0.18, mats.energyAccent);

  // Armored forward neural array brow blades (replacing flat prow slab)
  for (const zOff of [-hw * 0.16, hw * 0.12]) {
    const blade = addBox(body, L * 0.16, 1.4, 1.6, hl * 0.78, 1.8, zOff, mats.hullDark);
    blade.rotation.y = zOff > 0 ? 0.12 : -0.10;
    addBox(body, L * 0.12, 0.38, 0.55, hl * 0.81, 2.55, zOff, mats.energyAccent);
  }

  // Glowing side window galleries & broadside defensive casemates
  kit.addWindowStrip(body, hl * 0.16, 1.0, hw * 0.92, L * 0.42, 10, 0.6);
  kit.addWindowStrip(body, -hl * 0.12, 1.2, -hw * 0.50, L * 0.28, 7, 0.6);
  kit.addBroadsideCasemates(body, -hl * 0.46, hl * 0.12, 0.6, hw * 0.50, 2, 0.78);
  kit.addBroadsideCasemates(body, -hl * 0.42, hl * 0.34, 0.4, hw * 0.88, 3, 0.72);

  // Decals & neural fleet markings
  const emblemTex = kit.getFactionDecal('emblem');
  const crestTex = kit.getRoleCrest('shield');
  const idTex = kit.getHullId('CMD-03', 'ARCHON');
  const chevTex = kit.getStrip('chevron');

  kit.addDecalPlate(body, emblemTex, 8.8, 8.8, hl * 0.36, 4.42, -hw * 0.04);
  kit.addDecalPlate(body, idTex, 10.6, 4.6, -hl * 0.48, 4.42, -hw * 0.06);
  kit.addDecalPlate(body, crestTex, 6.8, 6.8, -hl * 0.38, 2.02, -hw * 0.68);
  kit.addDecalPlate(body, chevTex, L * 0.24, 3.8, hl * 0.44, 3.12, hw * 0.66);
  kit.addSideDecalPlate(body, idTex, Math.min(15, L * 0.18), 4.0, -hl * 0.24, 0.4, hw * 0.93 + 0.55, 1);

  // Imposing multi-tier armored hexagonal NEURAL COMMAND CITADEL (NO floating green hoop!)
  const cx = -hl * 0.12;
  const cz = -hw * 0.04;

  const baseHex = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 10.6, 2.8, 6), mats.hullDark);
  baseHex.position.set(cx, 5.2, cz);
  body.add(baseHex);

  const collarTrim = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 0.55, 6), mats.trim);
  collarTrim.position.set(cx, 6.5, cz);
  body.add(collarTrim);

  const coreDeck = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 7.6, 2.6, 6), mats.hull);
  coreDeck.position.set(cx, 7.9, cz);
  body.add(coreDeck);

  // Panoramic recessed emerald command visor slit wrapping forward faces
  const visorBand = new THREE.Mesh(new THREE.CylinderGeometry(6.45, 6.75, 0.72, 6), mats.windowGlow);
  visorBand.position.set(cx, 8.2, cz);
  body.add(visorBand);

  // Sloped stealth armored crown cap with dorsal glowing neural conduit seam
  const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 6.3, 1.8, 6), mats.hullDark);
  crownCap.position.set(cx, 10.0, cz);
  body.add(crownCap);

  const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 0.65, 6), mats.energyAccent);
  coreGlow.position.set(cx, 10.95, cz);
  body.add(coreGlow);

  // Low-profile horizontal armored sensor halo ring tucked cleanly around crown (NOT vertical hoop!)
  const sensorHalo = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.34, 6, 6), mats.trim);
  sensorHalo.rotation.x = Math.PI / 2;
  sensorHalo.position.set(cx, 9.2, cz);
  body.add(sensorHalo);

  // Twin swept obsidian neural relay fins + side armored sponsons flanking citadel
  for (const s of [-1, 1] as const) {
    const fin = addBox(body, L * 0.24, 5.2, 1.35, cx - 1.4, 8.4, cz + s * 7.8, mats.hullDark);
    fin.rotation.x = s * -0.26;
    fin.rotation.y = s * -0.14;
    const finStrip = addBox(body, L * 0.16, 0.42, 0.48, cx - 0.8, 10.6, cz + s * 8.4, mats.energyAccent);
    finStrip.rotation.x = s * -0.26;
    finStrip.rotation.y = s * -0.14;

    const sponson = addBox(body, L * 0.18, 2.2, 3.2, cx, 6.0, cz + s * 7.4, mats.accent);
    sponson.rotation.y = s * 0.16;

    // Angled twin telemetry spires rising cleanly behind citadel
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.38, 7.4, 6), mats.trim);
    spire.position.set(cx - 4.4, 12.6, cz + s * 3.8);
    spire.rotation.z = 0.14;
    body.add(spire);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mats.energyAccent);
    tip.position.set(cx - 4.9, 16.3, cz + s * 3.8);
    body.add(tip);
  }

  // Forward armored command visor prow & aft sensor masts
  addBox(body, 6.2, 1.8, 6.4, cx + 6.4, 7.2, cz, mats.hullDark);
  addBox(body, 1.6, 0.72, 5.0, cx + 9.2, 7.5, cz, mats.energyAccent);

  kit.addRadarDish(body, -hl * 0.56, 4.45, -hw * 0.12, 0.98);
  kit.addRadiatorFin(body, -hl * 0.56, 4.6, hw * 0.62, L * 0.22, 4.6);
  kit.addRadiatorFin(body, -hl * 0.46, 3.0, -hw * 0.66, L * 0.16, 3.2);

  // Shrouded verdant-emerald Mach afterburner spines
  kit.addEngine(body, -hl * 0.95, 0.8, -hw * 0.16, 3.0, 6.8);
  kit.addEngine(body, -hl * 0.90, 0.6, hw * 0.18, 2.3, 5.6);
  kit.addEngine(body, -hl * 0.92, 0.6, hw * 0.68, 2.2, 5.6);
}

function buildDronosCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const toXZ = (pts: [number, number][]): [number, number][] =>
    pts.map(([x, z]): [number, number] => [x, -z]).reverse();

  // Asymmetric gunmetal telemetry barge hull welded from stripped ore haulers
  const mainPts: [number, number][] = [
    [hl * 0.92, -hw * 0.14],
    [hl * 0.68, hw * 0.58],
    [-hl * 0.14, hw * 0.86],
    [-hl * 0.88, hw * 0.72],
    [-hl * 0.96, -hw * 0.52],
    [-hl * 0.24, -hw * 0.92],
    [hl * 0.56, -hw * 0.68],
  ];
  const mainHull = new THREE.Mesh(kit.makeExtrudedPolyXZ(toXZ(mainPts), 6.2, 0.9), mats.hull);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  body.add(mainHull);

  // Offset heavy iron command blockhouse + hazard orange armor collar
  addBox(body, L * 0.62, 2.8, W * 0.48, -hl * 0.08, 4.2, hw * 0.12, mats.hullDark);
  addBox(body, L * 0.18, 3.2, W * 0.52, hl * 0.18, 4.3, hw * 0.12, mats.accent);
  addBox(body, L * 0.48, 2.6, W * 0.34, -hl * 0.22, 6.4, hw * 0.16, mats.hull);
  // Slit orange diagnostic sensor visor
  addBox(body, 1.4, 1.2, W * 0.28, hl * 0.04, 6.8, hw * 0.16, mats.windowGlow);

  // Signature twin asymmetrical long-range signal broadcast towers & rotating dish
  const towerA = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.85, 16.5, 6), mats.trim);
  towerA.position.set(-hl * 0.26, 14.5, hw * 0.28);
  body.add(towerA);
  const beaconA = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), mats.energyAccent);
  beaconA.position.set(-hl * 0.26, 22.8, hw * 0.28);
  body.add(beaconA);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.36, 8, 20), mats.energyAccent);
  ringA.rotation.x = Math.PI / 2;
  ringA.position.set(-hl * 0.26, 18.2, hw * 0.28);
  body.add(ringA);

  const towerB = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.58, 11.5, 6), mats.hullDark);
  towerB.position.set(-hl * 0.42, 11.2, -hw * 0.48);
  body.add(towerB);
  addBox(body, 6.4, 0.9, 1.1, -hl * 0.42, 15.6, -hw * 0.48, mats.accent);

  // Starboard exhaust stacks
  for (const sx of [-hl * 0.56, -hl * 0.38]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 8.2, 8), mats.hullDark);
    stack.position.set(sx, 7.6, -hw * 0.26);
    body.add(stack);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 1.1, 8), mats.accent);
    collar.position.set(sx, 10.6, -hw * 0.26);
    body.add(collar);
  }

  kit.addRadarDish(body, hl * 0.42, 4.6, -hw * 0.24, 1.15);
  kit.addVentralKeel(body, L * 0.72, 4.8, W * 0.38, -hl * 0.04, -3.4);

  const idTex = kit.getHullId('SIG-01', 'PROPHET');
  kit.addDecalPlate(body, idTex, 10.4, 4.6, hl * 0.46, 3.3, hw * 0.14);

  kit.addEngine(body, -hl * 0.96, 0.8, -hw * 0.28, 2.9, 6.6);
  kit.addEngine(body, -hl * 0.94, 0.8, hw * 0.16, 3.2, 7.2);
  kit.addEngine(body, -hl * 0.90, 0.6, hw * 0.52, 2.2, 5.4);
}

export const COMMAND_SHIP_BUILDERS: Record<
  string,
  (unit: UnitDef, body: THREE.Group, mats: CommandShipMaterialPack, kit: HeroBuilderKit) => void
> = {
  thanaric_command_ship: buildThanaricCommandShip,
  vanati_command_ship: buildVanatiCommandShip,
  xyntaria_command_ship: buildXyntariaCommandShip,
  dronos_command_ship: buildDronosCommandShip,
};

export function getCommandShipTurretDeckY(unitId: string): number | null {
  if (unitId === 'thanaric_command_ship') return 4.95;
  if (unitId === 'vanati_command_ship') return 3.95;
  if (unitId === 'xyntaria_command_ship') return 4.8;
  if (unitId === 'dronos_command_ship') return 5.2;
  return null;
}
