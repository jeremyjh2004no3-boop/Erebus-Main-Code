import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ConceptMaterialPack, HeroBuilderKit } from './conceptShipModels';
import { getKuraxMaterials } from './kuraxMaterials';

export type KuraxShipBuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
) => void;

// =============================================================================
// ORGANIC SCULPTING HELPERS (zero rivets, zero boxy girders, pure bio-bone)
// =============================================================================

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Smooth tapered curved bone tube (ribs, mandibles, scythes, tendrils, roots). */
function makeTaperedTube(
  pts: Array<[number, number, number]>,
  rStart: number,
  rEnd: number,
  mat: THREE.Material,
  tubularSegs = 12,
  radialSegs = 6,
): THREE.Mesh {
  const vectors = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vectors);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);

  // Taper radius smoothly along the curve by pushing ring vertices toward center point
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegs + 1;
  const cPt = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const r = rStart + (rEnd - rStart) * t;
    curve.getPointAt(t, cPt);
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(pos, idx).sub(cPt).multiplyScalar(Math.max(0.04, r)).add(cPt);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Mirrored curved tube pair across Z axis (symmetric ribs, jaws, pincers, wings, legs). */
function addSymTube(
  parent: THREE.Object3D,
  pts: Array<[number, number, number]>,
  rStart: number,
  rEnd: number,
  mat: THREE.Material,
  tubularSegs = 12,
  radialSegs = 6,
): void {
  parent.add(makeTaperedTube(pts, rStart, rEnd, mat, tubularSegs, radialSegs));
  const mirror = pts.map(([x, y, z]): [number, number, number] => [x, y, -z]);
  parent.add(makeTaperedTube(mirror, rStart, rEnd, mat, tubularSegs, radialSegs));
}

/** Extruded 2D horizontal Shape (with optional holes for fenestrated wings/webs). */
function makeFlatExtrudeXZ(
  outer: Array<[number, number]>,
  thickness: number,
  bevel = 0.35,
  holes: Array<Array<[number, number]>> = [],
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  outer.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();

  for (const hPts of holes) {
    const hole = new THREE.Path();
    hPts.forEach(([x, z], i) => {
      if (i === 0) hole.moveTo(x, -z);
      else hole.lineTo(x, -z);
    });
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -thickness * 0.5, 0);
  // Normalize world-unit ExtrudeGeometry UVs so bone/chitin/obsidian textures render crisply instead of tiling into flat gray
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (uv) {
    const scale = 1 / 28;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/** Extruded symmetric hull half-profile mirrored across Z. */
function makeSymExtrude(
  halfPts: Array<[number, number]>,
  thickness: number,
  bevel = 0.45,
): THREE.BufferGeometry {
  const full: Array<[number, number]> = [];
  for (const [x, z] of halfPts) full.push([x, z]);
  for (let i = halfPts.length - 1; i >= 0; i--) {
    const [x, z] = halfPts[i];
    if (z > 0.001) full.push([x, -z]);
  }
  return makeFlatExtrudeXZ(full, thickness, bevel);
}

/** Trailing organic wavy tendril. */
function addTendril(
  parent: THREE.Object3D,
  x0: number,
  y0: number,
  z0: number,
  dx: number,
  dy: number,
  dz: number,
  r: number,
  mat: THREE.Material,
  seed: number,
): void {
  const pts: Array<[number, number, number]> = [
    [x0, y0, z0],
    [x0 + dx * 0.35, y0 + dy * 0.3 + Math.sin(seed) * r * 3.5, z0 + dz * 0.35 + Math.cos(seed) * r * 2.5],
    [x0 + dx * 0.72, y0 + dy * 0.72 - Math.cos(seed * 1.7) * r * 4, z0 + dz * 0.7 + Math.sin(seed * 1.3) * r * 3],
    [x0 + dx, y0 + dy, z0 + dz],
  ];
  parent.add(makeTaperedTube(pts, r, r * 0.14, mat, 8, 5));
}

/** Bioluminescent violet exhaust plume (no boxy steel thruster bells!). */
function addVioletExhaust(
  parent: THREE.Object3D,
  x: number,
  y: number,
  zOffsets: number[],
  r: number,
  glows: THREE.Mesh[],
  matOverride?: THREE.Material,
): void {
  const km = getKuraxMaterials();
  const gMat = matOverride ?? km.violetGlow;
  for (const z of zOffsets) {
    // Organic calcified gill-throat instead of metal nozzle bell
    const gill = addMesh(parent, new THREE.TorusGeometry(r * 0.85, r * 0.24, 6, 10), km.darkBone, x + r * 0.18, y, z, 0, Math.PI * 0.5, 0);
    gill.castShadow = false;
    // Tapered glowing plume cone pointing aft (-X)
    const plume = new THREE.Mesh(new THREE.ConeGeometry(r * 0.76, r * 3.2, 8), gMat);
    plume.rotation.z = Math.PI * 0.5;
    plume.position.set(x - r * 1.45, y, z);
    plume.userData.isAfterburner = true;
    parent.add(plume);
    glows.push(plume);
  }
}

/** Connect floating shard or satellite node with a crisp organic/energy tether strand. */
function addTetherStrand(
  parent: THREE.Object3D,
  p1: [number, number, number],
  p2: [number, number, number],
  r: number,
  mat: THREE.Material,
): void {
  const mx = (p1[0] + p2[0]) * 0.5;
  const my = (p1[1] + p2[1]) * 0.5 + r * 2.5;
  const mz = (p1[2] + p2[2]) * 0.5;
  parent.add(makeTaperedTube([p1, [mx, my, mz], p2], r, r * 0.9, mat, 6, 4));
}

/** Single-sided overlapping chitin armor scale ridge along dorsal spine. */
function addDorsalScaleRidge(
  parent: THREE.Object3D,
  xStart: number,
  xEnd: number,
  count: number,
  yBase: number,
  width: number,
  height: number,
  mat: THREE.Material,
): void {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = xStart + (xEnd - xStart) * t;
    const arch = 1 - Math.abs(t - 0.45) * 0.65;
    const w = width * (0.65 + arch * 0.45);
    const h = height * (0.55 + arch * 0.55);
    const scale = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.48, h * 1.5, 5),
      mat,
    );
    scale.position.set(x, yBase + h * 0.36, 0);
    scale.rotation.z = 0.72;
    scale.scale.set(1.25, 1, 0.48);
    scale.castShadow = true;
    parent.add(scale);
  }
}

/** Overlapping arched bone ribs wrapping around an organic body segment. */
function addBoneRibCage(
  parent: THREE.Object3D,
  xStart: number,
  xEnd: number,
  count: number,
  yCenter: number,
  rxAt: (t: number) => number,
  ryAt: (t: number) => number,
  thick: number,
  mat: THREE.Material,
): void {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = xStart + (xEnd - xStart) * t;
    const rz = rxAt(t);
    const ry = ryAt(t);
    addSymTube(
      parent,
      [
        [x - thick * 0.4, yCenter - ry * 0.62, rz * 0.38],
        [x, yCenter, rz],
        [x + thick * 0.3, yCenter + ry * 0.78, rz * 0.66],
        [x - thick * 0.5, yCenter + ry * 1.12, 0],
      ],
      thick * 0.95,
      thick * 0.62,
      mat,
      10,
      5,
    );
  }
}

// =============================================================================
// STRUCTURES & COMMAND SHIP (Sheet 4: image_dd663bf7.png)
// =============================================================================

/** Spore-Bloom Citadel (Sheet 4 row 0 col 0): blooming cupped bone calyx cradling glossy purple spore eggs on gnarled roots. */
function buildKuraxBase(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const R = unit.radius * 0.88;

  // Sculpted obsidian root-crown hub (tucked inside petals so no flat gray disc pokes out!)
  addMesh(body, new THREE.CylinderGeometry(R * 0.78, R * 0.52, 8.2, 16), km.obsidian, 0, -2.0, 0);
  addMesh(body, new THREE.CylinderGeometry(R * 0.68, R * 0.48, 5.2, 14), km.flesh, 0, 3.2, 0);
  // Subtle rounded rim lip of bone cradling the lotus bloom
  addMesh(body, new THREE.TorusGeometry(R * 0.74, 2.2, 7, 16), km.darkBone, 0, 2.4, 0, Math.PI * 0.5, 0, 0);

  // 8 thick scalloped cupped calyx petals (dark bone exterior + rich fleshy mauve-violet interior!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const g = new THREE.Group();
    g.rotation.y = a;
    // Outer bone petal keel curving smoothly outward like a heavy lotus cup
    g.add(
      makeTaperedTube(
        [
          [R * 0.42, -1.0, 0],
          [R * 0.84, 3.6, 0],
          [R * 1.12, 12.2, 0],
          [R * 1.24, 19.6, 0],
        ],
        4.6,
        0.95,
        i % 2 === 0 ? km.bone : km.darkBone,
        10,
        6,
      ),
    );
    // Broad curved flanking petal rims forming thick fleshy lotus walls
    for (const s of [-1, 1]) {
      g.add(
        makeTaperedTube(
          [
            [R * 0.48, 0.2, s * R * 0.16],
            [R * 0.82, 5.0, s * R * 0.34],
            [R * 1.04, 13.0, s * R * 0.28],
            [R * 1.2, 18.8, s * R * 0.08],
          ],
          2.6,
          0.75,
          km.darkBone,
          9,
          5,
        ),
      );
    }
    // Rounded fleshy mauve inner petal cup (replaces bright neon translucent spikes!)
    const innerCup = addMesh(
      g,
      new THREE.SphereGeometry(R * 0.34, 8, 6, 0, Math.PI, 0, Math.PI * 0.72),
      km.flesh,
      R * 0.82,
      8.8,
      0,
      0,
      Math.PI * 0.5,
      -0.42,
      1.15,
      1.28,
      0.42,
    );
    innerCup.castShadow = true;
    body.add(g);
  }

  // Lush mounded cluster of 11 glossy veined purple spore-eggs rising out of the lotus calyx
  const eggSpecs: Array<[number, number, number, number, number]> = [
    [0, 17.5, 0, 1.18, 1.52],
    [13, 12.8, 8, 0.86, 1.32],
    [-12.5, 13.8, 9, 0.82, 1.28],
    [8.5, 12.0, -13, 0.8, 1.25],
    [-11, 13.0, -10.5, 0.84, 1.26],
    [19.5, 9.6, -2.5, 0.66, 1.12],
    [-19.5, 9.6, -2, 0.68, 1.12],
    [0, 10.6, 18.5, 0.7, 1.15],
    [2, 9.8, -19.5, 0.64, 1.1],
    [8, 15.2, 1, 0.56, 1.18],
    [-8, 14.8, -1, 0.54, 1.15],
  ];
  for (const [ex, ey, ez, sr, sy] of eggSpecs) {
    addMesh(body, new THREE.SphereGeometry(R * 0.2 * sr, 10, 8), km.sporeSac, ex, ey, ez, 0, 0, 0, 0.9, sy, 0.9);
  }
  // Delicate bone cradle rib weaving between the lower eggs
  addBoneRibCage(body, 6, -6, 3, 12.5, () => R * 0.48, () => 12.5, 0.85, km.bone);

  // Pulsing underside violet heart + 8 gnarled arched root-legs cradling glowing bulbs
  addMesh(body, new THREE.SphereGeometry(R * 0.34, 10, 8), km.sporeSac, 0, -14, 0, 0, 0, 0, 0.92, 1.22, 0.92);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.18;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    body.add(
      makeTaperedTube(
        [
          [ca * R * 0.5, -3, sa * R * 0.5],
          [ca * R * 0.96, -15, sa * R * 0.96],
          [ca * R * 0.82, -30, sa * R * 0.82],
          [ca * R * 1.04, -45, sa * R * 1.04],
        ],
        4.4,
        1.0,
        km.bone,
        10,
        5,
      ),
    );
    if (i % 2 === 0) {
      addMesh(body, new THREE.SphereGeometry(R * 0.12, 7, 6), km.sporeSac, ca * R * 0.68, -17, sa * R * 0.68, 0, 0, 0, 0.9, 1.25, 0.9);
    }
    addTendril(body, ca * R * 0.32, -8, sa * R * 0.32, ca * 6, -34, sa * 6, 1.4, km.flesh, i * 2.1);
  }
  void glows;
}

