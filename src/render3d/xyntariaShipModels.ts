import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import {
  getCarrierRunwayTexture,
  getFactionDecalTexture,
  getHullNumberTexture,
  getShipRoleEmblemTexture,
} from './proceduralTextures';
import type { ConceptMaterialPack } from './conceptShipModels';

export type XyntariaAddNozzleFn = (
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  len: number
) => void;

export type XyntariaShipBuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
) => void;

function symHull(pts: [number, number][], thickness: number, bevelSize = 1.0, bevelThickness = 0.85): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  for (let i = pts.length - 1; i >= 0; i--) if (pts[i][1] !== 0) s.lineTo(pts[i][0], -pts[i][1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: bevelSize > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -thickness * 0.5, 0);
  g.computeVertexNormals();
  return g;
}

function polyXZ(pts: [number, number][], thickness: number, bevel = 0.7): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelSegments: 1,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel * 0.8,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -thickness * 0.5, 0);
  g.computeVertexNormals();
  return g;
}

function box(p: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}

function cyl(
  p: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  m: THREE.Material,
  rotZ = 0,
  rotX = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), m);
  mesh.position.set(x, y, z);
  if (rotZ) mesh.rotation.z = rotZ;
  if (rotX) mesh.rotation.x = rotX;
  p.add(mesh);
  return mesh;
}

function ringXZ(
  p: THREE.Object3D,
  radius: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  m: THREE.Material,
  tubularSegs = 24,
  arc = Math.PI * 2,
  rotY = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, tubularSegs, arc), m);
  mesh.rotation.x = Math.PI / 2;
  if (rotY) mesh.rotation.z = rotY;
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}

function windows(p: THREE.Object3D, x: number, y: number, z: number, lenX: number, count: number, m: THREE.Material, h = 0.55): void {
  const seg = Math.max(0.55, lenX / (count * 2));
  const step = lenX / Math.max(1, count);
  for (let i = 0; i < count; i++) {
    box(p, seg, h, 0.48, x - lenX * 0.5 + step * (i + 0.5), y, z, m);
  }
}

/** Signature Xyntaria hexagonal cyber-spire command bridge with glowing halo collar & twin neural fins. */
function cyberBridge(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  m: ConceptMaterialPack,
  glows?: THREE.Mesh[]
): void {
  // Stepped hexagonal citadel pedestal
  cyl(p, 5.2 * scale, 6.4 * scale, 3.4 * scale, 6, x, y + 1.7 * scale, z, m.hullDark);
  cyl(p, 3.6 * scale, 4.4 * scale, 3.0 * scale, 6, x - 0.3 * scale, y + 4.7 * scale, z, m.hull);
  // Glowing emerald visor-band around forward bridge brow
  const visor = box(p, 2.2 * scale, 1.15 * scale, 5.6 * scale, x + 2.6 * scale, y + 4.8 * scale, z, m.windowGlow);
  if (glows) glows.push(visor);
  // Signature floating halo ring framing the spire crown
  const halo = ringXZ(p, 3.4 * scale, 0.42 * scale, x - 0.3 * scale, y + 6.9 * scale, z, m.energyAccent, 18);
  if (glows) glows.push(halo);
  // Swept cyber-antenna twin fins
  for (const s of [-1, 1]) {
    const fin = box(p, 3.6 * scale, 4.6 * scale, 0.65 * scale, x - 1.8 * scale, y + 6.8 * scale, z + s * 2.5 * scale, m.accent);
    fin.rotation.z = 0.28;
    fin.rotation.x = s * 0.14;
  }
}

function decalPlate(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  opaque = false
): void {
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: !opaque,
    depthWrite: opaque,
    roughness: 0.72,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    alphaTest: opaque ? 0 : 0.04,
  });
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rotY !== 0) mesh.rotation.y = rotY;
  mesh.userData.isDecal = true;
  mesh.renderOrder = opaque ? 0 : 1;
  parent.add(mesh);
}

// =========================================================================
// XYNTARIA BASES & ORBITAL STATIONS — Concentric Bio-Cyber Rings
// =========================================================================

