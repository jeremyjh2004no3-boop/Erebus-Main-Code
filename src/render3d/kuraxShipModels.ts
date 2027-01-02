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
// INSECT / DINO BIO-HORROR SCULPTING HELPERS
// (angular segmented anatomy, exposed bones, skulls, jointed legs, tentacles)
// =============================================================================

const UP_Y = new THREE.Vector3(0, 1, 0);
const ALT_X = new THREE.Vector3(1, 0, 0);
const ALT_Z = new THREE.Vector3(0, 0, 1);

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

/**
 * Sharp-edged organic bladed horn, mandible, scythe, claw, or rib arch along a 3D curve.
 * Uses a 6-point faceted blade cross-section with clean world-scaled UVs.
 */
function makeBladedCurve(
  pts: Array<[number, number, number]>,
  wStart: number,
  wEnd: number,
  hStart: number,
  hEnd: number,
  mat: THREE.Material,
  segs = 12,
  upHint: THREE.Vector3 = UP_Y,
  keelBias = 0.28,
): THREE.Mesh {
  const vectors = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vectors);

  const profile: Array<[number, number]> = [
    [1.0, 0.0],
    [keelBias, 0.72],
    [-0.78, 0.52],
    [-1.0, 0.0],
    [-0.78, -0.52],
    [keelBias, -0.72],
  ];
  const ringCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const center = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, center);
    curve.getTangentAt(t, tangent).normalize();

    tmpUp.copy(upHint);
    if (Math.abs(tangent.dot(tmpUp)) > 0.94) {
      tmpUp.copy(Math.abs(tangent.x) < 0.8 ? ALT_X : ALT_Z);
    }
    side.crossVectors(tangent, tmpUp).normalize();
    normal.crossVectors(side, tangent).normalize();

    const w = Math.max(0.06, wStart + (wEnd - wStart) * t);
    const h = Math.max(0.05, hStart + (hEnd - hStart) * t);

    for (let j = 0; j < ringCount; j++) {
      const [px, py] = profile[j];
      positions.push(
        center.x + side.x * px * w + normal.x * py * h,
        center.y + side.y * px * w + normal.y * py * h,
        center.z + side.z * px * w + normal.z * py * h,
      );
      uvs.push(t * 2.2, j / ringCount);
    }
  }

  for (let i = 0; i < segs; i++) {
    const a0 = i * ringCount;
    const b0 = (i + 1) * ringCount;
    for (let j = 0; j < ringCount; j++) {
      const jn = (j + 1) % ringCount;
      indices.push(a0 + j, b0 + j, b0 + jn);
      indices.push(a0 + j, b0 + jn, a0 + jn);
    }
  }
  const startCenterIdx = positions.length / 3;
  const pStart = curve.getPointAt(0);
  positions.push(pStart.x, pStart.y, pStart.z);
  uvs.push(0, 0.5);
  for (let j = 0; j < ringCount; j++) {
    indices.push(startCenterIdx, (j + 1) % ringCount, j);
  }
  const endCenterIdx = positions.length / 3;
  const pEnd = curve.getPointAt(1);
  positions.push(pEnd.x, pEnd.y, pEnd.z);
  uvs.push(2.2, 0.5);
  const lastRing = segs * ringCount;
  for (let j = 0; j < ringCount; j++) {
    indices.push(endCenterIdx, lastRing + j, lastRing + ((j + 1) % ringCount));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addSymBlade(
  parent: THREE.Object3D,
  pts: Array<[number, number, number]>,
  wStart: number,
  wEnd: number,
  hStart: number,
  hEnd: number,
  mat: THREE.Material,
  segs = 12,
  upHint: THREE.Vector3 = UP_Y,
  keelBias = 0.28,
): void {
  parent.add(makeBladedCurve(pts, wStart, wEnd, hStart, hEnd, mat, segs, upHint, keelBias));
  const mirror = pts.map(([x, y, z]): [number, number, number] => [x, y, -z]);
  parent.add(makeBladedCurve(mirror, wStart, wEnd, hStart, hEnd, mat, segs, upHint, keelBias));
}

/** Smooth tapered organic curve (tentacles, sinew, filaments). */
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
      v.fromBufferAttribute(pos, idx).sub(cPt).multiplyScalar(Math.max(0.05, r)).add(cPt);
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

/**
 * Sharp, angular, ridge-backed chitin/bone hull station loft (NO smooth rounded oval loaves!).
 * Each station takes [x, halfWidth, topRidgeY, sideEdgeY, bellyKeelY].
 * Creates a crisp hexagonal/diamond exoskeleton with flared armor skirts, sharp dorsal keel,
 * undercut flanks, and dramatic waist pinches!
 */
function makeAngularHull(
  stations: Array<[number, number, number, number, number]>,
  uvScale = 1 / 20,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const count = stations.length;

  // 8-point angular insect/dinosaur cross-section:
  // 0=+z razor edge, 1=+z sharp shoulder, 2=dorsal spine peak, 3=-z sharp shoulder,
  // 4=-z razor edge, 5=-z undercut belly, 6=ventral keel, 7=+z undercut belly
  for (let i = 0; i < count; i++) {
    const [x, hw, topY, edgeY, keelY] = stations[i];
    const shZ = hw * 0.56;
    const shY = edgeY + (topY - edgeY) * 0.58;
    const blZ = hw * 0.44;
    const blY = edgeY + (keelY - edgeY) * 0.58;

    const ring: Array<[number, number]> = [
      [hw, edgeY],
      [shZ, shY],
      [0, topY],
      [-shZ, shY],
      [-hw, edgeY],
      [-blZ, blY],
      [0, keelY],
      [blZ, blY],
    ];
    for (let k = 0; k < 8; k++) {
      const [rz, ry] = ring[k];
      positions.push(x, ry, rz);
      uvs.push(x * uvScale, rz * uvScale + (k / 8) * 0.4);
    }
  }

  for (let i = 0; i < count - 1; i++) {
    const a = i * 8;
    const b = (i + 1) * 8;
    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      indices.push(a + k, a + kn, b + kn);
      indices.push(a + k, b + kn, b + k);
    }
  }
  for (const endIdx of [0, (count - 1) * 8]) {
    const st = endIdx === 0 ? stations[0] : stations[count - 1];
    const centerIdx = positions.length / 3;
    positions.push(st[0], (st[2] + st[4]) * 0.5, 0);
    uvs.push(st[0] * uvScale, 0);
    for (let k = 0; k < 8; k++) {
      const kn = (k + 1) % 8;
      if (endIdx === 0) indices.push(centerIdx, endIdx + kn, endIdx + k);
      else indices.push(centerIdx, endIdx + k, endIdx + kn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Overlapping angular chitin armor scutes descending along a creature's back
 * with flared lateral cheek ridges and a sharp dorsal spine crest (NOT round armadillo puffs!).
 */
function addAngularScutes(
  parent: THREE.Object3D,
  xFront: number,
  xBack: number,
  count: number,
  widthAt: (t: number) => number,
  baseYAt: (t: number) => number,
  heightAt: (t: number) => number,
  mat: THREE.Material,
  tilt = 0.22,
): void {
  const span = xFront - xBack;
  const segLen = (span / Math.max(1, count)) * 1.48;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const xc = xFront - t * span * 0.92;
    const hw = widthAt(t);
    const by = baseYAt(t);
    const h = heightAt(t);
    const geo = makeAngularHull([
      [segLen * 0.62, 0.25, h * 0.45, 0.0, -h * 0.18],
      [segLen * 0.18, hw * 0.88, h * 1.05, -h * 0.1, -h * 0.34],
      [-segLen * 0.34, hw * 1.04, h * 0.92, -h * 0.18, -h * 0.28],
      [-segLen * 0.72, hw * 0.42, h * 0.25, -h * 0.12, -h * 0.16],
    ]);
    addMesh(parent, geo, mat, xc, by, 0, 0, 0, tilt);
  }
}

/**
 * Articulated segmented insect/dinosaur vertebra spine creating distinct head -> neck -> thorax -> waist -> abdomen silhouettes!
 */
function addSegmentedBody(
  parent: THREE.Object3D,
  segments: Array<[number, number, number, number, number, number]>, // [x, len, hw, topY, edgeY, keelY]
  matA: THREE.Material,
  matB: THREE.Material,
  addBoneRings = true,
): void {
  const km = getKuraxMaterials();
  for (let i = 0; i < segments.length; i++) {
    const [x, len, hw, topY, edgeY, keelY] = segments[i];
    const hlSeg = len * 0.5;
    const geo = makeAngularHull([
      [x + hlSeg, hw * 0.48, topY * 0.78, edgeY, keelY * 0.72],
      [x + hlSeg * 0.3, hw * 1.0, topY, edgeY, keelY],
      [x - hlSeg * 0.38, hw * 0.92, topY * 0.92, edgeY, keelY * 0.9],
      [x - hlSeg, hw * 0.42, topY * 0.62, edgeY, keelY * 0.68],
    ]);
    addMesh(parent, geo, i % 2 === 0 ? matA : matB);
    if (addBoneRings && i < segments.length - 1) {
      addSymBlade(
        parent,
        [
          [x - hlSeg * 0.72, keelY * 0.45, hw * 0.42],
          [x - hlSeg * 0.8, edgeY, hw * 0.94],
          [x - hlSeg * 0.55, topY * 1.04, 0],
        ],
        Math.max(0.28, len * 0.14),
        Math.max(0.18, len * 0.08),
        Math.max(0.2, len * 0.1),
        Math.max(0.12, len * 0.06),
        km.bone,
        7,
      );
    }
  }
}

/**
 * Ferocious dinosaur / insect skull prow with angular upper crest, brow horns,
 * glowing recessed predator eyes, gaping hinged lower mandible, and curved pale bone fangs!
 */
function addSkullHead(
  parent: THREE.Object3D,
  xBase: number,
  yBase: number,
  len: number,
  hw: number,
  height: number,
  glows: THREE.Mesh[],
  opts?: { jawOpen?: number; browHorns?: boolean; fangs?: number; mat?: THREE.Material; snoutNarrow?: number },
): void {
  const km = getKuraxMaterials();
  const mat = opts?.mat ?? km.bone;
  const jawOpen = opts?.jawOpen ?? 0.44;
  const fangs = opts?.fangs ?? 4;
  const snout = opts?.snoutNarrow ?? 0.24;

  // Jagged split dark-chitin & bone upper skull crest (NO flat pale duck-bill shovel!)
  const skullGeo = makeAngularHull([
    [xBase + len * 0.96, hw * snout * 0.48, yBase + height * 0.42, yBase + height * 0.08, yBase - height * 0.04],
    [xBase + len * 0.56, hw * 0.64, yBase + height * 0.86, yBase + height * 0.06, yBase - height * 0.08],
    [xBase + len * 0.08, hw * 0.94, yBase + height * 1.18, yBase + height * 0.04, yBase - height * 0.14],
    [xBase - len * 0.26, hw * 0.68, yBase + height * 0.88, yBase + height * 0.02, yBase - height * 0.16],
  ]);
  addMesh(parent, skullGeo, km.darkBone);

  // Sharp pale-bone dorsal skull ridge horn arching from snout back over brow
  parent.add(
    makeBladedCurve(
      [
        [xBase + len * 0.92, yBase + height * 0.28, 0],
        [xBase + len * 0.42, yBase + height * 0.98, 0],
        [xBase - len * 0.18, yBase + height * 1.38, 0],
      ],
      Math.max(0.32, hw * 0.22),
      Math.max(0.1, hw * 0.06),
      Math.max(0.28, height * 0.2),
      Math.max(0.08, height * 0.06),
      mat,
      7,
      ALT_Z,
    ),
  );

  // Dark inner throat recess framing the open jaws
  addMesh(
    parent,
    makeAngularHull([
      [xBase + len * 0.46, hw * 0.26, yBase + height * 0.04, yBase - height * 0.22, yBase - height * 0.4],
      [xBase - len * 0.12, hw * 0.48, yBase + height * 0.14, yBase - height * 0.22, yBase - height * 0.48],
    ]),
    km.flesh,
  );

  // Bold split twin lower mandibles hinging wide open
  if (jawOpen > 0.02) {
    const jawDrop = height * (0.58 + jawOpen * 0.88);
    addSymBlade(
      parent,
      [
        [xBase - len * 0.08, yBase - height * 0.18, hw * 0.62],
        [xBase + len * 0.48, yBase - jawDrop * 0.92, hw * 0.62],
        [xBase + len * 0.98, yBase - jawDrop * 0.48, hw * 0.16],
      ],
      Math.max(0.46, hw * 0.3),
      Math.max(0.18, hw * 0.11),
      Math.max(0.38, height * 0.28),
      Math.max(0.16, height * 0.11),
      mat,
      8,
    );
  }

  // Swept jagged brow horns
  if (opts?.browHorns !== false) {
    addSymBlade(
      parent,
      [
        [xBase + len * 0.26, yBase + height * 0.68, hw * 0.56],
        [xBase - len * 0.08, yBase + height * 1.24, hw * 0.98],
        [xBase - len * 0.52, yBase + height * 1.62, hw * 0.88],
      ],
      Math.max(0.48, hw * 0.28),
      Math.max(0.14, hw * 0.07),
      Math.max(0.34, height * 0.2),
      Math.max(0.1, height * 0.06),
      mat,
      7,
    );
  }
  for (const s of [-1, 1]) {
    // Dark recessed eye socket rim framing glowing violet predator eyes
    addMesh(parent, new THREE.SphereGeometry(Math.max(0.54, hw * 0.18), 7, 6), km.obsidian, xBase + len * 0.3, yBase + height * 0.5, s * hw * 0.56, 0, 0, 0, 1.5, 0.78, 0.72);
    const eye = addMesh(
      parent,
      new THREE.SphereGeometry(Math.max(0.46, hw * 0.14), 7, 6),
      km.sporeSac,
      xBase + len * 0.34,
      yBase + height * 0.5,
      s * hw * 0.66,
      0,
      0,
      0,
      1.6,
      0.66,
      0.7,
    );
    glows.push(eye);

    // Bigger prominent curved upper & lower fangs framing the open mouth
    for (let f = 0; f < fangs; f++) {
      const ft = fangs === 1 ? 0.5 : f / (fangs - 1);
      const fx = xBase + len * (0.24 + ft * 0.62);
      const fz = s * hw * (0.58 - ft * 0.26);
      const fh = Math.max(0.75, height * (0.44 + (f % 2 === 0 ? 0.22 : 0.0)));
      parent.add(
        makeBladedCurve(
          [
            [fx, yBase + height * 0.04, fz],
            [fx + fh * 0.22, yBase + height * 0.04 - fh, fz * 0.92],
          ],
          Math.max(0.24, fh * 0.26),
          0.06,
          Math.max(0.18, fh * 0.2),
          0.05,
          km.bone,
          4,
          ALT_X,
        ),
      );
      if (jawOpen > 0.08 && f < fangs - 1) {
        const jawY = yBase - height * (0.54 + jawOpen * 0.78) * (0.58 + ft * 0.28);
        parent.add(
          makeBladedCurve(
            [
              [fx, jawY, fz * 0.88],
              [fx - fh * 0.12, jawY + fh * 0.88, fz * 0.82],
            ],
            Math.max(0.2, fh * 0.22),
            0.05,
            Math.max(0.14, fh * 0.18),
            0.05,
            km.bone,
            4,
            ALT_X,
          ),
        );
      }
    }
  }
}

/**
 * Articulated 2-segment insect / mantis / raptor / arachnid bone leg or scythe claw!
 * Root embeds inside torso at p0 -> bends sharply at spiked knee knuckle p1 -> sweeps to wicked talon tip p2.
 */
function addJointedLimb(
  parent: THREE.Object3D,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  thick: number,
  femurMat: THREE.Material,
  tibiaMat: THREE.Material,
  kneeSpike = true,
  teethCount = 0,
): void {
  const km = getKuraxMaterials();
  const sideSign = p1[2] >= 0 ? 1 : -1;
  // Thick muscular armored femur from socket p0 to knee p1
  const mx01 = (p0[0] + p1[0]) * 0.5;
  const my01 = (p0[1] + p1[1]) * 0.5 + thick * 0.48;
  const mz01 = (p0[2] + p1[2]) * 0.5 + sideSign * thick * 0.35;
  parent.add(makeBladedCurve([p0, [mx01, my01, mz01], p1], thick * 1.48, thick * 1.12, thick * 1.05, thick * 0.82, femurMat, 8));

  // Broad armored knee knuckle + fierce outward spine horn
  addMesh(parent, new THREE.OctahedronGeometry(thick * 1.18, 0), km.darkBone, p1[0], p1[1], p1[2], 0, 0, 0, 1.15, 0.9, 1.15);
  if (kneeSpike) {
    const sx = p1[0] - p0[0];
    const sy = p1[1] - p0[1];
    const sz = p1[2] - p0[2];
    const dLen = Math.hypot(sx, sy, sz) || 1;
    parent.add(
      makeBladedCurve(
        [
          p1,
          [p1[0] + (sx / dLen) * thick * 2.5, p1[1] + Math.max(thick * 1.8, (sy / dLen) * thick * 2.0), p1[2] + (sz / dLen) * thick * 2.5],
        ],
        thick * 0.78,
        0.1,
        thick * 0.52,
        0.08,
        km.bone,
        5,
      ),
    );
  }

  // Sweeping BROAD CRESCENT scythe/claw blade curving outward before hooking sharply inward to tip!
  const dx12 = p2[0] - p1[0];
  const dz12 = p2[2] - p1[2];
  const mx12 = (p1[0] + p2[0]) * 0.5 + dx12 * 0.14;
  const my12 = (p1[1] + p2[1]) * 0.5 + thick * 0.35;
  const mz12 = (p1[2] + p2[2]) * 0.5 + sideSign * Math.min(Math.abs(dz12) * 0.34, thick * 2.4);
  parent.add(makeBladedCurve([p1, [mx12, my12, mz12], p2], thick * 1.48, Math.max(0.16, thick * 0.18), thick * 0.85, Math.max(0.1, thick * 0.12), tibiaMat, 10));

  // Bold serrated scythe teeth curving along the inner edge
  if (teethCount > 0) {
    const inwardSign = -sideSign;
    for (let i = 1; i <= teethCount; i++) {
      const t = i / (teethCount + 1);
      const bx = (1 - t) * (1 - t) * p1[0] + 2 * (1 - t) * t * mx12 + t * t * p2[0];
      const by = (1 - t) * (1 - t) * p1[1] + 2 * (1 - t) * t * my12 + t * t * p2[1];
      const bz = (1 - t) * (1 - t) * p1[2] + 2 * (1 - t) * t * mz12 + t * t * p2[2];
      parent.add(
        makeBladedCurve(
          [
            [bx, by, bz],
            [bx + thick * 0.55, by - thick * 0.2, bz + inwardSign * thick * 2.2],
          ],
          thick * 0.54,
          0.08,
          thick * 0.32,
          0.06,
          km.bone,
          4,
        ),
      );
    }
  }
}

function addSymJointedLimb(
  parent: THREE.Object3D,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  thick: number,
  femurMat: THREE.Material,
  tibiaMat: THREE.Material,
  kneeSpike = true,
  teethCount = 0,
): void {
  addJointedLimb(parent, p0, p1, p2, thick, femurMat, tibiaMat, kneeSpike, teethCount);
  addJointedLimb(
    parent,
    [p0[0], p0[1], -p0[2]],
    [p1[0], p1[1], -p1[2]],
    [p2[0], p2[1], -p2[2]],
    thick,
    femurMat,
    tibiaMat,
    kneeSpike,
    teethCount,
  );
}

/** Dramatic thick-to-whip S-curved writhing tentacle with glowing violet spore-bulb tip! */
function addTentacle(
  parent: THREE.Object3D,
  x0: number,
  y0: number,
  z0: number,
  dx: number,
  dy: number,
  dz: number,
  rBase: number,
  mat: THREE.Material,
  seed: number,
  glowTip?: THREE.Mesh[],
): void {
  const rb = rBase * 1.38;
  const amp = Math.max(rb * 3.8, Math.hypot(dx, dy, dz) * 0.22);
  const pts: Array<[number, number, number]> = [
    [x0, y0, z0],
    [x0 + dx * 0.28, y0 + dy * 0.24 + Math.sin(seed) * amp * 0.85, z0 + dz * 0.28 + Math.cos(seed) * amp * 0.75],
    [x0 + dx * 0.58, y0 + dy * 0.55 - Math.cos(seed * 1.6) * amp * 0.95, z0 + dz * 0.58 - Math.sin(seed * 1.3) * amp * 0.9],
    [x0 + dx * 0.84, y0 + dy * 0.84 + Math.sin(seed * 2.1) * amp * 0.6, z0 + dz * 0.84 + Math.cos(seed * 1.9) * amp * 0.6],
    [x0 + dx, y0 + dy, z0 + dz],
  ];
  parent.add(makeTaperedTube(pts, rb, Math.max(0.14, rb * 0.2), mat, 12, 6));
  if (glowTip) {
    const km = getKuraxMaterials();
    const bulb = addMesh(parent, new THREE.SphereGeometry(Math.max(0.46, rb * 0.92), 6, 6), km.sporeSac, x0 + dx, y0 + dy, z0 + dz);
    glowTip.push(bulb);
  }
}

function addSymTentacle(
  parent: THREE.Object3D,
  x0: number,
  y0: number,
  z0: number,
  dx: number,
  dy: number,
  dz: number,
  rBase: number,
  mat: THREE.Material,
  seed: number,
  glowTip?: THREE.Mesh[],
): void {
  addTentacle(parent, x0, y0, z0, dx, dy, dz, rBase, mat, seed, glowTip);
  addTentacle(parent, x0, y0, -z0, dx, dy, -dz, rBase, mat, seed + 1.4, glowTip);
}

/**
 * Articulated arching scorpion / dinosaur vertebra tail curving up or aft into a wicked venomous stinger blade!
 */
function addSerratedTail(
  parent: THREE.Object3D,
  pts: Array<[number, number, number]>,
  rStart: number,
  rEnd: number,
  spineCount: number,
  mat: THREE.Material,
  stingerMat: THREE.Material,
  glowTip?: THREE.Mesh[],
): void {
  const km = getKuraxMaterials();
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  parent.add(makeBladedCurve(pts, rStart, rEnd, rStart * 0.88, rEnd * 0.72, mat, 14, ALT_Z, 0.35));
  for (let i = 0; i < spineCount; i++) {
    const t = (i + 0.4) / (spineCount + 0.6);
    const p = curve.getPointAt(t);
    const size = rStart + (rEnd - rStart) * t;
    const h = Math.max(0.8, size * 2.2);
    parent.add(
      makeBladedCurve(
        [
          [p.x, p.y, p.z],
          [p.x - h * 0.55, p.y + h * 1.15, p.z],
        ],
        size * 0.55,
        0.09,
        size * 0.32,
        0.06,
        km.bone,
        4,
        ALT_Z,
      ),
    );
  }
  const end = curve.getPointAt(1);
  const tan = curve.getTangentAt(1).normalize();
  parent.add(
    makeBladedCurve(
      [
        [end.x, end.y, end.z],
        [end.x + tan.x * rStart * 1.9, end.y + tan.y * rStart * 1.9, end.z + tan.z * rStart * 1.9],
      ],
      Math.max(0.32, rEnd * 1.85),
      0.08,
      Math.max(0.24, rEnd * 1.2),
      0.06,
      stingerMat,
      6,
    ),
  );
  if (glowTip) {
    const gland = addMesh(parent, new THREE.SphereGeometry(Math.max(0.45, rEnd * 1.45), 7, 6), km.sporeSac, end.x, end.y, end.z);
    glowTip.push(gland);
  }
}

/** Stretched scalloped membrane spanning between two curved 3D bone wing spars. */
function makeScallopedWing(
  sparA: Array<[number, number, number]>,
  sparB: Array<[number, number, number]>,
  scallopDip: number,
  mat: THREE.Material,
  segs = 10,
): THREE.Mesh {
  const cA = new THREE.CatmullRomCurve3(sparA.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const cB = new THREE.CatmullRomCurve3(sparB.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    cA.getPointAt(u, pA);
    cB.getPointAt(u, pB);
    for (let j = 0; j <= 4; j++) {
      const v = j / 4;
      const p = pA.clone().lerp(pB, v);
      p.x -= Math.sin(v * Math.PI) * Math.pow(u, 1.8) * scallopDip;
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }
  const stride = 5;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < 4; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.isNonDeck = true;
  return mesh;
}

/** Sculpted 3D cupped petal/armor-frill blade. */
function makeCurvedPetal(
  len: number,
  width: number,
  cupDepth: number,
  riseY: number,
  thick: number,
  mat: THREE.Material,
): THREE.Mesh {
  const uSegs = 8;
  const vSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (const sideSign of [1, -1]) {
    const baseVertex = positions.length / 3;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const rFwd = u * len;
      const wAt = width * Math.sin(Math.pow(u, 0.7) * Math.PI * 0.94) * (1 - u * 0.18);
      const yLift = riseY * Math.pow(u, 1.2) - cupDepth * Math.sin(u * Math.PI) * 0.35;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = (iv / vSegs) * 2 - 1;
        const z = v * wAt;
        const cup = cupDepth * (1 - v * v) * Math.sin(u * Math.PI * 0.9);
        const yOff = sideSign * (thick * 0.5 * (1 - u * 0.72) * (1 - v * v * 0.55));
        positions.push(rFwd, yLift - cup + yOff, z);
        uvs.push(u * 1.4, (v + 1) * 0.5);
      }
    }
    const stride = vSegs + 1;
    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = baseVertex + iu * stride + iv;
        const b = a + stride;
        if (sideSign > 0) indices.push(a, b, b + 1, a, b + 1, a + 1);
        else indices.push(a, b + 1, b, a, a + 1, b + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Bioluminescent violet exhaust plume (zero industrial thruster bells). */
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
    const gill = addMesh(parent, new THREE.TorusGeometry(r * 0.85, r * 0.28, 6, 10), km.darkBone, x + r * 0.18, y, z, 0, Math.PI * 0.5, 0);
    gill.castShadow = false;
    const plume = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, r * 3.1, 8), gMat);
    plume.rotation.z = Math.PI * 0.5;
    plume.position.set(x - r * 1.4, y, z);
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
  const my = (p1[1] + p2[1]) * 0.5 + r * 2.2;
  const mz = (p1[2] + p2[2]) * 0.5;
  parent.add(makeTaperedTube([p1, [mx, my, mz], p2], r, r * 0.85, mat, 6, 4));
}

/** Tall swept dinosaur / stegosaur dorsal crest blades curving gracefully aft. */
function addDorsalCrestBlades(
  parent: THREE.Object3D,
  xStart: number,
  xEnd: number,
  count: number,
  yBase: number,
  thickW: number,
  height: number,
  mat: THREE.Material,
): void {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = xStart + (xEnd - xStart) * t;
    const arch = 0.62 + Math.sin((0.15 + t * 0.75) * Math.PI) * 0.58;
    const h = height * arch;
    const w = thickW * (0.65 + arch * 0.45);
    parent.add(
      makeBladedCurve(
        [
          [x + w * 0.4, yBase - 0.8, 0],
          [x - w * 0.12, yBase + h * 0.58, 0],
          [x - w * 1.05, yBase + h, 0],
        ],
        w * 0.92,
        w * 0.12,
        w * 0.3,
        w * 0.08,
        mat,
        7,
        ALT_Z,
        0.35,
      ),
    );
  }
}

/** Overlapping arched bladed bone ribs wrapping around an organic cavity. */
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
    addSymBlade(
      parent,
      [
        [x - thick * 0.35, yCenter - ry * 0.65, rz * 0.36],
        [x, yCenter, rz],
        [x + thick * 0.25, yCenter + ry * 0.78, rz * 0.72],
        [x - thick * 0.45, yCenter + ry * 1.15, 0],
      ],
      thick * 1.08,
      thick * 0.56,
      thick * 0.68,
      thick * 0.42,
      mat,
      10,
      UP_Y,
      0.32,
    );
  }
}