/** Carapace Bastion Dome (Sheet 4 row 1 col 3): layered obsidian dome bunker with bone buttress ribs & purple eyes. */
function buildKuraxBastion(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const R = unit.radius * 0.88;

  // Heavy flared bone rim skirt so all 4 defense hardpoints seat flush
  addMesh(body, new THREE.CylinderGeometry(R * 1.02, R * 0.96, 8, 14), km.chitin, 0, 0, 0);
  addMesh(body, new THREE.TorusGeometry(R * 0.95, 2.8, 7, 18), km.bone, 0, 3.2, 0, Math.PI * 0.5, 0, 0);

  // Overlapping armadillo-like obsidian carapace dome tiers
  for (let tier = 0; tier < 3; tier++) {
    const f = tier / 3;
    const rad = R * (0.84 - f * 0.22);
    const dome = addMesh(
      body,
      new THREE.SphereGeometry(rad, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      km.obsidian,
      0,
      4.5 + tier * 4.8,
      0,
      0,
      tier * 0.4,
      0,
      1,
      0.86,
      1,
    );
    dome.castShadow = true;
  }

  // Band of recessed glowing purple eye/weapon apertures around the midsection
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const eye = addMesh(body, new THREE.SphereGeometry(3.2, 7, 6), km.sporeSac, Math.cos(a) * R * 0.86, 5.2, Math.sin(a) * R * 0.86, 0, 0, 0, 1, 0.72, 1);
    glows.push(eye);
  }

  // 4 sweeping heavy arched calcified bone buttresses locking dome to skirt
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    body.add(
      makeTaperedTube(
        [
          [ca * R * 1.06, -4, sa * R * 1.06],
          [ca * R * 0.98, 12, sa * R * 0.98],
          [ca * R * 0.62, 22, sa * R * 0.62],
          [ca * R * 0.16, 26, sa * R * 0.16],
        ],
        3.4,
        1.1,
        km.bone,
        10,
        5,
      ),
    );
  }

  // Ventral purple reactor bulb + hanging sinew tendrils
  const vCore = addMesh(body, new THREE.SphereGeometry(R * 0.24, 8, 8), km.violetGlow, 0, -9, 0);
  glows.push(vCore);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addTendril(body, Math.cos(a) * R * 0.45, -4, Math.sin(a) * R * 0.45, Math.cos(a) * 4, -22, Math.sin(a) * 4, 1.1, km.flesh, i * 1.9);
  }
}

/** Brood-Seer Synapse Ark (Command Ship, Sheet 4 col 2): gothic winged bone spire shrine with violet membrane sails & synapse crystal. */
function buildKuraxCommandShip(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Slender sculpted dark-chitin bone shrine fuselage
  const hull = makeSymExtrude(
    [
      [hl * 1.0, 0],
      [hl * 0.52, hw * 0.28],
      [hl * 0.04, hw * 0.44],
      [-hl * 0.52, hw * 0.38],
      [-hl * 0.92, hw * 0.16],
      [-hl * 0.92, 0],
    ],
    3.6,
    0.55,
  );
  addMesh(body, hull, km.obsidian, 0, 0, 0);

  // Twin tall jagged vertical bone shrine spires crowning the central synapse crystal!
  for (const s of [-1, 1]) {
    body.add(
      makeTaperedTube(
        [
          [hl * 0.14, 1.2, s * hw * 0.14],
          [hl * 0.08, 9.2, s * hw * 0.1],
          [hl * 0.04, 18.2, s * hw * 0.06],
        ],
        1.25,
        0.18,
        km.bone,
        9,
        5,
      ),
    );
  }
  // Pulsing violet Brood-Seer synapse crystal orb caged inside delicate curved bone ribs
  addMesh(body, new THREE.OctahedronGeometry(hw * 0.26, 1), km.sporeSac, hl * 0.08, 6.2, 0, 0, 0, 0, 0.95, 1.38, 0.95);
  addBoneRibCage(body, hl * 0.42, -hl * 0.46, 5, 2.2, (t) => hw * (0.34 + Math.sin(t * Math.PI) * 0.24), (t) => 4.2 + Math.sin(t * Math.PI) * 3.8, 0.78, km.bone);

  // Tall dramatic swept bat-wing bone spars + translucent veined purple membrane sails!
  addSymTube(
    body,
    [
      [hl * 0.42, 1.6, hw * 0.2],
      [hl * 0.06, 5.2, hw * 0.88],
      [-hl * 0.44, 6.2, hw * 1.38],
    ],
    1.25,
    0.26,
    km.bone,
    10,
    5,
  );
  addSymTube(
    body,
    [
      [hl * 0.06, 5.2, hw * 0.88],
      [-hl * 0.36, 1.8, hw * 0.96],
    ],
    0.65,
    0.18,
    km.darkBone,
    7,
    4,
  );
  for (const s of [-1, 1]) {
    const sailGeo = makeFlatExtrudeXZ(
      [
        [hl * 0.4, s * hw * 0.2],
        [hl * 0.06, s * hw * 0.88],
        [-hl * 0.44, s * hw * 1.36],
        [-hl * 0.42, s * hw * 0.78],
        [-hl * 0.62, s * hw * 0.38],
      ],
      0.24,
      0,
    );
    addMesh(body, sailGeo, km.membrane, 0, 2.8, 0, s * -0.18, 0, 0);
    // Hanging violet spore drop-bulbs under the wing arches
    addMesh(body, new THREE.SphereGeometry(hw * 0.1, 7, 6), km.sporeSac, -hl * 0.18, 0.4, s * hw * 0.92, 0, 0, 0, 0.85, 1.35, 0.85);
    addTendril(body, -hl * 0.45, -0.4, s * hw * 0.32, -hl * 0.46, -4.8, s * 2.8, 0.52, km.flesh, s * 2.3);
  }
  addSymTube(
    body,
    [
      [hl * 0.58, 0.6, hw * 0.22],
      [hl * 0.96, 0.9, hw * 0.32],
      [hl * 1.18, 0.2, hw * 0.14],
    ],
    0.85,
    0.18,
    km.bone,
    8,
    5,
  );
  addVioletExhaust(body, -hl * 0.88, 0.6, [-hw * 0.18, 0, hw * 0.18], 1.55, glows);
}

// =============================================================================
// SHEET 1: LIGHT FLEET & HARVESTERS (image_e363df8a.png)
// =============================================================================

/** Vor-Ket — Rift-Interceptor: swept bone-crescent gull wings, twin forward claws, central violet cockpit gem. */
function buildVorKet(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Compact dark basalt core body
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.52, 0],
        [hl * 0.12, hw * 0.34],
        [-hl * 0.52, hw * 0.36],
        [-hl * 0.82, hw * 0.18],
        [-hl * 0.82, 0],
      ],
      1.7,
      0.28,
    ),
    km.chitin,
    0,
    0,
    0,
  );
  // Glossy violet dorsal cockpit gem
  const gem = addMesh(body, new THREE.SphereGeometry(hw * 0.24, 8, 6), km.sporeSac, hl * 0.08, 1.35, 0, 0, 0, 0, 1.75, 0.72, 0.76);
  glows.push(gem);
  // Swept bone crescent gull-wings wrapping forward AND aft
  addSymTube(
    body,
    [
      [hl * 1.04, -0.1, hw * 0.42],
      [hl * 0.45, 0.4, hw * 0.54],
      [-hl * 0.05, 0.6, hw * 0.96],
      [-hl * 0.58, 0.2, hw * 0.82],
      [-hl * 0.15, 0.2, hw * 0.34],
    ],
    0.72,
    0.22,
    km.bone,
    12,
    5,
  );
  // Inner forward curved dagger prongs
  addSymTube(
    body,
    [
      [hl * 0.32, 0.2, hw * 0.18],
      [hl * 0.72, 0.25, hw * 0.22],
      [hl * 1.0, 0.1, hw * 0.08],
    ],
    0.45,
    0.1,
    km.bone,
    8,
    4,
  );
  // Tall swept dorsal bone crest
  body.add(makeTaperedTube([[hl * 0.1, 1.2, 0], [-hl * 0.38, 2.5, 0], [-hl * 0.75, 1.6, 0]], 0.5, 0.12, km.bone, 7, 4));
  addVioletExhaust(body, -hl * 0.78, 0.2, [-hw * 0.2, hw * 0.2], 0.92, glows);
}

/** Gor-Val — Spore-Barge: bulbous curved bone rib-cage egg bomber packed with glowing purple spore sacs. */
function buildGorVal(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Inner plump dark-chitin egg core
  addMesh(body, new THREE.SphereGeometry(hw * 0.72, 10, 8), km.chitin, -hl * 0.05, 0.2, 0, 0, 0, 0, (hl * 0.95) / (hw * 0.72), 0.72, 0.92);
  // Bulging glossy purple spore sacs peeking out between the ribs!
  const sacs: Array<[number, number, number, number]> = [
    [hl * 0.22, 1.1, hw * 0.34, 0.34],
    [hl * 0.22, 1.1, -hw * 0.34, 0.34],
    [-hl * 0.14, 1.5, 0, 0.44],
    [-hl * 0.22, 0.8, hw * 0.42, 0.36],
    [-hl * 0.22, 0.8, -hw * 0.42, 0.36],
    [hl * 0.5, 0.4, 0, 0.28],
  ];
  for (const [sx, sy, sz, sr] of sacs) {
    const s = addMesh(body, new THREE.SphereGeometry(hw * sr, 8, 6), km.sporeSac, sx, sy, sz, 0, 0, 0, 1.12, 0.92, 0.92);
    glows.push(s);
  }
  // Arched white-bone rib cage wrapping around the sacs
  addBoneRibCage(body, hl * 0.68, -hl * 0.62, 5, 0.3, (t) => hw * (0.5 + Math.sin(t * Math.PI) * 0.42), (t) => 1.8 + Math.sin(t * Math.PI) * 2.2, 0.55, km.bone);
  // Jagged forward tooth tips
  addSymTube(body, [[hl * 0.68, 0.1, hw * 0.32], [hl * 1.02, -0.1, hw * 0.14]], 0.48, 0.12, km.darkBone, 5, 4);
  addVioletExhaust(body, -hl * 0.82, 0.2, [0], 1.1, glows);
}

