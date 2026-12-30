import * as THREE from 'three';
import type { ShipTurretRig } from './shipModels';

export interface AshBurnSample {
  /** Darkened, desaturated RGB scalars in [0..1] for hull albedo. */
  r: number;
  g: number;
  b: number;
  /** Roughness (climbs toward 0.97 so scorched hulls look matte charcoal/ash). */
  roughness: number;
  /** Metalness (drops toward 0.08 as paint/armor chars into soot). */
  metalness: number;
  /** Dying inner coal emissive multiplier [0..1], cooling cleanly to 0 before wreck vanishes. */
  emberGlow: number;
}

/**
 * Computes progressive dark-ash burn material parameters over normalized scuttling
 * burn progress dp in [0..1] from an initial sRGB hex color.
 */
export function computeAshBurnStyle(dp: number, baseHex: number): AshBurnSample {
  const t = Math.max(0, Math.min(1, dp));
  const br = ((baseHex >> 16) & 255) / 255;
  const bg = ((baseHex >> 8) & 255) / 255;
  const bb = (baseHex & 255) / 255;

  // Luminance-based ash gray target so faction colors char down to dark cinder soot
  const luma = 0.2126 * br + 0.7152 * bg + 0.0722 * bb;
  const desat = Math.min(1, 0.45 + t * 0.55);
  const mr = br + (luma - br) * desat;
  const mg = bg + (luma - bg) * desat;
  const mb = bb + (luma - bb) * desat;

  // Darken from charred steel (~0.42) down to deep matte ash (~0.11) with faint warm soot undertone early on
  const scorchMul = 0.42 - t * 0.31;
  const ashFloor = 0.065 * (1 - t * 0.45);
  const r = Math.max(0.03, Math.min(1, mr * scorchMul + ashFloor * 1.04));
  const g = Math.max(0.03, Math.min(1, mg * scorchMul + ashFloor * 0.98));
  const b = Math.max(0.03, Math.min(1, mb * scorchMul + ashFloor * 0.95));

  const roughness = Math.min(0.98, 0.84 + t * 0.14);
  const metalness = Math.max(0.06, 0.28 * (1 - t * 0.78));

  // Subdued inner fracture coal glow right after snapping in half, cooling cleanly to zero dark ash
  const cool = Math.max(0, 1 - Math.max(0, t - 0.12) / 0.66);
  const emberGlow = cool * cool * 0.88;

  return { r, g, b, roughness, metalness, emberGlow };
}

export interface SplitGeometryResult {
  fore: THREE.BufferGeometry | null;
  aft: THREE.BufferGeometry | null;
  crossMinY: number;
  crossMaxY: number;
  crossMinZ: number;
  crossMaxZ: number;
  hasSplitCrossSection: boolean;
}

interface TriBucket {
  pos: number[];
  norm: number[];
  uv: number[];
}

const EPS = 1e-4;
const _tmpP0 = new THREE.Vector3();
const _tmpP1 = new THREE.Vector3();
const _tmpP2 = new THREE.Vector3();
const _tmpN0 = new THREE.Vector3();
const _tmpN1 = new THREE.Vector3();
const _tmpN2 = new THREE.Vector3();
const _tmpNormMat = new THREE.Matrix3();

function pushTri(
  bucket: TriBucket,
  ax: number, ay: number, az: number, anx: number, any_: number, anz: number, au: number, av: number,
  bx: number, by: number, bz: number, bnx: number, bny: number, bnz: number, bu: number, bv: number,
  cx: number, cy: number, cz: number, cnx: number, cny: number, cnz: number, cu: number, cv: number
): void {
  bucket.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  bucket.norm.push(anx, any_, anz, bnx, bny, bnz, cnx, cny, cnz);
  bucket.uv.push(au, av, bu, bv, cu, cv);
}