/** Reinforced angular shoulder wing-deck ensuring turret coords stay grounded cleanly on monstrous armor plates! */
function addArmorShoulder(
  parent: THREE.Object3D,
  x: number,
  zAbs: number,
  len: number,
  width: number,
  baseY: number,
  height: number,
  mat: THREE.Material,
  spikeMat: THREE.Material,
): void {
  for (const s of [-1, 1]) {
    const geo = makeAngularHull([
      [x + len * 0.65, width * 0.52, baseY + height * 0.85, baseY - height * 0.1, baseY - height * 0.5],
      [x, width * 0.95, baseY + height, baseY - height * 0.15, baseY - height * 0.65],
      [x - len * 0.65, width * 0.48, baseY + height * 0.68, baseY - height * 0.15, baseY - height * 0.48],
    ]);
    addMesh(parent, geo, mat, 0, 0, s * zAbs * 0.72);
    // Outward jagged shoulder horn
    parent.add(
      makeBladedCurve(
        [
          [x + len * 0.12, baseY + height * 0.4, s * zAbs * 0.78],
          [x - len * 0.28, baseY + height * 0.95, s * (zAbs + width * 0.95)],
        ],
        Math.max(0.45, width * 0.26),
        0.1,
        Math.max(0.32, height * 0.24),
        0.08,
        spikeMat,
        6,
      ),
    );
  }
}

// =============================================================================
// STRUCTURES & COMMAND SHIP (Sheet 4: image_dd663bf7.png)
// =============================================================================

/** Spore-Bloom Citadel: fierce 8-jaw bone lotus calyx cradling glowing purple eggs on clawed arachnid root-legs & tentacles. */
function buildKuraxBase(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const R = unit.radius * 0.88;

  // Angular jagged obsidian & fleshy calyx floor grounding all 7 citadel hardpoints
  addMesh(body, new THREE.CylinderGeometry(R * 0.86, R * 0.52, 9.0, 8), km.obsidian, 0, -1.6, 0);
  addMesh(body, new THREE.CylinderGeometry(R * 0.72, R * 0.48, 4.6, 8), km.flesh, 0, 3.0, 0);
  addMesh(body, new THREE.TorusGeometry(R * 0.8, 2.8, 6, 8), km.darkBone, 0, 2.6, 0, Math.PI * 0.5, 0, 0);

  // 8 fanged bone lotus jaw-petals flaring upward & outward
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const g = new THREE.Group();
    g.rotation.y = a;
    const petal = makeCurvedPetal(R * 1.0, R * 0.4, 8.2, 24.0, 3.8, i % 2 === 0 ? km.bone : km.darkBone);
    petal.position.set(R * 0.48, 1.8, 0);
    petal.rotation.z = 0.26;
    g.add(petal);
    const lining = makeCurvedPetal(R * 0.68, R * 0.24, 4.2, 16.5, 1.4, km.flesh);
    lining.position.set(R * 0.46, 3.2, 0);
    lining.rotation.z = 0.3;
    g.add(lining);
    g.add(
      makeBladedCurve(
        [
          [R * 0.52, 0.2, 0],
          [R * 1.02, 8.5, 0],
          [R * 1.32, 21.0, 0],
          [R * 1.44, 31.5, 0],
        ],
        3.8,
        0.55,
        2.5,
        0.4,
        km.bone,
        10,
      ),
    );
    // Fang teeth along inner jaw edge of alternating petals
    if (i % 2 === 0) {
      g.add(makeBladedCurve([[R * 0.92, 16, 0], [R * 0.68, 20, 0]], 1.4, 0.22, 1.0, 0.16, km.bone, 4));
    }
    body.add(g);
  }

  // Glowing purple brood-egg cluster caged under bone rib arches
  const eggSpecs: Array<[number, number, number, number, number]> = [
    [0, 21.5, 0, 1.28, 1.68],
    [14.5, 15.2, 9.2, 0.92, 1.42],
    [-14.0, 16.0, 10.2, 0.9, 1.38],
    [9.2, 14.4, -14.0, 0.86, 1.34],
    [-12.0, 15.2, -11.5, 0.88, 1.36],
    [21.5, 11.4, -2.8, 0.72, 1.22],
    [-21.5, 11.4, -2.4, 0.74, 1.22],
    [0, 12.2, 20.5, 0.76, 1.24],
    [2.4, 11.6, -21.5, 0.7, 1.18],
  ];
  for (const [ex, ey, ez, sr, sy] of eggSpecs) {
    addMesh(body, new THREE.SphereGeometry(R * 0.2 * sr, 10, 8), km.sporeSac, ex, ey, ez, 0, 0, 0, 0.94, sy, 0.94);
  }
  addBoneRibCage(body, 9, -9, 3, 14.5, () => R * 0.56, () => 16.0, 1.1, km.bone);

  // 8 jointed arachnid bone root-legs clawing downward + writhing feeding tentacles
  addMesh(body, new THREE.SphereGeometry(R * 0.34, 10, 8), km.sporeSac, 0, -17, 0, 0, 0, 0, 0.95, 1.32, 0.95);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.18;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    addJointedLimb(
      body,
      [ca * R * 0.52, -3, sa * R * 0.52],
      [ca * R * 1.24, -16, sa * R * 1.24],
      [ca * R * 0.88, -55, sa * R * 0.88],
      3.8,
      km.darkBone,
      km.bone,
      true,
    );
    addTentacle(body, ca * R * 0.36, -10, sa * R * 0.36, ca * 14, -46, sa * 14, 1.9, km.flesh, i * 2.1, glows);
  }
}

/** Carapace Bastion: angular horned ankylosaur bunker with 6 splayed spider-bone buttress legs & tentacles. */
function buildKuraxBastion(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const R = unit.radius * 0.94;

  addMesh(body, new THREE.CylinderGeometry(R * 1.06, R * 0.94, 8.6, 8), km.obsidian, 0, 0, 0);
  addMesh(body, new THREE.TorusGeometry(R * 1.02, 3.0, 6, 8), km.bone, 0, 3.2, 0, Math.PI * 0.5, 0, 0);

  // Stacked angular octagonal obsidian armor shell plates (zero smooth round sphere dome!)
  for (let tier = 0; tier < 4; tier++) {
    const f = tier / 4;
    const rad = R * (0.94 - f * 0.22);
    addMesh(body, new THREE.CylinderGeometry(rad * 0.72, rad, 6.2, 8), tier % 2 === 0 ? km.obsidian : km.chitin, 0, 5.2 + tier * 5.2, 0, 0, tier * 0.39, 0);
  }
  addMesh(body, new THREE.OctahedronGeometry(R * 0.32, 0), km.bone, 0, 26.5, 0, 0, 0, 0, 1, 1.4, 1);

  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      const a = ((i + row * 0.5) / 8) * Math.PI * 2;
      const rad = R * (row === 0 ? 0.96 : 0.84);
      addMesh(body, new THREE.SphereGeometry(2.8, 7, 6), km.sporeSac, Math.cos(a) * rad, 3.2 + row * 4.4, Math.sin(a) * rad, 0, 0, 0, 1, 0.72, 1);
    }
  }

  // 6 splayed articulated spider-bone legs buttressing the bastion
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    addJointedLimb(
      body,
      [ca * R * 0.72, 4, sa * R * 0.72],
      [ca * R * 1.38, 16, sa * R * 1.38],
      [ca * R * 1.18, -24, sa * R * 1.18],
      3.4,
      km.chitin,
      km.bone,
      true,
    );
    addTentacle(body, ca * R * 0.48, -5, sa * R * 0.48, ca * 12, -30, sa * 12, 1.5, km.flesh, i * 1.9, glows);
  }

  const vCore = addMesh(body, new THREE.SphereGeometry(R * 0.24, 8, 8), km.sporeSac, 0, -10.5, 0);
  glows.push(vCore);
}

/** Brood-Seer Synapse Ark (Command Ship): winged skeletal dragon-moth spire shrine with clawed wing elbows & tentacles. */
function buildKuraxCommandShip(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular pinched-waist shrine keel + broad shoulder wings grounding all 3 command hardpoints
  addSegmentedBody(
    body,
    [
      [hl * 0.52, hl * 0.52, hw * 0.54, 4.2, 0.2, -3.2],
      [hl * 0.14, hl * 0.5, hw * 0.78, 5.2, 0.4, -3.6],
      [-hl * 0.36, hl * 0.58, hw * 0.58, 3.8, 0.2, -2.8],
      [-hl * 0.78, hl * 0.38, hw * 0.34, 2.4, 0.1, -1.8],
    ],
    km.chitin,
    km.obsidian,
  );
  addArmorShoulder(body, hl * 0.32, hw * 0.72, hl * 0.34, hw * 0.34, 0.8, 2.8, km.obsidian, km.bone);

  // Horned dragon-seer skull prow
  addSkullHead(body, hl * 0.56, 0.8, hl * 0.48, hw * 0.46, 3.8, glows, { jawOpen: 0.42, fangs: 3 });

  // Soaring cathedral bone spire + twin flanking lancets + ventral talon keel
  body.add(makeBladedCurve([[hl * 0.22, 2.2, 0], [hl * 0.12, 24.0, 0], [hl * 0.02, 44.0, 0]], 2.3, 0.2, 1.3, 0.14, km.bone, 12, ALT_X));
  for (const s of [-1, 1]) {
    body.add(
      makeBladedCurve(
        [
          [hl * 0.18, 2.0, s * hw * 0.24],
          [hl * 0.08, 18.5, s * hw * 0.18],
          [-hl * 0.06, 35.0, s * hw * 0.08],
        ],
        1.6,
        0.16,
        1.0,
        0.12,
        km.bone,
        10,
        ALT_X,
      ),
    );
  }
  body.add(makeBladedCurve([[hl * 0.14, -1.8, 0], [-hl * 0.02, -24.5, 0]], 1.9, 0.16, 1.2, 0.12, km.darkBone, 9, ALT_X));

  const core = addMesh(body, new THREE.OctahedronGeometry(hw * 0.28, 1), km.sporeSac, hl * 0.08, 7.2, 0, 0, 0, 0, 1.0, 1.65, 1.0);
  glows.push(core);
  addBoneRibCage(body, hl * 0.44, -hl * 0.34, 4, 3.8, (t) => hw * (0.4 + Math.sin(t * Math.PI) * 0.28), (t) => 7.2 + Math.sin(t * Math.PI) * 6.8, 1.1, km.bone);

  // Articulated pterosaur bat-wing bone fingers with clawed elbow spurs & scalloped membranes
  const sparLead = (s: number): Array<[number, number, number]> => [
    [hl * 0.34, 3.2, s * hw * 0.24],
    [hl * 0.28, 17.5, s * hw * 1.02],
    [-hl * 0.34, 11.4, s * hw * 2.08],
  ];
  const sparMid = (s: number): Array<[number, number, number]> => [
    [hl * 0.28, 17.5, s * hw * 1.02],
    [-hl * 0.14, 9.0, s * hw * 1.38],
    [-hl * 0.52, 3.8, s * hw * 1.56],
  ];
  const sparInner = (s: number): Array<[number, number, number]> => [
    [hl * 0.04, 2.8, s * hw * 0.3],
    [-hl * 0.28, 4.4, s * hw * 0.74],
    [-hl * 0.66, 1.8, s * hw * 0.9],
  ];
  for (const s of [-1, 1]) {
    body.add(makeBladedCurve(sparLead(s), 1.9, 0.24, 1.2, 0.18, km.bone, 11));
    body.add(makeBladedCurve(sparMid(s), 1.1, 0.16, 0.72, 0.12, km.darkBone, 8));
    body.add(makeBladedCurve(sparInner(s), 0.8, 0.14, 0.55, 0.1, km.darkBone, 7));
    body.add(makeScallopedWing(sparLead(s), sparMid(s), 2.4, km.membrane, 10));
    body.add(makeScallopedWing(sparMid(s), sparInner(s), 1.7, km.membrane, 10));
    // Elbow claw spur pointing forward
    body.add(makeBladedCurve([[hl * 0.28, 17.5, s * hw * 1.02], [hl * 0.56, 20.5, s * hw * 1.08]], 0.95, 0.12, 0.6, 0.1, km.bone, 5));
    addTentacle(body, -hl * 0.28, -1.2, s * hw * 0.38, -hl * 0.52, -11.5, s * 4.5, 0.78, km.flesh, s * 2.3, glows);
  }
  addSerratedTail(body, [[-hl * 0.78, 0.4, 0], [-hl * 1.08, -1.4, 0], [-hl * 1.28, 0.6, 0]], 1.25, 0.26, 3, km.chitin, km.bone);
  addVioletExhaust(body, -hl * 0.86, 0.5, [-hw * 0.16, 0, hw * 0.16], 1.55, glows);
}

// =============================================================================
// SHEET 1: LIGHT FLEET & HARVESTERS (insects, raptors, skulls, tentacles)
// =============================================================================

