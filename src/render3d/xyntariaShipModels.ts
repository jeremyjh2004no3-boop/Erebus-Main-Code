import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ConceptMaterialPack, HeroBuilderKit } from './conceptShipModels';

export type XyntariaShipBuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
) => void;

function box(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  m: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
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
  rotX = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), m);
  mesh.position.set(x, y, z);
  if (rotZ) mesh.rotation.z = rotZ;
  if (rotX) mesh.rotation.x = rotX;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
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
  tubularSegs = 28,
  arc = Math.PI * 2,
  rotY = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, tubularSegs, arc), m);
  mesh.rotation.x = Math.PI / 2;
  if (rotY) mesh.rotation.z = rotY;
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}

/** Add a crisp extruded beveled armor plate overlay along XZ (automatically reverses for negative side). */
function sidePlate(
  p: THREE.Object3D,
  kit: HeroBuilderKit,
  pts: [number, number][],
  side: 1 | -1,
  thickness: number,
  bevel: number,
  y: number,
  m: THREE.Material,
): THREE.Mesh {
  const mapped: [number, number][] = pts.map(([x, z]) => [x, side * z]);
  if (side < 0) mapped.reverse();
  const mesh = new THREE.Mesh(kit.makeExtrudedPolyXZ(mapped, thickness, bevel), m);
  mesh.position.y = y;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  p.add(mesh);
  return mesh;
}

/** Add a detailed multi-ring armored turret/silo drum (replaces flat bare cylinders). */
function armoredDrum(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  segs: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  cyl(p, radius * 0.96, radius * 1.08, height * 0.72, segs, x, y, z, m.hullDark);
  cyl(p, radius * 0.88, radius * 0.96, height * 0.28, segs, x, y + height * 0.42, z, m.hull);
  cyl(p, radius * 1.02, radius * 1.02, height * 0.14, segs, x, y + height * 0.22, z, m.trim);
  // Recessed dark cell cap + inner glowing emerald core ring
  cyl(p, radius * 0.64, radius * 0.68, height * 0.16, segs, x, y + height * 0.56, z, m.deck);
  const gRing = ringXZ(p, radius * 0.54, Math.max(0.32, radius * 0.08), x, y + height * 0.64, z, m.energyAccent, 20);
  glows.push(gRing);
  cyl(p, radius * 0.26, radius * 0.30, height * 0.22, 6, x, y + height * 0.66, z, m.trim);
  // Four radial structural buttress ribs
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const rib = box(
      p,
      radius * 0.28,
      height * 0.84,
      radius * 0.36,
      x + Math.cos(a) * radius * 0.92,
      y + height * 0.04,
      z + Math.sin(a) * radius * 0.92,
      m.accent,
    );
    rib.rotation.y = -a;
  }
}

/** Hero-grade Xyntaria hexagonal cyber-spire command bridge matching Federation Neural Command craft. */
function cyberBridge(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  // Lower beveled armored hex plinth + trim collar
  cyl(p, 5.2 * scale, 6.6 * scale, 2.6 * scale, 6, x, y + 1.3 * scale, z, m.hullDark);
  cyl(p, 5.6 * scale, 5.6 * scale, 0.55 * scale, 6, x, y + 2.6 * scale, z, m.trim);
  // Mid conning tier + side buttress sponsons
  cyl(p, 3.8 * scale, 4.7 * scale, 2.8 * scale, 6, x - 0.3 * scale, y + 4.1 * scale, z, m.hull);
  for (const s of [-1, 1]) {
    box(p, 4.4 * scale, 1.5 * scale, 2.0 * scale, x - 0.4 * scale, y + 4.0 * scale, z + s * 4.4 * scale, m.hullDark);
    box(p, 3.6 * scale, 0.4 * scale, 1.4 * scale, x - 0.4 * scale, y + 4.9 * scale, z + s * 4.4 * scale, m.accent);
  }
  // Upper citadel visor cap
  cyl(p, 2.8 * scale, 3.5 * scale, 1.8 * scale, 6, x - 0.4 * scale, y + 6.4 * scale, z, m.hullDark);
  const visor = box(p, 1.8 * scale, 1.05 * scale, 4.8 * scale, x + 2.5 * scale, y + 4.4 * scale, z, m.windowGlow);
  const upperVisor = box(p, 1.2 * scale, 0.72 * scale, 3.4 * scale, x + 2.1 * scale, y + 6.5 * scale, z, m.windowGlow);
  glows.push(visor, upperVisor);

  // Signature floating neural uplink halo ring encircling the spire crown
  const halo = ringXZ(p, 3.9 * scale, 0.38 * scale, x - 0.4 * scale, y + 7.6 * scale, z, m.energyAccent, 24);
  const innerHalo = ringXZ(p, 2.6 * scale, 0.22 * scale, x - 0.4 * scale, y + 7.6 * scale, z, m.trim, 20);
  glows.push(halo, innerHalo);

  // Swept cyber-antenna twin fins & dorsal mast
  for (const s of [-1, 1]) {
    const fin = box(
      p,
      3.4 * scale,
      4.4 * scale,
      0.55 * scale,
      x - 1.9 * scale,
      y + 6.8 * scale,
      z + s * 2.5 * scale,
      m.accent,
    );
    fin.rotation.z = 0.28;
    fin.rotation.x = s * 0.16;
  }
  cyl(p, 0.18 * scale, 0.34 * scale, 4.2 * scale, 6, x - 0.4 * scale, y + 9.4 * scale, z, m.trim);
}

// =========================================================================
// XYNTARIA BASES & ORBITAL STATIONS — Concentric Bio-Cyber Citadels
// =========================================================================

