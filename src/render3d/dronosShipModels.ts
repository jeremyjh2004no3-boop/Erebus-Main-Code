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

type DronosEngineRig =
  | 'stacked_quad'
  | 'outboard_booms'
  | 'underslung_pusher'
  | 'dorsal_high_pack'
  | 'asymmetric_offset'
  | 'cruciform_ring'
  | 'split_twin_bay'
  | 'midship_vector';

/**
 * 8 completely distinct industrial engine placements so NO two Dronos classes share
 * the same generic aft horizontal engine row. Every pod is physically braced to the hull.
 */
function mountDronosEngines(
  rig: DronosEngineRig,
  kit: HeroBuilderKit,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  L: number,
  W: number,
  baseR: number,
  baseLen: number,
  baseH: number,
): void {
  const hl = L * 0.5;
  const hw = W * 0.5;

  if (rig === 'stacked_quad') {
    // Tall double-decker vertical thruster stacks flanking the stern corners
    const stackH = baseH * 1.35 + baseR * 1.8;
    for (const s of [-1, 1]) {
      const sz = s * hw * 0.48;
      box(body, baseLen * 0.9, stackH, baseR * 2.4, -hl * 0.88, 0.2, sz, mats.hullDark);
      hazardBand(body, baseLen * 0.34, stackH * 0.9, baseR * 2.55, -hl * 0.82, 0.2, sz, mats, 2);
      kit.addEngine(body, -hl * 0.96, baseR * 1.15, sz, baseR * 0.92, baseLen * 0.95);
      kit.addEngine(body, -hl * 0.96, -baseR * 1.15, sz, baseR * 0.92, baseLen * 0.95);
    }
  } else if (rig === 'outboard_booms') {
    // Heavy truss outrigger engine nacelles slung far outboard mid-aft
    const ex = -hl * 0.52;
    const ez = hw * 1.06 + baseR * 0.6;
    for (const s of [-1, 1]) {
      trussBeam(body, ex + baseLen * 0.1, 0.2, s * hw * 0.82, baseLen * 0.95, baseR * 1.1, hw * 0.52, 2, mats);
      cyl(body, baseR * 1.24, baseR * 1.1, baseLen * 1.9, 8, ex, 0.2, s * ez, mats.hullDark, -Math.PI / 2);
      cyl(body, baseR * 1.34, baseR * 1.34, baseLen * 0.24, 8, ex + baseLen * 0.3, 0.2, s * ez, mats.accent, -Math.PI / 2);
      kit.addEngine(body, ex - baseLen * 0.92, 0.2, s * ez, baseR * 1.08, baseLen * 1.15);
    }
    // Small centerline maneuvering vernier tucked inside stern notch
    kit.addEngine(body, -hl * 0.92, -0.2, 0, baseR * 0.72, baseLen * 0.75);
  } else if (rig === 'underslung_pusher') {
    // Colossal tugboat propulsion barge hanging DEEP BELOW the belly keel
    const podY = -baseH * 0.68 - baseR * 0.95;
    box(body, L * 0.34, Math.abs(podY) + baseR * 0.5, W * 0.62, -hl * 0.68, podY * 0.52, 0, mats.hullDark);
    hazardBand(body, L * 0.14, baseR * 1.5, W * 0.68, -hl * 0.62, podY, 0, mats, 3);
    kit.addEngine(body, -hl * 0.9, podY, -hw * 0.22, baseR * 1.18, baseLen * 1.2);
    kit.addEngine(body, -hl * 0.9, podY, hw * 0.22, baseR * 1.18, baseLen * 1.2);
    // High rear attitude vernier
    kit.addEngine(body, -hl * 0.94, baseH * 0.38, 0, baseR * 0.68, baseLen * 0.72);
  } else if (rig === 'dorsal_high_pack') {
    // Raised high-clearance engine gantry riding ABOVE the stern deck (clear underside!)
    const podY = baseH * 0.72 + baseR * 0.9;
    box(body, L * 0.28, podY + baseR * 0.5, W * 0.58, -hl * 0.72, podY * 0.5, 0, mats.hullDark);
    for (const s of [-1, 1]) {
      box(body, baseLen * 1.35, baseR * 1.9, baseR * 2.1, -hl * 0.78, podY, s * hw * 0.32, mats.trim);
      kit.addEngine(body, -hl * 0.96, podY, s * hw * 0.32, baseR * 1.05, baseLen * 1.12);
    }
    kit.addEngine(body, -hl * 0.94, podY + baseR * 0.55, 0, baseR * 0.86, baseLen * 0.95);
  } else if (rig === 'asymmetric_offset') {
    // Signature scrap-yard asymmetry: huge port main bell + high/low starboard staggered cluster
    cyl(body, baseR * 1.65, baseR * 1.48, baseLen * 1.65, 10, -hl * 0.78, 0.3, hw * 0.42, mats.hullDark, -Math.PI / 2);
    cyl(body, baseR * 1.76, baseR * 1.76, baseLen * 0.22, 10, -hl * 0.68, 0.3, hw * 0.42, mats.accent, -Math.PI / 2);
    kit.addEngine(body, -hl * 0.96, 0.3, hw * 0.42, baseR * 1.42, baseLen * 1.35);

    box(body, baseLen * 1.4, baseH * 0.95 + baseR * 1.6, baseR * 2.2, -hl * 0.8, -0.3, -hw * 0.46, mats.trim);
    kit.addEngine(body, -hl * 0.98, baseR * 0.95, -hw * 0.46, baseR * 0.82, baseLen * 0.9);
    kit.addEngine(body, -hl * 0.84, -baseR * 1.15, -hw * 0.48, baseR * 0.98, baseLen * 1.05);
  } else if (rig === 'cruciform_ring') {
    // Vertical diamond/cross thruster ring (top, bottom, port, starboard) around aft transom
    const ry = baseH * 0.48 + baseR * 0.92;
    const rz = hw * 0.46;
    box(body, baseLen * 0.7, ry * 2.0, baseR * 1.4, -hl * 0.86, 0, 0, mats.hullDark);
    box(body, baseLen * 0.7, baseR * 1.4, rz * 2.0, -hl * 0.86, 0, 0, mats.hullDark);
    kit.addEngine(body, -hl * 0.96, ry, 0, baseR * 0.96, baseLen * 1.05);
    kit.addEngine(body, -hl * 0.96, -ry, 0, baseR * 0.96, baseLen * 1.05);
    kit.addEngine(body, -hl * 0.96, 0, rz, baseR * 0.92, baseLen * 0.96);
    kit.addEngine(body, -hl * 0.96, 0, -rz, baseR * 0.92, baseLen * 0.96);
  } else if (rig === 'split_twin_bay') {
    // Staggered catamaran stern bays at different X depths & elevations
    box(body, baseLen * 1.2, baseR * 2.3, baseR * 2.6, -hl * 0.86, baseR * 0.55, hw * 0.46, mats.hullDark);
    kit.addEngine(body, -hl * 1.0, baseR * 0.55, hw * 0.46, baseR * 1.14, baseLen * 1.15);
    box(body, baseLen * 1.2, baseR * 2.3, baseR * 2.6, -hl * 0.72, -baseR * 0.75, -hw * 0.46, mats.hullDark);
    kit.addEngine(body, -hl * 0.86, -baseR * 0.75, -hw * 0.46, baseR * 1.14, baseLen * 1.15);
    kit.addEngine(body, -hl * 0.92, 0.2, 0, baseR * 0.85, baseLen * 0.9);
  } else {
    // 'midship_vector' — vectored side pods tucked mid-hull on angled struts + compact stern pair
    const mx = -hl * 0.26;
    for (const s of [-1, 1]) {
      const mz = s * (hw * 0.96 + baseR * 0.35);
      box(body, baseLen * 0.9, baseR * 1.0, hw * 0.48, mx, -baseR * 0.35, s * hw * 0.76, mats.trim);
      cyl(body, baseR * 1.05, baseR * 0.95, baseLen * 1.65, 8, mx, -baseR * 0.45, mz, mats.hullDark, -Math.PI / 2);
      kit.addEngine(body, mx - baseLen * 0.8, -baseR * 0.45, mz, baseR * 0.92, baseLen * 1.0);
      kit.addEngine(body, -hl * 0.95, baseR * 0.35, s * hw * 0.28, baseR * 0.78, baseLen * 0.82);
    }
  }
}