/** Kel-Rak — Grapple-Cutter: stocky beetle carapace with twin curved bone pincer mandibles & dorsal spines. */
function buildKelRakCorv(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Segmented armored beetle hull
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.58, 0],
        [hl * 0.35, hw * 0.72],
        [-hl * 0.15, hw * 0.84],
        [-hl * 0.68, hw * 0.62],
        [-hl * 0.95, hw * 0.24],
        [-hl * 0.95, 0],
      ],
      3.0,
      0.5,
    ),
    km.obsidian,
    0,
    0,
    0,
  );
  // Layered overlapping dorsal chitin crest & spines
  addDorsalScaleRidge(body, hl * 0.34, -hl * 0.72, 5, 1.4, hw * 0.88, 2.2, km.chitin);
  // Massive twin curved bone pincer mandibles!
  addSymTube(
    body,
    [
      [hl * 0.44, 0.2, hw * 0.52],
      [hl * 0.78, 0.35, hw * 0.78],
      [hl * 1.06, 0.1, hw * 0.58],
      [hl * 1.14, -0.2, hw * 0.28],
    ],
    1.12,
    0.22,
    km.bone,
    10,
    5,
  );
  // Inner smaller bone hook teeth
  addSymTube(body, [[hl * 0.52, -0.1, hw * 0.28], [hl * 0.86, -0.2, hw * 0.22]], 0.55, 0.15, km.darkBone, 6, 4);
  // Purple side vents + thin trailing filaments
  for (const s of [-1, 1]) {
    const vent = addMesh(body, new THREE.SphereGeometry(0.95, 6, 6), km.violetGlow, hl * 0.08, 0.6, s * hw * 0.66, 0, 0, 0, 2.2, 0.45, 0.5);
    glows.push(vent);
    addTendril(body, -hl * 0.5, -0.4, s * hw * 0.48, -hl * 0.42, -1.6, s * hw * 0.22, 0.36, km.flesh, s * 1.8);
  }
  addVioletExhaust(body, -hl * 0.9, 0.2, [-hw * 0.24, hw * 0.24], 1.15, glows);
}

/** Thrax — Siphon-Skiff: wide fenestrated horseshoe/manta bone canopy with trailing purple siphon tendrils. */
function buildThrax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Wide curved manta-ray bone canopy with organic fenestrated holes!
  const canopyGeo = makeFlatExtrudeXZ(
    [
      [hl * 0.88, 0],
      [hl * 0.72, hw * 0.52],
      [hl * 0.3, hw * 0.92],
      [-hl * 0.26, hw * 0.98],
      [-hl * 0.76, hw * 0.68],
      [-hl * 0.48, hw * 0.28],
      [-hl * 0.56, 0],
      [-hl * 0.48, -hw * 0.28],
      [-hl * 0.76, -hw * 0.68],
      [-hl * 0.26, -hw * 0.98],
      [hl * 0.3, -hw * 0.92],
      [hl * 0.72, -hw * 0.52],
    ],
    2.2,
    0.4,
    [
      [[hl * 0.45, hw * 0.22], [hl * 0.2, hw * 0.62], [-hl * 0.14, hw * 0.52], [hl * 0.05, hw * 0.2]],
      [[hl * 0.45, -hw * 0.22], [hl * 0.05, -hw * 0.2], [-hl * 0.14, -hw * 0.52], [hl * 0.2, -hw * 0.62]],
    ],
  );
  addMesh(body, canopyGeo, km.bone, 0, 0.8, 0);

  // Translucent dark-violet membrane backing filling the fenestrations
  addMesh(body, makeFlatExtrudeXZ([[hl * 0.6, hw * 0.3], [hl * 0.2, hw * 0.75], [-hl * 0.3, hw * 0.65], [-hl * 0.3, -hw * 0.65], [hl * 0.2, -hw * 0.75], [hl * 0.6, -hw * 0.3]], 0.4, 0), km.membrane, 0, 0.4, 0);

  // Curved radial bone ribs crowning the dome
  for (let i = 0; i < 4; i++) {
    const f = i / 3;
    const zSpan = hw * (0.45 + Math.sin(f * Math.PI * 0.85) * 0.5);
    addSymTube(
      body,
      [
        [hl * (0.55 - f * 0.82), 2.1, 0],
        [hl * (0.42 - f * 0.86), 1.9, zSpan * 0.55],
        [hl * (0.18 - f * 0.92), 0.7, zSpan],
      ],
      0.55,
      0.24,
      km.darkBone,
      7,
      4,
    );
  }
  const core = addMesh(body, new THREE.SphereGeometry(hw * 0.2, 8, 6), km.sporeSac, hl * 0.08, 0.2, 0);
  glows.push(core);
  // Long wavy trailing siphon tendrils hanging under the manta!
  for (let i = -2; i <= 2; i++) {
    addTendril(body, -hl * 0.15, -0.3, i * hw * 0.24, -hl * 0.9, -2.6, i * hw * 0.08, 0.42, km.flesh, i * 1.9 + 2);
  }
  addVioletExhaust(body, -hl * 0.56, 0.4, [0], 1.15, glows);
}

/** Mor-Vec — Breach-Spindle: elongated segmented worm hull with twin sharp dripping bone jaws & violet belly. */
function buildMorVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Segmented tapering chitin spindle body
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = hl * (0.35 - t * 1.18);
    const r = hw * (0.85 - t * 0.52);
    const seg = addMesh(body, new THREE.SphereGeometry(r, 9, 7), i % 2 === 0 ? km.chitin : km.darkBone, x, 0.2 + (1 - t) * 0.4, 0, 0, 0, 0, 1.35, 0.76, 0.96);
    seg.castShadow = true;
    if (i < 4) {
      const belly = addMesh(body, new THREE.SphereGeometry(r * 0.56, 7, 6), km.sporeSac, x, -0.35, 0, 0, 0, 0, 1.1, 0.65, 0.85);
      glows.push(belly);
    }
  }
  // Massive twin sharp forward piercing bone jaws
  addSymTube(
    body,
    [
      [hl * 0.34, 0.3, hw * 0.46],
      [hl * 0.74, 0.15, hw * 0.48],
      [hl * 1.12, -0.2, hw * 0.2],
    ],
    1.0,
    0.16,
    km.bone,
    9,
    5,
  );
  // Glowing violet acid core inside jaws + dripping ichor strands
  const mouth = addMesh(body, new THREE.SphereGeometry(hw * 0.32, 8, 6), km.violetGlow, hl * 0.52, 0.1, 0);
  glows.push(mouth);
  for (const s of [-1, 1]) {
    addTendril(body, hl * 0.62, -0.4, s * hw * 0.24, -1, -2.8, 0, 0.22, km.violetDeep, s * 3.1);
  }
  addVioletExhaust(body, -hl * 0.88, 0.2, [0], 1.1, glows);
}

/** Zan — Tether-Skiff: skeletal dragon/bat wings draped with translucent purple web membrane & hooked skull prow. */
function buildZan(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Slender rib-cage thorax + hooked skull prow
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.86, 0],
        [hl * 0.45, hw * 0.24],
        [-hl * 0.55, hw * 0.22],
        [-hl * 0.88, hw * 0.12],
        [-hl * 0.88, 0],
      ],
      2.2,
      0.35,
    ),
    km.bone,
    0,
    0.4,
    0,
  );
  addBoneRibCage(body, hl * 0.4, -hl * 0.48, 5, 0.6, () => hw * 0.28, () => 1.8, 0.38, km.bone);

  // Articulated bat-wing bone spars + translucent purple web membranes
  addSymTube(
    body,
    [
      [hl * 0.32, 1.0, hw * 0.2],
      [hl * 0.42, 2.2, hw * 0.72],
      [hl * 0.08, 1.2, hw * 1.15],
    ],
    0.72,
    0.22,
    km.bone,
    9,
    4,
  );
  for (const s of [-1, 1]) {
    // Secondary wing fingers
    body.add(makeTaperedTube([[hl * 0.38, 2.0, s * hw * 0.7], [-hl * 0.35, 0.6, s * hw * 0.96]], 0.32, 0.1, km.bone, 7, 4));
    body.add(makeTaperedTube([[hl * 0.12, 1.4, s * hw * 0.42], [-hl * 0.52, 0.2, s * hw * 0.58]], 0.28, 0.1, km.bone, 6, 4));
    const web = makeFlatExtrudeXZ(
      [
        [hl * 0.36, s * hw * 0.22],
        [hl * 0.4, s * hw * 0.72],
        [hl * 0.06, s * hw * 1.12],
        [-hl * 0.36, s * hw * 0.92],
        [-hl * 0.54, s * hw * 0.42],
        [-hl * 0.38, s * hw * 0.2],
      ],
      0.24,
      0,
    );
    addMesh(body, web, km.membrane, 0, 0.6, 0);
    const eye = addMesh(body, new THREE.SphereGeometry(0.65, 6, 6), km.violetGlow, hl * 0.56, 1.1, s * hw * 0.14);
    glows.push(eye);
  }
  addVioletExhaust(body, -hl * 0.85, 0.5, [0], 1.1, glows);
}

/** Chor — Echo-Prow: tuning-fork twin forward bone prongs cradling a large glowing purple eye orb. */
function buildChor(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Solid sculpted bone socket frame aft of the prongs + thin dark-chitin lower bridge cradling the bow turret
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.32, 0],
        [hl * 0.18, hw * 0.62],
        [-hl * 0.36, hw * 0.68],
        [-hl * 0.82, hw * 0.36],
        [-hl * 0.82, 0],
      ],
      2.6,
      0.45,
    ),
    km.bone,
    0,
    0,
    0,
  );
  addMesh(body, makeSymExtrude([[hl * 0.72, 0], [hl * 0.68, hw * 0.32], [hl * 0.22, hw * 0.42], [hl * 0.22, 0]], 1.2, 0.2), km.chitin, 0, -0.5, 0);
  // Twin long straight-tapered tuning-fork bone prongs
  addSymTube(
    body,
    [
      [hl * 0.1, 0.2, hw * 0.48],
      [hl * 0.68, 0.2, hw * 0.36],
      [hl * 1.12, 0.1, hw * 0.16],
    ],
    1.1,
    0.22,
    km.bone,
    8,
    5,
  );
  // Large glowing violet central sensor eye cradled right inside the fork!
  const eye = addMesh(body, new THREE.SphereGeometry(hw * 0.3, 10, 8), km.sporeSac, hl * 0.05, 1.25, 0, 0, 0, 0, 1.32, 0.82, 0.86);
  glows.push(eye);
  const iris = addMesh(body, new THREE.SphereGeometry(hw * 0.16, 8, 6), km.violetGlow, hl * 0.05, 1.85, 0);
  glows.push(iris);
  // Splayed curved purple-tipped rear sensor filaments
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      addTendril(body, -hl * 0.36 - i * 1.6, 0.3, s * hw * (0.48 + i * 0.08), -hl * 0.48, 0.6, s * hw * (0.42 - i * 0.08), 0.32, km.violetDeep, i * 1.5 + s);
    }
  }
  addVioletExhaust(body, -hl * 0.8, 0.2, [0], 1.1, glows);
}

/** Sil — Slag-Skimmer: broad flat dark-obsidian crab/shovel carapace with thick crusher jaws & violet furnace maw. */
function buildSil(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Heavy wide faceted basalt carapace shell
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.46, 0],
        [hl * 0.55, hw * 0.65],
        [hl * 0.1, hw * 0.96],
        [-hl * 0.58, hw * 0.88],
        [-hl * 0.88, hw * 0.42],
        [-hl * 0.88, 0],
      ],
      3.4,
      0.55,
    ),
    km.obsidian,
    0,
    0.2,
    0,
  );
  // Stacked angled basalt armor ridges
  addDorsalScaleRidge(body, hl * 0.18, -hl * 0.62, 4, 1.8, hw * 1.15, 2.2, km.chitin);
  // Heavy thick forward crusher scoops flanking a glowing violet furnace maw!
  addSymTube(
    body,
    [
      [hl * 0.35, 0.1, hw * 0.66],
      [hl * 0.82, -0.1, hw * 0.68],
      [hl * 1.02, -0.2, hw * 0.32],
    ],
    1.55,
    0.58,
    km.obsidian,
    7,
    5,
  );
  const furnace = addMesh(body, new THREE.SphereGeometry(hw * 0.3, 8, 6), km.violetGlow, hl * 0.58, 0.1, 0, 0, 0, 0, 0.85, 0.65, 1.18);
  glows.push(furnace);
  addVioletExhaust(body, -hl * 0.84, 0.4, [-hw * 0.36, hw * 0.36], 1.25, glows);
}