function createGeoFromBucket(b: TriBucket): THREE.BufferGeometry | null {
  if (b.pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Pure geometry slicer: transforms a BufferGeometry by `matrix` and cleanly splits every
 * triangle across the ship-midplane `x = 0` into fore (`x >= 0`) and aft (`x <= 0`) halves,
 * interpolating normals and UVs along cut edges and tracking cross-section bounds.
 */
export function splitGeometryAcrossLocalX(
  sourceGeo: THREE.BufferGeometry,
  matrix?: THREE.Matrix4
): SplitGeometryResult {
  const posAttr = sourceGeo.getAttribute('position');
  if (!posAttr || posAttr.count < 3) {
    return {
      fore: null,
      aft: null,
      crossMinY: 0,
      crossMaxY: 0,
      crossMinZ: 0,
      crossMaxZ: 0,
      hasSplitCrossSection: false,
    };
  }

  const normAttr = sourceGeo.getAttribute('normal');
  const uvAttr = sourceGeo.getAttribute('uv');
  const index = sourceGeo.index;

  const mat = matrix ?? new THREE.Matrix4();
  _tmpNormMat.getNormalMatrix(mat);

  const fore: TriBucket = { pos: [], norm: [], uv: [] };
  const aft: TriBucket = { pos: [], norm: [], uv: [] };

  let crossMinY = Infinity;
  let crossMaxY = -Infinity;
  let crossMinZ = Infinity;
  let crossMaxZ = -Infinity;
  let hasSplitCrossSection = false;

  const recordCross = (y: number, z: number) => {
    hasSplitCrossSection = true;
    if (y < crossMinY) crossMinY = y;
    if (y > crossMaxY) crossMaxY = y;
    if (z < crossMinZ) crossMinZ = z;
    if (z > crossMaxZ) crossMaxZ = z;
  };

  const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);

  for (let ti = 0; ti < triCount; ti++) {
    const i0 = index ? index.getX(ti * 3) : ti * 3;
    const i1 = index ? index.getX(ti * 3 + 1) : ti * 3 + 1;
    const i2 = index ? index.getX(ti * 3 + 2) : ti * 3 + 2;

    _tmpP0.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
    _tmpP1.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
    _tmpP2.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);

    if (normAttr) {
      _tmpN0.fromBufferAttribute(normAttr, i0).applyMatrix3(_tmpNormMat).normalize();
      _tmpN1.fromBufferAttribute(normAttr, i1).applyMatrix3(_tmpNormMat).normalize();
      _tmpN2.fromBufferAttribute(normAttr, i2).applyMatrix3(_tmpNormMat).normalize();
    } else {
      _tmpN0.subVectors(_tmpP1, _tmpP0).cross(_tmpN1.subVectors(_tmpP2, _tmpP0)).normalize();
      _tmpN1.copy(_tmpN0);
      _tmpN2.copy(_tmpN0);
    }

    const u0 = uvAttr ? uvAttr.getX(i0) : 0;
    const v0 = uvAttr ? uvAttr.getY(i0) : 0;
    const u1 = uvAttr ? uvAttr.getX(i1) : 0;
    const v1 = uvAttr ? uvAttr.getY(i1) : 0;
    const u2 = uvAttr ? uvAttr.getX(i2) : 0;
    const v2 = uvAttr ? uvAttr.getY(i2) : 0;

    const x0 = _tmpP0.x;
    const x1 = _tmpP1.x;
    const x2 = _tmpP2.x;

    if (x0 >= -EPS && x1 >= -EPS && x2 >= -EPS) {
      pushTri(
        fore,
        _tmpP0.x, _tmpP0.y, _tmpP0.z, _tmpN0.x, _tmpN0.y, _tmpN0.z, u0, v0,
        _tmpP1.x, _tmpP1.y, _tmpP1.z, _tmpN1.x, _tmpN1.y, _tmpN1.z, u1, v1,
        _tmpP2.x, _tmpP2.y, _tmpP2.z, _tmpN2.x, _tmpN2.y, _tmpN2.z, u2, v2
      );
      continue;
    }
    if (x0 <= EPS && x1 <= EPS && x2 <= EPS) {
      pushTri(
        aft,
        _tmpP0.x, _tmpP0.y, _tmpP0.z, _tmpN0.x, _tmpN0.y, _tmpN0.z, u0, v0,
        _tmpP1.x, _tmpP1.y, _tmpP1.z, _tmpN1.x, _tmpN1.y, _tmpN1.z, u1, v1,
        _tmpP2.x, _tmpP2.y, _tmpP2.z, _tmpN2.x, _tmpN2.y, _tmpN2.z, u2, v2
      );
      continue;
    }

    // Rotate cyclically so vertex A is the lone vertex on its side of x = 0 (preserves CCW winding!)
    const posCount = (x0 >= 0 ? 1 : 0) + (x1 >= 0 ? 1 : 0) + (x2 >= 0 ? 1 : 0);
    const wantPosSolo = posCount === 1;
    let rot = 0;
    if ((x1 >= 0) === wantPosSolo && (x0 >= 0) !== wantPosSolo) rot = 1;
    else if ((x2 >= 0) === wantPosSolo && (x0 >= 0) !== wantPosSolo && (x1 >= 0) !== wantPosSolo) rot = 2;

    const verts = [
      { x: _tmpP0.x, y: _tmpP0.y, z: _tmpP0.z, nx: _tmpN0.x, ny: _tmpN0.y, nz: _tmpN0.z, u: u0, v: v0 },
      { x: _tmpP1.x, y: _tmpP1.y, z: _tmpP1.z, nx: _tmpN1.x, ny: _tmpN1.y, nz: _tmpN1.z, u: u1, v: v1 },
      { x: _tmpP2.x, y: _tmpP2.y, z: _tmpP2.z, nx: _tmpN2.x, ny: _tmpN2.y, nz: _tmpN2.z, u: u2, v: v2 },
    ];
    const A = verts[rot];
    const B = verts[(rot + 1) % 3];
    const C = verts[(rot + 2) % 3];

    const tAB = Math.max(0, Math.min(1, -A.x / (B.x - A.x || 1e-6)));
    const tAC = Math.max(0, Math.min(1, -A.x / (C.x - A.x || 1e-6)));

    const iABy = A.y + (B.y - A.y) * tAB;
    const iABz = A.z + (B.z - A.z) * tAB;
    const iABnx = A.nx + (B.nx - A.nx) * tAB;
    const iABny = A.ny + (B.ny - A.ny) * tAB;
    const iABnz = A.nz + (B.nz - A.nz) * tAB;
    const iABnLen = Math.hypot(iABnx, iABny, iABnz) || 1;
    const iABu = A.u + (B.u - A.u) * tAB;
    const iABv = A.v + (B.v - A.v) * tAB;

    const iACy = A.y + (C.y - A.y) * tAC;
    const iACz = A.z + (C.z - A.z) * tAC;
    const iACnx = A.nx + (C.nx - A.nx) * tAC;
    const iACny = A.ny + (C.ny - A.ny) * tAC;
    const iACnz = A.nz + (C.nz - A.nz) * tAC;
    const iACnLen = Math.hypot(iACnx, iACny, iACnz) || 1;
    const iACu = A.u + (C.u - A.u) * tAC;
    const iACv = A.v + (C.v - A.v) * tAC;

    recordCross(iABy, iABz);
    recordCross(iACy, iACz);

    const soloBucket = wantPosSolo ? fore : aft;
    const pairBucket = wantPosSolo ? aft : fore;

    pushTri(
      soloBucket,
      A.x, A.y, A.z, A.nx, A.ny, A.nz, A.u, A.v,
      0, iABy, iABz, iABnx / iABnLen, iABny / iABnLen, iABnz / iABnLen, iABu, iABv,
      0, iACy, iACz, iACnx / iACnLen, iACny / iACnLen, iACnz / iACnLen, iACu, iACv
    );

    pushTri(
      pairBucket,
      0, iABy, iABz, iABnx / iABnLen, iABny / iABnLen, iABnz / iABnLen, iABu, iABv,
      B.x, B.y, B.z, B.nx, B.ny, B.nz, B.u, B.v,
      C.x, C.y, C.z, C.nx, C.ny, C.nz, C.u, C.v
    );
    pushTri(
      pairBucket,
      0, iABy, iABz, iABnx / iABnLen, iABny / iABnLen, iABnz / iABnLen, iABu, iABv,
      C.x, C.y, C.z, C.nx, C.ny, C.nz, C.u, C.v,
      0, iACy, iACz, iACnx / iACnLen, iACny / iACnLen, iACnz / iACnLen, iACu, iACv
    );
  }

  return {
    fore: createGeoFromBucket(fore),
    aft: createGeoFromBucket(aft),
    crossMinY: hasSplitCrossSection ? crossMinY : 0,
    crossMaxY: hasSplitCrossSection ? crossMaxY : 0,
    crossMinZ: hasSplitCrossSection ? crossMinZ : 0,
    crossMaxZ: hasSplitCrossSection ? crossMaxZ : 0,
    hasSplitCrossSection,
  };
}

