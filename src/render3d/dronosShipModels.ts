import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ConceptMaterialPack, HeroBuilderKit } from './conceptShipModels';

export type DronosShipBuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
) => void;

/**
 * Shared low-level geometry helpers for Dronos Crusaders asymmetrical makeshift-industrial warships.
 * Visual language: welded scrap cargo barges, open lattice truss girders, bolted propellant tanks,
 * external conduits/pipes, hazard-chevron safety-orange bumpers, smokestacks, furnace ribs, crane jibs.
 */
function box(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  m: THREE.Material,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  if (rotX) mesh.rotation.x = rotX;
  if (rotY) mesh.rotation.y = rotY;
  if (rotZ) mesh.rotation.z = rotZ;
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
  rotY = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), m);
  mesh.position.set(x, y, z);
  if (rotZ) mesh.rotation.z = rotZ;
  if (rotX) mesh.rotation.x = rotX;
  if (rotY) mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  p.add(mesh);
  return mesh;
}

/** Add an extruded asymmetric polygon along XZ (flips Z because makeExtrudedPolyXZ rotates (x,y)->(x,0,-y)). */
function hullPoly(
  p: THREE.Object3D,
  kit: HeroBuilderKit,
  pts: [number, number][],
  thickness: number,
  bevel: number,
  y: number,
  m: THREE.Material,
): THREE.Mesh {
  const mapped: [number, number][] = pts.map(([x, z]): [number, number] => [x, -z]).reverse();
  const mesh = new THREE.Mesh(kit.makeExtrudedPolyXZ(mapped, thickness, bevel), m);
  mesh.position.y = y;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  p.add(mesh);
  return mesh;
}

/** Welded orange hazard armor stripe block with riveted dark ribs. */
function hazardBand(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  m: ConceptMaterialPack,
  stripes = 3,
): void {
  box(p, w, h, d, x, y, z, m.accent);
  const count = Math.max(2, stripes);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    box(p, w / (count * 2.1), h + 0.08, d + 0.08, x + t * w * 0.72, y, z, m.hullDark);
  }
}

/** Open industrial lattice truss beam spanning along X (signature makeshift girder silhouette). */
function trussBeam(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  h: number,
  d: number,
  bays: number,
  m: ConceptMaterialPack,
): void {
  const railT = Math.max(0.28, Math.min(h, d) * 0.22);
  // 4 corner chords
  for (const sy of [-0.5, 0.5]) {
    for (const sz of [-0.5, 0.5]) {
      box(p, len, railT, railT, x, y + sy * (h - railT), z + sz * (d - railT), m.trim);
    }
  }
  // Vertical frames & alternating X/diagonal braces
  const segLen = len / Math.max(2, bays);
  const diagLen = Math.hypot(segLen, h - railT);
  const diagAng = Math.atan2(h - railT, segLen);
  for (let i = 0; i <= bays; i++) {
    const bx = x - len * 0.5 + i * segLen;
    box(p, railT * 0.85, h, d, bx, y, z, m.hullDark);
    if (i < bays) {
      const mx = bx + segLen * 0.5;
      const sign = i % 2 === 0 ? 1 : -1;
      for (const sz of [-0.5, 0.5]) {
        box(p, diagLen, railT * 0.7, railT * 0.7, mx, y, z + sz * (d - railT), m.hullDark, 0, 0, sign * diagAng);
      }
    }
  }
}

/** Welded cylindrical propellant / pressurized slag tank pod strapped externally with orange bands. */
function tankPod(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  r: number,
  m: ConceptMaterialPack,
  count = 1,
  sep = 0,
): void {
  for (let i = 0; i < count; i++) {
    const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * sep * (count - 1);
    const cz = z + offset;
    cyl(p, r, r, len, 8, x, y, cz, m.trim, -Math.PI / 2);
    // End caps
    cyl(p, r * 0.72, r, Math.max(0.5, r * 0.6), 8, x + len * 0.5 + r * 0.25, y, cz, m.hullDark, -Math.PI / 2);
    cyl(p, r, r * 0.72, Math.max(0.5, r * 0.6), 8, x - len * 0.5 - r * 0.25, y, cz, m.hullDark, -Math.PI / 2);
    // Strapping clamps
    for (const cx of [-len * 0.3, len * 0.3]) {
      cyl(p, r * 1.16, r * 1.16, Math.max(0.45, len * 0.1), 8, x + cx, y, cz, m.accent, -Math.PI / 2);
    }
  }
}

/** External bolted cargo container / salvage armor slab module (makes ships look cobbled from freight yards). */
function cargoCrate(
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  m: ConceptMaterialPack,
  accentStripe = true,
): void {
  box(p, w, h, d, x, y, z, m.hullDark);
  // Corrugated frame ribs
  for (const fx of [-w * 0.36, 0, w * 0.36]) {
    box(p, Math.max(0.32, w * 0.08), h * 1.06, d * 1.06, x + fx, y, z, m.hull);
  }
  if (accentStripe) {
    box(p, w * 0.88, h * 0.24, d * 1.08, x, y + h * 0.22, z, m.accent);
  }
}

/** External high-pressure cooling/sludge pipe running along X with elbow clamps. */
function sidePipe(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  r: number,
  m: ConceptMaterialPack,
): void {
  cyl(p, r, r, len, 6, x, y, z, m.trim, -Math.PI / 2);
  for (const t of [-0.36, 0, 0.36]) {
    box(p, Math.max(0.45, r * 1.6), r * 2.5, r * 2.5, x + t * len, y, z, m.hullDark);
  }
}

/** Heavy angled industrial bulldozer / cowcatcher prow bumper welded onto ship noses. */
function ramBumper(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  h: number,
  w: number,
  depth: number,
  m: ConceptMaterialPack,
): void {
  box(p, depth, h, w, x, y, z, m.hullDark, 0, 0, -0.22);
  hazardBand(p, depth * 0.55, h * 0.86, w * 1.04, x + depth * 0.32, y, z, m, 3);
  // Heavy bumper teeth / ore prongs
  const prongs = w > 24 ? 5 : 3;
  for (let i = 0; i < prongs; i++) {
    const pz = z + (i / (prongs - 1) - 0.5) * w * 0.8;
    box(p, depth * 0.9, h * 0.26, Math.max(0.7, w * 0.12), x + depth * 0.65, y - h * 0.18, pz, m.trim);
  }
}

/** Industrial smelter exhaust stack with flanged hood, pipe collar, and glowing amber heat core. */
function smelterStack(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  cyl(p, r * 0.82, r * 1.18, h, 8, x, y + h * 0.5, z, m.hullDark);
  cyl(p, r * 1.24, r * 1.24, Math.max(0.48, h * 0.15), 8, x, y + h * 0.78, z, m.accent);
  cyl(p, r * 1.05, r * 1.05, Math.max(0.35, h * 0.11), 8, x, y + h * 0.32, z, m.trim);
  // Flared exhaust collar at top
  cyl(p, r * 1.1, r * 0.88, Math.max(0.42, h * 0.14), 8, x, y + h * 0.96, z, m.hullDark);
  const core = cyl(p, r * 0.62, r * 0.62, Math.max(0.3, h * 0.12), 8, x, y + h + 0.08, z, m.energyAccent);
  glows.push(core);
}