/** Vor-Ket — Rift-Interceptor: 3-view blueprint rebuild with swept double-crescent scythe-blades, cross-ribbed outrigger trusses, overlapping armored dorsal plates, prow mandibles, twin ventral Dovin propulsion nodes, siphon vent & trailing bio-filaments. */
function buildVorKet(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // 1. Sleek low-profile inner carapace core (no bulging insect abdomen, no tall shark fin)
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.78, hw * 0.14, 0.78, 0.16, -0.34],
      [hl * 0.46, hw * 0.28, 1.24, 0.22, -0.58],
      [hl * 0.14, hw * 0.24, 1.46, 0.18, -0.68],
      [-hl * 0.12, hw * 0.36, 1.68, 0.12, -1.04], // Rift-Core casing bulge
      [-hl * 0.38, hw * 0.28, 1.38, 0.1, -0.78],
      [-hl * 0.64, hw * 0.18, 0.92, 0.08, -0.44],
      [-hl * 0.86, hw * 0.06, 0.46, 0.08, -0.18],
    ]),
    km.obsidian,
  );

  // 2. 7 overlapping terraced calcified dorsal bone plates with subtle backward-raked ridge crests
  const plates: Array<[number, number, number, number, number, number, boolean]> = [
    // [xCenter, plateLen, halfWidth, topY, edgeY, rakeTilt, isDark]
    [hl * 0.58, hl * 0.34, hw * 0.25, 1.18, 0.34, 0.1, false],
    [hl * 0.34, hl * 0.38, hw * 0.33, 1.54, 0.32, 0.14, false],
    [hl * 0.1, hl * 0.4, hw * 0.37, 1.84, 0.28, 0.17, true],
    [-hl * 0.14, hl * 0.44, hw * 0.42, 2.04, 0.24, 0.2, false], // peak Rift-Core hood plate
    [-hl * 0.36, hl * 0.38, hw * 0.35, 1.72, 0.22, 0.16, true],
    [-hl * 0.56, hl * 0.34, hw * 0.26, 1.32, 0.18, 0.14, false],
    [-hl * 0.74, hl * 0.28, hw * 0.15, 0.84, 0.16, 0.1, true],
  ];
  for (let pi = 0; pi < plates.length; pi++) {
    const [px, plen, pw, ptop, pedge, ptilt, dark] = plates[pi];
    const plateMesh = addMesh(
      body,
      makeAngularHull([
        [plen * 0.56, pw * 0.46, ptop * 0.78, pedge + 0.08, pedge - 0.16],
        [plen * 0.08, pw * 1.0, ptop * 0.96, pedge, pedge - 0.22],
        [-plen * 0.48, pw * 0.74, ptop * 1.06, pedge + 0.06, pedge - 0.14],
        [-plen * 0.66, pw * 0.26, ptop * 1.12, pedge + 0.14, pedge - 0.04],
      ]),
      dark ? km.darkBone : km.bone,
      px,
      0,
      0,
      0,
      0,
      ptilt,
    );
    plateMesh.castShadow = true;

    // Curved organic violet rift-seam tucked strictly beneath mid-carapace overlapping plates (no boxy corners)
    if (pi >= 2 && pi <= 4) {
      for (const s of [-1, 1]) {
        body.add(
          makeBladedCurve(
            [
              [px + plen * 0.18, pedge + 0.18, s * pw * 0.46],
              [px - plen * 0.08, pedge + 0.22, s * pw * 0.76],
              [px - plen * 0.34, pedge + 0.2, s * pw * 0.5],
            ],
            0.22,
            0.08,
            0.16,
            0.06,
            km.violetDeep,
            5,
          ),
        );
      }
    }
  }

  // Asymmetric dorsal bone-ridge spine crests sweeping down the midline
  for (const [cx, cy, ch, cl] of [
    [hl * 0.22, 1.56, 0.42, hl * 0.16],
    [-hl * 0.08, 1.88, 0.56, hl * 0.2],
    [-hl * 0.32, 1.64, 0.44, hl * 0.18],
    [-hl * 0.54, 1.24, 0.3, hl * 0.14],
  ] as const) {
    body.add(
      makeBladedCurve(
        [
          [cx + cl * 0.5, cy * 0.88, 0],
          [cx, cy + ch * 0.5, 0],
          [cx - cl * 0.65, cy + ch, 0],
        ],
        0.26,
        0.06,
        0.24,
        0.06,
        km.bone,
        5,
        ALT_Z,
      ),
    );
  }

  // 3. Forward prow hood, twin inward-hooking mandibles & recessed violet optical slits
  const eyeGeo = new THREE.SphereGeometry(0.24, 6, 5);
  for (const s of [-1, 1]) {
    // Primary curved forward mandible pincer
    body.add(
      makeBladedCurve(
        [
          [hl * 0.56, -0.02, s * hw * 0.17],
          [hl * 0.78, -0.04, s * hw * 0.23],
          [hl * 0.96, -0.04, s * hw * 0.16],
          [hl * 1.03, -0.02, s * hw * 0.08],
        ],
        0.48,
        0.07,
        0.34,
        0.07,
        km.bone,
        8,
      ),
    );
    // Secondary lower inner fang spur framing muzzle
    body.add(
      makeBladedCurve(
        [
          [hl * 0.58, -0.22, s * hw * 0.13],
          [hl * 0.76, -0.24, s * hw * 0.14],
          [hl * 0.88, -0.2, s * hw * 0.09],
        ],
        0.28,
        0.06,
        0.2,
        0.05,
        km.darkBone,
        5,
      ),
    );
    // Recessed glowing violet eye slit beneath brow ridge
    const eye = addMesh(body, eyeGeo, km.violetGlow, hl * 0.56, 0.52, s * hw * 0.145, 0, s * 0.25, -0.18, 1.55, 0.42, 0.65);
    glows.push(eye);
  }

  // 4. Twin signature double-crescent calcified scythe-blade wings + flared skeletal outrigger trusses
  for (const s of [-1, 1]) {
    // Thick jagged elbow boss joining forward scythe, rear scythe & outrigger struts
    addMesh(
      body,
      makeAngularHull([
        [hl * 0.5, hw * 0.08, 0.34, 0.02, -0.26],
        [hl * 0.35, hw * 0.16, 0.46, 0.02, -0.32],
        [hl * 0.22, hw * 0.09, 0.3, 0.02, -0.2],
      ]),
      km.bone,
      0,
      0.02,
      s * hw * 0.94,
      0,
      s * 0.06,
      0,
    );

    // Forward sweeping razor scythe-blade (open sleek arc extending parallel past the prow mandibles)
    body.add(
      makeBladedCurve(
        [
          [hl * 0.36, 0.05, s * hw * 0.93],
          [hl * 0.7, 0.02, s * hw * 1.07],
          [hl * 1.12, -0.02, s * hw * 0.98],
          [hl * 1.48, -0.04, s * hw * 0.72],
        ],
        1.14,
        0.06,
        0.42,
        0.06,
        km.bone,
        12,
        UP_Y,
        0.42,
      ),
    );
    // Dark inner bevel ridge tracing the forward crescent
    body.add(
      makeBladedCurve(
        [
          [hl * 0.4, 0.05, s * hw * 0.87],
          [hl * 0.74, 0.02, s * hw * 0.98],
          [hl * 1.16, -0.02, s * hw * 0.9],
        ],
        0.4,
        0.07,
        0.22,
        0.06,
        km.darkBone,
        8,
      ),
    );

    // Rear curved trailing scythe-blade arcing gracefully aft along the flank
    body.add(
      makeBladedCurve(
        [
          [hl * 0.34, 0.05, s * hw * 0.93],
          [hl * 0.02, 0.02, s * hw * 1.06],
          [-hl * 0.28, -0.02, s * hw * 0.97],
          [-hl * 0.56, -0.04, s * hw * 0.76],
        ],
        0.94,
        0.06,
        0.36,
        0.06,
        km.bone,
        10,
        UP_Y,
        0.4,
      ),
    );
    // Small sharp inner barb horn inside the aft crescent curve
    body.add(
      makeBladedCurve(
        [
          [hl * 0.18, 0.02, s * hw * 0.88],
          [-hl * 0.06, 0.0, s * hw * 0.76],
          [-hl * 0.3, -0.02, s * hw * 0.7],
        ],
        0.32,
        0.06,
        0.2,
        0.05,
        km.darkBone,
        6,
      ),
    );

    // Forward main skeletal outrigger strut (carapace shoulder -> forward elbow root)
    body.add(
      makeBladedCurve(
        [
          [hl * 0.48, 0.04, s * hw * 0.25],
          [hl * 0.49, 0.02, s * hw * 0.58],
          [hl * 0.54, 0.04, s * hw * 0.91],
        ],
        0.5,
        0.38,
        0.34,
        0.26,
        km.bone,
        7,
      ),
    );
    // Aft main skeletal outrigger strut (Rift-Core flank -> rear elbow root)
    body.add(
      makeBladedCurve(
        [
          [-hl * 0.02, 0.0, s * hw * 0.3],
          [hl * 0.16, 0.01, s * hw * 0.62],
          [hl * 0.28, 0.03, s * hw * 0.92],
        ],
        0.46,
        0.36,
        0.32,
        0.26,
        km.bone,
        7,
      ),
    );
    // 3 crisp calcified cross-ribs lacing the open triangular outrigger truss
    for (const t of [0.28, 0.52, 0.76]) {
      const fx = hl * (0.48 + (0.54 - 0.48) * t);
      const fz = s * hw * (0.25 + (0.91 - 0.25) * t);
      const ax = hl * (-0.02 + (0.28 - -0.02) * t);
      const az = s * hw * (0.3 + (0.92 - 0.3) * t);
      body.add(
        makeBladedCurve(
          [
            [fx, 0.03, fz],
            [(fx + ax) * 0.5, 0.02, (fz + az) * 0.5],
            [ax, 0.01, az],
          ],
          0.22,
          0.18,
          0.18,
          0.15,
          km.darkBone,
          4,
        ),
      );
    }

    // 5. Exposed vascular sinew harness running along mid-lower flanks & Rift-Core bulge
    addSinewCable(body, [hl * 0.22, -0.18, s * hw * 0.24], [-hl * 0.12, -0.34, s * hw * 0.35], 0.16, km.sinew, s * 1.1, 2);
    addSinewCable(body, [-hl * 0.1, -0.32, s * hw * 0.34], [-hl * 0.48, -0.14, s * hw * 0.24], 0.14, km.sinew, s * 2.4, 2);
    // Sinew anchor connecting outrigger root back along the Rift-Core casing
    addSinewCable(body, [hl * 0.06, -0.06, s * hw * 0.36], [-hl * 0.18, -0.12, s * hw * 0.38], 0.14, km.sinew, s * 0.6, 1);
  }

  // 6. Ventral anatomy (Bottom View): sculpted bone keel sealing forward prow, twin Dovin propulsion nodes & hollow siphon vent
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.72, hw * 0.14, -0.12, -0.26, -0.44],
      [hl * 0.44, hw * 0.22, -0.2, -0.38, -0.68],
      [hl * 0.18, hw * 0.22, -0.24, -0.44, -0.8],
      [-hl * 0.08, hw * 0.09, -0.34, -0.58, -0.98], // narrow bridge between twin Dovin nodes
      [-hl * 0.32, hw * 0.16, -0.28, -0.48, -0.78],
      [-hl * 0.66, hw * 0.1, -0.14, -0.28, -0.42],
    ]),
    km.bone,
  );
  const dovinRimGeo = new THREE.TorusGeometry(0.76, 0.22, 6, 12);
  const dovinOuterGeo = new THREE.SphereGeometry(0.68, 10, 8);
  const dovinInnerGeo = new THREE.SphereGeometry(0.42, 8, 6);
  for (const s of [-1, 1]) {
    addMesh(body, dovinRimGeo, km.darkBone, -hl * 0.1, -0.82, s * hw * 0.21, Math.PI * 0.5, 0, 0, 1.38, 0.88, 0.72);
    addMesh(body, dovinOuterGeo, km.sporeSac, -hl * 0.1, -0.83, s * hw * 0.21, 0, 0, 0, 1.32, 0.4, 0.82);
    const dovinCore = addMesh(body, dovinInnerGeo, km.violetGlow, -hl * 0.1, -0.87, s * hw * 0.21, 0, 0, 0, 1.24, 0.36, 0.76);
    glows.push(dovinCore);
  }
  // Hollow recessed ventral siphon vent directly aft of twin Dovin nodes
  addMesh(body, new THREE.TorusGeometry(0.56, 0.18, 6, 10), km.bone, -hl * 0.36, -0.74, 0, Math.PI * 0.5, 0, 0, 1.25, 0.76, 0.68);
  addMesh(body, new THREE.SphereGeometry(0.48, 8, 6), km.occlusion, -hl * 0.36, -0.68, 0, 0, 0, 0, 1.2, 0.35, 0.72);

  // 7. 6 sinuous trailing bio-filaments replacing generic exhaust globes
  const tailStrands: Array<[number, number, number, number, number, boolean]> = [
    // [zRootOffset, yRootOffset, zMidOffset, yMidOffset, endLengthMult, useGlow]
    [hw * 0.08, 0.08, hw * 0.24, -0.18, 1.48, false],
    [-hw * 0.08, 0.08, -hw * 0.22, 0.16, 1.46, false],
    [hw * 0.14, -0.06, hw * 0.32, 0.24, 1.38, false],
    [-hw * 0.14, -0.06, -hw * 0.3, -0.22, 1.42, false],
    [hw * 0.04, 0.16, -hw * 0.08, 0.3, 1.32, true],
    [-hw * 0.04, -0.12, hw * 0.1, -0.28, 1.3, true],
  ];
  for (let ti = 0; ti < tailStrands.length; ti++) {
    const [zr, yr, zm, ym, lenM, isInner] = tailStrands[ti];
    const sign = ti % 2 === 0 ? 1 : -1;
    body.add(
      makeBladedCurve(
        [
          [-hl * 0.72, yr, zr],
          [-hl * 0.96, ym * 0.6, zm * 0.5],
          [-hl * 1.22, -ym * 0.45, zm * 0.9],
          [-hl * lenM, ym * 0.25, zm * 0.4 + sign * 0.2],
        ],
        isInner ? 0.16 : 0.24,
        0.04,
        isInner ? 0.12 : 0.18,
        0.03,
        isInner ? km.violetDeep : ti < 2 ? km.flesh : km.sinew,
        10,
      ),
    );
  }
}

/** Gor-Val — Spore-Barge: winged parasitic beetle-pterosaur carrying glowing spore-bombs inside an open bone rib-cage! */
function buildGorVal(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Pinched insect thorax + arched bone rib-spine cradling bulging purple spore-bombs (zero sausage sphere!)
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.72, hw * 0.32, 1.6, 0.2, -0.7],
      [hl * 0.22, hw * 0.44, 2.3, 0.3, -1.0],
      [-hl * 0.18, hw * 0.26, 1.7, 0.2, -0.8],
      [-hl * 0.68, hw * 0.42, 1.5, 0.1, -0.7],
    ]),
    km.obsidian,
  );
  addSkullHead(body, hl * 0.56, 0.2, hl * 0.42, hw * 0.34, 1.5, glows, { jawOpen: 0.35, fangs: 2, browHorns: true });
  const sacs: Array<[number, number, number, number]> = [
    [hl * 0.18, -0.6, hw * 0.34, 0.38],
    [hl * 0.18, -0.6, -hw * 0.34, 0.38],
    [-hl * 0.28, -0.4, 0, 0.42],
  ];
  for (const [sx, sy, sz, sr] of sacs) {
    const s = addMesh(body, new THREE.SphereGeometry(hw * sr, 8, 6), km.sporeSac, sx, sy, sz, 0, 0, 0, 1.15, 0.92, 0.9);
    glows.push(s);
  }
  addBoneRibCage(body, hl * 0.48, -hl * 0.58, 5, 0.3, (t) => hw * (0.58 + Math.sin(t * Math.PI) * 0.48), (t) => 2.2 + Math.sin(t * Math.PI) * 2.2, 0.65, km.bone);
  addDorsalCrestBlades(body, hl * 0.32, -hl * 0.58, 5, 2.0, 0.85, 2.2, km.bone);
  // Swept pterosaur bone wings + trailing ovipositor tentacles
  const lead = (s: number): Array<[number, number, number]> => [[hl * 0.3, 0.9, s * hw * 0.32], [hl * 0.12, 2.2, s * hw * 1.12], [-hl * 0.42, 1.1, s * hw * 1.38]];
  const trail = (s: number): Array<[number, number, number]> => [[hl * 0.08, 0.8, s * hw * 0.42], [-hl * 0.36, 0.6, s * hw * 0.88], [-hl * 0.68, 0.2, s * hw * 0.96]];
  for (const s of [-1, 1]) {
    body.add(makeBladedCurve(lead(s), 0.72, 0.14, 0.42, 0.1, km.bone, 8));
    body.add(makeBladedCurve(trail(s), 0.42, 0.1, 0.25, 0.08, km.darkBone, 6));
    body.add(makeScallopedWing(lead(s), trail(s), 1.0, km.membrane, 7));
    addTentacle(body, -hl * 0.48, -0.5, s * hw * 0.26, -hl * 0.72, -1.6, s * hw * 0.34, 0.34, km.flesh, s * 1.8, glows);
  }
  addVioletExhaust(body, -hl * 0.72, 0.25, [0], 0.85, glows);
}

/** Kel-Rak — Grapple-Cutter: fierce praying-mantis / stag-beetle hunter with giant 2-joint scythes, splayed legs & stinger tail! */
function buildKelRakCorv(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Hunched armored insect thorax (broad for turrets at [0.47, ±0.38]) -> pinched waist -> spiked abdomen!
  addSegmentedBody(
    body,
    [
      [hl * 0.42, hl * 0.56, hw * 0.76, 5.2, 0.2, -2.4],
      [-hl * 0.04, hl * 0.3, hw * 0.42, 3.2, 0.0, -1.6],
      [-hl * 0.52, hl * 0.68, hw * 0.72, 5.0, 0.2, -2.2],
    ],
    km.obsidian,
    km.chitin,
  );
  addAngularScutes(body, hl * 0.38, -hl * 0.66, 4, (t) => hw * (0.78 - t * 0.14), () => 2.2, (t) => 3.4 - t * 0.6, km.chitin, 0.24);
  addSkullHead(body, hl * 0.52, 0.8, hl * 0.44, hw * 0.52, 3.2, glows, { jawOpen: 0.48, fangs: 3 });
  addDorsalCrestBlades(body, hl * 0.28, -hl * 0.72, 5, 4.2, 1.35, 3.8, km.bone);

  // Massive beefy 2-joint praying-mantis scythe forelegs!
  addSymJointedLimb(body, [hl * 0.34, 0.6, hw * 0.56], [hl * 0.78, 1.8, hw * 1.18], [hl * 1.28, -0.4, hw * 0.22], 1.75, km.darkBone, km.bone, true, 2);
  addSymJointedLimb(body, [hl * 0.16, -0.2, hw * 0.48], [hl * 0.12, 1.0, hw * 1.12], [-hl * 0.18, -2.6, hw * 1.24], 1.1, km.chitin, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.36, -0.2, hw * 0.5], [-hl * 0.54, 0.9, hw * 1.12], [-hl * 0.88, -2.4, hw * 1.14], 1.05, km.chitin, km.bone, true);

  addSerratedTail(body, [[-hl * 0.76, 0.8, 0], [-hl * 1.02, 3.0, 0], [-hl * 0.84, 6.2, 0]], 1.35, 0.28, 3, km.chitin, km.bone, glows);
  addSymTentacle(body, hl * 0.52, -0.6, hw * 0.34, hl * 0.34, -3.2, hw * 0.46, 0.54, km.flesh, 2.2, glows);
  addVioletExhaust(body, -hl * 0.84, 0.4, [-hw * 0.26, hw * 0.26], 0.98, glows);
}

/** Thrax — Siphon-Skiff: skeletal manta-spider horror with crested skull cowl, 6 arched spider legs & tentacle crown! */
function buildThrax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular narrow diamond-keel spine grounding both turrets at [0.6, 0] and [-0.5, 0]
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.88, hw * 0.34, 2.4, 0.4, -1.0],
      [hl * 0.32, hw * 0.48, 3.8, 0.6, -1.4],
      [-hl * 0.24, hw * 0.38, 3.2, 0.5, -1.2],
      [-hl * 0.82, hw * 0.28, 1.8, 0.2, -0.9],
    ]),
    km.bone,
  );
  addSkullHead(body, hl * 0.62, 0.6, hl * 0.42, hw * 0.36, 2.4, glows, { jawOpen: 0.38, fangs: 3 });

  // Sweeping angular bone manta-wings with translucent violet webbing (zero round pancake saucer!)
  const wLead = (s: number): Array<[number, number, number]> => [[hl * 0.52, 1.2, s * hw * 0.28], [hl * 0.14, 2.6, s * hw * 1.18], [-hl * 0.58, 0.8, s * hw * 1.08]];
  const wTrail = (s: number): Array<[number, number, number]> => [[hl * 0.1, 1.0, s * hw * 0.34], [-hl * 0.34, 1.0, s * hw * 0.78], [-hl * 0.78, 0.3, s * hw * 0.58]];
  for (const s of [-1, 1]) {
    body.add(makeBladedCurve(wLead(s), 1.05, 0.22, 0.55, 0.14, km.bone, 9));
    body.add(makeBladedCurve(wTrail(s), 0.65, 0.14, 0.35, 0.1, km.darkBone, 7));
    body.add(makeScallopedWing(wLead(s), wTrail(s), 1.8, km.membrane, 9));
  }

  // 6 long articulated spider-bone legs gripping downward & outward around a glowing purple organ core
  const core = addMesh(body, new THREE.SphereGeometry(hw * 0.24, 8, 6), km.sporeSac, 0, -0.4, 0);
  glows.push(core);
  for (let i = 0; i < 3; i++) {
    const x = hl * (0.34 - i * 0.38);
    addSymJointedLimb(body, [x, 0.4, hw * 0.28], [x - 0.8, 1.8, hw * 0.96], [x - 2.4, -4.6, hw * 1.14], 0.62, km.darkBone, km.bone, true);
  }
  for (let i = -2; i <= 2; i++) {
    addTentacle(body, -hl * 0.22, -0.6, i * hw * 0.18, -hl * 0.85, -4.8, i * hw * 0.22, 0.44, km.flesh, i * 1.9 + 2, glows);
  }
  addVioletExhaust(body, -hl * 0.84, 0.5, [0], 1.0, glows);
}

/** Mor-Vec — Breach-Spindle: centipede-raptor lance predator with split viper skull, pinched vertebrae, leg-spurs & whip tail! */
function buildMorVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Sharp angular pinched centipede-raptor segments (completely eliminates round worm beads!)
  addSegmentedBody(
    body,
    [
      [hl * 0.46, hl * 0.42, hw * 0.62, 2.8, 0.2, -1.3],
      [hl * 0.08, hl * 0.34, hw * 0.44, 2.4, 0.2, -1.1],
      [-hl * 0.28, hl * 0.44, hw * 0.68, 3.0, 0.2, -1.4], // turret [-0.33, 0] grounded here!
      [-hl * 0.68, hl * 0.38, hw * 0.38, 2.0, 0.1, -0.9],
    ],
    km.chitin,
    km.obsidian,
  );
  // Ferocious gaping T-Rex / viper skull prow with fangs & brow horns
  addSkullHead(body, hl * 0.54, 0.5, hl * 0.58, hw * 0.56, 2.8, glows, { jawOpen: 0.52, fangs: 4 });
  addDorsalCrestBlades(body, hl * 0.34, -hl * 0.72, 7, 2.4, 1.35, 3.8, km.bone);

  // 6 flared razor insectoid leg-spurs radiating sideways
  for (let i = 0; i < 3; i++) {
    const x = hl * (0.28 - i * 0.34);
    addSymJointedLimb(body, [x, 0.0, hw * 0.42], [x - 1.2, 0.8, hw * 1.18], [x - 4.2, -1.6, hw * 1.32], 0.68, km.darkBone, km.bone, true);
  }
  const mouth = addMesh(body, new THREE.SphereGeometry(hw * 0.22, 8, 6), km.sporeSac, hl * 0.52, 0.1, 0);
  glows.push(mouth);
  addSerratedTail(body, [[-hl * 0.82, 0.4, 0], [-hl * 1.12, 1.8, 0], [-hl * 1.38, 0.8, 0]], 0.95, 0.18, 4, km.chitin, km.bone, glows);
  addSymTentacle(body, hl * 0.54, -0.5, hw * 0.28, -2.5, -4.4, hw * 0.55, 0.32, km.violetDeep, 3.1, glows);
  addVioletExhaust(body, -hl * 0.88, 0.25, [0], 0.95, glows);
}

/** Zan — Tether-Skiff: skeletal pterosaur/dragon-wasp with hooked skull, pinched ribs, clawed bone wings & whip tendrils. */
function buildZan(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.46, hl * 0.48, hw * 0.32, 2.4, 0.2, -1.0],
      [0, hl * 0.34, hw * 0.22, 1.6, 0.1, -0.8],
      [-hl * 0.46, hl * 0.52, hw * 0.3, 2.2, 0.2, -1.0],
    ],
    km.bone,
    km.darkBone,
  );
  addSkullHead(body, hl * 0.56, 0.3, hl * 0.42, hw * 0.26, 2.0, glows, { jawOpen: 0.32, fangs: 2 });
  addBoneRibCage(body, hl * 0.34, -hl * 0.46, 5, 0.5, () => hw * 0.34, () => 2.5, 0.44, km.bone);

  const lead = (s: number): Array<[number, number, number]> => [
    [hl * 0.34, 1.1, s * hw * 0.22],
    [hl * 0.44, 4.8, s * hw * 0.96],
    [hl * 0.04, 2.6, s * hw * 1.54],
  ];
  const mid = (s: number): Array<[number, number, number]> => [
    [hl * 0.44, 4.8, s * hw * 0.96],
    [-hl * 0.04, 2.2, s * hw * 1.12],
    [-hl * 0.44, 0.8, s * hw * 1.28],
  ];
  const inner = (s: number): Array<[number, number, number]> => [
    [hl * 0.12, 1.6, s * hw * 0.34],
    [-hl * 0.28, 1.0, s * hw * 0.68],
    [-hl * 0.62, 0.2, s * hw * 0.78],
  ];
  for (const s of [-1, 1]) {
    body.add(makeBladedCurve(lead(s), 0.82, 0.16, 0.48, 0.12, km.bone, 9));
    body.add(makeBladedCurve(mid(s), 0.46, 0.12, 0.28, 0.08, km.darkBone, 7));
    body.add(makeBladedCurve(inner(s), 0.36, 0.1, 0.24, 0.08, km.darkBone, 6));
    body.add(makeScallopedWing(lead(s), mid(s), 1.3, km.membrane, 9));
    body.add(makeScallopedWing(mid(s), inner(s), 0.95, km.membrane, 8));
    // Elbow talon + trailing whip tentacles
    body.add(makeBladedCurve([[hl * 0.44, 4.8, s * hw * 0.96], [hl * 0.68, 6.2, s * hw * 1.04]], 0.45, 0.08, 0.3, 0.06, km.bone, 4));
    addTentacle(body, -hl * 0.14, 0.6, s * hw * 0.96, -hl * 0.38, -3.8, s * hw * 0.18, 0.28, km.flesh, s * 2.1, glows);
  }
  addSerratedTail(body, [[-hl * 0.72, 0.3, 0], [-hl * 1.05, -0.8, 0], [-hl * 1.24, 0.4, 0]], 0.68, 0.14, 3, km.darkBone, km.bone);
  addVioletExhaust(body, -hl * 0.84, 0.4, [0], 0.9, glows);
}

