import test from 'node:test';
import assert from 'node:assert/strict';

// Lightweight canvas/DOM stub so headless Node tests can verify real Three.js procedural ships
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
import { UNITS } from '../data/units';
import { getProjectileVisualClass, WEAPONS } from '../data/weapons';
import { buildShipModel, getTurretVisualArchetype } from './shipModels';

function boxGap(a: THREE.Box3, b: THREE.Box3): number {
  const dx = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const dy = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
  const dz = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return Math.hypot(dx, dy, dz);
}

test('every weapon definition maps to a matching turret archetype, projectile class, and speed', () => {
  assert.equal(getTurretVisualArchetype('missile'), 'missile_pod');
  assert.equal(getTurretVisualArchetype('torpedo'), 'torpedo_tubes');
  assert.equal(getTurretVisualArchetype('gravityBomb'), 'bomb_mortar');
  assert.equal(getTurretVisualArchetype('ballistic'), 'ballistic_autocannon');
  assert.equal(getTurretVisualArchetype('railgun'), 'railgun_accel');
  assert.equal(getTurretVisualArchetype('emp'), 'emp_coil');
  assert.equal(getTurretVisualArchetype('plasma'), 'plasma_cannon');
  assert.equal(getTurretVisualArchetype('laser'), 'laser_emitter');
  assert.equal(getTurretVisualArchetype('beam'), 'ion_emitter');
  assert.equal(getTurretVisualArchetype('ion'), 'ion_emitter');
  assert.equal(getTurretVisualArchetype('flak'), 'pd_ciws');
  assert.equal(getTurretVisualArchetype('pointDefense'), 'pd_ciws');

  for (const [id, w] of Object.entries(WEAPONS)) {
    const pClass = getProjectileVisualClass(w);
    if (w.kind === 'laser' || w.kind === 'beam') {
      assert.equal(pClass, 'beam', `${id} should fire a beam`);
      assert.equal(w.projectileSpeed, 0, `${id} beam/laser must have projectileSpeed === 0`);
    } else if (w.kind === 'supercannon') {
      assert.equal(pClass, 'beam', `${id} supercannon should fire a beam`);
    } else {
      assert.ok(w.projectileSpeed > 0, `${id} (${w.kind}) must have projectileSpeed > 0`);
    }
    if (w.kind === 'missile') assert.equal(pClass, 'missile', `${id} should render as missile`);
    if (w.kind === 'torpedo') assert.equal(pClass, 'torpedo', `${id} should render as torpedo`);
    if (w.kind === 'gravityBomb') assert.equal(pClass, 'bomb_orb', `${id} should render as bomb_orb`);
    if (w.kind === 'railgun') assert.equal(pClass, 'rail_slug', `${id} should render as rail_slug`);
    if (w.kind === 'ballistic' || w.kind === 'flak' || w.kind === 'pointDefense') {
      assert.equal(pClass, 'slug', `${id} should render as kinetic slug`);
    }
  }
});