/** Open girder gantry crane jib bolted to carrier/industrial decks. */
function craneJib(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  towerH: number,
  armLen: number,
  yaw: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  box(g, towerH * 0.24, towerH, towerH * 0.24, 0, towerH * 0.5, 0, m.trim);
  box(g, armLen, towerH * 0.13, towerH * 0.15, armLen * 0.38, towerH * 0.94, 0, m.accent);
  // Diagonal stay rod
  const stayLen = Math.hypot(armLen * 0.6, towerH * 0.34);
  box(g, stayLen, towerH * 0.05, towerH * 0.05, armLen * 0.28, towerH * 1.08, 0, m.hullDark, 0, 0, -0.45);
  const lamp = box(g, towerH * 0.14, towerH * 0.14, towerH * 0.14, armLen * 0.86, towerH * 0.82, 0, m.energyAccent);
  glows.push(lamp);
  p.add(g);
}

/** Heavy side-mounted asymmetrical railgun boom encased in open recoil braces. */
function railBoom(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  sep: number,
  thick: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  // Recoil cradle housing
  box(p, len * 0.34, thick * 1.55, sep * 2.55, x - len * 0.34, y, z, m.hullDark);
  for (const s of [-1, 1]) {
    box(p, len, thick, thick * 0.85, x, y, z + s * sep, m.turretMetal);
    // Clamped capacitor collars along rail barrel
    for (const f of [-0.12, 0.18, 0.4]) {
      box(p, len * 0.1, thick * 1.32, thick * 1.24, x + len * f, y, z + s * sep, f === 0.18 ? m.accent : m.trim);
    }
  }
  const core = box(p, len * 0.9, thick * 0.36, sep * 0.72, x + len * 0.04, y, z, m.energyAccent);
  glows.push(core);
}

/** Boxy industrial missile launcher rack / pod with outer armored frame & warhead glow grid. */
function missileRack(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rows: number,
  cols: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  box(p, w, h, d, x, y, z, m.hullDark);
  // Orange warning shroud & framing bars
  box(p, w * 0.28, h + 0.26, d + 0.28, x - w * 0.24, y, z, m.accent);
  box(p, w * 0.16, h + 0.24, d + 0.26, x + w * 0.36, y, z, m.trim);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cy = y - h * 0.3 + (rows > 1 ? (r / (rows - 1)) * h * 0.6 : 0);
      const cz = z - d * 0.32 + (cols > 1 ? (c / (cols - 1)) * d * 0.64 : 0);
      const cell = box(
        p,
        Math.max(0.42, w * 0.12),
        Math.max(0.36, (h * 0.5) / rows),
        Math.max(0.36, (d * 0.55) / cols),
        x + w * 0.5 + 0.1,
        cy,
        cz,
        m.energyAccent,
      );
      glows.push(cell);
    }
  }
}

/** Exposed ribbed industrial slag-oven / blast-furnace radiator pod with glowing core. */
function furnacePod(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  box(p, w, h * 0.84, d * 0.84, x, y, z, m.hullDark);
  const core = box(p, w * 0.92, h * 0.56, d * 0.96, x, y, z, m.energyAccent);
  glows.push(core);
  const ribs = 5;
  for (let i = 0; i < ribs; i++) {
    const rx = x - w * 0.4 + (i / (ribs - 1)) * w * 0.8;
    box(p, w * 0.1, h * 1.12, d * 1.1, rx, y, z, i === 2 ? m.accent : m.hull);
  }
}

/** Braced asymmetrical heavy industrial bridge blockhouse (riveted work-cab, external bars, zero hood). */
function industrialBridge(
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  withStacks = true,
): void {
  box(p, 9.8 * scale, 3.6 * scale, 7.8 * scale, x, y + 1.8 * scale, z, m.hullDark);
  box(p, 7.8 * scale, 2.9 * scale, 6.2 * scale, x - 0.5 * scale, y + 4.9 * scale, z + 0.65 * scale, m.hull);
  hazardBand(p, 2.4 * scale, 1.05 * scale, 6.5 * scale, x + 2.2 * scale, y + 4.4 * scale, z + 0.65 * scale, m, 2);
  // Slit industrial sensor visor + protective steel cage brow
  const visor = box(p, 0.9 * scale, 0.85 * scale, 4.4 * scale, x + 3.5 * scale, y + 5.1 * scale, z + 0.65 * scale, m.windowGlow);
  glows.push(visor);
  box(p, 1.3 * scale, 0.45 * scale, 5.2 * scale, x + 3.7 * scale, y + 5.8 * scale, z + 0.65 * scale, m.trim);
  // Asymmetric radar / comms scaffold mast
  cyl(p, 0.16 * scale, 0.36 * scale, 7.4 * scale, 6, x - 2.4 * scale, y + 9.2 * scale, z - 1.7 * scale, m.trim);
  box(p, 0.5 * scale, 0.32 * scale, 3.2 * scale, x - 2.4 * scale, y + 11.4 * scale, z - 1.7 * scale, m.accent);
  const tip = box(p, 0.65 * scale, 0.65 * scale, 0.65 * scale, x - 2.4 * scale, y + 13.0 * scale, z - 1.7 * scale, m.energyAccent);
  glows.push(tip);
  if (withStacks) {
    smelterStack(p, x - 3.9 * scale, y + 3.6 * scale, z + 2.8 * scale, 1.0 * scale, 5.8 * scale, m, glows);
    smelterStack(p, x - 3.9 * scale, y + 3.6 * scale, z - 2.4 * scale, 0.85 * scale, 4.4 * scale, m, glows);
  }
}

/** Add rear industrial thruster cluster braced on an exposed steel transom rack. */
function thrusterCluster(
  kit: HeroBuilderKit,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  x: number,
  y: number,
  zList: number[],
  radii: number[],
  len: number,
): void {
  const minZ = Math.min(...zList);
  const maxZ = Math.max(...zList);
  const span = Math.max(2, maxZ - minZ + (radii[0] ?? 1.5) * 1.4);
  box(body, Math.max(1.2, len * 0.32), Math.max(1.2, (radii[0] ?? 1.5) * 1.4), span, x + len * 0.16, y, (minZ + maxZ) * 0.5, mats.hullDark);
  for (let i = 0; i < zList.length; i++) {
    kit.addEngine(body, x, y, zList[i], radii[i] ?? radii[0], len);
  }
}

// =========================================================================
// HOME BASE & ORBITAL DEFENSE STATION
// =========================================================================