/** Chor — Echo-Prow: angular horned mantis-stalker with tuning-fork skull mandibles, cyclops violet eye & chitin legs! */
function buildChor(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular pinched mantis torso + forward bridge grounding turret at [0.64, 0] and [-0.36, 0]
  addSegmentedBody(
    body,
    [
      [hl * 0.52, hl * 0.52, hw * 0.44, 2.2, 0.0, -1.2],
      [hl * 0.08, hl * 0.46, hw * 0.76, 3.2, 0.2, -1.6],
      [-hl * 0.44, hl * 0.58, hw * 0.56, 2.6, 0.1, -1.3],
    ],
    km.bone,
    km.obsidian,
  );
  addSymBlade(
    body,
    [
      [hl * 0.16, 0.3, hw * 0.62],
      [hl * 0.72, 0.5, hw * 0.44],
      [hl * 1.18, 0.05, hw * 0.14],
    ],
    1.28,
    0.16,
    0.66,
    0.12,
    km.bone,
    8,
  );
  addDorsalCrestBlades(body, hl * 0.08, -hl * 0.7, 5, 2.0, 1.25, 3.8, km.bone);
  const eye = addMesh(body, new THREE.SphereGeometry(hw * 0.3, 10, 8), km.sporeSac, hl * 0.1, 2.1, 0, 0, 0, 0, 1.25, 0.85, 0.85);
  glows.push(eye);
  addSymJointedLimb(body, [hl * 0.12, -0.2, hw * 0.62], [hl * 0.24, 1.4, hw * 1.28], [hl * 0.66, -1.2, hw * 1.04], 0.74, km.chitin, km.bone, true, 1);
  addSymJointedLimb(body, [-hl * 0.36, -0.2, hw * 0.46], [-hl * 0.54, 1.0, hw * 1.08], [-hl * 0.88, -1.8, hw * 0.96], 0.68, km.chitin, km.bone, true);
  for (let i = 0; i < 3; i++) {
    addSymTentacle(body, -hl * 0.28 - i * 1.8, 0.2, hw * (0.48 + i * 0.08), -hl * 0.52, -0.9 - i * 0.7, hw * (0.58 - i * 0.1), 0.32, km.violetDeep, i * 1.5, glows);
  }
  addVioletExhaust(body, -hl * 0.82, 0.2, [0], 0.96, glows);
}

/** Sil — Slag-Skimmer: horseshoe-crab / triceratops dread-beetle with broad skull frill, crusher claws & furnace maw! */
function buildSil(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular beveled skull-frill head shield (turret [0.53, 0] grounded cleanly!) -> pinched waist -> spiked tail
  addSegmentedBody(
    body,
    [
      [hl * 0.44, hl * 0.6, hw * 0.94, 4.4, 0.4, -2.2],
      [-hl * 0.08, hl * 0.36, hw * 0.62, 3.4, 0.2, -1.8],
      [-hl * 0.54, hl * 0.58, hw * 0.84, 3.8, 0.2, -2.0],
    ],
    km.obsidian,
    km.chitin,
  );
  addAngularScutes(body, hl * 0.5, -hl * 0.64, 4, (t) => hw * (0.98 - t * 0.24), () => 2.2, (t) => 2.8 - t * 0.6, km.bone, 0.22);

  // Massive articulated crab crusher claws gripping inward around glowing furnace vortex
  addSymJointedLimb(body, [hl * 0.36, 0.3, hw * 0.82], [hl * 0.78, 1.0, hw * 1.24], [hl * 1.18, -0.3, hw * 0.3], 1.38, km.darkBone, km.bone, true, 2);
  addSymJointedLimb(body, [-hl * 0.16, -0.2, hw * 0.68], [-hl * 0.26, 0.8, hw * 1.32], [-hl * 0.6, -2.4, hw * 1.22], 0.82, km.chitin, km.bone, true);
  addMesh(body, new THREE.TorusGeometry(hw * 0.32, 0.95, 6, 12), km.flesh, hl * 0.56, 0.2, 0, 0, Math.PI * 0.5, 0);
  const furnace = addMesh(body, new THREE.CircleGeometry(hw * 0.3, 16), km.vortex, hl * 0.62, 0.2, 0, 0, Math.PI * 0.5, 0);
  furnace.userData.isNonDeck = true;
  glows.push(furnace);
  addSerratedTail(body, [[-hl * 0.8, 0.4, 0], [-hl * 1.1, 0.8, 0], [-hl * 1.32, 1.8, 0]], 1.0, 0.22, 3, km.darkBone, km.bone);
  addSymTentacle(body, hl * 0.48, -0.8, hw * 0.38, hl * 0.32, -2.8, hw * 0.3, 0.38, km.flesh, 2.0, glows);
  addVioletExhaust(body, -hl * 0.84, 0.4, [-hw * 0.38, hw * 0.38], 1.1, glows);
}

/** Kel — Spore-Gunship: ankylosaur / bombardier-beetle monster with spiked shoulders, exposed sacs, legs & tail club! */
function buildKel(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.46, hl * 0.56, hw * 0.82, 3.6, 0.2, -1.8], // grounds [0.45, ±0.46]
      [-hl * 0.04, hl * 0.32, hw * 0.52, 2.6, 0.0, -1.4],
      [-hl * 0.52, hl * 0.62, hw * 0.72, 3.4, 0.2, -1.7], // grounds [-0.55, 0]
    ],
    km.chitin,
    km.bone,
  );
  addSkullHead(body, hl * 0.56, 0.4, hl * 0.46, hw * 0.56, 2.6, glows, { jawOpen: 0.36, fangs: 3 });
  addDorsalCrestBlades(body, hl * 0.32, -hl * 0.66, 5, 3.0, 1.25, 3.4, km.bone);
  for (const s of [-1, 1]) {
    const sac1 = addMesh(body, new THREE.SphereGeometry(hw * 0.32, 8, 6), km.sporeSac, hl * 0.14, -1.0, s * hw * 0.62, 0, 0, 0, 1.2, 0.9, 0.94);
    const sac2 = addMesh(body, new THREE.SphereGeometry(hw * 0.24, 8, 6), km.sporeSac, -hl * 0.24, -0.9, s * hw * 0.58, 0, 0, 0, 1.1, 0.85, 0.9);
    glows.push(sac1, sac2);
  }
  addSymJointedLimb(body, [hl * 0.24, 0.0, hw * 0.68], [hl * 0.32, 1.2, hw * 1.26], [hl * 0.54, -2.2, hw * 1.18], 0.82, km.darkBone, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.36, 0.0, hw * 0.58], [-hl * 0.52, 1.0, hw * 1.16], [-hl * 0.78, -2.4, hw * 1.08], 0.78, km.darkBone, km.bone, true);
  // Spiked ankylosaur bone tail club
  addSerratedTail(body, [[-hl * 0.78, 0.4, 0], [-hl * 1.08, 0.8, 0], [-hl * 1.26, 1.2, 0]], 1.05, 0.55, 2, km.darkBone, km.bone);
  addMesh(body, new THREE.DodecahedronGeometry(hw * 0.26, 0), km.bone, -hl * 1.28, 1.2, 0);
  addVioletExhaust(body, -hl * 0.82, 0.4, [-hw * 0.28, hw * 0.28], 1.05, glows);
}

/** Oss — Graft-Tender: skeletal deep-sea squid / rib-spider tender with crested skull, caged purple heart & 8 repair tentacles! */
function buildOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular narrow skeletal spine cradling the glowing organ heart (turret [0, 0] grounded!)
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.72, hw * 0.42, 2.2, 0.2, -1.0],
      [hl * 0.16, hw * 0.56, 2.6, 0.0, -1.4],
      [-hl * 0.42, hw * 0.44, 1.8, -0.2, -1.2],
      [-hl * 0.68, hw * 0.26, 1.2, -0.2, -0.8],
    ]),
    km.flesh,
  );
  addSkullHead(body, hl * 0.54, 0.4, hl * 0.38, hw * 0.42, 2.2, glows, { jawOpen: 0.32, fangs: 2 });
  const organ = addMesh(body, new THREE.SphereGeometry(hw * 0.46, 10, 8), km.sporeSac, hl * 0.04, 1.0, 0, 0, 0, 0, 1.38, 0.94, 0.92);
  glows.push(organ);
  addBoneRibCage(body, hl * 0.56, -hl * 0.48, 5, 0.8, (t) => hw * (0.68 + Math.sin(t * Math.PI) * 0.44), (t) => 3.0 + Math.sin(t * Math.PI) * 2.6, 0.78, km.bone);

  // 6 jointed spider-bone limbs wrapping outward
  for (let i = 0; i < 3; i++) {
    const x = hl * (0.3 - i * 0.36);
    addSymJointedLimb(body, [x, 0.4, hw * 0.44], [x + 0.6, 2.2, hw * 1.12], [x + 1.4, -3.4, hw * 1.22], 0.65, km.darkBone, km.bone, true);
  }
  // 8 long writhing repair tentacles with glowing violet spore bulbs
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const z0 = Math.sin(a) * hw * 0.44;
    const y0 = Math.cos(a) * 1.3;
    addTentacle(body, -hl * 0.42, y0, z0, -hl * 1.08, y0 * 1.1 - 1.4, z0 * 1.25, 0.52, km.flesh, i * 1.7, glows);
  }
  addVioletExhaust(body, -hl * 0.58, 0.25, [0], 0.95, glows);
}

// =============================================================================
// SHEET 2: FRIGATES, DESTROYERS & CRUISERS (image_bcf2d2e6.png)
// =============================================================================

/** Vor-Kath — Spire Frigate: long-jawed spinosaurus / locust spire beast with jagged sail, pinched waist & raptor limbs. */
function buildVorKath(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.48, hl * 0.44, hw * 0.58, 3.8, 0.2, -2.0],
      [hl * 0.04, hl * 0.42, hw * 0.96, 4.8, 0.4, -2.4], // grounds [0.06, ±0.57]
      [-hl * 0.42, hl * 0.34, hw * 0.48, 3.2, 0.2, -1.8],
      [-hl * 0.72, hl * 0.44, hw * 0.64, 3.8, 0.2, -2.0], // grounds [-0.61, 0]
    ],
    km.chitin,
    km.obsidian,
  );
  addSkullHead(body, hl * 0.56, 0.6, hl * 0.58, hw * 0.48, 3.4, glows, { jawOpen: 0.46, fangs: 4, snoutNarrow: 0.22 });
  body.add(makeBladedCurve([[hl * 0.3, 0.8, 0], [hl * 1.18, 0.15, 0]], 1.65, 0.16, 0.85, 0.12, km.bone, 8));
  addDorsalCrestBlades(body, hl * 0.32, -hl * 0.76, 7, 3.0, 2.1, 7.6, km.bone);
  body.add(makeBladedCurve([[hl * 0.1, -1.6, 0], [-hl * 0.48, -5.6, 0]], 1.3, 0.14, 0.48, 0.1, km.darkBone, 6, ALT_Z));
  addSymJointedLimb(body, [hl * 0.16, 0.2, hw * 0.76], [hl * 0.46, 1.8, hw * 1.38], [hl * 0.98, -1.8, hw * 0.92], 1.15, km.darkBone, km.bone, true, 2);
  addSymJointedLimb(body, [-hl * 0.5, 0.0, hw * 0.48], [-hl * 0.68, 1.4, hw * 1.18], [-hl * 0.98, -2.4, hw * 1.04], 0.98, km.darkBone, km.bone, true);
  addSymTentacle(body, -hl * 0.34, -1.1, hw * 0.52, -hl * 0.72, -4.8, hw * 0.52, 0.62, km.flesh, 2.5, glows);
  addVioletExhaust(body, -hl * 0.9, 0.4, [-hw * 0.28, hw * 0.28], 1.38, glows);
}

/** Khor-Vec — Spine Destroyer: centipede-raptor spine destroyer with 8 sweeping leg-blades, huge stegosaur spines & forked tail! */
function buildKhorVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.56, hl * 0.4, hw * 0.42, 3.0, 0.2, -1.6],
      [hl * 0.2, hl * 0.4, hw * 0.62, 3.8, 0.3, -1.9], // grounds [0.22, 0]
      [-hl * 0.24, hl * 0.46, hw * 0.88, 4.2, 0.3, -2.2], // grounds [-0.26, ±0.53]
      [-hl * 0.64, hl * 0.46, hw * 0.8, 3.8, 0.2, -2.0], // grounds [-0.61, 0]
    ],
    km.chitin,
    km.obsidian,
  );
  addSkullHead(body, hl * 0.62, 0.4, hl * 0.56, hw * 0.36, 2.8, glows, { jawOpen: 0.48, fangs: 4, snoutNarrow: 0.2 });
  addDorsalCrestBlades(body, hl * 0.46, -hl * 0.84, 10, 2.6, 2.2, 8.2, km.bone);

  // 8 long sweeping jointed centipede leg-blades flaring wider toward stern
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const x = hl * (0.42 - t * 0.94);
    const zReach = hw * (0.86 + t * 0.54);
    addSymJointedLimb(body, [x, 0.2, hw * 0.36], [x - 1.8, 2.0 + t * 1.4, zReach * 0.88], [x - 7.8, -1.6, zReach * 1.24], 0.95, km.darkBone, km.bone, true);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const fx = 0.28 - i * 0.26;
      const pore = addMesh(body, new THREE.SphereGeometry(0.95, 7, 6), km.sporeSac, hl * fx, 1.8, s * hw * (0.3 + i * 0.14));
      glows.push(pore);
    }
  }
  addSerratedTail(body, [[-hl * 0.86, 0.6, 0.6], [-hl * 1.18, 2.2, 2.6], [-hl * 1.38, 1.4, 4.2]], 1.0, 0.2, 3, km.darkBone, km.bone, glows);
  addSerratedTail(body, [[-hl * 0.86, 0.6, -0.6], [-hl * 1.18, 2.2, -2.6], [-hl * 1.38, 1.4, -4.2]], 1.0, 0.2, 3, km.darkBone, km.bone, glows);
  addVioletExhaust(body, -hl * 0.92, 0.4, [-hw * 0.26, 0, hw * 0.26], 1.4, glows);
}

/** Zul-Trax — Rift Cruiser: iconic tilted spiked bone rift ring clutched by a skeletal scorpion-drake spine & tentacles! */
function buildZulTrax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  const ringR = hw * 0.88;
  const ringY = 3.2;
  const ringX = hl * 0.26;
  const tilt = -0.82;

  // Angular pinched skeletal drake spine grounding all 4 turrets cleanly
  addSegmentedBody(
    body,
    [
      [hl * 0.26, hl * 0.36, hw * 0.44, 3.2, -0.2, -2.0], // grounds [0.27, 0]
      [-hl * 0.28, hl * 0.44, hw * 0.72, 3.8, -0.2, -2.2], // grounds [-0.32, ±0.41]
      [-hl * 0.68, hl * 0.44, hw * 0.5, 3.0, -0.4, -1.8], // grounds [-0.64, 0]
    ],
    km.chitin,
    km.obsidian,
  );
  // Grasping bone drake claws hugging the tilted vortex ring
  addSymJointedLimb(body, [-hl * 0.1, 0.8, hw * 0.64], [ringX - 2.0, 3.8, hw * 1.12], [ringX + hl * 0.22, ringY + 2.8, hw * 0.84], 1.8, km.darkBone, km.bone, true, 2);

  // Tilted spiked bone rift ring + swirling vortex
  const ringGroup = new THREE.Group();
  ringGroup.position.set(ringX, ringY, 0);
  ringGroup.rotation.z = tilt;
  addMesh(ringGroup, new THREE.TorusGeometry(ringR, 3.2, 8, 28), km.bone, 0, 0, 0, 0, Math.PI * 0.5, 0);
  addMesh(ringGroup, new THREE.TorusGeometry(ringR * 1.12, 1.35, 6, 22), km.darkBone, -2.2, 0, 0, 0, Math.PI * 0.5, 0);
  addMesh(ringGroup, new THREE.TorusGeometry(ringR * 0.82, 0.75, 6, 24), km.violetDeep, 0.4, 0, 0, 0, Math.PI * 0.5, 0);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    addMesh(ringGroup, new THREE.ConeGeometry(1.5, 6.8, 5), i % 2 === 0 ? km.bone : km.darkBone, -0.4, Math.sin(a) * (ringR + 3.0), Math.cos(a) * (ringR + 3.0), Math.PI * 0.5 - a, 0, 0);
  }
  const vortex = addMesh(ringGroup, new THREE.CircleGeometry(ringR * 0.84, 32), km.vortex, 0, 0, 0, 0, Math.PI * 0.5, 0);
  vortex.castShadow = false;
  vortex.userData.isNonDeck = true;
  body.add(ringGroup);

  addBoneRibCage(body, -hl * 0.14, -hl * 0.74, 4, 2.2, (t) => hw * (0.62 - t * 0.24), (t) => 6.0 - t * 2.2, 1.4, km.bone);
  addDorsalCrestBlades(body, -hl * 0.2, -hl * 0.84, 4, 2.8, 1.9, 5.8, km.chitin);
  addSymTentacle(body, -hl * 0.36, -0.6, hw * 0.44, -hl * 0.76, -5.8, hw * 0.54, 0.78, km.flesh, 1.5, glows);
  addVioletExhaust(body, -hl * 0.92, 1.2, [-hw * 0.2, 0, hw * 0.2], 1.65, glows);
}

/** Gor-Eth — Siege Cruiser: T-Rex / snapping-turtle siege beast with gaping fanged jaws around vortex throat & spiked pauldrons! */
function buildGorEth(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Muscular pinched armored dinosaur torso
  addSegmentedBody(
    body,
    [
      [hl * 0.28, hl * 0.54, hw * 0.92, 6.8, 0.6, -3.4],
      [-hl * 0.2, hl * 0.38, hw * 0.64, 5.6, 0.4, -2.8],
      [-hl * 0.64, hl * 0.56, hw * 0.86, 6.2, 0.4, -3.2],
    ],
    km.obsidian,
    km.chitin,
  );
  // Broad spiked shoulder pauldrons grounding forward turrets at [0.22, ±0.73]
  addArmorShoulder(body, hl * 0.22, hw * 0.88, hl * 0.38, hw * 0.42, 1.8, 4.6, km.chitin, km.bone);
  addDorsalCrestBlades(body, hl * 0.22, -hl * 0.78, 6, 5.6, 2.4, 5.8, km.bone);

  // Colossal hinged upper + lower skull jaws framing the roaring violet siege vortex!
  addMesh(
    body,
    makeAngularHull([
      [hl * 1.02, hw * 0.52, 6.8, 2.8, 1.6],
      [hl * 0.68, hw * 0.84, 7.6, 2.6, 1.2],
      [hl * 0.34, hw * 0.88, 7.0, 2.2, 1.0],
    ]),
    km.bone,
  );
  addSymBlade(body, [[hl * 0.42, 0.2, hw * 0.62], [hl * 0.84, -2.6, hw * 0.58], [hl * 1.04, -1.6, hw * 0.14]], 2.1, 0.28, 1.2, 0.18, km.darkBone, 8);
  // Rows of serrated jaw fangs
  for (let i = 0; i < 4; i++) {
    const fx = hl * (0.56 + i * 0.11);
    const fz = hw * (0.62 - i * 0.08);
    addSymBlade(body, [[fx, 2.4, fz], [fx + 0.6, 0.4, fz * 0.94]], 0.55, 0.08, 0.38, 0.06, km.bone, 4, ALT_X);
  }
  addMesh(body, new THREE.TorusGeometry(hw * 0.48, 2.1, 8, 16), km.flesh, hl * 0.68, 1.2, 0, 0, Math.PI * 0.5, 0);
  const mawCore = addMesh(body, new THREE.CircleGeometry(hw * 0.46, 20), km.vortex, hl * 0.6, 1.2, 0, 0, Math.PI * 0.5, 0);
  mawCore.userData.isNonDeck = true;
  glows.push(mawCore);

  // Heavy clawed raptor side limbs + fiery stern vents
  addSymJointedLimb(body, [hl * 0.1, 0.6, hw * 0.82], [hl * 0.18, 2.6, hw * 1.4], [hl * 0.46, -4.4, hw * 1.32], 1.7, km.darkBone, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.46, 0.4, hw * 0.74], [-hl * 0.62, 2.2, hw * 1.32], [-hl * 0.9, -4.2, hw * 1.18], 1.55, km.darkBone, km.bone, true);
  addSymTentacle(body, hl * 0.36, -1.6, hw * 0.58, hl * 0.24, -6.4, hw * 0.54, 0.88, km.flesh, 1.8, glows);
  addVioletExhaust(body, -hl * 0.9, 1.3, [-hw * 0.4, 0, hw * 0.4], 1.85, glows, km.emberGlow);
}

/** Vex — Flak Frigate: horned triceratops / mantis-bloom flak beast with flared bone neck-frill shields & insect leg-blades! */
function buildVex(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular armored body + broad flank ledges grounding all 4 turrets ([0.4, ±0.48], [-0.47, ±0.48])
  addSegmentedBody(
    body,
    [
      [hl * 0.38, hl * 0.52, hw * 0.86, 4.2, 0.2, -2.0],
      [-hl * 0.08, hl * 0.32, hw * 0.56, 3.2, 0.0, -1.6],
      [-hl * 0.5, hl * 0.56, hw * 0.82, 3.8, 0.2, -1.8],
    ],
    km.chitin,
    km.obsidian,
  );
  addSkullHead(body, hl * 0.56, 0.4, hl * 0.44, hw * 0.48, 2.6, glows, { jawOpen: 0.4, fangs: 3 });

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const node = addMesh(body, new THREE.SphereGeometry(hw * 0.14, 7, 6), km.sporeSac, Math.cos(a) * hl * 0.32, 2.4, Math.sin(a) * hw * 0.48);
    glows.push(node);
  }
  const petalDirs: Array<[number, number, number, number]> = [
    [hl * 0.16, 0.75, 0.34, 1.02],
    [hl * 0.16, -0.75, 0.34, 1.02],
    [-hl * 0.24, 1.25, 0.3, 1.08],
    [-hl * 0.24, -1.25, 0.3, 1.08],
    [-hl * 0.46, 2.35, 0.26, 0.96],
    [-hl * 0.46, -2.35, 0.26, 0.96],
  ];
  for (const [px, yaw, lift, lenMult] of petalDirs) {
    const p = makeCurvedPetal(hl * 0.68 * lenMult, hw * 0.46, 3.2, 6.8, 1.8, km.bone);
    p.position.set(px, 1.4, 0);
    p.rotation.set(0, yaw, lift);
    body.add(p);
  }
  addSymJointedLimb(body, [hl * 0.2, 0.2, hw * 0.76], [hl * 0.32, 1.4, hw * 1.32], [hl * 0.68, -2.6, hw * 1.2], 1.05, km.darkBone, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.38, 0.2, hw * 0.7], [-hl * 0.56, 1.4, hw * 1.24], [-hl * 0.9, -2.6, hw * 1.08], 0.96, km.darkBone, km.bone, true);
  addSerratedTail(body, [[-hl * 0.76, 0.5, 0], [-hl * 1.08, 1.8, 0], [-hl * 1.26, 3.2, 0]], 1.2, 0.24, 3, km.chitin, km.bone);
  addVioletExhaust(body, -hl * 0.85, 0.4, [-hw * 0.3, hw * 0.3], 1.4, glows);
}