function buildXyntariaBase(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const r = unit.length * 0.48;
  // Layered armored hexagonal central tower + upper neural spire
  cyl(body, r * 0.32, r * 0.42, 24, 6, 0, 0, 0, m.hull);
  cyl(body, r * 0.35, r * 0.35, 2.2, 6, 0, 11.2, 0, m.trim);
  cyl(body, r * 0.21, r * 0.30, 32, 6, 0, 6, 0, m.hullDark);
  const dome = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.16, 1), m.energyAccent);
  dome.position.y = 24.5;
  body.add(dome);
  glows.push(dome);

  // Triple concentric armored & glowing orbital rings
  ringXZ(body, r * 0.56, 4.6, 0, -4, 0, m.hullDark, 32);
  const midGlow = ringXZ(body, r * 0.66, 1.4, 0, 5.5, 0, m.energyAccent, 40);
  glows.push(midGlow);
  ringXZ(body, r * 0.84, 5.2, 0, 0, 0, m.hull, 36);
  ringXZ(body, r * 0.84, 1.25, 0, 5.3, 0, m.trim, 40);

  // 4 sweeping heavy orbital docking wings + 4 diagonal capacitor silos
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.rotation.y = (i * Math.PI) / 2;
    const arm = new THREE.Mesh(
      kit.makeExtrudedPolyXZ(
        [
          [r * 0.28, -9],
          [r * 0.96, -12],
          [r * 1.02, 0],
          [r * 0.96, 12],
          [r * 0.28, 9],
        ],
        8.6,
        1.1,
      ),
      m.hull,
    );
    g.add(arm);
    box(g, r * 0.44, 11.5, 22, r * 0.78, 1.6, 0, m.hullDark);
    box(g, r * 0.34, 1.8, 18, r * 0.78, 7.8, 0, m.accent);
    const tip = box(g, 8, 2.2, 10, r * 0.98, 7.2, 0, m.energyAccent);
    glows.push(tip);
    kit.addWindowStrip(g, r * 0.56, 2.6, 9.8, 26, 6, 0.7);
    kit.addWindowStrip(g, r * 0.56, 2.6, -9.8, 26, 6, 0.7);
    body.add(g);

    const d = new THREE.Group();
    d.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    box(d, r * 0.52, 5.2, 8.8, r * 0.52, -3.5, 0, m.hullDark);
    armoredDrum(d, r * 0.78, 1.8, 0, 5.6, 12.5, 8, m, glows);
    body.add(d);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 26, 26, 0, 12.4, 0);
}

function buildXyntariaDefenseStation(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const r = unit.length * 0.46;
  cyl(body, r * 0.34, r * 0.46, 15, 6, 0, 0, 0, m.hull);
  cyl(body, r * 0.38, r * 0.38, 1.6, 6, 0, 7.2, 0, m.trim);
  ringXZ(body, r * 0.68, 3.8, 0, 0, 0, m.hullDark, 24);
  const gRing = ringXZ(body, r * 0.68, 1.0, 0, 4.0, 0, m.energyAccent, 32);
  glows.push(gRing);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.21, 0), m.energyAccent);
  core.position.y = 11.2;
  body.add(core);
  glows.push(core);

  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.rotation.y = (i * Math.PI * 2) / 3;
    const petal = new THREE.Mesh(
      kit.makeExtrudedPolyXZ(
        [
          [r * 0.96, r * 0.36],
          [r * 0.88, -r * 0.36],
          [r * 0.36, -r * 0.48],
          [r * 0.36, r * 0.48],
        ],
        9.4,
        1.1,
      ),
      m.hull,
    );
    g.add(petal);
    armoredDrum(g, r * 0.72, 2.2, 0, 6.2, 11.4, 8, m, glows);
    kit.addWindowStrip(g, r * 0.70, 1.8, r * 0.42, 16, 4, 0.6);
    kit.addWindowStrip(g, r * 0.70, 1.8, -r * 0.42, 16, 4, 0.6);
    body.add(g);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 16, 16, 0, 8.2, 0);
}

// =========================================================================
// CAPITAL SHIPS — Hero-Detailed Cruciform, Catamaran, Mandible & 4-Silo
// =========================================================================

