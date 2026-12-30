import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

function installMockCanvasDom(): () => void {
  const prevDoc = (globalThis as { document?: unknown }).document;
  const noop = () => undefined;
  const gradientMock = { addColorStop: noop };
  const makeCtx = () =>
    new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '12px sans-serif',
        textAlign: 'left',
        textBaseline: 'top',
        globalAlpha: 1,
        shadowColor: '',
        shadowBlur: 0,
        createLinearGradient: () => gradientMock,
        createRadialGradient: () => gradientMock,
        createPattern: () => null,
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
          width: w,
          height: h,
        }),
        measureText: (txt: string) => ({ width: txt.length * 8 }),
      } as Record<string, unknown>,
      {
        get(target, prop) {
          if (prop in target) return target[prop as string];
          return noop;
        },
      },
    );

  (globalThis as { document?: unknown }).document = {
    createElement: () => ({
      width: 256,
      height: 256,
      style: {},
      getContext: () => makeCtx(),
    }),
  };

  return () => {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
  };
}

test('Xyntaria starfighters build rich multi-part assemblies and merge cleanly for battle instancing', async () => {
  const restoreDom = installMockCanvasDom();
  try {
    const { buildShipModel, getMergedFighterGeometry, getGalaxyMapShipPrototype } = await import('./shipModels');
    const { UNITS } = await import('../data/units');

    for (const unitId of ['talon', 'lightning', 'hammerhead', 'orca']) {
      const unit = UNITS[unitId];
      assert.ok(unit, `${unitId} must exist in UNITS`);

      const built = buildShipModel(unitId);
      let solidMeshes = 0;
      let solidVertices = 0;
      built.body.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.isAfterburner && !obj.userData.isDecal) {
          solidMeshes += 1;
          solidVertices += obj.geometry.getAttribute('position')?.count ?? 0;
        }
      });
      assert.ok(solidMeshes >= 3, `${unitId} expected >= 3 merged material meshes, got ${solidMeshes}`);
      assert.ok(solidVertices >= 600, `${unitId} expected >= 600 vertices, got ${solidVertices}`);
      assert.ok(built.engineGlows.length >= 1, `${unitId} expected engine/accent glows`);
      const glowVerts = built.engineGlows.reduce((acc, g) => acc + (g.geometry.getAttribute('position')?.count ?? 0), 0);
      assert.ok(glowVerts >= 24, `${unitId} expected merged glow geometry, got ${glowVerts} verts`);

      const box = new THREE.Box3().setFromObject(built.body);
      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(Number.isFinite(size.x) && size.x > unit.length * 0.8, `${unitId} length ${size.x} too small`);
      assert.ok(Number.isFinite(size.z) && size.z > unit.width * 0.7, `${unitId} width ${size.z} too small`);

      const merged = getMergedFighterGeometry(unitId);
      const pos = merged.hullGeo.getAttribute('position');
      const col = merged.hullGeo.getAttribute('color');
      assert.ok(pos && pos.count > 100, `${unitId} merged fighter geo must have rich vertex geometry`);
      assert.ok(col && col.count === pos.count, `${unitId} merged fighter geo must preserve per-part vertex colors`);
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      }

      const mapProto = getGalaxyMapShipPrototype(unitId);
      assert.ok(mapProto.hullGeo.getAttribute('position').count > 50);
    }
  } finally {
    restoreDom();
  }
});

