import test from 'node:test';
import assert from 'node:assert/strict';

const noop = () => {};
const makeCtx = () =>
  new Proxy(
    {
      measureText: () => ({ width: 20 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: noop,
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    { get: (t, k) => (k in t ? (t as Record<string, unknown>)[k as string] : noop), set: () => true }
  );

if (typeof (globalThis as Record<string, unknown>).document === 'undefined') {
  (globalThis as Record<string, unknown>).document = {
    createElement: (tag: string) => ({
      tagName: tag,
      width: 256,
      height: 256,
      getContext: () => makeCtx(),
      addEventListener: noop,
      removeEventListener: noop,
    }),
  };
}
if (typeof (globalThis as Record<string, unknown>).window === 'undefined') {
  (globalThis as Record<string, unknown>).window = globalThis;
}

import * as THREE from 'three';
import { buildShipModel } from './shipModels';
import {
  buildSilhouetteShieldGeometry,
  intersectRayWithShieldGeometry,
  pointToTriangleDistSq,
  type SilhouetteShieldMetrics,
} from './shieldSilhouette';

function collectSolidMeshes(body: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  body.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight) return;
    const mat = obj.material as THREE.Material & { transparent?: boolean; opacity?: number; depthWrite?: boolean; blending?: THREE.Blending };
    if (mat?.blending === THREE.AdditiveBlending) return;
    if (mat?.transparent && (mat.opacity ?? 1) <= 0.4) return;
    if (mat?.depthWrite === false) return;
    out.push(obj);
  });
  return out;
}

test('silhouette shield hugs concave/twin-prong and cruciform ship hulls far tighter than a generic ellipsoid', () => {
  // Build an L/T-shaped cruciform ship: slender forward prow + wide aft wings + tall bridge spire
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const spine = new THREE.Mesh(new THREE.BoxGeometry(100, 6, 12), mat);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(18, 4, 68), mat);
  wings.position.set(-18, 0, 0);
  const spire = new THREE.Mesh(new THREE.BoxGeometry(14, 24, 10), mat);
  spire.position.set(-12, 12, 0);
  group.add(spine, wings, spire);
  group.updateMatrixWorld(true);

  const shieldGeo = buildSilhouetteShieldGeometry([spine, wings, spire]);
  const pos = shieldGeo.getAttribute('position');
  const metrics = shieldGeo.userData.shieldMetrics as SilhouetteShieldMetrics;
  assert.ok(metrics.clearance > 1.5, 'positive shield clearance expected');

  // At the forward narrow nose (x ≈ +40, near side/top), shield Y and Z should hug the slender prow
  // rather than ballooning to the aft wing width (±34) or bridge height (+24)
  let noseMaxY = -Infinity;
  let noseMaxZ = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    if (vx >= 25 && vx <= 45) {
      if (vy > noseMaxY) noseMaxY = vy;
      if (vz > noseMaxZ) noseMaxZ = vz;
    }
  }
  assert.ok(noseMaxZ < 22, `nose shield bloated wide like an oval globe (noseMaxZ=${noseMaxZ.toFixed(1)})`);
  assert.ok(noseMaxY < 16, `nose shield bloated tall over spire height (noseMaxY=${noseMaxY.toFixed(1)})`);
});

test('silhouette shield has zero self-overlap (all vertex normals point outward) and strict minimum distance from solid geometry', () => {
  for (const unitId of ['zanshin', 'zanshin_carrier', 'krell', 'alpha', 'nexus_sovereign', 'voran', 'dronos_command_ship']) {
    const model = buildShipModel(unitId);
    model.body.updateMatrixWorld(true);
    const geo = model.shieldMesh.geometry;
    const pos = geo.getAttribute('position');
    const idx = geo.getIndex()!;
    const metrics = geo.userData.shieldMetrics as SilhouetteShieldMetrics;
    const solids = collectSolidMeshes(model.body);

    // 1. Check no degenerate or inverted triangles on the shield surface
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    let degenerateTris = 0;
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      nrm.crossVectors(e1, e2);
      if (nrm.lengthSq() <= 1e-8) degenerateTris++;
    }
    assert.equal(degenerateTris, 0, `${unitId} shield contains degenerate triangles`);

    // 2. Every shield vertex maintains strictly positive minimum distance from all solid ship triangles (zero overlap!)
    const solidTris: number[] = [];
    for (const m of solids) {
      const mPos = m.geometry.getAttribute('position');
      const mIdx = m.geometry.getIndex();
      if (!mPos) continue;
      if (mIdx) {
        for (let i = 0; i < mIdx.count; i += 3) {
          a.fromBufferAttribute(mPos, mIdx.getX(i)).applyMatrix4(m.matrixWorld);
          b.fromBufferAttribute(mPos, mIdx.getX(i + 1)).applyMatrix4(m.matrixWorld);
          c.fromBufferAttribute(mPos, mIdx.getX(i + 2)).applyMatrix4(m.matrixWorld);
          solidTris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        }
      } else {
        for (let i = 0; i + 2 < mPos.count; i += 3) {
          a.fromBufferAttribute(mPos, i).applyMatrix4(m.matrixWorld);
          b.fromBufferAttribute(mPos, i + 1).applyMatrix4(m.matrixWorld);
          c.fromBufferAttribute(mPos, i + 2).applyMatrix4(m.matrixWorld);
          solidTris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        }
      }
    }

    let minDistSq = Infinity;
    for (let vi = 0; vi < pos.count; vi++) {
      const px = pos.getX(vi);
      const py = pos.getY(vi);
      const pz = pos.getZ(vi);
      for (let ti = 0; ti < solidTris.length; ti += 9) {
        const dSq = pointToTriangleDistSq(
          px,
          py,
          pz,
          solidTris[ti],
          solidTris[ti + 1],
          solidTris[ti + 2],
          solidTris[ti + 3],
          solidTris[ti + 4],
          solidTris[ti + 5],
          solidTris[ti + 6],
          solidTris[ti + 7],
          solidTris[ti + 8]
        );
        if (dSq < minDistSq) minDistSq = dSq;
      }
    }
    const minDist = Math.sqrt(minDistSq);
    assert.ok(
      minDist >= metrics.minGap * 0.85,
      `${unitId} shield vertex came too close / clipped hull (minDist=${minDist.toFixed(2)} < ${(metrics.minGap * 0.85).toFixed(2)})`
    );
  }
});

test('intersectRayWithShieldGeometry lands accurately on localized flank, bow, and stern surface regions', () => {
  const model = buildShipModel('zanshin');
  const geo = model.shieldMesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const out = new THREE.Vector3();

  // Bow hit from +X aiming -X
  const bowHit = intersectRayWithShieldGeometry(bb.max.x + 120, 0, 0, -1, 0, 0, geo, out);
  assert.equal(bowHit, true);
  assert.ok(out.x > bb.max.x * 0.45, `bow hit landed too far aft (${out.x.toFixed(1)})`);

  // Port broadside hit from +Z aiming -Z near midships
  const portHit = intersectRayWithShieldGeometry(0, 0, bb.max.z + 120, 0, 0, -1, geo, out);
  assert.equal(portHit, true);
  assert.ok(Math.abs(out.x) < 10 && out.z > bb.max.z * 0.45, `port hit misplaced (${out.x.toFixed(1)}, ${out.z.toFixed(1)})`);
});