function buildResoluteCarrier(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Beveled central spine & heavy stern cross-bulkhead
  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.42, hw * 0.14],
        [hl * 0.18, hw * 0.24],
        [-hl * 0.34, hw * 0.54],
        [-hl * 0.84, hw * 0.50],
        [-hl * 0.92, 0],
      ],
      10.8,
      1.1,
      0.9,
    ),
    m.hullDark,
  );
  body.add(spine);
  kit.addVentralKeel(body, L * 0.72, 4.6, W * 0.24, -hl * 0.18, -5.2);

  // Twin beveled armored drydock launch cradles flanking open flight channels
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.96, hw * 0.42],
        [hl * 0.82, hw * 0.96],
        [-hl * 0.68, hw * 0.98],
        [-hl * 0.92, hw * 0.64],
        [-hl * 0.82, hw * 0.42],
        [hl * 0.66, hw * 0.42],
      ],
      s,
      8.8,
      1.2,
      1.6,
      m.hull,
    );

    // Painted emerald armor rails & recessed runway deck
    box(body, L * 0.76, 1.3, W * 0.24, L * 0.06, 6.9, s * hw * 0.68, m.deck);
    box(body, L * 0.72, 0.9, 1.4, L * 0.06, 7.8, s * hw * 0.90, m.trim);
    const gate = box(body, 4.4, 4.4, W * 0.18, hl * 0.86, 2.4, s * hw * 0.68, m.windowGlow);
    glows.push(gate);
    kit.addWindowStrip(body, -hl * 0.05, 3.6, s * hw * 0.99, L * 0.64, 12, 0.68);
    kit.addBroadsideCasemates(body, -hl * 0.48, hl * 0.36, 1.8, hw * 0.96, 4, 0.92);
    kit.addRadiatorFin(body, -hl * 0.64, 5.4, s * hw * 0.82, 20, 5.4);

    kit.addDecalPlate(body, kit.getRunwayTex(s < 0 ? '05' : '06'), L * 0.66, W * 0.22, L * 0.06, 7.66, s * hw * 0.68, 0, true);
    kit.addSideDecalPlate(body, kit.getHullId('CV-05', 'RESOLUTE'), 15, 4.8, hl * 0.28, 1.2, s * (hw * 0.99 + 0.5), s);
    kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 8.8, 8.8, -hl * 0.54, 7.2, s * hw * 0.70);

    // Overhead armored launch gantry arches
    for (const ax of [-0.18, 0.34]) {
      box(body, 5.4, 2.0, W * 0.34, hl * ax, 9.2, s * hw * 0.68, m.hullDark);
      const strip = box(body, 2.0, 0.75, W * 0.30, hl * ax, 10.35, s * hw * 0.68, m.energyAccent);
      glows.push(strip);
    }

    kit.addEngine(body, -hl * 0.94, 1.2, s * hw * 0.68, 4.6, 8.8);
    kit.addEngine(body, -hl * 0.90, 0.4, s * hw * 0.34, 3.6, 7.4);
  }

  // Forward emerald shield-prow halo frame + central decals
  const halo = ringXZ(body, W * 0.19, 1.25, hl * 0.56, 3.0, 0, m.energyAccent, 28);
  glows.push(halo);
  kit.addRadarDish(body, -hl * 0.12, 6.2, 0, 1.0);
  cyberBridge(body, -hl * 0.46, 5.8, 0, 1.38, m, glows);
  kit.addDecalPlate(body, kit.getRoleCrest('carrier'), 11.5, 11.5, hl * 0.12, 5.7, 0);
}

function buildSovereignBattleship(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Monumental beveled CRUCIFORM split-prow dreadnought
  const stern = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.14, hw * 0.44],
        [-hl * 0.36, hw * 0.68],
        [-hl * 0.86, hw * 0.62],
        [-hl * 0.98, hw * 0.36],
        [-hl * 0.98, 0],
      ],
      13.6,
      1.6,
      1.3,
    ),
    m.hullDark,
  );
  body.add(stern);

  const cross = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.28, hw * 0.50],
        [hl * 0.08, hw * 0.98],
        [-hl * 0.34, hw * 0.98],
        [-hl * 0.48, hw * 0.46],
      ],
      10.8,
      1.4,
      1.1,
    ),
    m.hull,
  );
  cross.position.y = 0.8;
  body.add(cross);
  kit.addVentralKeel(body, L * 0.82, 5.6, W * 0.28, -hl * 0.12, -6.2);

  // Twin thick armored split-bow prows wrapping an exposed emerald plasma-core trench!
  const idTex = kit.getHullId('BB-07', 'SOVEREIGN');
  const chevTex = kit.getStrip('chevron');
  const crestTex = kit.getRoleCrest('dreadnought');
  const emblemTex = kit.getFactionDecal('emblem');

  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.98, hw * 0.16],
        [hl * 0.84, hw * 0.44],
        [hl * 0.10, hw * 0.54],
        [-hl * 0.06, hw * 0.18],
      ],
      s,
      10.6,
      1.2,
      1.4,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.86, hw * 0.20],
        [hl * 0.24, hw * 0.44],
        [hl * 0.08, hw * 0.22],
      ],
      s,
      1.6,
      0.35,
      7.2,
      m.accent,
    );
    box(body, L * 0.38, 0.8, 1.4, hl * 0.46, 8.2, s * hw * 0.34, m.trim);
    // Outrigger shoulder armored capacitor drums on cruciform tips
    armoredDrum(body, -hl * 0.14, 1.8, s * hw * 0.86, 7.6, 13.0, 8, m, glows);
    kit.addRadiatorFin(body, -hl * 0.58, 5.8, s * hw * 0.52, 20, 6.0);
    kit.addWindowStrip(body, -hl * 0.14, 4.0, s * hw * 0.99, L * 0.24, 6, 0.72);
    kit.addBroadsideCasemates(body, hl * 0.18, hl * 0.72, 2.0, hw * 0.52, 4, 1.1);

    kit.addDecalPlate(body, idTex, 13, 6.2, hl * 0.52, 8.15, s * hw * 0.32);
    kit.addDecalPlate(body, chevTex, 20, 3.0, hl * 0.22, 8.15, s * hw * 0.32);
    kit.addDecalPlate(body, emblemTex, 9.6, 9.6, -hl * 0.12, 7.4, s * hw * 0.56);
    kit.addSideDecalPlate(body, idTex, 15, 5.0, hl * 0.42, 1.4, s * (hw * 0.55 + 0.5), s);

    kit.addEngine(body, -hl * 0.96, 1.0, s * hw * 0.30, 4.6, 9.2);
    kit.addEngine(body, -hl * 0.48, 0.4, s * hw * 0.78, 3.8, 7.8);
  }

  // Exposed emerald spinal plasma reactor core + transverse energy collar
  const spineCore = box(body, L * 0.58, 4.0, 4.8, hl * 0.42, 2.2, 0, m.energyAccent);
  glows.push(spineCore);
  const coreRing = ringXZ(body, W * 0.18, 1.25, hl * 0.04, 8.2, 0, m.trim, 28);
  glows.push(coreRing);

  cyberBridge(body, -hl * 0.38, 7.6, 0, 1.56, m, glows);
  kit.addRadarDish(body, -hl * 0.66, 7.4, 0, 1.05);
  kit.addEngine(body, -hl * 0.99, 1.2, 0, 5.6, 10.6);
  kit.addDecalPlate(body, crestTex, 11.5, 11.5, -hl * 0.64, 7.6, 0);
}

function buildVanguardBattlecruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Crescent-mandible assault battlecruiser — hero-detailed sweeping curved rail-arms!
  const coreBody = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.44, hw * 0.38],
        [-hl * 0.18, hw * 0.78],
        [-hl * 0.76, hw * 0.74],
        [-hl * 0.96, hw * 0.36],
        [-hl * 0.96, 0],
      ],
      11.0,
      1.4,
      1.1,
    ),
    m.hullDark,
  );
  body.add(coreBody);
  kit.addVentralKeel(body, L * 0.74, 4.8, W * 0.28, -hl * 0.18, -5.2);

  const idTex = kit.getHullId('BC-04', 'VANGUARD');
  const emblemTex = kit.getFactionDecal('emblem');

  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.24],
        [hl * 0.86, hw * 0.64],
        [hl * 0.26, hw * 0.98],
        [-hl * 0.42, hw * 0.92],
        [-hl * 0.52, hw * 0.56],
        [hl * 0.14, hw * 0.62],
        [hl * 0.68, hw * 0.36],
      ],
      s,
      8.2,
      1.0,
      1.2,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.82, hw * 0.36],
        [hl * 0.24, hw * 0.82],
        [-hl * 0.30, hw * 0.76],
        [hl * 0.16, hw * 0.58],
      ],
      s,
      1.4,
      0.3,
      5.6,
      m.accent,
    );
    const railGlow = box(body, L * 0.38, 1.0, 1.2, hl * 0.54, 6.4, s * hw * 0.32, m.energyAccent);
    glows.push(railGlow);
    kit.addWindowStrip(body, 0, 3.2, s * hw * 0.96, L * 0.38, 7, 0.64);
    kit.addBroadsideCasemates(body, -hl * 0.28, hl * 0.36, 1.8, hw * 0.92, 3, 0.96);
    kit.addRadiatorFin(body, -hl * 0.58, 4.8, s * hw * 0.62, 18, 5.2);

    kit.addDecalPlate(body, idTex, 11.5, 5.2, hl * 0.18, 6.8, s * hw * 0.76);
    kit.addDecalPlate(body, emblemTex, 8.2, 8.2, -hl * 0.24, 6.8, s * hw * 0.74);
    kit.addSideDecalPlate(body, idTex, 13.5, 4.4, hl * 0.26, 1.2, s * (hw * 0.99 + 0.4), s);

    kit.addEngine(body, -hl * 0.94, 0.8, s * hw * 0.24, 4.2, 8.2);
    kit.addEngine(body, -hl * 0.84, 0.2, s * hw * 0.60, 3.4, 6.8);
  }

  // Suspended emerald accelerator sphere clenched inside the forward mandibles
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(5.8, 1), m.energyAccent);
  orb.position.set(hl * 0.54, 2.4, 0);
  body.add(orb);
  glows.push(orb);
  const orbRing = ringXZ(body, 9.2, 0.9, hl * 0.54, 2.4, 0, m.trim, 24);
  glows.push(orbRing);

  cyberBridge(body, -hl * 0.32, 6.0, 0, 1.32, m, glows);
  kit.addRadarDish(body, -hl * 0.64, 5.8, 0, 0.9);
  kit.addDecalPlate(body, kit.getRoleCrest('battlecruiser'), 10, 10, hl * 0.04, 5.8, 0);
}

function buildAtlasDestroyer(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Beveled hexagonal missile bastion flanked by 4 hero-detailed armored VLS silo drums!
  const hull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.94, 0],
        [hl * 0.72, hw * 0.30],
        [hl * 0.26, hw * 0.44],
        [-hl * 0.32, hw * 0.46],
        [-hl * 0.86, hw * 0.36],
        [-hl * 0.92, 0],
      ],
      9.6,
      1.2,
      1.0,
    ),
    m.hull,
  );
  body.add(hull);
  kit.addVentralKeel(body, L * 0.74, 4.4, W * 0.26, -hl * 0.08, -4.6);

  // Heavy cross-spars connecting the 4 corner silo drums
  for (const sx of [-0.30, 0.26]) {
    box(body, L * 0.26, 6.4, W * 0.90, hl * sx, 0.6, 0, m.hullDark);
    box(body, L * 0.14, 1.0, W * 0.88, hl * sx, 4.2, 0, m.trim);
  }
  for (const sx of [-0.30, 0.26]) {
    for (const sz of [-1, 1] as const) {
      armoredDrum(body, hl * sx, 2.2, sz * hw * 0.76, 9.6, 10.6, 8, m, glows);
    }
  }

  for (const s of [-1, 1] as const) {
    kit.addWindowStrip(body, 0, 1.8, s * hw * 0.46, L * 0.38, 6, 0.62);
    kit.addBroadsideCasemates(body, -hl * 0.14, hl * 0.14, 1.6, hw * 0.48, 2, 0.92);
    kit.addRadiatorFin(body, -hl * 0.64, 4.6, s * hw * 0.34, 16, 4.8);
    kit.addEngine(body, -hl * 0.92, 0.6, s * hw * 0.22, 3.8, 7.6);
    kit.addEngine(body, -hl * 0.78, 0.0, s * hw * 0.58, 3.2, 6.6);
  }

  const nose = box(body, 5.2, 3.0, W * 0.20, hl * 0.82, 1.6, 0, m.energyAccent);
  glows.push(nose);
  cyberBridge(body, -hl * 0.06, 5.2, 0, 1.18, m, glows);
  kit.addRadarDish(body, -hl * 0.54, 5.2, 0, 0.88);
  kit.addDecalPlate(body, kit.getHullId('DD-06', 'ATLAS'), 12.5, 5.8, hl * 0.54, 5.2, 0);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 8.8, 8.8, -hl * 0.62, 5.2, 0);
}