/** Kel — Spore-Gunship: armored turtle-shell bone dorsal plates, twin forward cannons, bulging purple ventral sacs. */
function buildKel(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Heavy basalt-chitin underbody
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.72, 0],
        [hl * 0.48, hw * 0.72],
        [-hl * 0.2, hw * 0.82],
        [-hl * 0.84, hw * 0.5],
        [-hl * 0.84, 0],
      ],
      2.6,
      0.45,
    ),
    km.chitin,
    0,
    0,
    0,
  );
  // Thick pale-bone overlapping turtle carapace armor plates + dorsal spines
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.64, 0],
        [hl * 0.28, hw * 0.68],
        [-hl * 0.4, hw * 0.74],
        [-hl * 0.78, hw * 0.36],
        [-hl * 0.78, 0],
      ],
      1.8,
      0.38,
    ),
    km.bone,
    0,
    1.8,
    0,
  );
  addDorsalScaleRidge(body, hl * 0.34, -hl * 0.58, 4, 2.4, hw * 0.72, 2.2, km.bone);
  // Twin protruding forward bone-ringed gunship cannons
  for (const s of [-1, 1]) {
    addMesh(body, new THREE.CylinderGeometry(0.95, 1.35, hl * 0.55, 8), km.darkBone, hl * 0.86, 0.0, s * hw * 0.36, 0, 0, Math.PI * 0.5);
    const tip = addMesh(body, new THREE.SphereGeometry(0.7, 6, 6), km.violetGlow, hl * 1.12, 0, s * hw * 0.36);
    glows.push(tip);
    // Bulging glossy purple ventral spore sacs slung underneath each flank!
    const sac1 = addMesh(body, new THREE.SphereGeometry(hw * 0.34, 8, 6), km.sporeSac, hl * 0.14, -1.0, s * hw * 0.58, 0, 0, 0, 1.25, 0.85, 0.92);
    const sac2 = addMesh(body, new THREE.SphereGeometry(hw * 0.26, 8, 6), km.sporeSac, -hl * 0.24, -0.9, s * hw * 0.54, 0, 0, 0, 1.15, 0.8, 0.88);
    glows.push(sac1, sac2);
  }
  addVioletExhaust(body, -hl * 0.82, 0.4, [-hw * 0.24, hw * 0.24], 1.15, glows);
}

/** Oss — Graft-Tender: curved white-bone rib-cage pod enveloping a purple organ core + trailing repair tentacles. */
function buildOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Solid base spine plate so turret grounds cleanly
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.68, 0],
        [hl * 0.36, hw * 0.66],
        [-hl * 0.24, hw * 0.68],
        [-hl * 0.62, hw * 0.44],
        [-hl * 0.62, 0],
      ],
      2.2,
      0.35,
    ),
    km.flesh,
    0,
    0,
    0,
  );
  // Pulsing mottled purple organ core visible inside the rib-cage
  const organ = addMesh(body, new THREE.SphereGeometry(hw * 0.62, 10, 8), km.sporeSac, hl * 0.08, 1.0, 0, 0, 0, 0, 1.45, 0.82, 0.84);
  glows.push(organ);
  // Curved white-bone rib cage
  addBoneRibCage(body, hl * 0.64, -hl * 0.48, 6, 0.4, (t) => hw * (0.58 + Math.sin(t * Math.PI) * 0.34), (t) => 2.2 + Math.sin(t * Math.PI) * 2.2, 0.62, km.bone);
  // 8 long wavy bioluminescent repair tentacles streaming aft!
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const z0 = Math.sin(a) * hw * 0.48;
    const y0 = Math.cos(a) * 1.4;
    addTendril(body, -hl * 0.42, y0, z0, -hl * 0.92, y0 * 0.8 - 0.8, z0 * 0.85, 0.46, km.flesh, i * 1.7);
    const bulb = addMesh(body, new THREE.SphereGeometry(0.65, 6, 6), km.violetGlow, -hl * 1.32, y0 * 0.8 - 0.8, z0 * 0.85);
    glows.push(bulb);
  }
  addVioletExhaust(body, -hl * 0.56, 0.2, [0], 1.1, glows);
}

// =============================================================================
// SHEET 2: FRIGATES, DESTROYERS & CRUISERS (image_bcf2d2e6.png)
// =============================================================================

/** Vor-Kath — Spire Frigate: triple-spiked forward bone spear prow, swept jagged dorsal blades, violet slits. */
function buildVorKath(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.72, 0],
        [hl * 0.32, hw * 0.68],
        [-hl * 0.42, hw * 0.84],
        [-hl * 0.94, hw * 0.36],
        [-hl * 0.94, 0],
      ],
      3.8,
      0.55,
    ),
    km.chitin,
    0,
    0,
    0,
  );
  // Triple forward bone spear prow
  body.add(makeTaperedTube([[hl * 0.28, 0.8, 0], [hl * 1.08, 0.2, 0]], 1.45, 0.18, km.bone, 8, 5));
  addSymTube(body, [[hl * 0.18, 0.4, hw * 0.48], [hl * 0.92, 0.1, hw * 0.28]], 1.1, 0.16, km.bone, 7, 5);
  // Tall jagged swept dorsal blade spines
  addDorsalScaleRidge(body, hl * 0.26, -hl * 0.72, 5, 1.9, hw * 0.78, 4.2, km.bone);
  // Glowing nose eye + side slit vents + trailing filaments
  const noseEye = addMesh(body, new THREE.SphereGeometry(hw * 0.18, 8, 6), km.violetGlow, hl * 0.58, 1.2, 0, 0, 0, 0, 1.4, 0.75, 0.85);
  glows.push(noseEye);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const slit = addMesh(body, new THREE.BoxGeometry(3.2, 0.7, 0.8), km.sporeSac, hl * (0.1 - i * 0.32), 1.0, s * hw * 0.72);
      glows.push(slit);
    }
    addTendril(body, -hl * 0.3, -1.0, s * hw * 0.55, -hl * 0.55, -2.5, s * 2.5, 0.45, km.flesh, s * 2.5);
  }
  addVioletExhaust(body, -hl * 0.9, 0.4, [-hw * 0.28, hw * 0.28], 1.5, glows);
}

/** Khor-Vec — Spine Destroyer: long slender serrated needle-vertebra hull with twin fangs & eye pores. */
function buildKhorVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Slender lance-like bone-and-chitin hull
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.85, 0],
        [hl * 0.42, hw * 0.34],
        [-hl * 0.18, hw * 0.68],
        [-hl * 0.68, hw * 0.86],
        [-hl * 0.96, hw * 0.4],
        [-hl * 0.96, 0],
      ],
      3.8,
      0.5,
    ),
    km.chitin,
    0,
    0,
    0,
  );
  // Long sharp twin fang jaws projecting far forward
  addSymTube(body, [[hl * 0.46, 0.2, hw * 0.24], [hl * 1.08, 0.1, hw * 0.09]], 0.95, 0.14, km.bone, 8, 5);
  // Prominent serrated dorsal vertebra spine ridge rising sharply aft
  addDorsalScaleRidge(body, hl * 0.42, -hl * 0.8, 9, 1.8, hw * 0.68, 4.4, km.bone);
  // Rows of glowing purple eye pores along the spine flanks
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const fx = 0.25 - i * 0.26;
      const pore = addMesh(body, new THREE.SphereGeometry(1.1, 7, 6), km.sporeSac, hl * fx, 1.5, s * hw * (0.28 + i * 0.14));
      glows.push(pore);
    }
  }
  addVioletExhaust(body, -hl * 0.92, 0.5, [-hw * 0.24, 0, hw * 0.24], 1.5, glows);
}

/** Zul-Trax — Rift Cruiser: ICONIC open spiked double-ring bone torus cradling a swirling vertical purple gravity vortex! */
function buildZulTrax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Sculpted horseshoe/ring-jaw cruiser body (replaces flat protruding stern pancake!)
  const ringR = hw * 0.76;
  const ringY = 4.2;
  const ringX = hl * 0.28;

  // Muscular curved bone-and-obsidian stern cradle wrapping smoothly behind the ring
  addSymTube(
    body,
    [
      [ringX + 1.2, ringY, hw * 0.68],
      [-hl * 0.14, 3.4, hw * 0.88],
      [-hl * 0.58, 2.2, hw * 0.62],
      [-hl * 0.94, 1.2, hw * 0.18],
    ],
    3.6,
    1.15,
    km.darkBone,
    12,
    6,
  );
  // Narrow recessed organic lower spine connecting stern straight under the ring so all turrets ground flush
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.36, 0],
        [hl * 0.08, hw * 0.52],
        [-hl * 0.42, hw * 0.48],
        [-hl * 0.92, hw * 0.22],
        [-hl * 0.92, 0],
      ],
      2.6,
      0.45,
    ),
    km.chitin,
    0,
    -0.8,
    0,
  );
  // Thick segmented spiked double-ring bone torus cradling the swirling gravity rift!
  addMesh(body, new THREE.TorusGeometry(ringR, 3.1, 10, 28), km.bone, ringX, ringY, 0, 0, Math.PI * 0.5, -0.2);
  addMesh(body, new THREE.TorusGeometry(ringR * 1.1, 1.15, 6, 22), km.darkBone, ringX - 2.2, ringY, 0, 0, Math.PI * 0.5, -0.2);
  // Inner violet plasma lip framing the vortex
  addMesh(body, new THREE.TorusGeometry(ringR * 0.82, 0.72, 6, 24), km.violetDeep, ringX + 0.4, ringY, 0, 0, Math.PI * 0.5, -0.2);
  // Radial bone armor spikes & knuckles studding the outside of the ring
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const sy = ringY + Math.sin(a) * (ringR + 2.8);
    const sz = Math.cos(a) * (ringR + 2.8);
    addMesh(body, new THREE.ConeGeometry(1.35, 5.8, 5), i % 2 === 0 ? km.bone : km.darkBone, ringX - 0.5, sy, sz, Math.PI * 0.5 - a, 0, 0);
  }
  // SWIRLING VIOLET GRAVITY-RIFT VORTEX filling the hollow ring!
  const vortex = addMesh(body, new THREE.CircleGeometry(ringR * 0.82, 32), km.vortex, ringX, ringY, 0, 0, Math.PI * 0.5, -0.2);
  vortex.castShadow = false;
  vortex.userData.isNonDeck = true;

  // Curved jagged forward mandible pincers arcing menacingly out past the vortex rim
  addSymTube(
    body,
    [
      [ringX, ringY + ringR * 0.52, hw * 0.62],
      [ringX + hl * 0.24, ringY + ringR * 0.78, hw * 0.48],
      [ringX + hl * 0.44, ringY + ringR * 0.48, hw * 0.14],
    ],
    1.85,
    0.28,
    km.bone,
    10,
    5,
  );
  addSymTube(
    body,
    [
      [ringX, ringY - ringR * 0.48, hw * 0.62],
      [ringX + hl * 0.26, ringY - ringR * 0.68, hw * 0.44],
      [ringX + hl * 0.46, ringY - ringR * 0.34, hw * 0.18],
    ],
    1.65,
    0.25,
    km.darkBone,
    10,
    5,
  );
  // Ribbed dorsal spine crest tying the ring back into the stern thrusters
  addBoneRibCage(body, -hl * 0.1, -hl * 0.74, 4, 2.0, (t) => hw * (0.58 - t * 0.28), (t) => 5.4 - t * 2.2, 1.35, km.bone);
  addDorsalScaleRidge(body, -hl * 0.2, -hl * 0.84, 5, 2.4, hw * 0.42, 4.2, km.chitin);
  addMesh(body, new THREE.SphereGeometry(hw * 0.18, 8, 6), km.sporeSac, -hl * 0.32, 3.0, 0, 0, 0, 0, 1.35, 0.75, 0.9);
  addVioletExhaust(body, -hl * 0.92, 1.2, [-hw * 0.2, 0, hw * 0.2], 1.75, glows);
}