function buildDronosBase(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const R = unit.radius;
  // Asymmetric welded slag-foundry octagon core
  hullPoly(
    body,
    kit,
    [
      [R * 0.92, -R * 0.25],
      [R * 0.68, R * 0.56],
      [-R * 0.14, R * 0.86],
      [-R * 0.88, R * 0.48],
      [-R * 0.95, -R * 0.34],
      [-R * 0.38, -R * 0.90],
      [R * 0.48, -R * 0.72],
    ],
    14,
    1.8,
    0,
    mats.hull,
  );
  // Central molten slag crucible pit ringed by steel ribs
  cyl(body, R * 0.34, R * 0.42, 16.5, 8, 0, 1.5, 0, mats.hullDark);
  const slagCore = cyl(body, R * 0.24, R * 0.24, 17.6, 12, 0, 2.0, 0, mats.energyAccent);
  glows.push(slagCore);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    box(body, R * 0.22, 18.2, 2.4, Math.cos(a) * R * 0.34, 1.8, Math.sin(a) * R * 0.34, i % 2 === 0 ? mats.accent : mats.trim, 0, -a);
  }

  // Asymmetrical open-truss docking gantry arms extending into the dark
  const armAngles = [0.15, 1.85, 3.32, 4.95];
  armAngles.forEach((ang, i) => {
    const armLen = i % 2 === 0 ? R * 1.24 : R * 1.02;
    const grp = new THREE.Group();
    grp.rotation.y = ang;
    trussBeam(grp, armLen * 0.55, 0.5, 0, armLen * 0.96, 6.2, i === 0 ? 18 : 13, 5, mats);
    hazardBand(grp, armLen * 0.28, 7.6, i === 0 ? 22 : 16, armLen * 0.8, 0.5, 0, mats, 3);
    tankPod(grp, armLen * 0.42, -2.6, 9.5, armLen * 0.34, 2.6, mats, 2, 5.8);
    smelterStack(grp, armLen * 0.44, 3.6, 6.2, 2.8, 17, mats, glows);
    if (i % 2 === 0) {
      missileRack(grp, armLen * 1.0, 1.4, 0, 10, 7.8, 19, 2, 3, mats, glows);
    } else {
      furnacePod(grp, armLen * 0.9, 1.6, 0, 14, 7.8, 14, mats, glows);
    }
    body.add(grp);
  });

  // Heavy industrial docking gantry bridge & twin towering crane jibs
  industrialBridge(body, -16, 7.0, 22, 1.6, mats, glows, true);
  craneJib(body, 26, 7.0, -24, 34, 28, 0.65, mats, glows);
  craneJib(body, -28, 7.0, -22, 26, 22, -2.1, mats, glows);
}

function buildDefenseStationDronos(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const R = unit.radius;
  hullPoly(
    body,
    kit,
    [
      [R * 0.96, -R * 0.18],
      [R * 0.54, R * 0.82],
      [-R * 0.74, R * 0.68],
      [-R * 0.92, -R * 0.42],
      [-R * 0.22, -R * 0.92],
      [R * 0.70, -R * 0.66],
    ],
    9.5,
    1.1,
    0,
    mats.hull,
  );
  trussBeam(body, 6, 4.8, -6, R * 1.48, 4.2, R * 0.46, 4, mats);
  hazardBand(body, R * 0.44, 4.6, R * 0.58, 18, 4.9, -6, mats, 3);
  cargoCrate(body, R * 0.72, 3.8, R * 0.64, -10, 4.8, 12, mats);
  tankPod(body, 0, -1.2, R * 0.82, R * 0.72, 2.2, mats, 2, 4.8);
  smelterStack(body, -18, 6.2, 16, 2.0, 12, mats, glows);
  smelterStack(body, -18, 6.2, -16, 1.8, 10, mats, glows);
  missileRack(body, R * 0.58, 2.2, 18, 8, 5.2, 12, 2, 2, mats, glows);
  craneJib(body, 14, 5.5, 18, 18, 16, 2.4, mats, glows);
}

// =========================================================================
// 01–02: STARFIGHTERS & BOMBERS (Boxy, stripped work-shuttles)
// =========================================================================

function buildScythe(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Asymmetric stripped welding shuttle core
  box(body, L * 0.76, 2.5, W * 0.48, -hl * 0.08, 0.2, 0, mats.hull);
  // Heavy port gun-wing & shorter starboard sensor vane bolted onto girder
  box(body, L * 0.48, 1.1, hw * 0.82, -hl * 0.14, 0, hw * 0.56, mats.hullDark, 0, -0.18);
  box(body, L * 0.34, 1.0, hw * 0.54, -hl * 0.22, 0.1, -hw * 0.46, mats.trim, 0, 0.14);
  // Offset orange roll-cage cockpit
  box(body, L * 0.36, 1.9, W * 0.3, hl * 0.18, 1.55, hw * 0.08, mats.hullDark);
  const visor = box(body, 0.9, 0.75, W * 0.26, hl * 0.38, 1.65, hw * 0.08, mats.windowGlow);
  glows.push(visor);
  hazardBand(body, L * 0.28, 1.15, W * 0.24, -hl * 0.14, 0.8, hw * 0.52, mats, 2);
  // External ventral fuel cylinder + protruding twin autocannon barrels
  tankPod(body, -hl * 0.16, -1.0, -hw * 0.18, L * 0.42, 0.65, mats);
  box(body, L * 0.78, 0.65, 0.75, hl * 0.38, 0.1, hw * 0.42, mats.turretMetal);
  box(body, L * 0.62, 0.6, 0.7, hl * 0.3, 0.1, -hw * 0.3, mats.turretMetal);
  thrusterCluster(kit, body, mats, -hl * 0.84, 0.2, [-hw * 0.18, hw * 0.28], [1.2, 1.05], 3.2);
}

function buildTorrent(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Twin-hull industrial ore lifter converted into a heavy torpedo bomber
  box(body, L * 0.82, 2.8, W * 0.34, -hl * 0.04, 0.2, hw * 0.42, mats.hull);
  box(body, L * 0.72, 2.4, W * 0.3, -hl * 0.1, 0.2, -hw * 0.4, mats.hullDark);
  // Exposed girder cross-bridge joining twin hulls
  box(body, L * 0.28, 1.5, W * 0.86, -hl * 0.18, 0.6, 0, mats.trim);
  hazardBand(body, L * 0.42, 1.7, W * 0.36, hl * 0.04, 1.65, hw * 0.42, mats, 2);
  missileRack(body, hl * 0.24, 1.35, -hw * 0.42, L * 0.46, 2.2, W * 0.36, 2, 2, mats, glows);
  tankPod(body, -hl * 0.28, -1.0, hw * 0.42, L * 0.44, 0.72, mats);
  const visor = box(body, 0.9, 0.8, W * 0.22, hl * 0.46, 1.5, hw * 0.42, mats.windowGlow);
  glows.push(visor);
  thrusterCluster(kit, body, mats, -hl * 0.86, 0.2, [-hw * 0.38, hw * 0.06, hw * 0.44], [1.25, 1.35, 1.2], 3.5);
}

// =========================================================================
// 03–04: CORVETTES (Armored tugboats & split-frame cutters)
// =========================================================================

