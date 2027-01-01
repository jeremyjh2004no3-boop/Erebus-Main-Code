import * as THREE from 'three';

export interface TurretSweepInput {
  pivot: THREE.Object3D;
}

export interface SilhouetteShieldOptions {
  turrets?: TurretSweepInput[];
  fallbackLength?: number;
  fallbackWidth?: number;
  fallbackHeight?: number;
}

export interface SilhouetteShieldMetrics {
  clearance: number;
  minGap: number;
  hitRadius: number;
  vertexCount: number;
  triangleCount: number;
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
}

interface TurretSweepCylinder {
  px: number;
  pz: number;
  yMin: number;
  yMax: number;
  r: number;
}

/** Exact squared distance from 3D point P to triangle ABC (Ericson Voronoi regions, zero allocations). */
export function pointToTriangleDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    return apx * apx + apy * apy + apz * apz;
  }

  const bpx = px - bx;
  const bpy = py - by;
  const bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const dx = apx - abx * v;
    const dy = apy - aby * v;
    const dz = apz - abz * v;
    return dx * dx + dy * dy + dz * dz;
  }

  const cpx = px - cx;
  const cpy = py - cy;
  const cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const dx = apx - acx * w;
    const dy = apy - acy * w;
    const dz = apz - acz * w;
    return dx * dx + dy * dy + dz * dz;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const dx = bpx - (cx - bx) * w;
    const dy = bpy - (cy - by) * w;
    const dz = bpz - (cz - bz) * w;
    return dx * dx + dy * dy + dz * dz;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  const dx = apx - abx * v - acx * w;
  const dy = apy - aby * v - acy * w;
  const dz = apz - abz * v - acz * w;
  return dx * dx + dy * dy + dz * dz;
}

/** Ray-triangle intersection distance t (>= 0) using Möller–Trumbore; returns -1 on miss. */
function rayTriangleT(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const e1x = bx - ax;
  const e1y = by - ay;
  const e1z = bz - az;
  const e2x = cx - ax;
  const e2y = cy - ay;
  const e2z = cz - az;

  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-8) return -1;

  const invDet = 1 / det;
  const tx = ox - ax;
  const ty = oy - ay;
  const tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < -1e-4 || u > 1 + 1e-4) return -1;

  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * invDet;
  if (v < -1e-4 || u + v > 1 + 1e-4) return -1;

  const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  return t >= 0 ? t : -1;
}

/**
 * Intersects a local-space ray `(origin, dir)` against a BufferGeometry (works even when mesh.visible === false).
 * Returns true and populates `out` with the closest hit point if struck.
 */
export function intersectRayWithShieldGeometry(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  geometry: THREE.BufferGeometry,
  out: THREE.Vector3
): boolean {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return false;
  const idxAttr = geometry.getIndex();
  const len = Math.hypot(dirX, dirY, dirZ);
  if (len < 1e-8) return false;
  const ndx = dirX / len;
  const ndy = dirY / len;
  const ndz = dirZ / len;

  // Quick ray-AABB reject if boundingBox exists
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  if (bb) {
    let tmin = -Infinity;
    let tmax = Infinity;
    const invX = Math.abs(ndx) > 1e-8 ? 1 / ndx : 1e8;
    const invY = Math.abs(ndy) > 1e-8 ? 1 / ndy : 1e8;
    const invZ = Math.abs(ndz) > 1e-8 ? 1 / ndz : 1e8;
    let t1 = (bb.min.x - originX) * invX;
    let t2 = (bb.max.x - originX) * invX;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (bb.min.y - originY) * invY;
    t2 = (bb.max.y - originY) * invY;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (bb.min.z - originZ) * invZ;
    t2 = (bb.max.z - originZ) * invZ;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax < 0 || tmin > tmax) return false;
  }

  let bestT = Infinity;
  const posArr = posAttr.array as Float32Array;

  if (idxAttr) {
    const idxArr = idxAttr.array;
    for (let i = 0; i < idxArr.length; i += 3) {
      const ia = idxArr[i] * 3;
      const ib = idxArr[i + 1] * 3;
      const ic = idxArr[i + 2] * 3;
      const t = rayTriangleT(
        originX,
        originY,
        originZ,
        ndx,
        ndy,
        ndz,
        posArr[ia],
        posArr[ia + 1],
        posArr[ia + 2],
        posArr[ib],
        posArr[ib + 1],
        posArr[ib + 2],
        posArr[ic],
        posArr[ic + 1],
        posArr[ic + 2]
      );
      if (t >= 0 && t < bestT) bestT = t;
    }
  } else {
    for (let i = 0; i < posAttr.count; i += 3) {
      const ia = i * 3;
      const ib = (i + 1) * 3;
      const ic = (i + 2) * 3;
      const t = rayTriangleT(
        originX,
        originY,
        originZ,
        ndx,
        ndy,
        ndz,
        posArr[ia],
        posArr[ia + 1],
        posArr[ia + 2],
        posArr[ib],
        posArr[ib + 1],
        posArr[ib + 2],
        posArr[ic],
        posArr[ic + 1],
        posArr[ic + 2]
      );
      if (t >= 0 && t < bestT) bestT = t;
    }
  }

  if (!Number.isFinite(bestT)) return false;
  out.set(originX + ndx * bestT, originY + ndy * bestT, originZ + ndz * bestT);
  return true;
}