// =========================================================================
// CRUISERS — Hero-Detailed Ring-Core, Tri-Drum, Gantry-Claw & Aegis Bow
// =========================================================================

function buildConcordCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const stern = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [-hl * 0.14, hw * 0.56],
        [-hl * 0.78, hw * 0.58],
        [-hl * 0.94, hw * 0.30],
        [-hl * 0.94, 0],
      ],
      8.8,
      1.0,
      0.85,
    ),
    m.hullDark,
  );
  body.add(stern);

  const bow = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.96, 0],
        [hl * 0.78, hw * 0.34],
        [hl * 0.32, hw * 0.44],
        [hl * 0.28, 0],
      ],
      8.2,
      0.95,
      0.8,
    ),
    m.hull,
  );
  body.add(bow);
  kit.addVentralKeel(body, L * 0.68, 3.8, W * 0.22, -hl * 0.08, -4.4);

  const idTex = kit.getHullId('CA-09', 'CONCORD');
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.68, hw * 0.56],
        [hl * 0.42, hw * 0.86],
        [-hl * 0.58, hw * 0.88],
        [-hl * 0.74, hw * 0.56],
      ],
      s,
      6.4,
      0.85,
      0.6,
      m.hull,
    );
    box(body, L * 0.56, 1.0, 2.0, -hl * 0.04, 4.2, s * hw * 0.72, m.accent);
    box(body, L * 0.48, 0.5, 0.8, -hl * 0.04, 4.8, s * hw * 0.72, m.trim);
    kit.addWindowStrip(body, 0, 1.6, s * hw * 0.88, L * 0.46, 7, 0.58);
    kit.addBroadsideCasemates(body, -hl * 0.32, hl * 0.32, 1.4, hw * 0.86, 3, 0.86);
    kit.addSideDecalPlate(body, idTex, 12, 3.8, hl * 0.16, 0.8, s * (hw * 0.90 + 0.35), s);
    kit.addEngine(body, -hl * 0.92, 0.4, s * hw * 0.32, 3.3, 6.8);
  }

  ringXZ(body, W * 0.27, 1.7, hl * 0.04, 2.0, 0, m.hullDark, 24);
  const gRing = ringXZ(body, W * 0.27, 0.82, hl * 0.04, 3.6, 0, m.energyAccent, 28);
  glows.push(gRing);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(4.2, 0), m.trim);
  core.position.set(hl * 0.04, 2.8, 0);
  body.add(core);
  glows.push(core);

  cyberBridge(body, -hl * 0.42, 4.8, 0, 1.02, m, glows);
  kit.addRadarDish(body, -hl * 0.70, 4.8, 0, 0.8);
  kit.addDecalPlate(body, idTex, 10.5, 4.8, hl * 0.56, 4.4, 0);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 7.4, 7.4, -hl * 0.68, 4.6, 0);
}

function buildTempestCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.92, 0],
        [hl * 0.68, hw * 0.28],
        [-hl * 0.78, hw * 0.34],
        [-hl * 0.94, 0],
      ],
      7.4,
      0.95,
      0.8,
    ),
    m.hullDark,
  );
  body.add(spine);
  box(body, L * 0.26, 5.2, W * 0.88, hl * 0.04, 0.4, 0, m.hull);
  kit.addVentralKeel(body, L * 0.64, 3.6, W * 0.2, -hl * 0.08, -3.8);

  armoredDrum(body, hl * 0.46, 1.4, 0, 8.2, 8.8, 8, m, glows);

  const idTex = kit.getHullId('CL-07', 'TEMPEST');
  for (const s of [-1, 1] as const) {
    armoredDrum(body, hl * 0.04, 1.6, s * hw * 0.74, 8.8, 9.4, 8, m, glows);
    box(body, L * 0.36, 1.0, 1.6, -hl * 0.22, 3.4, s * hw * 0.46, m.energyAccent);
    kit.addRadiatorFin(body, -hl * 0.56, 3.6, s * hw * 0.36, 15, 4.4);
    kit.addWindowStrip(body, -hl * 0.26, 1.6, s * hw * 0.34, 18, 5, 0.55);
    kit.addSideDecalPlate(body, idTex, 11, 3.6, -hl * 0.34, 0.8, s * (hw * 0.36 + 0.4), s);
    kit.addEngine(body, -hl * 0.90, 0.4, s * hw * 0.26, 3.2, 6.4);
  }
  cyberBridge(body, -hl * 0.38, 4.0, 0, 0.98, m, glows);
  kit.addRadarDish(body, -hl * 0.70, 4.0, 0, 0.78);
  kit.addDecalPlate(body, idTex, 10, 4.6, hl * 0.04, 4.2, 0);
}

function buildReclaimerCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const stern = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.24, hw * 0.46],
        [-hl * 0.14, hw * 0.94],
        [-hl * 0.84, hw * 0.84],
        [-hl * 0.94, 0],
      ],
      9.0,
      1.1,
      0.9,
    ),
    m.hullDark,
  );
  body.add(stern);
  kit.addVentralKeel(body, L * 0.62, 3.8, W * 0.24, -hl * 0.28, -4.4);

  const idTex = kit.getHullId('AR-05', 'RECLAIMER');
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.98, hw * 0.30],
        [hl * 0.92, hw * 0.68],
        [hl * 0.08, hw * 0.88],
        [-hl * 0.08, hw * 0.44],
      ],
      s,
      7.2,
      0.85,
      0.6,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.86, hw * 0.38],
        [hl * 0.16, hw * 0.74],
        [hl * 0.08, hw * 0.52],
      ],
      s,
      1.2,
      0.28,
      4.5,
      m.accent,
    );
    cyl(body, 3.6, 3.8, 17, 10, -hl * 0.34, 6.2, s * hw * 0.52, m.accent, Math.PI / 2);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), m.energyAccent);
    tip.position.set(hl * 0.96, 1.8, s * hw * 0.48);
    body.add(tip);
    glows.push(tip);
    kit.addWindowStrip(body, hl * 0.36, 1.8, s * hw * 0.78, 22, 6, 0.56);
    kit.addSideDecalPlate(body, idTex, 12, 3.6, hl * 0.36, 0.8, s * (hw * 0.80 + 0.4), s);
    kit.addEngine(body, -hl * 0.90, 0.6, s * hw * 0.36, 3.3, 6.8);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(4.4, 0), m.energyAccent);
  core.position.set(hl * 0.52, 2.2, 0);
  body.add(core);
  glows.push(core);
  ringXZ(body, 7.6, 0.75, hl * 0.52, 2.2, 0, m.trim, 24);

  cyberBridge(body, -hl * 0.44, 4.8, 0, 0.98, m, glows);
  kit.addDecalPlate(body, kit.getRoleCrest('repair'), 9.5, 9.5, -hl * 0.14, 4.9, 0);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 7.6, 7.6, -hl * 0.68, 4.9, 0);
}

function buildProvidenceCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Iconic wide CRESCENT-BOW Aegis shield wall — refined with armored trim & vents!
  ringXZ(body, W * 0.46, 5.2, hl * 0.18, 2.2, 0, m.hull, 32, Math.PI * 0.92, -Math.PI * 0.46);
  const shieldArc = ringXZ(body, W * 0.52, 1.4, hl * 0.18, 2.8, 0, m.energyAccent, 36, Math.PI * 0.88, -Math.PI * 0.44);
  glows.push(shieldArc);
  ringXZ(body, W * 0.41, 0.7, hl * 0.18, 5.4, 0, m.trim, 28, Math.PI * 0.88, -Math.PI * 0.44);

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.42, hw * 0.24],
        [hl * 0.08, hw * 0.36],
        [-hl * 0.84, hw * 0.38],
        [-hl * 0.92, 0],
      ],
      8.2,
      1.0,
      0.85,
    ),
    m.hullDark,
  );
  body.add(spine);
  kit.addVentralKeel(body, L * 0.66, 3.8, W * 0.24, -hl * 0.16, -4.2);

  const idTex = kit.getHullId('AE-03', 'PROVIDENCE');
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.32, hw * 0.42],
        [-hl * 0.24, hw * 0.78],
        [-hl * 0.80, hw * 0.74],
        [-hl * 0.86, hw * 0.40],
      ],
      s,
      6.4,
      0.85,
      0.8,
      m.hull,
    );
    box(body, L * 0.42, 0.9, 1.6, -hl * 0.30, 4.4, s * hw * 0.58, m.accent);
    kit.addWindowStrip(body, -hl * 0.30, 1.8, s * hw * 0.76, 22, 6, 0.58);
    kit.addBroadsideCasemates(body, -hl * 0.58, -hl * 0.08, 1.6, hw * 0.74, 2, 0.86);
    kit.addSideDecalPlate(body, idTex, 12, 3.6, -hl * 0.24, 0.9, s * (hw * 0.79 + 0.4), s);
    kit.addEngine(body, -hl * 0.86, 0.6, s * hw * 0.58, 3.2, 6.6);
  }
  kit.addEngine(body, -hl * 0.92, 0.6, 0, 3.8, 7.2);
  cyberBridge(body, -hl * 0.32, 4.4, 0, 1.02, m, glows);
  kit.addRadarDish(body, -hl * 0.68, 4.4, 0, 0.82);
  kit.addDecalPlate(body, kit.getRoleCrest('shield'), 10, 10, hl * 0.14, 4.5, 0);
}

// =========================================================================
// FRIGATES & CORVETTES — Beveled Hero Hulls with Decals & Window Strips
// =========================================================================

function buildWatcherFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.88, hw * 0.48],
        [hl * 0.76, hw * 0.78],
        [-hl * 0.78, hw * 0.78],
        [-hl * 0.88, hw * 0.50],
      ],
      s,
      5.0,
      0.65,
      0.4,
      m.hullDark,
    );
    box(body, L * 0.62, 1.1, W * 0.12, hl * 0.08, 3.2, s * hw * 0.64, m.accent);
    box(body, 5.4, 2.2, 5.2, 10, 2.65, s * 7.0, m.hull);
    kit.addWindowStrip(body, 0, 1.0, s * hw * 0.79, L * 0.44, 6, 0.48);
    kit.addEngine(body, -hl * 0.88, 0.2, s * hw * 0.64, 2.3, 5.2);
  }
  box(body, L * 0.24, 4.6, W * 0.74, -hl * 0.34, 0.5, 0, m.hull);
  const halo = ringXZ(body, W * 0.38, 1.05, hl * 0.14, 2.2, 0, m.energyAccent, 28);
  glows.push(halo);
  cyl(body, W * 0.14, W * 0.18, 3.6, 8, hl * 0.14, 2.2, 0, m.hull);
  kit.addRadarDish(body, hl * 0.14, 4.2, 0, 0.7);
  cyberBridge(body, -hl * 0.38, 3.0, 0, 0.74, m, glows);
  kit.addDecalPlate(body, kit.getHullId('SR-08', 'WATCHER'), 9.5, 4.2, -hl * 0.34, 3.1, 0);
}

function buildConcreteFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  armoredDrum(body, 0, 1.2, 0, W * 0.44, 8.2, 8, m, glows);
  const glowBand = ringXZ(body, W * 0.48, 0.8, 0, 2.8, 0, m.trim, 20);
  glows.push(glowBand);
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.84, hw * 0.58],
        [hl * 0.68, hw * 0.90],
        [-hl * 0.72, hw * 0.90],
        [-hl * 0.86, hw * 0.60],
      ],
      s,
      5.0,
      0.6,
      0.6,
      m.hull,
    );
    kit.addWindowStrip(body, 0, 1.2, s * hw * 0.91, L * 0.44, 6, 0.5);
    kit.addSideDecalPlate(body, kit.getHullId('DE-11', 'CONCRETE'), 10, 3.0, 0, 0.8, s * (hw * 0.92 + 0.3), s);
    box(body, L * 0.24, 3.8, 4.2, -hl * 0.72, 0.4, s * hw * 0.24, m.hullDark);
    kit.addEngine(body, -hl * 0.84, 0.4, s * hw * 0.72, 2.5, 5.4);
    kit.addEngine(body, -hl * 0.88, 0.4, s * hw * 0.24, 2.2, 4.8);
  }
  cyberBridge(body, -hl * 0.16, 6.4, 0, 0.78, m, glows);
}

function buildHawkFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.96, 0],
        [hl * 0.56, hw * 0.20],
        [-hl * 0.80, hw * 0.26],
        [-hl * 0.88, 0],
      ],
      5.6,
      0.7,
      0.6,
    ),
    m.hull,
  );
  body.add(spine);

  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.62, hw * 0.96],
        [hl * 0.22, hw * 0.94],
        [-hl * 0.42, hw * 0.24],
        [hl * 0.06, hw * 0.16],
      ],
      s,
      3.8,
      0.5,
      0.6,
      m.hullDark,
    );
    cyl(body, 2.8, 3.2, L * 0.44, 6, hl * 0.42, 1.4, s * hw * 0.82, m.accent, Math.PI / 2);
    const tip = box(body, 3.2, 1.0, 1.6, hl * 0.76, 1.6, s * hw * 0.82, m.energyAccent);
    glows.push(tip);
    kit.addWindowStrip(body, -hl * 0.16, 1.0, s * hw * 0.28, 16, 4, 0.48);
    kit.addEngine(body, -hl * 0.88, 0.4, s * hw * 0.22, 2.4, 5.2);
  }
  cyberBridge(body, -hl * 0.30, 3.2, 0, 0.74, m, glows);
  kit.addDecalPlate(body, kit.getHullId('FF-16', 'HAWK'), 9.0, 3.8, hl * 0.22, 3.1, 0);
}

function buildSwiftCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.96, 0],
        [hl * 0.38, hw * 0.24],
        [-hl * 0.68, hw * 0.28],
        [-hl * 0.80, 0],
      ],
      3.8,
      0.5,
      0.4,
    ),
    m.hull,
  );
  body.add(spine);

  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.72, hw * 0.56],
        [hl * 0.24, hw * 0.86],
        [-hl * 0.22, hw * 0.66],
        [hl * 0.12, hw * 0.24],
      ],
      s,
      2.6,
      0.38,
      0.5,
      m.accent,
    );
    kit.addEngine(body, -hl * 0.78, 0.2, s * hw * 0.52, 1.85, 4.4);
  }
  const tailRing = ringXZ(body, W * 0.34, 0.72, -hl * 0.48, 0.8, 0, m.energyAccent, 22);
  glows.push(tailRing);
  box(body, 4.8, 1.35, 2.8, hl * 0.28, 2.3, 0, m.cockpit ?? m.windowGlow);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 4.4, 4.4, -hl * 0.12, 2.1, 0);
}

function buildSentryCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  armoredDrum(body, 0, 0.8, 0, W * 0.44, 5.2, 6, m, glows);
  const band = ringXZ(body, W * 0.48, 0.62, 0, 1.9, 0, m.energyAccent, 22);
  glows.push(band);
  box(body, 5.0, 1.25, 3.0, hl * 0.32, 3.2, 0, m.cockpit ?? m.windowGlow);
  for (const s of [-1, 1] as const) {
    box(body, L * 0.42, 3.2, 4.0, -hl * 0.46, 0.2, s * hw * 0.34, m.hullDark);
    kit.addEngine(body, -hl * 0.72, 0.2, s * hw * 0.34, 1.9, 4.4);
  }
  kit.addDecalPlate(body, kit.getHullId('CT-19', 'SENTRY'), 7.4, 3.4, -hl * 0.18, 4.4, 0);
}

function buildSpearCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const stern = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [-hl * 0.16, hw * 0.72],
        [-hl * 0.76, hw * 0.64],
        [-hl * 0.86, 0],
      ],
      4.4,
      0.55,
      0.45,
    ),
    m.hull,
  );
  body.add(stern);

  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.96, hw * 0.24],
        [hl * 0.86, hw * 0.48],
        [-hl * 0.22, hw * 0.54],
        [-hl * 0.22, hw * 0.22],
      ],
      s,
      3.4,
      0.42,
      0.4,
      m.hullDark,
    );
    box(body, L * 0.52, 0.75, 0.95, hl * 0.42, 2.3, s * hw * 0.36, m.trim);
    kit.addEngine(body, -hl * 0.86, 0.2, s * hw * 0.34, 1.9, 4.4);
  }
  const railCore = box(body, L * 0.56, 1.3, 1.35, hl * 0.28, 0.6, 0, m.energyAccent);
  glows.push(railCore);
  box(body, 4.8, 1.45, 2.8, -hl * 0.32, 2.9, 0, m.cockpit ?? m.windowGlow);
  kit.addDecalPlate(body, kit.getHullId('SK-11', 'SPEAR'), 7.4, 3.2, -hl * 0.56, 2.5, 0);
}