function buildXyntariaBase(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[]
): void {
  const r = unit.length * 0.48;
  // Massive hexagonal armored core tower + upper neural spire
  cyl(body, r * 0.34, r * 0.42, 24, 6, 0, 0, 0, m.hull);
  cyl(body, r * 0.22, r * 0.30, 34, 6, 0, 5, 0, m.hullDark);
  const dome = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.17, 1), m.energyAccent);
  dome.position.y = 24;
  body.add(dome);
  glows.push(dome);

  // Triple concentric armored & glowing orbital rings (distinct layered crown silhouette)
  ringXZ(body, r * 0.56, 4.8, 0, -4, 0, m.hullDark, 24);
  const midGlow = ringXZ(body, r * 0.66, 1.5, 0, 5.5, 0, m.energyAccent, 36);
  glows.push(midGlow);
  ringXZ(body, r * 0.84, 5.4, 0, 0, 0, m.hull, 30);
  ringXZ(body, r * 0.84, 1.2, 0, 5.4, 0, m.trim, 36);

  // 4 sweeping heavy orbital docking wings + 4 diagonal capacitor pylons
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.rotation.y = (i * Math.PI) / 2;
    box(g, r * 0.72, 9.0, 17, r * 0.56, 0, 0, m.hull);
    box(g, r * 0.42, 13.5, 24, r * 0.82, 1.2, 0, m.accent);
    box(g, 16, 6.2, 14, r * 0.96, 4.2, 0, m.hullDark);
    const tip = box(g, 8, 2.2, 10, r * 0.98, 7.8, 0, m.energyAccent);
    glows.push(tip);
    windows(g, r * 0.56, 3.0, 8.8, 24, 6, m.windowGlow);
    windows(g, r * 0.56, 3.0, -8.8, 24, 6, m.windowGlow);
    body.add(g);

    const d = new THREE.Group();
    d.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    box(d, r * 0.52, 5.2, 9, r * 0.52, -3.5, 0, m.hullDark);
    cyl(d, 4.2, 5.2, 14, 6, r * 0.78, 1.5, 0, m.accent);
    const cell = cyl(d, 2.8, 2.8, 2.2, 6, r * 0.78, 9.2, 0, m.energyAccent);
    glows.push(cell);
    body.add(d);
  }
  decalPlate(body, getFactionDecalTexture('xyntaria', 'emblem'), 26, 26, 0, 12.2, 0);
}

function buildXyntariaDefenseStation(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[]
): void {
  const r = unit.length * 0.46;
  cyl(body, r * 0.36, r * 0.48, 16, 6, 0, 0, 0, m.hull);
  const ring = ringXZ(body, r * 0.68, 3.8, 0, 0, 0, m.hullDark, 18);
  void ring;
  const gRing = ringXZ(body, r * 0.68, 1.0, 0, 4.0, 0, m.energyAccent, 24);
  glows.push(gRing);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.22, 0), m.energyAccent);
  core.position.y = 10.5;
  body.add(core);
  glows.push(core);

  // 3 bold sweeping armored shield-petal bastions (distinct tri-radial silhouette!)
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.rotation.y = (i * Math.PI * 2) / 3;
    const petal = new THREE.Mesh(
      polyXZ(
        [
          [r * 0.96, r * 0.36],
          [r * 0.88, -r * 0.36],
          [r * 0.36, -r * 0.48],
          [r * 0.36, r * 0.48],
        ],
        9.6,
        1.0
      ),
      m.accent
    );
    g.add(petal);
    cyl(g, 5.2, 6.2, 12, 6, r * 0.72, 2.2, 0, m.hullDark);
    const beacon = box(g, 5.2, 1.4, 8.2, r * 0.86, 5.8, 0, m.trim);
    glows.push(beacon);
    body.add(g);
  }
}

// =========================================================================
// CAPITAL SHIPS — Asymmetric Ring/Catamaran/Mandible/Cruciform Silhouettes
// =========================================================================