test('all ship models have connected hulls, grounded non-overlapping turrets, valid hardpoints, and enclosing shields', () => {
  const raycaster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);

  for (const [id, unit] of Object.entries(UNITS)) {
    const model = buildShipModel(id);
    const body = model.body;
    const shipScale = body.scale.x;
    const turretObjs = new Set<THREE.Object3D>();
    for (const t of model.turrets) t.pivot.traverse((o) => turretObjs.add(o));

    // Check unscaled hull connectivity & turret grounding
    const savedScale = body.scale.clone();
    body.scale.set(1, 1, 1);
    body.updateMatrixWorld(true);

    const hullBoxes: THREE.Box3[] = [];
    const hullMeshes: THREE.Mesh[] = [];
    const hullBounds = new THREE.Box3();
    body.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || turretObjs.has(obj)) return;
      if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight) return;
      const mat = obj.material as THREE.Material & { transparent?: boolean; opacity?: number; depthWrite?: boolean; blending?: THREE.Blending };
      if (mat?.blending === THREE.AdditiveBlending || (mat?.transparent && (mat.opacity ?? 1) <= 0.4) || mat?.depthWrite === false) return;
      const b = new THREE.Box3().setFromObject(obj);
      if (!Number.isFinite(b.min.x)) return;
      hullBoxes.push(b);
      hullMeshes.push(obj);
      hullBounds.union(b);
    });

    // 1. All solid hull components connect into one vessel
    if (hullBoxes.length > 1) {
      let rootIdx = 0;
      let maxVol = -1;
      for (let i = 0; i < hullBoxes.length; i++) {
        const s = hullBoxes[i].getSize(new THREE.Vector3());
        const vol = Math.max(0.01, s.x) * Math.max(0.01, s.y) * Math.max(0.01, s.z);
        if (vol > maxVol) {
          maxVol = vol;
          rootIdx = i;
        }
      }
      const visited = new Set<number>([rootIdx]);
      const queue = [rootIdx];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (let j = 0; j < hullBoxes.length; j++) {
          if (!visited.has(j) && boxGap(hullBoxes[cur], hullBoxes[j]) <= 0.28) {
            visited.add(j);
            queue.push(j);
          }
        }
      }
      assert.equal(visited.size, hullBoxes.length, `${id} has disconnected/floating hull modules`);
    }

    // 2. Hardpoints reference valid weapons & sit within hull bounds
    for (let i = 0; i < unit.hardpoints.length; i++) {
      const hp = unit.hardpoints[i];
      assert.ok(WEAPONS[hp.weaponId], `${id} hp[${i}] references unknown weapon ${hp.weaponId}`);
      if (!unit.isStarfighter) {
        const tx = hp.x / shipScale;
        const tz = hp.y / shipScale;
        assert.ok(
          tx >= hullBounds.min.x - 1.5 && tx <= hullBounds.max.x + 1.5 && tz >= hullBounds.min.z - 1.5 && tz <= hullBounds.max.z + 1.5,
          `${id} hp[${i}] (${hp.weaponId}) sits outside hull bounds`
        );
      }
    }

    // 3. Every turret sits directly over solid hull geometry & doesn't overlap another turret
    const savedSides = hullMeshes.map((m) => (m.material as THREE.Material & { side?: THREE.Side }).side ?? THREE.FrontSide);
    for (const m of hullMeshes) (m.material as THREE.Material & { side?: THREE.Side }).side = THREE.DoubleSide;
    for (const t of model.turrets) {
      raycaster.set(new THREE.Vector3(t.pivot.position.x, 250, t.pivot.position.z), down);
      const hits = raycaster.intersectObjects(hullMeshes, false);
      assert.ok(hits.length > 0, `${id} turret hp[${t.hardpointIndex}] floats with no hull beneath it`);
    }
    for (let i = 0; i < hullMeshes.length; i++) {
      (hullMeshes[i].material as THREE.Material & { side?: THREE.Side }).side = savedSides[i];
    }

    for (let i = 0; i < model.turrets.length; i++) {
      const a = model.turrets[i];
      const ba = new THREE.Box3(
        new THREE.Vector3(a.pivot.position.x - 1.4, a.pivot.position.y, a.pivot.position.z - 1.4),
        new THREE.Vector3(a.pivot.position.x + 1.4, a.pivot.position.y + 2.0, a.pivot.position.z + 1.4)
      );
      for (let j = i + 1; j < model.turrets.length; j++) {
        const b = model.turrets[j];
        const bb = new THREE.Box3(
          new THREE.Vector3(b.pivot.position.x - 1.4, b.pivot.position.y, b.pivot.position.z - 1.4),
          new THREE.Vector3(b.pivot.position.x + 1.4, b.pivot.position.y + 2.0, b.pivot.position.z + 1.4)
        );
        assert.equal(ba.intersectsBox(bb), false, `${id} turrets hp[${a.hardpointIndex}] and hp[${b.hardpointIndex}] overlap`);
      }
    }

    // 4. Scaled silhouette shield shell encloses every solid hull & turret vertex/face with positive clearance (zero overlap)
    body.scale.copy(savedScale);
    body.updateMatrixWorld(true);
    const shieldGeo = model.shieldMesh.geometry;
    const sPos = shieldGeo.getAttribute('position');
    const sIdx = shieldGeo.getIndex();
    assert.ok(sPos && sPos.count > 24 && sIdx && sIdx.count > 24, `${id} missing silhouette shield geometry`);
    assert.ok(
      model.shieldMesh.position.lengthSq() < 1e-6 &&
        Math.abs(model.shieldMesh.scale.x - 1) < 1e-6 &&
        Math.abs(model.shieldMesh.scale.y - 1) < 1e-6 &&
        Math.abs(model.shieldMesh.scale.z - 1) < 1e-6,
      `${id} silhouette shield should sit in unit root coordinates`
    );

    const shieldSavedSide = (model.shieldMesh.material as THREE.Material).side;
    (model.shieldMesh.material as THREE.Material).side = THREE.DoubleSide;
    model.shieldMesh.updateMatrixWorld(true);
    const vHull = new THREE.Vector3();
    const shipBox = new THREE.Box3();
    const solidList: THREE.Mesh[] = [];
    body.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight) return;
      const mat = obj.material as THREE.Material & { transparent?: boolean; opacity?: number; depthWrite?: boolean; blending?: THREE.Blending };
      if (mat?.blending === THREE.AdditiveBlending || (mat?.transparent && (mat.opacity ?? 1) <= 0.4) || mat?.depthWrite === false) return;
      const mb = new THREE.Box3().setFromObject(obj);
      if (!Number.isFinite(mb.min.x)) return;
      shipBox.union(mb);
      solidList.push(obj);
    });
    const shipCenter = shipBox.getCenter(new THREE.Vector3());

    // Raycast from sample solid hull vertices outward: odd number of shield hits === strictly inside closed shield shell!
    for (const m of solidList) {
      const pos = m.geometry.getAttribute('position');
      if (!pos) continue;
      const step = Math.max(1, Math.floor(pos.count / 36));
      for (let i = 0; i < pos.count; i += step) {
        vHull.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const dirOut = vHull.clone().sub(shipCenter);
        if (dirOut.lengthSq() < 1e-4) dirOut.set(1, 0, 0);
        else dirOut.normalize();
        raycaster.set(vHull, dirOut);
        const hits = raycaster.intersectObject(model.shieldMesh, false);
        assert.ok(hits.length > 0 && hits[0].distance > 0.25, `${id} hull vertex clips or touches shield shell (hits=${hits.length}, d=${hits[0]?.distance?.toFixed(3)})`);
      }
    }
    (model.shieldMesh.material as THREE.Material).side = shieldSavedSide;

    // 5. Hull, turret, glow, nav light & afterburner batching locks in lean 20v20 draw calls
    let totalMeshes = 0;
    body.traverse((obj) => {
      if (obj instanceof THREE.Mesh) totalMeshes++;
    });
    const maxAllowed = unit.shipClass === 'capital' || unit.shipClass === 'base' ? 42 : 32;
    assert.ok(totalMeshes <= maxAllowed, `${id} has too many unbatched meshes (${totalMeshes} > ${maxAllowed})`);
  }
});