/** Gor-Eth — Siege Cruiser: chunky dark-obsidian armored kiln hull, gaping skull mortar maw, amber-orange rear vents! */
function buildGorEth(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Heavy ribbed cylindrical armored obsidian kiln body
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.78, 0],
        [hl * 0.62, hw * 0.78],
        [-hl * 0.1, hw * 0.88],
        [-hl * 0.78, hw * 0.78],
        [-hl * 0.96, hw * 0.45],
        [-hl * 0.96, 0],
      ],
      6.4,
      0.85,
    ),
    km.obsidian,
    0,
    0.8,
    0,
  );
  // Overlapping dark-chitin furnace armor plates running along the top
  addDorsalScaleRidge(body, hl * 0.25, -hl * 0.74, 5, 3.6, hw * 1.15, 2.8, km.chitin);
  // Wide gaping skull-bone mortar maw collar on the bow!
  addMesh(body, new THREE.TorusGeometry(hw * 0.5, 2.6, 8, 16), km.bone, hl * 0.76, 1.2, 0, 0, Math.PI * 0.5, 0);
  const mawCore = addMesh(body, new THREE.SphereGeometry(hw * 0.42, 10, 8), km.violetGlow, hl * 0.7, 1.2, 0, 0, 0, 0, 0.68, 0.92, 0.92);
  glows.push(mawCore);
  addSymTube(body, [[hl * 0.56, 2.6, hw * 0.44], [hl * 0.98, 2.4, hw * 0.4]], 1.4, 0.35, km.bone, 6, 5);
  addSymTube(body, [[hl * 0.56, -0.6, hw * 0.44], [hl * 0.98, -1.0, hw * 0.38]], 1.3, 0.35, km.bone, 6, 5);
  // Iconic warm fiery amber-orange rear exhaust vents (per reference card!)
  addVioletExhaust(body, -hl * 0.9, 1.2, [-hw * 0.36, 0, hw * 0.36], 1.85, glows, km.emberGlow);
}

/** Vex — Flak Frigate: broad split-shell clamshell hull with white-bone armor petals revealing purple spore clusters! */
function buildVex(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Dark basalt inner clam body
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.76, 0],
        [hl * 0.45, hw * 0.84],
        [-hl * 0.16, hw * 0.92],
        [-hl * 0.78, hw * 0.64],
        [-hl * 0.88, 0],
      ],
      3.4,
      0.55,
    ),
    km.chitin,
    0,
    0,
    0,
  );
  // Clusters of bright purple spore nodes tucked inside the shell cracks
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const node = addMesh(body, new THREE.SphereGeometry(hw * 0.14, 7, 6), km.sporeSac, Math.cos(a) * hl * 0.32, 1.8, Math.sin(a) * hw * 0.44);
    glows.push(node);
  }
  // Heavy overlapping peeled white-bone carapace petals!
  for (const s of [-1, 1]) {
    addMesh(body, makeFlatExtrudeXZ([[hl * 0.82, s * 1], [hl * 0.58, s * hw * 0.58], [hl * 0.08, s * hw * 0.78], [-hl * 0.1, s * hw * 0.18]], 1.4, 0.3), km.bone, 0, 2.2, 0, s * -0.18, 0, 0);
    addMesh(body, makeFlatExtrudeXZ([[hl * 0.08, s * hw * 0.18], [-hl * 0.1, s * hw * 0.95], [-hl * 0.74, s * hw * 0.72], [-hl * 0.66, s * hw * 0.1]], 1.4, 0.3), km.bone, 0, 2.4, 0, s * -0.16, 0, 0);
  }
  addVioletExhaust(body, -hl * 0.85, 0.3, [-hw * 0.25, hw * 0.25], 1.45, glows);
}

/** Mor-Yik — Scythe Destroyer: ICONIC giant double-crescent mantis-scythe forward blades around glowing core! */
function buildMorYik(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Compact hunched dark-chitin armored body core
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.45, 0],
        [hl * 0.18, hw * 0.56],
        [-hl * 0.38, hw * 0.62],
        [-hl * 0.86, hw * 0.36],
        [-hl * 0.86, 0],
      ],
      4.4,
      0.55,
    ),
    km.obsidian,
    0,
    0.4,
    0,
  );
  // GIANT curved crescent mantis-scythe forward bone blades sweeping inward!
  addSymTube(
    body,
    [
      [-hl * 0.02, 0.6, hw * 0.48],
      [hl * 0.34, 0.9, hw * 0.96],
      [hl * 0.86, 0.5, hw * 0.88],
      [hl * 1.12, 0.0, hw * 0.36],
    ],
    2.4,
    0.22,
    km.bone,
    12,
    5,
  );
  // Swept aft counter-blades + dramatic tall dorsal scythe fin
  addSymTube(body, [[-hl * 0.18, 0.8, hw * 0.46], [-hl * 0.62, 1.2, hw * 0.82]], 1.45, 0.25, km.darkBone, 7, 4);
  body.add(makeTaperedTube([[hl * 0.15, 2.2, 0], [-hl * 0.35, 6.2, 0], [-hl * 0.78, 3.8, 0]], 1.8, 0.28, km.chitin, 8, 5));
  const core = addMesh(body, new THREE.SphereGeometry(hw * 0.18, 8, 6), km.violetGlow, hl * 0.34, 1.2, 0);
  glows.push(core);
  for (const s of [-1, 1]) {
    const eye = addMesh(body, new THREE.SphereGeometry(1.1, 6, 6), km.sporeSac, hl * 0.18, 2.0, s * hw * 0.28);
    glows.push(eye);
  }
  addVioletExhaust(body, -hl * 0.82, 0.6, [-hw * 0.24, hw * 0.24], 1.75, glows);
}

/** Kel-Vec — Artillery Cruiser: long ribbed mortar hull, twin forward tusks, bulbous side sacs & raised dorsal cannon! */
function buildKelVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.82, 0],
        [hl * 0.55, hw * 0.56],
        [hl * 0.05, hw * 0.88],
        [-hl * 0.62, hw * 0.84],
        [-hl * 0.94, hw * 0.42],
        [-hl * 0.94, 0],
      ],
      4.4,
      0.6,
    ),
    km.bone,
    0,
    0.4,
    0,
  );
  // Twin forward bone tusks flanking a glowing violet nose mortar
  addSymTube(body, [[hl * 0.5, 0.2, hw * 0.36], [hl * 1.06, 0.0, hw * 0.24]], 1.4, 0.26, km.bone, 7, 5);
  const noseOrb = addMesh(body, new THREE.SphereGeometry(hw * 0.24, 8, 6), km.violetGlow, hl * 0.72, 0.8, 0);
  glows.push(noseOrb);
  // Bulbous purple glossy mortar sacs on the flanks
  for (const s of [-1, 1]) {
    const sac = addMesh(body, new THREE.SphereGeometry(hw * 0.34, 9, 7), km.sporeSac, -hl * 0.16, 1.8, s * hw * 0.58, 0, 0, 0, 1.35, 0.85, 0.92);
    glows.push(sac);
  }
  // Prominent raised dorsal calcified mortar cannon chimney!
  addMesh(body, new THREE.CylinderGeometry(2.6, 3.8, 5.2, 10), km.bone, -hl * 0.24, 4.2, 0);
  addMesh(body, new THREE.CylinderGeometry(1.0, 1.4, hl * 0.42, 8), km.darkBone, -hl * 0.02, 6.4, 0, 0, 0, -Math.PI * 0.42);
  addBoneRibCage(body, hl * 0.52, -hl * 0.52, 5, 1.0, (t) => hw * (0.48 + Math.sin(t * Math.PI) * 0.32), () => 2.6, 0.78, km.darkBone);
  addVioletExhaust(body, -hl * 0.9, 0.8, [-hw * 0.28, hw * 0.28], 1.75, glows);
}

/** Oss-Hull — Monitor Frigate: ICONIC T-shaped hammerhead bone wing studded with purple sensor bulbs! */
function buildOssHull(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Classic T-shaped / hammerhead extruded bone hull
  const tShape = makeSymExtrude(
    [
      [hl * 0.84, 0],
      [hl * 0.62, hw * 0.28],
      [hl * 0.05, hw * 0.32],
      [-hl * 0.08, hw * 0.96],
      [-hl * 0.44, hw * 0.98],
      [-hl * 0.52, hw * 0.36],
      [-hl * 0.92, hw * 0.22],
      [-hl * 0.92, 0],
    ],
    2.8,
    0.45,
  );
  addMesh(body, tShape, km.bone, 0, 0.4, 0);
  // Wingtip forward horn nacelles
  addSymTube(body, [[-hl * 0.24, 0.5, hw * 0.92], [hl * 0.16, 0.4, hw * 0.98]], 1.2, 0.35, km.darkBone, 6, 4);
  // Multiple glossy violet sensor bulbs studding the hammerhead deck!
  const bulbs: Array<[number, number, number]> = [
    [hl * 0.42, 0, 0.22],
    [hl * 0.05, hw * 0.2, 0.18],
    [hl * 0.05, -hw * 0.2, 0.18],
    [-hl * 0.24, hw * 0.62, 0.2],
    [-hl * 0.24, -hw * 0.62, 0.2],
    [-hl * 0.26, 0, 0.24],
    [-hl * 0.58, 0, 0.16],
  ];
  for (const [bx, bz, br] of bulbs) {
    const b = addMesh(body, new THREE.SphereGeometry(hw * br, 8, 6), km.sporeSac, bx, 1.9, bz, 0, 0, 0, 1.15, 0.62, 0.9);
    glows.push(b);
  }
  // Underside trailing feeler tendrils
  for (const s of [-1, 1]) {
    addTendril(body, hl * 0.15, -0.8, s * hw * 0.22, -hl * 0.38, -2.5, s * hw * 0.2, 0.4, km.flesh, s * 2.1);
  }
  addVioletExhaust(body, -hl * 0.9, 0.4, [0], 1.45, glows);
}

/** Mal-Gor — Breaker Destroyer: thick blunt calcified bone anvil/ramming prow over stacked basalt armor & violet seam! */
function buildMalGor(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Stacked dark-basalt layered armor block
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.62, 0],
        [hl * 0.56, hw * 0.84],
        [-hl * 0.48, hw * 0.92],
        [-hl * 0.94, hw * 0.56],
        [-hl * 0.94, 0],
      ],
      6.0,
      0.8,
    ),
    km.obsidian,
    0,
    0.8,
    0,
  );
  // Thick blunt calcified white-bone anvil/ramming prow slammed onto the bow!
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.96, 0],
        [hl * 0.84, hw * 0.64],
        [hl * 0.34, hw * 0.86],
        [hl * 0.26, 0],
      ],
      5.2,
      0.85,
    ),
    km.bone,
    0,
    1.1,
    0,
  );
  // Stacked heavy dorsal chitin plates
  addDorsalScaleRidge(body, hl * 0.24, -hl * 0.72, 5, 3.6, hw * 1.15, 2.5, km.chitin);
  // Bright horizontal violet furnace seam vents glowing along both flanks
  for (const s of [-1, 1]) {
    const seam = addMesh(body, new THREE.BoxGeometry(hl * 0.98, 1.05, 1.2), km.violetGlow, -hl * 0.14, 0.2, s * hw * 0.84);
    glows.push(seam);
  }
  addVioletExhaust(body, -hl * 0.9, 1.0, [-hw * 0.32, hw * 0.32], 1.75, glows);
}