function buildSentry(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Squat armored industrial tugboat hull
  box(body, L * 0.84, 4.6, W * 0.72, -hl * 0.06, 0, 0, mats.hull);
  ramBumper(body, hl * 0.78, 0.2, 0, 5.2, W * 0.86, L * 0.22, mats);
  // Offset radar deckhouse & propellant drums strapped to port flank
  cargoCrate(body, L * 0.48, 2.4, W * 0.48, -hl * 0.18, 3.2, -hw * 0.14, mats);
  tankPod(body, -hl * 0.12, 0.4, hw * 0.62, L * 0.54, 1.35, mats);
  sidePipe(body, -hl * 0.08, 1.2, -hw * 0.58, L * 0.66, 0.55, mats);
  kit.addRadarDish(body, -hl * 0.26, 4.6, hw * 0.24, 0.66);
  smelterStack(body, -hl * 0.62, 2.2, -hw * 0.38, 0.95, 4.5, mats, glows);
  thrusterCluster(kit, body, mats, -hl * 0.92, 0.2, [-hw * 0.3, hw * 0.2], [1.75, 2.05], 4.2);
}

function buildStrikerCorvette(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Split-frame industrial cutter — starb. spine boom & port cargo missile pod
  box(body, L * 0.88, 4.2, W * 0.56, -hl * 0.04, 0, -hw * 0.06, mats.hull);
  trussBeam(body, hl * 0.22, 0.4, hw * 0.36, L * 0.66, 3.0, 2.6, 3, mats);
  railBoom(body, hl * 0.56, 0.6, hw * 0.36, L * 0.64, 1.0, 1.15, mats, glows);
  cargoCrate(body, L * 0.42, 2.2, W * 0.4, -hl * 0.14, 2.9, -hw * 0.14, mats);
  missileRack(body, -hl * 0.24, 1.8, -hw * 0.62, L * 0.3, 3.2, W * 0.38, 2, 2, mats, glows);
  tankPod(body, -hl * 0.36, -0.6, hw * 0.34, L * 0.4, 1.1, mats);
  thrusterCluster(kit, body, mats, -hl * 0.92, 0.2, [-hw * 0.32, hw * 0.32], [1.85, 1.6], 4.4);
}

// =========================================================================
// 05–10: FRIGATES (Distinct industrial work-rig frames per variant)
// =========================================================================

function buildFrigateBase(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
  variant: 'lance' | 'gunship' | 'bombard' | 'hunter' | 'volley' | 'enforcer',
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Rear heavy drive block common to modular work-yards
  box(body, L * 0.44, 5.4, W * 0.68, -hl * 0.46, 0, 0, mats.hullDark);
  // Open midship truss girder connecting stern engine block to bow work-module
  trussBeam(body, 0, 0.3, variant === 'hunter' ? -hw * 0.14 : hw * 0.08, L * 0.46, 3.8, W * 0.34, 3, mats);
  // External fuel drum strapped opposite the truss
  tankPod(body, -hl * 0.04, -0.4, variant === 'hunter' ? hw * 0.48 : -hw * 0.48, L * 0.38, 1.6, mats);
  sidePipe(body, -hl * 0.2, 1.4, variant === 'hunter' ? hw * 0.52 : -hw * 0.52, L * 0.58, 0.62, mats);
  smelterStack(body, -hl * 0.62, 3.4, -hw * 0.36, 1.3, 6.2, mats, glows);

  if (variant === 'lance') {
    // Open-truss railgun crane frigate
    box(body, L * 0.44, 4.4, W * 0.56, hl * 0.36, 0, 0, mats.hull);
    hazardBand(body, L * 0.18, 4.8, W * 0.6, hl * 0.26, 0.2, 0, mats, 2);
    railBoom(body, hl * 0.72, 0.8, hw * 0.1, L * 0.78, 1.35, 1.45, mats, glows);
  } else if (variant === 'gunship') {
    // Armored ore-barge sponson gunship
    hullPoly(
      body,
      kit,
      [
        [hl * 0.88, hw * 0.3],
        [hl * 0.68, hw * 0.84],
        [-hl * 0.1, hw * 0.78],
        [-hl * 0.18, -hw * 0.78],
        [hl * 0.68, -hw * 0.72],
      ],
      5.0,
      0.5,
      0,
      mats.hull,
    );
    cargoCrate(body, L * 0.38, 3.4, W * 0.44, hl * 0.24, 0.8, hw * 0.78, mats);
    railBoom(body, hl * 0.52, 1.0, -hw * 0.36, L * 0.48, 0.95, 1.18, mats, glows);
  } else if (variant === 'bombard') {
    // Massive clamped siege mortar barrel on external steel recoil rails
    box(body, L * 0.42, 4.8, W * 0.56, hl * 0.32, 0, hw * 0.08, mats.hull);
    cyl(body, 3.6, 4.2, L * 0.52, 10, hl * 0.58, 1.4, hw * 0.18, mats.hullDark, -Math.PI / 2);
    cyl(body, 4.35, 4.35, L * 0.1, 10, hl * 0.48, 1.4, hw * 0.18, mats.accent, -Math.PI / 2);
    glows.push(cyl(body, 2.5, 2.5, 1.2, 10, hl * 0.84, 1.4, hw * 0.18, mats.energyAccent, -Math.PI / 2));
    cargoCrate(body, L * 0.24, 4.2, W * 0.32, hl * 0.38, 0.8, -hw * 0.52, mats);
  } else if (variant === 'hunter') {
    // Twin skeletal sensor fork-arms with radar lattice
    trussBeam(body, hl * 0.46, 0.4, -hw * 0.38, L * 0.52, 2.8, 2.8, 3, mats);
    box(body, L * 0.42, 2.6, 2.8, hl * 0.42, 0.4, hw * 0.38, mats.trim);
    hazardBand(body, L * 0.2, 4.6, W * 0.56, hl * 0.18, 0.2, 0, mats, 2);
    kit.addRadarDish(body, hl * 0.14, 4.8, hw * 0.18, 0.85);
    craneJib(body, -hl * 0.38, 3.0, hw * 0.28, 10, 10, 0.4, mats, glows);
  } else if (variant === 'volley') {
    // Wide bolted gantry shoulders carrying asymmetrical missile silos
    box(body, L * 0.38, 4.6, W * 0.54, hl * 0.28, 0, 0, mats.hull);
    missileRack(body, hl * 0.1, 1.8, hw * 0.86, L * 0.38, 4.6, W * 0.44, 2, 3, mats, glows);
    missileRack(body, -hl * 0.16, 1.0, -hw * 0.82, L * 0.32, 3.8, W * 0.38, 2, 2, mats, glows);
  } else if (variant === 'enforcer') {
    // Heavy riveted bulldozer shield barge
    box(body, L * 0.44, 5.2, W * 0.72, hl * 0.28, 0, 0, mats.hull);
    ramBumper(body, hl * 0.66, 0.4, 0, 6.8, W * 0.98, L * 0.22, mats);
    cargoCrate(body, L * 0.42, 4.2, W * 0.32, -hl * 0.14, 1.0, -hw * 0.74, mats);
  }

  // Offset upper deckhouse & braced bridge
  cargoCrate(body, L * 0.38, 2.2, W * 0.44, -hl * 0.36, 3.4, hw * 0.08, mats, true);
  industrialBridge(body, -hl * 0.44, 4.4, hw * 0.12, 0.68, mats, glows, false);
  thrusterCluster(kit, body, mats, -hl * 0.92, 0.2, [-hw * 0.42, -hw * 0.04, hw * 0.38], [1.9, 2.45, 2.0], 5.0);
}

