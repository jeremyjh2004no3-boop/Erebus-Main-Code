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

export function box(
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

export function cyl(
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

export function ringXZ(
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

/** Vertical halo ring perpendicular to the longitudinal X axis (in the YZ plane). */
export function ringYZ(
  p: THREE.Object3D,
  radius: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  m: THREE.Material,
  tubularSegs = 28,
  radialSegs = 10,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, radialSegs, tubularSegs), m);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}

/** Add a crisp extruded beveled armor plate overlay along XZ (automatically reverses for negative side). */
export function sidePlate(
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
export function armoredDrum(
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
export function cyberBridge(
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

/** Sleek multi-piece faceted canopy with armored coaming, longitudinal ribs, and HUD instrument glow. */
export function addFighterCanopy(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  width: number,
  height: number,
  m: ConceptMaterialPack,
  glows?: THREE.Mesh[],
): void {
  const glassMat = m.cockpit ?? m.windowGlow;
  // Lower armored cockpit tub / forward coaming frame
  box(p, len * 1.12, height * 0.48, width * 1.18, x - len * 0.04, y - height * 0.16, z, m.hullDark);
  const noseCoaming = box(p, len * 0.34, height * 0.44, width * 0.94, x + len * 0.46, y - height * 0.05, z, m.hull);
  noseCoaming.rotation.z = -0.34;
  // Swept central canopy glass dome (angled nose windshield + tapered aft spine fairing)
  const windshield = box(p, len * 0.50, height * 0.72, width * 0.88, x + len * 0.18, y + height * 0.22, z, glassMat);
  windshield.rotation.z = -0.26;
  const aftGlass = box(p, len * 0.58, height * 0.68, width * 0.82, x - len * 0.18, y + height * 0.24, z, glassMat);
  aftGlass.rotation.z = 0.14;
  // Twin crisp canopy frame canopy-bow ribs + dorsal spine fairing
  for (const s of [-1, 1] as const) {
    const rail = box(p, len * 0.88, height * 0.18, width * 0.12, x, y + height * 0.40, z + s * width * 0.32, m.trim);
    rail.rotation.z = -0.06;
  }
  box(p, len * 0.16, height * 0.78, width * 0.92, x + len * 0.02, y + height * 0.28, z, m.trim);
  box(p, len * 0.36, height * 0.56, width * 0.76, x - len * 0.48, y + height * 0.12, z, m.hull);
  if (glows) {
    const hud = box(p, len * 0.16, height * 0.16, width * 0.52, x + len * 0.30, y + height * 0.14, z, m.energyAccent);
    glows.push(hud);
  }
}

/** Grounded wing-root or cheek-mounted plasma/laser cannon pod with heat-shroud and glowing emitter muzzle. */
export function addPlasmaPod(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  podLen: number,
  podRadius: number,
  barrelLen: number,
  barrelRadius: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  // Armored weapon pod fairing & cooling shroud collar
  cyl(p, podRadius * 0.92, podRadius * 1.12, podLen, 8, x, y, z, m.hullDark, Math.PI / 2);
  cyl(p, podRadius * 1.16, podRadius * 1.16, podLen * 0.24, 8, x + podLen * 0.36, y, z, m.trim, Math.PI / 2);
  box(p, podLen * 0.72, podRadius * 0.62, podRadius * 1.9, x - podLen * 0.06, y + podRadius * 0.45, z, m.hull);
  // Stepped gun barrel + cooling jacket ribs + glowing muzzle ring
  const barrelX = x + podLen * 0.5 + barrelLen * 0.46;
  cyl(p, barrelRadius, barrelRadius * 1.24, barrelLen, 8, barrelX, y, z, m.turretMetal, Math.PI / 2);
  cyl(p, barrelRadius * 1.48, barrelRadius * 1.48, barrelLen * 0.22, 8, x + podLen * 0.5 + barrelLen * 0.22, y, z, m.hull, Math.PI / 2);
  const muzzle = cyl(
    p,
    barrelRadius * 1.32,
    barrelRadius * 1.18,
    barrelLen * 0.16,
    8,
    x + podLen * 0.5 + barrelLen * 0.94,
    y,
    z,
    m.energyAccent,
    Math.PI / 2,
  );
  glows.push(muzzle);
}

/** Forward beveled engine intake scoop with recessed dark throat and glowing induction vane. */
export function addIntakeScoop(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  height: number,
  width: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  box(p, len, height, width, x, y, z, m.hullDark);
  box(p, len * 0.72, height * 0.26, width * 1.06, x + len * 0.10, y + height * 0.46, z, m.hull);
  box(p, len * 0.18, height * 0.92, width * 1.08, x + len * 0.46, y, z, m.trim);
  box(p, len * 0.24, height * 0.64, width * 0.72, x + len * 0.44, y, z, m.deck);
  const vane = box(p, len * 0.26, height * 0.14, width * 0.68, x + len * 0.46, y, z, m.energyAccent);
  glows.push(vane);
}

/** Raised chamfered octagonal turret barbette/plinth ensuring flush turret seating. */
export function addTurretPlinth(
  p: THREE.Object3D,
  x: number,
  yCenter: number,
  z: number,
  radius: number,
  height: number,
  m: ConceptMaterialPack,
): void {
  cyl(p, radius * 0.96, radius * 1.14, height * 0.68, 8, x, yCenter, z, m.hullDark);
  cyl(p, radius * 1.04, radius * 1.04, height * 0.20, 8, x, yCenter + height * 0.26, z, m.trim);
  cyl(p, radius * 0.88, radius * 0.96, height * 0.24, 8, x, yCenter + height * 0.44, z, m.hull);
}

/** Armored multi-cell VLS missile salvo pod with glowing seeker tips and structural ribs. */
export function addMultiCellVlsPod(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  width: number,
  height: number,
  rows: number,
  cols: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  box(p, len, height, width, x, y, z, m.hullDark);
  box(p, len * 0.90, height * 0.34, width * 1.08, x, y + height * 0.30, z, m.accent);
  box(p, len * 0.82, height * 0.22, width * 0.88, x, y + height * 0.46, z, m.deck);
  // Forward armored launch louver & aft exhaust grill
  box(p, len * 0.14, height * 0.72, width * 0.96, x + len * 0.52, y - height * 0.04, z, m.trim);
  box(p, len * 0.12, height * 0.62, width * 0.82, x - len * 0.52, y - height * 0.04, z, m.deck);
  // Grid of recessed missile launch tubes + emerald seeker caps
  const cellSpanX = len * 0.66;
  const cellSpanZ = width * 0.64;
  const rTube = Math.min(cellSpanX / Math.max(2, cols * 2.6), cellSpanZ / Math.max(2, rows * 2.6));
  for (let ri = 0; ri < rows; ri++) {
    const cz = z + (rows === 1 ? 0 : (-0.5 + ri / (rows - 1)) * cellSpanZ);
    for (let ci = 0; ci < cols; ci++) {
      const cx = x + (cols === 1 ? 0 : (-0.5 + ci / (cols - 1)) * cellSpanX);
      cyl(p, rTube * 1.15, rTube * 1.25, height * 0.26, 6, cx, y + height * 0.54, cz, m.turretMetal);
      const tip = cyl(p, rTube * 0.55, rTube * 0.88, height * 0.16, 6, cx, y + height * 0.64, cz, m.energyAccent);
      glows.push(tip);
    }
  }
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
    // Beveled twin catamaran outer reconnaissance pontoons
    sidePlate(
      body,
      kit,
      [
        [hl * 0.90, hw * 0.40],
        [hl * 0.74, hw * 0.84],
        [-hl * 0.76, hw * 0.84],
        [-hl * 0.90, hw * 0.46],
        [-hl * 0.84, hw * 0.36],
        [hl * 0.78, hw * 0.34],
      ],
      s,
      4.6,
      0.62,
      0.3,
      m.hullDark,
    );
    // Stepped upper armored deck plating + flanking telemetry conduit channel
    sidePlate(
      body,
      kit,
      [
        [hl * 0.76, hw * 0.42],
        [hl * 0.62, hw * 0.74],
        [-hl * 0.68, hw * 0.74],
        [-hl * 0.78, hw * 0.44],
      ],
      s,
      1.3,
      0.24,
      2.6,
      m.hull,
    );
    box(body, L * 0.60, 0.65, W * 0.10, hl * 0.04, 3.35, s * hw * 0.58, m.accent);
    const conduit = box(body, L * 0.52, 0.24, W * 0.04, hl * 0.04, 3.68, s * hw * 0.58, m.energyAccent);
    glows.push(conduit);

    // Forward deep-space bow telemetry probe prongs + bezel collar
    box(body, 4.4, 1.35, 2.2, hl * 0.84, 0.6, s * hw * 0.56, m.trim);
    cyl(body, 0.22, 0.48, 7.6, 8, hl * 1.00, 0.6, s * hw * 0.56, m.turretMetal, Math.PI / 2);
    const probeTip = cyl(body, 0.34, 0.22, 0.85, 8, hl * 1.13, 0.6, s * hw * 0.56, m.energyAccent, Math.PI / 2);
    glows.push(probeTip);

    // Outboard mid-hull thruster blister pods & radiator fins
    box(body, L * 0.24, 2.4, 2.2, -hl * 0.08, 0.5, s * hw * 0.88, m.hullDark);
    kit.addRadiatorFin(body, -hl * 0.52, 1.2, s * hw * 0.84, 7.5, 2.2);
    kit.addWindowStrip(body, 0, 1.0, s * hw * 0.85, L * 0.44, 6, 0.48);
    kit.addSideDecalPlate(body, kit.getHullId('SR-08', 'WATCHER'), 9.5, 2.8, -hl * 0.30, 0.9, s * (hw * 0.86 + 0.3), s);
    kit.addEngine(body, -hl * 0.90, 0.2, s * hw * 0.60, 2.3, 5.2);
  }

  // Twin armored cross-trusses tying port & starboard pontoons together (aft bridge deck + forward sensor deck)
  box(body, L * 0.28, 4.8, W * 0.88, -hl * 0.36, 0.4, 0, m.hull);
  box(body, L * 0.18, 2.2, W * 0.86, hl * 0.46, -0.2, 0, m.hullDark);
  kit.addVentralKeel(body, L * 0.32, 2.4, W * 0.26, -hl * 0.36, -2.0);
  for (const bx of [-hl * 0.48, -hl * 0.24, hl * 0.46]) {
    box(body, 1.4, 0.8, W * 0.86, bx, 2.95, 0, m.trim);
  }

  // Turret barbette at exact hardpoint (10, 7) + mirrored port sensor pod dome at (10, -7)
  addTurretPlinth(body, 10, 3.15, 7, 2.55, 1.15, m);
  cyl(body, 1.8, 2.4, 1.2, 8, 10, 3.25, -7, m.hullDark);
  const portNode = cyl(body, 0.9, 1.2, 0.6, 8, 10, 3.95, -7, m.energyAccent);
  glows.push(portNode);

  // Central suspended telemetry halo ring grounded via 4 diagonal struts into both hulls
  const rx = hl * 0.10;
  const halo = ringXZ(body, W * 0.30, 0.88, rx, 1.8, 0, m.energyAccent, 28);
  const outerRim = ringXZ(body, W * 0.35, 0.44, rx, 1.8, 0, m.trim, 28);
  glows.push(halo);
  void outerRim;
  for (const s of [-1, 1] as const) {
    for (const fx of [-1, 1] as const) {
      const strut = box(body, 4.6, 1.1, 1.25, rx + fx * 3.4, 1.35, s * hw * 0.46, m.turretMetal);
      strut.rotation.y = s * fx * 0.42;
    }
  }
  cyl(body, W * 0.13, W * 0.17, 4.2, 8, rx, 1.4, 0, m.hull);
  cyl(body, W * 0.15, W * 0.15, 0.65, 8, rx, 3.3, 0, m.trim);
  kit.addRadarDish(body, rx, 3.7, 0, 0.78);
  // Secondary dorsal telemetry whip mast
  cyl(body, 0.16, 0.28, 5.2, 6, -hl * 0.56, 4.6, 0, m.trim);

  cyberBridge(body, -hl * 0.38, 3.1, 0, 0.74, m, glows);
  kit.addDecalPlate(body, kit.getRoleCrest('recon'), 6.8, 6.8, -hl * 0.18, 2.95, 0);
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

  // Heavy central shield-projection capacitor core drum + harmonic emitter bands
  armoredDrum(body, 0, 1.2, 0, W * 0.41, 8.2, 8, m, glows);
  const glowBand = ringXZ(body, W * 0.45, 0.72, 0, 2.8, 0, m.trim, 24);
  const innerHarmonic = ringXZ(body, W * 0.44, 0.32, 0, 4.0, 0, m.energyAccent, 24);
  glows.push(glowBand, innerHarmonic);

  // Forward armored glacis prow beak + quad shield-projector vanes framing the center drum
  const prow = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.96, 0],
        [hl * 0.68, hw * 0.42],
        [hl * 0.36, hw * 0.48],
        [hl * 0.22, 0],
      ],
      4.4,
      0.55,
      0.45,
    ),
    m.hullDark,
  );
  prow.position.y = 0.2;
  body.add(prow);
  for (const s of [-1, 1] as const) {
    const vane = box(body, L * 0.24, 1.6, 1.6, hl * 0.66, 2.1, s * hw * 0.28, m.accent);
    vane.rotation.y = s * -0.22;
    const emitterTip = box(body, 2.2, 0.9, 1.1, hl * 0.80, 2.1, s * hw * 0.22, m.energyAccent);
    emitterTip.rotation.y = s * -0.22;
    glows.push(emitterTip);
  }
  kit.addVentralKeel(body, L * 0.72, 2.8, W * 0.24, -hl * 0.04, -2.6);

  for (const s of [-1, 1] as const) {
    // Reinforced broadside bastion hulls
    sidePlate(
      body,
      kit,
      [
        [hl * 0.86, hw * 0.56],
        [hl * 0.66, hw * 0.92],
        [-hl * 0.72, hw * 0.92],
        [-hl * 0.88, hw * 0.58],
      ],
      s,
      5.2,
      0.62,
      0.6,
      m.hull,
    );
    // Stepped upper side glacis armor plating + longitudinal bumper rail
    sidePlate(
      body,
      kit,
      [
        [hl * 0.72, hw * 0.62],
        [hl * 0.54, hw * 0.86],
        [-hl * 0.64, hw * 0.86],
        [-hl * 0.76, hw * 0.62],
      ],
      s,
      1.6,
      0.28,
      3.5,
      m.hullDark,
    );
    box(body, L * 0.58, 1.25, 1.2, -hl * 0.02, 1.2, s * (hw * 0.93), m.trim);
    // Transverse shield-capacitor conduit bridges linking central drum to side hulls
    for (const cx of [-hl * 0.26, hl * 0.22]) {
      box(body, 3.2, 1.8, hw * 0.36, cx, 3.2, s * hw * 0.54, m.turretMetal);
      const cell = box(body, 1.8, 0.5, hw * 0.30, cx, 4.2, s * hw * 0.54, m.energyAccent);
      glows.push(cell);
    }

    kit.addWindowStrip(body, 0, 1.2, s * hw * 0.93, L * 0.44, 6, 0.5);
    kit.addSideDecalPlate(body, kit.getHullId('DE-11', 'CONCRETE'), 10, 3.0, 0, 1.0, s * (hw * 0.96 + 0.35), s);
    box(body, L * 0.26, 4.2, 4.6, -hl * 0.72, 0.4, s * hw * 0.26, m.hullDark);
    kit.addRadiatorFin(body, -hl * 0.64, 3.0, s * hw * 0.34, 8.0, 2.2);
    kit.addEngine(body, -hl * 0.86, 0.4, s * hw * 0.72, 2.5, 5.4);
    kit.addEngine(body, -hl * 0.90, 0.4, s * hw * 0.24, 2.2, 4.8);
  }

  // Exact octagonal turret plinths matching hardpoints (14, ±12) & (-18, -12), plus mirrored node at (-18, +12)
  addTurretPlinth(body, 14, 4.6, 12, 2.7, 1.1, m);
  addTurretPlinth(body, 14, 4.6, -12, 2.7, 1.1, m);
  addTurretPlinth(body, -18, 4.6, -12, 2.7, 1.1, m);
  cyl(body, 2.0, 2.5, 1.2, 8, -18, 4.6, 12, m.hullDark);
  const stbdNode = cyl(body, 1.0, 1.3, 0.6, 8, -18, 5.4, 12, m.energyAccent);
  glows.push(stbdNode);

  cyberBridge(body, -hl * 0.22, 6.2, 0, 0.78, m, glows);
  kit.addDecalPlate(body, kit.getRoleCrest('shield'), 8.0, 8.0, hl * 0.56, 2.5, 0);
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

  // Sleek spear-profile central hull spine + raised dorsal armored carapace + ventral keel
  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.98, 0],
        [hl * 0.62, hw * 0.22],
        [-hl * 0.80, hw * 0.28],
        [-hl * 0.90, 0],
      ],
      5.4,
      0.7,
      0.6,
    ),
    m.hull,
  );
  body.add(spine);
  const upperSpine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.84, 0],
        [hl * 0.48, hw * 0.16],
        [-hl * 0.74, hw * 0.20],
        [-hl * 0.82, 0],
      ],
      1.6,
      0.32,
      0.24,
    ),
    m.hullDark,
  );
  upperSpine.position.y = 2.8;
  body.add(upperSpine);
  kit.addVentralKeel(body, L * 0.64, 2.6, W * 0.18, -hl * 0.08, -2.5);

  // Twin nose sensor prongs & forward ventral torpedo trough
  for (const s of [-1, 1] as const) {
    box(body, 6.2, 0.9, 0.75, hl * 0.88, 0.2, s * hw * 0.12, m.trim);
    addIntakeScoop(body, hl * 0.24, 0.4, s * hw * 0.24, 6.8, 2.4, 2.0, m, glows);

    // Swept forward-canted assault wing blade + stepped inner root fairing
    sidePlate(
      body,
      kit,
      [
        [hl * 0.64, hw * 0.98],
        [hl * 0.20, hw * 0.96],
        [-hl * 0.42, hw * 0.24],
        [hl * 0.08, hw * 0.18],
      ],
      s,
      3.6,
      0.48,
      0.4,
      m.hullDark,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.46, hw * 0.74],
        [hl * 0.18, hw * 0.72],
        [-hl * 0.26, hw * 0.24],
        [hl * 0.06, hw * 0.20],
      ],
      s,
      1.1,
      0.22,
      2.3,
      m.accent,
    );

    // Heavy armored Multi-Cell VLS Missile Assault Pods mounted cleanly along wingtips
    addMultiCellVlsPod(body, hl * 0.40, 1.5, s * hw * 0.82, L * 0.34, 4.6, 3.6, 2, 4, m, glows);
    // Forward wing-pod armored torpedo muzzle collar + glowing seeker focus
    cyl(body, 1.45, 1.65, 3.4, 8, hl * 0.66, 1.2, s * hw * 0.82, m.turretMetal, Math.PI / 2);
    const tip = cyl(body, 0.85, 1.15, 0.8, 8, hl * 0.73, 1.2, s * hw * 0.82, m.energyAccent, Math.PI / 2);
    glows.push(tip);

    // Canted outboard wingtip stabilizer fins
    const wingFin = box(body, 8.2, 3.4, 0.65, hl * 0.18, 2.2, s * hw * 1.02, m.hull);
    wingFin.rotation.x = s * 0.34;
    const finTrim = box(body, 7.2, 0.35, 0.72, hl * 0.18, 3.8, s * hw * 1.06, m.trim);
    finTrim.rotation.x = s * 0.34;

    kit.addWindowStrip(body, -hl * 0.16, 1.0, s * hw * 0.29, 16, 4, 0.48);
    kit.addSideDecalPlate(body, kit.getHullId('FF-16', 'HAWK'), 8.8, 2.6, -hl * 0.44, 0.8, s * (hw * 0.30 + 0.2), s);
    kit.addEngine(body, -hl * 0.88, 0.4, s * hw * 0.22, 2.4, 5.2);
  }

  // Dedicated centerline turret barbettes at exact hardpoints (14, 0) & (-18, 0), bridge cleanly separated at -hl*0.24 (-7.44)
  addTurretPlinth(body, 14, 3.6, 0, 2.5, 1.1, m);
  addTurretPlinth(body, -18, 3.6, 0, 2.5, 1.1, m);
  cyberBridge(body, -hl * 0.24, 3.4, 0, 0.68, m, glows);
  kit.addDecalPlate(body, kit.getHullId('FF-16', 'HAWK'), 7.4, 3.2, hl * 0.14, 3.68, 0);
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

  // Razor-sleek beveled central fuselage (L=40, W=18, turrets at (2, 3) & (2, -3))
  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.99, 0],
        [hl * 0.54, hw * 0.32],
        [-hl * 0.10, hw * 0.56],
        [-hl * 0.78, hw * 0.52],
        [-hl * 0.94, hw * 0.24],
        [-hl * 0.94, 0],
      ],
      3.8,
      0.62,
      0.50,
    ),
    m.hull,
  );
  body.add(spine);
  kit.addVentralKeel(body, L * 0.66, 1.8, hw * 0.64, -hl * 0.04, -1.9);

  // Stepped mid-hull armored gun deck supporting shoulder laser turrets at (2, ±3)
  box(body, L * 0.52, 1.25, hw * 0.94, -hl * 0.06, 2.25, 0, m.hullDark);
  box(body, L * 0.34, 0.42, hw * 0.42, -hl * 0.14, 3.02, 0, m.accent);
  addTurretPlinth(body, 2.0, 2.95, 3.0, 1.95, 0.95, m);
  addTurretPlinth(body, 2.0, 2.95, -3.0, 1.95, 0.95, m);

  // Framed sleek cockpit canopy forward of shoulder turrets (x = 11.0, clear of tx = 2)
  addFighterCanopy(body, hl * 0.54, 2.55, 0, 5.6, 2.75, 1.35, m, glows);
  box(body, 3.4, 0.38, 1.4, hl * 0.84, 1.95, 0, m.trim);

  // Signature aft emerald gyro stabilizer ring & mast
  const tailRing = ringXZ(body, W * 0.28, 0.56, -hl * 0.52, 2.75, 0, m.energyAccent, 24);
  ringXZ(body, W * 0.33, 0.32, -hl * 0.52, 2.75, 0, m.trim, 24);
  glows.push(tailRing);
  kit.addRadarDish(body, -hl * 0.52, 3.05, 0, 0.52);

  for (const s of [-1, 1] as const) {
    // Swept beveled gull-blade wings + emerald leading edge trim
    sidePlate(
      body,
      kit,
      [
        [hl * 0.52, hw * 0.36],
        [hl * 0.08, hw * 0.98],
        [-hl * 0.44, hw * 0.92],
        [-hl * 0.34, hw * 0.40],
      ],
      s,
      1.6,
      0.34,
      0.2,
      m.hullDark,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.32, hw * 0.46],
        [hl * 0.04, hw * 0.88],
        [-hl * 0.32, hw * 0.82],
        [-hl * 0.24, hw * 0.44],
      ],
      s,
      0.75,
      0.16,
      1.25,
      m.accent,
    );
    const wingGlow = box(body, L * 0.28, 0.34, 0.58, hl * 0.24, 1.35, s * hw * 0.68, m.energyAccent);
    wingGlow.rotation.y = s * -0.56;
    glows.push(wingGlow);

    // Wing-root intake scoops, wingtip accelerator blades & canted dorsal tail fins
    addIntakeScoop(body, -hl * 0.22, 0.4, s * hw * 0.60, 5.8, 2.1, 2.8, m, glows);
    box(body, L * 0.26, 1.25, 1.45, -hl * 0.14, 0.3, s * hw * 0.94, m.hull);
    cyl(body, 0.22, 0.32, 5.2, 6, hl * 0.06, 0.3, s * hw * 0.94, m.turretMetal, Math.PI / 2);

    const fin = box(body, 5.8, 2.8, 0.48, -hl * 0.68, 2.4, s * hw * 0.52, m.hullDark);
    fin.rotation.x = s * 0.42;
    const finGlow = box(body, 4.2, 0.30, 0.52, -hl * 0.70, 3.65, s * hw * 0.62, m.energyAccent);
    finGlow.rotation.x = s * 0.42;
    glows.push(finGlow);

    kit.addEngine(body, -hl * 0.90, 0.2, s * hw * 0.36, 1.65, 4.3);
  }
  kit.addEngine(body, -hl * 0.94, 0.35, 0, 1.85, 4.5);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 3.6, 3.6, -hl * 0.16, 3.28, 0);
  kit.addDecalPlate(body, kit.getHullId('CT-14', 'SWIFT'), 5.0, 2.2, -hl * 0.52, 2.95, 0);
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

  // Heavy Xyntarian armored orbital saucer core (L=40, W=20, turrets at (2.2, 2.2) & (-2.2, -2.2))
  armoredDrum(body, 0, 0.7, 0, W * 0.42, 4.4, 8, m, glows);
  kit.addVentralKeel(body, L * 0.66, 1.8, hw * 0.74, -hl * 0.04, -1.9);

  // Forward armored nose sensor wedge + rear engine transom fused cleanly with saucer drum
  const frameHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.96, hw * 0.14],
        [hl * 0.62, hw * 0.52],
        [hl * 0.10, hw * 0.88],
        [-hl * 0.58, hw * 0.88],
        [-hl * 0.94, hw * 0.52],
        [-hl * 0.94, 0],
      ],
      3.4,
      0.58,
      0.46,
    ),
    m.hull,
  );
  body.add(frameHull);

  // Outer horizontal glowing emerald defensive orbital ring braced by 4 structural struts
  const band = ringXZ(body, W * 0.47, 0.56, 0, 1.85, 0, m.energyAccent, 28);
  ringXZ(body, W * 0.51, 0.34, 0, 1.55, 0, m.trim, 28);
  glows.push(band);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const strut = box(body, W * 0.38, 1.25, 1.75, Math.cos(a) * W * 0.34, 1.5, Math.sin(a) * W * 0.34, m.hullDark);
    strut.rotation.y = -a;
  }

  // Dedicated octagonal turret barbettes centered strictly under (2.2, 2.2) & (-2.2, -2.2)
  box(body, 9.6, 1.1, 9.6, 0, 3.15, 0, m.hullDark);
  addTurretPlinth(body, 2.2, 3.75, 2.2, 1.95, 0.95, m);
  addTurretPlinth(body, -2.2, 3.75, -2.2, 1.95, 0.95, m);
  // Mirrored PD sensor capacitor caps on opposite diagonal corners for visual symmetry
  for (const [cx, cz] of [[2.2, -2.2], [-2.2, 2.2]] as const) {
    cyl(body, 1.2, 1.4, 0.8, 8, cx, 3.85, cz, m.accent);
    const cap = cyl(body, 0.72, 0.82, 0.35, 8, cx, 4.35, cz, m.energyAccent);
    glows.push(cap);
  }

  // Framed cockpit canopy cleanly ahead on nose wedge (x = 12.8) + aft uplink mast (x = -11.5)
  addFighterCanopy(body, hl * 0.64, 2.35, 0, 5.4, 2.85, 1.35, m, glows);
  kit.addRadarDish(body, -hl * 0.54, 3.25, 0, 0.56);
  box(body, 3.2, 0.42, hw * 0.44, hl * 0.82, 1.75, 0, m.trim);

  for (const s of [-1, 1] as const) {
    // Swept flank PD emitter pods, intake scoops & canted tail fins
    addIntakeScoop(body, -hl * 0.34, 0.5, s * hw * 0.78, 6.4, 2.3, 3.0, m, glows);
    box(body, L * 0.28, 1.45, 2.2, hl * 0.14, 1.75, s * hw * 0.86, m.hullDark);
    const sideGlow = box(body, L * 0.20, 0.42, 0.65, hl * 0.14, 2.55, s * hw * 0.90, m.energyAccent);
    glows.push(sideGlow);
    const fin = box(body, 5.6, 2.9, 0.52, -hl * 0.68, 2.45, s * hw * 0.58, m.hullDark);
    fin.rotation.x = s * 0.38;
    const finGlow = box(body, 4.0, 0.32, 0.56, -hl * 0.70, 3.75, s * hw * 0.66, m.energyAccent);
    finGlow.rotation.x = s * 0.38;
    glows.push(finGlow);
    kit.addWindowStrip(body, -hl * 0.32, 0.7, s * hw * 0.94, L * 0.24, 4, 0.42);
    kit.addEngine(body, -hl * 0.90, 0.2, s * hw * 0.34, 1.8, 4.5);
  }
  kit.addEngine(body, -hl * 0.94, 0.3, 0, 1.85, 4.6);
  kit.addDecalPlate(body, kit.getHullId('CT-19', 'SENTRY'), 5.8, 2.6, -hl * 0.36, 1.76, 0);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 3.6, 3.6, hl * 0.38, 1.76, 0);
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

  // Heavy aft armored stern transom (L=42, W=18, turret at (-12, 0), fixed torp at (12, 0))
  const stern = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.14, hw * 0.52],
        [-hl * 0.22, hw * 0.92],
        [-hl * 0.78, hw * 0.84],
        [-hl * 0.94, hw * 0.42],
        [-hl * 0.94, 0],
      ],
      4.4,
      0.72,
      0.58,
    ),
    m.hull,
  );
  body.add(stern);
  kit.addVentralKeel(body, L * 0.62, 1.9, hw * 0.70, -hl * 0.16, -2.0);

  // Raised central spine deck supporting forward cockpit & aft ambush missile turret (-12, 0)
  box(body, L * 0.48, 1.7, hw * 0.48, -hl * 0.36, 2.45, 0, m.hullDark);
  addTurretPlinth(body, -12.0, 3.35, 0, 2.45, 1.15, m);
  addFighterCanopy(body, -hl * 0.12, 3.35, 0, 6.0, 2.85, 1.4, m, glows);
  kit.addRadarDish(body, -hl * 0.82, 2.75, 0, 0.50);

  // Central magnetic heavy torpedo rail channel at (12, 0) framed between twin split lances
  box(body, L * 0.54, 1.45, 2.8, hl * 0.26, -0.5, 0, m.deck);
  const railCore = box(body, L * 0.54, 1.05, 1.45, hl * 0.36, 0.65, 0, m.energyAccent);
  glows.push(railCore);
  for (const cx of [hl * 0.22, hl * 0.54]) {
    const brace = ringYZ(body, 1.85, 0.32, cx, 0.65, 0, m.trim, 14);
    glows.push(brace);
  }

  for (const s of [-1, 1] as const) {
    // Split twin forward armored spear-lance cheeks
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.18],
        [hl * 0.88, hw * 0.48],
        [-hl * 0.16, hw * 0.62],
        [-hl * 0.16, hw * 0.22],
        [hl * 0.64, hw * 0.20],
      ],
      s,
      3.4,
      0.52,
      0.35,
      m.hullDark,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.84, hw * 0.24],
        [hl * 0.68, hw * 0.44],
        [0, hw * 0.52],
        [0, hw * 0.26],
      ],
      s,
      1.1,
      0.20,
      2.2,
      m.hull,
    );
    const spearEdge = box(body, L * 0.48, 0.44, 0.78, hl * 0.44, 2.95, s * hw * 0.38, m.trim);
    spearEdge.rotation.y = s * -0.06;
    const edgeGlow = box(body, L * 0.40, 0.32, 0.44, hl * 0.46, 2.05, s * hw * 0.21, m.energyAccent);
    glows.push(edgeGlow);

    // Multi-cell ambush VLS missile salvo banks flanking mid-aft spine
    addMultiCellVlsPod(body, -hl * 0.28, 2.25, s * hw * 0.58, 7.6, 2.8, 1.35, 2, 4, m, glows);
    addIntakeScoop(body, -hl * 0.56, 0.45, s * hw * 0.74, 5.8, 2.2, 2.8, m, glows);

    // Outward-canted dorsal tail stabilizer fins
    const fin = box(body, 6.2, 2.9, 0.50, -hl * 0.72, 2.55, s * hw * 0.64, m.hullDark);
    fin.rotation.x = s * 0.40;
    const finGlow = box(body, 4.4, 0.32, 0.54, -hl * 0.74, 3.85, s * hw * 0.72, m.energyAccent);
    finGlow.rotation.x = s * 0.40;
    glows.push(finGlow);

    kit.addEngine(body, -hl * 0.92, 0.2, s * hw * 0.36, 1.8, 4.5);
  }
  kit.addEngine(body, -hl * 0.96, 0.35, 0, 1.8, 4.4);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 3.6, 3.6, -hl * 0.36, 3.36, 0);
  kit.addDecalPlate(body, kit.getHullId('SK-11', 'SPEAR'), 5.4, 2.4, -hl * 0.62, 2.28, 0);
}