/** Deep trapezoidal industrial slag/ore hopper slung cleanly beneath the ship's belly. */
function ventralHopper(
  p: THREE.Object3D,
  x: number,
  yTop: number,
  z: number,
  w: number,
  h: number,
  d: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  box(p, w, h * 0.52, d, x, yTop - h * 0.24, z, m.hullDark);
  box(p, w * 0.76, h * 0.54, d * 0.72, x, yTop - h * 0.72, z, m.trim);
  hazardBand(p, w * 0.44, h * 0.34, d * 1.04, x, yTop - h * 0.32, z, m, 2);
  const grate = box(p, w * 0.6, h * 0.16, d * 0.58, x, yTop - h * 1.02, z, m.energyAccent);
  glows.push(grate);
}

/** Hanging cylindrical industrial reactor bell with orange heat collar below the hull. */
function ventralReactorBell(
  p: THREE.Object3D,
  x: number,
  yTop: number,
  z: number,
  r: number,
  h: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  cyl(p, r * 1.16, r * 0.72, h, 8, x, yTop - h * 0.46, z, m.hullDark);
  cyl(p, r * 1.08, r * 1.08, Math.max(0.5, h * 0.18), 8, x, yTop - h * 0.32, z, m.accent);
  const core = cyl(p, r * 0.86, r * 0.86, Math.max(0.42, h * 0.16), 8, x, yTop - h * 0.68, z, m.energyAccent);
  glows.push(core);
  // Structural tie-ribs around the bell
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    box(p, r * 0.28, h * 0.88, r * 0.28, x + Math.cos(a) * r * 0.92, yTop - h * 0.46, z + Math.sin(a) * r * 0.92, m.trim);
  }
}

/** Twin braced industrial mining-rig landing skids / structural drop-keels under the belly. */
function ventralSkidKeel(
  p: THREE.Object3D,
  x: number,
  yTop: number,
  len: number,
  depth: number,
  span: number,
  m: ConceptMaterialPack,
): void {
  for (const s of [-1, 1]) {
    const sz = s * span * 0.5;
    for (const sx of [-len * 0.32, len * 0.32]) {
      box(p, Math.max(1.2, len * 0.12), depth * 0.88, Math.max(1.1, span * 0.12), x + sx, yTop - depth * 0.42, sz, m.trim);
    }
    box(p, len, Math.max(1.0, depth * 0.28), Math.max(1.6, span * 0.16), x, yTop - depth * 0.86, sz, m.hullDark);
    box(p, len * 0.72, Math.max(0.4, depth * 0.16), Math.max(1.8, span * 0.18), x, yTop - depth * 0.88, sz, m.accent);
  }
  // Cross tie-beam bridging both skids
  box(p, Math.max(1.6, len * 0.18), Math.max(0.9, depth * 0.24), span * 1.05, x, yTop - depth * 0.72, 0, m.trim);
}