// =========================================================================
// 11–15: DESTROYERS (Split-spine modular gun-barges & heavy industrial rigs)
// =========================================================================

function buildDestroyerBase(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
  variant: 'barrage' | 'hammer' | 'slagger' | 'railgun' | 'blast',
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Heavy stern reactor/engine barge
  box(body, L * 0.42, 6.8, W * 0.78, -hl * 0.48, 0, 0, mats.hullDark);
  // Bow industrial combat module
  box(body, L * 0.44, 6.2, W * 0.62, hl * 0.38, 0, variant === 'barrage' ? -hw * 0.1 : hw * 0.08, mats.hull);
  // Exposed cross-braced midship truss waist connecting bow & stern modules
  trussBeam(body, -hl * 0.06, 0.6, 0, L * 0.44, 4.8, W * 0.44, 3, mats);
  // External tank farm & conduit pipes along the open waist
  tankPod(body, -hl * 0.06, -0.8, hw * 0.64, L * 0.34, 2.1, mats, 2, 4.2);
  sidePipe(body, -hl * 0.08, 2.2, -hw * 0.58, L * 0.72, 0.85, mats);
  hazardBand(body, L * 0.2, 2.9, W * 0.52, hl * 0.24, 4.1, variant === 'barrage' ? -hw * 0.1 : hw * 0.08, mats, 3);

  if (variant === 'barrage') {
    missileRack(body, hl * 0.18, 1.8, hw * 0.88, L * 0.42, 5.4, W * 0.42, 3, 3, mats, glows);
    missileRack(body, -hl * 0.22, 1.4, -hw * 0.84, L * 0.38, 4.6, W * 0.36, 2, 3, mats, glows);
  } else if (variant === 'hammer') {
    ramBumper(body, hl * 0.78, 0.6, hw * 0.08, 7.6, W * 0.88, L * 0.26, mats);
    furnacePod(body, hl * 0.16, 2.2, -hw * 0.68, L * 0.32, 4.4, W * 0.32, mats, glows);
  } else if (variant === 'slagger') {
    cyl(body, 5.0, 5.6, L * 0.52, 10, hl * 0.62, 1.4, hw * 0.12, mats.hullDark, -Math.PI / 2);
    cyl(body, 6.0, 6.0, L * 0.09, 10, hl * 0.48, 1.4, hw * 0.12, mats.accent, -Math.PI / 2);
    glows.push(cyl(body, 3.5, 3.5, 1.6, 10, hl * 0.88, 1.4, hw * 0.12, mats.energyAccent, -Math.PI / 2));
    furnacePod(body, -hl * 0.06, 2.6, -hw * 0.72, L * 0.36, 5.0, W * 0.36, mats, glows);
  } else if (variant === 'railgun') {
    trussBeam(body, hl * 0.68, 0.8, hw * 0.12, L * 0.56, 3.4, 4.4, 4, mats);
    railBoom(body, hl * 0.9, 1.0, hw * 0.12, L * 0.88, 2.1, 2.0, mats, glows);
    cargoCrate(body, L * 0.28, 4.4, W * 0.34, hl * 0.28, 1.2, -hw * 0.64, mats);
  } else if (variant === 'blast') {
    hazardBand(body, L * 0.54, 6.0, W * 0.26, hl * 0.14, 1.0, hw * 0.82, mats, 4);
    hazardBand(body, L * 0.46, 5.2, W * 0.24, hl * 0.04, 0.8, -hw * 0.78, mats, 3);
    cyl(body, 5.8, 6.6, 3.2, 8, hl * 0.14, 5.2, hw * 0.06, mats.trim);
    craneJib(body, -hl * 0.28, 4.6, hw * 0.46, 12, 12, 0.9, mats, glows);
  }

  industrialBridge(body, -hl * 0.46, 4.8, -hw * 0.08, 0.84, mats, glows, true);
  thrusterCluster(kit, body, mats, -hl * 0.96, 0.4, [-hw * 0.5, -hw * 0.12, hw * 0.24, hw * 0.56], [2.2, 2.9, 2.5, 2.1], 6.0);
}

// =========================================================================
// 16–20: CRUISERS (Welded catamaran barges, furnace rigs & truss gantries)
// =========================================================================

function buildCruiserBase(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
  variant: 'broadside' | 'torpedo' | 'thermal' | 'siege' | 'striker',
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Catamaran / twin-welded ore-barge cruiser backbone (asymmetrical port & starboard lengths)
  box(body, L * 0.9, 7.8, W * 0.36, hl * 0.02, 0, hw * 0.42, mats.hull);
  box(body, L * 0.78, 7.2, W * 0.34, -hl * 0.08, 0, -hw * 0.42, mats.hullDark);
  // Exposed structural cross-truss bridge fusing the twin barges
  trussBeam(body, hl * 0.08, 0.8, 0, L * 0.64, 5.4, W * 0.36, 4, mats);
  // Upper stepped industrial cargo deck
  cargoCrate(body, L * 0.54, 3.2, W * 0.52, -hl * 0.14, 4.8, hw * 0.06, mats);
  tankPod(body, -hl * 0.18, -1.2, hw * 0.82, L * 0.44, 2.3, mats, 2, 4.8);
  sidePipe(body, 0, 2.8, -hw * 0.78, L * 0.74, 0.95, mats);
  kit.addBroadsideCasemates(body, -hl * 0.48, hl * 0.38, 1.0, hw * 0.88, 4, 0.95);

  if (variant === 'broadside') {
    ramBumper(body, hl * 0.82, 0.4, hw * 0.06, 8.2, W * 0.84, L * 0.18, mats);
    hazardBand(body, L * 0.58, 5.8, W * 0.24, 0, 1.0, hw * 0.86, mats, 4);
  } else if (variant === 'torpedo') {
    box(body, L * 0.38, 6.2, W * 0.26, hl * 0.76, 0.6, hw * 0.36, mats.hullDark);
    box(body, L * 0.32, 5.6, W * 0.24, hl * 0.7, 0.6, -hw * 0.38, mats.hullDark);
    missileRack(body, -hl * 0.06, 2.0, hw * 0.94, L * 0.44, 5.6, W * 0.36, 3, 3, mats, glows);
    missileRack(body, -hl * 0.14, 1.6, -hw * 0.9, L * 0.36, 4.8, W * 0.32, 2, 3, mats, glows);
  } else if (variant === 'thermal') {
    furnacePod(body, hl * 0.22, 2.2, hw * 0.76, L * 0.44, 6.0, W * 0.34, mats, glows);
    furnacePod(body, -hl * 0.04, 2.0, -hw * 0.72, L * 0.38, 5.4, W * 0.32, mats, glows);
    railBoom(body, hl * 0.74, 1.2, 0, L * 0.54, 2.2, 1.85, mats, glows);
  } else if (variant === 'siege') {
    ramBumper(body, hl * 0.68, 0.8, 0, 8.2, W * 0.96, L * 0.22, mats);
    box(body, L * 0.38, 3.8, W * 0.68, hl * 0.22, 5.8, 0, mats.hullDark);
    cyl(body, 4.8, 5.6, 3.2, 8, hl * 0.24, 7.8, 0, mats.trim);
    craneJib(body, -hl * 0.36, 5.8, hw * 0.42, 14, 14, 0.5, mats, glows);
  } else if (variant === 'striker') {
    railBoom(body, hl * 0.86, 0.8, hw * 0.36, L * 0.76, 1.6, 1.85, mats, glows);
    railBoom(body, hl * 0.74, 0.8, -hw * 0.38, L * 0.64, 1.5, 1.65, mats, glows);
  }

  industrialBridge(body, -hl * 0.44, 5.6, -hw * 0.14, 0.98, mats, glows, true);
  thrusterCluster(kit, body, mats, -hl * 0.96, 0.6, [-hw * 0.54, -hw * 0.16, hw * 0.22, hw * 0.58], [2.6, 3.2, 2.9, 2.5], 6.8);
}