/** Mor-Yik — Scythe Destroyer: hunched praying-mantis / pterosaur scythe predator with giant 2-joint serrated scythes & scorpion tail! */
function buildMorYik(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.24, hl * 0.5, hw * 0.74, 7.6, 0.6, -3.6], // grounds [0.14, ±0.39]
      [-hl * 0.2, hl * 0.34, hw * 0.46, 5.2, 0.2, -2.4],
      [-hl * 0.6, hl * 0.56, hw * 0.66, 6.8, 0.4, -3.2], // grounds [-0.57, 0]
    ],
    km.obsidian,
    km.chitin,
  );
  addAngularScutes(body, hl * 0.24, -hl * 0.62, 4, (t) => hw * (0.72 - t * 0.14), () => 3.2, (t) => 5.0 - t * 1.0, km.chitin, 0.22);
  addSkullHead(body, hl * 0.36, 1.4, hl * 0.44, hw * 0.4, 3.8, glows, { jawOpen: 0.56, fangs: 3 });

  // COLOSSAL thick broad crescent praying-mantis scythe blades matching card!
  addSymJointedLimb(body, [hl * 0.04, 1.0, hw * 0.56], [hl * 0.36, 2.4, hw * 1.38], [hl * 1.18, -0.4, hw * 0.34], 4.2, km.darkBone, km.bone, true, 3);
  addSymJointedLimb(body, [-hl * 0.32, 0.4, hw * 0.48], [-hl * 0.56, 2.2, hw * 1.16], [-hl * 0.94, -3.2, hw * 1.08], 2.2, km.chitin, km.bone, true);

  // Soaring sickle dorsal fin + curving venomous scorpion tail!
  body.add(makeBladedCurve([[hl * 0.14, 4.4, 0], [-hl * 0.34, 14.8, 0], [-hl * 0.84, 7.2, 0]], 3.2, 0.28, 1.15, 0.18, km.chitin, 9, ALT_Z));
  addSerratedTail(body, [[-hl * 0.82, 1.0, 0], [-hl * 1.2, 5.2, 0], [-hl * 0.92, 11.4, 0]], 2.3, 0.42, 4, km.darkBone, km.bone, glows);
  addSymTentacle(body, -hl * 0.4, -1.0, hw * 0.36, -hl * 0.72, -6.8, hw * 0.5, 1.05, km.flesh, 2.2, glows);
  addVioletExhaust(body, -hl * 0.82, 0.7, [-hw * 0.24, hw * 0.24], 1.65, glows);
}

/** Kel-Vec — Artillery Cruiser: brachiosaur / bombardier-beetle monster with tall arched mortar-neck, exposed sacs & clawed limbs! */
function buildKelVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.58, hl * 0.48, hw * 0.54, 3.8, 0.2, -2.0], // grounds [0.6, 0]
      [-hl * 0.08, hl * 0.58, hw * 0.96, 4.8, 0.4, -2.6], // grounds [-0.13, ±0.7]
      [-hl * 0.64, hl * 0.48, hw * 0.58, 3.6, 0.2, -2.0], // grounds [-0.64, 0]
    ],
    km.bone,
    km.chitin,
  );
  addSkullHead(body, hl * 0.66, 0.6, hl * 0.48, hw * 0.44, 3.0, glows, { jawOpen: 0.4, fangs: 3 });

  for (const s of [-1, 1]) {
    const sac = addMesh(body, new THREE.SphereGeometry(hw * 0.34, 9, 7), km.sporeSac, -hl * 0.14, 1.8, s * hw * 0.68, 0, 0, 0, 1.32, 0.95, 0.98);
    glows.push(sac);
  }
  // Tall arching ribbed brachiosaur bone artillery neck/mortar cannon!
  addBoneRibCage(body, hl * 0.46, -hl * 0.52, 5, 1.6, (t) => hw * (0.58 + Math.sin(t * Math.PI) * 0.42), () => 4.6, 1.05, km.bone);
  body.add(makeBladedCurve([[-hl * 0.26, 3.6, 0], [-hl * 0.22, 10.6, 0], [hl * 0.24, 13.8, 0]], 2.6, 1.45, 2.0, 1.25, km.darkBone, 10));
  const mortarTip = addMesh(body, new THREE.SphereGeometry(1.75, 8, 6), km.sporeSac, hl * 0.26, 13.8, 0);
  glows.push(mortarTip);

  addSymJointedLimb(body, [hl * 0.08, 0.2, hw * 0.78], [hl * 0.16, 2.0, hw * 1.4], [hl * 0.42, -3.6, hw * 1.28], 1.45, km.darkBone, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.48, 0.2, hw * 0.56], [-hl * 0.64, 1.8, hw * 1.24], [-hl * 0.92, -3.6, hw * 1.12], 1.32, km.darkBone, km.bone, true);
  addSerratedTail(body, [[-hl * 0.84, 0.6, 0], [-hl * 1.16, 1.6, 0], [-hl * 1.38, 2.6, 0]], 1.45, 0.3, 4, km.chitin, km.bone);
  addVioletExhaust(body, -hl * 0.9, 0.8, [-hw * 0.3, hw * 0.3], 1.6, glows);
}

/** Oss-Hull — Monitor Frigate: angular hammerhead shark / pterosaur bone frame with spiked wingtips & hanging tentacles! */
function buildOssHull(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  // Angular narrow hammerhead spine (grounds [0.65, 0], [-0.19, 0], [-0.65, 0]!)
  addSegmentedBody(
    body,
    [
      [hl * 0.52, hl * 0.52, hw * 0.34, 3.4, 0.2, -1.6],
      [-hl * 0.18, hl * 0.48, hw * 0.42, 3.8, 0.3, -1.8],
      [-hl * 0.64, hl * 0.48, hw * 0.32, 2.8, 0.1, -1.4],
    ],
    km.bone,
    km.darkBone,
  );
  addSkullHead(body, hl * 0.62, 0.4, hl * 0.44, hw * 0.28, 2.4, glows, { jawOpen: 0.34, fangs: 3 });

  // Sweeping angular hammerhead bone cross-wings with clawed tips!
  addSymBlade(body, [[-hl * 0.16, 0.8, hw * 0.28], [-hl * 0.2, 1.4, hw * 1.24], [hl * 0.18, 0.6, hw * 1.46]], 2.1, 0.28, 1.15, 0.18, km.bone, 10);
  addSymBlade(body, [[-hl * 0.28, 0.8, hw * 1.18], [-hl * 0.48, 4.6, hw * 1.18]], 1.0, 0.16, 0.55, 0.1, km.darkBone, 6, ALT_Z);
  addDorsalCrestBlades(body, hl * 0.12, -hl * 0.66, 4, 2.4, 1.6, 4.6, km.chitin);

  const bulbs: Array<[number, number, number]> = [
    [hl * 0.36, 0, 0.19],
    [-hl * 0.2, hw * 0.88, 0.2],
    [-hl * 0.2, -hw * 0.88, 0.2],
    [-hl * 0.24, 0, 0.22],
  ];
  for (const [bx, bz, br] of bulbs) {
    addMesh(body, new THREE.TorusGeometry(hw * br * 1.05, 0.55, 6, 12), km.darkBone, bx, 2.2, bz, Math.PI * 0.5, 0, 0);
    const b = addMesh(body, new THREE.SphereGeometry(hw * br, 8, 6), km.sporeSac, bx, 1.85, bz, 0, 0, 0, 1.15, 0.68, 0.92);
    glows.push(b);
  }
  addSymTentacle(body, hl * 0.14, -0.8, hw * 0.28, -hl * 0.54, -5.8, hw * 0.34, 0.58, km.flesh, 2.1, glows);
  addSymTentacle(body, -hl * 0.24, -0.6, hw * 0.86, -hl * 0.42, -5.2, hw * 0.24, 0.48, km.flesh, 3.6, glows);
  addVioletExhaust(body, -hl * 0.88, 0.4, [0], 1.4, glows);
}

/** Mal-Gor — Breaker Destroyer: pachycephalosaur / stag-beetle battering ram with domed skull-crown, ramming claws & tail club! */
function buildMalGor(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.3, hl * 0.52, hw * 0.9, 6.8, 0.6, -3.4],
      [-hl * 0.18, hl * 0.36, hw * 0.6, 5.2, 0.2, -2.8],
      [-hl * 0.64, hl * 0.54, hw * 0.84, 5.8, 0.2, -3.0],
    ],
    km.obsidian,
    km.chitin,
  );
  addArmorShoulder(body, hl * 0.22, hw * 0.88, hl * 0.38, hw * 0.4, 2.0, 4.6, km.chitin, km.bone);

  // Colossal angular bone anvil-skull battering-ram prow + flaring stag horns
  addMesh(
    body,
    makeAngularHull([
      [hl * 1.06, hw * 0.48, 5.6, 1.8, 0.2],
      [hl * 0.78, hw * 0.86, 7.6, 1.4, -0.4],
      [hl * 0.36, hw * 0.94, 7.0, 1.0, -0.8],
    ]),
    km.bone,
  );
  addSymBlade(body, [[hl * 0.44, 2.4, hw * 0.78], [hl * 0.98, 1.2, hw * 1.06], [hl * 1.22, -0.4, hw * 0.42]], 2.1, 0.26, 1.15, 0.16, km.bone, 9);
  addDorsalCrestBlades(body, hl * 0.2, -hl * 0.74, 5, 5.8, 2.4, 5.4, km.darkBone);

  for (const s of [-1, 1]) {
    const seam = addMesh(body, new THREE.BoxGeometry(hl * 0.9, 1.05, 1.1), km.violetDeep, -hl * 0.14, 0.2, s * hw * 0.86);
    glows.push(seam);
  }
  addSymJointedLimb(body, [hl * 0.14, 0.4, hw * 0.8], [hl * 0.38, 2.2, hw * 1.38], [hl * 0.84, -3.2, hw * 1.2], 1.65, km.darkBone, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.48, 0.4, hw * 0.74], [-hl * 0.66, 1.8, hw * 1.28], [-hl * 0.96, -3.6, hw * 1.12], 1.45, km.darkBone, km.bone, true);
  addSerratedTail(body, [[-hl * 0.84, 0.8, 0], [-hl * 1.16, 1.6, 0], [-hl * 1.36, 2.2, 0]], 1.6, 0.85, 3, km.darkBone, km.bone);
  addMesh(body, new THREE.DodecahedronGeometry(hw * 0.28, 0), km.bone, -hl * 1.38, 2.2, 0);
  addVioletExhaust(body, -hl * 0.9, 1.0, [-hw * 0.36, hw * 0.36], 1.65, glows);
}

/** Zan-Vec — Escort Cruiser: winged dragon-centipede escort with pinched vertebrae, 6 sweeping insect legs & tentacles! */
function buildZanVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.52, hl * 0.44, hw * 0.44, 3.4, 0.2, -1.8], // grounds [0.5, 0]
      [0, hl * 0.46, hw * 0.62, 4.0, 0.3, -2.0], // grounds [0, ±0.32]
      [-hl * 0.56, hl * 0.5, hw * 0.48, 3.4, 0.2, -1.8], // grounds [-0.58, 0]
    ],
    km.chitin,
    km.obsidian,
  );
  addSkullHead(body, hl * 0.58, 0.4, hl * 0.48, hw * 0.38, 2.8, glows, { jawOpen: 0.44, fangs: 3 });

  // 6 dramatic sweeping backward-jointed bone centipede leg-wings!
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = hl * (0.42 - t * 1.02);
    const span = hw * (1.28 - Math.abs(t - 0.38) * 0.3);
    addSymJointedLimb(body, [x + 1.0, 1.0, hw * 0.34], [x - 1.6, 1.8, span * 0.8], [x - 7.8, -1.6, span * 1.18], 1.12, km.darkBone, km.bone, true);
    const glowNode = addMesh(body, new THREE.SphereGeometry(0.9, 6, 6), km.sporeSac, x, 1.6, 0);
    glows.push(glowNode);
  }
  addDorsalCrestBlades(body, hl * 0.38, -hl * 0.76, 7, 2.6, 1.65, 4.8, km.darkBone);
  addSymTentacle(body, -hl * 0.42, -0.4, hw * 0.34, -hl * 0.8, -4.6, hw * 0.48, 0.62, km.flesh, 2.8, glows);
  addVioletExhaust(body, -hl * 0.92, 0.5, [0], 1.5, glows);
}

// =============================================================================
// SHEET 3: CAPITAL SHIPS & LEVIATHANS (image_6bbae673.png)
// =============================================================================

/**
 * Vor-Oss — Cathedral Battlecruiser (BCR):
 * Living gothic rib-vault: elongated hollow spinal nave of 10 tall vertical flying-buttress
 * calcified bone-gray rib arches soaring around an exposed pulsing violet vascular conduit,
 * tall jagged ossified stern spires, and narrow circular/oval prow focus aperture.
 */
function buildVorOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~73
  const hw = unit.width * 0.5; // ~32

  // Low dark-basalt keel spine grounding the hollow rib-vault & all 6 turrets ([18,±14], [-16,±14], [-46,±10])
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.86, hw * 0.44, 2.2, -1.6, -5.8],
      [hl * 0.34, hw * 0.68, 2.8, -1.8, -6.6],
      [-hl * 0.24, hw * 0.72, 2.8, -1.8, -6.8],
      [-hl * 0.72, hw * 0.54, 2.4, -1.6, -6.0],
      [-hl * 0.96, hw * 0.34, 2.0, -1.2, -4.8],
    ]),
    km.obsidian,
  );
  // Deep dark occlusion nave floor inside the hollow arch cage
  addMesh(body, new THREE.BoxGeometry(hl * 1.56, 2.4, hw * 0.74), km.occlusion, -hl * 0.04, 1.8, 0);

  // Exposed pulsing muted violet-purple vascular spore-conduit & twisted sinew axis (NO solid metal tube!)
  const conduit = addMesh(body, new THREE.CylinderGeometry(hw * 0.14, hw * 0.17, hl * 1.56, 10), km.violetDeep, 0, 7.6, 0, 0, 0, Math.PI * 0.5);
  glows.push(conduit);
  addMesh(body, new THREE.CylinderGeometry(hw * 0.06, hw * 0.08, hl * 1.52, 8), km.violetGlow, 0, 7.8, 0, 0, 0, Math.PI * 0.5);
  addSinewCable(body, [hl * 0.78, 7.8, 2.8], [-hl * 0.78, 7.8, -2.8], 0.95, km.sinew, 0.4, 2);
  addSinewCable(body, [hl * 0.78, 7.4, -2.8], [-hl * 0.78, 7.4, 2.8], 0.95, km.sinew, 2.6, 2);

  // 10 Tall repeating vertical flying-buttress gothic bone rib-arches!
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const x = hl * (0.76 - t * 1.48);
    const flare = t > 0.72 ? 0.28 : Math.sin(t * Math.PI) * 0.18;
    const rz = hw * (0.74 + flare);
    const ry = 14.5 + (t > 0.65 ? (t - 0.65) * 34.0 : Math.sin(t * Math.PI) * 6.5);
    addSymBlade(
      body,
      [
        [x, -2.4, rz * 0.72],
        [x, 5.2, rz * 1.04],
        [x + 0.6, 6.2 + ry * 0.68, rz * 0.58],
        [x - 0.8, 6.8 + ry, 0],
      ],
      2.3,
      0.5,
      1.25,
      0.32,
      i % 2 === 0 ? km.bone : km.darkBone,
      9,
    );
    // Lateral flying buttress strut kicking out to lower keel
    if (i > 0 && i < 9 && i % 2 === 0) {
      addSinewCable(body, [x, 9.0, rz * 0.76], [x, -1.0, rz * 0.52], 0.65, km.sinew, i * 0.7, 1);
      addSinewCable(body, [x, 9.0, -rz * 0.76], [x, -1.0, -rz * 0.52], 0.65, km.sinew, i * 1.3, 1);
    }
  }

  // Tall jagged ossified cathedral spires crowning the stern
  for (const [sx, sz, sh] of [
    [-hl * 0.66, 0, 38.0],
    [-hl * 0.78, hw * 0.34, 29.0],
    [-hl * 0.78, -hw * 0.34, 29.0],
    [-hl * 0.52, hw * 0.24, 24.0],
    [-hl * 0.52, -hw * 0.24, 24.0],
  ] as const) {
    body.add(makeBladedCurve([[sx, 6.0, sz], [sx - 4.0, 6.0 + sh * 0.58, sz * 1.06], [sx - 8.5, 6.0 + sh, sz * 0.9]], 3.2, 0.28, 1.9, 0.22, km.bone, 7));
  }

  // Narrowed circular/oval prow ring aperture with bright-muted violet focus lens inside
  const prowX = hl * 0.88;
  const prowR = hw * 0.38;
  addMesh(body, new THREE.TorusGeometry(prowR, 2.2, 8, 18), km.bone, prowX, 6.4, 0, 0, Math.PI * 0.5, 0);
  addMesh(body, new THREE.TorusGeometry(prowR * 0.78, 1.2, 6, 16), km.occlusion, prowX - 2.0, 6.4, 0, 0, Math.PI * 0.5, 0);
  const lens = addMesh(body, new THREE.CircleGeometry(prowR * 0.72, 20), km.vortex, prowX - 1.2, 6.4, 0, 0, Math.PI * 0.5, 0);
  lens.userData.isNonDeck = true;
  glows.push(lens);

  addOrganicVentFilaments(body, -hl * 0.94, [3.2, -1.8], [-hw * 0.28, 0, hw * 0.28], 16.0, 1.7, glows);
}

/**
 * Gor-Trax — Brood Carrier (CV):
 * Living hollow husk-hive: swollen elongated open-mouthed barrel hull with gaping oval
 * forward launch tunnel framed by curved bone prongs & dark fibrous folds, repeating dry
 * chalk-bone side ribs cradling 6 pulsing muted violet translucent brood-sacs per flank,
 * stepped serrated basalt-and-bone dorsal spine, and thin trailing ventral tendrils.
 */
function buildGorTrax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~71
  const hw = unit.width * 0.5; // ~36

  // Swollen lower dark-basalt cradle & barrel hull grounding all 4 turrets ([26,±20], [-30,±22])
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.86, hw * 0.72, 6.8, -1.2, -9.2],
      [hl * 0.36, hw * 0.96, 9.2, -1.0, -11.4],
      [-hl * 0.14, hw * 0.94, 8.8, -1.0, -10.8],
      [-hl * 0.6, hw * 0.78, 7.0, -0.8, -8.4],
      [-hl * 0.92, hw * 0.42, 4.4, -0.4, -5.4],
    ]),
    km.obsidian,
  );
  // Broad flank shoulder shelves ensuring turrets sit cleanly inside hull volume
  addArmorShoulder(body, hl * 0.36, hw * 0.66, hl * 0.3, hw * 0.36, 1.2, 4.8, km.chitin, km.bone);
  addArmorShoulder(body, -hl * 0.42, hw * 0.68, hl * 0.32, hw * 0.36, 1.2, 4.8, km.chitin, km.bone);

  // Massive gaping oval forward launch tunnel framed by irregular curved chalk-bone prongs (NO wet gums/teeth!)
  const mawX = hl * 0.84;
  const mawR = hw * 0.62;
  addMesh(body, new THREE.TorusGeometry(mawR, 3.4, 8, 20), km.darkBone, mawX, 3.4, 0, 0, Math.PI * 0.5, 0, 1.0, 0.84, 1.0);
  const shroud = addMesh(body, new THREE.CylinderGeometry(mawR * 0.88, mawR * 0.56, 26.0, 18, 1, true), km.occlusion, mawX - 13.0, 3.4, 0, 0, 0, -Math.PI * 0.5);
  shroud.castShadow = false;
  shroud.scale.set(1.0, 1.0, 0.84);
  const throat = addMesh(body, new THREE.CircleGeometry(mawR * 0.54, 18), km.vortex, mawX - 14.0, 3.4, 0, 0, Math.PI * 0.5, 0);
  throat.userData.isNonDeck = true;
  glows.push(throat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.14;
    const ca = Math.cos(a);
    const sa = Math.sin(a) * 0.84;
    body.add(
      makeBladedCurve(
        [
          [mawX - 4.0, 3.4 + sa * mawR * 1.02, ca * mawR * 1.02],
          [mawX + 10.0, 3.4 + sa * mawR * 1.12, ca * mawR * 1.12],
          [mawX + 20.0 + (i % 2) * 5.0, 3.4 + sa * mawR * 0.88, ca * mawR * 0.88],
        ],
        3.2,
        0.55,
        2.0,
        0.4,
        i % 2 === 0 ? km.bone : km.darkBone,
        7,
      ),
    );
  }

  // Ribbed gestation flanks: 6 oversized translucent muted violet brood-sacs cradled beneath dry bone ribs per side!
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const rx = hl * (0.58 - t * 1.24);
    const env = 0.86 + Math.sin(t * Math.PI) * 0.24;
    for (const s of [-1, 1]) {
      const sac = addMesh(body, new THREE.SphereGeometry(hw * 0.24 * env, 8, 6), km.sporeSac, rx, 2.2, s * hw * 0.78 * env, 0, 0, 0, 1.18, 0.86, 0.88);
      if (i % 2 === 0) glows.push(sac);
    }
    // Dry matte chalk-bone arching rib curving over both flank sacs
    addSymBlade(
      body,
      [
        [rx, -8.2, hw * 0.62 * env],
        [rx - 1.5, 2.6, hw * 1.1 * env],
        [rx - 2.0, 13.8 * env, hw * 0.56 * env],
        [rx - 2.5, 16.4 * env, 0],
      ],
      2.6,
      1.1,
      1.6,
      0.7,
      i % 2 === 0 ? km.bone : km.darkBone,
      8,
    );
  }

  // Stepped serrated basalt-and-bone dorsal spine tapering to narrower stern
  addDorsalCrestBlades(body, hl * 0.56, -hl * 0.82, 7, 13.4, 2.8, 12.2, km.bone);

  // Thin organic mooring tendrils trailing softly below belly
  for (const [tx, tz] of [
    [hl * 0.36, hw * 0.42],
    [0, hw * 0.54],
    [-hl * 0.44, hw * 0.44],
  ] as const) {
    addSinewCable(body, [tx, -7.8, tz], [tx - 16.0, -18.5, tz * 1.14], 0.72, km.sinew, tx * 0.08, 1);
    addSinewCable(body, [tx, -7.8, -tz], [tx - 16.0, -18.5, -tz * 1.14], 0.72, km.sinew, -tx * 0.08, 1);
  }
  addOrganicVentFilaments(body, -hl * 0.9, [1.8, -2.0], [-hw * 0.3, 0, hw * 0.3], 15.0, 1.7, glows);
}