export interface ScuttledShipVisual {
  container: THREE.Group;
  foreHalf: THREE.Group;
  aftHalf: THREE.Group;
  hullMats: THREE.MeshStandardMaterial[];
  emberMats: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

function appendBucket(target: TriBucket, srcGeo: THREE.BufferGeometry): void {
  const pos = srcGeo.getAttribute('position');
  const norm = srcGeo.getAttribute('normal');
  const uv = srcGeo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    target.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (norm) target.norm.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    else target.norm.push(0, 1, 0);
    if (uv) target.uv.push(uv.getX(i), uv.getY(i));
    else target.uv.push(0, 0);
  }
}

/**
 * Splits a warship's `body` cleanly across mid-ship `x = 0` into independent `foreHalf`
 * and `aftHalf` groups with charred internal fracture bulkheads, torn structural girders,
 * extinguished lights, and cooling ember coals.
 */
export function buildScuttledShipHalves(
  body: THREE.Group,
  turrets: ShipTurretRig[],
  seed = 1
): ScuttledShipVisual {
  const container = new THREE.Group();
  container.scale.copy(body.scale);

  const foreHalf = new THREE.Group();
  const aftHalf = new THREE.Group();
  container.add(foreHalf);
  container.add(aftHalf);

  const turretRoots = new Set<THREE.Object3D>();
  for (const t of turrets) turretRoots.add(t.pivot);

  const isInsideTurret = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== body) {
      if (turretRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  // Compute local transforms strictly relative to `body` (ignoring `body.scale` since `container` carries it)
  const relMatrixMap = new Map<THREE.Object3D, THREE.Matrix4>();
  relMatrixMap.set(body, new THREE.Matrix4());
  const computeRelMatrix = (obj: THREE.Object3D): THREE.Matrix4 => {
    const cached = relMatrixMap.get(obj);
    if (cached) return cached;
    obj.updateMatrix();
    const parentMat = obj.parent ? computeRelMatrix(obj.parent) : new THREE.Matrix4();
    const m = new THREE.Matrix4().multiplyMatrices(parentMat, obj.matrix);
    relMatrixMap.set(obj, m);
    return m;
  };

  // Group triangles by material bucket so each half renders in minimal draw calls
  interface MatBucket {
    matKey: string;
    baseHex: number;
    isDeadGlow: boolean;
    fore: TriBucket;
    aft: TriBucket;
  }
  const buckets = new Map<string, MatBucket>();
  const ensureBucket = (matKey: string, baseHex: number, isDeadGlow: boolean): MatBucket => {
    let b = buckets.get(matKey);
    if (!b) {
      b = {
        matKey,
        baseHex,
        isDeadGlow,
        fore: { pos: [], norm: [], uv: [] },
        aft: { pos: [], norm: [], uv: [] },
      };
      buckets.set(matKey, b);
    }
    return b;
  };

  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let hasCross = false;

  body.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (mesh.userData?.isAfterburner || mesh.userData?.isDecal || mesh.userData?.isNavLight) return;
    if (isInsideTurret(mesh)) return;

    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!rawMat) return;
    const matAny = rawMat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
    if (matAny.blending === THREE.AdditiveBlending) return;
    if (matAny.transparent && (matAny.opacity ?? 1) <= 0.35) return;

    const isDeadGlow = Boolean(matAny.isMeshBasicMaterial);
    const hex = isDeadGlow ? 0x18191d : (matAny.color ? matAny.color.getHex() : 0x4b5563);
    const matKey = isDeadGlow ? 'dead_glow' : `std_${hex}`;
    const bucket = ensureBucket(matKey, hex, isDeadGlow);

    const relMat = computeRelMatrix(mesh);
    const split = splitGeometryAcrossLocalX(mesh.geometry, relMat);

    if (split.hasSplitCrossSection) {
      hasCross = true;
      if (split.crossMinY < minY) minY = split.crossMinY;
      if (split.crossMaxY > maxY) maxY = split.crossMaxY;
      if (split.crossMinZ < minZ) minZ = split.crossMinZ;
      if (split.crossMaxZ > maxZ) maxZ = split.crossMaxZ;
    }

    if (split.fore) {
      appendBucket(bucket.fore, split.fore);
      split.fore.dispose();
    }
    if (split.aft) {
      appendBucket(bucket.aft, split.aft);
      split.aft.dispose();
    }
  });

  const hullMats: THREE.MeshStandardMaterial[] = [];
  const emberMats: THREE.MeshStandardMaterial[] = [];
  const createdGeos: THREE.BufferGeometry[] = [];
  const createdMats: THREE.Material[] = [];

  for (const b of buckets.values()) {
    const mat = new THREE.MeshStandardMaterial({
      color: b.baseHex,
      roughness: b.isDeadGlow ? 0.96 : 0.86,
      metalness: b.isDeadGlow ? 0.06 : 0.28,
      emissive: 0x000000,
      emissiveIntensity: 0,
      side: THREE.DoubleSide,
    });
    mat.userData.__baseColor = b.baseHex;
    hullMats.push(mat);
    createdMats.push(mat);

    const foreGeo = createGeoFromBucket(b.fore);
    if (foreGeo) {
      createdGeos.push(foreGeo);
      foreHalf.add(new THREE.Mesh(foreGeo, mat));
    }
    const aftGeo = createGeoFromBucket(b.aft);
    if (aftGeo) {
      createdGeos.push(aftGeo);
      aftHalf.add(new THREE.Mesh(aftGeo, mat));
    }
  }

  // Clone intact turret rigs into foreHalf or aftHalf with charred materials so turrets tilt with their broken hull half
  const turretCharMat = new THREE.MeshStandardMaterial({
    color: 0x2c3038,
    roughness: 0.9,
    metalness: 0.26,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  turretCharMat.userData.__baseColor = 0x3b424d;
  hullMats.push(turretCharMat);
  createdMats.push(turretCharMat);

  for (const t of turrets) {
    const tClone = t.pivot.clone(true);
    tClone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) m.material = turretCharMat;
    });
    if (t.pivot.position.x >= 0) foreHalf.add(tClone);
    else aftHalf.add(tClone);
  }

  // Seal the exposed mid-ship break at x = 0 with charred bulkheads, snapped deck girders, and cooling ember seams
  if (hasCross && Number.isFinite(minY) && Number.isFinite(minZ)) {
    const capH = Math.max(2.2, (maxY - minY) * 0.86);
    const capW = Math.max(3.6, (maxZ - minZ) * 0.88);
    const capCy = (minY + maxY) * 0.5;
    const capCz = (minZ + maxZ) * 0.5;

    const bulkheadMat = new THREE.MeshStandardMaterial({
      color: 0x151417,
      roughness: 0.97,
      metalness: 0.1,
    });
    bulkheadMat.userData.__baseColor = 0x1c1b1f;
    hullMats.push(bulkheadMat);
    createdMats.push(bulkheadMat);

    const coalMat = new THREE.MeshStandardMaterial({
      color: 0x1c1513,
      roughness: 0.95,
      metalness: 0.05,
      emissive: new THREE.Color(0xd9480f),
      emissiveIntensity: 0.75,
    });
    emberMats.push(coalMat);
    createdMats.push(coalMat);

    const capGeo = new THREE.BoxGeometry(1.4, capH * 0.78, capW * 0.82);
    const innerRibGeo = new THREE.BoxGeometry(2.6, Math.max(0.6, capH * 0.22), Math.max(1.2, capW * 0.22));
    const emberBarGeo = new THREE.BoxGeometry(1.1, Math.max(0.5, capH * 0.34), Math.max(1.0, capW * 0.36));
    createdGeos.push(capGeo, innerRibGeo, emberBarGeo);

    const addBulkheadCaps = (targetGroup: THREE.Group, dir: 1 | -1) => {
      // Recessed charred armor bulkhead sealing interior cavity
      const plate = new THREE.Mesh(capGeo, bulkheadMat);
      plate.position.set(dir * 0.75, capCy, capCz);
      targetGroup.add(plate);

      // Jagged snapped structural I-beams protruding across x = 0
      const ribOffsets = [-0.34, -0.1, 0.14, 0.34];
      for (let ri = 0; ri < ribOffsets.length; ri++) {
        const zOff = capCz + capW * ribOffsets[ri];
        const yOff = capCy + ((ri + seed) % 2 === 0 ? 0.16 : -0.16) * capH;
        const rib = new THREE.Mesh(innerRibGeo, bulkheadMat);
        rib.position.set(-dir * (0.4 + ((ri * 17 + seed) % 5) * 0.32), yOff, zOff);
        rib.rotation.z = ((ri % 2 === 0 ? 1 : -1) * 0.14);
        rib.rotation.y = ((ri % 3) - 1) * 0.12;
        targetGroup.add(rib);
      }

      // Smoldering coal core strips tucked inside the snapped bulkhead
      for (const ez of [-capW * 0.18, capW * 0.18]) {
        const coal = new THREE.Mesh(emberBarGeo, coalMat);
        coal.position.set(dir * 0.15, capCy, capCz + ez);
        targetGroup.add(coal);
      }
    };

    addBulkheadCaps(foreHalf, 1);
    addBulkheadCaps(aftHalf, -1);
  }

  return {
    container,
    foreHalf,
    aftHalf,
    hullMats,
    emberMats,
    dispose: () => {
      for (const g of createdGeos) g.dispose();
      for (const m of createdMats) m.dispose();
    },
  };
}
