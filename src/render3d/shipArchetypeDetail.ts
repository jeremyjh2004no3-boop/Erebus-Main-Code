import * as THREE from 'three';
import type { FactionId, UnitDef } from '../data/types';
import type { ConceptMaterialPack } from './conceptShipModels';

/**
 * Deterministic string hash so every ship hull always gets the exact same unique
 * ventral, lateral, dorsal, and auxiliary engine silhouette.
 */
function hashId(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rotX) mesh.rotation.x = rotX;
  if (rotY) mesh.rotation.y = rotY;
  if (rotZ) mesh.rotation.z = rotZ;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Enrich any non-base warship (all 4 factions) with unique, faction-authentic:
 * - Ventral (bottom) geometry: drop-keels, reactor bells, twin pontoons, sensor gondolas, grav pylons
 * - Lateral (side) geometry: sleek dihedral winglets, fuel/capacitor pods, cheek sponsons, booms, flank ribs
 * - Dorsal (upward) verticality: swept tail fins, vertical spires, cooling arches, radar masts
 * - Diverse auxiliary engine pods: high dorsal, deep ventral, wide outboard, stacked flank, or staggered
 *
 * CRITICAL: Every single attachment probes the ACTUAL solid hull meshes via multi-point
 * Three.js raycasts (never blind global AABB placement!) and embeds deeply into the real
 * hit surface so ZERO parts ever float, detach, or bridge across negative space.
 */