/** Zan-Vec — Escort Cruiser: articulated centipede/rib-spine hull with 6 sweeping lateral curved bone ribs! */
function buildZanVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Slender segmented vertebral spine hull
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.82, 0],
        [hl * 0.45, hw * 0.42],
        [-hl * 0.55, hw * 0.38],
        [-hl * 0.95, hw * 0.18],
        [-hl * 0.95, 0],
      ],
      3.4,
      0.45,
    ),
    km.chitin,
    0,
    0.4,
    0,
  );
  // Narrow pincer chitin head
  addSymTube(body, [[hl * 0.58, 0.2, hw * 0.28], [hl * 1.02, 0.0, hw * 0.18]], 0.95, 0.18, km.bone, 6, 4);
  // 6 sweeping lateral curved centipede bone ribs flaring far outward along each side!
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = hl * (0.42 - t * 1.05);
    const span = hw * (0.98 - Math.abs(t - 0.4) * 0.32);
    addSymTube(
      body,
      [
        [x + 1.2, 0.9, hw * 0.28],
        [x - 1.4, 0.4, span * 0.72],
        [x - 4.2, -0.8, span],
      ],
      0.95,
      0.24,
      km.bone,
      7,
      4,
    );
    const glowNode = addMesh(body, new THREE.SphereGeometry(0.95, 6, 6), km.sporeSac, x, 0.8, 0);
    glows.push(glowNode);
  }
  addDorsalScaleRidge(body, hl * 0.4, -hl * 0.75, 7, 1.9, hw * 0.42, 2.4, km.darkBone);
  addVioletExhaust(body, -hl * 0.92, 0.5, [0], 1.55, glows);
}

// =============================================================================
// SHEET 3: CAPITAL SHIPS & LEVIATHANS (image_6bbae673.png)
// =============================================================================

/** Vor-Oss — Cathedral Battlecruiser: soaring gothic pointed bone-rib barrel enclosing recessed glowing violet altar core! */
function buildVorOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Narrow dark basalt keel spine holding the cathedral ribs solidly so every hardpoint grounds cleanly
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.88, 0],
        [hl * 0.62, hw * 0.56],
        [-hl * 0.45, hw * 0.62],
        [-hl * 0.92, hw * 0.42],
        [-hl * 0.92, 0],
      ],
      4.0,
      0.55,
    ),
    km.obsidian,
    0,
    -1.2,
    0,
  );
  // Dark cavernous obsidian inner nave (hollow cathedral shadow instead of a bright purple neon pipe!)
  addMesh(body, new THREE.CylinderGeometry(hw * 0.24, hw * 0.3, hl * 1.46, 10), km.obsidian, hl * 0.02, 3.0, 0, 0, 0, Math.PI * 0.5);
  // Discrete glowing violet stained-glass altar slits pulsing between each bone rib arch
  for (let i = 0; i < 6; i++) {
    const x = hl * (0.58 - i * 0.22);
    const win = addMesh(body, new THREE.BoxGeometry(hl * 0.075, hw * 0.34, hw * 0.54), km.sporeSac, x, 3.6, 0);
    win.castShadow = false;
  }

  // Jagged fanged Gothic bone rib-crown maw framing a crisp swirling violet vortex (replaces smooth white donut!)
  const mawR = hw * 0.42;
  const mawX = hl * 0.82;
  const mawY = 3.6;
  addMesh(body, new THREE.TorusGeometry(mawR, 1.55, 7, 16), km.darkBone, mawX, mawY, 0, 0, Math.PI * 0.5, 0);
  const maw = addMesh(body, new THREE.CircleGeometry(mawR * 0.88, 22), km.vortex, mawX + 0.3, mawY, 0, 0, Math.PI * 0.5, 0);
  maw.castShadow = false;
  maw.userData.isNonDeck = true;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addMesh(
      body,
      new THREE.ConeGeometry(1.15, 5.2, 5),
      km.bone,
      mawX + 1.2,
      mawY + Math.sin(a) * (mawR + 1.4),
      Math.cos(a) * (mawR + 1.4),
      -a - Math.PI * 0.5,
      0,
      0,
    );
  }

  // 7 tall soaring ornate Gothic pointed bone-rib arches with towering dorsal spires!
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x = hl * (0.72 - t * 1.38);
    const flare = t > 0.65 ? 0.36 : t < 0.15 ? 0.16 : 0.06;
    const rz = hw * (0.58 + flare);
    const ry = 10.6 + (t > 0.65 ? 6.8 : t < 0.15 ? 3.2 : 1.2);
    addSymTube(
      body,
      [
        [x, -0.8, rz * 0.72],
        [x, 3.6, rz * 1.02],
        [x + 1.0, 3.6 + ry * 0.64, rz * 0.62],
        [x - 0.8, 3.6 + ry, 0],
      ],
      1.95,
      0.42,
      i % 2 === 0 ? km.bone : km.darkBone,
      10,
      5,
    );
    // Sharp Gothic flying-buttress dorsal finial spire rising straight off every arch peak
    addMesh(body, new THREE.ConeGeometry(1.25, 6.2 + (t > 0.6 ? 5.2 : 0), 5), km.bone, x - 0.8, 3.6 + ry + 2.4, 0, 0, 0, 0.25);
  }
  // Longitudinal skeletal bone rails tying the gothic arches along flanks
  addSymTube(body, [[hl * 0.76, 3.8, hw * 0.56], [-hl * 0.66, 4.4, hw * 0.68]], 1.15, 1.15, km.darkBone, 10, 5);
  // Towering jagged cathedral stern belfry spires!
  addDorsalScaleRidge(body, -hl * 0.34, -hl * 0.86, 5, 9.2, hw * 0.76, 10.8, km.bone);
  addVioletExhaust(body, -hl * 0.88, 2.0, [-hw * 0.38, 0, hw * 0.38], 2.2, glows);
}

/** Gor-Trax — Brood Carrier: hollow gaping baleen whale hull lined with glowing purple egg sacs inside curved ribs. */
function buildGorTrax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.84, 0],
        [hl * 0.56, hw * 0.84],
        [-hl * 0.18, hw * 0.94],
        [-hl * 0.84, hw * 0.6],
        [-hl * 0.96, 0],
      ],
      4.6,
      0.7,
    ),
    km.flesh,
    0,
    -0.8,
    0,
  );
  // Giant hollow gaping baleen mouth ring at the bow
  addMesh(body, new THREE.TorusGeometry(hw * 0.46, 2.5, 8, 16), km.bone, hl * 0.78, 2.8, 0, 0, Math.PI * 0.5, 0);
  // Glowing incubation purple egg sacs lining BOTH sides of the interior trough!
  for (let i = 0; i < 4; i++) {
    const x = hl * (0.48 - i * 0.34);
    const sz = hw * (0.28 - i * 0.03);
    const egg = addMesh(body, new THREE.SphereGeometry(sz, 9, 7), km.sporeSac, x, 3.0, 0, 0, 0, 0, 1.15, 0.82, 1.12);
    glows.push(egg);
  }
  // 6 dramatic tall curved bone whale ribs enclosing the egg sacs
  addBoneRibCage(body, hl * 0.68, -hl * 0.68, 6, 1.6, (t) => hw * (0.68 + Math.sin(t * Math.PI) * 0.28), (t) => 5.6 + Math.sin(t * Math.PI) * 3.0, 1.65, km.bone);
  // Writhing bow feeler tendrils
  for (const s of [-1, 1]) {
    addTendril(body, hl * 0.68, 0.2, s * hw * 0.45, hl * 0.38, -2.2, s * hw * 0.22, 0.7, km.flesh, s * 1.4);
  }
  addVioletExhaust(body, -hl * 0.9, 1.0, [-hw * 0.32, hw * 0.32], 2.1, glows);
}

/** Kel-Rax — Siege Battlecruiser: hunched dark-basalt beetle dreadnought, giant twin pincer mandibles clamping purple orb! */
function buildKelRax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.44, 0],
        [hl * 0.22, hw * 0.84],
        [-hl * 0.38, hw * 0.94],
        [-hl * 0.88, hw * 0.62],
        [-hl * 0.96, 0],
      ],
      6.8,
      0.85,
    ),
    km.obsidian,
    0,
    0.8,
    0,
  );
  addDorsalScaleRidge(body, hl * 0.25, -hl * 0.72, 6, 3.8, hw * 1.18, 4.6, km.chitin);
  // Giant sweeping twin white-bone pincer mandibles!
  addSymTube(
    body,
    [
      [hl * 0.24, 0.8, hw * 0.68],
      [hl * 0.66, 1.2, hw * 0.96],
      [hl * 1.04, 0.4, hw * 0.62],
      [hl * 1.18, -0.2, hw * 0.22],
    ],
    3.0,
    0.45,
    km.bone,
    12,
    6,
  );
  // Pulsing bright purple siege orb clamped cleanly between the pincers!
  const orb = addMesh(body, new THREE.SphereGeometry(hw * 0.32, 12, 10), km.violetGlow, hl * 0.62, 1.4, 0);
  glows.push(orb);
  // Aft horn flares
  addSymTube(body, [[-hl * 0.32, 1.4, hw * 0.76], [-hl * 0.78, 2.2, hw * 0.98]], 1.8, 0.35, km.bone, 7, 5);
  addVioletExhaust(body, -hl * 0.9, 1.2, [-hw * 0.38, 0, hw * 0.38], 2.2, glows);
}

/** Thrax-Vec — Foundry Carrier: broad flat spongy fenestrated bone-lattice shelf canopy over glowing foundry mouth! */
function buildThraxVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Lower dark-chitin brood belly holding glowing purple foundry sacs
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.78, 0],
        [hl * 0.42, hw * 0.78],
        [-hl * 0.45, hw * 0.82],
        [-hl * 0.88, hw * 0.45],
        [-hl * 0.88, 0],
      ],
      4.4,
      0.65,
    ),
    km.chitin,
    0,
    -1.2,
    0,
  );
  const maw = addMesh(body, new THREE.SphereGeometry(hw * 0.36, 10, 8), km.violetGlow, hl * 0.56, 0.4, 0, 0, 0, 0, 0.9, 0.65, 1.15);
  glows.push(maw);
  // Broad flat fenestrated spongy bone-lattice upper canopy shelf (matching card!)
  const shelfGeo = makeFlatExtrudeXZ(
    [
      [hl * 0.96, 0],
      [hl * 0.82, hw * 0.72],
      [hl * 0.25, hw * 0.98],
      [-hl * 0.48, hw * 0.94],
      [-hl * 0.88, hw * 0.56],
      [-hl * 0.88, -hw * 0.56],
      [-hl * 0.48, -hw * 0.94],
      [hl * 0.25, -hw * 0.98],
      [hl * 0.82, -hw * 0.72],
    ],
    2.4,
    0.5,
    [
      [[hl * 0.55, hw * 0.25], [hl * 0.35, hw * 0.62], [hl * 0.08, hw * 0.52], [hl * 0.2, hw * 0.18]],
      [[hl * 0.55, -hw * 0.25], [hl * 0.2, -hw * 0.18], [hl * 0.08, -hw * 0.52], [hl * 0.35, -hw * 0.62]],
      [[-hl * 0.15, hw * 0.32], [-hl * 0.45, hw * 0.64], [-hl * 0.62, hw * 0.32], [-hl * 0.35, hw * 0.14]],
      [[-hl * 0.15, -hw * 0.32], [-hl * 0.35, -hw * 0.14], [-hl * 0.62, -hw * 0.32], [-hl * 0.45, -hw * 0.64]],
    ],
  );
  addMesh(body, shelfGeo, km.bone, 0, 2.8, 0);
  // Hanging glowing brood pouches along flanks
  for (const s of [-1, 1]) {
    for (const xo of [-0.32, 0.14]) {
      const pouch = addMesh(body, new THREE.SphereGeometry(hw * 0.2, 8, 6), km.sporeSac, hl * xo, 0.0, s * hw * 0.78);
      glows.push(pouch);
    }
  }
  addVioletExhaust(body, -hl * 0.86, 0.8, [-hw * 0.35, 0, hw * 0.35], 2.2, glows);
}