test('Xyntaria frigates build detailed assemblies, seat all turrets flush, and fracture cleanly at x=0', async () => {
  const restoreDom = installMockCanvasDom();
  try {
    const { buildShipModel, getGalaxyMapShipPrototype } = await import('./shipModels');
    const { splitGeometryAcrossLocalX } = await import('./shipFracture');
    const { UNITS } = await import('../data/units');

    for (const unitId of ['watcher', 'concrete', 'hawk']) {
      const unit = UNITS[unitId];
      assert.ok(unit, `${unitId} must exist in UNITS`);

      const built = buildShipModel(unitId);
      let solidMeshes = 0;
      let solidVertices = 0;
      let splitHullCount = 0;

      built.body.updateMatrixWorld(true);
      built.body.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.isAfterburner && !obj.userData.isDecal && !obj.userData.isNavLight) {
          solidMeshes += 1;
          solidVertices += obj.geometry.getAttribute('position')?.count ?? 0;
          const res = splitGeometryAcrossLocalX(obj.geometry, obj.matrixWorld);
          if (res.fore || res.aft) splitHullCount += 1;
          res.fore?.dispose();
          res.aft?.dispose();
        }
      });

      assert.ok(solidMeshes >= 4, `${unitId} expected >= 4 merged structural meshes, got ${solidMeshes}`);
      assert.ok(solidVertices >= 1000, `${unitId} expected >= 1000 vertices, got ${solidVertices}`);
      assert.ok(splitHullCount >= 4, `${unitId} meshes should fracture cleanly, got ${splitHullCount}`);

      const expectedTurrets = unit.hardpoints.filter((h) => h.hasTurret).length;
      assert.equal(built.turrets.length, expectedTurrets, `${unitId} should seat all ${expectedTurrets} turrets`);
      for (const turret of built.turrets) {
        assert.ok(Number.isFinite(turret.localOffset.y) && turret.localOffset.y > 0);
      }

      const mapProto = getGalaxyMapShipPrototype(unitId);
      assert.ok(mapProto.hullGeo.getAttribute('position').count > 100);
    }
  } finally {
    restoreDom();
  }
});

test('all 15 new Xyntaria expansion warships build cleanly, seat turrets flush, and fracture cleanly at x=0', async () => {
  const restoreDom = installMockCanvasDom();
  try {
    const { buildShipModel, getGalaxyMapShipPrototype } = await import('./shipModels');
    const { splitGeometryAcrossLocalX } = await import('./shipFracture');
    const { UNITS } = await import('../data/units');

    const newIds = [
      'monolith_siege',
      'halo_ark',
      'spire_dreadnought',
      'swarm_hive',
      'flux_leviathan',
      'citadel_behemoth',
      'nexus_sovereign',
      'aegis_ring_corvette',
      'prism_dart',
      'spore_cutter',
      'bastion_scythe',
      'conduit_cruiser',
      'wedge_breaker',
      'talon_gunship',
      'relay_monitor',
    ];

    for (const unitId of newIds) {
      const unit = UNITS[unitId];
      assert.ok(unit, `${unitId} must exist in UNITS`);
      assert.equal(unit.faction, 'xyntaria');

      const built = buildShipModel(unitId);
      let solidMeshes = 0;
      let solidVertices = 0;
      let splitHullCount = 0;

      built.body.updateMatrixWorld(true);
      built.body.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.isAfterburner && !obj.userData.isDecal && !obj.userData.isNavLight) {
          solidMeshes += 1;
          const pos = obj.geometry.getAttribute('position');
          assert.ok(pos && pos.count > 0, `${unitId} mesh must have geometry`);
          solidVertices += pos.count;
          for (let i = 0; i < pos.count; i++) {
            assert.ok(
              Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
              `${unitId} has non-finite vertex`,
            );
          }
          const res = splitGeometryAcrossLocalX(obj.geometry, obj.matrixWorld);
          if (res.fore || res.aft) splitHullCount += 1;
          res.fore?.dispose();
          res.aft?.dispose();
        }
      });

      assert.ok(solidMeshes >= 4, `${unitId} expected >= 4 merged structural meshes, got ${solidMeshes}`);
      assert.ok(solidVertices >= 800, `${unitId} expected >= 800 vertices, got ${solidVertices}`);
      assert.ok(splitHullCount >= 4, `${unitId} meshes should fracture cleanly, got ${splitHullCount}`);
      assert.ok(built.engineGlows.length >= 1, `${unitId} expected engine/accent glows`);
      const glowVerts = built.engineGlows.reduce((acc, g) => acc + (g.geometry.getAttribute('position')?.count ?? 0), 0);
      assert.ok(glowVerts >= 24, `${unitId} expected merged glow geometry, got ${glowVerts} verts`);

      const expectedTurrets = unit.hardpoints.filter((h) => h.hasTurret).length;
      assert.equal(built.turrets.length, expectedTurrets, `${unitId} should seat all ${expectedTurrets} turrets`);
      for (const turret of built.turrets) {
        assert.ok(Number.isFinite(turret.localOffset.y) && turret.localOffset.y > 0, `${unitId} turret offset must be finite > 0`);
      }

      const box = new THREE.Box3().setFromObject(built.body);
      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(Number.isFinite(size.x) && size.x > unit.length * 0.72, `${unitId} length ${size.x} too small`);
      assert.ok(Number.isFinite(size.z) && size.z > unit.width * 0.68, `${unitId} width ${size.z} too small`);

      const mapProto = getGalaxyMapShipPrototype(unitId);
      assert.ok(mapProto.hullGeo.getAttribute('position').count > 80);
    }
  } finally {
    restoreDom();
  }
});