/** Kel-Rax — Siege Battlecruiser: colossal horned stag-beetle / dragon siege predator with MASSIVE curved pincers! */
function buildKelRax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;

  addSegmentedBody(
    body,
    [
      [hl * 0.24, hl * 0.54, hw * 0.94, 13.8, 0.6, -5.8],
      [-hl * 0.16, hl * 0.36, hw * 0.72, 11.2, 0.2, -4.6],
      [-hl * 0.62, hl * 0.56, hw * 0.88, 12.2, 0.4, -5.2],
    ],
    km.obsidian,
    km.chitin,
  );
  addAngularScutes(body, hl * 0.32, -hl * 0.74, 5, (t) => hw * (1.02 - t * 0.18), () => 4.2, (t) => 9.8 - t * 2.2, km.chitin, 0.26);
  addArmorShoulder(body, hl * 0.12, hw * 0.84, hl * 0.44, hw * 0.46, 2.6, 6.2, km.chitin, km.bone);
  addArmorShoulder(body, -hl * 0.56, hw * 0.68, hl * 0.34, hw * 0.36, 2.2, 5.4, km.chitin, km.bone);

  addSkullHead(body, hl * 0.42, 2.6, hl * 0.42, hw * 0.62, 6.4, glows, { jawOpen: 0.58, fangs: 4 });
  addDorsalCrestBlades(body, hl * 0.22, -hl * 0.74, 6, 11.4, 3.6, 11.8, km.bone);

  // COLOSSAL thick broad curved bone pincer-arms sweeping dramatically forward!
  addSymJointedLimb(body, [hl * 0.14, 1.8, hw * 0.84], [hl * 0.64, 3.8, hw * 1.44], [hl * 1.24, -0.4, hw * 0.24], 5.6, km.darkBone, km.bone, true, 3);
  addSymJointedLimb(body, [-hl * 0.16, 1.0, hw * 0.8], [-hl * 0.28, 3.4, hw * 1.44], [-hl * 0.58, -5.8, hw * 1.38], 3.4, km.chitin, km.bone, true);
  addSymJointedLimb(body, [-hl * 0.58, 1.0, hw * 0.7], [-hl * 0.8, 3.0, hw * 1.34], [-hl * 1.06, -5.2, hw * 1.18], 3.0, km.chitin, km.bone, true);

  addMesh(body, new THREE.TorusGeometry(hw * 0.36, 1.4, 7, 14), km.flesh, hl * 0.38, 2.2, 0, 0, Math.PI * 0.5, 0);
  const orb = addMesh(body, new THREE.SphereGeometry(hw * 0.28, 10, 8), km.sporeSac, hl * 0.38, 2.2, 0);
  glows.push(orb);
  addSerratedTail(body, [[-hl * 0.86, 1.6, 0], [-hl * 1.16, 3.0, 0], [-hl * 1.36, 4.8, 0]], 2.8, 0.52, 4, km.darkBone, km.bone, glows);
  addSymTentacle(body, hl * 0.36, -1.8, hw * 0.46, hl * 0.2, -9.2, hw * 0.54, 1.45, km.flesh, 2.6, glows);
  addVioletExhaust(body, -hl * 0.9, 1.3, [-hw * 0.42, 0, hw * 0.42], 2.1, glows);
}

/**
 * Thrax-Vec — Foundry Carrier (CV):
 * Living porous kiln-hull: broad chunky diamond-wedge carcass of matte pitted calcified
 * bone-gray chitin riddled with irregular oval/teardrop skylight cutouts exposing recessed
 * muted violet gestation bays, heavy bruised basalt lower skirts, and wide recessed prow aperture.
 */
function buildThraxVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~75
  const hw = unit.width * 0.5; // ~39

  // Heavy bruised basalt stepped lower hull & ventral ballast skirts (grounds turrets at [24,±24], [-32,±24])
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.92, hw * 0.62, 1.4, -3.2, -10.8],
      [hl * 0.36, hw * 1.12, 2.2, -3.8, -12.8],
      [-hl * 0.16, hw * 1.24, 2.4, -4.0, -13.2],
      [-hl * 0.66, hw * 0.92, 2.0, -3.4, -10.4],
      [-hl * 0.96, hw * 0.48, 1.2, -2.6, -7.2],
    ]),
    km.obsidian,
  );
  // Broad stepped upper dark chitin kiln shelf
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.86, hw * 0.56, 6.4, 2.0, 0.2],
      [hl * 0.28, hw * 1.06, 7.6, 2.6, 0.2],
      [-hl * 0.22, hw * 1.14, 7.8, 2.6, 0.2],
      [-hl * 0.72, hw * 0.82, 6.2, 2.0, 0.2],
      [-hl * 0.92, hw * 0.42, 4.6, 1.4, 0.2],
    ]),
    km.chitin,
  );

  // Porous bone-lattice upper deck ribs framing recessed glowing violet gestation skylight-cutouts!
  const baySpecs: Array<[number, number, number, number]> = [
    [hl * 0.36, 0, 14.0, 11.0],
    [hl * 0.04, hw * 0.36, 13.0, 9.5],
    [hl * 0.04, -hw * 0.36, 13.0, 9.5],
    [-hl * 0.22, 0, 15.0, 12.0],
    [-hl * 0.44, hw * 0.34, 11.0, 8.5],
    [-hl * 0.44, -hw * 0.34, 11.0, 8.5],
    [hl * 0.02, 0, 10.0, 8.0],
  ];
  for (let i = 0; i < baySpecs.length; i++) {
    const [bx, bz, blen, bw] = baySpecs[i];
    // Deep recessed dark occlusion pit
    addMesh(body, new THREE.CylinderGeometry(bw * 0.86, bw * 0.72, 2.2, 10), km.occlusion, bx, 7.0, bz, 0, 0, 0, blen / bw, 1.0, 1.0);
    // Glowing violet gestation chamber nested strictly inside cutout
    const bay = addMesh(body, new THREE.CylinderGeometry(bw * 0.64, bw * 0.56, 1.6, 10), i % 2 === 0 ? km.violetDeep : km.sporeSac, bx, 6.7, bz, 0, 0, 0, blen / bw, 1.0, 1.0);
    if (i < 3) glows.push(bay);
    // Irregular porous chalk-bone rim lip framing each grown teardrop bay
    const lip = addMesh(body, new THREE.TorusGeometry(bw * 0.78, 1.45, 6, 12), i % 2 === 0 ? km.bone : km.darkBone, bx, 7.9, bz, Math.PI * 0.5, 0, 0, blen / bw, 1.0, 1.0);
    lip.castShadow = true;
  }

  // Heavy outer osteoderm diamond-wedge carapace plates & uneven bone struts spanning the deck
  for (const s of [-1, 1]) {
    addSinewCable(body, [hl * 0.72, 7.6, s * hw * 0.38], [-hl * 0.7, 7.2, s * hw * 0.62], 1.15, km.sinew, s * 1.1, 2);
    for (let si = 0; si < 4; si++) {
      const t = si / 3;
      const sx = hl * (0.64 - t * 1.24);
      const sz = s * hw * (0.62 + Math.sin(t * Math.PI) * 0.56);
      const plate = makeOsteodermSlab({
        width: 24.0,
        height: 11.5,
        thickness: 4.8,
        seed: 1200 + si * 19 + (s > 0 ? 7 : 0),
        mat: si % 2 === 0 ? km.bone : km.darkBone,
        concaveDepth: 1.5,
        chippedJitter: 0.24,
        taperTop: 0.44,
        taperBot: 0.76,
      });
      plate.position.set(sx, 2.2, sz);
      plate.rotation.set(0, s > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, s * 0.38);
      body.add(plate);
    }
  }

  // Wide recessed prow fabrication aperture with uneven bone-arch framing (zero hangar doors/cranes!)
  const prowX = hl * 0.86;
  addMesh(body, new THREE.BoxGeometry(10.0, 7.4, hw * 0.86), km.occlusion, prowX - 2.0, 2.2, 0);
  const slurry = addMesh(body, new THREE.BoxGeometry(4.0, 4.2, hw * 0.66), km.violetGlow, prowX - 4.0, 2.0, 0);
  glows.push(slurry);
  addSymBlade(
    body,
    [
      [prowX + 2.0, -3.4, hw * 0.58],
      [prowX + 5.0, 4.2, hw * 0.56],
      [prowX - 1.0, 8.8, 0],
    ],
    3.6,
    2.2,
    2.2,
    1.6,
    km.bone,
    8,
  );
  // Subtle lower glowing foundry vent slits
  for (const s of [-1, 1]) {
    const vent = addMesh(body, new THREE.BoxGeometry(hl * 0.48, 1.1, 1.8), km.violetDeep, -hl * 0.08, -5.2, s * hw * 0.98);
    vent.castShadow = false;
  }
  addOrganicVentFilaments(body, -hl * 0.94, [2.0, -3.0], [-hw * 0.38, 0, hw * 0.38], 16.0, 1.8, glows);
}

// =============================================================================
// LIVING TECTONIC ANATOMY HELPERS (Kel-Oss, Gor-Maw, Mal-Oss, Vex-Vec)
// (concave-faced fractured osteoderms, braided violet-crimson sinew webs,
//  stepped dark occlusion membrane baffles, zero literal eyes/jaws/thrusters)
// =============================================================================

function hash3(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Thick angular, stone-like calcified osteoderm slab with chipped faceted perimeter,
 * ridged mineral outer face, and a genuinely CONCAVE hollowed inner face pointing along -normal.
 * Built in local space: width along local Z, height/length along local Y, thickness along local X (+X outer, -X concave inner).
 */
function makeOsteodermSlab(opts: {
  width: number;
  height: number;
  thickness: number;
  seed: number;
  mat: THREE.Material;
  concaveDepth?: number;
  chippedJitter?: number;
  taperTop?: number;
  taperBot?: number;
  ridgeBias?: number;
  rings?: number;
}): THREE.Mesh {
  const {
    width,
    height,
    thickness,
    seed,
    mat,
    concaveDepth = thickness * 0.42,
    chippedJitter = 0.22,
    taperTop = 0.62,
    taperBot = 0.72,
    ridgeBias = 0.25,
    rings = 10,
  } = opts;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Perimeter ring vertices (front = outer ridged rim, back = concave inner rim)
  const rimOuter: Array<[number, number, number]> = [];
  const rimInner: Array<[number, number, number]> = [];
  for (let i = 0; i < rings; i++) {
    const a = (i / rings) * Math.PI * 2;
    const ca = Math.cos(a); // Z-axis (width)
    const sa = Math.sin(a); // Y-axis (height)
    const taper = sa > 0 ? 1 - sa * (1 - taperTop) : 1 + sa * (1 - taperBot);
    const chip = 1 + (hash3(seed + i * 3.7) - 0.5) * 2 * chippedJitter;
    const chipY = 1 + (hash3(seed + i * 7.1 + 19) - 0.5) * chippedJitter * 0.85;
    const z = ca * width * 0.5 * taper * chip;
    const y = sa * height * 0.5 * chipY;

    // Slight uneven thickness & bevel along fracture edges
    const edgeThick = thickness * (0.48 + (hash3(seed + i * 5.3 + 41) - 0.35) * 0.55);
    const xOut = edgeThick * 0.55 + Math.abs(sa) * thickness * 0.08;
    const xIn = -edgeThick * 0.42 + (hash3(seed + i * 11.1) - 0.5) * thickness * 0.16;
    rimOuter.push([xOut, y, z]);
    rimInner.push([xIn, y * 0.94, z * 0.94]);
  }

  // Outer vertices: 0..rings-1 = rimOuter, rings = ridged outer peak
  for (let i = 0; i < rings; i++) {
    const [x, y, z] = rimOuter[i];
    positions.push(x, y, z);
    uvs.push(z / Math.max(1, width) + 0.5, y / Math.max(1, height) + 0.5);
  }
  const outerCenterIdx = positions.length / 3;
  const peakX = thickness * (0.9 + ridgeBias * 0.65);
  const peakY = (hash3(seed + 91) - 0.5) * height * 0.18;
  const peakZ = (hash3(seed + 97) - 0.5) * width * 0.22;
  positions.push(peakX, peakY, peakZ);
  uvs.push(0.5, 0.5);

  // Inner vertices: innerStart..innerStart+rings-1 = rimInner, innerCenterIdx = CONCAVE bowl hollow!
  const innerStart = positions.length / 3;
  for (let i = 0; i < rings; i++) {
    const [x, y, z] = rimInner[i];
    positions.push(x, y, z);
    uvs.push(z / Math.max(1, width) + 0.5, y / Math.max(1, height) + 0.5);
  }
  const innerCenterIdx = positions.length / 3;
  positions.push(-thickness * 0.35 + concaveDepth * 0.85, peakY * 0.4, peakZ * 0.4);
  uvs.push(0.5, 0.5);

  // Outer domed/ridged mineral face
  for (let i = 0; i < rings; i++) {
    const next = (i + 1) % rings;
    indices.push(outerCenterIdx, i, next);
  }
  // Inner concave cavity face (reversed winding so normals face inward toward -X core)
  for (let i = 0; i < rings; i++) {
    const next = (i + 1) % rings;
    indices.push(innerCenterIdx, innerStart + next, innerStart + i);
  }
  // Chipped faceted fracture side wall
  for (let i = 0; i < rings; i++) {
    const next = (i + 1) % rings;
    const o0 = i;
    const o1 = next;
    const i0 = innerStart + i;
    const i1 = innerStart + next;
    indices.push(o0, i0, i1, o0, i1, o1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Braided, taut violet-crimson sinew tension cable connecting two slab/core anchor points.
 * Uses dual slightly-twisted tapered strands so suspension rigs read unmistakably as stretched ligaments.
 */
function addSinewCable(
  parent: THREE.Object3D,
  p0: [number, number, number],
  p1: [number, number, number],
  radius: number,
  mat: THREE.Material,
  twistSeed = 0,
  braidCount = 2,
): void {
  const a = new THREE.Vector3(...p0);
  const b = new THREE.Vector3(...p1);
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 0.05) return;
  dir.normalize();
  const ref = Math.abs(dir.y) < 0.85 ? UP_Y : ALT_X;
  const side = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const binorm = new THREE.Vector3().crossVectors(dir, side).normalize();

  for (let k = 0; k < braidCount; k++) {
    const phase = twistSeed + (k / braidCount) * Math.PI * 2;
    const pts: Array<[number, number, number]> = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const midSag = Math.sin(t * Math.PI);
      const helixA = phase + t * Math.PI * 2.2;
      const offR = radius * (braidCount === 1 ? 0.35 : 0.72) * midSag;
      const p = a
        .clone()
        .lerp(b, t)
        .addScaledVector(side, Math.cos(helixA) * offR)
        .addScaledVector(binorm, Math.sin(helixA) * offR);
      pts.push([p.x, p.y, p.z]);
    }
    parent.add(makeTaperedTube(pts, radius * 0.92, radius * 0.86, mat, 8, 5));
  }
}

/**
 * Stepped organic concave membrane baffle ring (sphincter-like rift fold / vortex baffle).
 * Centered along local X axis so it faces forward (+X).
 */
function makeMembraneBaffleRing(
  rOuter: number,
  rInner: number,
  depth: number,
  waveAmp: number,
  waveFreq: number,
  mat: THREE.Material,
  segs = 22,
): THREE.Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rings = 3; // outer lip -> mid concave fold -> inner recessed rim

  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1);
    const rad = rOuter + (rInner - rOuter) * t;
    const xBase = -t * t * depth;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const w = Math.sin(a * waveFreq + r * 0.9) * waveAmp * (0.4 + t * 0.6);
      const rr = rad + w;
      positions.push(xBase + Math.cos(a * waveFreq * 0.5) * waveAmp * 0.35 * t, Math.sin(a) * rr, Math.cos(a) * rr);
      uvs.push(i / segs, t);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < segs; i++) {
      const a0 = r * stride + i;
      const b0 = a0 + stride;
      indices.push(a0, a0 + 1, b0 + 1, a0, b0 + 1, b0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.isNonDeck = true;
  return mesh;
}

/** Trailing fibrous sinew & recessed spore-mist venting filaments (zero industrial thruster bells/cones). */
function addOrganicVentFilaments(
  parent: THREE.Object3D,
  x: number,
  yOffsets: number[],
  zOffsets: number[],
  len: number,
  rBase: number,
  glows: THREE.Mesh[],
): void {
  const km = getKuraxMaterials();
  for (let i = 0; i < zOffsets.length; i++) {
    const z = zOffsets[i];
    const y = yOffsets[i % yOffsets.length];
    const port = addMesh(parent, new THREE.SphereGeometry(rBase * 1.1, 7, 6), km.occlusion, x + rBase * 0.4, y, z, 0, 0, 0, 0.7, 0.85, 1.0);
    port.castShadow = false;
    const gland = addMesh(parent, new THREE.SphereGeometry(rBase * 0.68, 6, 5), km.violetDeep, x, y, z, 0, 0, 0, 0.8, 0.7, 0.9);
    gland.castShadow = false;
    glows.push(gland);
    // Subtle swept trailing ligament wisps venting behind stern
    addSinewCable(
      parent,
      [x + rBase * 0.3, y, z],
      [x - len * (0.85 + (i % 2) * 0.3), y + (i % 2 === 0 ? -rBase * 1.4 : rBase * 1.1), z * 1.08],
      rBase * 0.42,
      km.sinew,
      i * 1.7,
      1,
    );
  }
}

// =============================================================================
// REBUILT KURAX CAPITAL WARSHIPS (4 strictly-capped flagship & dreadnoughts)
// =============================================================================

/**
 * Mal-Oss — Bastion Dreadnought (DN):
 * Living terraced citadel: jagged overlapping fanned osteoderm carapace tiers stacked over
 * bruised basalt dark occlusion shelves with hairline violet vascular cracks, dense asymmetric
 * crown horns bursting upward, integrated prow spur, and heavy grounded keel with sinew tethers.
 */
function buildMalOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~79
  const hw = unit.width * 0.5; // ~41
  const wWide = hw * 1.34;

  // Heavy lower ballast keel mass (grounds perimeter overhangs & turrets at [18,±28], [-16,±26], [-48,±22])
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.88, wWide * 0.44, 1.2, -3.4, -14.2],
      [hl * 0.44, wWide * 0.88, 2.2, -4.0, -17.0],
      [-hl * 0.14, wWide * 0.94, 2.4, -4.2, -17.8],
      [-hl * 0.66, wWide * 0.72, 1.8, -3.6, -13.6],
      [-hl * 0.86, wWide * 0.36, 0.8, -2.8, -9.2],
    ]),
    km.obsidian,
  );

  // 5 stepped osteoderm carapace tiers ringed with JAGGED fanned radial armor plates (zero smooth pancakes!)
  const tiers: Array<{ y: number; h: number; xF: number; xB: number; wScale: number; mat: THREE.Material; plates: number }> = [
    { y: 1.6, h: 5.0, xF: hl * 0.92, xB: -hl * 0.86, wScale: 0.98, mat: km.obsidian, plates: 14 },
    { y: 7.2, h: 4.8, xF: hl * 0.78, xB: -hl * 0.76, wScale: 0.84, mat: km.chitin, plates: 12 },
    { y: 12.6, h: 4.6, xF: hl * 0.62, xB: -hl * 0.64, wScale: 0.68, mat: km.obsidian, plates: 10 },
    { y: 17.8, h: 4.4, xF: hl * 0.46, xB: -hl * 0.48, wScale: 0.52, mat: km.darkBone, plates: 8 },
    { y: 22.8, h: 4.0, xF: hl * 0.3, xB: -hl * 0.32, wScale: 0.36, mat: km.bone, plates: 6 },
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const t = tiers[ti];
    const xM = (t.xF + t.xB) * 0.5;
    const xLen = (t.xF - t.xB) * 0.5;
    const tw = wWide * t.wScale;
    addMesh(
      body,
      makeAngularHull([
        [t.xF, tw * 0.24, t.y + t.h * 0.72, t.y + 0.2, t.y - 0.8],
        [xM + xLen * 0.42, tw * 0.88, t.y + t.h, t.y + 0.4, t.y - 0.9],
        [xM, tw * 0.98, t.y + t.h * 1.02, t.y + 0.2, t.y - 0.9],
        [xM - xLen * 0.48, tw * 0.82, t.y + t.h * 0.9, t.y + 0.1, t.y - 0.8],
        [t.xB, tw * 0.3, t.y + t.h * 0.6, t.y - 0.1, t.y - 0.7],
      ]),
      t.mat,
    );

    // Jagged fanned radial armor scute plates ringing all 4 quadrants of every terrace!
    for (let pi = 0; pi < t.plates; pi++) {
      const a = (pi / t.plates) * Math.PI * 2 + ti * 0.31;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = xM + ca * xLen * 0.88;
      const pz = sa * tw * 0.88;
      const plate = makeOsteodermSlab({
        width: 15.0 - ti * 1.4,
        height: 11.5 - ti * 0.8,
        thickness: 4.4 - ti * 0.3,
        seed: 510 + ti * 31 + pi * 13,
        mat: (pi + ti) % 3 === 0 ? km.bone : (pi + ti) % 2 === 0 ? km.darkBone : km.obsidian,
        concaveDepth: 1.6,
        chippedJitter: 0.28,
        taperTop: 0.26,
        taperBot: 0.84,
      });
      plate.position.set(px, t.y + t.h * 0.45, pz);
      // Tilt armor plates outward-and-forward/radial like overlapping fortress dragon-scales
      plate.rotation.set(0, -a, -0.52);
      body.add(plate);
    }

    // Dark shadow shelf + crisp hairline violet vascular fissures glowing between every tier lip
    if (ti > 0) {
      addMesh(
        body,
        makeAngularHull([
          [t.xF * 0.95, tw * 0.22, t.y + 0.15, t.y - 0.55, t.y - 1.2],
          [xM + xLen * 0.4, tw * 0.86, t.y + 0.15, t.y - 0.55, t.y - 1.2],
          [xM, tw * 0.94, t.y + 0.15, t.y - 0.55, t.y - 1.2],
          [t.xB * 0.95, tw * 0.28, t.y + 0.15, t.y - 0.45, t.y - 1.1],
        ]),
        km.occlusion,
      );
      for (let vi = 0; vi < 6; vi++) {
        const va = (vi / 6) * Math.PI * 2 + ti * 0.45;
        const seam = addMesh(
          body,
          new THREE.BoxGeometry(10.0, 0.85, 2.2),
          vi % 2 === 0 ? km.violetGlow : km.violetDeep,
          xM + Math.cos(va) * xLen * 0.78,
          t.y - 0.45,
          Math.sin(va) * tw * 0.78,
          0,
          -va,
          0,
        );
        if (vi === 0) glows.push(seam);
      }
    }
  }

  // Integrated forward-raking bastion prow spur (compact wedge ridge, NOT a giant ski blade!)
  body.add(
    makeBladedCurve(
      [
        [hl * 0.34, 19.6, 0],
        [hl * 0.68, 12.6, 0],
        [hl * 1.06, 4.2, 0],
      ],
      7.2,
      1.4,
      4.4,
      1.1,
      km.bone,
      9,
      ALT_Z,
      0.34,
    ),
  );
  // Recessed glowing citadel rift-heart aperture at bow
  addMesh(body, new THREE.BoxGeometry(hl * 0.14, 5.2, 13.0), km.occlusion, hl * 0.82, 4.2, 0);
  const coreSlit = addMesh(body, new THREE.BoxGeometry(hl * 0.08, 2.8, 9.2), km.violetGlow, hl * 0.86, 4.2, 0);
  glows.push(coreSlit);

  // Dense dramatic crown burst of sharp curved matte-bone horns & radial buttresses (matches portrait spire!)
  for (let hi = 0; hi < 12; hi++) {
    const a = (hi / 12) * Math.PI * 2 + 0.18;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tall = hi % 3 === 0 ? 1.32 : hi % 2 === 0 ? 1.08 : 0.86;
    const baseR = 11.0 + (hi % 2) * 7.0;
    const yBase = hi % 2 === 0 ? 23.0 : 18.0;
    body.add(
      makeBladedCurve(
        [
          [ca * baseR * 0.65 - 2.0, yBase, sa * baseR * 0.65],
          [ca * baseR * 1.25 - 3.5, yBase + 13.0 * tall, sa * baseR * 1.25],
          [ca * baseR * 1.65 - 6.0, yBase + 25.0 * tall, sa * baseR * 1.65],
        ],
        3.4 * tall,
        0.38,
        2.1 * tall,
        0.3,
        hi % 2 === 0 ? km.bone : km.darkBone,
        8,
      ),
    );
  }
  // Central citadel spire needle
  body.add(makeBladedCurve([[-4.0, 24.0, 0], [-6.0, 44.0, 1.0], [-8.0, 56.0, 0.5]], 4.6, 0.4, 3.0, 0.3, km.bone, 8));

  // Braided violet-crimson ligament tethers tucked cleanly along lower keel & terrace overhangs
  for (const s of [-1, 1]) {
    addSinewCable(body, [hl * 0.42, 0.5, s * wWide * 0.72], [hl * 0.12, -13.5, s * wWide * 0.58], 1.15, km.sinew, s * 1.4, 2);
    addSinewCable(body, [hl * 0.04, 0.5, s * wWide * 0.84], [-hl * 0.24, -14.2, s * wWide * 0.66], 1.2, km.sinew, s * 2.8, 2);
    addSinewCable(body, [-hl * 0.38, 0.2, s * wWide * 0.7], [-hl * 0.6, -10.5, s * wWide * 0.48], 1.05, km.sinew, s * 4.1, 2);
  }
  addOrganicVentFilaments(body, -hl * 0.86, [0.8, -3.2], [-hw * 0.46, 0, hw * 0.46], 15.0, 1.8, glows);
}