// =========================================================================
// 21–26: BATTLECRUISERS (Mobile heavy-industry factory warships)
// =========================================================================

function buildBattlecruiserBase(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
  variant: 'canoneer' | 'furnace' | 'sniper' | 'blaster' | 'launcher' | 'foundry',
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Heavy asymmetrical triple-section industrial hull (stern foundry, truss waist, bow weapon barge)
  box(body, L * 0.42, 10.4, W * 0.88, -hl * 0.48, 0, 0, mats.hullDark);
  box(body, L * 0.46, 9.6, W * 0.72, hl * 0.38, 0, hw * 0.06, mats.hull);
  trussBeam(body, -hl * 0.06, 1.2, hw * 0.14, L * 0.46, 7.6, W * 0.48, 4, mats);
  // Bolted upper decks & industrial tanks
  cargoCrate(body, L * 0.56, 3.8, W * 0.54, -hl * 0.14, 6.4, hw * 0.04, mats);
  tankPod(body, -hl * 0.06, -1.8, -hw * 0.78, L * 0.48, 2.8, mats, 2, 5.8);
  sidePipe(body, 0, 3.6, hw * 0.84, L * 0.78, 1.15, mats);
  hazardBand(body, L * 0.18, 4.2, W * 0.62, hl * 0.24, 6.5, hw * 0.06, mats, 3);
  kit.addVentralKeel(body, L * 0.78, 6.4, W * 0.42, -hl * 0.06, -5.2);
  kit.addBroadsideCasemates(body, -hl * 0.56, hl * 0.42, 1.4, hw * 0.94, 5, 1.05);

  if (variant === 'canoneer') {
    railBoom(body, hl * 0.64, 2.2, hw * 0.3, L * 0.62, 2.2, 2.2, mats, glows);
    railBoom(body, hl * 0.56, 2.2, -hw * 0.28, L * 0.54, 2.0, 2.0, mats, glows);
  } else if (variant === 'furnace') {
    furnacePod(body, hl * 0.18, 2.2, hw * 0.78, L * 0.56, 8.0, W * 0.36, mats, glows);
    furnacePod(body, hl * 0.06, 2.0, -hw * 0.74, L * 0.48, 7.2, W * 0.34, mats, glows);
    cyl(body, 6.2, 7.4, L * 0.3, 10, hl * 0.78, 1.6, hw * 0.06, mats.hullDark, -Math.PI / 2);
    glows.push(cyl(body, 4.2, 4.2, 1.8, 10, hl * 0.94, 1.6, hw * 0.06, mats.energyAccent, -Math.PI / 2));
  } else if (variant === 'sniper') {
    trussBeam(body, hl * 0.72, 1.4, hw * 0.08, L * 0.62, 4.6, 5.4, 4, mats);
    railBoom(body, hl * 0.96, 1.6, hw * 0.08, L * 1.02, 2.5, 2.6, mats, glows);
    kit.addRadarDish(body, hl * 0.14, 9.0, -hw * 0.28, 1.3);
  } else if (variant === 'blaster') {
    ramBumper(body, hl * 0.78, 0.8, hw * 0.34, 8.6, W * 0.3, L * 0.22, mats);
    ramBumper(body, hl * 0.74, 0.8, -hw * 0.32, 8.6, W * 0.3, L * 0.22, mats);
    cyl(body, 7.6, 8.8, 4.8, 8, hl * 0.2, 8.6, 0, mats.trim);
  } else if (variant === 'launcher') {
    missileRack(body, hl * 0.02, 2.8, hw * 0.94, L * 0.56, 7.8, W * 0.42, 3, 4, mats, glows);
    missileRack(body, -hl * 0.1, 2.2, -hw * 0.9, L * 0.46, 6.6, W * 0.38, 3, 3, mats, glows);
  } else if (variant === 'foundry') {
    for (const sx of [-hl * 0.36, -hl * 0.14]) {
      smelterStack(body, sx, 7.6, hw * 0.38, 2.3, 12.0, mats, glows);
      smelterStack(body, sx, 7.6, -hw * 0.34, 2.0, 10.2, mats, glows);
    }
    furnacePod(body, hl * 0.26, 2.2, hw * 0.76, L * 0.4, 6.8, W * 0.34, mats, glows);
    craneJib(body, hl * 0.16, 7.2, -hw * 0.38, 18, 20, 2.2, mats, glows);
  }

  industrialBridge(body, -hl * 0.46, 7.6, -hw * 0.14, 1.24, mats, glows, true);
  thrusterCluster(kit, body, mats, -hl * 0.96, 0.8, [-hw * 0.58, -hw * 0.24, hw * 0.14, hw * 0.52], [3.2, 3.8, 3.4, 3.0], 8.2);
}

// =========================================================================
// 27–30: DREADNOUGHTS & SOLE CARRIER (CAR-28 'FORGE')
// =========================================================================

function buildDreadnoughtSwarm(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Twin colossal missile barges bridged by exposed steel cross-trusses
  box(body, L * 0.92, 12.2, W * 0.38, hl * 0.02, 0, hw * 0.44, mats.hull);
  box(body, L * 0.86, 11.4, W * 0.36, -hl * 0.04, 0, -hw * 0.44, mats.hullDark);
  trussBeam(body, hl * 0.04, 1.8, 0, L * 0.76, 8.2, W * 0.36, 5, mats);
  cargoCrate(body, L * 0.62, 4.4, W * 0.58, -hl * 0.1, 7.4, 0, mats);
  hazardBand(body, L * 0.2, 4.8, W * 0.64, hl * 0.22, 7.6, 0, mats, 3);
  ramBumper(body, hl * 0.86, 0.8, hw * 0.4, 10.0, W * 0.3, L * 0.2, mats);
  ramBumper(body, hl * 0.78, 0.8, -hw * 0.4, 9.4, W * 0.28, L * 0.18, mats);
  missileRack(body, hl * 0.08, 2.8, hw * 0.96, L * 0.58, 8.8, W * 0.38, 3, 4, mats, glows);
  missileRack(body, -hl * 0.04, 2.6, -hw * 0.94, L * 0.54, 8.4, W * 0.36, 3, 4, mats, glows);
  tankPod(body, -hl * 0.42, -2.0, hw * 0.88, L * 0.32, 3.0, mats, 2, 6.0);
  kit.addVentralKeel(body, L * 0.82, 7.6, W * 0.46, -hl * 0.04, -6.2);
  industrialBridge(body, -hl * 0.48, 8.8, -hw * 0.1, 1.44, mats, glows, true);
  thrusterCluster(kit, body, mats, -hl * 0.98, 1.0, [-hw * 0.62, -hw * 0.3, 0, hw * 0.32, hw * 0.6], [3.5, 4.2, 4.4, 4.0, 3.3], 9.4);
}