// =========================================================================
// STARFIGHTERS — Sleek Beveled Gull-Blade, Twin-Boom, Hammerhead & Manta
// =========================================================================

function buildTalonInterceptor(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  _glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.99, 0],
        [hl * 0.24, hw * 0.20],
        [-hl * 0.78, hw * 0.24],
        [-hl * 0.94, 0],
      ],
      1.8,
      0.24,
      0.2,
    ),
    m.hull,
  );
  body.add(spine);
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.68, hw * 0.96],
        [hl * 0.22, hw * 0.98],
        [-hl * 0.36, hw * 0.22],
        [hl * 0.08, hw * 0.16],
      ],
      s,
      1.1,
      0.16,
      0.0,
      m.accent,
    );
    const edge = box(body, L * 0.42, 0.32, 0.48, hl * 0.28, 0.62, s * hw * 0.56, m.energyAccent);
    edge.rotation.y = s * -0.58;
    kit.addEngine(body, -hl * 0.78, 0, s * hw * 0.18, 1.05, 2.8);
  }
  box(body, 4.2, 1.1, 1.9, hl * 0.18, 1.1, 0, m.cockpit ?? m.windowGlow);
}

function buildLightningFighter(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.94, 0],
        [hl * 0.32, hw * 0.22],
        [-hl * 0.62, hw * 0.24],
        [-hl * 0.72, 0],
      ],
      1.8,
      0.24,
      0.2,
    ),
    m.hullDark,
  );
  body.add(spine);
  const core = box(body, L * 0.42, 0.85, 1.1, 0, 1.05, 0, m.energyAccent);
  glows.push(core);
  box(body, L * 0.22, 0.9, W * 0.88, -hl * 0.12, 0.2, 0, m.hull);
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.58, hw * 0.64],
        [hl * 0.42, hw * 0.84],
        [-hl * 0.74, hw * 0.82],
        [-hl * 0.78, hw * 0.62],
      ],
      s,
      1.3,
      0.18,
      0.2,
      m.accent,
    );
    kit.addEngine(body, -hl * 0.78, 0.1, s * hw * 0.72, 1.0, 2.7);
  }
  box(body, 4.4, 1.15, 2.1, hl * 0.20, 1.15, 0, m.cockpit ?? m.windowGlow);
}

function buildHammerheadBomber(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.82, hw * 0.22],
        [-hl * 0.76, hw * 0.28],
        [-hl * 0.88, 0],
      ],
      2.6,
      0.34,
      0.28,
    ),
    m.hull,
  );
  body.add(spine);
  const head = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.92, hw * 0.86],
        [hl * 0.52, hw * 0.96],
        [hl * 0.40, hw * 0.36],
      ],
      2.8,
      0.36,
      0.3,
    ),
    m.hullDark,
  );
  body.add(head);
  box(body, 5.2, 1.5, 3.4, hl * 0.62, 1.9, 0, m.cockpit ?? m.windowGlow);
  for (const s of [-1, 1] as const) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 5.0, 6, 8), m.energyAccent);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(hl * 0.04, -1.5, s * hw * 0.46);
    body.add(pod);
    glows.push(pod);
    sidePlate(
      body,
      kit,
      [
        [-hl * 0.26, hw * 0.42],
        [-hl * 0.68, hw * 0.68],
        [-hl * 0.74, hw * 0.36],
      ],
      s,
      1.6,
      0.2,
      0.3,
      m.accent,
    );
    kit.addEngine(body, -hl * 0.84, 0.2, s * hw * 0.48, 1.35, 3.2);
  }
}

function buildOrcaStealthCraft(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  const hull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.98, 0],
        [hl * 0.54, hw * 0.44],
        [hl * 0.08, hw * 0.98],
        [-hl * 0.44, hw * 0.88],
        [-hl * 0.86, hw * 0.22],
        [-hl * 0.52, 0],
      ],
      2.1,
      0.34,
      0.26,
    ),
    m.hullDark,
  );
  body.add(hull);
  const ring = ringXZ(body, W * 0.18, 0.42, -hl * 0.04, 1.25, 0, m.energyAccent, 22);
  glows.push(ring);
  box(body, 4.6, 1.15, 2.2, hl * 0.34, 1.25, 0, m.cockpit ?? m.windowGlow);
  for (const s of [-1, 1] as const) {
    kit.addEngine(body, -hl * 0.72, 0, s * hw * 0.28, 1.15, 2.8);
  }
}

export function getXyntariaShipTurretDeckY(unitId: string): number | undefined {
  switch (unitId) {
    case 'xyntaria_base': return 16.5;
    case 'defense_station_xyntaria': return 10.5;
    case 'resolute': return 7.8;
    case 'sovereign': return 8.2;
    case 'vanguard': return 6.8;
    case 'atlas': return 5.4;
    case 'concord': return 4.8;
    case 'tempest': return 4.4;
    case 'reclaimer': return 4.9;
    case 'providence': return 4.6;
    case 'watcher': return 3.3;
    case 'concrete': return 6.4;
    case 'hawk': return 3.4;
    case 'swift': return 2.3;
    case 'sentry': return 4.2;
    case 'spear': return 2.6;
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