/**
 * Vex-Vec — Beam Dreadnought (DN):
 * Living spinal accelerator (~2.8:1 length-to-width): thick flared bruised-basalt stern
 * clamped by braided violet-crimson tendon bundles into two heavy parallel asymmetrical
 * osteoderm tuning-rails with flat-beveled tips & concave inner faces framing a deep
 * exposed central discharge trough (~75% length) lined with rib-coils & dark occlusion baffles.
 * Zero lizard teeth, zero metal railgun trim, zero thruster bells.
 */
function buildVexVec(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~82 -> total ~190 with rear mantle + forked rails (~2.8:1 l:w)
  const hw = unit.width * 0.5; // ~34

  // Thick flared rear mantle anchoring both long forward rails in tension
  addMesh(
    body,
    makeAngularHull([
      [-hl * 0.18, hw * 0.94, 7.6, 0.2, -7.2],
      [-hl * 0.52, hw * 1.18, 11.4, 0.6, -9.2],
      [-hl * 0.86, hw * 1.06, 9.8, 0.4, -7.8],
      [-hl * 1.04, hw * 0.58, 5.6, 0.0, -5.2],
    ]),
    km.obsidian,
  );
  // Heavy dorsal armor plates across the stern mantle
  addAngularScutes(body, -hl * 0.28, -hl * 0.92, 4, (t) => hw * (0.98 - t * 0.24), () => 7.2, (t) => 5.6 + Math.sin(t * Math.PI) * 3.4, km.chitin, -0.18);

  // Dark recessed spinal trough floor + base girder spanning stern to mid-prow
  addMesh(body, new THREE.BoxGeometry(hl * 1.62, 5.4, hw * 0.68), km.occlusion, hl * 0.08, -1.6, 0);
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.68, hw * 0.42, -0.6, -3.2, -7.4],
      [hl * 0.02, hw * 0.56, -0.4, -3.6, -8.8],
      [-hl * 0.56, hw * 0.66, -0.6, -3.8, -8.6],
    ]),
    km.darkBone,
  );

  // Two long, heavy, PARALLEL asymmetrical osteoderm rails (flat-beveled tuning-rail tips, concave grooved inner faces!)
  for (const s of [-1, 1]) {
    const tipOffset = s > 0 ? hl * 1.18 : hl * 1.08; // subtle intentional port/starboard length offset
    const railInnerZ = hw * 0.34;
    const railOuterZ = hw * 1.02;
    const zMid = s * (railInnerZ + railOuterZ) * 0.5;
    const railW = railOuterZ - railInnerZ;

    // Main outer basalt-chitin rail body (grounds turrets at [22,±24], [-12,±24], [-48,±20]!)
    addMesh(
      body,
      makeAngularHull([
        [tipOffset, railW * 0.2, 4.8, 1.4, -2.6], // crisp split-beveled chisel tip
        [tipOffset - hl * 0.14, railW * 0.52, 6.0, 1.2, -3.8],
        [hl * 0.52, railW * 0.64, 6.8, 1.0, -5.0],
        [-hl * 0.14, railW * 0.72, 7.8, 0.8, -5.8],
        [-hl * 0.62, railW * 0.74, 8.2, 0.4, -6.2],
      ]),
      s > 0 ? km.obsidian : km.chitin,
      0,
      0,
      zMid,
    );

    // Aggressive sharp osteoderm shoulder fins armored over the outer face of each rail
    for (let si = 0; si < 4; si++) {
      const t = si / 3;
      const sx = tipOffset * 0.82 - t * hl * 1.38;
      const slab = makeOsteodermSlab({
        width: hl * 0.34,
        height: 8.8 + t * 5.4,
        thickness: 4.8 + t * 2.0,
        seed: 700 + si * 23 + (s > 0 ? 11 : 0),
        mat: si % 2 === 0 ? km.bone : km.darkBone,
        concaveDepth: 2.0,
        chippedJitter: 0.22,
        taperTop: 0.36,
        taperBot: 0.78,
      });
      slab.position.set(sx, 2.2 + t * 1.2, s * (railOuterZ + 0.8));
      slab.rotation.set(s * -0.18, s > 0 ? Math.PI * 0.52 : -Math.PI * 0.52, s * 0.14);
      body.add(slab);
      // Swept-back sharp lateral fin spine flaring toward stern
      body.add(
        makeBladedCurve(
          [
            [sx + 6.0, 3.0, s * (railOuterZ - 1.0)],
            [sx - 8.0, 4.2 + t * 2.2, s * (railOuterZ + 6.5 + t * 4.0)],
          ],
          3.2,
          0.55,
          1.8,
          0.4,
          km.bone,
          6,
        ),
      );
    }

    // Concave dark-occlusion inner groove baffle along the firing channel face
    addMesh(body, new THREE.BoxGeometry(hl * 1.56, 6.0, 2.2), km.occlusion, hl * 0.24, 2.4, s * (railInnerZ + 0.5));

    // Ventral bone gill louvers + recessed translucent spore-sacs
    for (let gi = 0; gi < 4; gi++) {
      const gx = hl * (0.28 - gi * 0.26);
      body.add(
        makeBladedCurve(
          [
            [gx + 4.0, -3.2, s * railOuterZ * 0.92],
            [gx - 2.0, -6.4, s * (railOuterZ + 2.8)],
            [gx - 6.0, -8.2, s * railOuterZ * 0.82],
          ],
          2.2,
          0.9,
          1.2,
          0.5,
          km.bone,
          6,
        ),
      );
      const sac = addMesh(body, new THREE.SphereGeometry(2.3, 7, 6), km.sporeSac, gx - 1.5, -5.2, s * railOuterZ * 0.84, 0, 0, 0, 1.35, 0.75, 0.75);
      glows.push(sac);
    }

    // Braided violet-crimson tendon bundles clamping the flared stern mantle to the forward rails
    addSinewCable(body, [-hl * 0.56, 7.2, s * hw * 0.96], [hl * 0.14, 5.4, s * hw * 0.78], 1.45, km.sinew, s * 1.2, 2);
    addSinewCable(body, [-hl * 0.42, -5.2, s * hw * 0.9], [hl * 0.34, -3.6, s * hw * 0.68], 1.35, km.sinew, s * 2.4, 2);
    for (const tx of [hl * 0.62, hl * 0.24, -hl * 0.14]) {
      addSinewCable(body, [tx, 3.8, s * railInnerZ * 1.05], [tx, 1.2, s * 3.8], 0.85, km.sinew, tx * 0.1, 1);
    }
  }

  // Deep tapered central spinal discharge trough (~75% length) with energy-fissure core & jagged rib-coils!
  const troughLen = hl * 1.52;
  const troughX = hl * 0.22;
  addMesh(body, new THREE.BoxGeometry(troughLen, 2.6, hw * 0.36), km.occlusion, troughX, 1.0, 0);
  addMesh(body, new THREE.BoxGeometry(troughLen * 0.94, 1.8, hw * 0.26), km.violetDeep, troughX, 1.6, 0);
  const coreBeam = addMesh(body, new THREE.BoxGeometry(troughLen * 0.88, 1.0, hw * 0.11), km.violetGlow, troughX + 3.0, 2.2, 0);
  glows.push(coreBeam);
  // Bright tapered muzzle focal fissure near rear-to-mid accelerator chamber
  const chamber = addMesh(body, new THREE.OctahedronGeometry(hw * 0.18, 1), km.sporeSac, -hl * 0.18, 3.8, 0, 0, 0, 0, 2.0, 0.9, 1.1);
  glows.push(chamber);

  for (let ri = 0; ri < 8; ri++) {
    const rx = hl * (0.9 - ri * 0.19);
    const coilH = 6.6 + (ri / 7) * 5.6;
    addSymBlade(
      body,
      [
        [rx + 2.0, 4.4, hw * 0.48],
        [rx - 2.0, coilH, hw * 0.3],
        [rx - 4.0, coilH + 2.2, hw * 0.08],
      ],
      2.3,
      0.55,
      1.3,
      0.45,
      ri % 2 === 0 ? km.bone : km.darkBone,
      7,
    );
    addMesh(body, new THREE.BoxGeometry(1.3, 4.6, hw * 0.36), km.occlusion, rx + 2.2, 2.0, 0);
  }

  // Heavier asymmetric dorsal mantle spine ridge near the stern
  body.add(makeBladedCurve([[-hl * 0.24, 10.6, 0], [-hl * 0.56, 19.8, 1.2], [-hl * 0.94, 14.2, 0]], 4.2, 0.65, 2.4, 0.5, km.bone, 8, ALT_Z));
  addOrganicVentFilaments(body, -hl * 1.0, [2.4, -2.0], [-hw * 0.56, 0, hw * 0.56], 18.0, 2.1, glows);
}

/**
 * Mor-Oss — Command Ark (CRS):
 * Living radial web-citadel: low flat disc-like vertical profile (~1:4 h:w), sprawling
 * asymmetrical bone-lattice web of calcified bone-gray ribs & cross-braces radiating from
 * a suspended pulsing muted violet neural spore-nexus anchored by taut sinew strands,
 * with 4 secondary ganglion orbs & trailing root-like tether filaments along the lower rim.
 */
function buildMorOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~76
  const hw = unit.width * 0.5; // ~48 -> flat sprawling radial disc ~116 wide, ~26 tall (~1:4 h:w!)

  // Outer asymmetrical organic bone-lattice web rim rings (NO round station/dish/spider legs!)
  const outerR = hw * 1.06;
  const innerR = hw * 0.48;
  addMesh(body, new THREE.TorusGeometry(outerR, 3.2, 8, 22), km.darkBone, -2.0, 1.8, 0, Math.PI * 0.5, 0, 0, 1.12, 1.0, 0.94);
  addMesh(body, new THREE.TorusGeometry(innerR, 2.6, 8, 18), km.bone, 0, 3.2, 0, Math.PI * 0.5, 0, 0, 1.05, 1.0, 0.98);
  // Subtle recessed mid web cross-ring anchoring turret grounds at [28,±22], [-10,±28], [-40,0]
  addMesh(body, new THREE.TorusGeometry(hw * 0.78, 3.8, 7, 20), km.obsidian, -1.0, 1.6, 0, Math.PI * 0.5, 0, 0, 1.12, 0.6, 0.96);
  for (const [tx, tz] of [
    [28, 22],
    [28, -22],
    [-10, 28],
    [-10, -28],
    [-40, 0],
  ] as const) {
    addMesh(body, new THREE.CylinderGeometry(5.6, 6.8, 4.4, 8), km.darkBone, tx, 2.0, tz);
  }

  // Suspended central pulsing muted violet-purple neural spore-nexus
  const nexus = addMesh(body, new THREE.OctahedronGeometry(hw * 0.28, 1), km.sporeSac, 0, 3.8, 0, 0, 0, 0, 1.15, 0.85, 1.15);
  glows.push(nexus);
  const coreRing = addMesh(body, new THREE.CircleGeometry(hw * 0.34, 18), km.vortex, 0, 4.4, 0, -Math.PI * 0.5, 0, 0);
  coreRing.userData.isNonDeck = true;

  // 8 Asymmetrical hollowed calcified bone-gray radial web ribs & cross-braces
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (hash3(1400 + i * 5) - 0.5) * 0.14;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lenMul = 1.08 + (hash3(1450 + i * 3) - 0.3) * 0.28;
    const rMid = hw * 0.76;
    const rTip = outerR * lenMul;
    body.add(
      makeBladedCurve(
        [
          [ca * innerR * 0.88 * 1.05, 3.4, sa * innerR * 0.88],
          [ca * rMid * 1.1, 2.2, sa * rMid * 0.96],
          [ca * rTip * 1.08, 0.4, sa * rTip * 0.94],
        ],
        4.6,
        0.95,
        2.6,
        0.65,
        i % 2 === 0 ? km.bone : km.darkBone,
        8,
      ),
    );
    // Taut fibrous sinew tension strand suspending central neural core to the inner bone ring
    addSinewCable(body, [0, 3.8, 0], [ca * innerR * 0.96 * 1.05, 3.2, sa * innerR * 0.96], 0.82, km.sinew, i * 0.9, 1);

    // Organic cross-brace coral web strut bridging adjacent radial ribs
    const aNext = ((i + 1) / 8) * Math.PI * 2;
    addSinewCable(
      body,
      [ca * rMid * 1.08, 2.4, sa * rMid * 0.96],
      [Math.cos(aNext) * rMid * 1.08, 2.4, Math.sin(aNext) * rMid * 0.96],
      0.9,
      km.sinew,
      i * 1.4,
      1,
    );
  }

  // Forward-biasing calcified prow crest node so heading reads clearly in top-down RTS view
  body.add(makeBladedCurve([[hl * 0.26, 3.4, 0], [hl * 0.68, 2.8, 0], [hl * 0.96, 1.0, 0]], 5.4, 1.1, 2.8, 0.7, km.bone, 7));

  // 4 Secondary glowing violet ganglion orbs & trailing root-like tether filaments along lower perimeter
  const nodes: Array<[number, number]> = [
    [hl * 0.36, hw * 0.56],
    [hl * 0.36, -hw * 0.56],
    [-hl * 0.32, hw * 0.68],
    [-hl * 0.32, -hw * 0.68],
  ];
  for (let ni = 0; ni < nodes.length; ni++) {
    const [nx, nz] = nodes[ni];
    const orb = addMesh(body, new THREE.SphereGeometry(hw * 0.14, 8, 6), km.sporeSac, nx, -1.6, nz);
    if (ni < 2) glows.push(orb);
    addSinewCable(body, [nx, -1.6, nz], [nx - 14.0, -14.5, nz * 1.1], 0.78, km.sinew, ni * 1.7, 1);
  }
}

/**
 * Sil-Rax — Harvester Battlecruiser (BCR):
 * Living industrial maw-plough: 6 overlapping arched plates of bruised basalt & calcified
 * bone-gray sloping over a thick spine with forward-raking dorsal fins, twin massive curved
 * serrated osteoderm scoop-mandibles framing a dark concave violet slag-digestion throat
 * with hanging siphon tendrils, and narrow violet slag-heat fissures along tapered flanks.
 */
function buildSilRax(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~78
  const hw = unit.width * 0.5; // ~39

  // Heavy plough-hull core & tapered armored flanks grounding all 6 turrets ([14,±26], [-18,±26], [-46,±20])
  addMesh(
    body,
    makeAngularHull([
      [hl * 0.62, hw * 0.88, 6.2, -0.4, -8.2],
      [hl * 0.16, hw * 0.98, 7.6, -0.6, -9.6],
      [-hl * 0.32, hw * 0.88, 7.2, -0.6, -8.8],
      [-hl * 0.72, hw * 0.68, 5.4, -0.4, -6.8],
      [-hl * 0.96, hw * 0.38, 3.8, -0.2, -4.6],
    ]),
    km.obsidian,
  );
  addArmorShoulder(body, hl * 0.18, hw * 0.72, hl * 0.32, hw * 0.36, 1.4, 4.8, km.chitin, km.bone);
  addArmorShoulder(body, -hl * 0.24, hw * 0.72, hl * 0.32, hw * 0.34, 1.2, 4.6, km.chitin, km.bone);
  addArmorShoulder(body, -hl * 0.6, hw * 0.56, hl * 0.28, hw * 0.28, 1.0, 4.2, km.obsidian, km.darkBone);

  // 6 Overlapping arched dorsal carapace plates sloping down over the thick spine + forward-raking fins
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const px = hl * (0.46 - t * 1.18);
    const pw = hw * (0.94 - t * 0.32);
    const ph = 11.2 - t * 3.8;
    addSymBlade(
      body,
      [
        [px - 4.0, 1.6, pw * 0.94],
        [px, ph * 0.78, pw * 0.66],
        [px + 5.0, ph, 0],
      ],
      6.8 - t * 1.4,
      3.8 - t * 0.8,
      3.0,
      2.0,
      i % 2 === 0 ? km.bone : km.darkBone,
      8,
    );
    // Sharp forward-raking dorsal fin
    body.add(makeBladedCurve([[px + 2.0, ph - 0.5, 0], [px + 10.5, ph + 7.2 - t * 2.2, 0]], 2.8, 0.36, 1.6, 0.25, km.bone, 6, ALT_Z));
  }

  // Twin MASSIVE curved serrated osteoderm scoop-mandibles framing the prow!
  for (const s of [-1, 1]) {
    body.add(
      makeBladedCurve(
        [
          [hl * 0.26, 1.6, s * hw * 0.88],
          [hl * 0.78, 0.8, s * hw * 1.32],
          [hl * 1.24, -1.8, s * hw * 0.68],
          [hl * 1.42, -2.6, s * hw * 0.24],
        ],
        6.8,
        1.1,
        4.6,
        0.9,
        km.bone,
        11,
      ),
    );
    // Serrated inner shearing osteoderm teeth along excavator blade edge
    for (let ti = 0; ti < 3; ti++) {
      const tx = hl * (0.82 + ti * 0.19);
      const tz = s * hw * (1.06 - ti * 0.22);
      body.add(makeBladedCurve([[tx, -0.4, tz], [tx + 2.0, -0.8, tz - s * 7.8]], 2.6, 0.45, 1.6, 0.32, km.darkBone, 5));
    }
    // Narrow violet slag-heat bioluminescent flank fissure
    const seam = addMesh(body, new THREE.BoxGeometry(hl * 0.86, 1.0, 1.8), km.violetDeep, -hl * 0.14, 1.8, s * hw * 0.88);
    if (s > 0) glows.push(seam);
  }

  // Recessed concave dark violet slag-digestion throat & hanging siphon tendrils
  addMesh(body, new THREE.TorusGeometry(hw * 0.44, 2.4, 8, 16), km.occlusion, hl * 0.64, 0.6, 0, 0, Math.PI * 0.5, 0);
  const throat = addMesh(body, new THREE.CircleGeometry(hw * 0.42, 18), km.vortex, hl * 0.58, 0.6, 0, 0, Math.PI * 0.5, 0);
  throat.userData.isNonDeck = true;
  glows.push(throat);
  for (const s of [-1, 1]) {
    addSinewCable(body, [hl * 0.62, -1.8, s * hw * 0.26], [hl * 0.46, -12.8, s * hw * 0.38], 0.9, km.sinew, s * 1.2, 1);
    addSinewCable(body, [hl * 0.68, -2.4, s * hw * 0.1], [hl * 0.58, -14.2, s * hw * 0.16], 0.78, km.sinew, s * 2.5, 1);
  }

  addOrganicVentFilaments(body, -hl * 0.94, [1.4, -2.2], [-hw * 0.34, 0, hw * 0.34], 16.0, 1.8, glows);
}

/**
 * Gor-Maw — Vortex Dreadnought (DN):
 * Living gravity-sink engine (~1.2:1 width-to-depth front-biased radial silhouette):
 * - Off-round collimator ring split into 12 irregular beveled osteoderm segments
 * - Inward-angled structural calcified osteoderm spurs (zero cartoon worm teeth/gums/eyes!)
 * - 3 prominent forward-raked anchor prongs selling unmistakable front-to-back RTS read
 * - Deep recessed multi-layered singularity throat (dark-slate occlusion outer shroud +
 *   3 stepped concave membrane baffles + moody indigo-violet vortex deep inside)
 * - Compact tapered basalt stern braced by radial calcified buttresses & braided sinew cables.
 */