/** SOLE TRUE FLEET CARRIER: CAR-28 'FORGE' — Flat industrial flight deck on girder pilings + cranes & gantry island. */
function buildForgeCarrier(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Heavy asymmetrical under-hull scrap-foundry barge
  hullPoly(
    body,
    kit,
    [
      [hl * 0.94, hw * 0.58],
      [hl * 0.56, hw * 0.86],
      [-hl * 0.9, hw * 0.82],
      [-hl * 0.96, -hw * 0.66],
      [-hl * 0.16, -hw * 0.94],
      [hl * 0.78, -hw * 0.78],
    ],
    10.8,
    1.2,
    -1.6,
    mats.hullDark,
  );
  // Exposed truss pilings supporting the overhanging flight deck
  trussBeam(body, hl * 0.06, 3.4, hw * 0.62, L * 0.74, 3.4, 5.2, 6, mats);
  trussBeam(body, hl * 0.02, 3.4, -hw * 0.62, L * 0.74, 3.4, 5.2, 6, mats);

  // Signature huge angled flat industrial flight deck with safety-orange runway stripes
  const deck = box(body, L * 0.96, 2.8, W * 0.8, hl * 0.02, 6.2, -hw * 0.06, mats.hull);
  deck.rotation.y = 0.04;
  box(body, L * 0.88, 0.38, 1.9, hl * 0.04, 7.72, -hw * 0.06, mats.accent);
  box(body, L * 0.84, 0.36, 1.0, hl * 0.04, 7.74, -hw * 0.3, mats.energyAccent);
  // Transverse painted tie-down bars along flight deck
  for (let i = -3; i <= 3; i++) {
    box(body, 2.0, 0.32, W * 0.64, hl * 0.02 + i * L * 0.11, 7.66, -hw * 0.06, mats.hullDark);
  }
  // Glowing molten scrap-printer hangar bay mouth on bow
  const bay = box(body, 4.4, 6.8, W * 0.44, hl * 0.92, 2.0, -hw * 0.1, mats.windowGlow);
  glows.push(bay);
  tankPod(body, -hl * 0.16, -2.0, -hw * 0.88, L * 0.44, 2.8, mats, 2, 5.6);

  // Towering starboard industrial island superstructure + twin foundry smokestacks + cranes
  box(body, L * 0.36, 10.2, W * 0.24, -hl * 0.22, 11.4, hw * 0.64, mats.hullDark);
  hazardBand(body, L * 0.18, 4.4, W * 0.26, -hl * 0.12, 14.0, hw * 0.64, mats, 2);
  const islandVisor = box(body, 2.4, 1.8, W * 0.2, -hl * 0.02, 15.2, hw * 0.64, mats.windowGlow);
  glows.push(islandVisor);
  smelterStack(body, -hl * 0.42, 16.0, hw * 0.64, 2.7, 13.0, mats, glows);
  smelterStack(body, -hl * 0.54, 16.0, hw * 0.64, 2.2, 10.5, mats, glows);
  craneJib(body, hl * 0.34, 7.4, hw * 0.56, 18, 22, -2.4, mats, glows);
  craneJib(body, -hl * 0.3, 7.4, -hw * 0.66, 14, 18, 0.8, mats, glows);

  // Port catapult gantry rail
  box(body, L * 0.56, 2.2, 3.2, hl * 0.22, 8.2, -hw * 0.7, mats.accent);
  kit.addVentralKeel(body, L * 0.82, 6.8, W * 0.48, -hl * 0.04, -6.4);
  thrusterCluster(kit, body, mats, -hl * 0.96, -0.4, [-hw * 0.52, -hw * 0.18, hw * 0.2, hw * 0.54], [3.6, 4.2, 4.2, 3.4], 9.4);
}

function buildDreadnoughtColossus(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Triple-barge welded industrial dreadnought
  box(body, L * 0.44, 13.8, W * 0.94, -hl * 0.48, 0, 0, mats.hullDark);
  box(body, L * 0.48, 12.6, W * 0.78, hl * 0.34, 0, hw * 0.06, mats.hull);
  trussBeam(body, -hl * 0.06, 2.2, hw * 0.04, L * 0.48, 9.2, W * 0.58, 4, mats);
  cargoCrate(body, L * 0.64, 4.8, W * 0.6, -hl * 0.12, 8.2, 0, mats);
  hazardBand(body, L * 0.22, 5.2, W * 0.66, hl * 0.26, 8.4, 0, mats, 3);
  furnacePod(body, hl * 0.08, 3.2, hw * 0.9, L * 0.54, 9.2, W * 0.32, mats, glows);
  furnacePod(body, -hl * 0.08, 2.8, -hw * 0.86, L * 0.46, 8.4, W * 0.3, mats, glows);
  railBoom(body, hl * 0.86, 1.8, hw * 0.24, L * 0.72, 2.0, 2.5, mats, glows);
  tankPod(body, -hl * 0.46, -2.0, -hw * 0.92, L * 0.34, 3.2, mats, 2, 6.2);
  craneJib(body, hl * 0.18, 9.0, -hw * 0.44, 18, 22, 1.9, mats, glows);
  kit.addBroadsideCasemates(body, -hl * 0.58, hl * 0.48, 1.6, hw * 0.96, 6, 1.15);
  kit.addVentralKeel(body, L * 0.84, 8.2, W * 0.5, -hl * 0.04, -7.2);
  industrialBridge(body, -hl * 0.46, 9.8, hw * 0.08, 1.56, mats, glows, true);
  thrusterCluster(kit, body, mats, -hl * 0.98, 1.2, [-hw * 0.66, -hw * 0.34, 0, hw * 0.34, hw * 0.66], [3.8, 4.6, 4.8, 4.6, 3.6], 10.4);
}