/**
 * Generates a tightly silhouette-hugging, watertight, non-overlapping 3D energy shield BufferGeometry
 * in `root`-local coordinates around the ship's solid hull and turrets (including 360° turret sweeps).
 */
export function buildSilhouetteShieldGeometry(
  solidMeshes: THREE.Mesh[],
  options: SilhouetteShieldOptions = {}
): THREE.BufferGeometry {
  const hullBounds = new THREE.Box3();
  const triList: number[] = [];
  const triBounds: number[] = [];
  const guardPts: number[] = [];
  const guardSeen = new Set<string>();
  const turretSweeps: TurretSweepCylinder[] = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const tmpP = new THREE.Vector3();

  const pushGuardPt = (x: number, y: number, z: number) => {
    const key = `${Math.round(x * 20)},${Math.round(y * 20)},${Math.round(z * 20)}`;
    if (guardSeen.has(key)) return;
    guardSeen.add(key);
    guardPts.push(x, y, z);
  };

  for (let mi = 0; mi < solidMeshes.length; mi++) {
    const m = solidMeshes[mi];
    const posAttr = m.geometry?.getAttribute('position');
    if (!posAttr || posAttr.count < 3) continue;

    const mb = new THREE.Box3().setFromObject(m);
    if (!Number.isFinite(mb.min.x)) continue;
    hullBounds.union(mb);

    const mat = m.matrixWorld;
    const idxAttr = m.geometry.getIndex();

    if (idxAttr) {
      const idx = idxAttr.array;
      for (let i = 0; i < idx.length; i += 3) {
        vA.fromBufferAttribute(posAttr, idx[i]).applyMatrix4(mat);
        vB.fromBufferAttribute(posAttr, idx[i + 1]).applyMatrix4(mat);
        vC.fromBufferAttribute(posAttr, idx[i + 2]).applyMatrix4(mat);

        const ex1 = vB.x - vA.x;
        const ey1 = vB.y - vA.y;
        const ez1 = vB.z - vA.z;
        const ex2 = vC.x - vA.x;
        const ey2 = vC.y - vA.y;
        const ez2 = vC.z - vA.z;
        const cx = ey1 * ez2 - ez1 * ey2;
        const cy = ez1 * ex2 - ex1 * ez2;
        const cz = ex1 * ey2 - ey1 * ex2;
        if (cx * cx + cy * cy + cz * cz < 1e-10) continue;

        triList.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
        triBounds.push(
          Math.min(vA.x, vB.x, vC.x),
          Math.max(vA.x, vB.x, vC.x),
          Math.min(vA.y, vB.y, vC.y),
          Math.max(vA.y, vB.y, vC.y),
          Math.min(vA.z, vB.z, vC.z),
          Math.max(vA.z, vB.z, vC.z)
        );
        pushGuardPt(vA.x, vA.y, vA.z);
        pushGuardPt(vB.x, vB.y, vB.z);
        pushGuardPt(vC.x, vC.y, vC.z);
      }
    } else {
      for (let i = 0; i + 2 < posAttr.count; i += 3) {
        vA.fromBufferAttribute(posAttr, i).applyMatrix4(mat);
        vB.fromBufferAttribute(posAttr, i + 1).applyMatrix4(mat);
        vC.fromBufferAttribute(posAttr, i + 2).applyMatrix4(mat);

        const ex1 = vB.x - vA.x;
        const ey1 = vB.y - vA.y;
        const ez1 = vB.z - vA.z;
        const ex2 = vC.x - vA.x;
        const ey2 = vC.y - vA.y;
        const ez2 = vC.z - vA.z;
        const cx = ey1 * ez2 - ez1 * ey2;
        const cy = ez1 * ex2 - ex1 * ez2;
        const cz = ex1 * ey2 - ey1 * ex2;
        if (cx * cx + cy * cy + cz * cz < 1e-10) continue;

        triList.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
        triBounds.push(
          Math.min(vA.x, vB.x, vC.x),
          Math.max(vA.x, vB.x, vC.x),
          Math.min(vA.y, vB.y, vC.y),
          Math.max(vA.y, vB.y, vC.y),
          Math.min(vA.z, vB.z, vC.z),
          Math.max(vA.z, vB.z, vC.z)
        );
        pushGuardPt(vA.x, vA.y, vA.z);
        pushGuardPt(vB.x, vB.y, vB.z);
        pushGuardPt(vC.x, vC.y, vC.z);
      }
    }
  }

  // Include full 360° barrel sweep cylinders around rotating turrets so barrels never clip the shield
  if (options.turrets) {
    for (let ti = 0; ti < options.turrets.length; ti++) {
      const pivot = options.turrets[ti].pivot;
      pivot.getWorldPosition(tmpP);
      const px = tmpP.x;
      const pz = tmpP.z;
      let yMin = Infinity;
      let yMax = -Infinity;
      let maxRSq = 0;
      pivot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const pAttr = obj.geometry?.getAttribute('position');
        if (!pAttr) return;
        const step = Math.max(1, Math.floor(pAttr.count / 48));
        for (let k = 0; k < pAttr.count; k += step) {
          vA.fromBufferAttribute(pAttr, k).applyMatrix4(obj.matrixWorld);
          if (vA.y < yMin) yMin = vA.y;
          if (vA.y > yMax) yMax = vA.y;
          const rSq = (vA.x - px) * (vA.x - px) + (vA.z - pz) * (vA.z - pz);
          if (rSq > maxRSq) maxRSq = rSq;
        }
      });
      if (Number.isFinite(yMin) && maxRSq > 0.01) {
        const r = Math.sqrt(maxRSq);
        turretSweeps.push({ px, pz, yMin, yMax, r });
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          const rx = px + Math.cos(ang) * r;
          const rz = pz + Math.sin(ang) * r;
          pushGuardPt(rx, yMin, rz);
          pushGuardPt(rx, yMax, rz);
        }
      }
    }
  }

  // Degenerate safety fallback when a model has no solid meshes
  if (hullBounds.isEmpty() || triList.length === 0) {
    const fl = Math.max(8, options.fallbackLength ?? 20);
    const fw = Math.max(6, options.fallbackWidth ?? 12);
    const fh = Math.max(5, options.fallbackHeight ?? 10);
    const geo = new THREE.SphereGeometry(1, 24, 16);
    geo.scale(fl * 0.58, fh * 0.6, fw * 0.58);
    geo.computeBoundingBox();
    geo.userData.shieldMetrics = {
      clearance: 2.5,
      minGap: 1.8,
      hitRadius: Math.max(9, Math.min(28, Math.min(fl, fw) * 0.5)),
      vertexCount: geo.getAttribute('position').count,
      triangleCount: (geo.getIndex()?.count ?? 0) / 3,
      boundsMin: [geo.boundingBox!.min.x, geo.boundingBox!.min.y, geo.boundingBox!.min.z],
      boundsMax: [geo.boundingBox!.max.x, geo.boundingBox!.max.y, geo.boundingBox!.max.z],
    } satisfies SilhouetteShieldMetrics;
    return geo;
  }

  const center = hullBounds.getCenter(new THREE.Vector3());
  const half = hullBounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const hx = Math.max(0.5, half.x);
  const hy = Math.max(0.5, half.y);
  const hz = Math.max(0.5, half.z);
  const cx = center.x;
  const cy = center.y;
  const cz = center.z;

  const baseSpan = Math.min(hx, hz);
  const clearance = Math.max(1.55, Math.min(7.2, baseSpan * 0.145 + 0.95));
  const minGap = clearance * 0.72;
  const queryR = clearance * 1.4;
  const clearanceSq = clearance * clearance;

  // Build fast XZ spatial grid over ship triangles
  const GRID = 14;
  const gMinX = hullBounds.min.x - queryR - 0.5;
  const gMaxX = hullBounds.max.x + queryR + 0.5;
  const gMinZ = hullBounds.min.z - queryR - 0.5;
  const gMaxZ = hullBounds.max.z + queryR + 0.5;
  const invCellX = GRID / Math.max(1e-3, gMaxX - gMinX);
  const invCellZ = GRID / Math.max(1e-3, gMaxZ - gMinZ);
  const cells: number[][] = new Array(GRID * GRID);
  for (let i = 0; i < cells.length; i++) cells[i] = [];

  const triCount = triList.length / 9;
  for (let ti = 0; ti < triCount; ti++) {
    const bOff = ti * 6;
    const x0 = Math.max(0, Math.min(GRID - 1, Math.floor((triBounds[bOff] - queryR - gMinX) * invCellX)));
    const x1 = Math.max(0, Math.min(GRID - 1, Math.floor((triBounds[bOff + 1] + queryR - gMinX) * invCellX)));
    const z0 = Math.max(0, Math.min(GRID - 1, Math.floor((triBounds[bOff + 4] - queryR - gMinZ) * invCellZ)));
    const z1 = Math.max(0, Math.min(GRID - 1, Math.floor((triBounds[bOff + 5] + queryR - gMinZ) * invCellZ)));
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        cells[gx * GRID + gz].push(ti);
      }
    }
  }

  /** Computes exact min dist^2 to ship (or > queryR^2 when strictly outside queryR). */
  const minShipDistSq = (px: number, py: number, pz: number, maxRadius: number): number => {
    let bestSq = Infinity;
    for (let si = 0; si < turretSweeps.length; si++) {
      const ts = turretSweeps[si];
      const dy = py < ts.yMin ? ts.yMin - py : py > ts.yMax ? py - ts.yMax : 0;
      const dr = Math.max(0, Math.hypot(px - ts.px, pz - ts.pz) - ts.r);
      const dSq = dr * dr + dy * dy;
      if (dSq < bestSq) bestSq = dSq;
    }

    const gx = Math.floor((px - gMinX) * invCellX);
    const gz = Math.floor((pz - gMinZ) * invCellZ);
    if (gx >= 0 && gx < GRID && gz >= 0 && gz < GRID) {
      const bucket = cells[gx * GRID + gz];
      for (let bi = 0; bi < bucket.length; bi++) {
        const ti = bucket[bi];
        const bOff = ti * 6;
        if (
          px < triBounds[bOff] - maxRadius ||
          px > triBounds[bOff + 1] + maxRadius ||
          py < triBounds[bOff + 2] - maxRadius ||
          py > triBounds[bOff + 3] + maxRadius ||
          pz < triBounds[bOff + 4] - maxRadius ||
          pz > triBounds[bOff + 5] + maxRadius
        ) {
          continue;
        }
        const tOff = ti * 9;
        const dSq = pointToTriangleDistSq(
          px,
          py,
          pz,
          triList[tOff],
          triList[tOff + 1],
          triList[tOff + 2],
          triList[tOff + 3],
          triList[tOff + 4],
          triList[tOff + 5],
          triList[tOff + 6],
          triList[tOff + 7],
          triList[tOff + 8]
        );
        if (dSq < bestSq) bestSq = dSq;
      }
    }
    return bestSq;
  };

  // Orient capsule medial spine AB along dominant horizontal ship axis (guarantees star-convex non-crossing rays!)
  let axX = 1,
    axY = 0,
    axZ = 0;
  let uX = 0,
    uY = 1,
    uZ = 0;
  let vX = 0,
    vY = 0,
    vZ = 1;
  let spineHalf = 0;

  if (hx >= hz * 1.15 && hx > hy * 1.15) {
    spineHalf = Math.min(hx * 0.68, Math.max(0, hx - Math.max(hz * 0.82, hy * 1.05, 0.5)));
  } else if (hz >= hx * 1.15 && hz > hy * 1.15) {
    axX = 0;
    axY = 0;
    axZ = 1;
    uX = 1;
    uY = 0;
    uZ = 0;
    vX = 0;
    vY = 1;
    vZ = 0;
    spineHalf = Math.min(hz * 0.68, Math.max(0, hz - Math.max(hx * 0.82, hy * 1.05, 0.5)));
  }

  const endAx = cx - axX * spineHalf;
  const endAy = cy - axY * spineHalf;
  const endAz = cz - axZ * spineHalf;
  const endBx = cx + axX * spineHalf;
  const endBy = cy + axY * spineHalf;
  const endBz = cz + axZ * spineHalf;

  // Build uniform capsule ray parameterization: south pole + rings + north pole
  const nRing = 28;
  const nCap = 7;
  const nBody = spineHalf > 0.25 ? Math.max(7, Math.min(16, Math.round((spineHalf * 2) / Math.max(2.0, baseSpan * 0.48)))) : 1;

  interface RingSpec {
    qx: number;
    qy: number;
    qz: number;
    axisSign: number; // -1 = rear cap, 0 = cylinder, +1 = front cap
    alpha: number;
  }

  const rings: RingSpec[] = [];
  for (let k = 1; k < nCap; k++) {
    rings.push({ qx: endAx, qy: endAy, qz: endAz, axisSign: -1, alpha: (k / nCap) * (Math.PI * 0.5) });
  }
  if (spineHalf > 0.25) {
    for (let j = 0; j < nBody; j++) {
      const s = nBody > 1 ? j / (nBody - 1) : 0.5;
      rings.push({
        qx: endAx + (endBx - endAx) * s,
        qy: endAy + (endBy - endAy) * s,
        qz: endAz + (endBz - endAz) * s,
        axisSign: 0,
        alpha: Math.PI * 0.5,
      });
    }
  } else {
    rings.push({ qx: cx, qy: cy, qz: cz, axisSign: 0, alpha: Math.PI * 0.5 });
  }
  for (let k = nCap - 1; k >= 1; k--) {
    rings.push({ qx: endBx, qy: endBy, qz: endBz, axisSign: 1, alpha: (k / nCap) * (Math.PI * 0.5) });
  }

  const totalRings = rings.length;
  const vertCount = 1 + totalRings * nRing + 1;
  const qArr = new Float32Array(vertCount * 3);
  const dArr = new Float32Array(vertCount * 3);
  const tArr = new Float32Array(vertCount);

  // Vertex 0: rear pole
  qArr[0] = endAx;
  qArr[1] = endAy;
  qArr[2] = endAz;
  dArr[0] = -axX;
  dArr[1] = -axY;
  dArr[2] = -axZ;

  // Ring vertices
  for (let r = 0; r < totalRings; r++) {
    const spec = rings[r];
    const axialComp = spec.axisSign === 0 ? 0 : spec.axisSign * Math.cos(spec.alpha);
    const radScale = Math.sin(spec.alpha);
    for (let c = 0; c < nRing; c++) {
      const theta = (c / nRing) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rx = uX * cosT + vX * sinT;
      const ry = uY * cosT + vY * sinT;
      const rz = uZ * cosT + vZ * sinT;
      const vi = (1 + r * nRing + c) * 3;
      qArr[vi] = spec.qx;
      qArr[vi + 1] = spec.qy;
      qArr[vi + 2] = spec.qz;
      dArr[vi] = axX * axialComp + rx * radScale;
      dArr[vi + 1] = axY * axialComp + ry * radScale;
      dArr[vi + 2] = axZ * axialComp + rz * radScale;
    }
  }

  // Last vertex: front pole
  const northIdx = vertCount - 1;
  qArr[northIdx * 3] = endBx;
  qArr[northIdx * 3 + 1] = endBy;
  qArr[northIdx * 3 + 2] = endBz;
  dArr[northIdx * 3] = axX;
  dArr[northIdx * 3 + 1] = axY;
  dArr[northIdx * 3 + 2] = axZ;

  // Bounds padded by clearance * 2.2 so raymarch strictly begins outside every triangle & turret sweep
  const bMinX = hullBounds.min.x - clearance * 2.2;
  const bMaxX = hullBounds.max.x + clearance * 2.2;
  const bMinY = hullBounds.min.y - clearance * 2.2;
  const bMaxY = hullBounds.max.y + clearance * 2.2;
  const bMinZ = hullBounds.min.z - clearance * 2.2;
  const bMaxZ = hullBounds.max.z + clearance * 2.2;
  const tMinFloor = Math.max(clearance * 0.7, Math.min(hx, hy, hz) * 0.24);

  // March inward along every capsule ray to find outermost silhouette surface at dist === clearance
  const MARCH_STEPS = 16;
  for (let vi = 0; vi < vertCount; vi++) {
    const off = vi * 3;
    const qx = qArr[off];
    const qy = qArr[off + 1];
    const qz = qArr[off + 2];
    const dx = dArr[off];
    const dy = dArr[off + 1];
    const dz = dArr[off + 2];

    const tx = Math.abs(dx) > 1e-6 ? (dx > 0 ? (bMaxX - qx) / dx : (bMinX - qx) / dx) : 1e6;
    const ty = Math.abs(dy) > 1e-6 ? (dy > 0 ? (bMaxY - qy) / dy : (bMinY - qy) / dy) : 1e6;
    const tz = Math.abs(dz) > 1e-6 ? (dz > 0 ? (bMaxZ - qz) / dz : (bMinZ - qz) / dz) : 1e6;
    const tMax = Math.max(tMinFloor + 0.5, Math.min(tx, ty, tz));

    let prevT = tMax;
    let foundLo = tMinFloor;
    let foundHi = tMax;
    let hit = false;

    for (let step = 1; step <= MARCH_STEPS; step++) {
      const t = tMax - ((tMax - tMinFloor) * step) / MARCH_STEPS;
      const dSq = minShipDistSq(qx + dx * t, qy + dy * t, qz + dz * t, queryR);
      if (dSq <= clearanceSq) {
        foundLo = t;
        foundHi = prevT;
        hit = true;
        break;
      }
      prevT = t;
    }

    if (hit) {
      for (let b = 0; b < 5; b++) {
        const mid = 0.5 * (foundLo + foundHi);
        const dSq = minShipDistSq(qx + dx * mid, qy + dy * mid, qz + dz * mid, queryR);
        if (dSq <= clearanceSq) {
          foundLo = mid;
        } else {
          foundHi = mid;
        }
      }
      tArr[vi] = foundHi;
    } else {
      tArr[vi] = tMinFloor;
    }
  }

  // Outward-only tangent smoothing (2 passes) — smooths crevices without ever shrinking inside clearance
  const smoothBuf = new Float32Array(vertCount);
  for (let pass = 0; pass < 2; pass++) {
    smoothBuf.set(tArr);
    {
      let sum = 0;
      for (let c = 0; c < nRing; c++) sum += tArr[1 + c];
      const avg = sum / nRing;
      smoothBuf[0] = Math.max(tArr[0], tArr[0] * 0.6 + avg * 0.4);
    }
    {
      let sum = 0;
      const base = 1 + (totalRings - 1) * nRing;
      for (let c = 0; c < nRing; c++) sum += tArr[base + c];
      const avg = sum / nRing;
      smoothBuf[northIdx] = Math.max(tArr[northIdx], tArr[northIdx] * 0.6 + avg * 0.4);
    }
    for (let r = 0; r < totalRings; r++) {
      for (let c = 0; c < nRing; c++) {
        const idx = 1 + r * nRing + c;
        const cPrev = (c + nRing - 1) % nRing;
        const cNext = (c + 1) % nRing;
        const nPrev = r > 0 ? tArr[1 + (r - 1) * nRing + c] : tArr[0];
        const nNext = r + 1 < totalRings ? tArr[1 + (r + 1) * nRing + c] : tArr[northIdx];
        const avg = (tArr[1 + r * nRing + cPrev] + tArr[1 + r * nRing + cNext] + nPrev + nNext) * 0.25;
        smoothBuf[idx] = Math.max(tArr[idx], tArr[idx] * 0.68 + avg * 0.32);
      }
    }
    tArr.set(smoothBuf);
  }

  // Build outward-facing triangle index list
  const indices: number[] = [];
  for (let c = 0; c < nRing; c++) {
    const cNext = (c + 1) % nRing;
    indices.push(0, 1 + cNext, 1 + c);
  }
  for (let r = 0; r < totalRings - 1; r++) {
    const r0 = 1 + r * nRing;
    const r1 = 1 + (r + 1) * nRing;
    for (let c = 0; c < nRing; c++) {
      const cNext = (c + 1) % nRing;
      const i00 = r0 + c;
      const i01 = r0 + cNext;
      const i10 = r1 + c;
      const i11 = r1 + cNext;
      indices.push(i00, i01, i11);
      indices.push(i00, i11, i10);
    }
  }
  const lastBase = 1 + (totalRings - 1) * nRing;
  for (let c = 0; c < nRing; c++) {
    const cNext = (c + 1) % nRing;
    indices.push(lastBase + c, lastBase + cNext, northIdx);
  }

  const posOut = new Float32Array(vertCount * 3);
  for (let vi = 0; vi < vertCount; vi++) {
    const off = vi * 3;
    const t = tArr[vi];
    posOut[off] = qArr[off] + dArr[off] * t;
    posOut[off + 1] = qArr[off + 1] + dArr[off + 1] * t;
    posOut[off + 2] = qArr[off + 2] + dArr[off + 2] * t;
  }

  // Pass 2: Enforce triangle-centroid clearance so sharp edges never pinch near shield faces
  const minGapSq = minGap * minGap;
  for (let pass = 0; pass < 2; pass++) {
    let adjusted = false;
    for (let ii = 0; ii < indices.length; ii += 3) {
      const ia = indices[ii];
      const ib = indices[ii + 1];
      const ic = indices[ii + 2];
      const mx = (posOut[ia * 3] + posOut[ib * 3] + posOut[ic * 3]) / 3;
      const my = (posOut[ia * 3 + 1] + posOut[ib * 3 + 1] + posOut[ic * 3 + 1]) / 3;
      const mz = (posOut[ia * 3 + 2] + posOut[ib * 3 + 2] + posOut[ic * 3 + 2]) / 3;
      const dSq = minShipDistSq(mx, my, mz, queryR);
      if (dSq < minGapSq) {
        adjusted = true;
        const push = (minGap * 1.08 - Math.sqrt(dSq)) * 1.25;
        tArr[ia] += push;
        tArr[ib] += push;
        tArr[ic] += push;
        for (const vi of [ia, ib, ic]) {
          const off = vi * 3;
          const t = tArr[vi];
          posOut[off] = qArr[off] + dArr[off] * t;
          posOut[off + 1] = qArr[off + 1] + dArr[off + 1] * t;
          posOut[off + 2] = qArr[off + 2] + dArr[off + 2] * t;
        }
      }
    }
    if (!adjusted) break;
  }

  // Pass 3: Exact capsule ray-triangle containment verification for every solid hull vertex & turret sweep corner
  const ringAlphas = rings.map((rg) => (rg.axisSign === -1 ? -Math.cos(rg.alpha) : rg.axisSign === 1 ? Math.cos(rg.alpha) : 0));
  const triCapCount = nRing * 2;
  const inv2Pi = 1 / (Math.PI * 2);

  for (let pass = 0; pass < 2; pass++) {
    let fixedAny = false;
    for (let gi = 0; gi < guardPts.length; gi += 3) {
      const hxPt = guardPts[gi];
      const hyPt = guardPts[gi + 1];
      const hzPt = guardPts[gi + 2];

      const relX = hxPt - cx;
      const relY = hyPt - cy;
      const relZ = hzPt - cz;
      const projAxis = relX * axX + relY * axY + relZ * axZ;
      const clampedS = Math.max(-spineHalf, Math.min(spineHalf, projAxis));
      const qx = cx + axX * clampedS;
      const qy = cy + axY * clampedS;
      const qz = cz + axZ * clampedS;

      const vx = hxPt - qx;
      const vy = hyPt - qy;
      const vz = hzPt - qz;
      const rHull = Math.hypot(vx, vy, vz);
      if (rHull < 1e-4) continue;
      const rdx = vx / rHull;
      const rdy = vy / rHull;
      const rdz = vz / rHull;

      const axialCos = rdx * axX + rdy * axY + rdz * axZ;
      const uComp = rdx * uX + rdy * uY + rdz * uZ;
      const vComp = rdx * vX + rdy * vY + rdz * vZ;
      let theta = Math.atan2(vComp, uComp);
      if (theta < 0) theta += Math.PI * 2;
      const cCenter = Math.floor(theta * inv2Pi * nRing) % nRing;

      let rCenter = 0;
      if (axialCos < -0.02 && clampedS <= -spineHalf + 1e-3) {
        let bestD = Infinity;
        for (let r = 0; r < nCap - 1; r++) {
          const diff = Math.abs(ringAlphas[r] - axialCos);
          if (diff < bestD) {
            bestD = diff;
            rCenter = r;
          }
        }
      } else if (axialCos > 0.02 && clampedS >= spineHalf - 1e-3) {
        let bestD = Infinity;
        for (let r = totalRings - (nCap - 1); r < totalRings; r++) {
          const diff = Math.abs(ringAlphas[r] - axialCos);
          if (diff < bestD) {
            bestD = diff;
            rCenter = r;
          }
        }
      } else if (spineHalf > 0.25) {
        const bodyStart = nCap - 1;
        const frac = (clampedS + spineHalf) / (spineHalf * 2);
        rCenter = bodyStart + Math.min(nBody - 1, Math.max(0, Math.round(frac * (nBody - 1))));
      } else {
        let bestD = Infinity;
        for (let r = 0; r < totalRings; r++) {
          const diff = Math.abs(ringAlphas[r] - axialCos);
          if (diff < bestD) {
            bestD = diff;
            rCenter = r;
          }
        }
      }

      let bestHitT = -1;
      let hitIa = -1,
        hitIb = -1,
        hitIc = -1;

      const rLo = Math.max(0, rCenter - 2);
      const rHi = Math.min(totalRings - 2, rCenter + 2);

      const checkTri = (ia: number, ib: number, ic: number) => {
        const t = rayTriangleT(
          qx,
          qy,
          qz,
          rdx,
          rdy,
          rdz,
          posOut[ia * 3],
          posOut[ia * 3 + 1],
          posOut[ia * 3 + 2],
          posOut[ib * 3],
          posOut[ib * 3 + 1],
          posOut[ib * 3 + 2],
          posOut[ic * 3],
          posOut[ic * 3 + 1],
          posOut[ic * 3 + 2]
        );
        if (t > bestHitT) {
          bestHitT = t;
          hitIa = ia;
          hitIb = ib;
          hitIc = ic;
        }
      };

      if (rCenter <= 2) {
        for (let dc = -1; dc <= 1; dc++) {
          const c = (cCenter + dc + nRing) % nRing;
          const base = c * 3;
          checkTri(indices[base], indices[base + 1], indices[base + 2]);
        }
      }
      if (rCenter >= totalRings - 3) {
        const northFanStart = indices.length - nRing * 3;
        for (let dc = -1; dc <= 1; dc++) {
          const c = (cCenter + dc + nRing) % nRing;
          const base = northFanStart + c * 3;
          checkTri(indices[base], indices[base + 1], indices[base + 2]);
        }
      }

      for (let r = rLo; r <= rHi; r++) {
        for (let dc = -1; dc <= 1; dc++) {
          const c = (cCenter + dc + nRing) % nRing;
          const triPairIdx = nRing * 3 + (r * triCapCount + c * 2) * 3;
          checkTri(indices[triPairIdx], indices[triPairIdx + 1], indices[triPairIdx + 2]);
          checkTri(indices[triPairIdx + 3], indices[triPairIdx + 4], indices[triPairIdx + 5]);
        }
      }

      const requiredT = rHull + minGap;
      if (bestHitT >= 0 && bestHitT < requiredT && hitIa >= 0) {
        fixedAny = true;
        const delta = (requiredT - bestHitT) * 1.15;
        tArr[hitIa] += delta;
        tArr[hitIb] += delta;
        tArr[hitIc] += delta;
        for (const vi of [hitIa, hitIb, hitIc]) {
          const off = vi * 3;
          const t = tArr[vi];
          posOut[off] = qArr[off] + dArr[off] * t;
          posOut[off + 1] = qArr[off + 1] + dArr[off + 1] * t;
          posOut[off + 2] = qArr[off + 2] + dArr[off + 2] * t;
        }
      }
    }
    if (!fixedAny) break;
  }

  // Pass 4: Outward-only smoothing after vertex containment push-out to eliminate spiky tent facets over antennas/bridges
  for (let pass = 0; pass < 2; pass++) {
    smoothBuf.set(tArr);
    {
      let sum = 0;
      for (let c = 0; c < nRing; c++) sum += tArr[1 + c];
      smoothBuf[0] = Math.max(tArr[0], tArr[0] * 0.65 + (sum / nRing) * 0.35);
    }
    {
      let sum = 0;
      const base = 1 + (totalRings - 1) * nRing;
      for (let c = 0; c < nRing; c++) sum += tArr[base + c];
      smoothBuf[northIdx] = Math.max(tArr[northIdx], tArr[northIdx] * 0.65 + (sum / nRing) * 0.35);
    }
    for (let r = 0; r < totalRings; r++) {
      for (let c = 0; c < nRing; c++) {
        const idx = 1 + r * nRing + c;
        const cPrev = (c + nRing - 1) % nRing;
        const cNext = (c + 1) % nRing;
        const nPrev = r > 0 ? tArr[1 + (r - 1) * nRing + c] : tArr[0];
        const nNext = r + 1 < totalRings ? tArr[1 + (r + 1) * nRing + c] : tArr[northIdx];
        const avg = (tArr[1 + r * nRing + cPrev] + tArr[1 + r * nRing + cNext] + nPrev + nNext) * 0.25;
        smoothBuf[idx] = Math.max(tArr[idx], tArr[idx] * 0.72 + avg * 0.28);
      }
    }
    tArr.set(smoothBuf);
  }
  for (let vi = 0; vi < vertCount; vi++) {
    const off = vi * 3;
    const t = tArr[vi];
    posOut[off] = qArr[off] + dArr[off] * t;
    posOut[off + 1] = qArr[off + 1] + dArr[off + 1] * t;
    posOut[off + 2] = qArr[off + 2] + dArr[off + 2] * t;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const bb = geometry.boundingBox!;
  const hitRadius = Math.max(8, Math.min(44, Math.min(hx, hz) * 0.62 + Math.max(hx, hz) * 0.14));
  geometry.userData.shieldMetrics = {
    clearance,
    minGap,
    hitRadius,
    vertexCount: vertCount,
    triangleCount: indices.length / 3,
    boundsMin: [bb.min.x, bb.min.y, bb.min.z],
    boundsMax: [bb.max.x, bb.max.y, bb.max.z],
  } satisfies SilhouetteShieldMetrics;

  return geometry;
}