/** Mal-Oss — Bastion Dreadnought: massive wide tiered obsidian-and-bone crown fortress with radial dorsal skull spikes! */
function buildMalOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Wide radial lower skirt of overlapping obsidian bastion plates
  const skirt = makeSymExtrude(
    [
      [hl * 0.88, 0],
      [hl * 0.62, hw * 0.78],
      [hl * 0.05, hw * 0.98],
      [-hl * 0.58, hw * 0.92],
      [-hl * 0.92, hw * 0.48],
      [-hl * 0.92, 0],
    ],
    6.4,
    0.9,
  );
  addMesh(body, skirt, km.obsidian, 0, -0.4, 0);
  // Second stepped armored obsidian tier
  const tier2 = addMesh(body, new THREE.CylinderGeometry(hw * 0.72, hw * 0.88, 6.2, 10), km.chitin, -hl * 0.04, 4.4, 0, 0, 0, 0, 1.32, 1, 1);
  tier2.castShadow = true;
  // Iconic spiky radial calcified bone skull-crown crowning the fortress!
  addMesh(body, new THREE.CylinderGeometry(hw * 0.46, hw * 0.64, 4.4, 12), km.bone, -hl * 0.04, 8.2, 0, 0, 0, 0, 1.25, 1, 1);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const cx = Math.cos(a) * hw * 0.58 * 1.25;
    const cz = Math.sin(a) * hw * 0.58;
    const spike = addMesh(body, new THREE.ConeGeometry(2.6, 12, 5), km.bone, -hl * 0.04 + cx * 0.82, 10.6, cz * 0.82, Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    spike.castShadow = true;
  }
  // Ring of glowing violet furnace eyes nestled between the obsidian tiers!
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const eye = addMesh(body, new THREE.SphereGeometry(2.6, 7, 6), km.sporeSac, Math.cos(a) * hl * 0.62, 2.2, Math.sin(a) * hw * 0.72);
    glows.push(eye);
  }
  addVioletExhaust(body, -hl * 0.9, 1.6, [-hw * 0.4, 0, hw * 0.4], 2.4, glows);
}

/** Vex-Vec — Beam Dreadnought: layered obsidian split-jaw dreadnought with deep recessed violet beam trench & serrated armor! */
function buildVexVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Recessed dark chitin trench floor uniting the twin split jaws cleanly
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.84, 0],
        [hl * 0.52, hw * 0.56],
        [-hl * 0.56, hw * 0.6],
        [-hl * 0.94, hw * 0.38],
        [-hl * 0.94, 0],
      ],
      2.6,
      0.45,
    ),
    km.chitin,
    0,
    -1.8,
    0,
  );
  // TWO massive multi-tiered sculpted obsidian split-jaw hull halves with crisp wider violet trench!
  for (const s of [-1, 1]) {
    const jawLower = makeFlatExtrudeXZ(
      [
        [hl * 1.04, s * hw * 0.18],
        [hl * 0.88, s * hw * 0.42],
        [hl * 0.25, s * hw * 0.92],
        [-hl * 0.18, s * hw * 1.0],
        [-hl * 0.62, s * hw * 0.9],
        [-hl * 0.94, s * hw * 0.56],
        [-hl * 0.92, s * hw * 0.2],
        [-hl * 0.35, s * hw * 0.26],
        [hl * 0.35, s * hw * 0.2],
      ],
      5.8,
      0.75,
    );
    addMesh(body, jawLower, km.obsidian, 0, 1.0, 0);

    // Elevated stepped dark-bone dorsal jaw armor plates angled cleanly upward
    const jawUpper = makeFlatExtrudeXZ(
      [
        [hl * 0.84, s * hw * 0.24],
        [hl * 0.56, s * hw * 0.56],
        [-hl * 0.08, s * hw * 0.76],
        [-hl * 0.58, s * hw * 0.68],
        [-hl * 0.78, s * hw * 0.28],
        [hl * 0.22, s * hw * 0.24],
      ],
      3.8,
      0.65,
    );
    addMesh(body, jawUpper, km.darkBone, 0, 5.2, 0);

    // Thick calcified bone framing rails lining the glowing split beam trench
    body.add(makeTaperedTube([[hl * 1.02, 3.2, s * hw * 0.22], [hl * 0.25, 4.8, s * hw * 0.28], [-hl * 0.62, 6.2, s * hw * 0.32]], 1.95, 1.05, km.bone, 12, 5));

    // Serrated jagged bone flank ribs + bright glowing violet eye-ports along the hull cheeks
    for (let i = 0; i < 4; i++) {
      const rx = hl * (0.42 - i * 0.32);
      const rz = hw * (0.68 + (i === 1 || i === 2 ? 0.18 : 0.0));
      addMesh(body, new THREE.ConeGeometry(1.6, 7.2, 5), km.bone, rx, 3.8, s * rz, s * Math.PI * 0.4, 0, 0.25);
      addMesh(body, new THREE.SphereGeometry(1.75, 7, 6), km.sporeSac, rx - 3.0, 3.2, s * (rz - 3.6), 0, 0, 0, 1.75, 0.68, 0.72);
    }
  }
  // Raised jagged aft spinal bridge crest crowning the stern
  addDorsalScaleRidge(body, -hl * 0.22, -hl * 0.84, 5, 6.8, hw * 0.58, 7.8, km.chitin);
  // Wide blazing glowing VIOLET spinal beam trench clearly visible from 3/4 view!
  addMesh(body, new THREE.BoxGeometry(hl * 1.72, 2.2, hw * 0.22), km.violetGlow, hl * 0.14, 2.6, 0);
  addMesh(body, new THREE.BoxGeometry(hl * 1.62, 1.2, hw * 0.3), km.violetDeep, hl * 0.1, 1.6, 0);
  for (let i = 0; i < 5; i++) {
    addMesh(body, new THREE.SphereGeometry(hw * 0.13, 8, 6), km.violetGlow, hl * (0.76 - i * 0.32), 3.4, 0, 0, 0, 0, 1.2, 0.6, 1.0);
  }
  addMesh(body, new THREE.SphereGeometry(hw * 0.26, 10, 8), km.sporeSac, -hl * 0.44, 5.2, 0, 0, 0, 0, 1.6, 0.72, 0.85);
  addVioletExhaust(body, -hl * 0.9, 1.8, [-hw * 0.4, hw * 0.4], 2.4, glows);
}

/** Mor-Oss — Command Ark: ICONIC open organic bone-lattice spiderweb ark with gossamer violet web & 6 tethered spore nodes! */
function buildMorOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const R = Math.min(unit.length, unit.width) * 0.48;

  // Gossamer ultra-thin translucent violet web sheet (open spiderweb reads cleanly!)
  const web = addMesh(body, new THREE.CircleGeometry(R * 0.9, 20), km.membrane, 0, 0.2, 0, -Math.PI * 0.5, 0, 0);
  web.castShadow = false;
  web.userData.isNonDeck = true;

  // 3 irregular wavy concentric organic calcified bone spiderweb rings!
  const rings = [0.32, 0.62, 0.94];
  for (let ri = 0; ri < rings.length; ri++) {
    const rFrac = rings[ri];
    const pts: Array<[number, number, number]> = [];
    const segs = 12;
    for (let k = 0; k <= segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 3 + ri * 1.7) * 0.08 + Math.cos(a * 5 - ri) * 0.04;
      pts.push([Math.cos(a) * R * rFrac * wobble, 1.1 + Math.sin(a * 2 + ri) * 0.8, Math.sin(a) * R * rFrac * wobble]);
    }
    body.add(makeTaperedTube(pts, ri === 2 ? 1.75 : 1.25, ri === 2 ? 1.75 : 1.25, km.bone, 28, 5));
  }
  // 10 curving branching jagged radial bone spokes anchoring straight into the central core!
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const perpX = -sa;
    const perpZ = ca;
    body.add(
      makeTaperedTube(
        [
          [0, 1.8, 0],
          [ca * R * 0.36 + perpX * 2.2, 1.6, sa * R * 0.36 + perpZ * 2.2],
          [ca * R * 0.72 - perpX * 1.8, 1.2, sa * R * 0.72 - perpZ * 1.8],
          [ca * R * 1.16, 0.6, sa * R * 1.16],
        ],
        1.75,
        0.38,
        km.bone,
        10,
        5,
      ),
    );
  }
  // Radiant violet central Brood-Seer harmonic star hub (NOT cyan!)
  addMesh(body, new THREE.SphereGeometry(R * 0.16, 12, 10), km.violetGlow, 0, 2.2, 0);
  addMesh(body, new THREE.SphereGeometry(R * 0.25, 10, 8), km.sporeSac, 0, 1.8, 0, 0, 0, 0, 1, 0.55, 1);

  // 6 tiny glowing purple crystalline satellite nodes tethered cleanly with fine violet web strands!
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.28;
    const nx = Math.cos(a) * R * 1.44;
    const nz = Math.sin(a) * R * 1.44;
    const ny = (i % 2 === 0 ? 1 : -1) * 4.4;
    addMesh(body, new THREE.OctahedronGeometry(R * 0.085, 0), km.sporeSac, nx, ny, nz);
    addMesh(body, new THREE.SphereGeometry(R * 0.045, 6, 6), km.violetGlow, nx, ny, nz);
    addTetherStrand(body, [Math.cos(a) * R * 0.94, 1.2, Math.sin(a) * R * 0.94], [nx, ny, nz], 0.44, km.violetDeep);
  }
  addVioletExhaust(body, -R * 0.96, 0.4, [-R * 0.22, R * 0.22], 1.8, glows);
}

/** Sil-Rax — Harvester Dreadnought: heavy hunched layered basalt carapace, twin serrated bone crusher claws & dredge maw. */
function buildSilRax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.52, 0],
        [hl * 0.28, hw * 0.92],
        [-hl * 0.45, hw * 0.98],
        [-hl * 0.92, hw * 0.6],
        [-hl * 0.96, 0],
      ],
      7.4,
      0.9,
    ),
    km.obsidian,
    0,
    1.0,
    0,
  );
  // Swept heavy dorsal armored ridges
  addDorsalScaleRidge(body, hl * 0.32, -hl * 0.72, 7, 4.2, hw * 1.12, 4.8, km.chitin);
  // Twin serrated crusher claws arcing forward around the recessed violet dredge maw
  addSymTube(
    body,
    [
      [hl * 0.32, 0.6, hw * 0.76],
      [hl * 0.74, 0.8, hw * 0.94],
      [hl * 1.08, 0.2, hw * 0.52],
    ],
    3.2,
    0.58,
    km.bone,
    10,
    6,
  );
  // Recessed glowing violet inner dredge maw
  const maw = addMesh(body, new THREE.SphereGeometry(hw * 0.32, 10, 8), km.violetGlow, hl * 0.54, 0.8, 0, 0, 0, 0, 0.95, 0.75, 1.08);
  glows.push(maw);
  addVioletExhaust(body, -hl * 0.9, 1.2, [-hw * 0.4, 0, hw * 0.4], 2.35, glows);
}