/** APEX SUPER-DREADNOUGHT: DRN-30 'MONOLITH' — Brutalist orbital smelter citadel with Slag Lance canyon. */
function buildDreadnoughtMonolith(
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  // Twin gigantic asymmetrical jaw hulls enclosing the glowing Slag Lance canyon
  box(body, L * 0.96, 15.6, W * 0.4, hl * 0.02, 0, hw * 0.48, mats.hull);
  box(body, L * 0.9, 14.8, W * 0.38, -hl * 0.04, 0, -hw * 0.46, mats.hullDark);
  // Exposed structural girder canyon framing the spinal Slag Lance
  trussBeam(body, hl * 0.48, 3.4, hw * 0.24, L * 0.58, 7.2, 5.4, 5, mats);
  trussBeam(body, hl * 0.44, 3.4, -hw * 0.24, L * 0.54, 7.2, 5.4, 5, mats);
  const lanceCore = box(body, L * 0.78, 3.8, W * 0.18, hl * 0.58, 2.4, 0, mats.energyAccent);
  glows.push(lanceCore);
  ramBumper(body, hl * 0.88, 1.0, hw * 0.44, 13.0, W * 0.3, L * 0.2, mats);
  ramBumper(body, hl * 0.8, 1.0, -hw * 0.44, 12.2, W * 0.28, L * 0.18, mats);
  // Massive dual-stepped fortress superstructure
  cargoCrate(body, L * 0.74, 5.2, W * 0.66, -hl * 0.12, 9.0, 0, mats);
  box(body, L * 0.52, 4.4, W * 0.48, -hl * 0.22, 13.2, hw * 0.06, mats.hull);
  hazardBand(body, L * 0.24, 5.6, W * 0.7, hl * 0.22, 9.2, 0, mats, 4);
  // Shoulder smelter furnace & massive missile silo wing + external tank farms
  furnacePod(body, -hl * 0.02, 3.8, hw * 0.94, L * 0.58, 10.2, W * 0.34, mats, glows);
  missileRack(body, hl * 0.04, 3.4, -hw * 0.92, L * 0.54, 9.4, W * 0.34, 3, 4, mats, glows);
  tankPod(body, -hl * 0.52, -2.4, hw * 0.96, L * 0.34, 3.4, mats, 2, 6.4);
  sidePipe(body, -hl * 0.1, 6.2, -hw * 0.76, L * 0.8, 1.45, mats);
  // Tall monolithic foundry citadel bridge with 4 towering stacks & gantry cranes
  industrialBridge(body, -hl * 0.42, 14.8, hw * 0.08, 1.88, mats, glows, true);
  smelterStack(body, -hl * 0.58, 14.4, -hw * 0.36, 3.2, 19.0, mats, glows);
  smelterStack(body, -hl * 0.58, 14.4, hw * 0.44, 3.4, 21.0, mats, glows);
  craneJib(body, hl * 0.16, 11.4, -hw * 0.46, 22, 26, 2.3, mats, glows);
  kit.addVentralKeel(body, L * 0.86, 9.4, W * 0.54, -hl * 0.04, -8.2);
  kit.addBroadsideCasemates(body, -hl * 0.6, hl * 0.46, 1.8, hw * 0.98, 7, 1.25);
  thrusterCluster(kit, body, mats, -hl * 0.98, 1.4, [-hw * 0.68, -hw * 0.36, 0, hw * 0.36, hw * 0.68], [4.2, 5.0, 5.4, 5.0, 4.0], 11.8);
}

// =========================================================================
// BUILDER DISPATCH TABLE & EXACT TURRET DECK HEIGHTS
// =========================================================================

export const DRONOS_SHIP_BUILDERS: Record<string, DronosShipBuilderFn> = {
  dronos_base: buildDronosBase,
  defense_station_dronos: buildDefenseStationDronos,
  ftr_01_scythe: buildScythe,
  bmb_02_torrent: buildTorrent,
  crv_03_sentry: buildSentry,
  crv_04_striker: buildStrikerCorvette,
  frg_05_lance: (u, b, m, g, k) => buildFrigateBase(u, b, m, g, k, 'lance'),
  frg_06_gunship: (u, b, m, g, k) => buildFrigateBase(u, b, m, g, k, 'gunship'),
  frg_07_bombard: (u, b, m, g, k) => buildFrigateBase(u, b, m, g, k, 'bombard'),
  frg_08_hunter: (u, b, m, g, k) => buildFrigateBase(u, b, m, g, k, 'hunter'),
  frg_09_volley: (u, b, m, g, k) => buildFrigateBase(u, b, m, g, k, 'volley'),
  frg_10_enforcer: (u, b, m, g, k) => buildFrigateBase(u, b, m, g, k, 'enforcer'),
  dst_11_barrage: (u, b, m, g, k) => buildDestroyerBase(u, b, m, g, k, 'barrage'),
  dst_12_hammer: (u, b, m, g, k) => buildDestroyerBase(u, b, m, g, k, 'hammer'),
  dst_13_slagger: (u, b, m, g, k) => buildDestroyerBase(u, b, m, g, k, 'slagger'),
  dst_14_railgun: (u, b, m, g, k) => buildDestroyerBase(u, b, m, g, k, 'railgun'),
  dst_15_blast: (u, b, m, g, k) => buildDestroyerBase(u, b, m, g, k, 'blast'),
  crs_16_broadside: (u, b, m, g, k) => buildCruiserBase(u, b, m, g, k, 'broadside'),
  crs_17_torpedo: (u, b, m, g, k) => buildCruiserBase(u, b, m, g, k, 'torpedo'),
  crs_18_thermal: (u, b, m, g, k) => buildCruiserBase(u, b, m, g, k, 'thermal'),
  crs_19_siege: (u, b, m, g, k) => buildCruiserBase(u, b, m, g, k, 'siege'),
  crs_20_striker: (u, b, m, g, k) => buildCruiserBase(u, b, m, g, k, 'striker'),
  bcr_21_canoneer: (u, b, m, g, k) => buildBattlecruiserBase(u, b, m, g, k, 'canoneer'),
  bcr_22_furnace: (u, b, m, g, k) => buildBattlecruiserBase(u, b, m, g, k, 'furnace'),
  bcr_23_sniper: (u, b, m, g, k) => buildBattlecruiserBase(u, b, m, g, k, 'sniper'),
  bcr_24_blaster: (u, b, m, g, k) => buildBattlecruiserBase(u, b, m, g, k, 'blaster'),
  bcr_25_launcher: (u, b, m, g, k) => buildBattlecruiserBase(u, b, m, g, k, 'launcher'),
  bcr_26_foundry: (u, b, m, g, k) => buildBattlecruiserBase(u, b, m, g, k, 'foundry'),
  drn_27_swarm: buildDreadnoughtSwarm,
  car_28_forge: buildForgeCarrier,
  drn_29_colossus: buildDreadnoughtColossus,
  drn_30_monolith: buildDreadnoughtMonolith,
};

export function getDronosShipTurretDeckY(unitId: string): number | null {
  if (unitId === 'dronos_base') return 7.6;
  if (unitId === 'defense_station_dronos') return 5.8;
  if (unitId === 'ftr_01_scythe' || unitId === 'bmb_02_torrent') return 1.6;
  if (unitId.startsWith('crv_')) return 2.8;
  if (unitId.startsWith('frg_')) return 3.8;
  if (unitId.startsWith('dst_')) return 4.6;
  if (unitId.startsWith('crs_')) return 5.4;
  if (unitId.startsWith('bcr_')) return 7.4;
  if (unitId === 'drn_27_swarm') return 8.4;
  if (unitId === 'car_28_forge') return 7.6;
  if (unitId === 'drn_29_colossus') return 9.8;
  if (unitId === 'drn_30_monolith') return 11.4;
  return null;
}