export function applyUniqueShipArchitecture(
  unit: UnitDef,
  faction: FactionId,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  addEngine: (parent: THREE.Object3D, x: number, y: number, z: number, r: number, len: number) => void,
  turretPositions: ReadonlyArray<{ x: number; z: number }>,
): void {
  if (unit.shipClass === 'base' || unit.shipClass === 'structure' || unit.isStarfighter) {
    return;
  }

  // Snapshot actual solid hull meshes BEFORE adding any new geometry
  body.updateMatrixWorld(true);
  const hullMeshes: THREE.Mesh[] = [];
  const hullBox = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  body.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight) return;
    const mat = obj.material as THREE.Material & {
      transparent?: boolean;
      opacity?: number;
      depthWrite?: boolean;
      blending?: THREE.Blending;
    };
    if (
      mat?.blending === THREE.AdditiveBlending ||
      (mat?.transparent && (mat.opacity ?? 1) <= 0.4) ||
      mat?.depthWrite === false
    ) {
      return;
    }
    tmpBox.setFromObject(obj);
    if (Number.isFinite(tmpBox.min.x)) {
      hullMeshes.push(obj);
      hullBox.union(tmpBox);
    }
  });
  if (hullMeshes.length === 0 || !Number.isFinite(hullBox.min.x)) return;

  const size = new THREE.Vector3();
  hullBox.getSize(size);
  const len = Math.max(12, size.x);
  const span = Math.max(8, size.z);
  const halfSpan = span * 0.5;
  const yMin = hullBox.min.y;
  const yMax = hullBox.max.y;
  const midX = (hullBox.min.x + hullBox.max.x) * 0.5;
  const height = Math.max(3, yMax - yMin);

  const isDronos = faction === 'dronos';
  const isThanaric = faction === 'thanaric';
  const isXyntaria = faction === 'xyntaria';
  const classFactor =
    unit.shipClass === 'capital'
      ? 1.0
      : unit.shipClass === 'cruiser'
        ? 0.78
        : unit.shipClass === 'frigate'
          ? 0.62
          : 0.46;

  // Deterministic per-ship style selection
  const h = hashId(unit.id);
  const ventralStyle = h % 6;
  const sideStyle = (h >>> 3) % 6;
  const dorsalStyle = (h >>> 6) % 6;
  const engineStyle = (h >>> 9) % 6;
  const sideAsym = ((h >>> 12) & 1) === 1 ? 1 : -1;
  const xShift = ((((h >>> 13) % 7) - 3) / 3) * len * 0.06;

  const isRingHull =
    unit.id === 'halo_ark' ||
    unit.id === 'nexus_sovereign' ||
    unit.id === 'aegis_ring_corvette' ||
    unit.id === 'relay_monitor';
  const addDorsalTail = !isDronos && !isRingHull;
  const addAuxEngines = !isDronos && !isRingHull;

  const clearOfTurrets = (px: number, pz: number, minDist: number): boolean => {
    for (const t of turretPositions) {
      if (Math.hypot(t.x - px, t.z - pz) < minDist) return false;
    }
    return true;
  };

  // Temporarily make all solid hull meshes DoubleSide for reliable inward/outward raycasts
  const savedSides = hullMeshes.map(
    (m) => (m.material as THREE.Material & { side?: THREE.Side }).side ?? THREE.FrontSide,
  );
  for (const m of hullMeshes) {
    (m.material as THREE.Material & { side?: THREE.Side }).side = THREE.DoubleSide;
  }

  const raycaster = new THREE.Raycaster();
  const dirUp = new THREE.Vector3(0, 1, 0);
  const dirDown = new THREE.Vector3(0, -1, 0);
  const dirFwd = new THREE.Vector3(1, 0, 0);
  const dirNegZ = new THREE.Vector3(0, 0, -1);
  const dirPosZ = new THREE.Vector3(0, 0, 1);
  const origin = new THREE.Vector3();

  /** Raycast straight UP at (x, z) -> returns lowest solid hull surface Y, or null. */
  const rayUp = (x: number, z: number): number | null => {
    origin.set(x, yMin - 40, z);
    raycaster.set(origin, dirUp);
    const hits = raycaster.intersectObjects(hullMeshes, false);
    return hits.length > 0 ? hits[0].point.y : null;
  };

  /** Raycast straight DOWN at (x, z) -> returns highest solid hull surface Y, or null. */
  const rayDown = (x: number, z: number): number | null => {
    origin.set(x, yMax + 40, z);
    raycaster.set(origin, dirDown);
    const hits = raycaster.intersectObjects(hullMeshes, false);
    return hits.length > 0 ? hits[0].point.y : null;
  };

  /** Raycast inward from outside side (`side` = +1 or -1) at (x, y) -> returns outermost solid Z, or null. */
  const rayInwardZ = (x: number, y: number, side: 1 | -1): number | null => {
    origin.set(x, y, side * (halfSpan + 40));
    raycaster.set(origin, side === 1 ? dirNegZ : dirPosZ);
    const hits = raycaster.intersectObjects(hullMeshes, false);
    return hits.length > 0 ? hits[0].point.z : null;
  };

  /** Raycast forward (+X) from behind stern at (y, z) -> returns aftmost solid X, or null. */
  const rayForwardX = (y: number, z: number): number | null => {
    origin.set(hullBox.min.x - 40, y, z);
    raycaster.set(origin, dirFwd);
    const hits = raycaster.intersectObjects(hullMeshes, false);
    return hits.length > 0 ? hits[0].point.x : null;
  };

  /** Verify all 5 footprint points hit solid belly within tight flatness -> returns maxHitY (safest embed). */
  const probeVentral = (
    cx: number,
    cz: number,
    halfX: number,
    halfZ: number,
    maxSlope = 2.6,
  ): { embedY: number; avgY: number } | null => {
    const pts: [number, number][] = [
      [cx, cz],
      [cx - halfX, cz],
      [cx + halfX, cz],
      [cx, cz - halfZ],
      [cx, cz + halfZ],
    ];
    let minH = Infinity;
    let maxH = -Infinity;
    let sum = 0;
    for (const [px, pz] of pts) {
      const hy = rayUp(px, pz);
      if (hy === null) return null;
      // Reject hitting only the top of a thin turret or mast way above the belly
      if (hy > yMin + height * 0.62) return null;
      minH = Math.min(minH, hy);
      maxH = Math.max(maxH, hy);
      sum += hy;
    }
    if (maxH - minH > maxSlope) return null;
    return { embedY: maxH, avgY: sum / pts.length };
  };

  /** Verify all 5 footprint points hit solid flat deck (not a bridge spire/holo-dome/negative space). */
  const probeDorsal = (
    cx: number,
    cz: number,
    halfX: number,
    halfZ: number,
    maxSlope = 1.9,
  ): { embedY: number; avgY: number } | null => {
    const pts: [number, number][] = [
      [cx, cz],
      [cx - halfX, cz],
      [cx + halfX, cz],
      [cx, cz - halfZ],
      [cx, cz + halfZ],
    ];
    let minH = Infinity;
    let maxH = -Infinity;
    let sum = 0;
    for (const [px, pz] of pts) {
      const hy = rayDown(px, pz);
      if (hy === null) return null;
      // Reject landing on tall slender masts, holo-domes, or far-down wingtips
      if (hy > yMin + height * 0.78) return null;
      if (hy < yMin + height * 0.25) return null;
      minH = Math.min(minH, hy);
      maxH = Math.max(maxH, hy);
      sum += hy;
    }
    if (maxH - minH > maxSlope) return null;
    return { embedY: minH, avgY: sum / pts.length };
  };

  /** Verify all 5 points on a flank hit solid hull facing outward with tight depth variation. */
  const probeSide = (
    cx: number,
    cy: number,
    side: 1 | -1,
    halfX: number,
    halfY: number,
    maxSlope = 2.6,
  ): { innerZ: number; outerZ: number } | null => {
    const pts: [number, number][] = [
      [cx, cy],
      [cx - halfX, cy],
      [cx + halfX, cy],
      [cx, cy - halfY],
      [cx, cy + halfY],
    ];
    let minAbs = Infinity;
    let maxAbs = -Infinity;
    for (const [px, py] of pts) {
      const hz = rayInwardZ(px, py, side);
      if (hz === null) return null;
      // Ensure ray hit on the same side of centerline (never crossed into opposite hull!)
      if (hz * side <= Math.max(1.2, span * 0.08)) return null;
      const absZ = Math.abs(hz);
      minAbs = Math.min(minAbs, absZ);
      maxAbs = Math.max(maxAbs, absZ);
    }
    if (maxAbs - minAbs > maxSlope) return null;
    return { innerZ: side * minAbs, outerZ: side * maxAbs };
  };

  /** Verify aft stern face supports a nozzle housing solidly across its vertical & horizontal footprint. */
  const probeStern = (
    y: number,
    z: number,
    r: number,
  ): { embedX: number; outerX: number } | null => {
    const pts: [number, number][] = [
      [y, z],
      [y + r * 0.55, z],
      [y - r * 0.55, z],
      [y, z + r * 0.55],
      [y, z - r * 0.55],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    for (const [py, pz] of pts) {
      const hx = rayForwardX(py, pz);
      if (hx === null) return null;
      if (hx > hullBox.min.x + len * 0.42) return null;
      minX = Math.min(minX, hx);
      maxX = Math.max(maxX, hx);
    }
    if (maxX - minX > Math.max(4.5, len * 0.1)) return null;
    return { embedX: maxX, outerX: minX };
  };

  /** Find an intact dorsal deck Y along a search list of X candidates behind midship. */
  const findDorsalSpot = (
    xCandidates: number[],
    z: number,
    halfX: number,
    halfZ: number,
    turretClear: number,
  ): { x: number; y: number } | null => {
    for (const cx of xCandidates) {
      if (!clearOfTurrets(cx, z, turretClear)) continue;
      const hit = probeDorsal(cx, z, halfX, halfZ);
      if (hit) return { x: cx, y: hit.embedY };
    }
    return null;
  };

  /** Find an intact flank Y along candidate elevations for a given X & side. */
  const findSideSpot = (
    xCandidates: number[],
    side: 1 | -1,
    halfX: number,
    halfY: number,
  ): { x: number; y: number; innerZ: number; outerZ: number } | null => {
    const yCandidates = [
      yMin + height * 0.36,
      yMin + height * 0.28,
      yMin + height * 0.44,
      0,
    ];
    for (const cx of xCandidates) {
      for (const cy of yCandidates) {
        const hit = probeSide(cx, cy, side, halfX, halfY);
        if (hit) return { x: cx, y: cy, innerZ: hit.innerZ, outerZ: hit.outerZ };
      }
    }
    return null;
  };

  try {
    // =========================================================================
    // 1. VENTRAL (BOTTOM) ARCHITECTURE — raycast-embedded directly into belly
    // =========================================================================
    const overlap = Math.max(0.85, 1.15 * classFactor);
    const vCenterCandidates = [midX + xShift * 0.5, midX - len * 0.06, midX + len * 0.08, midX];

    if (ventralStyle === 0) {
      // Deep armored drop-keel blade + forward sensor dome + glowing heat louver
      const keelLen = len * 0.42;
      const keelW = Math.max(1.8, Math.min(span * 0.2, len * 0.08));
      const keelDepth = Math.max(2.2, Math.min(height * 0.46, 8.5 * classFactor));
      for (const cx of vCenterCandidates) {
        const hit = probeVentral(cx, 0, keelLen * 0.38, keelW * 0.45, 3.0);
        if (!hit) continue;
        const topY = hit.embedY + overlap;
        const botY = hit.embedY - keelDepth;
        const totalH = topY - botY;
        addPart(body, new THREE.BoxGeometry(keelLen, totalH, keelW), mats.hullDark, cx, (topY + botY) * 0.5, 0);
        addPart(body, new THREE.BoxGeometry(keelLen * 0.72, Math.max(0.65, keelDepth * 0.3), keelW * 1.12), mats.trim, cx, botY + keelDepth * 0.22, 0);
        const glow = addPart(body, new THREE.BoxGeometry(keelLen * 0.48, Math.max(0.45, keelDepth * 0.16), keelW * 1.18), mats.energyAccent, cx, botY + keelDepth * 0.46, 0);
        glows.push(glow);
        addPart(body, new THREE.CylinderGeometry(keelW * 0.42, keelW * 0.16, Math.max(1.0, keelDepth * 0.4), 8), mats.accent, cx + keelLen * 0.24, botY - keelDepth * 0.08, 0);
        break;
      }
    } else if (ventralStyle === 1) {
      // Hanging octagonal reactor bell with radiator ribs & glowing core ring
      const bellR = Math.max(1.8, Math.min(span * 0.16, len * 0.09, 6.2 * classFactor));
      const bellH = Math.max(2.4, Math.min(height * 0.48, 8.8 * classFactor));
      for (const cx of [midX - len * 0.08 + xShift * 0.5, midX, midX + len * 0.06]) {
        const hit = probeVentral(cx, 0, bellR * 0.7, bellR * 0.7, 2.8);
        if (!hit) continue;
        const topY = hit.embedY + overlap;
        const totalH = bellH + overlap;
        const cy = topY - totalH * 0.5;
        addPart(body, new THREE.CylinderGeometry(bellR * 1.1, bellR * 0.76, totalH, 8), mats.hullDark, cx, cy, 0);
        const ring = addPart(body, new THREE.CylinderGeometry(bellR * 1.04, bellR * 1.04, Math.max(0.5, bellH * 0.18), 10), mats.energyAccent, cx, hit.embedY - bellH * 0.58, 0);
        glows.push(ring);
        addPart(body, new THREE.CylinderGeometry(bellR * 0.96, bellR * 0.96, Math.max(0.45, bellH * 0.14), 8), mats.accent, cx, hit.embedY - bellH * 0.3, 0);
        break;
      }
    } else if (ventralStyle === 2) {
      // Twin underslung belly pontoons — EACH pontoon independently raycast-verified on solid hull!
      const podR = Math.max(1.1, Math.min(span * 0.08, 3.6 * classFactor));
      const podLen = len * 0.34;
      const zCandidates = [span * 0.16, span * 0.11, span * 0.24];
      for (const pz of zCandidates) {
        const hitP = probeVentral(midX + xShift * 0.4, pz, podLen * 0.38, podR * 0.5, 2.4);
        const hitM = probeVentral(midX + xShift * 0.4, -pz, podLen * 0.38, podR * 0.5, 2.4);
        if (!hitP || !hitM) continue;
        const cx = midX + xShift * 0.4;
        for (const [s, hit] of [[1, hitP], [-1, hitM]] as const) {
          const topY = hit.embedY + overlap;
          const py = hit.embedY - podR * 0.95;
          // Continuous mounting saddle tying pontoon into belly
          addPart(body, new THREE.BoxGeometry(podLen * 0.82, topY - py, podR * 1.25), mats.hullDark, cx, (topY + py) * 0.5, s * pz);
          addPart(body, new THREE.BoxGeometry(podLen, podR * 1.2, podR * 1.5), mats.hull, cx, py, s * pz);
          const strip = addPart(body, new THREE.BoxGeometry(podLen * 0.72, podR * 0.32, podR * 1.64), mats.energyAccent, cx, py - podR * 0.12, s * pz);
          glows.push(strip);
        }
        break;
      }
    } else if (ventralStyle === 3) {
      // Forward ventral sensor gondola + swept aft ventral fin (each independently verified)
      const gLen = len * 0.28;
      const gH = Math.max(2.0, Math.min(height * 0.42, 7.2 * classFactor));
      const gW = Math.max(1.9, Math.min(span * 0.2, len * 0.08));
      const fwdHit = probeVentral(midX + len * 0.12, 0, gLen * 0.38, gW * 0.42, 2.6);
      if (fwdHit) {
        const topY = fwdHit.embedY + overlap;
        const totalH = gH + overlap;
        addPart(body, new THREE.BoxGeometry(gLen, totalH, gW), mats.hullDark, midX + len * 0.12, topY - totalH * 0.5, 0);
        addPart(body, new THREE.BoxGeometry(gLen * 0.54, Math.max(0.6, gH * 0.4), gW * 1.1), mats.accent, midX + len * 0.15, fwdHit.embedY - gH * 0.58, 0);
        const eye = addPart(body, new THREE.CylinderGeometry(gW * 0.2, gW * 0.16, 0.75 * classFactor, 8), mats.windowGlow, midX + len * 0.12 + gLen * 0.5, fwdHit.embedY - gH * 0.48, 0, 0, 0, Math.PI / 2);
        glows.push(eye);
      }
      const finX = midX - len * 0.22;
      const finHit = probeVentral(finX, 0, len * 0.06, Math.max(0.4, span * 0.03), 2.4);
      if (finHit) {
        const finH = Math.max(2.6, Math.min(height * 0.54, 9.2 * classFactor));
        const topY = finHit.embedY + overlap * 1.3;
        const totalH = finH + overlap * 1.3;
        addPart(body, new THREE.BoxGeometry(len * 0.16, totalH, Math.max(0.75, span * 0.055)), mats.trim, finX, topY - totalH * 0.5, 0, 0, 0, 0.22);
      }
    } else if (ventralStyle === 4) {
      // Stepped armored ballast belly decks + twin glowing heat vents
      const bLen = len * 0.44;
      const bW = Math.max(3.0, Math.min(span * 0.34, len * 0.18));
      const bH = Math.max(1.5, Math.min(height * 0.28, 5.2 * classFactor));
      const hit = probeVentral(midX - len * 0.04, 0, bLen * 0.4, bW * 0.42, 2.8);
      if (hit) {
        const topY = hit.embedY + overlap;
        const totalH = bH + overlap;
        const bx = midX - len * 0.04;
        addPart(body, new THREE.BoxGeometry(bLen, totalH, bW), mats.hullDark, bx, topY - totalH * 0.5, 0);
        addPart(body, new THREE.BoxGeometry(bLen * 0.68, bH * 0.8, bW * 0.64), mats.hull, bx - len * 0.02, hit.embedY - bH * 1.1, 0);
        for (const s of [-1, 1]) {
          const vent = addPart(body, new THREE.BoxGeometry(bLen * 0.46, Math.max(0.45, bH * 0.32), 0.6 * classFactor), mats.energyAccent, bx - len * 0.02, hit.embedY - bH * 1.14, s * bW * 0.34);
          glows.push(vent);
        }
      }
    } else {
      // Hanging vertical keel pylon (deep side silhouette, embedded solidly into hull spine!)
      const pLen = len * 0.18;
      const pW = Math.max(1.4, Math.min(span * 0.12, 4.4 * classFactor));
      const pH = Math.max(3.0, Math.min(height * 0.6, 10.5 * classFactor));
      for (const cx of [midX - len * 0.12 + xShift * 0.4, midX, midX + len * 0.06]) {
        const hit = probeVentral(cx, 0, pLen * 0.4, pW * 0.45, 2.6);
        if (!hit) continue;
        const topY = hit.embedY + overlap * 1.4;
        const totalH = pH + overlap * 1.4;
        const cy = topY - totalH * 0.5;
        addPart(body, new THREE.BoxGeometry(pLen, totalH, pW), mats.hullDark, cx, cy, 0, 0, 0, -0.14);
        addPart(body, new THREE.BoxGeometry(pLen * 0.55, pH * 0.85, pW * 1.2), mats.accent, cx + pLen * 0.04, cy - 0.15, 0, 0, 0, -0.14);
        const beacon = addPart(body, new THREE.BoxGeometry(pLen * 0.38, Math.max(0.65, pH * 0.16), pW * 1.26), mats.energyAccent, cx - pLen * 0.06, hit.embedY - pH * 0.8, 0);
        glows.push(beacon);
        break;
      }
    }

    // =========================================================================
    // 2. LATERAL / SIDE ARCHITECTURE — anchored cleanly into real raycast flanks
    // =========================================================================
    const sideEmbed = Math.max(0.95, 1.35 * classFactor);
    const sideXCandidates = [midX - len * 0.12, midX, midX - len * 0.22, midX + len * 0.06];

    if (sideStyle === 0) {
      // Sleek swept aft dihedral winglets emerging cleanly from the real flank (no flat slabs over pontoons!)
      const finSpan = Math.max(2.2, Math.min(span * 0.16, 7.6 * classFactor));
      const finLen = len * 0.19;
      const spotP = findSideSpot(sideXCandidates, 1, finLen * 0.36, 0.55 * classFactor);
      const spotM = findSideSpot(sideXCandidates, -1, finLen * 0.36, 0.55 * classFactor);
      if (spotP && spotM && Math.abs(spotP.x - spotM.x) < len * 0.1) {
        const tilt = isXyntaria ? -0.38 : 0.42;
        const thick = Math.max(0.62, 0.9 * classFactor);
        for (const [s, spot] of [[1, spotP], [-1, spotM]] as const) {
          const rootZ = spot.innerZ - s * sideEmbed;
          const tipZ = spot.outerZ + s * finSpan;
          const realSpan = Math.abs(tipZ - rootZ);
          const cz = (rootZ + tipZ) * 0.5;
          // Root fairing collar locking fin solidly into the flank
          addPart(body, new THREE.BoxGeometry(finLen * 1.12, thick * 2.1, sideEmbed * 2.1), mats.hullDark, spot.x, spot.y, spot.outerZ - s * sideEmbed * 0.45);
          // Main swept dihedral fin emerging horizontally outward from fairing collar
          addPart(body, new THREE.BoxGeometry(finLen, thick, realSpan), mats.hull, spot.x - finLen * 0.08, spot.y - Math.sin(tilt) * realSpan * 0.26, cz, s * tilt, s * -0.14, 0);
          addPart(body, new THREE.BoxGeometry(finLen * 0.65, thick * 0.55, realSpan * 0.8), isThanaric ? mats.trim : mats.accent, spot.x - finLen * 0.14, spot.y - Math.sin(tilt) * realSpan * 0.26 + thick * 0.55, cz, s * tilt, s * -0.14, 0);
        }
      }
    } else if (sideStyle === 1) {
      // Flank propellant / capacitor cylinders seated flush against armored claw brackets
      const cR = Math.max(0.85, Math.min(height * 0.16, 2.8 * classFactor));
      const cLen = len * 0.28;
      const spotP = findSideSpot(sideXCandidates, 1, cLen * 0.32, cR * 0.6);
      const spotM = findSideSpot(sideXCandidates, -1, cLen * 0.32, cR * 0.6);
      if (spotP && spotM && Math.abs(spotP.x - spotM.x) < len * 0.1) {
        for (const [s, spot] of [[1, spotP], [-1, spotM]] as const) {
          const cz = spot.outerZ + s * (cR * 0.68);
          // Bracket connecting tank firmly into innerZ
          const brLen = Math.abs(cz - (spot.innerZ - s * sideEmbed));
          addPart(body, new THREE.BoxGeometry(cLen * 0.72, cR * 1.1, brLen), mats.hullDark, spot.x, spot.y, (spot.innerZ - s * sideEmbed + cz) * 0.5);
          addPart(body, new THREE.CylinderGeometry(cR, cR, cLen, 8), mats.trim, spot.x, spot.y, cz, 0, 0, Math.PI / 2);
          const band = addPart(body, new THREE.CylinderGeometry(cR * 1.14, cR * 1.14, cLen * 0.14, 8), mats.energyAccent, spot.x, spot.y, cz, 0, 0, Math.PI / 2);
          glows.push(band);
        }
      }
    } else if (sideStyle === 2) {
      // Armored broadside cheek sponsons seated flush onto the real outer flank
      const sLen = len * 0.28;
      const sH = Math.max(1.8, Math.min(height * 0.42, 6.2 * classFactor));
      const sW = Math.max(1.4, Math.min(span * 0.09, 3.8 * classFactor));
      const spotP = findSideSpot([midX + xShift * 0.3, midX - len * 0.08, midX], 1, sLen * 0.34, sH * 0.34);
      const spotM = findSideSpot([midX + xShift * 0.3, midX - len * 0.08, midX], -1, sLen * 0.34, sH * 0.34);
      if (spotP && spotM) {
        for (const [s, spot] of [[1, spotP], [-1, spotM]] as const) {
          const innerZ = spot.innerZ - s * sideEmbed;
          const outerZ = spot.outerZ + s * sW;
          const depth = Math.abs(outerZ - innerZ);
          const cz = (innerZ + outerZ) * 0.5;
          addPart(body, new THREE.BoxGeometry(sLen, sH, depth), mats.hullDark, spot.x, spot.y, cz);
          addPart(body, new THREE.BoxGeometry(sLen * 0.84, Math.max(0.45, sH * 0.22), depth * 1.06), mats.accent, spot.x, spot.y + sH * 0.32, cz);
          const strip = addPart(body, new THREE.BoxGeometry(sLen * 0.64, Math.max(0.35, sH * 0.16), depth * 1.08), mats.energyAccent, spot.x, spot.y - sH * 0.24, cz);
          glows.push(strip);
        }
      }
    } else if (sideStyle === 3) {
      // Outward stabilizer booms with compact vertical wingtip pylons
      const bLen = Math.max(2.2, Math.min(span * 0.13, 5.8 * classFactor));
      const tipH = Math.max(2.6, Math.min(height * 0.58, 9.0 * classFactor));
      const spotP = findSideSpot(sideXCandidates, 1, len * 0.06, 0.7 * classFactor);
      const spotM = findSideSpot(sideXCandidates, -1, len * 0.06, 0.7 * classFactor);
      if (spotP && spotM) {
        for (const [s, spot] of [[1, spotP], [-1, spotM]] as const) {
          const innerZ = spot.innerZ - s * sideEmbed;
          const tipZ = spot.outerZ + s * bLen;
          const boomSpan = Math.abs(tipZ - innerZ);
          addPart(body, new THREE.BoxGeometry(len * 0.13, Math.max(0.9, 1.3 * classFactor), boomSpan), mats.trim, spot.x, spot.y, (innerZ + tipZ) * 0.5);
          addPart(body, new THREE.BoxGeometry(len * 0.15, tipH, Math.max(0.85, bLen * 0.28)), mats.hullDark, spot.x, spot.y, tipZ);
          const glow = addPart(body, new THREE.BoxGeometry(len * 0.09, tipH * 0.68, Math.max(0.95, bLen * 0.32)), mats.energyAccent, spot.x, spot.y, tipZ);
          glows.push(glow);
        }
      }
    } else if (sideStyle === 4) {
      // Stepped vertical flank armor ribs embedded tightly into midship flank
      const ribCount = unit.shipClass === 'capital' ? 4 : 3;
      const ribH = Math.max(1.8, Math.min(height * 0.44, 6.2 * classFactor));
      const ribW = Math.max(1.1, Math.min(span * 0.065, 2.8 * classFactor));
      for (const s of [-1, 1] as const) {
        for (let i = 0; i < ribCount; i++) {
          const rx = midX + (i / (ribCount - 1) - 0.5) * len * 0.34;
          const hit = probeSide(rx, yMin + height * 0.38, s, len * 0.02, ribH * 0.32);
          if (!hit) continue;
          const innerZ = hit.innerZ - s * sideEmbed * 0.8;
          const outerZ = hit.outerZ + s * ribW;
          addPart(body, new THREE.BoxGeometry(len * 0.04, ribH, Math.abs(outerZ - innerZ)), i % 2 === 0 ? mats.trim : mats.accent, rx, yMin + height * 0.38, (innerZ + outerZ) * 0.5);
        }
      }
    } else {
      // Asymmetric armored fender on one flank + sleek sensor vane on opposite flank
      const fLen = len * 0.28;
      const fH = Math.max(1.9, Math.min(height * 0.44, 6.4 * classFactor));
      const fW = Math.max(1.4, Math.min(span * 0.09, 3.8 * classFactor));
      const sA = sideAsym as 1 | -1;
      const sB = (-sideAsym) as 1 | -1;
      const spotA = findSideSpot([midX + xShift * 0.3, midX - len * 0.08], sA, fLen * 0.32, fH * 0.3);
      if (spotA) {
        const innerZ = spotA.innerZ - sA * sideEmbed;
        const outerZ = spotA.outerZ + sA * fW;
        addPart(body, new THREE.BoxGeometry(fLen, fH, Math.abs(outerZ - innerZ)), mats.hullDark, spotA.x, spotA.y, (innerZ + outerZ) * 0.5);
        addPart(body, new THREE.BoxGeometry(fLen * 0.68, Math.max(0.45, fH * 0.24), Math.abs(outerZ - innerZ) * 1.06), mats.accent, spotA.x, spotA.y + fH * 0.28, (innerZ + outerZ) * 0.5);
      }
      const spotB = findSideSpot([midX - len * 0.14, midX - len * 0.04], sB, len * 0.08, 0.5 * classFactor);
      if (spotB) {
        const vSpan = Math.max(2.0, Math.min(span * 0.13, 5.6 * classFactor));
        const innerZ = spotB.innerZ - sB * sideEmbed;
        const tipZ = spotB.outerZ + sB * vSpan;
        addPart(body, new THREE.BoxGeometry(len * 0.16, Math.max(0.65, 0.9 * classFactor), Math.abs(tipZ - innerZ)), mats.trim, spotB.x, spotB.y, (innerZ + tipZ) * 0.5, sB * -0.26, 0, 0);
      }
    }

    // =========================================================================
    // 3. DORSAL (UPWARD) VERTICALITY — strictly anchored into flat solid deck
    // =========================================================================
    if (addDorsalTail) {
      const dorsalEmbed = Math.max(0.9, 1.2 * classFactor);
      const aftCandidates = [
        hullBox.min.x + len * 0.2,
        hullBox.min.x + len * 0.28,
        hullBox.min.x + len * 0.36,
        midX - len * 0.12,
      ];

      if (dorsalStyle === 0) {
        // Swept vertical dorsal tail stabilizer fin rising cleanly from aft centerline deck
        const spot = findDorsalSpot(aftCandidates, 0, len * 0.07, Math.max(0.5, span * 0.03), 4.2);
        if (spot) {
          const fH = Math.max(3.2, Math.min(height * 0.64, 10.5 * classFactor));
          const totalH = fH + dorsalEmbed;
          const cy = spot.y - dorsalEmbed + totalH * 0.5;
          addPart(body, new THREE.BoxGeometry(len * 0.18, totalH, Math.max(0.9, span * 0.06)), mats.hull, spot.x, cy, 0, 0, 0, 0.28);
          addPart(body, new THREE.BoxGeometry(len * 0.1, fH * 0.72, Math.max(1.05, span * 0.072)), mats.accent, spot.x - len * 0.02, cy + fH * 0.08, 0, 0, 0, 0.28);
        }
      } else if (dorsalStyle === 1) {
        // Twin flanking vertical antenna/sensor spires seated symmetrically on solid deck
        const sz = span * 0.18;
        for (const cx of aftCandidates) {
          if (!clearOfTurrets(cx, sz, 3.6) || !clearOfTurrets(cx, -sz, 3.6)) continue;
          const hitP = probeDorsal(cx, sz, len * 0.035, 0.6 * classFactor);
          const hitM = probeDorsal(cx, -sz, len * 0.035, 0.6 * classFactor);
          if (!hitP || !hitM) continue;
          const sH = Math.max(3.4, Math.min(height * 0.68, 10.8 * classFactor));
          for (const [s, hit] of [[1, hitP], [-1, hitM]] as const) {
            const totalH = sH + dorsalEmbed;
            const cy = hit.embedY - dorsalEmbed + totalH * 0.5;
            addPart(body, new THREE.BoxGeometry(len * 0.065, totalH, Math.max(0.68, span * 0.04)), mats.trim, cx, cy, s * sz, s * 0.1, 0, 0.14);
            const tip = addPart(body, new THREE.BoxGeometry(0.68 * classFactor, 0.68 * classFactor, 0.68 * classFactor), mats.energyAccent, cx - len * 0.015, hit.embedY + sH * 0.9, s * (sz + sH * 0.05));
            glows.push(tip);
          }
          break;
        }
      } else if (dorsalStyle === 2) {
        // Raised stern roll-bar / cooling arch whose BOTH feet anchor solidly on deck
        const az = Math.min(span * 0.22, len * 0.12);
        for (const cx of aftCandidates) {
          if (!clearOfTurrets(cx, 0, 4.0)) continue;
          const hitP = probeDorsal(cx, az, len * 0.04, 0.6 * classFactor);
          const hitM = probeDorsal(cx, -az, len * 0.04, 0.6 * classFactor);
          if (!hitP || !hitM || Math.abs(hitP.embedY - hitM.embedY) > 1.4) continue;
          const archH = Math.max(2.6, Math.min(height * 0.52, 8.2 * classFactor));
          const topY = Math.max(hitP.embedY, hitM.embedY) + archH;
          for (const [s, hit] of [[1, hitP], [-1, hitM]] as const) {
            const base = hit.embedY - dorsalEmbed;
            addPart(body, new THREE.BoxGeometry(len * 0.08, topY - base, 1.05 * classFactor), mats.hullDark, cx, (topY + base) * 0.5, s * az);
          }
          addPart(body, new THREE.BoxGeometry(len * 0.075, 1.0 * classFactor, az * 2.15), mats.trim, cx, topY, 0);
          const strip = addPart(body, new THREE.BoxGeometry(len * 0.055, 0.45 * classFactor, az * 1.7), mats.energyAccent, cx, topY + 0.52 * classFactor, 0);
          glows.push(strip);
          break;
        }
      } else if (dorsalStyle === 3) {
        // Asymmetric tall radar mast boom strictly anchored on real solid aft deck!
        const mz = sideAsym * span * 0.12;
        const spot = findDorsalSpot(aftCandidates, mz, 0.6 * classFactor, 0.6 * classFactor, 3.6);
        if (spot) {
          const mH = Math.max(3.8, Math.min(height * 0.72, 11.4 * classFactor));
          const totalH = mH + dorsalEmbed;
          addPart(body, new THREE.BoxGeometry(1.4 * classFactor, dorsalEmbed * 1.6, 1.4 * classFactor), mats.hullDark, spot.x, spot.y, mz);
          addPart(body, new THREE.CylinderGeometry(0.26 * classFactor, 0.58 * classFactor, totalH, 6), mats.trim, spot.x, spot.y - dorsalEmbed + totalH * 0.5, mz);
          addPart(body, new THREE.BoxGeometry(0.52 * classFactor, 0.4 * classFactor, Math.max(2.4, span * 0.18)), mats.accent, spot.x, spot.y + mH * 0.72, mz);
          const lamp = addPart(body, new THREE.BoxGeometry(0.68 * classFactor, 0.68 * classFactor, 0.68 * classFactor), mats.energyAccent, spot.x, spot.y + mH * 0.94, mz);
          glows.push(lamp);
        }
      } else if (dorsalStyle === 4) {
        // Twin swept radiator dorsal cowls embedded into the aft deck spine
        const cz = span * 0.17;
        for (const cx of aftCandidates) {
          const hitP = clearOfTurrets(cx, cz, 3.4) ? probeDorsal(cx, cz, len * 0.08, 0.8 * classFactor) : null;
          const hitM = clearOfTurrets(cx, -cz, 3.4) ? probeDorsal(cx, -cz, len * 0.08, 0.8 * classFactor) : null;
          if (!hitP || !hitM) continue;
          const cH = Math.max(2.0, Math.min(height * 0.36, 5.8 * classFactor));
          for (const [s, hit] of [[1, hitP], [-1, hitM]] as const) {
            const totalH = cH + dorsalEmbed;
            addPart(body, new THREE.BoxGeometry(len * 0.18, totalH, Math.max(1.1, span * 0.095)), mats.hullDark, cx, hit.embedY - dorsalEmbed + totalH * 0.5, s * cz);
            const glow = addPart(body, new THREE.BoxGeometry(len * 0.13, Math.max(0.42, cH * 0.32), Math.max(1.2, span * 0.105)), mats.energyAccent, cx, hit.embedY + cH * 0.52, s * cz);
            glows.push(glow);
          }
          break;
        }
      } else {
        // High stepped armored aft crest fin embedded squarely on centerline deck
        const spot = findDorsalSpot(aftCandidates, 0, len * 0.06, Math.max(0.6, span * 0.04), 4.0);
        if (spot) {
          const cH = Math.max(2.8, Math.min(height * 0.54, 8.8 * classFactor));
          const totalH = cH + dorsalEmbed;
          addPart(body, new THREE.BoxGeometry(len * 0.15, totalH, Math.max(1.1, span * 0.09)), mats.hullDark, spot.x, spot.y - dorsalEmbed + totalH * 0.5, 0);
          addPart(body, new THREE.BoxGeometry(len * 0.1, cH * 0.52, Math.max(1.28, span * 0.105)), mats.accent, spot.x - len * 0.025, spot.y + cH * 0.62, 0);
        }
      }
    }

    // =========================================================================
    // 4. DIVERSE AUXILIARY ENGINE PODS — EVERY pylon raycast-locked to real hull
    // =========================================================================
    if (addAuxEngines) {
      const er = Math.max(0.88, Math.min(2.25, height * 0.18)) * (unit.shipClass === 'corvette' ? 0.72 : 1.0);
      const eLen = Math.max(2.4, len * 0.085);
      const aftEdgeX = hullBox.min.x + len * 0.18;

      if (engineStyle === 0) {
        // Deep UNDERSLUNG twin belly nacelles hung by solid pylons straight into real belly
        const ez = Math.min(span * 0.18, len * 0.14);
        const hitP = probeVentral(aftEdgeX + eLen * 0.5, ez, eLen * 0.6, er * 0.55, 2.8);
        const hitM = probeVentral(aftEdgeX + eLen * 0.5, -ez, eLen * 0.6, er * 0.55, 2.8);
        if (hitP && hitM) {
          for (const [s, hit] of [[1, hitP], [-1, hitM]] as const) {
            const topY = hit.embedY + overlap;
            const ey = hit.embedY - er * 1.45;
            addPart(body, new THREE.BoxGeometry(eLen * 1.85, topY - ey, er * 1.1), mats.hullDark, aftEdgeX + eLen * 0.55, (topY + ey) * 0.5, s * ez);
            addPart(body, new THREE.CylinderGeometry(er * 1.08, er * 1.08, eLen * 2.2, 8), mats.hull, aftEdgeX + eLen * 0.45, ey, s * ez, 0, 0, Math.PI / 2);
            addEngine(body, aftEdgeX - eLen * 0.62, ey, s * ez, er * 0.92, eLen * 1.25);
          }
        }
      } else if (engineStyle === 1) {
        // Wide OUTBOARD mid-aft wing-pod engines strutted directly into raycasted flanks!
        const exCandidates = [midX - len * 0.18, midX - len * 0.28, midX - len * 0.08];
        const spotP = findSideSpot(exCandidates, 1, eLen * 0.45, er * 0.48);
        const spotM = findSideSpot(exCandidates, -1, eLen * 0.45, er * 0.48);
        if (spotP && spotM && Math.abs(spotP.x - spotM.x) < len * 0.1) {
          for (const [s, spot] of [[1, spotP], [-1, spotM]] as const) {
            const innerZ = spot.innerZ - s * sideEmbed;
            const ez = spot.outerZ + s * (er * 1.65);
            const strutW = Math.abs(ez - innerZ);
            addPart(body, new THREE.BoxGeometry(eLen * 1.45, er * 0.85, strutW), mats.trim, spot.x, spot.y, (innerZ + ez) * 0.5);
            addPart(body, new THREE.CylinderGeometry(er * 1.08, er * 1.04, eLen * 2.4, 8), mats.hullDark, spot.x, spot.y, ez, 0, 0, Math.PI / 2);
            addEngine(body, spot.x - eLen * 1.15, spot.y, ez, er * 0.92, eLen * 1.2);
          }
        }
      } else if (engineStyle === 2) {
        // High DORSAL raised twin nacelle pods anchored strictly onto flat solid aft deck
        const ez = Math.min(span * 0.18, len * 0.12);
        for (const ex of [aftEdgeX + eLen * 0.7, hullBox.min.x + len * 0.28]) {
          if (!clearOfTurrets(ex, ez, 3.8) || !clearOfTurrets(ex, -ez, 3.8)) continue;
          const hitP = probeDorsal(ex, ez, eLen * 0.5, er * 0.5);
          const hitM = probeDorsal(ex, -ez, eLen * 0.5, er * 0.5);
          if (!hitP || !hitM || Math.abs(hitP.embedY - hitM.embedY) > 1.4) continue;
          for (const [s, hit] of [[1, hitP], [-1, hitM]] as const) {
            const base = hit.embedY - Math.max(0.9, overlap);
            const ey = hit.embedY + er * 1.45;
            addPart(body, new THREE.BoxGeometry(eLen * 1.5, ey - base, er * 0.88), mats.hullDark, ex + eLen * 0.2, (ey + base) * 0.5, s * ez);
            addPart(body, new THREE.CylinderGeometry(er * 1.04, er * 1.04, eLen * 2.2, 8), mats.hull, ex, ey, s * ez, 0, 0, Math.PI / 2);
            addEngine(body, ex - eLen * 1.05, ey, s * ez, er * 0.88, eLen * 1.2);
          }
          break;
        }
      } else if (engineStyle === 3) {
        // Vertical STACKED upper+lower aft flank verniers — ONLY on flanks with REAL vertical thickness!
        const ezCandidates = [span * 0.26, span * 0.18, span * 0.34];
        for (const ez of ezCandidates) {
          const botP = rayUp(aftEdgeX + eLen * 0.6, ez);
          const topP = rayDown(aftEdgeX + eLen * 0.6, ez);
          const botM = rayUp(aftEdgeX + eLen * 0.6, -ez);
          const topM = rayDown(aftEdgeX + eLen * 0.6, -ez);
          if (botP === null || topP === null || botM === null || topM === null) continue;
          const hP = topP - botP;
          const hM = topM - botM;
          if (hP < er * 2.4 || hM < er * 2.4) continue;
          const sHitP = probeStern((topP + botP) * 0.5, ez, er * 0.6);
          const sHitM = probeStern((topM + botM) * 0.5, -ez, er * 0.6);
          if (!sHitP || !sHitM) continue;
          for (const [s, bot, top, sHit] of [[1, botP, topP, sHitP], [-1, botM, topM, sHitM]] as const) {
            const podTopY = top - er * 0.45;
            const podBotY = bot + er * 0.45;
            const boxX = (sHit.outerX + sHit.embedX) * 0.5;
            const boxLen = Math.max(eLen * 1.4, (sHit.embedX - sHit.outerX) + eLen * 1.2);
            addPart(body, new THREE.BoxGeometry(boxLen, top - bot + er * 0.4, er * 1.4), mats.hullDark, boxX, (top + bot) * 0.5, s * ez);
            const nozzleX = sHit.outerX - eLen * 0.32;
            addEngine(body, nozzleX, podTopY, s * ez, er * 0.78, eLen * 1.05);
            addEngine(body, nozzleX, podBotY, s * ez, er * 0.78, eLen * 1.05);
          }
          break;
        }
      } else if (engineStyle === 4) {
        // Asymmetric staggered flank pods (each independently raycast-locked to its real flank!)
        const sA = sideAsym as 1 | -1;
        const sB = (-sideAsym) as 1 | -1;
        const spotA = findSideSpot([midX - len * 0.14, midX - len * 0.24], sA, eLen * 0.42, er * 0.48);
        const spotB = findSideSpot([hullBox.min.x + len * 0.22, midX - len * 0.28], sB, eLen * 0.42, er * 0.48);
        if (spotA) {
          const innerZ = spotA.innerZ - sA * sideEmbed;
          const ez = spotA.outerZ + sA * (er * 1.45);
          const ey = spotA.y + er * 0.3;
          addPart(body, new THREE.BoxGeometry(eLen * 1.35, er * 1.0, Math.abs(ez - innerZ)), mats.trim, spotA.x, (spotA.y + ey) * 0.5, (innerZ + ez) * 0.5);
          addPart(body, new THREE.CylinderGeometry(er * 1.1, er * 1.02, eLen * 2.2, 8), mats.hullDark, spotA.x, ey, ez, 0, 0, Math.PI / 2);
          addEngine(body, spotA.x - eLen * 1.06, ey, ez, er * 0.92, eLen * 1.2);
        }
        if (spotB) {
          const innerZ = spotB.innerZ - sB * sideEmbed;
          const ez = spotB.outerZ + sB * (er * 1.45);
          const ey = spotB.y - er * 0.3;
          addPart(body, new THREE.BoxGeometry(eLen * 1.35, er * 1.0, Math.abs(ez - innerZ)), mats.trim, spotB.x, (spotB.y + ey) * 0.5, (innerZ + ez) * 0.5);
          addPart(body, new THREE.CylinderGeometry(er * 1.1, er * 1.02, eLen * 2.2, 8), mats.hullDark, spotB.x, ey, ez, 0, 0, Math.PI / 2);
          addEngine(body, spotB.x - eLen * 1.06, ey, ez, er * 0.92, eLen * 1.2);
        }
      } else {
        // Single heavy underslung centerline booster pod tied directly into the aft belly!
        const hit = probeVentral(aftEdgeX + eLen * 0.65, 0, eLen * 0.72, er * 0.6, 2.8);
        if (hit) {
          const topY = hit.embedY + overlap;
          const ey = hit.embedY - er * 1.4;
          addPart(body, new THREE.BoxGeometry(eLen * 2.0, topY - ey, er * 1.5), mats.hullDark, aftEdgeX + eLen * 0.65, (topY + ey) * 0.5, 0);
          addPart(body, new THREE.CylinderGeometry(er * 1.28, er * 1.18, eLen * 2.5, 10), mats.hull, aftEdgeX + eLen * 0.55, ey, 0, 0, 0, Math.PI / 2);
          addEngine(body, aftEdgeX - eLen * 0.68, ey, 0, er * 1.08, eLen * 1.4);
        }
      }
    }
  } finally {
    // Always restore original material sides
    for (let i = 0; i < hullMeshes.length; i++) {
      (hullMeshes[i].material as THREE.Material & { side?: THREE.Side }).side = savedSides[i];
    }
  }
}