/** Gor-Maw — Vortex Dreadnought: ICONIC giant ringed tooth-lined gullet vortex dreadnought framed by crescent bone jaw-horns! */
function buildGorMaw(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Muscular narrower tapered obsidian thorax so the proud bone ribcage stands clearly outside!
  addMesh(
    body,
    makeSymExtrude(
      [
        [hl * 0.5, 0],
        [hl * 0.3, hw * 0.7],
        [-hl * 0.32, hw * 0.64],
        [-hl * 0.88, hw * 0.42],
        [-hl * 0.96, 0],
      ],
      4.6,
      0.7,
    ),
    km.obsidian,
    0,
    0.4,
    0,
  );
  // 7 tall dramatic calcified bone ribs standing proud around the rounded thorax!
  addBoneRibCage(body, hl * 0.52, -hl * 0.58, 7, 2.2, (t) => hw * (0.98 - t * 0.3), (t) => 14.2 - t * 4.2, 2.55, km.bone);
  addDorsalScaleRidge(body, hl * 0.28, -hl * 0.78, 6, 8.2, hw * 0.72, 5.6, km.chitin);

  // GIANT deep recessed tooth-lined circular gullet tunnel opening at the bow!
  const mawR = hw * 0.74;
  const mawY = 3.6;
  const mawX = hl * 0.62;
  // Inner fleshy throat funnel ring
  const funnel = addMesh(
    body,
    new THREE.CylinderGeometry(mawR * 0.9, mawR * 0.38, hl * 0.48, 22, 1, true),
    km.flesh,
    mawX - hl * 0.2,
    mawY,
    0,
    0,
    0,
    -Math.PI * 0.5,
  );
  funnel.castShadow = false;
  // Heavy sculpted ringed bone jaw lip
  addMesh(body, new THREE.TorusGeometry(mawR, 3.2, 10, 26), km.bone, mawX, mawY, 0, 0, Math.PI * 0.5, 0);
  addMesh(body, new THREE.TorusGeometry(mawR * 1.12, 1.4, 6, 20), km.darkBone, mawX - 4.2, mawY, 0, 0, Math.PI * 0.5, 0);
  // Swirling purple vortex singularity recessed inside the gullet! (NOT pushed to glows so texture stays intact!)
  const vortex = addMesh(body, new THREE.CircleGeometry(mawR * 0.86, 30), km.vortex, mawX - 2.4, mawY, 0, 0, Math.PI * 0.5, 0);
  vortex.castShadow = false;
  vortex.userData.isNonDeck = true;

  // 16 sharp inward-pointing bone fang teeth ringing the maw!
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const ty = mawY + Math.sin(a) * mawR * 0.82;
    const tz = Math.cos(a) * mawR * 0.82;
    addMesh(body, new THREE.ConeGeometry(1.35, 5.2, 5), km.bone, mawX + 1.8, ty, tz, -a - Math.PI * 0.5, 0, 0);
  }
  // 4 ferocious flaring crescent bone jaw-horns sweeping forward around the vortex!
  addSymTube(body, [[hl * 0.34, mawY + mawR * 0.52, hw * 0.68], [hl * 0.78, mawY + mawR * 0.78, hw * 0.96], [hl * 0.98, mawY + mawR * 0.42, hw * 0.76]], 2.6, 0.35, km.bone, 10, 5);
  addSymTube(body, [[hl * 0.34, mawY - mawR * 0.48, hw * 0.68], [hl * 0.78, mawY - mawR * 0.64, hw * 0.92], [hl * 0.98, mawY - mawR * 0.28, hw * 0.72]], 2.3, 0.32, km.darkBone, 10, 5);
  addVioletExhaust(body, -hl * 0.9, 1.4, [-hw * 0.36, 0, hw * 0.36], 2.4, glows);
}

/** Kel-Oss — Ossuary Monolith: ICONIC towering vertical fractured obsidian-and-bone monolith split by violet rift + tethered shards! */
function buildKelOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Compact rugged obsidian ridge core under hardpoints (tucked tight inside the monolith silhouette!)
  addMesh(body, new THREE.OctahedronGeometry(1, 1), km.obsidian, 0, 0, 0, 0.1, 0.2, 0.05, hl * 0.74, 8.2, hw * 0.68);
  // 4 towering fractured obsidian monolith spire quadrants tilted apart around the blazing violet fissure!
  const qTopH = hw * 1.56;
  const qGap = 3.2;
  const qSpecs: Array<[number, number, number, number, number, number, number]> = [
    [hl * 0.18, qTopH * 0.56 + qGap, hw * 0.2, hl * 0.34, qTopH * 0.94, hw * 0.38, 0.1],
    [-hl * 0.14, qTopH * 0.48 + qGap, -hw * 0.18, hl * 0.3, qTopH * 0.86, hw * 0.36, -0.09],
    [hl * 0.12, -qTopH * 0.46 - qGap, -hw * 0.16, hl * 0.3, qTopH * 0.78, hw * 0.34, -0.08],
    [-hl * 0.16, -qTopH * 0.48 - qGap, hw * 0.18, hl * 0.32, qTopH * 0.84, hw * 0.36, 0.11],
  ];
  for (const [qx, qy, qz, sx, sy, sz, rz] of qSpecs) {
    addMesh(body, new THREE.OctahedronGeometry(1, 0), km.obsidian, qx, qy, qz, 0.14, 0.28, rz, sx, sy, sz);
  }
  // Dramatic bone crown ridges embedded into the fracture shoulders
  addSymTube(body, [[hl * 0.04, qTopH * 0.65, hw * 0.18], [hl * 0.32, qTopH * 0.22, hw * 0.54], [hl * 0.1, -qTopH * 0.25, hw * 0.42]], 2.2, 0.9, km.bone, 8, 5);

  // Blazing glowing VIOLET cross-shaped rift chasm shining brightly out between every rock quadrant!
  addMesh(body, new THREE.BoxGeometry(hl * 0.26, qTopH * 1.56, hw * 0.28), km.violetGlow, 0, 1.0, 0);
  addMesh(body, new THREE.BoxGeometry(hl * 0.84, 5.2, hw * 0.84), km.violetGlow, 0, 1.0, 0);
  addMesh(body, new THREE.OctahedronGeometry(hw * 0.46, 1), km.sporeSac, 0, 1.0, 0);

  // 6 jagged angular floating obsidian shards tethered cleanly by thin violet energy strands!
  const shards: Array<[number, number, number, number]> = [
    [hl * 0.58, qTopH * 0.68, hw * 0.78, 5.4],
    [-hl * 0.52, qTopH * 0.82, -hw * 0.74, 4.9],
    [hl * 0.64, -qTopH * 0.2, -hw * 0.82, 5.8],
    [-hl * 0.56, -qTopH * 0.44, hw * 0.84, 5.2],
    [hl * 0.16, qTopH * 1.08, -hw * 0.14, 4.6],
    [-hl * 0.12, -qTopH * 0.98, hw * 0.22, 4.2],
  ];
  for (const [sx, sy, sz, sr] of shards) {
    addMesh(body, new THREE.OctahedronGeometry(sr, 0), km.obsidian, sx, sy, sz, sx * 0.12, sy * 0.08, 0.42, 0.72, 1.65, 0.62);
    addTetherStrand(body, [sx * 0.25, sy * 0.25, sz * 0.25], [sx, sy, sz], 0.5, km.violetDeep);
  }
  addVioletExhaust(body, -hl * 0.72, 0.4, [-hw * 0.26, hw * 0.26], 2.2, glows);
}

// =============================================================================
// TURRET DECK HEIGHTS & REGISTRY
// =============================================================================

/** Shared deck height fallback matching each sculpted Kurax hull surface. */
export function getKuraxShipTurretDeckY(unitId: string): number | null {
  switch (unitId) {
    case 'kurax_base':
      return 6.8;
    case 'defense_station_kurax':
      return 4.2;
    case 'kurax_command_ship':
      return 2.6;
    case 'vor_oss':
    case 'gor_trax':
    case 'kel_rax':
    case 'thrax_vec':
    case 'mal_oss':
    case 'vex_vec':
    case 'mor_oss':
    case 'sil_rax':
    case 'gor_maw':
    case 'kel_oss':
      return 4.6;
    case 'vor_kath':
    case 'khor_vec':
    case 'zul_trax':
    case 'gor_eth':
    case 'vex':
    case 'mor_yik':
    case 'kel_vec':
    case 'oss_hull':
    case 'mal_gor':
    case 'zan_vec':
      return 3.2;
    case 'kel_rak_corv':
    case 'thrax':
    case 'mor_vec':
    case 'zan':
    case 'chor':
    case 'sil':
    case 'kel':
    case 'oss':
      return 1.8;
    default:
      return null;
  }
}

export const KURAX_SHIP_BUILDERS: Record<string, KuraxShipBuilderFn> = {
  kurax_base: (u, b, _m, g) => buildKuraxBase(u, b, g),
  defense_station_kurax: (u, b, _m, g) => buildKuraxBastion(u, b, g),
  kurax_command_ship: (u, b, _m, g) => buildKuraxCommandShip(u, b, g),

  // Sheet 1 — Light fleet & harvesters
  vor_ket: (u, b, _m, g) => buildVorKet(u, b, g),
  gor_val: (u, b, _m, g) => buildGorVal(u, b, g),
  kel_rak_corv: (u, b, _m, g) => buildKelRakCorv(u, b, g),
  thrax: (u, b, _m, g) => buildThrax(u, b, g),
  mor_vec: (u, b, _m, g) => buildMorVec(u, b, g),
  zan: (u, b, _m, g) => buildZan(u, b, g),
  chor: (u, b, _m, g) => buildChor(u, b, g),
  sil: (u, b, _m, g) => buildSil(u, b, g),
  kel: (u, b, _m, g) => buildKel(u, b, g),
  oss: (u, b, _m, g) => buildOss(u, b, g),

  // Sheet 2 — Frigates, destroyers & cruisers
  vor_kath: (u, b, _m, g) => buildVorKath(u, b, g),
  khor_vec: (u, b, _m, g) => buildKhorVec(u, b, g),
  zul_trax: (u, b, _m, g) => buildZulTrax(u, b, g),
  gor_eth: (u, b, _m, g) => buildGorEth(u, b, g),
  vex: (u, b, _m, g) => buildVex(u, b, g),
  mor_yik: (u, b, _m, g) => buildMorYik(u, b, g),
  kel_vec: (u, b, _m, g) => buildKelVec(u, b, g),
  oss_hull: (u, b, _m, g) => buildOssHull(u, b, g),
  mal_gor: (u, b, _m, g) => buildMalGor(u, b, g),
  zan_vec: (u, b, _m, g) => buildZanVec(u, b, g),

  // Sheet 3 — Capitals & leviathans
  vor_oss: (u, b, _m, g) => buildVorOss(u, b, g),
  gor_trax: (u, b, _m, g) => buildGorTrax(u, b, g),
  kel_rax: (u, b, _m, g) => buildKelRax(u, b, g),
  thrax_vec: (u, b, _m, g) => buildThraxVec(u, b, g),
  mal_oss: (u, b, _m, g) => buildMalOss(u, b, g),
  vex_vec: (u, b, _m, g) => buildVexVec(u, b, g),
  mor_oss: (u, b, _m, g) => buildMorOss(u, b, g),
  sil_rax: (u, b, _m, g) => buildSilRax(u, b, g),
  gor_maw: (u, b, _m, g) => buildGorMaw(u, b, g),
  kel_oss: (u, b, _m, g) => buildKelOss(u, b, g),
};