/** Tall vertical cylindrical industrial ore / missile silo bank rising sharply upward. */
function verticalSiloBank(
  p: THREE.Object3D,
  x: number,
  yBase: number,
  z: number,
  r: number,
  h: number,
  count: number,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  for (let i = 0; i < count; i++) {
    const ox = x + (count === 1 ? 0 : (i / (count - 1) - 0.5) * r * 2.5 * (count - 1));
    cyl(p, r, r * 1.06, h, 8, ox, yBase + h * 0.34, z, i % 2 === 0 ? m.hullDark : m.hull);
    cyl(p, r * 1.14, r * 1.14, Math.max(0.45, h * 0.12), 8, ox, yBase + h * 0.64, z, m.accent);
    const cap = cyl(p, r * 0.65, r * 0.65, Math.max(0.32, h * 0.1), 8, ox, yBase + h * 0.86, z, m.energyAccent);
    glows.push(cap);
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
  // External ventral fuel cylinder + protruding twin autocannon barrels + vertical tail fin
  tankPod(body, -hl * 0.16, -1.2, -hw * 0.18, L * 0.42, 0.72, mats);
  box(body, L * 0.24, 2.2, 0.55, -hl * 0.32, -1.4, hw * 0.08, mats.accent, 0, 0, 0.32);
  box(body, L * 0.22, 2.4, 0.55, -hl * 0.34, 1.9, -hw * 0.2, mats.trim, 0, 0, 0.36);
  box(body, L * 0.78, 0.65, 0.75, hl * 0.38, 0.1, hw * 0.42, mats.turretMetal);
  box(body, L * 0.62, 0.6, 0.7, hl * 0.3, 0.1, -hw * 0.3, mats.turretMetal);
  // Staggered vertical/outboard shuttle nozzles
  kit.addEngine(body, -hl * 0.72, 0.85, hw * 0.36, 1.15, 3.0);
  kit.addEngine(body, -hl * 0.88, -0.55, -hw * 0.18, 1.25, 3.3);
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
  // Twin-hull industrial ore lifter converted into a heavy torpedo bomber (stepped vertically!)
  box(body, L * 0.82, 2.8, W * 0.34, -hl * 0.04, 0.85, hw * 0.42, mats.hull);
  box(body, L * 0.72, 2.4, W * 0.3, -hl * 0.1, -0.85, -hw * 0.4, mats.hullDark);
  // Exposed girder cross-bridge joining offset-height twin hulls + underslung torpedo cradle
  box(body, L * 0.28, 2.8, W * 0.86, -hl * 0.18, 0.2, 0, mats.trim);
  ventralHopper(body, hl * 0.06, -0.8, 0, L * 0.36, 2.1, W * 0.38, mats, glows);
  hazardBand(body, L * 0.42, 1.7, W * 0.36, hl * 0.04, 2.3, hw * 0.42, mats, 2);
  missileRack(body, hl * 0.24, 0.65, -hw * 0.42, L * 0.46, 2.2, W * 0.36, 2, 2, mats, glows);
  tankPod(body, -hl * 0.28, -1.0, hw * 0.42, L * 0.44, 0.72, mats);
  const visor = box(body, 0.9, 0.8, W * 0.22, hl * 0.46, 2.1, hw * 0.42, mats.windowGlow);
  glows.push(visor);
  // Diagonal stepped triple nozzles matching hull elevation offset
  kit.addEngine(body, -hl * 0.84, 0.85, hw * 0.42, 1.25, 3.5);
  kit.addEngine(body, -hl * 0.78, -0.95, -hw * 0.4, 1.32, 3.6);
  kit.addEngine(body, -hl * 0.66, -1.65, 0, 1.05, 3.1);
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
  // Squat armored industrial tugboat hull with DEEP underslung pusher pod & dorsal radar mast
  box(body, L * 0.84, 4.6, W * 0.72, -hl * 0.06, 0.4, 0, mats.hull);
  ramBumper(body, hl * 0.78, 0.4, 0, 5.2, W * 0.86, L * 0.22, mats);
  ventralSkidKeel(body, -hl * 0.06, -1.6, L * 0.66, 3.8, W * 0.66, mats);
  // Offset radar deckhouse & propellant drums strapped to port flank
  cargoCrate(body, L * 0.48, 2.4, W * 0.48, -hl * 0.18, 3.6, -hw * 0.14, mats);
  tankPod(body, -hl * 0.12, 0.4, hw * 0.66, L * 0.54, 1.4, mats);
  sidePipe(body, -hl * 0.08, 1.4, -hw * 0.58, L * 0.66, 0.55, mats);
  kit.addRadarDish(body, -hl * 0.26, 4.4, hw * 0.24, 0.72);
  smelterStack(body, -hl * 0.62, 2.0, -hw * 0.38, 0.95, 5.6, mats, glows);
  mountDronosEngines('underslung_pusher', kit, body, mats, L, W, 1.65, 4.2, 4.2);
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
  // Split-frame vertical industrial cutter — high dorsal boom & hanging ventral reactor
  box(body, L * 0.88, 4.2, W * 0.56, -hl * 0.04, 0, -hw * 0.06, mats.hull);
  trussBeam(body, hl * 0.22, 0.4, hw * 0.36, L * 0.66, 3.0, 2.6, 3, mats);
  railBoom(body, hl * 0.56, 0.6, hw * 0.36, L * 0.64, 1.0, 1.15, mats, glows);
  ventralReactorBell(body, -hl * 0.1, -1.8, -hw * 0.06, 2.5, 4.6, mats, glows);
  cargoCrate(body, L * 0.42, 2.4, W * 0.4, -hl * 0.14, 3.0, -hw * 0.14, mats);
  missileRack(body, -hl * 0.24, 1.8, -hw * 0.66, L * 0.3, 3.4, W * 0.38, 2, 2, mats, glows);
  tankPod(body, -hl * 0.36, -0.6, hw * 0.34, L * 0.4, 1.15, mats);
  mountDronosEngines('outboard_booms', kit, body, mats, L, W, 1.45, 4.0, 3.8);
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

  if (variant === 'lance') {
    // Needle-arrow railgun hauler with open twin-rail tuning fork & swept rear fins
    hullPoly(body, kit, [
      [hl * 0.94, 0],
      [hl * 0.72, hw * 0.36],
      [-hl * 0.22, hw * 0.36],
      [-hl * 0.62, hw * 0.88],
      [-hl * 0.90, hw * 0.72],
      [-hl * 0.74, 0],
      [-hl * 0.90, -hw * 0.72],
      [-hl * 0.62, -hw * 0.88],
      [-hl * 0.22, -hw * 0.36],
      [hl * 0.72, -hw * 0.36],
    ], 4.8, 0.55, 0, mats.hull);
    trussBeam(body, hl * 0.48, 0.4, hw * 0.24, L * 0.46, 3.0, 2.4, 3, mats);
    trussBeam(body, hl * 0.48, 0.4, -hw * 0.24, L * 0.46, 3.0, 2.4, 3, mats);
    railBoom(body, hl * 0.78, 0.9, 0, L * 0.82, 1.4, 1.5, mats, glows);
    hazardBand(body, L * 0.16, 5.2, W * 0.38, -hl * 0.12, 0.2, 0, mats, 2);
    ventralSkidKeel(body, -hl * 0.1, -2.0, L * 0.62, 4.8, W * 0.54, mats);
    verticalSiloBank(body, -hl * 0.56, 2.2, hw * 0.32, 1.45, 6.4, 2, mats, glows);
    mountDronosEngines('outboard_booms', kit, body, mats, L, W, 1.75, 4.6, 4.6);
  } else if (variant === 'gunship') {
    // Wide asymmetric hexagonal ore-barge wedge with protruding port casemate bulge
    hullPoly(body, kit, [
      [hl * 0.92, hw * 0.16],
      [hl * 0.66, hw * 0.78],
      [-hl * 0.18, hw * 0.94],
      [-hl * 0.84, hw * 0.62],
      [-hl * 0.88, -hw * 0.52],
      [-hl * 0.10, -hw * 0.74],
      [hl * 0.68, -hw * 0.66],
    ], 5.2, 0.6, 0, mats.hull);
    hullPoly(body, kit, [
      [hl * 0.62, hw * 0.24],
      [hl * 0.10, hw * 0.74],
      [-hl * 0.52, hw * 0.56],
      [-hl * 0.58, -hw * 0.44],
      [hl * 0.42, -hw * 0.48],
    ], 2.0, 0.3, 3.0, mats.hullDark);
    cargoCrate(body, L * 0.42, 4.4, W * 0.42, hl * 0.14, 1.0, hw * 0.90, mats);
    hazardBand(body, L * 0.34, 4.8, 3.2, hl * 0.14, 1.2, hw * 1.06, mats, 3);
    railBoom(body, hl * 0.54, 1.0, -hw * 0.38, L * 0.48, 0.95, 1.2, mats, glows);
    tankPod(body, -hl * 0.24, -0.4, -hw * 0.74, L * 0.36, 1.6, mats);
    ventralHopper(body, hl * 0.12, -2.2, 0, L * 0.42, 5.4, W * 0.52, mats, glows);
    mountDronosEngines('stacked_quad', kit, body, mats, L, W, 1.75, 4.8, 5.0);
  } else if (variant === 'bombard') {
    // Squat wide octagonal drum-turret dredge barge cradling a colossal stubby mortar ring
    hullPoly(body, kit, [
      [hl * 0.84, hw * 0.28],
      [hl * 0.38, hw * 0.86],
      [-hl * 0.46, hw * 0.86],
      [-hl * 0.82, hw * 0.42],
      [-hl * 0.82, -hw * 0.42],
      [-hl * 0.46, -hw * 0.86],
      [hl * 0.38, -hw * 0.86],
      [hl * 0.84, -hw * 0.28],
    ], 5.6, 0.65, 0, mats.hullDark);
    // Giant central circular turret drum ring
    cyl(body, W * 0.36, W * 0.42, 3.8, 12, -hl * 0.04, 3.8, 0, mats.hull);
    cyl(body, W * 0.30, W * 0.30, 1.6, 12, -hl * 0.04, 5.9, 0, mats.accent);
    cyl(body, 3.9, 4.6, L * 0.46, 10, hl * 0.54, 2.2, 0, mats.hullDark, -Math.PI / 2);
    cyl(body, 4.8, 4.8, L * 0.09, 10, hl * 0.46, 2.2, 0, mats.accent, -Math.PI / 2);
    glows.push(cyl(body, 2.7, 2.7, 1.4, 10, hl * 0.78, 2.2, 0, mats.energyAccent, -Math.PI / 2));
    ventralReactorBell(body, -hl * 0.08, -2.4, 0, 4.6, 6.8, mats, glows);
    verticalSiloBank(body, -hl * 0.54, 2.4, -hw * 0.32, 1.8, 8.2, 2, mats, glows);
    mountDronosEngines('underslung_pusher', kit, body, mats, L, W, 1.95, 5.2, 5.0);
  } else if (variant === 'hunter') {
    // Unmistakable T-shaped asymmetric recon sensor rig with wide forward radar crossbar
    hullPoly(body, kit, [
      [hl * 0.86, hw * 0.22],
      [hl * 0.54, hw * 0.36],
      [hl * 0.34, hw * 1.18],
      [hl * 0.10, hw * 1.18],
      [hl * 0.08, hw * 0.34],
      [-hl * 0.84, hw * 0.44],
      [-hl * 0.88, -hw * 0.42],
      [hl * 0.08, -hw * 0.34],
      [hl * 0.10, -hw * 1.12],
      [hl * 0.34, -hw * 1.12],
      [hl * 0.54, -hw * 0.36],
      [hl * 0.86, -hw * 0.22],
    ], 4.6, 0.45, 0, mats.hull);
    trussBeam(body, hl * 0.22, 1.2, 0, 6.4, 3.2, W * 1.04, 5, mats);
    hazardBand(body, 6.8, 4.8, W * 0.36, hl * 0.22, 0.6, hw * 0.96, mats, 2);
    hazardBand(body, 6.8, 4.8, W * 0.36, hl * 0.22, 0.6, -hw * 0.92, mats, 2);
    kit.addRadarDish(body, hl * 0.22, 3.2, hw * 0.78, 0.95);
    kit.addRadarDish(body, hl * 0.22, 3.2, -hw * 0.74, 0.82);
    craneJib(body, -hl * 0.38, 2.2, hw * 0.28, 10, 10, 0.4, mats, glows);
    ventralSkidKeel(body, hl * 0.06, -1.8, L * 0.56, 4.8, W * 0.68, mats);
    mountDronosEngines('asymmetric_offset', kit, body, mats, L, W, 1.85, 4.8, 4.8);
  } else if (variant === 'volley') {
    // Swept-forward V-wing rocket gantry flanking a stubby compact center core
    hullPoly(body, kit, [
      [hl * 0.72, 0],
      [hl * 0.36, hw * 0.36],
      [hl * 0.74, hw * 1.02],
      [hl * 0.14, hw * 1.12],
      [-hl * 0.36, hw * 0.82],
      [-hl * 0.82, hw * 0.38],
      [-hl * 0.82, -hw * 0.38],
      [-hl * 0.36, -hw * 0.82],
      [hl * 0.14, -hw * 1.12],
      [hl * 0.74, -hw * 1.02],
      [hl * 0.36, -hw * 0.36],
    ], 4.8, 0.5, 0, mats.hullDark);
    missileRack(body, hl * 0.30, 1.8, hw * 0.84, L * 0.44, 4.8, W * 0.38, 2, 3, mats, glows);
    missileRack(body, hl * 0.20, 1.8, -hw * 0.82, L * 0.42, 4.8, W * 0.38, 2, 3, mats, glows);
    hazardBand(body, L * 0.28, 5.2, W * 0.34, hl * 0.18, 0.4, 0, mats, 2);
    ventralHopper(body, -hl * 0.14, -2.0, 0, L * 0.38, 5.0, W * 0.58, mats, glows);
    verticalSiloBank(body, -hl * 0.54, 2.2, hw * 0.28, 1.8, 7.8, 2, mats, glows);
    mountDronosEngines('cruciform_ring', kit, body, mats, L, W, 1.7, 4.8, 5.2);
  } else {
    // 'enforcer': Dramatic angled wedge icebreaker ram tapering sharply aft
    hullPoly(body, kit, [
      [hl * 0.96, 0],
      [hl * 0.48, hw * 0.88],
      [-hl * 0.12, hw * 0.74],
      [-hl * 0.84, hw * 0.46],
      [-hl * 0.84, -hw * 0.46],
      [-hl * 0.12, -hw * 0.74],
      [hl * 0.48, -hw * 0.88],
    ], 5.8, 0.7, 0, mats.hull);
    // Bold angled V-shaped orange plow cheeks along the wedge nose
    for (const s of [-1, 1]) {
      box(body, L * 0.54, 6.2, 5.0, hl * 0.58, 0.3, s * hw * 0.48, mats.accent, 0, s * 0.52);
      box(body, L * 0.36, 2.8, 3.0, hl * 0.12, 3.2, s * hw * 0.66, mats.hullDark);
    }
    ventralReactorBell(body, hl * 0.16, -2.4, 0, 4.2, 6.8, mats, glows);
    mountDronosEngines('dorsal_high_pack', kit, body, mats, L, W, 1.85, 5.0, 5.0);
  }

  sidePipe(body, -hl * 0.22, 1.4, -hw * 0.42, L * 0.48, 0.58, mats);
  smelterStack(body, -hl * 0.60, 2.0, -hw * 0.32, 1.25, 6.6, mats, glows);
  industrialBridge(body, -hl * 0.40, 3.4, hw * 0.08, 0.68, mats, glows, false);
}

// =========================================================================
// 11–15: DESTROYERS (5 wildly distinct refitted heavy-industry silhouettes!)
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

  if (variant === 'barrage') {
    // Wide OPEN H-FRAME catamaran missile rig — empty center bridged by twin steel trusses!
    for (const s of [-1, 1]) {
      hullPoly(body, kit, [
        [hl * 0.86, s * (hw * 0.40)],
        [hl * 0.72, s * (hw * 0.98)],
        [-hl * 0.82, s * (hw * 0.96)],
        [-hl * 0.90, s * (hw * 0.44)],
        [-hl * 0.20, s * (hw * 0.38)],
      ], 6.4, 0.6, 0, s > 0 ? mats.hull : mats.hullDark);
      missileRack(body, hl * 0.18, 2.0, s * hw * 0.74, L * 0.46, 5.4, W * 0.36, 3, 3, mats, glows);
      hazardBand(body, L * 0.24, 6.6, W * 0.24, hl * 0.64, 0.4, s * hw * 0.70, mats, 2);
    }
    trussBeam(body, hl * 0.14, 0.8, 0, 14.0, 4.6, W * 0.88, 6, mats);
    trussBeam(body, -hl * 0.44, 0.8, 0, 18.0, 5.4, W * 0.92, 6, mats);
    box(body, L * 0.24, 5.2, W * 0.48, -hl * 0.46, 0.8, 0, mats.hullDark);
    ventralHopper(body, -hl * 0.42, -2.6, 0, L * 0.32, 6.4, W * 0.52, mats, glows);
    verticalSiloBank(body, -hl * 0.60, 2.8, hw * 0.58, 2.2, 10.6, 2, mats, glows);
    industrialBridge(body, -hl * 0.46, 3.0, -hw * 0.08, 0.84, mats, glows, true);
    mountDronosEngines('stacked_quad', kit, body, mats, L, W, 2.25, 5.8, 6.2);
  } else if (variant === 'hammer') {
    // Unmistakable T-HEADED PILE-DRIVER anvil bow mounted on a narrow wasp-waist spine!
    hullPoly(body, kit, [
      [hl * 0.88, hw * 1.12],
      [hl * 0.34, hw * 1.08],
      [hl * 0.24, hw * 0.40],
      [-hl * 0.18, hw * 0.38],
      [-hl * 0.38, hw * 0.84],
      [-hl * 0.86, hw * 0.72],
      [-hl * 0.86, -hw * 0.72],
      [-hl * 0.38, -hw * 0.84],
      [-hl * 0.18, -hw * 0.38],
      [hl * 0.24, -hw * 0.40],
      [hl * 0.34, -hw * 1.08],
      [hl * 0.88, -hw * 1.12],
    ], 7.0, 0.7, 0, mats.hull);
    // Orange anvil impact face & reinforced waist furnace pods
    hazardBand(body, 11.0, 7.6, W * 1.12, hl * 0.84, 0.6, 0, mats, 5);
    furnacePod(body, hl * 0.54, 2.6, hw * 0.62, L * 0.24, 4.6, W * 0.32, mats, glows);
    furnacePod(body, hl * 0.54, 2.6, -hw * 0.62, L * 0.24, 4.6, W * 0.32, mats, glows);
    // Armored starboard waist turret sponson keeping (-3.8, 24.6) fully seated
    box(body, 22, 6.2, 22, -hl * 0.05, 0.2, hw * 0.62, mats.hullDark);
    ventralSkidKeel(body, hl * 0.54, -2.8, L * 0.28, 6.6, W * 0.82, mats);
    industrialBridge(body, -hl * 0.48, 3.0, 0, 0.86, mats, glows, true);
    mountDronosEngines('dorsal_high_pack', kit, body, mats, L, W, 2.35, 6.0, 6.4);
  } else if (variant === 'slagger') {
    // Sleek diamond hull cradling a MASSIVE transverse horizontal rotary smelter-kiln drum!
    hullPoly(body, kit, [
      [hl * 0.92, 0],
      [hl * 0.46, hw * 0.64],
      [-hl * 0.14, hw * 0.98],
      [-hl * 0.84, hw * 0.58],
      [-hl * 0.84, -hw * 0.58],
      [-hl * 0.14, -hw * 0.98],
      [hl * 0.46, -hw * 0.64],
    ], 6.4, 0.65, 0, mats.hullDark);
    // Giant horizontal rotating cylindrical kiln drum spanning sideways across midship!
    cyl(body, 8.6, 8.6, W * 0.98, 12, -hl * 0.14, 3.6, 0, mats.hull, 0, Math.PI / 2);
    for (const kz of [-hw * 0.34, 0, hw * 0.34]) {
      cyl(body, 9.2, 9.2, 3.2, 12, -hl * 0.14, 3.6, kz, mats.accent, 0, Math.PI / 2);
    }
    const kilnGlow = cyl(body, 6.2, 6.2, W * 1.04, 10, -hl * 0.14, 3.6, 0, mats.energyAccent, 0, Math.PI / 2);
    glows.push(kilnGlow);
    // Forward heavy slag projector barrel
    cyl(body, 5.2, 6.0, L * 0.44, 10, hl * 0.64, 1.4, 0, mats.hullDark, -Math.PI / 2);
    glows.push(cyl(body, 3.6, 3.6, 1.8, 10, hl * 0.88, 1.4, 0, mats.energyAccent, -Math.PI / 2));
    ventralReactorBell(body, hl * 0.04, -2.8, 0, 5.6, 8.6, mats, glows);
    industrialBridge(body, -hl * 0.56, 3.2, 0, 0.84, mats, glows, true);
    mountDronosEngines('cruciform_ring', kit, body, mats, L, W, 2.2, 5.8, 6.8);
  } else if (variant === 'railgun') {
    // Ultra-long slim asymmetric sniper rifle spine with massive offset counterweight outrigger arm!
    hullPoly(body, kit, [
      [hl * 0.94, -hw * 0.12],
      [hl * 0.52, hw * 0.28],
      [hl * 0.26, hw * 0.32],
      [hl * 0.14, hw * 0.96],
      [-hl * 0.14, hw * 0.98],
      [-hl * 0.22, hw * 0.32],
      [-hl * 0.86, hw * 0.42],
      [-hl * 0.88, -hw * 0.56],
      [-hl * 0.20, -hw * 0.48],
      [hl * 0.52, -hw * 0.38],
    ], 5.8, 0.55, 0, mats.hull);
    trussBeam(body, hl * 0.72, 0.8, -hw * 0.12, L * 0.64, 3.4, 4.4, 5, mats);
    railBoom(body, hl * 0.94, 1.0, -hw * 0.12, L * 0.94, 2.1, 2.0, mats, glows);
    // Giant counterweight fuel & capacitor pod mounted on the starboard outrigger
    tankPod(body, hl * 0.0, 0.6, hw * 0.86, L * 0.36, 3.4, mats, 2, 6.2);
    hazardBand(body, L * 0.22, 6.0, W * 0.34, hl * 0.02, 0.6, hw * 0.80, mats, 3);
    ventralSkidKeel(body, -hl * 0.18, -2.6, L * 0.58, 6.2, W * 0.62, mats);
    verticalSiloBank(body, -hl * 0.60, 2.8, -hw * 0.32, 2.0, 11.4, 2, mats, glows);
    industrialBridge(body, -hl * 0.48, 2.8, -hw * 0.14, 0.84, mats, glows, true);
    mountDronosEngines('midship_vector', kit, body, mats, L, W, 2.15, 5.8, 6.4);
  } else {
    // 'blast': Wide OCTAGONAL floating flak-platform monitor with radial armored sponsons!
    hullPoly(body, kit, [
      [hl * 0.78, hw * 0.34],
      [hl * 0.36, hw * 0.98],
      [-hl * 0.32, hw * 1.02],
      [-hl * 0.76, hw * 0.54],
      [-hl * 0.76, -hw * 0.54],
      [-hl * 0.32, -hw * 1.02],
      [hl * 0.36, -hw * 0.98],
      [hl * 0.78, -hw * 0.34],
    ], 6.8, 0.7, 0, mats.hullDark);
    cyl(body, W * 0.38, W * 0.44, 3.2, 8, hl * 0.02, 4.4, 0, mats.hull);
    cyl(body, W * 0.32, W * 0.32, 1.4, 8, hl * 0.02, 6.4, 0, mats.accent);
    for (const s of [-1, 1]) {
      hazardBand(body, 22, 6.2, 14, 0, 0.6, s * hw * 0.94, mats, 3);
    }
    craneJib(body, -hl * 0.28, 3.2, hw * 0.46, 12, 12, 0.9, mats, glows);
    ventralHopper(body, hl * 0.06, -2.8, 0, L * 0.42, 7.2, W * 0.58, mats, glows);
    industrialBridge(body, -hl * 0.44, 3.2, -hw * 0.08, 0.86, mats, glows, true);
    mountDronosEngines('asymmetric_offset', kit, body, mats, L, W, 2.3, 6.0, 6.6);
  }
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

  if (variant === 'broadside') {
    // Long beveled diamond-bow ironclad broadside dreadnought with stepped gun sponsons
    hullPoly(body, kit, [
      [hl * 0.94, 0],
      [hl * 0.62, hw * 0.72],
      [hl * 0.34, hw * 0.92],
      [-hl * 0.24, hw * 0.96],
      [-hl * 0.76, hw * 0.76],
      [-hl * 0.88, hw * 0.42],
      [-hl * 0.88, -hw * 0.42],
      [-hl * 0.76, -hw * 0.76],
      [-hl * 0.24, -hw * 0.96],
      [hl * 0.34, -hw * 0.92],
      [hl * 0.62, -hw * 0.72],
    ], 8.2, 0.8, 0, mats.hull);
    cargoCrate(body, L * 0.56, 3.2, W * 0.46, -hl * 0.08, 5.2, 0, mats);
    for (const s of [-1, 1]) {
      for (const sx of [-hl * 0.42, 0, hl * 0.34]) {
        box(body, 18, 6.2, 12, sx, 0.6, s * hw * 0.90, mats.hullDark);
      }
      hazardBand(body, L * 0.56, 5.6, 6.2, -hl * 0.04, 1.8, s * hw * 0.96, mats, 5);
    }
    hazardBand(body, L * 0.30, 3.8, W * 0.32, hl * 0.18, 5.0, 0, mats, 3);
    kit.addBroadsideCasemates(body, -hl * 0.48, hl * 0.38, 1.0, hw * 0.94, 4, 0.95);
    ventralHopper(body, 0, -3.6, 0, L * 0.56, 7.8, W * 0.58, mats, glows);
    industrialBridge(body, -hl * 0.42, 5.0, -hw * 0.06, 0.98, mats, glows, true);
    mountDronosEngines('split_twin_bay', kit, body, mats, L, W, 2.6, 6.6, 7.2);
  } else if (variant === 'torpedo') {
    // Swept-back DELTA ARROWHEAD torpedo barge with recessed twin bow launch slots
    hullPoly(body, kit, [
      [hl * 0.92, hw * 0.14],
      [hl * 0.54, hw * 0.56],
      [-hl * 0.14, hw * 1.08],
      [-hl * 0.72, hw * 1.04],
      [-hl * 0.84, hw * 0.48],
      [-hl * 0.64, 0],
      [-hl * 0.84, -hw * 0.48],
      [-hl * 0.72, -hw * 1.04],
      [-hl * 0.14, -hw * 1.08],
      [hl * 0.54, -hw * 0.56],
      [hl * 0.92, -hw * 0.14],
    ], 7.8, 0.75, 0, mats.hullDark);
    missileRack(body, -hl * 0.24, 2.4, hw * 0.82, L * 0.44, 5.6, W * 0.36, 3, 3, mats, glows);
    missileRack(body, -hl * 0.24, 2.4, -hw * 0.82, L * 0.44, 5.6, W * 0.36, 3, 3, mats, glows);
    for (const s of [-1, 1]) {
      box(body, L * 0.34, 4.4, 8.0, hl * 0.64, 0.8, s * hw * 0.32, mats.accent);
    }
    ventralSkidKeel(body, -hl * 0.08, -3.4, L * 0.72, 7.4, W * 0.72, mats);
    verticalSiloBank(body, -hl * 0.52, 3.2, hw * 0.38, 2.5, 12.6, 2, mats, glows);
    industrialBridge(body, -hl * 0.36, 4.6, 0, 0.96, mats, glows, true);
    mountDronosEngines('outboard_booms', kit, body, mats, L, W, 2.5, 6.6, 7.2);
  } else if (variant === 'thermal') {
    // Open U-SHAPED PLASMA FORGE PINCER cradling a giant glowing central furnace sphere!
    for (const s of [-1, 1]) {
      hullPoly(body, kit, [
        [hl * 0.86, s * (hw * 0.24)],
        [hl * 0.80, s * (hw * 0.78)],
        [-hl * 0.12, s * (hw * 0.96)],
        [-hl * 0.82, s * (hw * 0.76)],
        [-hl * 0.88, s * (hw * 0.20)],
        [-hl * 0.28, s * (hw * 0.20)],
        [-hl * 0.16, s * (hw * 0.44)],
        [hl * 0.44, s * (hw * 0.40)],
      ], 7.8, 0.7, 0, s > 0 ? mats.hull : mats.hullDark);
      furnacePod(body, hl * 0.26, 2.2, s * hw * 0.66, L * 0.44, 6.2, W * 0.30, mats, glows);
      // Inner jaw gun-sponson collars keeping forward jaw turrets solidly grounded without closing the U-gap
      box(body, L * 0.16, 6.6, W * 0.26, hl * 0.56, 0.4, s * hw * 0.38, mats.hullDark);
    }
    // Rear tie bridge & central suspended spherical blast furnace core!
    box(body, L * 0.38, 7.8, W * 0.86, -hl * 0.56, 0, 0, mats.hullDark);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(W * 0.24, 1), mats.energyAccent);
    core.position.set(hl * 0.14, 1.8, 0);
    body.add(core);
    glows.push(core);
    cyl(body, W * 0.28, W * 0.28, 3.2, 10, hl * 0.14, 1.8, 0, mats.accent);
    trussBeam(body, hl * 0.14, 1.8, 0, 8.0, 5.2, W * 0.84, 5, mats);
    ventralReactorBell(body, hl * 0.10, -3.4, 0, 6.8, 10.6, mats, glows);
    industrialBridge(body, -hl * 0.56, 4.8, 0, 0.98, mats, glows, true);
    mountDronosEngines('underslung_pusher', kit, body, mats, L, W, 2.65, 6.8, 7.4);
  } else if (variant === 'siege') {
    // Bold CRUCIFORM / CROSS-WING heavy siege crane platform!
    hullPoly(body, kit, [
      [hl * 0.88, hw * 0.34],
      [hl * 0.40, hw * 0.48],
      [hl * 0.26, hw * 1.18],
      [-hl * 0.24, hw * 1.18],
      [-hl * 0.36, hw * 0.54],
      [-hl * 0.84, hw * 0.62],
      [-hl * 0.84, -hw * 0.62],
      [-hl * 0.36, -hw * 0.54],
      [-hl * 0.24, -hw * 1.18],
      [hl * 0.26, -hw * 1.18],
      [hl * 0.40, -hw * 0.48],
      [hl * 0.88, -hw * 0.34],
    ], 8.0, 0.75, 0, mats.hull);
    hazardBand(body, 28, 8.4, W * 0.36, 0, 0.6, hw * 0.96, mats, 3);
    hazardBand(body, 28, 8.4, W * 0.36, 0, 0.6, -hw * 0.96, mats, 3);
    cyl(body, 6.4, 7.4, 4.2, 8, hl * 0.16, 6.0, 0, mats.trim);
    craneJib(body, -hl * 0.04, 4.6, hw * 0.78, 16, 18, -0.7, mats, glows);
    craneJib(body, -hl * 0.04, 4.6, -hw * 0.78, 16, 18, 0.7, mats, glows);
    ventralHopper(body, -hl * 0.10, -3.6, 0, L * 0.48, 8.8, W * 0.64, mats, glows);
    verticalSiloBank(body, -hl * 0.56, 3.2, -hw * 0.34, 2.6, 13.8, 2, mats, glows);
    industrialBridge(body, -hl * 0.44, 4.8, 0, 1.0, mats, glows, true);
    mountDronosEngines('stacked_quad', kit, body, mats, L, W, 2.5, 6.8, 7.8);
  } else {
    // 'striker': Wide swept-forward TWIN-FANG crescent crab-claw assault cruiser!
    hullPoly(body, kit, [
      [hl * 0.44, hw * 0.26],
      [hl * 0.94, hw * 0.72],
      [hl * 0.78, hw * 1.18],
      [-hl * 0.18, hw * 0.94],
      [-hl * 0.84, hw * 0.60],
      [-hl * 0.86, -hw * 0.60],
      [-hl * 0.18, -hw * 0.94],
      [hl * 0.78, -hw * 1.18],
      [hl * 0.94, -hw * 0.72],
      [hl * 0.44, -hw * 0.26],
    ], 7.4, 0.65, 0, mats.hullDark);
    for (const s of [-1, 1]) {
      hazardBand(body, L * 0.30, 7.8, 7.4, hl * 0.42, 0.4, s * hw * 0.94, mats, 3);
      railBoom(body, hl * 0.86, 1.0, s * hw * 0.82, L * 0.56, 1.6, 1.9, mats, glows);
    }
    hazardBand(body, L * 0.26, 7.6, W * 0.40, hl * 0.06, 0.4, 0, mats, 3);
    ventralSkidKeel(body, hl * 0.04, -3.4, L * 0.68, 7.2, W * 0.64, mats);
    industrialBridge(body, -hl * 0.44, 4.6, -hw * 0.10, 0.98, mats, glows, true);
    mountDronosEngines('midship_vector', kit, body, mats, L, W, 2.45, 6.5, 7.2);
  }
}