function buildResoluteCarrier(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Tri-hull orbital drydock carrier: heavy central spine + TWO detached wide launch cradles
  box(body, L * 0.84, 12.2, W * 0.24, -hl * 0.04, 1.5, 0, m.hullDark);
  box(body, L * 0.32, 11.4, W * 0.98, -hl * 0.48, 0.8, 0, m.hull);
  box(body, L * 0.14, 7.6, W * 0.78, hl * 0.22, 1.2, 0, m.hullDark);

  // Twin broad curved-bow launch cradles flanking open glowing flight channels
  for (const s of [-1, 1]) {
    const cradle = new THREE.Mesh(
      polyXZ(
        [
          [hl * 0.96, s * hw * 0.42],
          [hl * 0.82, s * hw * 0.96],
          [-hl * 0.68, s * hw * 0.98],
          [-hl * 0.92, s * hw * 0.64],
          [-hl * 0.82, s * hw * 0.42],
          [hl * 0.66, s * hw * 0.42],
        ],
        9.4,
        1.2
      ),
      m.hull
    );
    cradle.position.y = 2.6;
    body.add(cradle);

    // Emerald hangar deck slab & crisp runway markings
    box(body, L * 0.76, 1.6, W * 0.24, L * 0.06, 7.8, s * hw * 0.68, m.deck);
    box(body, L * 0.72, 1.4, 1.6, L * 0.06, 8.8, s * hw * 0.88, m.trim);
    const gate = box(body, 5.2, 5.0, W * 0.18, hl * 0.86, 3.2, s * hw * 0.68, m.windowGlow);
    glows.push(gate);
    windows(body, -hl * 0.05, 4.4, s * hw * 0.98, L * 0.62, 12, m.windowGlow);

    decalPlate(body, getCarrierRunwayTexture('xyntaria', '05'), L * 0.62, W * 0.22, L * 0.06, 8.75, s * hw * 0.68, 0, true);

    // Glowing overhead gantry arches spanning each hangar bay
    for (const ax of [-0.15, 0.34]) {
      box(body, 5.0, 2.2, W * 0.34, hl * ax, 10.2, s * hw * 0.68, m.accent);
      const strip = box(body, 2.2, 0.9, W * 0.30, hl * ax, 11.4, s * hw * 0.68, m.energyAccent);
      glows.push(strip);
    }

    addNozzle(body, -hl * 0.94, 1.4, s * hw * 0.68, 4.8, 8.4);
    addNozzle(body, -hl * 0.90, 0.4, s * hw * 0.34, 3.6, 7.2);
  }

  // Forward emerald shield-prow halo frame
  const halo = ringXZ(body, W * 0.20, 1.4, hl * 0.56, 3.2, 0, m.energyAccent, 24);
  glows.push(halo);
  cyberBridge(body, -hl * 0.46, 7.4, 0, 1.42, m, glows);
  decalPlate(body, getFactionDecalTexture('xyntaria', 'emblem'), 14, 14, -hl * 0.14, 7.8, 0);
}

function buildSovereignBattleship(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Monumental CRUCIFORM split-prow dreadnought — totally distinct from any triangle/wedge!
  // Rear engineering citadel block
  const stern = new THREE.Mesh(
    symHull(
      [
        [hl * 0.12, hw * 0.44],
        [-hl * 0.36, hw * 0.68],
        [-hl * 0.86, hw * 0.62],
        [-hl * 0.98, hw * 0.36],
        [-hl * 0.98, 0],
      ],
      14.5,
      1.6,
      1.3
    ),
    m.hullDark
  );
  body.add(stern);

  // Broad transverse CRUCIFORM heavy broadside armor wings mid-hull
  const cross = new THREE.Mesh(
    symHull(
      [
        [hl * 0.26, hw * 0.52],
        [hl * 0.08, hw * 0.99],
        [-hl * 0.34, hw * 0.99],
        [-hl * 0.46, hw * 0.48],
      ],
      11.8,
      1.4,
      1.1
    ),
    m.hull
  );
  cross.position.y = 0.8;
  body.add(cross);

  // Twin thick armored split-bow prows wrapping an exposed glowing emerald plasma-core trench!
  for (const s of [-1, 1]) {
    const prow = new THREE.Mesh(
      polyXZ(
        [
          [hl * 0.98, s * hw * 0.16],
          [hl * 0.84, s * hw * 0.42],
          [hl * 0.12, s * hw * 0.52],
          [-hl * 0.04, s * hw * 0.18],
        ],
        11.2,
        1.2
      ),
      m.hull
    );
    prow.position.y = 1.6;
    body.add(prow);
    box(body, L * 0.42, 3.2, W * 0.16, hl * 0.48, 8.2, s * hw * 0.30, m.accent);
    // Outrigger shoulder capacitor pods on the cruciform tips
    cyl(body, 6.2, 7.4, 13.5, 6, -hl * 0.14, 1.8, s * hw * 0.88, m.accent);
    const tipGlow = cyl(body, 3.2, 3.2, 2.2, 6, -hl * 0.14, 9.2, s * hw * 0.88, m.energyAccent);
    glows.push(tipGlow);
    windows(body, -hl * 0.14, 4.8, s * hw * 0.99, L * 0.22, 6, m.windowGlow);
    addNozzle(body, -hl * 0.96, 1.0, s * hw * 0.30, 4.6, 8.4);
    addNozzle(body, -hl * 0.48, 0.2, s * hw * 0.78, 3.8, 7.2);
  }

  // Exposed emerald spinal plasma reactor core + transverse energy collar
  const spineCore = box(body, L * 0.56, 4.2, 4.8, hl * 0.42, 2.2, 0, m.energyAccent);
  glows.push(spineCore);
  const coreRing = ringXZ(body, W * 0.19, 1.4, hl * 0.04, 8.6, 0, m.trim, 24);
  glows.push(coreRing);

  cyberBridge(body, -hl * 0.38, 8.2, 0, 1.56, m, glows);
  addNozzle(body, -hl * 0.99, 1.2, 0, 5.4, 9.0);
  decalPlate(body, getHullNumberTexture('BB-07', 'xyntaria', 'SOVEREIGN'), 15, 7.5, -hl * 0.68, 8.2, 0);
}

function buildVanguardBattlecruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Crescent-mandible assault battlecruiser — sweeping curved rail-arms framing a glowing core orb!
  const coreBody = new THREE.Mesh(
    symHull(
      [
        [hl * 0.44, hw * 0.38],
        [-hl * 0.18, hw * 0.78],
        [-hl * 0.76, hw * 0.74],
        [-hl * 0.96, hw * 0.36],
        [-hl * 0.96, 0],
      ],
      11.6,
      1.4,
      1.1
    ),
    m.hullDark
  );
  body.add(coreBody);

  // Twin sweeping heavy forward-curving mandible railgun arms
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(
      polyXZ(
        [
          [hl * 0.99, s * hw * 0.24],
          [hl * 0.86, s * hw * 0.64],
          [hl * 0.26, s * hw * 0.98],
          [-hl * 0.42, s * hw * 0.92],
          [-hl * 0.52, s * hw * 0.56],
          [hl * 0.14, s * hw * 0.62],
          [hl * 0.68, s * hw * 0.36],
        ],
        8.8,
        1.0
      ),
      m.hull
    );
    arm.position.y = 1.4;
    body.add(arm);
    box(body, L * 0.48, 2.4, 2.2, hl * 0.46, 6.2, s * hw * 0.44, m.accent);
    const railGlow = box(body, L * 0.38, 1.1, 1.2, hl * 0.54, 6.6, s * hw * 0.32, m.trim);
    glows.push(railGlow);
    windows(body, 0, 3.8, s * hw * 0.95, L * 0.38, 7, m.windowGlow);
    addNozzle(body, -hl * 0.94, 0.8, s * hw * 0.24, 4.2, 7.6);
    addNozzle(body, -hl * 0.84, 0.2, s * hw * 0.60, 3.4, 6.6);
  }

  // Suspended emerald accelerator sphere clenched inside the forward mandibles
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(5.6, 1), m.energyAccent);
  orb.position.set(hl * 0.54, 2.4, 0);
  body.add(orb);
  glows.push(orb);
  const orbRing = ringXZ(body, 8.6, 0.95, hl * 0.54, 2.4, 0, m.trim, 20);
  glows.push(orbRing);

  cyberBridge(body, -hl * 0.32, 6.8, 0, 1.28, m, glows);
  decalPlate(body, getShipRoleEmblemTexture('battlecruiser', 'xyntaria'), 10, 10, hl * 0.04, 6.4, 0);
}

function buildAtlasDestroyer(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Hexagonal central bastion flanked by 4 bold drum-magazine missile outrigger pods!
  cyl(body, W * 0.28, W * 0.32, 11.4, 6, 0, 0.8, 0, m.hullDark);
  box(body, L * 0.88, 8.6, W * 0.34, 0, 0.6, 0, m.hull);
  box(body, L * 0.32, 7.2, W * 0.94, hl * 0.26, 0.8, 0, m.hullDark);
  box(body, L * 0.32, 7.2, W * 0.94, -hl * 0.28, 0.8, 0, m.hullDark);

  // 4 heavy cylindrical VLS missile silos out on the four corners
  for (const sx of [-0.28, 0.26]) {
    for (const sz of [-1, 1]) {
      const px = hl * sx;
      const pz = sz * hw * 0.78;
      cyl(body, 9.2, 10.4, 11.2, 8, px, 2.2, pz, m.accent);
      cyl(body, 6.6, 6.6, 1.8, 8, px, 8.2, pz, m.hullDark);
      const cell = ringXZ(body, 5.4, 0.85, px, 9.1, pz, m.energyAccent, 16);
      glows.push(cell);
      const core = cyl(body, 2.6, 2.6, 2.0, 6, px, 9.0, pz, m.trim);
      glows.push(core);
    }
  }
  const nose = box(body, 5.2, 3.6, W * 0.22, hl * 0.84, 1.6, 0, m.energyAccent);
  glows.push(nose);
  cyberBridge(body, -hl * 0.04, 6.6, 0, 1.18, m, glows);
  decalPlate(body, getHullNumberTexture('DD-06', 'xyntaria', 'ATLAS'), 13, 6.5, hl * 0.56, 5.4, 0);

  for (const s of [-1, 1]) {
    addNozzle(body, -hl * 0.90, 0.6, s * hw * 0.20, 3.8, 7.0);
    addNozzle(body, -hl * 0.78, 0.0, s * hw * 0.58, 3.2, 6.2);
  }
}