function buildGorMaw(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hl = unit.length * 0.5; // ~81
  const hw = unit.width * 0.5; // ~42
  const ringR = hw * 0.98;
  const rimX = hl * 0.34;
  const centerY = 3.2;

  // Compact rearward-tapering basalt mantle & ribbed spine behind the aperture
  addMesh(
    body,
    makeAngularHull([
      [rimX - 4.0, hw * 0.98, 12.2, 1.0, -10.2], // wide braced shoulder grounding [20,±28]
      [-hl * 0.16, hw * 0.88, 10.2, 0.6, -8.8], // grounds [-16,±26]
      [-hl * 0.54, hw * 0.68, 7.6, 0.2, -6.4], // grounds [-48,±22]
      [-hl * 0.86, hw * 0.38, 4.8, 0.0, -4.2],
    ]),
    km.obsidian,
  );
  // Continuous overlapping torus bone collar anchoring the 12 collimator plates seamlessly (zero floating petal gaps!)
  addMesh(body, new THREE.TorusGeometry(ringR * 0.94, 7.6, 9, 24), km.chitin, rimX - 2.0, centerY, 0, 0, Math.PI * 0.5, 0);
  addMesh(body, new THREE.TorusGeometry(ringR * 0.78, 4.8, 8, 22), km.darkBone, rimX + 3.0, centerY, 0, 0, Math.PI * 0.5, 0);

  // Flared lateral osteoderm buttress decks grounding all 6 turrets behind the rim
  addArmorShoulder(body, hl * 0.24, hw * 0.72, hl * 0.32, hw * 0.38, 1.2, 5.4, km.chitin, km.bone);
  addArmorShoulder(body, -hl * 0.2, hw * 0.72, hl * 0.32, hw * 0.36, 1.2, 5.2, km.obsidian, km.darkBone);
  addArmorShoulder(body, -hl * 0.58, hw * 0.6, hl * 0.28, hw * 0.32, 1.0, 4.8, km.chitin, km.bone);

  // 12 tangential overlapping osteoderm collar armor segments + inward structural spurs
  const segCount = 12;
  for (let i = 0; i < segCount; i++) {
    const a = (i / segCount) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const segR = ringR * (0.98 + (hash3(950 + i * 4.1) - 0.5) * 0.1);
    const segX = rimX + (hash3(980 + i * 6.7) - 0.5) * 5.0;

    // Tangential bone-armor hood curving tightly back over the mantle shoulder
    body.add(
      makeBladedCurve(
        [
          [segX + 7.0, centerY + sa * segR * 0.94, ca * segR * 0.94],
          [segX - 10.0, centerY + sa * segR * 1.12, ca * segR * 1.12],
          [-hl * 0.32, centerY + sa * hw * 0.78, ca * hw * 0.78],
        ],
        7.8,
        2.8,
        5.2,
        2.0,
        i % 3 === 0 ? km.obsidian : i % 2 === 0 ? km.bone : km.darkBone,
        8,
      ),
    );

    // Strictly structural inward-angled osteoderm collimator spur framing the glowing throat
    body.add(
      makeBladedCurve(
        [
          [segX + 5.0, centerY + sa * (segR - 3.0), ca * (segR - 3.0)],
          [segX - 7.0, centerY + sa * (segR * 0.66), ca * (segR * 0.66)],
        ],
        3.2,
        0.95,
        2.0,
        0.65,
        i % 2 === 0 ? km.bone : km.darkBone,
        6,
      ),
    );

    // Tightly hugged sinew ligament anchoring collar lip back along the mantle ridge (zero floating sticks!)
    if (i % 2 === 0) {
      addSinewCable(
        body,
        [segX - 4.0, centerY + sa * segR * 0.92, ca * segR * 0.92],
        [-hl * 0.52, centerY * 0.4 + sa * hw * 0.52, ca * hw * 0.52],
        1.15,
        km.sinew,
        i * 0.9,
        2,
      );
    }
  }

  // 3 prominent sweeping forward-raked armor rib prongs (dorsal + 2 lower flanks)
  const prongs: Array<[number, number, number]> = [
    [Math.PI * 0.5, 34.0, 1.05],
    [-Math.PI * 0.22, 28.0, 0.88],
    [-Math.PI * 0.78, 28.0, 0.88],
  ];
  for (const [pa, reach, sMul] of prongs) {
    const ca = Math.cos(pa);
    const sa = Math.sin(pa);
    body.add(
      makeBladedCurve(
        [
          [rimX - 18.0, centerY + sa * ringR * 0.98, ca * ringR * 0.98],
          [rimX + reach * 0.46, centerY + sa * ringR * 1.18, ca * ringR * 1.18],
          [rimX + reach, centerY + sa * ringR * 0.94, ca * ringR * 0.94],
        ],
        6.4 * sMul,
        1.1,
        3.8 * sMul,
        0.75,
        km.bone,
        9,
      ),
    );
  }

  // Deep recessed yet CLEARLY VISIBLE multi-layered swirling violet singularity vortex throat!
  const shroud = addMesh(body, new THREE.CylinderGeometry(ringR * 0.84, hw * 0.46, 30.0, 20, 1, true), km.occlusion, rimX - 14.0, centerY, 0, 0, 0, -Math.PI * 0.5);
  shroud.castShadow = false;
  for (const [dx, ro, ri, dep, mat, freq] of [
    [1.0, ringR * 0.82, ringR * 0.62, 8.0, km.membrane, 7],
    [-6.0, ringR * 0.72, ringR * 0.52, 9.0, km.occlusion, 8],
  ] as const) {
    const baffle = makeMembraneBaffleRing(ro, ri, dep, 1.8, freq, mat, 22);
    baffle.position.set(rimX + dx, centerY, 0);
    body.add(baffle);
  }
  const vortex = addMesh(body, new THREE.CircleGeometry(ringR * 0.66, 28), km.vortex, rimX - 11.0, centerY, 0, 0, Math.PI * 0.5, 0);
  vortex.castShadow = false;
  vortex.userData.isNonDeck = true;
  glows.push(vortex);

  addOrganicVentFilaments(body, -hl * 0.86, [centerY * 0.5, -1.2], [-hw * 0.28, hw * 0.28], 16.0, 1.8, glows);
}

/**
 * Kel-Oss — Ossuary Monolith (Flagship, FLG):
 * Monumental living tectonic ossuary (~1.6:1 height-to-width vertical fracture cluster):
 * - 9+ thick angular calcified bone-gray & bruised basalt osteoderm slabs with chipped edges
 *   and genuine CONCAVE inner faces split apart by growth over an active biological core
 * - Braided violet-crimson sinew tension web bridging EVERY floating slab & bone-shard
 *   to at least TWO neighbor plates or the core (reads unmistakably as one living organism)
 * - Recessed pulsing violet rift-core with stepped sphincter membrane baffle rings & dark occlusion folds
 * - Dominant dorsal/forward monolith slab, opposing flanking jaw/wing slabs, flatter rear venting face.
 * Zero rivets, thruster nozzles, antennas, cockpit glass, literal eyes or jaws.
 */
function buildKelOss(unit: UnitDef, body: THREE.Group, glows: THREE.Mesh[]): void {
  const km = getKuraxMaterials();
  const hw = unit.width * 0.5; // ~39 — ZERO oval slug base body! Massive tight fractured monolith rocks!

  // Tight recessed dark core crystal & glowing vertical Rift-Core fissure framed directly by massive rock slabs
  const riftCore = addMesh(body, new THREE.OctahedronGeometry(hw * 0.44, 1), km.sporeSac, 2.0, 1.0, 0, 0, 0, 0, 0.82, 2.2, 0.82);
  glows.push(riftCore);
  const coreSlit = addMesh(body, new THREE.BoxGeometry(14.0, 82.0, 7.5), km.violetGlow, 6.0, 2.0, 0);
  glows.push(coreSlit);
  const coreVortex = addMesh(body, new THREE.CircleGeometry(hw * 0.58, 24), km.vortex, 14.0, 1.0, 0, 0, Math.PI * 0.5, 0);
  coreVortex.userData.isNonDeck = true;
  glows.push(coreVortex);
  for (const [bx, ro, ri, dep, mat, freq] of [
    [16.0, hw * 0.58, hw * 0.38, 8.0, km.membrane, 6],
    [4.0, hw * 0.5, hw * 0.28, 7.0, km.occlusion, 8],
  ] as const) {
    const ring = makeMembraneBaffleRing(ro, ri, dep, 1.6, freq, mat, 18);
    ring.position.set(bx, 1.0, 0);
    body.add(ring);
  }

  // 9 BIGGER, TIGHTLY-CLUSTERED angular vertical fractured monolith slabs (no slug hull underneath!)
  const slabs: Array<{
    name: string;
    pos: [number, number, number];
    rot: [number, number, number];
    w: number;
    h: number;
    t: number;
    mat: THREE.Material;
    seed: number;
    anchors: Array<[number, number, number]>;
    taperTop?: number;
    taperBot?: number;
  }> = [
    // 1. Dominant colossal dorsal monolith slab tucked tightly over the core
    {
      name: 'dorsal_fwd',
      pos: [8.0, 38.0, 1.0],
      rot: [0.04, 0.14, -0.1],
      w: 44.0,
      h: 82.0,
      t: 20.0,
      mat: km.obsidian,
      seed: 101,
      taperTop: 0.24,
      taperBot: 0.62,
      anchors: [
        [4.0, 8.0, 6.0],
        [4.0, 8.0, -6.0],
        [-14.0, 26.0, -4.0],
        [8.0, 14.0, 20.0],
      ],
    },
    // 2. Towering jagged bone spire crown crest nestled tight into dorsal fracture
    {
      name: 'apex_cap',
      pos: [0.0, 72.0, -1.5],
      rot: [-0.06, -0.1, 0.08],
      w: 28.0,
      h: 44.0,
      t: 14.0,
      mat: km.bone,
      seed: 117,
      taperTop: 0.18,
      taperBot: 0.68,
      anchors: [
        [8.0, 52.0, 1.0],
        [-14.0, 42.0, -2.0],
      ],
    },
    // 3. Upper aft obsidian counter-monolith packed tightly behind dorsal_fwd
    {
      name: 'dorsal_aft',
      pos: [-20.0, 26.0, -2.0],
      rot: [-0.04, Math.PI - 0.12, 0.14],
      w: 38.0,
      h: 68.0,
      t: 18.0,
      mat: km.chitin,
      seed: 131,
      taperTop: 0.28,
      taperBot: 0.72,
      anchors: [
        [-14.0, 6.0, -6.0],
        [-14.0, 6.0, 6.0],
        [8.0, 24.0, 1.0],
      ],
    },
    // 4. Lower forward keel monolith rock plunging right beneath the rift core
    {
      name: 'ventral_fwd',
      pos: [8.0, -36.0, -1.5],
      rot: [-0.04, -0.1, 0.12],
      w: 42.0,
      h: 76.0,
      t: 19.0,
      mat: km.obsidian,
      seed: 149,
      taperTop: 0.64,
      taperBot: 0.22,
      anchors: [
        [4.0, -6.0, -5.0],
        [4.0, -6.0, 5.0],
        [-12.0, -24.0, 3.0],
      ],
    },
    // 5. Lower aft bone counter-monolith
    {
      name: 'ventral_aft',
      pos: [-18.0, -26.0, 2.0],
      rot: [0.04, Math.PI + 0.1, -0.12],
      w: 36.0,
      h: 60.0,
      t: 17.0,
      mat: km.darkBone,
      seed: 163,
      taperTop: 0.7,
      taperBot: 0.28,
      anchors: [
        [-14.0, -6.0, 6.0],
        [-14.0, -6.0, -6.0],
        [8.0, -24.0, -1.5],
      ],
    },
    // 6. Starboard flanking monolith jaw slab — bigger & pulled right in near the core!
    {
      name: 'wing_stbd',
      pos: [8.0, 4.0, 26.0],
      rot: [0.06, -Math.PI * 0.4, 0.06],
      w: 44.0,
      h: 68.0,
      t: 16.5,
      mat: km.darkBone,
      seed: 179,
      taperTop: 0.3,
      taperBot: 0.36,
      anchors: [
        [4.0, 4.0, 10.0],
        [6.0, 24.0, 6.0],
        [6.0, -22.0, 6.0],
      ],
    },
    // 7. Port flanking monolith jaw slab — bigger & pulled right in near the core!
    {
      name: 'wing_port',
      pos: [6.0, -2.0, -27.0],
      rot: [-0.06, Math.PI * 0.4, -0.08],
      w: 44.0,
      h: 64.0,
      t: 17.0,
      mat: km.bone,
      seed: 193,
      taperTop: 0.3,
      taperBot: 0.36,
      anchors: [
        [4.0, 2.0, -10.0],
        [6.0, 22.0, -6.0],
        [6.0, -22.0, -6.0],
      ],
    },
    // 8. Flank stern stabilizer rock (+Z) grounding rear starboard turrets ([−16,18], [−40,11])!
    {
      name: 'aft_stbd',
      pos: [-26.0, 2.0, 18.0],
      rot: [0.05, -Math.PI * 0.62, -0.04],
      w: 36.0,
      h: 48.0,
      t: 15.0,
      mat: km.obsidian,
      seed: 211,
      taperTop: 0.34,
      taperBot: 0.38,
      anchors: [
        [-16.0, 2.0, 6.0],
        [-16.0, 20.0, 2.0],
        [4.0, 4.0, 20.0],
      ],
    },
    // 9. Flank stern stabilizer rock (-Z) grounding rear port turrets ([−16,−18], [−40,−11])!
    {
      name: 'aft_port',
      pos: [-26.0, -2.0, -18.0],
      rot: [-0.05, Math.PI * 0.62, 0.04],
      w: 36.0,
      h: 46.0,
      t: 15.0,
      mat: km.chitin,
      seed: 229,
      taperTop: 0.34,
      taperBot: 0.38,
      anchors: [
        [-16.0, -2.0, -6.0],
        [-16.0, -20.0, -2.0],
        [4.0, -2.0, -20.0],
      ],
    },
  ];

  for (const s of slabs) {
    const mesh = makeOsteodermSlab({
      width: s.w,
      height: s.h,
      thickness: s.t,
      seed: s.seed,
      mat: s.mat,
      concaveDepth: s.t * 0.48,
      chippedJitter: 0.22,
      taperTop: s.taperTop ?? 0.32,
      taperBot: s.taperBot ?? 0.4,
    });
    mesh.position.set(...s.pos);
    mesh.rotation.set(...s.rot);
    body.add(mesh);

    for (let ai = 0; ai < s.anchors.length; ai++) {
      addSinewCable(body, s.pos, s.anchors[ai], 0.92, km.sinew, s.seed * 0.07 + ai * 1.4, 2);
    }
  }

  // Forward prow fracture rock monolith tucked right against the core while spanning the kr_ossuary_prism hardpoint (x=56)
  const prowShard = makeOsteodermSlab({
    width: 28.0,
    height: 48.0,
    thickness: 18.0,
    seed: 277,
    mat: km.bone,
    concaveDepth: 3.6,
    chippedJitter: 0.22,
    taperTop: 0.24,
    taperBot: 0.36,
  });
  prowShard.position.set(46.0, -4.0, 0);
  prowShard.rotation.set(0, 0, -0.18);
  body.add(prowShard);
  addSinewCable(body, [40.0, 4.0, 0], [12.0, 14.0, 6.0], 0.95, km.sinew, 3.1, 2);
  addSinewCable(body, [38.0, -12.0, 0], [12.0, -24.0, -4.0], 0.95, km.sinew, 4.7, 2);

  // Horizontal jagged rock mounting shelves inside the monolith cluster grounding all 6 turrets cleanly (ZERO slug oval!)
  for (const [tx, tz, sz, sd] of [
    [24.0, 16.0, 22.0, 601],
    [24.0, -16.0, 22.0, 613],
    [-16.0, 18.0, 24.0, 625],
    [-16.0, -18.0, 24.0, 637],
    [-40.0, 11.0, 20.0, 649],
    [-40.0, -11.0, 20.0, 661],
  ] as const) {
    const shelf = makeOsteodermSlab({
      width: sz,
      height: sz * 0.92,
      thickness: 9.0,
      seed: sd,
      mat: sd % 2 === 0 ? km.obsidian : km.darkBone,
      concaveDepth: 2.2,
      chippedJitter: 0.26,
      taperTop: 0.56,
      taperBot: 0.62,
      rings: 8,
    });
    shelf.position.set(tx, 2.0, tz);
    shelf.rotation.set(0, 0, -Math.PI * 0.5);
    body.add(shelf);
    addSinewCable(body, [tx, 1.0, tz], [0, 1.0, 0], 0.72, km.sinew, sd * 0.05, 1);
  }

  // Winged flanking orbiting osteoderm shards with fleshy inner socket hubs & taut sinew suspension rigs
  const wingedShards: Array<{
    pos: [number, number, number];
    socketOffset: [number, number, number];
    rot: [number, number, number];
    w: number;
    h: number;
    t: number;
    socketR: number;
    mat: THREE.Material;
    anchors: Array<[number, number, number]>;
    seed: number;
  }> = [
    // Starboard lower-mid prominent bone-gray winged shard
    {
      pos: [18.0, -16.0, 56.0],
      socketOffset: [-0.8, 0.0, -3.8],
      rot: [0.12, -Math.PI * 0.46, -0.22],
      w: 22.0,
      h: 38.0,
      t: 8.5,
      socketR: 3.9,
      mat: km.bone,
      anchors: [
        [14.0, 4.0, 32.0],
        [10.0, -10.0, 22.0],
        [12.0, -34.0, 14.0],
      ],
      seed: 307,
    },
    // Port lower-mid prominent bone-gray winged shard
    {
      pos: [16.0, -14.0, -54.0],
      socketOffset: [-0.8, 0.0, 3.8],
      rot: [-0.14, Math.PI * 0.44, 0.24],
      w: 20.0,
      h: 36.0,
      t: 8.2,
      socketR: 3.6,
      mat: km.bone,
      anchors: [
        [12.0, 6.0, -31.0],
        [8.0, -8.0, -22.0],
        [10.0, -32.0, -14.0],
      ],
      seed: 317,
    },
    // Starboard upper-mid darker basalt winged shard (smaller, set slightly aft)
    {
      pos: [-22.0, 28.0, 52.0],
      socketOffset: [0.5, -0.4, -3.2],
      rot: [0.16, -Math.PI * 0.56, 0.14],
      w: 16.0,
      h: 28.0,
      t: 7.2,
      socketR: 2.9,
      mat: km.darkBone,
      anchors: [
        [-16.0, 42.0, 14.0],
        [-18.0, 22.0, 24.0],
        [-8.0, 4.0, 32.0],
      ],
      seed: 331,
    },
    // Port upper-mid darker obsidian winged shard (smaller, set slightly aft)
    {
      pos: [-20.0, 32.0, -50.0],
      socketOffset: [0.5, -0.4, 3.0],
      rot: [-0.14, Math.PI * 0.56, -0.18],
      w: 14.5,
      h: 24.0,
      t: 6.8,
      socketR: 2.6,
      mat: km.obsidian,
      anchors: [
        [-14.0, 44.0, -14.0],
        [-16.0, 24.0, -24.0],
        [-6.0, 6.0, -32.0],
      ],
      seed: 347,
    },
  ];

  const socketGeo = new THREE.IcosahedronGeometry(1, 1);
  const collarGeo = new THREE.TorusGeometry(1, 0.24, 6, 10);
  for (const ws of wingedShards) {
    const m = makeOsteodermSlab({
      width: ws.w,
      height: ws.h,
      thickness: ws.t,
      seed: ws.seed,
      mat: ws.mat,
      concaveDepth: 2.2,
      chippedJitter: 0.3,
      taperTop: 0.16,
      taperBot: 0.14,
      rings: 8,
    });
    m.position.set(...ws.pos);
    m.rotation.set(...ws.rot);
    body.add(m);

    // Organic fleshy attachment socket & sinew collar on the inner face of each orbiting rock
    const sx = ws.pos[0] + ws.socketOffset[0];
    const sy = ws.pos[1] + ws.socketOffset[1];
    const sz = ws.pos[2] + ws.socketOffset[2];
    const socket = addMesh(
      body,
      socketGeo,
      km.flesh,
      sx,
      sy,
      sz,
      ws.rot[0],
      ws.rot[1],
      ws.rot[2],
      ws.socketR * 1.05,
      ws.socketR * 1.15,
      ws.socketR * 0.58,
    );
    socket.castShadow = true;
    addMesh(
      body,
      collarGeo,
      km.sinew,
      sx,
      sy,
      sz,
      ws.rot[0],
      ws.rot[1],
      ws.rot[2],
      ws.socketR * 0.96,
      ws.socketR * 1.04,
      ws.socketR * 0.65,
    );

    const anchorOrigin: [number, number, number] = [sx, sy, sz];
    for (let ai = 0; ai < ws.anchors.length; ai++) {
      addSinewCable(
        body,
        anchorOrigin,
        ws.anchors[ai],
        ai === 1 ? 0.68 : 0.54,
        km.sinew,
        ws.seed * 0.09 + ai * 1.7,
        1,
      );
    }
  }

  // Extra smaller tethered rock chips & fissure splinters flanking the lower spire and upper shoulders
  const miniShards: Array<{
    pos: [number, number, number];
    w: number;
    h: number;
    t: number;
    mat: THREE.Material;
    anchors: Array<[number, number, number]>;
    seed: number;
  }> = [
    // Lower spire floating chips (matching reference card flanking pebbles)
    { pos: [18.0, -46.0, 36.0], w: 6.5, h: 13.0, t: 4.5, mat: km.darkBone, anchors: [[12.0, -42.0, 12.0], [12.0, -32.0, 18.0]], seed: 367 },
    { pos: [16.0, -48.0, -35.0], w: 5.8, h: 11.5, t: 4.2, mat: km.bone, anchors: [[10.0, -44.0, -12.0], [12.0, -34.0, -20.0]], seed: 379 },
    { pos: [-28.0, -32.0, 38.0], w: 5.6, h: 10.5, t: 4.0, mat: km.obsidian, anchors: [[-18.0, -24.0, 16.0], [-12.0, -38.0, 10.0]], seed: 389 },
    { pos: [-30.0, -28.0, -38.0], w: 5.4, h: 10.0, t: 3.8, mat: km.darkBone, anchors: [[-18.0, -22.0, -16.0], [-12.0, -36.0, -10.0]], seed: 401 },
    // Upper forward fissure splinters
    { pos: [26.0, 26.0, 28.0], w: 9.0, h: 16.0, t: 5.0, mat: km.bone, anchors: [[12.0, 32.0, 8.0], [10.0, 12.0, 26.0]], seed: 419 },
    { pos: [24.0, 30.0, -26.0], w: 8.5, h: 15.0, t: 4.8, mat: km.obsidian, anchors: [[10.0, 36.0, -8.0], [8.0, 14.0, -26.0]], seed: 431 },
  ];
  for (const sh of miniShards) {
    const m = makeOsteodermSlab({
      width: sh.w,
      height: sh.h,
      thickness: sh.t,
      seed: sh.seed,
      mat: sh.mat,
      concaveDepth: 1.2,
      chippedJitter: 0.28,
      taperTop: 0.2,
      taperBot: 0.18,
      rings: 6,
    });
    m.position.set(...sh.pos);
    m.rotation.set(sh.seed * 0.13, sh.seed * 0.21, sh.pos[2] > 0 ? -0.18 : 0.22);
    body.add(m);

    for (let ai = 0; ai < sh.anchors.length; ai++) {
      addSinewCable(
        body,
        sh.pos,
        sh.anchors[ai],
        ai === 0 ? 0.44 : 0.36,
        km.sinew,
        sh.seed * 0.11 + ai * 1.9,
        1,
      );
    }
  }

  addOrganicVentFilaments(body, -42.0, [3.0, -2.5, 0.5], [-12.0, 0, 12.0], 18.0, 1.8, glows);
}

// =============================================================================
// TURRET DECK HEIGHTS & REGISTRY
// =============================================================================

export function getKuraxShipTurretDeckY(unitId: string): number | null {
  switch (unitId) {
    case 'kurax_base':
      return 6.8;
    case 'defense_station_kurax':
      return 4.6;
    case 'kurax_command_ship':
      return 3.0;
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
      return 5.8;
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
      return 3.8;
    case 'kel_rak_corv':
    case 'thrax':
    case 'mor_vec':
    case 'zan':
    case 'chor':
    case 'sil':
    case 'kel':
    case 'oss':
      return 2.2;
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