// =========================================================================
// 21–26: BATTLECRUISERS (6 totally distinct heavy-industry factory rigs!)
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

  if (variant === 'canoneer') {
    // Swept THREE-PRONGED TRIDENT trimaran gunship (extended center lance + wide flared gun pontoons!)
    hullPoly(body, kit, [
      [hl * 1.04, hw * 0.14],
      [hl * 0.64, hw * 0.30],
      [-hl * 0.30, hw * 0.34],
      [-hl * 0.82, hw * 0.76],
      [-hl * 0.86, -hw * 0.76],
      [-hl * 0.30, -hw * 0.34],
      [hl * 0.64, -hw * 0.30],
      [hl * 1.04, -hw * 0.14],
    ], 10.2, 0.9, 0, mats.hullDark);
    box(body, L * 0.48, 4.2, W * 0.18, hl * 0.62, 5.4, 0, mats.accent);
    for (const s of [-1, 1]) {
      hullPoly(body, kit, [
        [hl * 0.74, s * hw * 0.46],
        [hl * 0.56, s * hw * 1.18],
        [-hl * 0.62, s * hw * 1.12],
        [-hl * 0.70, s * hw * 0.46],
      ], 8.6, 0.75, 0, mats.hull);
      trussBeam(body, hl * 0.06, 1.0, s * hw * 0.40, 18, 6.2, W * 0.28, 3, mats);
      railBoom(body, hl * 0.70, 2.2, s * hw * 0.88, L * 0.50, 2.2, 2.2, mats, glows);
    }
    hazardBand(body, L * 0.24, 10.6, W * 0.34, hl * 0.14, 0.4, 0, mats, 3);
    ventralReactorBell(body, hl * 0.04, -4.6, 0, 7.6, 11.4, mats, glows);
    industrialBridge(body, -hl * 0.44, 6.2, 0, 1.24, mats, glows, true);
    mountDronosEngines('cruciform_ring', kit, body, mats, L, W, 3.0, 8.0, 9.2);
  } else if (variant === 'furnace') {
    // Massive HEXAGONAL RING / DONUT smelter-crucible surrounding a central molten pit!
    for (const s of [-1, 1]) {
      hullPoly(body, kit, [
        [hl * 0.88, s * hw * 0.12],
        [hl * 0.52, s * hw * 0.88],
        [-hl * 0.28, s * hw * 1.02],
        [-hl * 0.82, s * hw * 0.62],
        [-hl * 0.86, s * hw * 0.18],
        [-hl * 0.34, s * hw * 0.18],
        [-hl * 0.16, s * hw * 0.52],
        [hl * 0.34, s * hw * 0.50],
        [hl * 0.48, s * hw * 0.18],
      ], 10.4, 0.9, 0, s > 0 ? mats.hull : mats.hullDark);
      furnacePod(body, hl * 0.10, 2.6, s * hw * 0.78, L * 0.48, 8.0, W * 0.30, mats, glows);
    }
    box(body, L * 0.34, 10.4, W * 0.62, hl * 0.64, 0, 0, mats.hullDark);
    box(body, L * 0.32, 10.4, W * 0.76, -hl * 0.58, 0, 0, mats.hullDark);
    // Colossal glowing molten crucible pit glowing inside the donut hole!
    const pit = cyl(body, W * 0.24, W * 0.28, 7.2, 12, hl * 0.08, 1.4, 0, mats.energyAccent);
    glows.push(pit);
    cyl(body, W * 0.30, W * 0.30, 2.6, 12, hl * 0.08, 4.4, 0, mats.accent);
    trussBeam(body, hl * 0.08, 4.6, 0, 8.4, 3.2, W * 0.74, 5, mats);
    cyl(body, 6.2, 7.4, L * 0.26, 10, hl * 0.82, 1.6, 0, mats.hullDark, -Math.PI / 2);
    glows.push(cyl(body, 4.2, 4.2, 1.8, 10, hl * 0.96, 1.6, 0, mats.energyAccent, -Math.PI / 2));
    ventralHopper(body, -hl * 0.04, -4.8, 0, L * 0.52, 10.6, W * 0.62, mats, glows);
    industrialBridge(body, -hl * 0.54, 6.4, 0, 1.24, mats, glows, true);
    mountDronosEngines('asymmetric_offset', kit, body, mats, L, W, 3.15, 8.2, 9.6);
  } else if (variant === 'sniper') {
    // Ultra-long TUNING-FORK rail carrier with sweeping X-tail stabilizer wings!
    hullPoly(body, kit, [
      [hl * 0.90, hw * 0.16],
      [hl * 0.34, hw * 0.30],
      [-hl * 0.16, hw * 0.74],
      [-hl * 0.62, hw * 0.96],
      [-hl * 0.86, hw * 0.66],
      [-hl * 0.68, 0],
      [-hl * 0.86, -hw * 0.66],
      [-hl * 0.62, -hw * 0.96],
      [-hl * 0.16, -hw * 0.74],
      [hl * 0.34, -hw * 0.30],
      [hl * 0.90, -hw * 0.16],
    ], 9.4, 0.8, 0, mats.hull);
    trussBeam(body, hl * 0.74, 1.4, 0, L * 0.68, 4.8, 6.0, 5, mats);
    railBoom(body, hl * 0.98, 1.6, 0, L * 1.06, 2.6, 2.6, mats, glows);
    hazardBand(body, L * 0.24, 9.6, W * 0.34, hl * 0.14, 0.4, 0, mats, 3);
    kit.addRadarDish(body, hl * 0.08, 6.2, -hw * 0.28, 1.35);
    ventralSkidKeel(body, -hl * 0.14, -4.4, L * 0.68, 9.4, W * 0.64, mats);
    verticalSiloBank(body, -hl * 0.62, 4.6, -hw * 0.38, 2.8, 15.2, 2, mats, glows);
    industrialBridge(body, -hl * 0.42, 6.2, 0, 1.2, mats, glows, true);
    mountDronosEngines('outboard_booms', kit, body, mats, L, W, 2.95, 8.0, 9.4);
  } else if (variant === 'blaster') {
    // Thick sloped DIAMOND / ARROWHEAD assault fortress (sharply angled sides, zero flat brick!)
    hullPoly(body, kit, [
      [hl * 0.94, 0],
      [hl * 0.42, hw * 0.78],
      [-hl * 0.06, hw * 1.08],
      [-hl * 0.62, hw * 0.86],
      [-hl * 0.88, hw * 0.42],
      [-hl * 0.88, -hw * 0.42],
      [-hl * 0.62, -hw * 0.86],
      [-hl * 0.06, -hw * 1.08],
      [hl * 0.42, -hw * 0.78],
    ], 10.6, 0.95, 0, mats.hullDark);
    for (const s of [-1, 1]) {
      box(body, L * 0.48, 10.4, 8.6, hl * 0.46, 0.4, s * hw * 0.52, mats.accent, 0, s * 0.54);
      hazardBand(body, L * 0.30, 8.4, 8.4, -hl * 0.32, 0.6, s * hw * 0.88, mats, 3);
    }
    cyl(body, 9.6, 11.4, 5.4, 8, hl * 0.12, 7.2, 0, mats.hullDark);
    cyl(body, 8.2, 8.2, 2.2, 8, hl * 0.12, 10.2, 0, mats.accent);
    ventralHopper(body, hl * 0.08, -4.8, 0, L * 0.48, 11.0, W * 0.64, mats, glows);
    industrialBridge(body, -hl * 0.46, 6.6, 0, 1.26, mats, glows, true);
    mountDronosEngines('stacked_quad', kit, body, mats, L, W, 2.95, 8.0, 9.8);
  } else if (variant === 'launcher') {
    // Swept-back BAT-WING heavy missile arsenal barge!
    hullPoly(body, kit, [
      [hl * 0.86, 0],
      [hl * 0.42, hw * 0.46],
      [hl * 0.22, hw * 1.18],
      [-hl * 0.46, hw * 1.16],
      [-hl * 0.82, hw * 0.54],
      [-hl * 0.66, 0],
      [-hl * 0.82, -hw * 0.54],
      [-hl * 0.46, -hw * 1.16],
      [hl * 0.22, -hw * 1.18],
      [hl * 0.42, -hw * 0.46],
    ], 9.8, 0.85, 0, mats.hull);
    missileRack(body, -hl * 0.08, 3.0, hw * 0.88, L * 0.50, 7.8, W * 0.42, 3, 4, mats, glows);
    missileRack(body, -hl * 0.08, 3.0, -hw * 0.88, L * 0.50, 7.8, W * 0.42, 3, 4, mats, glows);
    hazardBand(body, L * 0.24, 10.2, W * 0.36, hl * 0.28, 0.4, 0, mats, 3);
    ventralSkidKeel(body, -hl * 0.06, -4.6, L * 0.74, 9.2, W * 0.78, mats);
    verticalSiloBank(body, -hl * 0.56, 4.6, hw * 0.36, 3.0, 16.0, 2, mats, glows);
    industrialBridge(body, -hl * 0.38, 6.2, 0, 1.22, mats, glows, true);
    mountDronosEngines('dorsal_high_pack', kit, body, mats, L, W, 3.05, 8.2, 9.6);
  } else {
    // 'foundry': Unmistakable ASYMMETRIC L-SHAPED mobile industrial drydock!
    hullPoly(body, kit, [
      [hl * 0.88, hw * 0.22],
      [hl * 0.74, hw * 0.92],
      [-hl * 0.80, hw * 0.96],
      [-hl * 0.88, -hw * 0.82],
      [-hl * 0.14, -hw * 0.96],
      [hl * 0.42, -hw * 0.72],
      [hl * 0.48, -hw * 0.16],
      [hl * 0.88, -hw * 0.12],
    ], 10.2, 0.85, 0, mats.hullDark);
    for (const sx of [-hl * 0.36, -hl * 0.14]) {
      smelterStack(body, sx, 6.0, hw * 0.48, 2.5, 14.0, mats, glows);
    }
    furnacePod(body, hl * 0.22, 2.4, hw * 0.82, L * 0.46, 7.2, W * 0.32, mats, glows);
    // Giant overhanging drydock gantry boom arm curving out on port flank
    trussBeam(body, hl * 0.18, 2.4, -hw * 0.58, L * 0.62, 5.2, 12, 5, mats);
    craneJib(body, hl * 0.24, 6.2, -hw * 0.46, 20, 26, 1.8, mats, glows);
    ventralReactorBell(body, -hl * 0.14, -4.8, hw * 0.08, 7.8, 12.2, mats, glows);
    industrialBridge(body, -hl * 0.48, 6.4, hw * 0.18, 1.24, mats, glows, true);
    mountDronosEngines('split_twin_bay', kit, body, mats, L, W, 3.1, 8.2, 9.6);
  }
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
  // Massive WIDE SWEPT-WING FLYING-WING MISSILE FORTRESS (far wider wingspan than Monolith!)
  hullPoly(body, kit, [
    [hl * 0.88, 0],
    [hl * 0.56, hw * 0.46],
    [hl * 0.22, hw * 1.18],
    [-hl * 0.44, hw * 1.16],
    [-hl * 0.84, hw * 0.72],
    [-hl * 0.64, 0],
    [-hl * 0.84, -hw * 0.72],
    [-hl * 0.44, -hw * 1.16],
    [hl * 0.22, -hw * 1.18],
    [hl * 0.56, -hw * 0.46],
  ], 12.0, 1.1, 0, mats.hull);
  hullPoly(body, kit, [
    [hl * 0.62, 0],
    [hl * 0.16, hw * 0.86],
    [-hl * 0.48, hw * 0.84],
    [-hl * 0.56, -hw * 0.84],
    [hl * 0.16, -hw * 0.86],
  ], 3.4, 0.5, 6.2, mats.hullDark);
  for (const s of [-1, 1]) {
    missileRack(body, -hl * 0.08, 4.0, s * hw * 0.94, L * 0.56, 8.8, W * 0.38, 3, 4, mats, glows);
    hazardBand(body, L * 0.36, 12.6, 15, hl * 0.38, 0.6, s * hw * 0.68, mats, 4);
  }
  hazardBand(body, L * 0.54, 4.2, W * 0.22, hl * 0.16, 8.2, 0, mats, 5);
  tankPod(body, -hl * 0.52, -2.0, hw * 0.96, L * 0.30, 3.0, mats, 2, 6.0);
  ventralHopper(body, -hl * 0.04, -5.6, 0, L * 0.56, 11.4, W * 0.68, mats, glows);
  verticalSiloBank(body, -hl * 0.54, 6.4, hw * 0.42, 3.2, 17.5, 2, mats, glows);
  industrialBridge(body, -hl * 0.42, 7.8, 0, 1.44, mats, glows, true);
  mountDronosEngines('stacked_quad', kit, body, mats, L, W, 3.45, 9.4, 11.4);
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
  ventralReactorBell(body, hl * 0.04, -5.8, hw * 0.06, 8.4, 13.0, mats, glows);
  ventralSkidKeel(body, -hl * 0.08, -5.8, L * 0.78, 10.6, W * 0.74, mats);
  mountDronosEngines('outboard_booms', kit, body, mats, L, W, 3.5, 9.4, 10.8);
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
  // Monumental CRUCIFORM / DIAMOND heavy citadel titan with flared lateral armor buttresses!
  hullPoly(body, kit, [
    [hl * 0.94, 0],
    [hl * 0.58, hw * 0.48],
    [hl * 0.24, hw * 1.12],
    [-hl * 0.26, hw * 1.06],
    [-hl * 0.56, hw * 0.58],
    [-hl * 0.88, hw * 0.62],
    [-hl * 0.88, -hw * 0.62],
    [-hl * 0.56, -hw * 0.58],
    [-hl * 0.26, -hw * 1.06],
    [hl * 0.24, -hw * 1.12],
    [hl * 0.58, -hw * 0.48],
  ], 13.6, 1.25, 0, mats.hullDark);
  hullPoly(body, kit, [
    [hl * 0.72, 0],
    [hl * 0.34, hw * 0.36],
    [hl * 0.10, hw * 0.86],
    [-hl * 0.22, hw * 0.80],
    [-hl * 0.54, hw * 0.38],
    [-hl * 0.54, -hw * 0.38],
    [-hl * 0.22, -hw * 0.80],
    [hl * 0.10, -hw * 0.86],
    [hl * 0.34, -hw * 0.36],
  ], 4.2, 0.55, 7.2, mats.hull);
  for (const s of [-1, 1]) {
    furnacePod(body, -hl * 0.02, 3.2, s * hw * 0.94, L * 0.36, 9.4, W * 0.32, mats, glows);
    hazardBand(body, 28, 13.8, 14, hl * 0.0, 0.6, s * hw * 1.06, mats, 3);
  }
  railBoom(body, hl * 0.88, 2.2, 0, L * 0.76, 2.2, 2.6, mats, glows);
  tankPod(body, -hl * 0.46, -2.0, -hw * 0.92, L * 0.34, 3.2, mats, 2, 6.2);
  craneJib(body, hl * 0.16, 9.4, -hw * 0.44, 18, 22, 1.9, mats, glows);
  ventralHopper(body, -hl * 0.04, -6.4, 0, L * 0.58, 13.4, W * 0.72, mats, glows);
  verticalSiloBank(body, -hl * 0.58, 6.4, -hw * 0.40, 3.4, 19.0, 2, mats, glows);
  industrialBridge(body, -hl * 0.42, 9.0, 0, 1.56, mats, glows, true);
  mountDronosEngines('outboard_booms', kit, body, mats, L, W, 3.7, 10.2, 12.6);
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
  // Exposed structural girder canyon framing the spinal Slag Lance with molten rib arches
  trussBeam(body, hl * 0.48, 3.4, hw * 0.24, L * 0.58, 7.2, 5.4, 5, mats);
  trussBeam(body, hl * 0.44, 3.4, -hw * 0.24, L * 0.54, 7.2, 5.4, 5, mats);
  const lanceCore = box(body, L * 0.78, 3.8, W * 0.18, hl * 0.58, 2.4, 0, mats.energyAccent);
  glows.push(lanceCore);
  for (const ax of [hl * 0.36, hl * 0.58, hl * 0.78]) {
    box(body, 4.4, 2.6, W * 0.34, ax, 8.8, 0, mats.hullDark);
    const arcGlow = box(body, 1.8, 0.9, W * 0.30, ax, 10.3, 0, mats.energyAccent);
    glows.push(arcGlow);
  }
  ramBumper(body, hl * 0.88, 1.0, hw * 0.44, 13.0, W * 0.3, L * 0.2, mats);
  ramBumper(body, hl * 0.8, 1.0, -hw * 0.44, 12.2, W * 0.28, L * 0.18, mats);
  // Massive dual-stepped fortress superstructure
  cargoCrate(body, L * 0.74, 5.2, W * 0.66, -hl * 0.12, 9.0, 0, mats);
  box(body, L * 0.52, 4.4, W * 0.48, -hl * 0.22, 13.2, hw * 0.06, mats.hull);
  hazardBand(body, L * 0.24, 5.6, W * 0.7, hl * 0.22, 9.2, 0, mats, 4);
  // Glowing internal FOUNDRY SELF-REPAIR CORE drum framed by orange industrial shroud & dark-iron armor ribs
  const repairCore = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.8, 6.2, 10), mats.hullDark);
  repairCore.position.set(hl * 0.04, 14.6, 0);
  body.add(repairCore);
  const repairShroud = new THREE.Mesh(new THREE.TorusGeometry(8.6, 1.15, 8, 12), mats.accent);
  repairShroud.rotation.x = Math.PI / 2;
  repairShroud.position.set(hl * 0.04, 17.4, 0);
  body.add(repairShroud);
  const repairGlow = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 6.8, 12), mats.energyAccent);
  repairGlow.position.set(hl * 0.04, 14.8, 0);
  body.add(repairGlow);
  glows.push(repairGlow);
  // Heavy dark-iron cross-cage cap preventing the core from washing out white from overhead
  const repairCap = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 7.6, 8), mats.turretMetal);
  repairCap.position.set(hl * 0.04, 15.2, 0);
  body.add(repairCap);
  for (let i = 0; i < 4; i++) {
    const rib = box(body, 2.8, 7.8, 20.6, hl * 0.04, 15.4, 0, mats.turretMetal);
    rib.rotation.y = (i * Math.PI) / 4;
  }
  // Twin bolted repair-gantry rails & hazard armor ribs across the mid-deck
  for (const s of [-1, 1] as const) {
    box(body, L * 0.42, 1.8, 2.6, -hl * 0.14, 15.6, s * hw * 0.34, mats.accent);
    box(body, L * 0.38, 2.4, 4.2, -hl * 0.14, 15.2, s * hw * 0.24, mats.hullDark);
  }
  for (const rx of [-hl * 0.28, -hl * 0.10, hl * 0.18]) {
    box(body, 4.2, 2.2, W * 0.48, rx, 15.4, 0, mats.turretMetal);
  }
  // Shoulder smelter furnace & massive missile silo wing + external tank farms + reactive armor slabs
  furnacePod(body, -hl * 0.02, 3.8, hw * 0.94, L * 0.58, 10.2, W * 0.34, mats, glows);
  missileRack(body, hl * 0.04, 3.4, -hw * 0.92, L * 0.54, 9.4, W * 0.34, 3, 4, mats, glows);
  for (const s of [-1, 1] as const) {
    for (const rx of [-hl * 0.56, -hl * 0.14, hl * 0.24, hl * 0.62]) {
      box(body, 11.0, 11.2, 3.4, rx, 1.4, s * hw * 0.72, mats.turretMetal);
    }
  }
  tankPod(body, -hl * 0.52, -2.4, hw * 0.96, L * 0.34, 3.4, mats, 2, 6.4);
  sidePipe(body, -hl * 0.1, 6.2, -hw * 0.76, L * 0.8, 1.45, mats);
  // Tall monolithic foundry citadel bridge with 4 towering stacks & gantry cranes
  industrialBridge(body, -hl * 0.42, 13.6, hw * 0.08, 1.88, mats, glows, true);
  smelterStack(body, -hl * 0.58, 13.2, -hw * 0.36, 3.2, 20.0, mats, glows);
  smelterStack(body, -hl * 0.58, 13.2, hw * 0.44, 3.4, 22.0, mats, glows);
  craneJib(body, hl * 0.16, 10.0, -hw * 0.46, 22, 26, 2.3, mats, glows);
  ventralReactorBell(body, hl * 0.06, -7.2, 0, 10.2, 15.8, mats, glows);
  ventralSkidKeel(body, -hl * 0.06, -7.2, L * 0.82, 12.6, W * 0.8, mats);
  // Heavy bolted ventral cross-girder ribs tying both jaw hulls together & molten slag trench
  const vSlagTrench = box(body, L * 0.72, 2.2, 5.8, hl * 0.28, -8.2, 0, mats.energyAccent);
  glows.push(vSlagTrench);
  for (const gx of [-hl * 0.54, -hl * 0.24, hl * 0.30, hl * 0.62]) {
    box(body, 6.2, 3.6, W * 0.78, gx, -8.4, 0, mats.turretMetal);
    box(body, 2.8, 1.4, W * 0.74, gx, -10.2, 0, mats.accent);
  }
  // Twin flanking ventral armored slag-dump vents & bow skid ram pads + side armor bulkheads
  for (const s of [-1, 1] as const) {
    box(body, 22, 3.0, 10.0, hl * 0.04, -8.6, s * hw * 0.42, mats.hullDark);
    const vDump = box(body, 15, 1.6, 4.4, hl * 0.04, -10.0, s * hw * 0.42, mats.energyAccent);
    glows.push(vDump);
    box(body, 18, 4.0, 11.0, hl * 0.78, -8.2, s * hw * 0.46, mats.accent);
    box(body, 12, 12.0, 3.8, hl * 0.70, 0.2, s * hw * 0.74, mats.hullDark);
    box(body, 10, 11.2, 3.2, -hl * 0.72, 0.2, s * hw * 0.74, mats.accent);
  }
  // Heavy stern armored cowling overhanging cruciform thruster bank
  box(body, 16, 6.8, W * 0.86, -hl * 0.88, 7.6, 0, mats.hullDark);
  mountDronosEngines('cruciform_ring', kit, body, mats, L, W, 4.0, 11.4, 14.4);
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