// =========================================================================
// CRUISERS — Ring-Core, Tri-Drum, Gantry-Claw & Curved Aegis Bow
// =========================================================================

function buildConcordCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Split-keel cruiser wrapping a signature circular emerald shield-halo core!
  box(body, L * 0.36, 9.0, W * 0.44, hl * 0.52, 0.8, 0, m.hull);
  box(body, L * 0.42, 9.8, W * 0.68, -hl * 0.44, 0.8, 0, m.hullDark);
  for (const s of [-1, 1]) {
    box(body, L * 0.76, 6.2, W * 0.20, -hl * 0.04, 0.6, s * hw * 0.70, m.hull);
    box(body, L * 0.54, 2.4, 2.4, 0, 4.4, s * hw * 0.70, m.accent);
    windows(body, 0, 2.0, s * hw * 0.82, L * 0.48, 7, m.windowGlow);
    addNozzle(body, -hl * 0.92, 0.4, s * hw * 0.30, 3.3, 6.2);
  }
  // Open central glowing ring reactor
  const ring = ringXZ(body, W * 0.27, 1.8, hl * 0.04, 2.0, 0, m.hullDark, 20);
  void ring;
  const gRing = ringXZ(body, W * 0.27, 0.85, hl * 0.04, 3.6, 0, m.energyAccent, 24);
  glows.push(gRing);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(4.2, 0), m.trim);
  core.position.set(hl * 0.04, 2.6, 0);
  body.add(core);
  glows.push(core);

  cyberBridge(body, -hl * 0.42, 5.8, 0, 1.0, m, glows);
  decalPlate(body, getHullNumberTexture('CA-09', 'xyntaria', 'CONCORD'), 11, 5.5, hl * 0.54, 5.5, 0);
}

function buildTempestCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Wide tri-drum flak cruiser: 3 heavy cylindrical gun-drums joined by glowing emerald cross-spars!
  box(body, L * 0.88, 7.6, W * 0.26, 0, 0.6, 0, m.hullDark);
  box(body, L * 0.28, 5.6, W * 0.92, hl * 0.04, 0.4, 0, m.hull);
  cyl(body, 7.6, 8.6, 9.2, 8, hl * 0.46, 1.4, 0, m.accent);
  const fc = ringXZ(body, 6.2, 0.75, hl * 0.46, 6.2, 0, m.energyAccent, 18);
  glows.push(fc);

  for (const s of [-1, 1]) {
    cyl(body, 8.2, 9.2, 9.8, 8, hl * 0.04, 1.6, s * hw * 0.74, m.accent);
    const sc = ringXZ(body, 6.6, 0.8, hl * 0.04, 6.8, s * hw * 0.74, m.trim, 18);
    glows.push(sc);
    box(body, L * 0.36, 1.2, 1.8, -hl * 0.22, 3.6, s * hw * 0.46, m.energyAccent);
    addNozzle(body, -hl * 0.90, 0.4, s * hw * 0.26, 3.2, 6.0);
  }
  cyberBridge(body, -hl * 0.38, 4.6, 0, 0.96, m, glows);
}

function buildReclaimerCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Open-arc drydock repair gantry with twin curved cranes cradling a floating nanite octahedron!
  const stern = new THREE.Mesh(
    symHull(
      [
        [hl * 0.22, hw * 0.46],
        [-hl * 0.14, hw * 0.94],
        [-hl * 0.84, hw * 0.84],
        [-hl * 0.94, 0],
      ],
      9.8,
      1.1,
      0.9
    ),
    m.hullDark
  );
  body.add(stern);

  for (const s of [-1, 1]) {
    const boom = new THREE.Mesh(
      polyXZ(
        [
          [hl * 0.98, s * hw * 0.30],
          [hl * 0.92, s * hw * 0.68],
          [hl * 0.08, s * hw * 0.88],
          [-hl * 0.06, s * hw * 0.44],
        ],
        7.8,
        0.8
      ),
      m.hull
    );
    body.add(boom);
    cyl(body, 3.8, 3.8, 18, 10, -hl * 0.34, 6.2, s * hw * 0.50, m.accent, Math.PI / 2);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), m.energyAccent);
    tip.position.set(hl * 0.96, 1.6, s * hw * 0.48);
    body.add(tip);
    glows.push(tip);
    addNozzle(body, -hl * 0.90, 0.6, s * hw * 0.36, 3.3, 6.2);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(4.4, 0), m.energyAccent);
  core.position.set(hl * 0.52, 2.2, 0);
  body.add(core);
  glows.push(core);
  ringXZ(body, 7.6, 0.8, hl * 0.52, 2.2, 0, m.trim, 20);

  cyberBridge(body, -hl * 0.44, 5.2, 0, 0.96, m, glows);
  decalPlate(body, getShipRoleEmblemTexture('repair', 'xyntaria'), 9.5, 9.5, -hl * 0.14, 5.2, 0);
}

function buildProvidenceCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Iconic wide CRESCENT-BOW Aegis shield wall — completely unmistakable frontal arc!
  const bowWall = ringXZ(body, W * 0.46, 5.4, hl * 0.18, 2.2, 0, m.hull, 24, Math.PI * 0.92, -Math.PI * 0.46);
  void bowWall;
  const shieldArc = ringXZ(body, W * 0.52, 1.5, hl * 0.18, 2.8, 0, m.energyAccent, 28, Math.PI * 0.88, -Math.PI * 0.44);
  glows.push(shieldArc);

  // Sturdy central hull tying the crescent bow back to twin stern thrust pods
  box(body, L * 0.82, 8.8, W * 0.36, -hl * 0.10, 1.2, 0, m.hullDark);
  for (const s of [-1, 1]) {
    box(body, L * 0.58, 7.4, W * 0.22, -hl * 0.28, 0.8, s * hw * 0.58, m.accent);
    box(body, L * 0.24, 3.0, W * 0.40, hl * 0.30, 5.2, s * hw * 0.36, m.hull);
    addNozzle(body, -hl * 0.86, 0.6, s * hw * 0.58, 3.2, 6.2);
  }
  addNozzle(body, -hl * 0.90, 0.6, 0, 3.6, 6.4);
  cyberBridge(body, -hl * 0.32, 5.6, 0, 1.0, m, glows);
  decalPlate(body, getShipRoleEmblemTexture('shield', 'xyntaria'), 10, 10, hl * 0.14, 5.8, 0);
}

// =========================================================================
// FRIGATES & CORVETTES — Ring Catamaran, Hex Bunker, Gull-Wing, Tuning Fork
// =========================================================================

function buildWatcherFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Twin-boom catamaran framing a signature glowing circular phased-array sensor ring!
  for (const s of [-1, 1]) {
    box(body, L * 0.88, 5.6, W * 0.22, 0, 0.4, s * hw * 0.64, m.hullDark);
    box(body, L * 0.62, 2.2, W * 0.14, hl * 0.12, 3.8, s * hw * 0.64, m.accent);
    addNozzle(body, -hl * 0.86, 0.2, s * hw * 0.64, 2.3, 4.8);
  }
  box(body, L * 0.24, 5.2, W * 0.72, -hl * 0.34, 0.6, 0, m.hull);
  const halo = ringXZ(body, W * 0.38, 1.15, hl * 0.14, 2.4, 0, m.energyAccent, 24);
  glows.push(halo);
  const hub = cyl(body, W * 0.14, W * 0.16, 4.0, 8, hl * 0.14, 2.4, 0, m.hull);
  void hub;
  cyberBridge(body, -hl * 0.38, 3.4, 0, 0.72, m, glows);
}

function buildConcreteFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Chunky octagonal armored turtle-bunker frigate with 4 corner thruster/shield nacelles
  cyl(body, W * 0.44, W * 0.48, 8.8, 8, 0, 0.6, 0, m.hull);
  cyl(body, W * 0.30, W * 0.36, 5.2, 6, 0, 5.8, 0, m.hullDark);
  const glowBand = ringXZ(body, W * 0.46, 0.85, 0, 2.8, 0, m.trim, 16);
  glows.push(glowBand);
  for (const s of [-1, 1]) {
    box(body, L * 0.84, 5.4, W * 0.20, 0, 0.6, s * hw * 0.78, m.accent);
    addNozzle(body, -hl * 0.82, 0.4, s * hw * 0.72, 2.5, 5.2);
    addNozzle(body, -hl * 0.88, 0.4, s * hw * 0.24, 2.2, 4.8);
  }
  cyberBridge(body, -hl * 0.16, 7.6, 0, 0.78, m, glows);
}

function buildHawkFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Forward-swept gull-wing strike frigate with bulky wingtip weapon pods
  box(body, L * 0.84, 6.2, W * 0.30, -hl * 0.04, 0.6, 0, m.hull);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(
      polyXZ(
        [
          [hl * 0.62, s * hw * 0.96],
          [hl * 0.22, s * hw * 0.94],
          [-hl * 0.42, s * hw * 0.24],
          [hl * 0.06, s * hw * 0.16],
        ],
        4.6,
        0.55
      ),
      m.hullDark
    );
    wing.position.y = 0.8;
    body.add(wing);
    cyl(body, 3.0, 3.4, L * 0.44, 6, hl * 0.42, 1.4, s * hw * 0.82, m.accent, Math.PI / 2);
    const tip = box(body, 3.0, 1.0, 1.6, hl * 0.76, 1.6, s * hw * 0.82, m.energyAccent);
    glows.push(tip);
    addNozzle(body, -hl * 0.88, 0.4, s * hw * 0.22, 2.4, 5.0);
  }
  cyberBridge(body, -hl * 0.30, 3.8, 0, 0.74, m, glows);
}

function buildSwiftCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Forward-crescent corvette with glowing emerald ring-tail stabilizer
  box(body, L * 0.76, 4.2, W * 0.28, hl * 0.06, 0.4, 0, m.hull);
  for (const s of [-1, 1]) {
    box(body, L * 0.48, 2.8, W * 0.18, hl * 0.22, 0.6, s * hw * 0.62, m.accent);
    addNozzle(body, -hl * 0.78, 0.2, s * hw * 0.52, 1.85, 4.0);
  }
  const tailRing = ringXZ(body, W * 0.34, 0.75, -hl * 0.48, 0.8, 0, m.energyAccent, 18);
  glows.push(tailRing);
  box(body, 4.8, 1.4, 2.8, hl * 0.28, 2.8, 0, m.cockpit ?? m.windowGlow);
}

function buildSentryCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Compact armored hex gunboat with glowing emerald perimeter emitter strip
  cyl(body, W * 0.42, W * 0.48, 5.2, 6, 0, 0.4, 0, m.hullDark);
  cyl(body, W * 0.26, W * 0.32, 3.2, 6, 0, 3.6, 0, m.hull);
  const band = ringXZ(body, W * 0.46, 0.65, 0, 1.8, 0, m.energyAccent, 18);
  glows.push(band);
  box(body, 5.0, 1.3, 3.0, hl * 0.32, 3.6, 0, m.cockpit ?? m.windowGlow);
  for (const s of [-1, 1]) {
    addNozzle(body, -hl * 0.82, 0.2, s * hw * 0.34, 1.9, 4.0);
  }
}

function buildSpearCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Tuning-fork twin-prong heavy railgun corvette
  box(body, L * 0.38, 4.8, W * 0.82, -hl * 0.48, 0.4, 0, m.hull);
  for (const s of [-1, 1]) {
    box(body, L * 0.72, 3.6, W * 0.22, hl * 0.24, 0.6, s * hw * 0.36, m.hullDark);
    box(body, L * 0.52, 0.9, 1.0, hl * 0.42, 2.5, s * hw * 0.36, m.trim);
    addNozzle(body, -hl * 0.86, 0.2, s * hw * 0.34, 1.9, 4.0);
  }
  const railCore = box(body, L * 0.56, 1.4, 1.4, hl * 0.28, 0.6, 0, m.energyAccent);
  glows.push(railCore);
  box(body, 4.8, 1.6, 2.8, -hl * 0.32, 3.4, 0, m.cockpit ?? m.windowGlow);
}

// =========================================================================
// STARFIGHTERS — Forward Gull-Blade, Twin-Boom, Hammerhead-T, Manta Stealth
// =========================================================================

function buildTalonInterceptor(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    symHull(
      [
        [hl * 0.99, 0],
        [hl * 0.24, hw * 0.20],
        [-hl * 0.78, hw * 0.24],
        [-hl * 0.94, 0],
      ],
      1.9,
      0.24,
      0.2
    ),
    m.hull
  );
  body.add(spine);
  for (const s of [-1, 1]) {
    // Sharp forward-swept gull-blades
    const wing = new THREE.Mesh(
      polyXZ(
        [
          [hl * 0.68, s * hw * 0.96],
          [hl * 0.22, s * hw * 0.98],
          [-hl * 0.36, s * hw * 0.22],
          [hl * 0.08, s * hw * 0.16],
        ],
        1.2,
        0.16
      ),
      m.accent
    );
    body.add(wing);
    addNozzle(body, -hl * 0.78, 0, s * hw * 0.18, 1.05, 2.6);
  }
  box(body, 4.2, 1.1, 1.9, hl * 0.18, 1.2, 0, m.cockpit ?? m.windowGlow);
  void glows;
}