// =========================================================================
// STARFIGHTERS — Sleek Beveled Gull-Blade, Twin-Boom, Hammerhead & Manta
// =========================================================================

function buildTalonInterceptor(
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

  // Tapered primary fuselage + stepped dorsal armored spine + ventral keel fin
  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 1.00, 0],
        [hl * 0.32, hw * 0.22],
        [-hl * 0.76, hw * 0.25],
        [-hl * 0.94, 0],
      ],
      1.7,
      0.24,
      0.2,
    ),
    m.hull,
  );
  body.add(spine);
  const dorsalRidge = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.76, 0],
        [hl * 0.18, hw * 0.12],
        [-hl * 0.68, hw * 0.16],
        [-hl * 0.84, 0],
      ],
      0.85,
      0.16,
      0.14,
    ),
    m.hullDark,
  );
  dorsalRidge.position.y = 0.82;
  body.add(dorsalRidge);
  // Crisp nose sensor pitot spike & dorsal spine radiator louvers
  cyl(body, 0.08, 0.24, 2.6, 6, hl * 1.04, 0.0, 0, m.trim, Math.PI / 2);
  for (let ri = 0; ri < 3; ri++) {
    box(body, 0.85, 0.26, 1.35, -hl * (0.28 + ri * 0.16), 1.32, 0, m.trim);
  }
  const ventralFin = box(body, 3.8, 1.15, 0.32, -hl * 0.44, -1.15, 0, m.hullDark);
  ventralFin.rotation.z = -0.18;

  for (const s of [-1, 1] as const) {
    // Forward-swept gull-blade wing + stepped armored wing glove root
    sidePlate(
      body,
      kit,
      [
        [hl * 0.72, hw * 0.98],
        [hl * 0.22, hw * 1.00],
        [-hl * 0.42, hw * 0.22],
        [hl * 0.10, hw * 0.16],
      ],
      s,
      0.95,
      0.16,
      0.0,
      m.accent,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.42, hw * 0.56],
        [hl * 0.14, hw * 0.54],
        [-hl * 0.28, hw * 0.22],
        [hl * 0.08, hw * 0.18],
      ],
      s,
      0.55,
      0.12,
      0.55,
      m.hull,
    );
    // Glowing leading-edge plasma flux strip & wingtip canted fin
    const edge = box(body, L * 0.40, 0.26, 0.38, hl * 0.30, 0.54, s * hw * 0.58, m.energyAccent);
    edge.rotation.y = s * -0.58;
    glows.push(edge);
    const tipFin = box(body, 4.4, 1.7, 0.34, hl * 0.44, 0.65, s * hw * 0.98, m.hullDark);
    tipFin.rotation.x = s * 0.42;

    // Grounded cheek intake scoops & wing-root plasma cannon pods (at hardpoint z = ±3)
    addIntakeScoop(body, hl * 0.06, 0.18, s * hw * 0.24, 3.4, 1.1, 1.1, m, glows);
    addPlasmaPod(body, hl * 0.26, -0.28, s * 3.0, 4.2, 0.58, 3.6, 0.18, m, glows);

    // Aft vertical tail fins & dual armored engines
    const tailFin = box(body, 3.4, 1.9, 0.32, -hl * 0.62, 1.15, s * hw * 0.22, m.hullDark);
    tailFin.rotation.x = s * 0.32;
    tailFin.rotation.z = -0.22;
    kit.addEngine(body, -hl * 0.78, 0, s * hw * 0.19, 1.05, 2.8);
  }
  addFighterCanopy(body, hl * 0.20, 1.05, 0, 4.8, 1.95, 1.18, m, glows);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 2.4, 2.4, -hl * 0.16, 1.32, 0);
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

  // Narrow needle central fuselage + slotted dorsal capacitor trench + nose laser emitter
  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.98, 0],
        [hl * 0.36, hw * 0.21],
        [-hl * 0.62, hw * 0.24],
        [-hl * 0.76, 0],
      ],
      1.65,
      0.24,
      0.2,
    ),
    m.hullDark,
  );
  body.add(spine);
  // Central forward interceptor laser pod & focusing barrel (hardpoint x=8, z=0)
  addPlasmaPod(body, hl * 0.56, -0.34, 0, 3.2, 0.44, 3.8, 0.16, m, glows);

  // Recessed glowing dorsal capacitor core bridged by transverse gunmetal radiator ribs
  const core = box(body, L * 0.42, 0.55, 0.92, -hl * 0.08, 0.95, 0, m.energyAccent);
  glows.push(core);
  for (let ri = 0; ri < 4; ri++) {
    box(body, 0.72, 0.68, 1.48, -hl * (0.36 - ri * 0.16), 1.02, 0, m.trim);
  }
  // Swept horizontal wing crossbar bridging central spine to twin booms
  box(body, L * 0.24, 0.85, W * 0.86, -hl * 0.12, 0.2, 0, m.hull);
  box(body, L * 0.12, 0.32, W * 0.82, -hl * 0.02, 0.68, 0, m.trim);

  for (const s of [-1, 1] as const) {
    // Forward agile nose canards
    sidePlate(
      body,
      kit,
      [
        [hl * 0.74, hw * 0.34],
        [hl * 0.56, hw * 0.38],
        [hl * 0.46, hw * 0.14],
        [hl * 0.68, hw * 0.12],
      ],
      s,
      0.42,
      0.08,
      0.1,
      m.hull,
    );
    // Twin catamaran outrigger booms with upper armor ridges & glowing intake slits
    sidePlate(
      body,
      kit,
      [
        [hl * 0.64, hw * 0.64],
        [hl * 0.44, hw * 0.86],
        [-hl * 0.74, hw * 0.84],
        [-hl * 0.82, hw * 0.60],
      ],
      s,
      1.35,
      0.18,
      0.2,
      m.accent,
    );
    box(body, L * 0.54, 0.52, 0.78, -hl * 0.06, 1.02, s * hw * 0.73, m.hullDark);
    const boomGlow = box(body, L * 0.38, 0.24, 0.32, -hl * 0.06, 1.32, s * hw * 0.73, m.energyAccent);
    glows.push(boomGlow);
    addIntakeScoop(body, hl * 0.34, 0.2, s * hw * 0.73, 3.2, 1.1, 1.5, m, glows);
    // Canted upper & lower stabilizer fins on aft booms
    const topFin = box(body, 3.6, 2.0, 0.30, -hl * 0.58, 1.45, s * hw * 0.75, m.hullDark);
    topFin.rotation.x = s * 0.26;
    topFin.rotation.z = -0.24;
    const lowFin = box(body, 3.0, 1.25, 0.28, -hl * 0.58, -0.95, s * hw * 0.75, m.hullDark);
    lowFin.rotation.x = s * -0.26;

    kit.addEngine(body, -hl * 0.78, 0.1, s * hw * 0.72, 1.02, 2.7);
  }
  addFighterCanopy(body, hl * 0.24, 1.02, 0, 4.8, 2.05, 1.15, m, glows);
  kit.addEngine(body, -hl * 0.74, 0.1, 0, 0.68, 2.1);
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

  // Heavy central armored spine + dorsal rib plating
  const spine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.84, hw * 0.24],
        [-hl * 0.76, hw * 0.30],
        [-hl * 0.88, 0],
      ],
      2.6,
      0.34,
      0.28,
    ),
    m.hull,
  );
  body.add(spine);
  box(body, L * 0.44, 0.9, W * 0.22, -hl * 0.12, 1.55, 0, m.hullDark);

  // Iconic wide hammerhead armored bow + upper brow plate + recessed sensor pods & chin torpedo tubes
  const head = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.94, hw * 0.86],
        [hl * 0.52, hw * 0.98],
        [hl * 0.38, hw * 0.36],
      ],
      2.8,
      0.36,
      0.3,
    ),
    m.hullDark,
  );
  body.add(head);
  const headBrow = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.88, hw * 0.74],
        [hl * 0.56, hw * 0.86],
        [hl * 0.44, hw * 0.38],
      ],
      0.95,
      0.2,
      0.16,
    ),
    m.hull,
  );
  headBrow.position.y = 1.48;
  body.add(headBrow);

  // Twin-crew armored cockpit canopy seated crisply on the hammerhead dorsal center
  addFighterCanopy(body, hl * 0.62, 1.85, 0, 5.0, 3.4, 1.45, m, glows);

  // Sculpted hammerhead shoulder armor ribs, leading-edge targeting optic array & dorsal ordnance hatches
  const browOptic = box(body, 0.45, 0.48, W * 0.54, hl * 0.92, 0.55, 0, m.energyAccent);
  glows.push(browOptic);
  box(body, 0.75, 0.85, W * 0.60, hl * 0.89, 0.55, 0, m.trim);
  for (const s of [-1, 1] as const) {
    // Port & starboard hammerhead winglet armor caps + dorsal maintenance louver bays
    box(body, 3.6, 0.42, hw * 0.34, hl * 0.68, 2.08, s * hw * 0.58, m.accent);
    box(body, 2.2, 0.30, hw * 0.28, hl * 0.68, 2.28, s * hw * 0.58, m.deck);
    box(body, 0.55, 0.52, hw * 0.38, hl * 0.78, 2.08, s * hw * 0.58, m.trim);
    const wingTipPod = box(body, 3.4, 1.65, 1.25, hl * 0.66, 0.2, s * hw * 0.94, m.hull);
    wingTipPod.rotation.y = s * -0.18;
    // Hammerhead bow sensor turret blisters & chin torpedo launcher bezels
    cyl(body, 0.85, 1.1, 1.2, 8, hl * 0.84, 0.4, s * hw * 0.68, m.trim, Math.PI / 2);
    const bowSensor = cyl(body, 0.55, 0.68, 0.45, 8, hl * 0.90, 0.4, s * hw * 0.68, m.energyAccent, Math.PI / 2);
    glows.push(bowSensor);
    addPlasmaPod(body, hl * 0.68, -1.15, s * 1.45, 3.2, 0.62, 1.4, 0.30, m, glows);

    // Grounded heavy underwing ordnance pods attached via reinforced structural pylons (zero floating!)
    const px = hl * 0.06;
    const pz = s * hw * 0.46;
    box(body, 5.2, 1.55, 0.72, px, -0.75, pz, m.turretMetal);
    box(body, 2.6, 0.42, 2.0, px, -1.05, pz, m.trim);
    cyl(body, 1.18, 1.28, 5.8, 10, px, -1.78, pz, m.hullDark, Math.PI / 2);
    cyl(body, 1.32, 1.32, 1.1, 10, px + 1.2, -1.78, pz, m.trim, Math.PI / 2);
    const warhead = cyl(body, 0.55, 1.12, 1.4, 10, px + 3.4, -1.78, pz, m.energyAccent, Math.PI / 2);
    glows.push(warhead);

    // Aft swept strike wings, side intakes, vertical tail fins & heavy bomber engines
    sidePlate(
      body,
      kit,
      [
        [-hl * 0.24, hw * 0.42],
        [-hl * 0.68, hw * 0.72],
        [-hl * 0.76, hw * 0.36],
      ],
      s,
      1.6,
      0.22,
      0.3,
      m.accent,
    );
    addIntakeScoop(body, -hl * 0.26, 0.3, s * hw * 0.48, 4.2, 1.5, 2.1, m, glows);
    const tailFin = box(body, 4.6, 2.7, 0.42, -hl * 0.58, 1.65, s * hw * 0.52, m.hullDark);
    tailFin.rotation.x = s * 0.28;
    tailFin.rotation.z = -0.18;
    kit.addEngine(body, -hl * 0.84, 0.2, s * hw * 0.48, 1.35, 3.2);
  }

  // Centerline ventral bomb-bay housing & dorsal ordnance feed rails (hardpoints x=8 & x=4, z=0)
  box(body, 7.6, 1.25, 3.0, hl * 0.26, -1.55, 0, m.hullDark);
  box(body, 5.6, 0.42, 2.2, hl * 0.26, -2.18, 0, m.trim);
  box(body, 5.4, 0.45, 3.2, hl * 0.16, 1.98, 0, m.trim);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 3.4, 3.4, -hl * 0.18, 2.02, 0);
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

  // Wide swept manta-ray delta airframe
  const hull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.99, 0],
        [hl * 0.56, hw * 0.44],
        [hl * 0.06, hw * 1.00],
        [-hl * 0.46, hw * 0.90],
        [-hl * 0.86, hw * 0.24],
        [-hl * 0.54, 0],
      ],
      2.0,
      0.34,
      0.26,
    ),
    m.hullDark,
  );
  body.add(hull);

  // Raised armored central dorsal carapace & aft engine spine for crisp 3D depth
  const dorsalShell = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.86, 0],
        [hl * 0.40, hw * 0.28],
        [-hl * 0.36, hw * 0.42],
        [-hl * 0.78, hw * 0.20],
        [-hl * 0.66, 0],
      ],
      1.25,
      0.24,
      0.2,
    ),
    m.hull,
  );
  dorsalShell.position.y = 0.88;
  body.add(dorsalShell);

  // Signature dorsal Xyntaria turbine reactor ring + armored bezel + radiator core (shifted cleanly aft)
  const ring = ringXZ(body, W * 0.16, 0.36, -hl * 0.24, 1.58, 0, m.energyAccent, 24);
  ringXZ(body, W * 0.20, 0.22, -hl * 0.24, 1.58, 0, m.trim, 24);
  cyl(body, W * 0.11, W * 0.13, 0.42, 10, -hl * 0.24, 1.50, 0, m.deck);
  glows.push(ring);

  // Heavy gunship armored cockpit canopy & clearly separated mid-hull strike-missile VLS bay
  addFighterCanopy(body, hl * 0.50, 1.56, 0, 4.8, 2.45, 1.24, m, glows);
  addMultiCellVlsPod(body, hl * 0.10, 1.52, 0, 3.2, 2.8, 0.92, 2, 3, m, glows);

  for (const s of [-1, 1] as const) {
    // Upper swept wing accent armor plates + leading-edge beveled gunship strake ribs
    sidePlate(
      body,
      kit,
      [
        [hl * 0.36, hw * 0.34],
        [hl * 0.06, hw * 0.86],
        [-hl * 0.38, hw * 0.78],
        [-hl * 0.28, hw * 0.32],
      ],
      s,
      0.65,
      0.14,
      0.85,
      m.accent,
    );
    const wingRib = box(body, 6.2, 0.45, 0.95, hl * 0.24, 1.18, s * hw * 0.58, m.hull);
    wingRib.rotation.y = s * -0.62;
    const edgeGlow = box(body, 5.4, 0.22, 0.32, hl * 0.28, 1.32, s * hw * 0.62, m.energyAccent);
    edgeGlow.rotation.y = s * -0.62;
    glows.push(edgeGlow);

    // Wing-root dual plasma cannon sponsons & stepped barrels (matching hardpoint x=10, z=±5)
    addIntakeScoop(body, hl * 0.22, 0.3, s * hw * 0.34, 4.4, 1.4, 1.9, m, glows);
    addPlasmaPod(body, hl * 0.30, -0.35, s * 5.0, 5.2, 0.76, 4.4, 0.22, m, glows);
    cyl(body, 0.16, 0.22, 3.8, 6, hl * 0.62, 0.15, s * 5.0, m.turretMetal, Math.PI / 2);

    // Angled manta wingtip fins & aft tail vertical stabilizers
    const wingTipFin = box(body, 5.6, 2.1, 0.36, -hl * 0.14, 0.9, s * hw * 0.94, m.hull);
    wingTipFin.rotation.x = s * 0.44;
    const tipGlow = box(body, 4.2, 0.24, 0.40, -hl * 0.14, 1.85, s * hw * 1.01, m.energyAccent);
    tipGlow.rotation.x = s * 0.44;
    glows.push(tipGlow);

    const tailFin = box(body, 4.4, 2.3, 0.38, -hl * 0.56, 1.45, s * hw * 0.32, m.hullDark);
    tailFin.rotation.x = s * 0.24;
    tailFin.rotation.z = -0.22;

    kit.addEngine(body, -hl * 0.74, 0.1, s * hw * 0.26, 1.25, 2.9);
  }
  kit.addEngine(body, -hl * 0.58, 0.2, 0, 0.92, 2.4);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 2.6, 2.6, -hl * 0.50, 1.54, 0);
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
    case 'watcher': return 3.7;
    case 'concrete': return 5.2;
    case 'hawk': return 4.2;
    case 'swift': return 3.3;
    case 'sentry': return 4.2;
    case 'spear': return 3.9;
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