test('all 11 faction corvettes build rich assemblies, seat turrets flush, and fracture cleanly at x=0', async () => {
  const restoreDom = installMockCanvasDom();
  try {
    const { buildShipModel, getGalaxyMapShipPrototype } = await import('./shipModels');
    const { splitGeometryAcrossLocalX } = await import('./shipFracture');
    const { UNITS } = await import('../data/units');

    const corvetteIds = [
      'sentinel',
      'stalker',
      'wasp',
      'mantis',
      'hornet',
      'swift',
      'sentry',
      'spear',
      'aegis_ring_corvette',
      'spore_cutter',
      'talon_gunship',
    ];

    for (const unitId of corvetteIds) {
      const unit = UNITS[unitId];
      assert.ok(unit, `${unitId} must exist in UNITS`);
      assert.equal(unit.shipClass, 'corvette');

      const built = buildShipModel(unitId);
      let solidMeshes = 0;
      let solidVertices = 0;
      let splitHullCount = 0;

      built.body.updateMatrixWorld(true);
      built.body.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !obj.userData.isAfterburner && !obj.userData.isDecal && !obj.userData.isNavLight) {
          solidMeshes += 1;
          const pos = obj.geometry.getAttribute('position');
          assert.ok(pos && pos.count > 0, `${unitId} mesh must have geometry`);
          solidVertices += pos.count;
          for (let i = 0; i < pos.count; i++) {
            assert.ok(
              Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
              `${unitId} has non-finite vertex`,
            );
          }
          const res = splitGeometryAcrossLocalX(obj.geometry, obj.matrixWorld);
          if (res.fore || res.aft) splitHullCount += 1;
          res.fore?.dispose();
          res.aft?.dispose();
        }
      });

      assert.ok(solidMeshes >= 4, `${unitId} expected >= 4 merged structural meshes, got ${solidMeshes}`);
      assert.ok(solidVertices >= 800, `${unitId} expected >= 800 vertices, got ${solidVertices}`);
      assert.ok(splitHullCount >= 4, `${unitId} meshes should fracture cleanly, got ${splitHullCount}`);
      assert.ok(built.engineGlows.length >= 1, `${unitId} expected engine/accent glows`);
      const glowVerts = built.engineGlows.reduce((acc, g) => acc + (g.geometry.getAttribute('position')?.count ?? 0), 0);
      assert.ok(glowVerts >= 24, `${unitId} expected merged glow geometry, got ${glowVerts} verts`);

      const expectedTurrets = unit.hardpoints.filter((h) => h.hasTurret).length;
      assert.equal(built.turrets.length, expectedTurrets, `${unitId} should seat all ${expectedTurrets} turrets`);
      for (const turret of built.turrets) {
        assert.ok(Number.isFinite(turret.localOffset.y) && turret.localOffset.y > 0, `${unitId} turret offset must be finite > 0`);
      }

      const box = new THREE.Box3().setFromObject(built.body);
      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(Number.isFinite(size.x) && size.x > unit.length * 0.72, `${unitId} length ${size.x} too small`);
      assert.ok(Number.isFinite(size.z) && size.z > unit.width * 0.68, `${unitId} width ${size.z} too small`);

      const mapProto = getGalaxyMapShipPrototype(unitId);
      assert.ok(mapProto.hullGeo.getAttribute('position').count > 80);
    }
  } finally {
    restoreDom();
  }
});