function buildLightningFighter(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Twin-boom emerald-core superiority fighter
  box(body, L * 0.76, 1.9, W * 0.24, hl * 0.06, 0.2, 0, m.hullDark);
  const core = box(body, L * 0.44, 0.9, 1.2, 0, 1.2, 0, m.energyAccent);
  glows.push(core);
  box(body, L * 0.26, 1.1, W * 0.94, -hl * 0.12, 0.2, 0, m.hull);
  for (const s of [-1, 1]) {
    box(body, L * 0.68, 1.5, W * 0.18, -hl * 0.08, 0.3, s * hw * 0.72, m.accent);
    addNozzle(body, -hl * 0.76, 0.1, s * hw * 0.72, 1.0, 2.5);
  }
  box(body, 4.4, 1.2, 2.1, hl * 0.20, 1.3, 0, m.cockpit ?? m.windowGlow);
}

function buildHammerheadBomber(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Unmistakable literal T-prow Hammerhead heavy torpedo bomber
  box(body, L * 0.88, 3.0, W * 0.34, -hl * 0.04, 0.3, 0, m.hull);
  box(body, L * 0.28, 3.2, W * 0.98, hl * 0.62, 0.4, 0, m.hullDark);
  box(body, 5.2, 1.7, 3.4, hl * 0.62, 2.3, 0, m.cockpit ?? m.windowGlow);
  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 5.4, 6, 8), m.energyAccent);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(hl * 0.04, -1.6, s * hw * 0.46);
    body.add(pod);
    glows.push(pod);
    box(body, L * 0.36, 1.8, W * 0.22, -hl * 0.44, 0.4, s * hw * 0.54, m.accent);
    addNozzle(body, -hl * 0.84, 0.2, s * hw * 0.48, 1.4, 3.1);
  }
}

function buildOrcaStealthCraft(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addNozzle: XyntariaAddNozzleFn
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Curved manta-ray stealth recon craft with dorsal sensor ring
  const hull = new THREE.Mesh(
    symHull(
      [
        [hl * 0.98, 0],
        [hl * 0.54, hw * 0.44],
        [hl * 0.08, hw * 0.98],
        [-hl * 0.44, hw * 0.88],
        [-hl * 0.86, hw * 0.22],
        [-hl * 0.52, 0],
      ],
      2.2,
      0.34,
      0.26
    ),
    m.hullDark
  );
  body.add(hull);
  const ring = ringXZ(body, W * 0.18, 0.45, -hl * 0.04, 1.35, 0, m.energyAccent, 18);
  glows.push(ring);
  box(body, 4.6, 1.2, 2.2, hl * 0.34, 1.35, 0, m.cockpit ?? m.windowGlow);
  for (const s of [-1, 1]) {
    addNozzle(body, -hl * 0.72, 0, s * hw * 0.28, 1.15, 2.7);
  }
}

export function getXyntariaShipTurretDeckY(unitId: string): number | undefined {
  switch (unitId) {
    case 'xyntaria_base': return 16.5;
    case 'defense_station_xyntaria': return 10.5;
    case 'resolute': return 9.0;
    case 'sovereign': return 10.2;
    case 'vanguard': return 7.4;
    case 'atlas': return 8.6;
    case 'concord': return 6.2;
    case 'tempest': return 6.2;
    case 'reclaimer': return 5.8;
    case 'providence': return 6.2;
    case 'watcher': return 4.0;
    case 'concrete': return 8.6;
    case 'hawk': return 4.2;
    case 'swift': return 2.8;
    case 'sentry': return 4.8;
    case 'spear': return 3.2;
    default: return undefined;
  }
}

export const XYNTARIA_SHIP_BUILDERS: Record<string, XyntariaShipBuilderFn> = {
  xyntaria_base: buildXyntariaBase,
  defense_station_xyntaria: buildXyntariaDefenseStation,
  resolute: buildResoluteCarrier,
  sovereign: buildSovereignBattleship,
  vanguard: buildVanguardBattlecruiser,
  atlas: buildAtlasDestroyer,
  concord: buildConcordCruiser,
  tempest: buildTempestCruiser,
  reclaimer: buildReclaimerCruiser,
  providence: buildProvidenceCruiser,
  watcher: buildWatcherFrigate,
  concrete: buildConcreteFrigate,
  hawk: buildHawkFrigate,
  swift: buildSwiftCorvette,
  sentry: buildSentryCorvette,
  spear: buildSpearCorvette,
  talon: buildTalonInterceptor,
  lightning: buildLightningFighter,
  hammerhead: buildHammerheadBomber,
  orca: buildOrcaStealthCraft,
};
