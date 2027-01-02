import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FactionId, UnitDef, WeaponKind } from '../data/types';
import { getUnitScaleFactor, UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import {
  getCarrierRunwayTexture,
  getFactionDecalTexture,
  getHullMarkingStripTexture,
  getHullNumberTexture,
  getShipHullMaps,
  getShipRoleEmblemTexture,
  type DecalFaction,
  type ShipRoleDecal,
} from './proceduralTextures';
import { createShieldShellMaterial, disposeObject3D } from './threeCore';
import { buildSilhouetteShieldGeometry, type SilhouetteShieldMetrics } from './shieldSilhouette';
import {
  buildFallbackFleetList,
  computeGalaxyFleetLayout,
  getMapShipTargetLength,
} from './galaxyFleetFormation';
import { CONCEPT_SHIP_BUILDERS, getConceptShipTurretDeckY, type HeroBuilderKit } from './conceptShipModels';
import { XYNTARIA_SHIP_BUILDERS, getXyntariaShipTurretDeckY } from './xyntariaShipModels';
import {
  XYNTARIA_CAPITAL_EXPANSION_BUILDERS,
  getXyntariaCapitalExpansionTurretDeckY,
} from './xyntariaExpansionCapitals';
import {
  XYNTARIA_ESCORT_EXPANSION_BUILDERS,
  getXyntariaEscortExpansionTurretDeckY,
} from './xyntariaExpansionEscorts';
import { DRONOS_SHIP_BUILDERS, getDronosShipTurretDeckY } from './dronosShipModels';
import { KURAX_SHIP_BUILDERS, getKuraxShipTurretDeckY } from './kuraxShipModels';
import { buildKuraxTurretMesh } from './kuraxMaterials';
import { COMMAND_SHIP_BUILDERS, getCommandShipTurretDeckY } from './commandShipModels';
import { applyUniqueShipArchitecture } from './shipArchetypeDetail';

export interface ShipTurretRig {
  pivot: THREE.Group;
  barrelGroup: THREE.Group;
  hardpointIndex: number;
  muzzleLocalDist: number;
  localOffset: THREE.Vector3;
}

export interface EngineNozzleAnchor {
  offset: THREE.Vector3;
  radius: number;
}

export interface AfterburnerConeRef {
  pivot: THREE.Group;
  outerMat: THREE.ShaderMaterial;
  innerMat: THREE.ShaderMaterial;
  baseRadius: number;
  baseLen: number;
  phase: number;
}

export interface BuiltShipModel {
  root: THREE.Group;
  body: THREE.Group;
  turrets: ShipTurretRig[];
  engineGlows: THREE.Mesh[];
  engineNozzles: EngineNozzleAnchor[];
  afterburners: AfterburnerConeRef[];
  decalMeshes: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  radius: number;
}

interface FactionMaterialPack {
  hull: THREE.MeshStandardMaterial;
  hullDark: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshBasicMaterial;
  engineGlow: THREE.MeshBasicMaterial;
  energyAccent: THREE.MeshBasicMaterial;
  empGlow: THREE.MeshBasicMaterial;
  shieldColor: number;
  cockpit: THREE.MeshPhysicalMaterial;
  turretMetal: THREE.MeshStandardMaterial;
  navRed: THREE.MeshBasicMaterial;
  navGreen: THREE.MeshBasicMaterial;
  isThanaric: boolean;
  faction: FactionId;
}

const matCache = new Map<FactionId, FactionMaterialPack>();

function getFactionMaterials(faction: FactionId): FactionMaterialPack {
  const cached = matCache.get(faction);
  if (cached) return cached;

  const hullMaps = getShipHullMaps(4);

  const isThanaric = faction === 'thanaric';
  const isXyntaria = faction === 'xyntaria';
  const isDronos = faction === 'dronos';
  const isKurax = faction === 'kurax';
  const hull = new THREE.MeshStandardMaterial({
    color: isThanaric ? 0x626b78 : isXyntaria ? 0x26543a : isDronos ? 0x525a63 : isKurax ? 0xbdb3a4 : 0xcad3de,
    map: hullMaps.albedoMap,
    bumpMap: hullMaps.bumpMap,
    bumpScale: isDronos ? 0.56 : 0.46,
    roughnessMap: hullMaps.roughnessMap,
    roughness: isThanaric ? 0.90 : isXyntaria ? 0.86 : isDronos ? 0.94 : isKurax ? 0.82 : 0.86,
    metalness: isThanaric ? 0.48 : isXyntaria ? 0.34 : isDronos ? 0.56 : isKurax ? 0.12 : 0.28,
  });
  hull.userData.shared = true;

  const hullDark = new THREE.MeshStandardMaterial({
    color: isThanaric ? 0x2b313c : isXyntaria ? 0x162b20 : isDronos ? 0x272c33 : isKurax ? 0x3b3146 : 0x3b4757,
    map: hullMaps.albedoMap,
    bumpMap: hullMaps.bumpMap,
    bumpScale: isDronos ? 0.44 : 0.36,
    roughnessMap: hullMaps.roughnessMap,
    roughness: isDronos ? 0.92 : isKurax ? 0.72 : 0.88,
    metalness: isDronos ? 0.62 : isKurax ? 0.2 : 0.52,
  });
  hullDark.userData.shared = true;

  const accent = new THREE.MeshStandardMaterial({
    color: isThanaric ? 0x992b24 : isXyntaria ? 0x166534 : isDronos ? 0xea6c24 : isKurax ? 0x7e22ce : 0x244263,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.28,
    roughnessMap: hullMaps.roughnessMap,
    roughness: isDronos ? 0.78 : isKurax ? 0.58 : 0.82,
    metalness: isDronos ? 0.24 : isKurax ? 0.14 : 0.32,
  });
  accent.userData.shared = true;

  const trim = new THREE.MeshStandardMaterial({
    color: isThanaric ? 0xd4a84f : isXyntaria ? 0x34d399 : isDronos ? 0x7c858e : isKurax ? 0xc084fc : 0x72c2e8,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.16,
    roughnessMap: hullMaps.roughnessMap,
    roughness: isDronos ? 0.76 : isKurax ? 0.5 : 0.62,
    metalness: isThanaric ? 0.68 : isXyntaria ? 0.54 : isDronos ? 0.64 : isKurax ? 0.2 : 0.48,
    emissive: isThanaric ? 0x2a1803 : isXyntaria ? 0x064e3b : isDronos ? 0x291103 : isKurax ? 0x3b0764 : 0x082a3d,
    emissiveIntensity: isKurax ? 0.36 : 0.18,
  });
  trim.userData.shared = true;

  const deck = new THREE.MeshStandardMaterial({
    color: isThanaric ? 0x171b22 : isXyntaria ? 0x12221a : isDronos ? 0x1d2126 : isKurax ? 0x261f30 : 0x1c2531,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.22,
    roughnessMap: hullMaps.roughnessMap,
    roughness: 0.96,
    metalness: isKurax ? 0.1 : 0.18,
  });
  deck.userData.shared = true;

  // Selective HDR emissives (> 1.05 threshold triggers tight bloom strictly on glows, zero muddy fog)
  const windowGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(isThanaric ? 0xf2be6e : isXyntaria ? 0x86efac : isDronos ? 0xff9a3c : isKurax ? 0xd8b4fe : 0x82d4f5).multiplyScalar(1.25),
    toneMapped: false,
  });
  windowGlow.userData.shared = true;

  const engineGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(isThanaric ? 0xff822e : isXyntaria ? 0x4ade80 : isDronos ? 0xff7b1c : isKurax ? 0xa855f7 : 0x3eb8ff).multiplyScalar(1.55),
    toneMapped: false,
  });
  engineGlow.userData.shared = true;

  const energyAccent = new THREE.MeshBasicMaterial({
    color: new THREE.Color(isThanaric ? 0xeb9834 : isXyntaria ? 0x34d399 : isDronos ? 0xfb923c : isKurax ? 0xc084fc : 0x3cb4eb).multiplyScalar(1.38),
    toneMapped: false,
  });
  energyAccent.userData.shared = true;

  const empGlow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xa855f7).multiplyScalar(1.5),
    toneMapped: false,
  });
  empGlow.userData.shared = true;

  const shieldColor = isThanaric ? 0xf5a847 : isXyntaria ? 0x6ee7b7 : isDronos ? 0xf59e42 : isKurax ? 0xc084fc : 0x38bdf8;

  const cockpit = new THREE.MeshPhysicalMaterial({
    color: isThanaric ? 0x1d1614 : isXyntaria ? 0x0e2a1f : isDronos ? 0x21140d : isKurax ? 0x2d1b3d : 0x10273b,
    roughness: 0.22,
    metalness: 0.28,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
    emissive: isThanaric ? 0x421a06 : isXyntaria ? 0x065f46 : isDronos ? 0x6e2b04 : isKurax ? 0x6b21a8 : 0x0a486b,
    emissiveIntensity: isKurax ? 0.52 : 0.34,
  });
  cockpit.userData.shared = true;

  const turretMetal = new THREE.MeshStandardMaterial({
    color: isThanaric ? 0x4e5764 : isXyntaria ? 0x355e48 : isDronos ? 0x3d434a : isKurax ? 0x6e6270 : 0x7a8a9c,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.22,
    roughnessMap: hullMaps.roughnessMap,
    roughness: isDronos ? 0.84 : isKurax ? 0.76 : 0.78,
    metalness: isDronos ? 0.62 : isKurax ? 0.16 : 0.54,
  });
  turretMetal.userData.shared = true;

  const navRed = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff3828).multiplyScalar(1.65),
    toneMapped: false,
  });
  navRed.userData.shared = true;

  const navGreen = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x28ff7a).multiplyScalar(1.55),
    toneMapped: false,
  });
  navGreen.userData.shared = true;

  const pack: FactionMaterialPack = {
    hull, hullDark, accent, trim, deck, windowGlow, engineGlow, energyAccent, empGlow, shieldColor, cockpit, turretMetal, navRed, navGreen, isThanaric, faction,
  };
  matCache.set(faction, pack);
  return pack;
}

/** Shared tapered cone geometry: base at x=0, tip pointing aft along -X to x=-1. */
let cachedPlumeGeo: THREE.BufferGeometry | null = null;
function getPlumeConeGeo(): THREE.BufferGeometry {
  if (cachedPlumeGeo) return cachedPlumeGeo;
  const g = new THREE.CylinderGeometry(0.14, 1.0, 1.0, 12, 4, true);
  // Rotate so cylinder +Y tip points to -X and base sits at +Y=-0.5 -> shifted to x=0
  g.rotateZ(Math.PI / 2);
  g.translate(-0.5, 0, 0);
  const count = g.getAttribute('position').count;
  g.setAttribute('aAnchor', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.userData.shared = true;
  cachedPlumeGeo = g;
  return g;
}

/** NaN-safe additive volumetric Mach afterburner shader (WebGL1/2 compatible). */
function createAfterburnerMaterial(faction: FactionId, isCore: boolean): THREE.ShaderMaterial {
  const isThanaric = faction === 'thanaric';
  const isXyntaria = faction === 'xyntaria';
  const isDronos = faction === 'dronos';
  const coreHex = isCore ? 0xffffff : isThanaric ? 0xffd27a : isXyntaria ? 0xbbf7d0 : isDronos ? 0xffd49a : 0xccf4ff;
  const plumeHex = isThanaric
    ? (isCore ? 0xffaa38 : 0xff4c18)
    : isXyntaria
    ? (isCore ? 0x4ade80 : 0x16a34a)
    : isDronos
    ? (isCore ? 0xfb923c : 0xc2410c)
    : (isCore ? 0x62d8ff : 0x0c78ff);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.72 },
      uThrustLen: { value: 1.0 },
      uThrustRad: { value: 1.0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uPlumeColor: { value: new THREE.Color(plumeHex) },
      uIsCore: { value: isCore ? 1.0 : 0.0 },
    },
    vertexShader: `
      attribute vec3 aAnchor;
      uniform float uThrustLen;
      uniform float uThrustRad;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec3 off = position - aAnchor;
        vec3 scaledPos = aAnchor + vec3(off.x * uThrustLen, off.y * uThrustRad, off.z * uThrustRad);
        vec4 mvPos = modelViewMatrix * vec4(scaledPos, 1.0);
        vNormalW = normalize(normalMatrix * normal + vec3(0.0, 0.0, 0.0001));
        vViewDir = normalize(-mvPos.xyz + vec3(0.0, 0.0, 0.0001));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uCoreColor;
      uniform vec3 uPlumeColor;
      uniform float uIsCore;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        // CylinderGeometry uv.y runs 0 at base (nozzle throat) -> 1 at tip (-X tail)
        float t = clamp(vUv.y, 0.0, 1.0);
        float edge = clamp(abs(dot(normalize(vNormalW + vec3(0.0, 0.0, 0.0001)), normalize(vViewDir + vec3(0.0, 0.0, 0.0001)))), 0.0, 1.0);
        float softEdge = pow(max(0.0, edge), mix(1.35, 0.85, uIsCore));
        float axialFade = pow(max(0.0, 1.0 - t), mix(1.75, 2.25, uIsCore));
        float throat = smoothstep(0.0, 0.06, t);
        // Standing Mach shock diamond oscillations travelling aft
        float mach = 0.72 + 0.28 * sin(t * 28.0 - uTime * 26.0);
        float diamond = mix(0.84 + 0.22 * mach, 0.90 + 0.35 * pow(max(0.0, 0.5 + 0.5 * sin(t * 22.0 - uTime * 22.0)), 3.0), uIsCore);
        float alpha = softEdge * axialFade * mix(0.65, 1.0, throat) * uIntensity * mix(1.05, 1.65, uIsCore) * diamond;
        vec3 col = mix(uPlumeColor, uCoreColor, pow(max(0.0, 1.0 - t), 2.1) * (0.45 + 0.55 * uIsCore));
        col *= mix(1.45, 2.15, uIsCore) * (0.5 + 0.65 * uIntensity);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/** Build a symmetrical beveled hull slab from XZ half-outline points (nose = +X, starboard = +Z). */
function makeExtrudedSymHull(
  points: [number, number][],
  thickness: number,
  bevelSize = 1.2,
  bevelThickness = 1.0
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i][1] !== 0) {
      shape.lineTo(points[i][0], -points[i][1]);
    }
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  // Rotate so shape (X, Y) maps to horizontal (X, Z) and extrusion depth runs vertically along +Y centered at 0
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Build an asymmetric beveled polygon slab in XZ plane. */
function makeExtrudedPolyXZ(
  pts: [number, number][],
  thickness: number,
  bevel = 0.8
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelSegments: 1,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel * 0.8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addEngineNozzle(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  len: number,
  mats: FactionMaterialPack,
  glowList: THREE.Mesh[]
): void {
  // Armored mounting collar + inner thermal baffle ring
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 1.22, r * 1.14, len * 0.34, 14),
    mats.hull
  );
  collar.rotation.z = Math.PI / 2;
  collar.position.set(x + len * 0.26, y, z);
  parent.add(collar);

  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.84, r * 1.16, len, 14),
    mats.hullDark
  );
  shroud.rotation.z = Math.PI / 2;
  shroud.position.set(x, y, z);
  parent.add(shroud);

  // Recessed glowing reactor bell core throat
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.68, r * 0.68, len * 0.24, 12),
    mats.engineGlow
  );
  core.rotation.z = Math.PI / 2;
  core.position.set(x - len * 0.42, y, z);
  parent.add(core);
  glowList.push(core);

  // Volumetric layered Mach afterburner plume pivoted cleanly at nozzle mouth
  const mouthX = x - len * 0.45;
  const plumePivot = new THREE.Group();
  plumePivot.position.set(mouthX, y, z);
  plumePivot.userData.isAfterburner = true;

  const plumeLen = Math.max(len * 3.1, r * 5.2);
  const outerMat = createAfterburnerMaterial(mats.faction, false);
  const outerMesh = new THREE.Mesh(getPlumeConeGeo(), outerMat);
  outerMesh.scale.set(plumeLen, r * 0.94, r * 0.94);
  outerMesh.userData.isAfterburner = true;
  outerMesh.renderOrder = 3;
  plumePivot.add(outerMesh);

  const innerMat = createAfterburnerMaterial(mats.faction, true);
  const innerMesh = new THREE.Mesh(getPlumeConeGeo(), innerMat);
  innerMesh.scale.set(plumeLen * 0.58, r * 0.48, r * 0.48);
  innerMesh.userData.isAfterburner = true;
  innerMesh.renderOrder = 4;
  plumePivot.add(innerMesh);

  parent.add(plumePivot);

  // Record anchor + cone refs on root body userData for live speed scaling & exhaust trails
  if (!Array.isArray(parent.userData.engineNozzles)) parent.userData.engineNozzles = [];
  if (!Array.isArray(parent.userData.afterburners)) parent.userData.afterburners = [];
  (parent.userData.engineNozzles as EngineNozzleAnchor[]).push({
    offset: new THREE.Vector3(mouthX, y, z),
    radius: r,
  });
  (parent.userData.afterburners as AfterburnerConeRef[]).push({
    pivot: plumePivot,
    outerMat,
    innerMat,
    baseRadius: r,
    baseLen: plumeLen,
    phase: Math.abs(x * 0.37 + z * 1.13 + y * 0.51),
  });
}

// =========================================================================
// CRISP FLUSH NAVAL DECAL PLATES & SYMMETRIC RUNNING LIGHTS
// Zero random scattered blobs — deliberate painted markings & hardpoints
// =========================================================================

const decalMatCache = new Map<string, THREE.MeshStandardMaterial>();

function getDecalMaterial(tex: THREE.CanvasTexture, opaque = false): THREE.MeshStandardMaterial {
  const key = `${tex.uuid}_${opaque ? 'o' : 't'}`;
  const cached = decalMatCache.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: !opaque,
    depthWrite: opaque,
    roughness: 0.72,
    metalness: 0.10,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    alphaTest: opaque ? 0 : 0.04,
  });
  mat.userData.shared = true;
  decalMatCache.set(key, mat);
  return mat;
}

/** Flush horizontal decal plate laid flat in the XZ plane (facing +Y up). */
function addDecalPlate(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  opaque = false
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, getDecalMaterial(tex, opaque));
  m.position.set(x, y, z);
  if (rotY !== 0) m.rotation.y = rotY;
  m.renderOrder = opaque ? 0 : 1;
  m.userData.isDecal = true;
  parent.add(m);
  return m;
}

/** Flush vertical decal plate mounted on a broadside flank facing +Z (side=1) or -Z (side=-1). */
function addSideDecalPlate(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  side: 1 | -1
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h);
  const m = new THREE.Mesh(geo, getDecalMaterial(tex, false));
  m.position.set(x, y, z);
  m.rotation.y = side > 0 ? 0 : Math.PI;
  m.renderOrder = 1;
  m.userData.isDecal = true;
  parent.add(m);
  return m;
}

/** Small, clean symmetric port (red) / starboard (green) navigation beacons at actual prow/stern hardpoints. */
function addHullNavLights(
  body: THREE.Group,
  rawUnit: UnitDef,
  mats: FactionMaterialPack
): void {
  if (rawUnit.isStarfighter || rawUnit.shipClass === 'base' || rawUnit.shipClass === 'structure') return;
  const hl = rawUnit.length * 0.5;
  const hw = rawUnit.width * 0.5;
  const r =
    rawUnit.shipClass === 'capital' ? 0.62
    : rawUnit.shipClass === 'cruiser' ? 0.48
    : rawUnit.shipClass === 'frigate' ? 0.36
    : 0.28;
  const y =
    rawUnit.shipClass === 'capital' ? 3.8
    : rawUnit.shipClass === 'cruiser' ? 2.6
    : rawUnit.shipClass === 'frigate' ? 1.8
    : 1.3;

  const anchors: Array<[number, number]> = rawUnit.shipClass === 'corvette'
    ? [[hl * 0.52, hw * 0.52], [-hl * 0.72, hw * 0.62]]
    : [[hl * 0.68, hw * 0.36], [0, hw * 0.88], [-hl * 0.82, hw * 0.72]];

  const beaconGeo = new THREE.SphereGeometry(r, 8, 6);
  for (const [ax, az] of anchors) {
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(beaconGeo, s > 0 ? mats.navGreen : mats.navRed);
      m.position.set(ax, y, s * az);
      m.userData.isNavLight = true;
      body.add(m);
    }
  }
}

const HULL_CODES: Record<string, string> = {
  mars: 'DD-01',
  imperator: 'BB-01',
  victrix: 'DD-04',
  alpha: 'CV-01',
  aurelius: 'CV-02',
  revered: 'CV-04',
  zanshin: 'BB-06',
  zanshin_carrier: 'CV-06',
  yongsa: 'DD-09',
  defiler: 'BC-12',
  xeraphen: 'BC-03',
  legatus: 'CA-02',
  praetor: 'CA-07',
  falk: 'CL-03',
  striker: 'CG-12',
  aegis: 'CL-05',
  lancer: 'FF-08',
  vindicator: 'FF-14',
  bastion: 'AR-02',
  hound: 'DE-09',
  sentinel: 'CT-04',
  stalker: 'SR-06',
  wasp: 'CT-11',
  hornet: 'CT-18',
  ghost: 'SR-03',
  mantis: 'SK-07',
  solaria: 'CA-11',
  cyrus: 'CL-08',
  astra: 'CVL-05',
  zephyr: 'CV-09',
  halcyon: 'BC-06',
  altair: 'BC-15',
  orion: 'BC-18',
  meridian: 'SBB-01',
  valk: 'CG-14',
  morgath: 'AR-07',
  thorax: 'DD-12',
  gorath: 'BC-09',
  krell: 'BC-12',
  tarkan: 'CV-11',
  skaar: 'BB-19',
  voran: 'SBB-02',
  resolute: 'CV-05',
  sovereign: 'BB-07',
  vanguard: 'BC-04',
  atlas: 'DD-06',
  concord: 'CA-09',
  tempest: 'CL-07',
  reclaimer: 'AR-05',
  providence: 'AE-03',
  watcher: 'SR-08',
  concrete: 'DE-11',
  hawk: 'FF-16',
  swift: 'CT-14',
  sentry: 'CT-19',
  spear: 'SK-11',
  thanaric_command_ship: 'CMD-01',
  vanati_command_ship: 'CMD-02',
  xyntaria_command_ship: 'CMD-03',
  dronos_command_ship: 'SIG-01',
};

const HULL_SUBLABELS: Record<string, string> = {
  mars: 'MARS',
  imperator: 'IMPERATOR',
  victrix: 'VICTRIX',
  alpha: 'ALPHA',
  aurelius: 'AURELIUS',
  revered: 'REVERED',
  zanshin: 'ZANSHIN',
  zanshin_carrier: 'ZANSHIN CV',
  yongsa: 'YONGSA',
  defiler: 'DEFILER',
  xeraphen: 'XERAPHEN',
  legatus: 'LEGATUS',
  praetor: 'PRAETOR',
  falk: 'FALK',
  striker: 'STRIKER',
  aegis: 'AEGIS',
  lancer: 'LANCER',
  vindicator: 'VINDICATOR',
  bastion: 'BASTION',
  hound: 'HOUND',
  sentinel: 'SENTINEL',
  stalker: 'STALKER',
  wasp: 'WASP',
  hornet: 'HORNET',
  ghost: 'GHOST',
  mantis: 'MANTIS',
  solaria: 'SOLARIA',
  cyrus: 'CYRUS',
  astra: 'ASTRA',
  zephyr: 'ZEPHYR',
  halcyon: 'HALCYON',
  altair: 'ALTAIR',
  orion: 'ORION',
  meridian: 'MERIDIAN',
  valk: 'VALK',
  morgath: 'MORGATH',
  thorax: 'THORAX',
  gorath: 'GORATH',
  krell: 'KRELL',
  tarkan: 'TARKAN',
  skaar: 'SKAAR',
  voran: 'VORAN',
  resolute: 'RESOLUTE',
  sovereign: 'SOVEREIGN',
  vanguard: 'VANGUARD',
  atlas: 'ATLAS',
  concord: 'CONCORD',
  tempest: 'TEMPEST',
  reclaimer: 'RECLAIMER',
  providence: 'PROVIDENCE',
  watcher: 'WATCHER',
  concrete: 'CONCRETE',
  hawk: 'HAWK',
  swift: 'SWIFT',
  sentry: 'SENTRY',
  spear: 'SPEAR',
  thanaric_command_ship: 'LEGATE',
  vanati_command_ship: 'CONSUL',
  xyntaria_command_ship: 'ARCHON',
  dronos_command_ship: 'PROPHET',
};

const HULL_ROLES: Record<string, ShipRoleDecal> = {
  mars: 'destroyer',
  imperator: 'dreadnought',
  victrix: 'destroyer',
  alpha: 'carrier',
  aurelius: 'carrier',
  revered: 'carrier',
  zanshin: 'dreadnought',
  zanshin_carrier: 'carrier',
  yongsa: 'destroyer',
  defiler: 'battlecruiser',
  xeraphen: 'battlecruiser',
  legatus: 'cruiser',
  praetor: 'cruiser',
  falk: 'cruiser',
  striker: 'missile',
  aegis: 'shield',
  lancer: 'assault',
  vindicator: 'missile',
  bastion: 'repair',
  hound: 'interdictor',
  sentinel: 'cruiser',
  stalker: 'recon',
  wasp: 'assault',
  hornet: 'assault',
  ghost: 'stealth',
  mantis: 'stealth',
  solaria: 'cruiser',
  cyrus: 'cruiser',
  astra: 'carrier',
  zephyr: 'carrier',
  halcyon: 'battlecruiser',
  altair: 'battlecruiser',
  orion: 'battlecruiser',
  meridian: 'dreadnought',
  valk: 'missile',
  morgath: 'repair',
  thorax: 'destroyer',
  gorath: 'battlecruiser',
  krell: 'battlecruiser',
  tarkan: 'carrier',
  skaar: 'dreadnought',
  voran: 'dreadnought',
  resolute: 'carrier',
  sovereign: 'dreadnought',
  vanguard: 'battlecruiser',
  atlas: 'missile',
  concord: 'cruiser',
  tempest: 'cruiser',
  reclaimer: 'repair',
  providence: 'shield',
  watcher: 'recon',
  concrete: 'assault',
  hawk: 'assault',
  swift: 'recon',
  sentry: 'shield',
  spear: 'interdictor',
  thanaric_command_ship: 'dreadnought',
  vanati_command_ship: 'carrier',
  xyntaria_command_ship: 'shield',
  dronos_command_ship: 'recon',
};

function getHullCode(unitId: string): string {
  return HULL_CODES[unitId] ?? '01';
}

function getHullSublabel(unitId: string): string | undefined {
  return HULL_SUBLABELS[unitId];
}

function getHullRole(unitId: string): ShipRoleDecal {
  return HULL_ROLES[unitId] ?? 'cruiser';
}

function idToTopY(unitId: string, shipClass: string): number {
  switch (unitId) {
    case 'xeraphen': return 7.45;
    case 'victrix': return 6.95;
    case 'legatus': return 6.08;
    case 'defiler': return 6.95;
    case 'zanshin': return 8.72;
    case 'zanshin_carrier': return 8.55;
    case 'yongsa': return 6.45;
    case 'falk': return 5.25;
    case 'aegis': return 5.25;
    case 'praetor': return 5.25;
    case 'striker': return 5.05;
    case 'hound': return 4.05;
    case 'bastion': return 4.45;
    case 'sentinel': return 3.25;
    case 'stalker': return 2.55;
    case 'lancer': return 4.15;
    case 'vindicator': return 4.15;
    case 'hornet': return 3.05;
    case 'ghost': return 2.95;
    case 'mantis': return 3.15;
    case 'wasp': return 3.15;
    case 'resolute': return 10.6;
    case 'sovereign': return 12.2;
    case 'vanguard': return 8.6;
    case 'atlas': return 9.8;
    case 'concord': return 8.2;
    case 'tempest': return 7.6;
    case 'reclaimer': return 6.2;
    case 'providence': return 7.4;
    case 'watcher': return 4.2;
    case 'concrete': return 7.8;
    case 'hawk': return 4.6;
    default:
      if (shipClass === 'capital') return 6.85;
      if (shipClass === 'cruiser') return 5.15;
      if (shipClass === 'frigate') return 3.95;
      return 2.85;
  }
}

function addWindowStrip(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  lenX: number,
  count: number,
  mats: FactionMaterialPack,
  height = 0.65
): void {
  const seg = Math.max(0.55, lenX / (count * 2));
  const step = lenX / Math.max(1, count);
  for (let i = 0; i < count; i++) {
    const px = x - lenX * 0.5 + step * (i + 0.5);
    addBox(parent, seg, height, 0.5, px, y, z, mats.windowGlow);
  }
}

function addAntenna(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  height: number,
  mats: FactionMaterialPack
): void {
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, height, 6), mats.hullDark);
  mast.position.set(x, y + height * 0.5, z);
  mast.userData.isNonDeck = true;
  parent.add(mast);
  // Crossbar dipole
  const cross = addBox(parent, 0.28, 0.22, height * 0.32, x, y + height * 0.72, z, mats.turretMetal);
  cross.userData.isNonDeck = true;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 6), mats.energyAccent);
  tip.position.set(x, y + height, z);
  tip.userData.isNonDeck = true;
  parent.add(tip);
}

function addRadarDish(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale: number,
  mats: FactionMaterialPack
): void {
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * scale, 0.72 * scale, 2.4 * scale, 8), mats.hullDark);
  pedestal.position.set(x, y + 1.0 * scale, z);
  pedestal.userData.isNonDeck = true;
  parent.add(pedestal);
  const dishGroup = new THREE.Group();
  dishGroup.position.set(x, y + 2.35 * scale, z);
  dishGroup.rotation.y = 0.25;
  const d1 = addBox(dishGroup, 0.85 * scale, 1.1 * scale, 4.6 * scale, 0, 0, 0, mats.turretMetal);
  const d2 = addBox(dishGroup, 0.35 * scale, 0.35 * scale, 4.9 * scale, 0.38 * scale, 0, 0, mats.trim);
  d1.userData.isNonDeck = true;
  d2.userData.isNonDeck = true;
  parent.add(dishGroup);
}

function addVentralKeel(
  parent: THREE.Object3D,
  len: number,
  depth: number,
  width: number,
  x: number,
  yTop: number,
  mats: FactionMaterialPack
): void {
  const keel = addBox(parent, len, depth, width, x, yTop - depth * 0.5, 0, mats.hullDark);
  keel.castShadow = false;
  addBox(parent, len * 0.72, depth * 0.55, width * 0.58, x - len * 0.04, yTop - depth * 1.1, 0, mats.deck);
}

function addBroadsideCasemates(
  parent: THREE.Object3D,
  xStart: number,
  xEnd: number,
  y: number,
  zHalf: number,
  count: number,
  scale: number,
  mats: FactionMaterialPack
): void {
  const step = count > 1 ? (xEnd - xStart) / (count - 1) : 0;
  for (let i = 0; i < count; i++) {
    const px = count > 1 ? xStart + i * step : (xStart + xEnd) * 0.5;
    for (const s of [-1, 1]) {
      const gunGroup = new THREE.Group();
      gunGroup.position.set(px, y, s * zHalf);
      // Slight forward-angled sponson bias matching broadside firing lines
      gunGroup.rotation.y = s * -0.10;

      // Armored casemate backing block + beveled top hood + trim collar
      addBox(gunGroup, 4.4 * scale, 2.2 * scale, 2.1 * scale, 0, 0, -s * 0.35 * scale, mats.hullDark);
      addBox(gunGroup, 3.6 * scale, 0.55 * scale, 2.5 * scale, 0, 1.15 * scale, s * 0.25 * scale, mats.hull);
      addBox(gunGroup, 3.2 * scale, 1.55 * scale, 1.5 * scale, 0, -0.05 * scale, s * 0.55 * scale, mats.turretMetal);
      // Recessed dark gun embrasure slit
      addBox(gunGroup, 2.6 * scale, 0.72 * scale, 0.55 * scale, 0, 0.0, s * 1.18 * scale, mats.deck);
      // Twin protruding casemate barrels with recoil sleeves & muzzle collars
      for (const bx of [-0.62 * scale, 0.62 * scale]) {
        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28 * scale, 0.31 * scale, 1.3 * scale, 8),
          mats.turretMetal
        );
        sleeve.rotation.x = Math.PI / 2;
        sleeve.position.set(bx, 0, s * 1.55 * scale);
        gunGroup.add(sleeve);

        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16 * scale, 0.22 * scale, 3.6 * scale, 8),
          mats.hullDark
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0, s * 2.55 * scale);
        gunGroup.add(barrel);

        const muzzle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.23 * scale, 0.20 * scale, 0.45 * scale, 8),
          mats.trim
        );
        muzzle.rotation.x = Math.PI / 2;
        muzzle.position.set(bx, 0, s * 4.28 * scale);
        gunGroup.add(muzzle);
      }
      parent.add(gunGroup);
    }
  }
}

function addRadiatorFin(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  len: number,
  height: number,
  mats: FactionMaterialPack
): void {
  const f1 = addBox(parent, len, height, 0.65, x, y, z, mats.hullDark);
  const f2 = addBox(parent, len * 0.85, height * 0.22, 0.82, x, y + height * 0.35, z, mats.accent);
  f1.userData.isNonDeck = true;
  f2.userData.isNonDeck = true;
}

function addBridgeTower(
  parent: THREE.Object3D,
  x: number,
  yBase: number,
  z: number,
  len: number,
  width: number,
  height: number,
  mats: FactionMaterialPack
): void {
  // Lower armored plinth & chamfered side buttresses
  addBox(parent, len * 1.16, height * 0.36, width * 1.08, x - len * 0.04, yBase + height * 0.18, z, mats.hullDark);
  addBox(parent, len * 0.96, height * 0.12, width * 1.14, x - len * 0.04, yBase + height * 0.36, z, mats.trim);
  // Main citadel conning tier
  addBox(parent, len * 0.86, height * 0.42, width * 0.82, x - len * 0.06, yBase + height * 0.62, z, mats.hull);
  // Side armored sponson deck wings
  for (const s of [-1, 1]) {
    addBox(parent, len * 0.54, height * 0.16, width * 0.24, x + len * 0.04, yBase + height * 0.72, z + s * width * 0.52, mats.hullDark);
  }
  // Upper armored command bridge + crisp wrap-around forward/flank visor hood
  addBox(parent, len * 0.54, height * 0.28, width * 1.08, x + len * 0.04, yBase + height * 0.96, z, mats.hullDark);
  addBox(parent, len * 0.58, height * 0.08, width * 1.12, x + len * 0.06, yBase + height * 1.10, z, mats.hull);
  // Lit command bridge visor slit wrapping forward face & wingtips
  addBox(parent, len * 0.12, height * 0.10, width * 0.96, x + len * 0.29, yBase + height * 0.96, z, mats.windowGlow);
  addBox(parent, len * 0.26, height * 0.09, width * 0.06, x + len * 0.16, yBase + height * 0.96, z + width * 0.53, mats.windowGlow);
  addBox(parent, len * 0.26, height * 0.09, width * 0.06, x + len * 0.16, yBase + height * 0.96, z - width * 0.53, mats.windowGlow);

  // Twin aft armored exhaust funnel cowls
  for (const s of [-1, 1]) {
    addBox(parent, len * 0.26, height * 0.52, width * 0.20, x - len * 0.44, yBase + height * 0.62, z + s * width * 0.20, mats.hullDark);
    addBox(parent, len * 0.22, height * 0.08, width * 0.16, x - len * 0.44, yBase + height * 0.90, z + s * width * 0.20, mats.deck);
  }

  // Heavy optical rangefinder wingbar atop bridge with end optic housings
  addBox(parent, len * 0.18, height * 0.14, width * 0.92, x + len * 0.04, yBase + height * 1.20, z, mats.turretMetal);
  for (const s of [-1, 1]) {
    addBox(parent, len * 0.24, height * 0.18, width * 0.12, x + len * 0.04, yBase + height * 1.20, z + s * width * 0.48, mats.hullDark);
    addBox(parent, len * 0.06, height * 0.10, width * 0.08, x + len * 0.16, yBase + height * 1.20, z + s * width * 0.48, mats.energyAccent);
  }

  addWindowStrip(parent, x - len * 0.06, yBase + height * 0.62, z + width * 0.42, len * 0.58, 4, mats, height * 0.085);
  addWindowStrip(parent, x - len * 0.06, yBase + height * 0.62, z - width * 0.42, len * 0.58, 4, mats, height * 0.085);
  addRadarDish(parent, x - len * 0.08, yBase + height * 1.08, z, Math.max(0.7, width * 0.068), mats);
  addAntenna(parent, x - len * 0.20, yBase + height * 1.08, z + width * 0.28, height * 0.62, mats);
  addAntenna(parent, x - len * 0.20, yBase + height * 1.08, z - width * 0.28, height * 0.48, mats);
}

export type TurretVisualArchetype =
  | 'missile_pod'
  | 'torpedo_tubes'
  | 'bomb_mortar'
  | 'ballistic_autocannon'
  | 'pd_ciws'
  | 'railgun_accel'
  | 'plasma_cannon'
  | 'laser_emitter'
  | 'ion_emitter'
  | 'emp_coil'
  | 'supercannon_battery';

export function getTurretVisualArchetype(kind: WeaponKind): TurretVisualArchetype {
  switch (kind) {
    case 'missile':
      return 'missile_pod';
    case 'torpedo':
      return 'torpedo_tubes';
    case 'gravityBomb':
      return 'bomb_mortar';
    case 'ballistic':
      return 'ballistic_autocannon';
    case 'flak':
    case 'pointDefense':
      return 'pd_ciws';
    case 'railgun':
      return 'railgun_accel';
    case 'plasma':
      return 'plasma_cannon';
    case 'laser':
    case 'energy':
      return 'laser_emitter';
    case 'beam':
    case 'ion':
    case 'disruptor':
      return 'ion_emitter';
    case 'emp':
      return 'emp_coil';
    case 'supercannon':
      return 'supercannon_battery';
  }
}

const weaponAccentMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getWeaponAccentMaterial(hex: string): THREE.MeshStandardMaterial {
  let mat = weaponAccentMatCache.get(hex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      emissive: new THREE.Color(hex),
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.3,
    });
    mat.userData.shared = true;
    weaponAccentMatCache.set(hex, mat);
  }
  return mat;
}

/** High-clarity sculpted naval turret tailored to weapon kind with deepened armored barbette foundation skirt. */
function buildTurretMesh(
  size: number,
  weaponKind: WeaponKind,
  twin: boolean,
  mats: FactionMaterialPack,
  weaponColor?: string
): { pivot: THREE.Group; barrelGroup: THREE.Group; muzzleDist: number; archetype: TurretVisualArchetype } {
  const archetype = getTurretVisualArchetype(weaponKind);
  const pivot = new THREE.Group();

  // Cached accent material matching the actual fired weapon color when distinct
  const accentMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial = weaponColor
    ? getWeaponAccentMaterial(weaponColor)
    : mats.energyAccent;

  // Deepened armored barbette foundation skirt extending below y=0 so curved/sloped decks never show floating gaps
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(size * 1.12, size * 1.24, size * 0.68, 12),
    mats.hullDark
  );
  skirt.position.y = -size * 0.30;
  pivot.add(skirt);

  // Stepped circular armored barbette collar + trim ring
  const baseOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(size * 1.00, size * 1.14, size * 0.28, 14),
    mats.hullDark
  );
  baseOuter.position.y = size * 0.14;
  pivot.add(baseOuter);

  const trimRing = new THREE.Mesh(
    new THREE.CylinderGeometry(size * 0.94, size * 0.98, size * 0.10, 14),
    mats.trim
  );
  trimRing.position.y = size * 0.30;
  pivot.add(trimRing);

  const ringNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(size * 0.84, size * 0.90, size * 0.18, 14),
    mats.hullDark
  );
  ringNeck.position.y = size * 0.42;
  pivot.add(ringNeck);

  const barrelGroup = new THREE.Group();
  let muzzleDist = size * 2.2;

  if (archetype === 'missile_pod') {
    // Armored box VLS / salvo missile pod with angled multi-cell warhead rack & exhaust blast shield
    addBox(pivot, size * 1.15, size * 0.26, size * 1.25, 0, size * 0.56, 0, mats.turretMetal);
    barrelGroup.position.set(0, size * 0.82, 0);
    barrelGroup.rotation.z = 0.28;
    addBox(barrelGroup, size * 1.75, size * 0.95, size * 1.56, 0, size * 0.20, 0, mats.hull);
    addBox(barrelGroup, size * 1.80, size * 0.20, size * 1.64, 0, size * 0.68, 0, mats.trim);
    // Dark recessed launch face + 2x4 glowing missile warhead tips
    addBox(barrelGroup, size * 0.18, size * 0.78, size * 1.40, size * 0.86, size * 0.20, 0, mats.deck);
    for (const r of [-0.18, 0.18]) {
      for (const c of [-0.48, -0.16, 0.16, 0.48]) {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(size * 0.11, size * 0.26, 6), accentMat);
        cap.rotation.z = -Math.PI / 2;
        cap.position.set(size * 0.94, size * 0.20 + r * size, c * size);
        barrelGroup.add(cap);
      }
    }
    // Aft blast louver shield + side sensor mast
    addBox(barrelGroup, size * 0.20, size * 0.76, size * 1.38, -size * 0.92, size * 0.20, 0, mats.hullDark);
    addBox(pivot, size * 0.24, size * 0.62, size * 0.24, -size * 0.46, size * 0.98, size * 0.78, mats.turretMetal);
    muzzleDist = size * 1.15;
  } else if (archetype === 'torpedo_tubes') {
    // Heavy armored twin/triple cylindrical torpedo launch tubes with glowing capacitor collars
    addBox(pivot, size * 1.45, size * 0.46, size * 1.36, -size * 0.10, size * 0.68, 0, mats.hull);
    addBox(pivot, size * 0.90, size * 0.14, size * 1.18, -size * 0.20, size * 0.96, 0, mats.hullDark);
    barrelGroup.position.set(size * 0.20, size * 0.72, 0);
    barrelGroup.rotation.z = 0.04;
    const tubeZs = twin ? [-size * 0.38, size * 0.38] : [0];
    const tubeR = twin ? size * 0.29 : size * 0.36;
    for (const tz of tubeZs) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(tubeR, tubeR * 1.08, size * 1.92, 12), mats.hullDark);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(size * 0.64, 0, tz);
      barrelGroup.add(tube);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(tubeR * 1.18, tubeR * 1.18, size * 0.22, 12), accentMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(size * 1.36, 0, tz);
      barrelGroup.add(collar);
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(tubeR * 0.68, tubeR * 0.68, size * 0.12, 10), mats.deck);
      bore.rotation.z = Math.PI / 2;
      bore.position.set(size * 1.58, 0, tz);
      barrelGroup.add(bore);
    }
    muzzleDist = size * 1.90;
  } else if (archetype === 'bomb_mortar') {
    // Heavy short wide-bore armored ordnance mortar / gravity bomb turret
    addBox(pivot, size * 1.52, size * 0.56, size * 1.48, -size * 0.08, size * 0.72, 0, mats.hull);
    addBox(pivot, size * 1.10, size * 0.18, size * 1.30, -size * 0.20, size * 1.06, 0, mats.trim);
    barrelGroup.position.set(size * 0.22, size * 0.78, 0);
    barrelGroup.rotation.z = 0.24;
    const mortar = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.44, size * 0.52, size * 1.42, 12), mats.turretMetal);
    mortar.rotation.z = Math.PI / 2;
    mortar.position.set(size * 0.58, 0, 0);
    barrelGroup.add(mortar);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.50, size * 0.50, size * 0.22, 12), accentMat);
    band.rotation.z = Math.PI / 2;
    band.position.set(size * 1.12, 0, 0);
    barrelGroup.add(band);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.30, size * 0.30, size * 0.12, 10), mats.deck);
    bore.rotation.z = Math.PI / 2;
    bore.position.set(size * 1.28, 0, 0);
    barrelGroup.add(bore);
    muzzleDist = size * 1.56;
  } else if (archetype === 'railgun_accel') {
    // Long split twin-rail electromagnetic accelerator with glowing inner capacitor coils & heavy power pack
    addBox(pivot, size * 1.72, size * 0.52, size * 1.28, -size * 0.14, size * 0.70, 0, mats.hull);
    addBox(pivot, size * 0.85, size * 0.54, size * 1.14, -size * 1.00, size * 0.72, 0, mats.hullDark);
    addBox(pivot, size * 0.26, size * 0.18, size * 0.78, -size * 1.28, size * 0.80, 0, accentMat);
    barrelGroup.position.set(size * 0.44, size * 0.72, 0);
    barrelGroup.rotation.z = 0.06;
    const rLen = size * 3.15;
    for (const sz of [-size * 0.24, size * 0.24]) {
      addBox(barrelGroup, rLen, size * 0.24, size * 0.16, rLen * 0.50, 0, sz, mats.hullDark);
      addBox(barrelGroup, rLen * 0.82, size * 0.08, size * 0.20, rLen * 0.44, size * 0.14, sz, mats.trim);
    }
    // Luminous electromagnetic accelerator core strip + 3 coil clamps along the split gap
    addBox(barrelGroup, rLen * 0.92, size * 0.12, size * 0.14, rLen * 0.48, 0, 0, accentMat);
    for (const fx of [0.22, 0.52, 0.82]) {
      addBox(barrelGroup, size * 0.20, size * 0.34, size * 0.72, rLen * fx, 0, 0, mats.turretMetal);
    }
    muzzleDist = size * 0.44 + rLen;
  } else if (archetype === 'emp_coil') {
    // Arc-coil EMP discharger turret with induction rings & glowing violet/cyan discharge sphere
    addBox(pivot, size * 1.32, size * 0.42, size * 1.22, -size * 0.04, size * 0.62, 0, mats.hull);
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.36, size * 0.48, size * 0.72, 10), mats.turretMetal);
    pylon.position.set(0, size * 0.98, 0);
    pivot.add(pylon);
    barrelGroup.position.set(size * 0.18, size * 1.15, 0);
    for (let r = 0; r < 2; r++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(size * (0.46 - r * 0.10), size * 0.08, 8, 16), accentMat);
      coil.rotation.y = Math.PI / 2;
      coil.position.set(size * (0.28 + r * 0.34), 0, 0);
      barrelGroup.add(coil);
    }
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.30, 1), accentMat);
    orb.position.set(size * 0.92, 0, 0);
    barrelGroup.add(orb);
    muzzleDist = size * 1.40;
  } else if (archetype === 'ion_emitter' || archetype === 'laser_emitter') {
    // Directed energy / laser turret with open twin focusing prongs or crystal emitter lens
    const isHeavy = archetype === 'ion_emitter';
    addBox(pivot, size * 1.38, size * 0.48, size * 1.16, -size * 0.08, size * 0.66, 0, mats.hull);
    addBox(pivot, size * 0.92, size * 0.14, size * 0.96, -size * 0.16, size * 0.96, 0, mats.hullDark);
    barrelGroup.position.set(size * 0.38, size * 0.72, 0);
    barrelGroup.rotation.z = 0.06;
    const eLen = size * (isHeavy ? 2.15 : 1.72);
    for (const sz of [-size * 0.24, size * 0.24]) {
      addBox(barrelGroup, eLen * 0.85, size * 0.18, size * 0.15, eLen * 0.42, 0, sz, mats.turretMetal);
    }
    const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.11, size * 0.17, eLen * 0.92, 8), accentMat);
    beamCore.rotation.z = Math.PI / 2;
    beamCore.position.set(eLen * 0.48, 0, 0);
    barrelGroup.add(beamCore);
    if (isHeavy) {
      const dish = new THREE.Mesh(new THREE.TorusGeometry(size * 0.34, size * 0.08, 6, 12), mats.trim);
      dish.rotation.y = Math.PI / 2;
      dish.position.set(eLen * 0.28, 0, 0);
      barrelGroup.add(dish);
    }
    const crystal = new THREE.Mesh(new THREE.SphereGeometry(size * (isHeavy ? 0.20 : 0.15), 8, 8), accentMat);
    crystal.position.set(eLen * 0.96, 0, 0);
    barrelGroup.add(crystal);
    muzzleDist = size * 0.38 + eLen * 1.02;
  } else if (archetype === 'pd_ciws') {
    // Compact rapid AA/CIWS dome turret with short twin/quad high-elevation autocannons & radar ear
    const dome = new THREE.Mesh(new THREE.SphereGeometry(size * 0.72, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.hull);
    dome.position.set(0, size * 0.48, 0);
    pivot.add(dome);
    addBox(pivot, size * 0.26, size * 0.48, size * 0.26, -size * 0.18, size * 1.05, size * 0.46, mats.trim);
    barrelGroup.position.set(size * 0.36, size * 0.74, 0);
    barrelGroup.rotation.z = 0.22;
    const bLen = size * 1.38;
    const offs = weaponKind === 'flak' ? [-size * 0.24, size * 0.24] : [-size * 0.16, size * 0.16];
    for (const zOff of offs) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.075, size * 0.11, bLen, 8), mats.hullDark);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(bLen * 0.50, 0, zOff);
      barrelGroup.add(tube);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.105, size * 0.08, size * 0.14, 8), mats.trim);
      tip.rotation.z = Math.PI / 2;
      tip.position.set(bLen * 0.98, 0, zOff);
      barrelGroup.add(tip);
    }
    muzzleDist = size * 0.36 + bLen * 1.05;
  } else {
    // Sculpted naval artillery turret (ballistic autocannons, heavy plasma cannons, supercannon battery)
    const isPlasma = archetype === 'plasma_cannon';
    const isSuper = archetype === 'supercannon_battery';
    const housing = addBox(pivot, size * 1.56, size * 0.56, size * 1.24, -size * 0.08, size * 0.72, 0, mats.hull);
    housing.rotation.z = -0.04;
    addBox(pivot, size * 1.66, size * 0.26, size * 1.38, -size * 0.06, size * 0.54, 0, mats.turretMetal);
    addBox(pivot, size * 1.12, size * 0.14, size * 1.04, -size * 0.14, size * 1.02, 0, mats.hullDark);
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.22, size * 0.24, size * 0.12, 8), mats.turretMetal);
    hatch.position.set(-size * 0.42, size * 1.11, -size * 0.22);
    pivot.add(hatch);
    addBox(pivot, size * 0.62, size * 0.48, size * 1.06, -size * 0.92, size * 0.70, 0, mats.hullDark);
    addBox(pivot, size * 0.08, size * 0.12, size * 0.66, -size * 1.24, size * 0.72, 0, isPlasma || isSuper ? accentMat : mats.trim);
    // Optical rangefinder ears (or ammo drum boxes on ballistic turrets)
    for (const s of [-1, 1]) {
      addBox(pivot, size * 0.36, size * 0.26, size * 0.36, -size * 0.12, size * 0.86, s * size * 0.76, mats.turretMetal);
      if (archetype === 'ballistic_autocannon') {
        addBox(pivot, size * 0.54, size * 0.38, size * 0.26, -size * 0.10, size * 0.66, s * size * 0.82, mats.trim);
      } else {
        addBox(pivot, size * 0.10, size * 0.14, size * 0.20, size * 0.06, size * 0.86, s * size * 0.80, mats.cockpit);
      }
    }
    addBox(pivot, size * 0.40, size * 0.48, size * 0.98, size * 0.66, size * 0.70, 0, mats.turretMetal);
    addBox(pivot, size * 0.18, size * 0.36, size * 0.84, size * 0.78, size * 0.70, 0, mats.deck);

    barrelGroup.position.set(size * 0.48, size * 0.72, 0);
    barrelGroup.rotation.z = 0.08;
    const bLen = size * (isSuper ? 3.2 : isPlasma ? 2.25 : 2.38);

    const addNavalBarrel = (zOff: number, radMul: number, lenMul: number) => {
      const bl = bLen * lenMul;
      const baseR = size * 0.20 * radMul;
      const tipR = size * 0.125 * radMul;
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(baseR * 1.28, baseR * 1.38, bl * 0.32, 10),
        mats.turretMetal
      );
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.set(bl * 0.20, 0, zOff);
      barrelGroup.add(sleeve);

      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(tipR, baseR, bl, 10),
        mats.hullDark
      );
      tube.rotation.z = Math.PI / 2;
      tube.position.set(bl * 0.50, 0, zOff);
      barrelGroup.add(tube);

      if (isPlasma || isSuper) {
        // Luminous plasma containment strip/coils along barrel
        const glowCoil = new THREE.Mesh(
          new THREE.CylinderGeometry(baseR * 0.96, baseR * 1.02, bl * 0.48, 8),
          accentMat
        );
        glowCoil.rotation.z = Math.PI / 2;
        glowCoil.position.set(bl * 0.56, 0, zOff);
        barrelGroup.add(glowCoil);
      } else {
        const evac = new THREE.Mesh(
          new THREE.CylinderGeometry(baseR * 0.96, baseR * 1.04, bl * 0.16, 10),
          mats.hull
        );
        evac.rotation.z = Math.PI / 2;
        evac.position.set(bl * 0.62, 0, zOff);
        barrelGroup.add(evac);
      }

      const muzzle = new THREE.Mesh(
        new THREE.CylinderGeometry(tipR * 1.48, tipR * 1.24, size * 0.24 * radMul, 10),
        isPlasma || isSuper ? accentMat : mats.trim
      );
      muzzle.rotation.z = Math.PI / 2;
      muzzle.position.set(bl * 0.98, 0, zOff);
      barrelGroup.add(muzzle);

      const bore = new THREE.Mesh(
        new THREE.CylinderGeometry(tipR * 0.72, tipR * 0.72, size * 0.08 * radMul, 8),
        mats.deck
      );
      bore.rotation.z = Math.PI / 2;
      bore.position.set(bl * 1.02, 0, zOff);
      barrelGroup.add(bore);
    };

    if (twin || isPlasma) {
      addNavalBarrel(-size * 0.28, 0.92, 1.0);
      addNavalBarrel(size * 0.28, 0.92, 1.0);
    } else {
      addNavalBarrel(0, 1.22, 1.12);
    }
    muzzleDist = size * 0.48 + bLen * 1.05;
  }

  pivot.add(barrelGroup);
  return { pivot, barrelGroup, muzzleDist, archetype };
}

// =========================================================================
// INDIVIDUAL HERO & ROLE SILHOUETTE BUILDERS
// =========================================================================

function buildMarsDestroyer(body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Primary angular wedge hull
  const main = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [62, 0],
        [52, 8],
        [16, 21],
        [-30, 26],
        [-54, 21],
        [-60, 12],
        [-60, 0],
      ],
      9.5,
      1.8,
      1.6
    ),
    mats.hull
  );
  body.add(main);

  // Split crimson armor prow plates + gold trim spine
  const prowL = new THREE.Mesh(
    makeExtrudedPolyXZ([[58, 3], [22, 16], [8, 12], [44, 2]], 2.2, 0.5),
    mats.accent
  );
  prowL.position.y = 5.4;
  body.add(prowL);
  const prowR = new THREE.Mesh(
    makeExtrudedPolyXZ([[58, -3], [44, -2], [8, -12], [22, -16]], 2.2, 0.5),
    mats.accent
  );
  prowR.position.y = 5.4;
  body.add(prowR);

  // Dorsal spine armor ridge + split gold bevel strips framing central crest
  addBox(body, 90, 3.2, 10, -4, 6.4, 0, mats.hullDark);
  addBox(body, 28, 0.9, 2.2, 26, 8.15, 0, mats.trim);
  addBox(body, 22, 0.9, 2.2, -26, 8.15, 0, mats.trim);

  // Heavy flanking plasma sponsons (secondary read)
  for (const s of [-1, 1]) {
    const sponson = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [20, s * 17],
          [-26, s * 22],
          [-38, s * 28],
          [-4, s * 29],
          [22, s * 23],
        ],
        6.2,
        0.9
      ),
      mats.hullDark
    );
    sponson.position.y = 0.6;
    body.add(sponson);
    addBox(body, 28, 1.2, 2.0, -4, 4.2, s * 24, mats.accent);
    // Ventral/side recessed modular hangar slit + armored framing
    addBox(body, 20, 2.4, 2.2, -14, -1.6, s * 26.5, mats.deck);
    addBox(body, 16, 0.5, 0.7, -14, -1.6, s * 27.6, mats.energyAccent);
    // Aft dorsal radiator fins
    addRadiatorFin(body, -44, 4.2, s * 15, 16, 5.2, mats);
  }

  // Armored ventral keel & forward sensor chin dome
  addVentralKeel(body, 74, 5.4, 15, -6, -4.4, mats);
  const chinDome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), mats.hullDark);
  chinDome.scale.set(1.8, 0.6, 1.0);
  chinDome.position.set(34, -4.8, 0);
  body.add(chinDome);

  // Broadside secondary naval gun casemates
  addBroadsideCasemates(body, -2, 26, 2.2, 20.5, 4, 1.05, mats);

  // Armored prow ram ridge & forward cheek fire-control blisters
  addBox(body, 14, 4.2, 5.2, 56, 0.5, 0, mats.hullDark);
  addBox(body, 10, 1.0, 2.0, 56, 5.8, 0, mats.trim);
  for (const s of [-1, 1]) {
    addBox(body, 12, 2.4, 3.4, 38, 3.2, s * 13.5, mats.turretMetal);
    addBox(body, 3.2, 0.9, 1.4, 44.2, 3.4, s * 13.5, mats.energyAccent);
    // Stern armored intake cowls above thruster bank
    addBox(body, 14, 2.2, 5.4, -52, 4.8, s * 10.5, mats.hullDark);
  }

  // Dual armored bridge citadel
  addBridgeTower(body, -30, 6.5, 0, 22, 17, 13.5, mats);
  // Broadside lit porthole windows
  addWindowStrip(body, 18, 2.6, 16, 22, 4, mats, 0.65);
  addWindowStrip(body, 18, 2.6, -16, 22, 4, mats, 0.65);

  // Crisp unobstructed Thanaric Destroyer decals (exact flat armor elevations!)
  // Main hull top = 6.35; crimson prow plates top = 6.90; dorsal spine top = 8.00
  const ddCrest = getShipRoleEmblemTexture('destroyer', 'thanaric');
  const thanEmblem = getFactionDecalTexture('thanaric', 'emblem');
  const thanChev = getHullMarkingStripTexture('chevron', 'thanaric');
  const thanWarn = getHullMarkingStripTexture('reactor_warn', 'thanaric');
  const marsId = getHullNumberTexture('DD-01', 'thanaric', 'MARS');
  addDecalPlate(body, ddCrest, 8.8, 8.8, -2, 8.08, 0);
  addDecalPlate(body, thanChev, 28, 3.6, -14, 6.44, 17.0);
  addDecalPlate(body, thanChev, 28, 3.6, -14, 6.44, -17.0);
  addDecalPlate(body, marsId, 9.8, 4.9, 23, 6.98, 9.3);
  addDecalPlate(body, marsId, 9.8, 4.9, 23, 6.98, -9.3);
  for (const s of [-1, 1]) {
    addDecalPlate(body, thanEmblem, 6.8, 6.8, -46, 6.44, s * 17.0);
    addSideDecalPlate(body, thanWarn, 18, 1.5, -14, 0.2, s * 27.7, s as 1 | -1);
    addSideDecalPlate(body, marsId, 11.5, 5.2, 16, 1.6, s * 21.8, s as 1 | -1);
  }

  // 4 shrouded heavy Imperial engines
  addEngineNozzle(body, -60, 0.8, -13, 4.2, 8.5, mats, glows);
  addEngineNozzle(body, -60, 0.8, -5.2, 4.8, 9.5, mats, glows);
  addEngineNozzle(body, -60, 0.8, 5.2, 4.8, 9.5, mats, glows);
  addEngineNozzle(body, -60, 0.8, 13, 4.2, 8.5, mats, glows);
}

function buildImperatorDreadnought(body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Twin-forked colossal siege hull flanking central Supercannon trench
  for (const s of [-1, 1]) {
    const fork = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [85, s * 5.2],
          [82, s * 13.5],
          [24, s * 27],
          [-48, s * 36],
          [-78, s * 30],
          [-84, s * 16],
          [-82, s * 4.5],
        ],
        13.5,
        1.8
      ),
      mats.hull
    );
    body.add(fork);

    // Massive crimson dreadnought armor plates & gold edging
    const plate = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [72, s * 7.8],
          [16, s * 22],
          [-34, s * 28],
          [-48, s * 14],
          [14, s * 9.5],
        ],
        3.0,
        0.7
      ),
      mats.accent
    );
    plate.position.y = 7.4;
    body.add(plate);
    addBox(body, 66, 1.2, 2.2, 34, 9.1, s * 13.5, mats.trim);
    addWindowStrip(body, 14, 4.0, s * 24, 34, 5, mats, 0.9);
  }

  // Spine chassis tying aft engine block together
  addBox(body, 108, 11.5, 18, -32, -0.5, 0, mats.hullDark);

  // COLOSSAL Supercannon recessed accelerator barrel & glowing plasma coils
  addBox(body, 102, 5.2, 7.6, 30, 1.0, 0, mats.hullDark);
  for (let i = 0; i < 6; i++) {
    const cx = -2 + i * 14.5;
    addBox(body, 3.2, 6.2, 10.6, cx, 1.6, 0, mats.energyAccent);
  }
  // Supercannon firing muzzle core
  const muzzleCore = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 14, 12), mats.energyAccent);
  muzzleCore.rotation.z = Math.PI / 2;
  muzzleCore.position.set(78, 1.2, 0);
  body.add(muzzleCore);
  glows.push(muzzleCore);

  // Heavy side armored bastions + broadside gun decks + dorsal armor arches
  for (const s of [-1, 1]) {
    addBox(body, 40, 8.2, 9.5, -18, 4.8, s * 30, mats.hullDark);
    addBox(body, 18, 2.2, 1.6, -18, 9.2, s * 30, mats.trim);
    addRadiatorFin(body, -58, 5.8, s * 22, 22, 7.2, mats);
    // Side keel armor buttress beneath each twin fork
    addBox(body, 96, 5.2, 14, -8, -8.5, s * 16, mats.hullDark);
    // Prow reinforced ramming blade
    addBox(body, 14, 7.0, 4.2, 86, -0.5, s * 9.5, mats.turretMetal);
  }
  addBroadsideCasemates(body, -34, 48, 2.0, 31, 6, 1.25, mats);
  // Structural cross-arches spanning the Supercannon accelerator trench + armored muzzle shroud collar
  for (let i = 0; i < 3; i++) {
    addBox(body, 5.5, 2.4, 21, 6 + i * 24, 6.2, 0, mats.hullDark);
  }
  addBox(body, 11, 8.6, 17.5, 81, 1.2, 0, mats.turretMetal);
  addBox(body, 8, 5.6, 11.5, 84, 1.2, 0, mats.deck);
  for (const s of [-1, 1]) {
    addBox(body, 22, 3.4, 8.5, -70, 7.6, s * 18, mats.hullDark);
  }

  // Triple-tier Imperial Cathedral Bridge + twin secondary sensor masts
  addBridgeTower(body, -46, 6.5, 0, 34, 24, 20, mats);
  addRadarDish(body, -16, 9.2, 18, 1.15, mats);
  addRadarDish(body, -16, 9.2, -18, 1.15, mats);

  // Crisp Dreadnought decals: crossed-cannon crests, "BB-01 / IMPERATOR" IDs, kill-hash pennants & trench vents
  // Main fork top = 8.55; crimson plate top = 9.46
  const impCrest = getShipRoleEmblemTexture('dreadnought', 'thanaric');
  const impEmblem = getFactionDecalTexture('thanaric', 'emblem');
  const impPennant = getHullMarkingStripTexture('pennant', 'thanaric');
  const impWarn = getHullMarkingStripTexture('reactor_warn', 'thanaric');
  const impId = getHullNumberTexture('BB-01', 'thanaric', 'IMPERATOR');
  for (const s of [-1, 1]) {
    addDecalPlate(body, impCrest, 15.0, 15.0, 14, 9.54, s * 17.0);
    addDecalPlate(body, impId, 13.5, 6.8, 50, 9.54, s * 11.2);
    addDecalPlate(body, impPennant, 34, 4.8, -32, 9.54, s * 22.5);
    addDecalPlate(body, impWarn, 72, 2.5, 34, 8.64, s * 6.9);
    addDecalPlate(body, impEmblem, 10.5, 10.5, -62, 8.64, s * 24.5);
    addSideDecalPlate(body, impId, 18, 6.5, 30, 1.8, s * 26.8, s as 1 | -1);
  }

  // 6 heavy thruster bells
  for (const z of [-24, -14, -5.5, 5.5, 14, 24]) {
    addEngineNozzle(body, -83, 0.5, z, Math.abs(z) < 10 ? 5.8 : 4.6, 11, mats, glows);
  }
}

function buildAlphaCarrier(body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Twin modular catamaran armored hulls around long OPEN flight deck
  for (const s of [-1, 1]) {
    const hull = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [72, s * 10],
          [56, s * 22],
          [16, s * 35],
          [-56, s * 35],
          [-72, s * 24],
          [-72, s * 11],
        ],
        10.0,
        1.5
      ),
      mats.hull
    );
    body.add(hull);

    // Dark graphite wing ribs & reactor side pods
    addBox(body, 74, 3.6, 8.5, -6, 6.2, s * 24, mats.hullDark);
    addBox(body, 36, 4.5, 6.5, -24, 1.8, s * 35.5, mats.accent);
    addBox(body, 28, 1.2, 1.6, 22, 6.5, s * 16.5, mats.energyAccent);
  }

  // Long recessed OPEN illuminated central flight deck runway + numbered catapult runway markings!
  addBox(body, 134, 2.4, 23, -2, -2.2, 0, mats.deck);
  addDecalPlate(body, getCarrierRunwayTexture('vanati', '01'), 128, 21.5, -2, -0.92, 0, 0, true);
  // Subtle recessed edge runway guidance strips
  for (let i = 0; i < 6; i++) {
    const rx = -46 + i * 20;
    addBox(body, 5.5, 0.35, 0.7, rx, -0.75, -10.8, mats.energyAccent);
    addBox(body, 5.5, 0.35, 0.7, rx, -0.75, 10.8, mats.energyAccent);
  }
  // Forward catapult bow light stanchions + port deck aircraft elevator hatch
  for (const s of [-1, 1]) {
    addBox(body, 4.2, 2.4, 2.8, 62, 0.6, s * 10.6, mats.turretMetal);
    addBox(body, 1.2, 0.9, 1.6, 64.2, 1.1, s * 10.6, mats.energyAccent);
  }
  // Port deck aircraft elevator hatch flush on forward port pod
  addBox(body, 11.5, 0.35, 6.4, 22, 8.18, -24, mats.deck);
  addBox(body, 12.6, 0.2, 7.4, 22, 8.08, -24, mats.trim);
  // Aft hangar gantry arch + jet blast deflector + overhead crane truss spanning over runway
  addBox(body, 18, 9.5, 29, -56, 4.8, 0, mats.hullDark);
  addBox(body, 20, 1.5, 31, -56, 9.6, 0, mats.hull);
  addBox(body, 4.5, 1.1, 22, -46.8, 7.6, 0, mats.energyAccent);
  const aftBlast = addBox(body, 1.8, 2.8, 20, -34, 0.1, 0, mats.turretMetal);
  aftBlast.rotation.z = -0.36;
  addDecalPlate(body, getHullMarkingStripTexture('reactor_warn', 'vanati'), 3.8, 24, -47.6, 10.42, 0, Math.PI / 2);
  addBox(body, 6.5, 1.6, 32, 12, 8.2, 0, mats.turretMetal);
  for (const s of [-1, 1] as const) {
    addBox(body, 5.4, 3.6, 3.0, 12, 6.2, s * 14.5, mats.hullDark);
  }
  // Heavy underside cross-bracing keel trusses connecting twin hulls
  for (const kx of [-44, -12, 20, 44]) {
    addBox(body, 8.5, 3.8, 34, kx, -5.2, 0, mats.hullDark);
  }
  addBroadsideCasemates(body, -30, 30, 1.5, 35.8, 4, 1.0, mats);

  // Offset Vanati command island tower (starboard side, real carrier silhouette!)
  addBridgeTower(body, -14, 7.6, 24, 26, 12, 15, mats);
  addRadarDish(body, 24, 7.4, -24, 1.05, mats);
  addWindowStrip(body, 28, 2.8, -32, 24, 4, mats, 0.65);
  addWindowStrip(body, 28, 2.8, 32, 24, 4, mats, 0.65);

  // Crisp Alpha Carrier decals: Carrier wing crest, Vanati emblem, forward chevrons & centered "CV-01 / ALPHA"
  // Twin hull top = 6.50; dark graphite side pods (x=-43..+31, z=±24) top = 8.00
  const cvCrest = getShipRoleEmblemTexture('carrier', 'vanati');
  const vanEmblem = getFactionDecalTexture('vanati', 'emblem');
  const vanChev = getHullMarkingStripTexture('chevron', 'vanati');
  const cvId = getHullNumberTexture('CV-01', 'vanati', 'ALPHA');
  for (const s of [-1, 1]) {
    addDecalPlate(body, cvCrest, 13.0, 13.0, 42, 6.58, s * 18.5);
    addDecalPlate(body, vanEmblem, 10.5, 10.5, -56, 6.58, s * 22.0);
    addDecalPlate(body, cvId, 13.5, 6.8, -30, 8.08, s * 24.0);
    addDecalPlate(body, vanChev, 18, 3.8, 2, 8.08, s * 24.0);
    addSideDecalPlate(body, cvId, 15.5, 4.0, -24, 1.8, s * 38.82, s as 1 | -1);
  }

  // Modular engine banks on twin sterns
  addEngineNozzle(body, -73, 0, -24, 4.6, 9, mats, glows);
  addEngineNozzle(body, -73, 0, -16, 4.2, 8.5, mats, glows);
  addEngineNozzle(body, -73, 0, 16, 4.2, 8.5, mats, glows);
  addEngineNozzle(body, -73, 0, 24, 4.6, 9, mats, glows);
}

/** Sleek curved Vanati Republic holo-dome command bridge matching Republic Command Vessel. */
function addVanatiDomeBridge(
  parent: THREE.Object3D,
  x: number,
  yBase: number,
  z: number,
  scale: number,
  mats: FactionMaterialPack,
  glows: THREE.Mesh[],
): void {
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6 * scale, 5.9 * scale, 2.0 * scale, 16),
    mats.hullDark,
  );
  plinth.position.set(x, yBase + 1.0 * scale, z);
  parent.add(plinth);
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(5.1 * scale, 5.1 * scale, 0.5 * scale, 16),
    mats.trim,
  );
  collar.position.set(x, yBase + 1.9 * scale, z);
  parent.add(collar);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.6 * scale, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.cockpit,
  );
  dome.position.set(x, yBase + 2.05 * scale, z);
  parent.add(dome);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(5.7 * scale, 0.34 * scale, 10, 28),
    mats.energyAccent,
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, yBase + 2.2 * scale, z);
  parent.add(ring);
  glows.push(ring);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.36 * scale, 5.8 * scale, 8),
    mats.trim,
  );
  mast.position.set(x, yBase + 5.7 * scale, z);
  parent.add(mast);
  addBox(parent, 1.1 * scale, 0.65 * scale, 4.2 * scale, x + 4.5 * scale, yBase + 1.05 * scale, z, mats.windowGlow);
}

function buildWaspCorvette(body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Sleek armored Vanati assault gunship corvette: beveled carapace, shrouded cheek cannons, intake cowls & dorsal radar
  const hull = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [19.2, 3.6],
        [15.4, 9.4],
        [3.6, 11.8],
        [-11.8, 11.2],
        [-16.2, 7.6],
        [-16.2, 0],
      ],
      4.8,
      0.85,
      0.72
    ),
    mats.hull
  );
  body.add(hull);
  addVentralKeel(body, 22, 1.8, 10.5, -1.5, -2.4, mats);
  // Sculpted upper beveled armor carapace + framed bridge canopy
  const carapace = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [14.2, 2.2],
        [10.2, 6.2],
        [-7.5, 6.6],
        [-11.2, 4.4],
        [-11.2, 0],
      ],
      1.8,
      0.42,
      0.32
    ),
    mats.hullDark
  );
  carapace.position.y = 3.1;
  body.add(carapace);
  addBox(body, 14.4, 0.65, 8.8, 4.2, 4.25, 0, mats.accent);
  addBox(body, 9.8, 0.4, 1.1, 3.2, 4.65, 0, mats.trim);
  addBox(body, 4.8, 1.25, 5.8, 11.8, 3.35, 0, mats.cockpit);
  addBox(body, 1.8, 0.65, 6.8, 19.2, 0.4, 0, mats.trim);
  addRadarDish(body, -7.8, 4.35, 0, 0.58, mats);
  addWindowStrip(body, 2.0, 1.1, 11.8, 16, 4, mats, 0.5);
  addWindowStrip(body, 2.0, 1.1, -11.8, 16, 4, mats, 0.5);

  for (const s of [-1, 1] as const) {
    // Shrouded flank gun sponsons with trim rail & armored barrel collar
    addBox(body, 17.5, 3.4, 4.8, 0.8, 0.25, s * 11.6, mats.hullDark);
    addBox(body, 12.2, 0.55, 1.35, 2.8, 2.15, s * 11.6, mats.energyAccent);
    addBox(body, 14.5, 0.45, 0.85, -0.5, 1.75, s * 13.8, mats.trim);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 2.4, 8), mats.hullDark);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(10.0, 0.25, s * 11.2);
    body.add(collar);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 9.6, 8), mats.turretMetal);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(13.6, 0.25, s * 11.2);
    body.add(barrel);
    // Aft intake cowl & canted dorsal fin
    addBox(body, 7.6, 3.6, 4.8, -13.0, 0.35, s * 7.8, mats.hullDark);
    const fin = addBox(body, 6.4, 2.8, 0.65, -10.8, 3.6, s * 7.8, mats.hull);
    fin.rotation.x = s * 0.28;
    addEngineNozzle(body, -16.8, 0.1, s * 5.8, 2.3, 4.8, mats, glows);
  }
  addEngineNozzle(body, -16.5, 0.1, 0, 2.0, 4.4, mats, glows);
}

function buildPiercerFighter(body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Sharp Thanaric multi-part swept-arrowhead superiority fighter: chine nose, armor dorsal ridge, wing gun pods & twin tails
  const fuse = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [14.6, 0],
        [7.6, 2.0],
        [-2.4, 3.6],
        [-10.2, 3.3],
        [-11.8, 1.7],
        [-11.8, 0],
      ],
      2.3,
      0.34,
      0.30
    ),
    mats.hull
  );
  body.add(fuse);
  // Raised dorsal spine ridge & gilded nose pitot trim
  addBox(body, 13.0, 0.85, 1.5, -1.6, 1.5, 0, mats.hullDark);
  addBox(body, 5.4, 0.35, 0.72, 9.2, 1.18, 0, mats.trim);
  addBox(body, 4.8, 0.32, 0.9, -5.8, 1.98, 0, mats.accent);
  // Framed swept cockpit canopy
  addBox(body, 5.8, 0.65, 2.4, 1.2, 1.28, 0, mats.hullDark);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.15, 1.85), mats.cockpit);
  canopy.position.set(1.5, 1.62, 0);
  body.add(canopy);
  // Forward chin sensor blister
  addBox(body, 2.2, 0.55, 1.0, 7.2, -1.1, 0, mats.energyAccent);

  for (const s of [-1, 1] as const) {
    // Inner dark armored wing root + crisp crimson outer clipped delta wing
    const wingBase = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [4.8, s * 2.1],
          [-2.8, s * 6.8],
          [-9.4, s * 6.6],
          [-9.6, s * 2.3],
        ],
        0.95,
        0.18
      ),
      mats.hullDark
    );
    wingBase.position.y = -0.08;
    body.add(wingBase);

    const wing = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [2.4, s * 3.8],
          [-4.2, s * 11.4],
          [-9.0, s * 10.6],
          [-9.2, s * 3.8],
        ],
        0.68,
        0.16
      ),
      mats.accent
    );
    wing.position.y = -0.05;
    body.add(wing);

    // Wing leading-edge trim rail & shoulder cannon pod
    addBox(body, 4.8, 0.36, 0.68, -4.4, 0.48, s * 9.8, mats.trim);
    addBox(body, 4.2, 0.68, 1.35, -0.8, 0.48, s * 5.2, mats.hullDark);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 9.6, 6), mats.turretMetal);
    cannon.rotation.z = Math.PI / 2;
    cannon.position.set(0.6, 0.05, s * 5.2);
    body.add(cannon);
    // Intake cowl & outward-canted dorsal tail fin with crimson tip
    addBox(body, 4.6, 1.2, 1.4, -4.8, 0.25, s * 3.5, mats.hullDark);
    const fin = addBox(body, 5.4, 2.9, 0.42, -8.2, 1.55, s * 3.0, mats.hullDark);
    fin.rotation.x = s * -0.44;
    const finTip = addBox(body, 3.8, 0.48, 0.46, -8.6, 2.75, s * 3.6, mats.accent);
    finTip.rotation.x = s * -0.44;
    addEngineNozzle(body, -11.8, 0, s * 1.9, 1.18, 2.9, mats, glows);
  }
}

function buildLynxFighter(body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Sleek forward-swept twin-fin Vanati superiority fighter with layered armor wings & framed canopy
  const fuse = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [13.4, 0],
        [6.2, 1.85],
        [-6.8, 2.45],
        [-10.8, 1.35],
        [-10.8, 0],
      ],
      2.1,
      0.32,
      0.30
    ),
    mats.hull
  );
  body.add(fuse);
  addBox(body, 9.2, 0.8, 1.45, -2.0, 1.25, 0, mats.hullDark);
  addBox(body, 4.2, 0.34, 0.65, 8.0, 1.05, 0, mats.trim);
  // Framed canopy
  addBox(body, 5.4, 0.62, 2.1, 1.8, 1.18, 0, mats.hullDark);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 1.65), mats.cockpit);
  canopy.position.set(2.0, 1.52, 0);
  body.add(canopy);

  for (const s of [-1, 1] as const) {
    // Forward-swept gull blade wing with graphite root strake & cyan plasma rail
    const wing = new THREE.Mesh(
      makeExtrudedPolyXZ([[2.2, s * 10.6], [-2.2, s * 10.8], [-7.2, s * 2.1], [-1.2, s * 1.9]], 0.72, 0.18),
      mats.hull
    );
    body.add(wing);
    const root = new THREE.Mesh(
      makeExtrudedPolyXZ([[-0.4, s * 5.2], [-4.4, s * 5.2], [-7.0, s * 2.2], [-1.6, s * 2.1]], 0.92, 0.16),
      mats.hullDark
    );
    body.add(root);
    addBox(body, 6.4, 0.36, 0.58, -0.8, 0.56, s * 6.2, mats.energyAccent);
    // Wingtip laser cannon pod
    addBox(body, 4.2, 0.85, 1.05, 0.2, 0.12, s * 10.4, mats.hullDark);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 7.0, 6), mats.turretMetal);
    cannon.rotation.z = Math.PI / 2;
    cannon.position.set(3.2, 0.12, s * 10.4);
    body.add(cannon);
    // Forward canard blade & outward-canted twin vertical tails
    const canard = new THREE.Mesh(
      makeExtrudedPolyXZ([[8.2, s * 1.3], [5.8, s * 3.8], [4.0, s * 3.6], [5.2, s * 1.5]], 0.42, 0.1),
      mats.accent
    );
    body.add(canard);
    const fin = addBox(body, 5.0, 3.1, 0.44, -8.2, 1.6, s * 2.6, mats.hullDark);
    fin.rotation.x = s * 0.40;
    addBox(body, 2.8, 0.42, 0.46, -8.6, 2.9, s * 3.1, mats.energyAccent);
    addEngineNozzle(body, -10.8, 0, s * 1.75, 1.12, 2.9, mats, glows);
  }
}

// --- DEDICATED SMALL WARSHIP BUILDERS (Bulky Corvettes & Frigates) ---

function buildSentinelCorvette(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Detailed armored Thanaric flak escort: layered crimson carapace, gold bow ram, shielded flak sponsons & dual masts
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const hull = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl, hw * 0.28],
        [hl * 0.65, hw * 0.74],
        [hl * 0.10, hw * 0.96],
        [-hl * 0.76, hw * 0.92],
        [-hl, hw * 0.62],
        [-hl, 0],
      ],
      4.6,
      0.72,
      0.62
    ),
    mats.hull
  );
  body.add(hull);
  addVentralKeel(body, unit.length * 0.68, 2.0, hw * 0.86, -hl * 0.05, -2.2, mats);
  // Stepped armored center citadel deck with crimson plate, gold trim & radar dome
  addBox(body, unit.length * 0.58, 2.0, hw * 0.74, -hl * 0.14, 3.3, 0, mats.hullDark);
  addBox(body, unit.length * 0.36, 0.9, hw * 0.52, -hl * 0.20, 4.45, 0, mats.accent);
  addBox(body, unit.length * 0.48, 0.5, hw * 0.12, hl * 0.22, 3.1, 0, mats.trim);
  addRadarDish(body, -hl * 0.28, 4.9, 0, 0.72, mats);
  addAntenna(body, -hl * 0.52, 4.3, 0, 5.2, mats);
  addBox(body, 4.0, 1.4, hw * 0.58, hl * 0.82, 1.1, 0, mats.trim);
  addBox(body, 6.2, 2.4, hw * 0.44, hl * 0.64, 0.5, 0, mats.hullDark);

  for (const s of [-1, 1] as const) {
    // Shielded heavy flank flak sponsons + gold edge trim + twin barrels
    addBox(body, unit.length * 0.68, 3.6, hw * 0.40, -hl * 0.04, 0.4, s * hw * 0.80, mats.hullDark);
    addBox(body, unit.length * 0.52, 0.68, hw * 0.24, hl * 0.02, 2.48, s * hw * 0.78, mats.accent);
    addBox(body, unit.length * 0.46, 0.45, 0.75, -hl * 0.02, 1.85, s * hw * 1.0, mats.trim);
    addWindowStrip(body, -hl * 0.06, 0.8, s * hw * 1.0, unit.length * 0.38, 5, mats, 0.52);
    for (const bx of [-0.65, 0.65]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 7.2, 6), mats.turretMetal);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(hl * 0.58, 0.6, s * hw * 0.76 + bx);
      body.add(barrel);
    }
    addRadiatorFin(body, -hl * 0.56, 3.2, s * hw * 0.54, unit.length * 0.20, 2.8, mats);
    addEngineNozzle(body, -hl, 0.1, s * hw * 0.44, 1.7, 4.4, mats, glows);
  }
  addEngineNozzle(body, -hl, 0.1, 0, 2.05, 4.8, mats, glows);
}

function buildStalkerCorvette(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Sharp faceted Thanaric stealth recon prowler: layered dark & slate armor panels, crimson dorsal stripe, optics & ECM fins
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const hull = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl, 0],
        [hl * 0.58, hw * 0.32],
        [-hl * 0.18, hw * 0.86],
        [-hl * 0.76, hw * 0.94],
        [-hl, hw * 0.44],
        [-hl, 0],
      ],
      3.8,
      0.62,
      0.52
    ),
    mats.hullDark
  );
  body.add(hull);
  addVentralKeel(body, unit.length * 0.62, 1.6, hw * 0.68, -hl * 0.08, -2.0, mats);
  // Crisp stepped upper armor deck & crimson sensor spine
  const deck = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl * 0.72, 0],
        [hl * 0.28, hw * 0.36],
        [-hl * 0.62, hw * 0.44],
        [-hl * 0.82, hw * 0.24],
        [-hl * 0.82, 0],
      ],
      1.1,
      0.26,
      0.22
    ),
    mats.hull
  );
  deck.position.y = 2.15;
  body.add(deck);
  addBox(body, unit.length * 0.48, 1.1, hw * 0.34, -hl * 0.08, 2.95, 0, mats.accent);
  addBox(body, 4.6, 0.95, 2.3, hl * 0.26, 2.75, 0, mats.cockpit);
  addAntenna(body, -hl * 0.38, 3.2, 0, 7.6, mats);
  addRadarDish(body, -hl * 0.14, 3.55, 0, 0.54, mats);

  for (const s of [-1, 1] as const) {
    addBox(body, unit.length * 0.38, 0.95, hw * 0.28, hl * 0.14, 1.25, s * hw * 0.52, mats.hull);
    const optic = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), mats.energyAccent);
    optic.position.set(hl * 0.56, 0.5, s * hw * 0.36);
    body.add(optic);
    glows.push(optic);
    // Swept angled ECM tail fin & gold leading trim
    addBox(body, unit.length * 0.36, 0.42, 0.82, -hl * 0.42, 2.25, s * hw * 0.62, mats.trim);
    const fin = addBox(body, unit.length * 0.26, 2.4, 0.5, -hl * 0.72, 2.4, s * hw * 0.74, mats.hullDark);
    fin.rotation.x = s * 0.42;
    addBox(body, unit.length * 0.18, 0.35, 0.54, -hl * 0.72, 3.35, s * hw * 0.84, mats.accent);
    addWindowStrip(body, -hl * 0.24, 0.6, s * hw * 0.86, unit.length * 0.28, 4, mats, 0.45);
    addEngineNozzle(body, -hl, 0, s * hw * 0.24, 1.5, 4.2, mats, glows);
  }
}

function buildLancerFrigate(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Heavy Thanaric assault frigate: beveled crimson prow armor, gold trim rails, ringed twin plasma cannons & casemates
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const main = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl, hw * 0.14],
        [hl * 0.68, hw * 0.54],
        [hl * 0.16, hw * 0.96],
        [-hl * 0.58, hw * 0.92],
        [-hl * 0.96, hw * 0.56],
        [-hl, 0],
      ],
      6.4,
      1.05,
      0.88
    ),
    mats.hull
  );
  body.add(main);
  addVentralKeel(body, unit.length * 0.72, 3.0, hw * 0.88, -hl * 0.06, -3.1, mats);
  // Crimson armored dorsal prow ridge + gold trim framing + ram beak
  addBox(body, unit.length * 0.64, 1.65, hw * 0.46, hl * 0.18, 4.15, 0, mats.accent);
  addBox(body, unit.length * 0.56, 0.48, 0.95, hl * 0.20, 5.05, 0, mats.trim);
  addBox(body, 5.6, 2.8, hw * 0.36, hl * 0.88, 0.6, 0, mats.hullDark);
  addBox(body, 2.6, 1.2, hw * 0.42, hl * 0.97, 1.2, 0, mats.trim);
  addRadarDish(body, hl * 0.04, 4.95, 0, 0.72, mats);

  for (const s of [-1, 1] as const) {
    const cheek = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [hl * 0.62, s * hw * 0.42],
          [hl * 0.34, s * hw * 1.02],
          [-hl * 0.44, s * hw * 1.00],
          [-hl * 0.62, s * hw * 0.48],
        ],
        4.6,
        0.72
      ),
      mats.hullDark
    );
    cheek.position.y = 0.2;
    body.add(cheek);
    addBox(body, unit.length * 0.40, 0.78, hw * 0.22, hl * 0.02, 2.85, s * hw * 0.74, mats.accent);
    addBox(body, unit.length * 0.36, 0.42, 0.82, -hl * 0.04, 2.5, s * hw * 0.98, mats.trim);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.84, unit.length * 0.40, 8), mats.turretMetal);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(hl * 0.58, 0.3, s * hw * 0.76);
    body.add(barrel);
    // Barrel cooling collars
    for (const cx of [hl * 0.46, hl * 0.72]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 1.6, 8), mats.hullDark);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(cx, 0.3, s * hw * 0.76);
      body.add(collar);
    }
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.6, 8), mats.energyAccent);
    tip.rotation.z = Math.PI / 2;
    tip.position.set(hl * 0.96, 0.3, s * hw * 0.76);
    body.add(tip);
    glows.push(tip);
    addWindowStrip(body, -hl * 0.14, 0.9, s * hw * 1.01, unit.length * 0.36, 6, mats, 0.58);
    addBroadsideCasemates(body, -hl * 0.42, hl * 0.14, 0.6, hw * 0.96, 2, 0.78, mats);
    addRadiatorFin(body, -hl * 0.56, 3.8, s * hw * 0.62, unit.length * 0.18, 3.8, mats);
    addEngineNozzle(body, -hl * 0.98, 0.2, s * hw * 0.34, 2.35, 5.6, mats, glows);
  }
  addEngineNozzle(body, -hl, 0.2, 0, 2.6, 6.0, mats, glows);
  addBridgeTower(body, -hl * 0.40, 4.0, 0, unit.length * 0.18, hw * 0.38, 6.2, mats);
}

function buildVindicatorFrigate(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Heavy Thanaric armored missile brick frigate: gilded ram prow, recessed coamed 2x4 VLS silo decks, aft bridge & radar
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const brick = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl, hw * 0.62],
        [hl * 0.80, hw * 0.96],
        [-hl * 0.84, hw * 0.98],
        [-hl, hw * 0.72],
        [-hl, 0],
      ],
      6.4,
      0.95,
      0.85
    ),
    mats.hull
  );
  body.add(brick);
  addVentralKeel(body, unit.length * 0.78, 2.8, hw * 1.12, 0, -3.1, mats);
  // Heavy blunt armored prow ram plate with gold trim rails & chin bumper
  addBox(body, 7.6, 5.6, hw * 1.32, hl * 0.86, 0.4, 0, mats.hullDark);
  addBox(body, 2.2, 1.4, hw * 1.42, hl * 0.98, 0.8, 0, mats.trim);
  addBox(body, unit.length * 0.74, 1.8, hw * 0.32, -hl * 0.04, 4.2, 0, mats.hullDark);
  addBox(body, unit.length * 0.66, 0.45, 0.95, hl * 0.02, 5.15, 0, mats.trim);
  addBridgeTower(body, -hl * 0.56, 4.6, 0, unit.length * 0.22, hw * 0.48, 5.8, mats);
  addRadarDish(body, -hl * 0.28, 5.2, 0, 0.78, mats);

  for (const s of [-1, 1] as const) {
    // Solid armored VLS silo bank with recessed rim coaming & crisp cell framing
    addBox(body, unit.length * 0.58, 1.6, hw * 0.60, hl * 0.08, 4.1, s * hw * 0.56, mats.hullDark);
    addBox(body, unit.length * 0.60, 0.55, hw * 0.62, hl * 0.08, 4.82, s * hw * 0.56, mats.accent);
    addBox(body, unit.length * 0.60, 0.42, 0.78, hl * 0.08, 5.05, s * hw * 0.86, mats.trim);
    for (let m = 0; m < 4; m++) {
      const mx = -hl * 0.14 + m * (unit.length * 0.13);
      for (const zOff of [-hw * 0.14, hw * 0.14]) {
        addBox(body, 2.8, 0.42, 2.5, mx, 5.02, s * hw * 0.56 + zOff, mats.hullDark);
        addBox(body, 2.1, 0.5, 1.8, mx, 5.18, s * hw * 0.56 + zOff, mats.energyAccent);
      }
    }
    addWindowStrip(body, -hl * 0.06, 0.8, s * hw * 0.99, unit.length * 0.52, 8, mats, 0.56);
    addBroadsideCasemates(body, -hl * 0.36, hl * 0.32, 0.6, hw * 0.95, 3, 0.76, mats);
    addRadiatorFin(body, -hl * 0.60, 3.8, s * hw * 0.68, unit.length * 0.18, 3.8, mats);
    addEngineNozzle(body, -hl, 0.2, s * hw * 0.48, 2.3, 5.4, mats, glows);
  }
  addEngineNozzle(body, -hl, 0.2, 0, 2.65, 5.8, mats, glows);
}

function buildHornetCorvette(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Chunky wide-shouldered Vanati triple-gatling corvette with sculpted armor carapace, intake fins & dorsal radar
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const hull = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl * 0.88, hw * 0.58],
        [hl * 0.48, hw * 0.98],
        [-hl * 0.74, hw * 0.88],
        [-hl, hw * 0.56],
        [-hl, 0],
      ],
      4.4,
      0.72,
      0.62
    ),
    mats.hull
  );
  body.add(hull);
  addVentralKeel(body, unit.length * 0.64, 1.8, hw * 0.78, -hl * 0.04, -2.2, mats);
  const carapace = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl * 0.52, hw * 0.26],
        [hl * 0.18, hw * 0.54],
        [-hl * 0.62, hw * 0.52],
        [-hl * 0.76, hw * 0.28],
        [-hl * 0.76, 0],
      ],
      1.7,
      0.34,
      0.28
    ),
    mats.hullDark
  );
  carapace.position.y = 2.95;
  body.add(carapace);
  addBox(body, unit.length * 0.34, 0.55, hw * 0.40, -hl * 0.18, 3.9, 0, mats.accent);
  addBox(body, 5.8, 1.35, 3.8, hl * 0.14, 3.5, 0, mats.cockpit);
  addRadarDish(body, -hl * 0.48, 3.9, 0, 0.55, mats);
  // Central triple rotary autocannon shroud & barrels
  addBox(body, 4.6, 2.2, 4.4, hl * 0.74, 0.25, 0, mats.hullDark);
  for (const bz of [-0.95, 0, 0.95]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 8.8, 6), mats.turretMetal);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(hl * 0.88, 0.25, bz);
    body.add(barrel);
  }
  for (const s of [-1, 1] as const) {
    addBox(body, unit.length * 0.76, 3.2, hw * 0.34, hl * 0.04, 0.3, s * hw * 0.76, mats.hullDark);
    addBox(body, unit.length * 0.52, 0.65, 1.4, hl * 0.12, 2.2, s * hw * 0.76, mats.energyAccent);
    addBox(body, unit.length * 0.42, 0.42, 0.72, -hl * 0.08, 1.6, s * hw * 0.96, mats.trim);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 8.0, 8), mats.turretMetal);
    cannon.rotation.z = Math.PI / 2;
    cannon.position.set(hl * 0.78, 0.3, s * hw * 0.76);
    body.add(cannon);
    const fin = addBox(body, unit.length * 0.28, 2.4, 0.52, -hl * 0.66, 3.2, s * hw * 0.62, mats.hull);
    fin.rotation.x = s * 0.30;
    addEngineNozzle(body, -hl, 0.1, s * hw * 0.42, 1.78, 4.4, mats, glows);
  }
  addEngineNozzle(body, -hl, 0.1, 0, 1.95, 4.6, mats, glows);
}

function buildGhostCorvette(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Sleek faceted Vanati stealth prism frigate with contrasting alabaster upper panels, cyan slits & ECM tail fins
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const prism = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl, hw * 0.10],
        [hl * 0.48, hw * 0.74],
        [-hl * 0.26, hw * 0.94],
        [-hl * 0.84, hw * 0.66],
        [-hl, hw * 0.36],
        [-hl, 0],
      ],
      4.4,
      0.78,
      0.66
    ),
    mats.hullDark
  );
  body.add(prism);
  addVentralKeel(body, unit.length * 0.68, 1.8, hw * 0.78, -hl * 0.04, -2.2, mats);
  // High-contrast sculpted alabaster stealth carapace so silhouette pops sharply
  const cap = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl * 0.76, hw * 0.08],
        [hl * 0.24, hw * 0.54],
        [-hl * 0.56, hw * 0.58],
        [-hl * 0.82, hw * 0.28],
        [-hl * 0.82, 0],
      ],
      1.6,
      0.42,
      0.34
    ),
    mats.hull
  );
  cap.position.y = 2.95;
  body.add(cap);
  addBox(body, unit.length * 0.44, 0.65, hw * 0.16, -hl * 0.08, 3.85, 0, mats.accent);
  addBox(body, unit.length * 0.20, 0.85, hw * 0.38, hl * 0.34, 3.65, 0, mats.cockpit);
  addRadarDish(body, -hl * 0.48, 3.9, 0, 0.58, mats);
  for (const s of [-1, 1] as const) {
    addBox(body, unit.length * 0.36, 0.48, 1.15, hl * 0.08, 3.05, s * hw * 0.54, mats.energyAccent);
    addBox(body, unit.length * 0.30, 0.42, 0.9, -hl * 0.36, 3.05, s * hw * 0.64, mats.trim);
    addWindowStrip(body, -hl * 0.06, 0.8, s * hw * 0.88, unit.length * 0.34, 5, mats, 0.48);
    // Outward-canted stealth tail stabilizer fins with flush leading-edge glow strip
    const tail = addBox(body, unit.length * 0.24, 2.8, 0.55, -hl * 0.68, 2.8, s * hw * 0.66, mats.hull);
    tail.rotation.x = s * 0.45;
    addBox(tail, unit.length * 0.16, 0.36, 0.62, 0, 1.28, 0, mats.energyAccent);
    addBox(body, 4.4, 2.2, 4.2, -hl * 0.94, 0.1, s * hw * 0.26, mats.hullDark);
    addEngineNozzle(body, -hl, 0.1, s * hw * 0.26, 1.4, 3.8, mats, glows);
  }
}

function buildMantisCorvette(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  // Refined Vanati split-jaw EMP ambush corvette: beveled jaw armor, glowing EMP coil ribs, swept flank winglets & sensor fin
  const hl = unit.length * 0.5;
  const hw = unit.width * 0.5;
  const hull = new THREE.Mesh(
    makeExtrudedSymHull(
      [
        [hl * 0.56, hw * 0.32],
        [hl * 0.32, hw * 0.86],
        [-hl * 0.56, hw * 0.94],
        [-hl, hw * 0.62],
        [-hl, 0],
      ],
      4.6,
      0.72,
      0.62
    ),
    mats.hullDark
  );
  body.add(hull);
  addVentralKeel(body, unit.length * 0.64, 1.8, hw * 0.76, -hl * 0.14, -2.2, mats);
  addBox(body, unit.length * 0.48, 1.65, hw * 0.64, -hl * 0.26, 3.05, 0, mats.hull);
  addBox(body, unit.length * 0.36, 0.55, hw * 0.22, -hl * 0.32, 3.95, 0, mats.accent);
  addBox(body, 4.8, 1.35, 3.4, -hl * 0.06, 3.65, 0, mats.cockpit);
  addRadarDish(body, -hl * 0.56, 3.9, 0, 0.56, mats);
  // Recessed glowing violet EMP capacitor core + dual coil arches
  const empCore = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 12), mats.empGlow);
  empCore.position.set(hl * 0.56, 0.9, 0);
  body.add(empCore);
  glows.push(empCore);
  for (const rx of [hl * 0.40, hl * 0.70]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.38, 8, 16), mats.trim);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(rx, 0.9, 0);
    body.add(coil);
  }
  for (const s of [-1, 1] as const) {
    const jaw = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [hl * 0.98, s * hw * 0.28],
          [hl * 0.90, s * hw * 0.68],
          [hl * 0.14, s * hw * 0.92],
          [-hl * 0.16, s * hw * 0.40],
        ],
        3.6,
        0.52
      ),
      mats.hull
    );
    jaw.position.y = 0.2;
    body.add(jaw);
    addBox(body, unit.length * 0.34, 0.65, 1.05, hl * 0.56, 2.35, s * hw * 0.52, mats.empGlow);
    addBox(body, unit.length * 0.30, 0.45, 0.72, hl * 0.48, 2.15, s * hw * 0.80, mats.trim);
    // Swept flank stabilizer blade & glowing intake strip
    addWindowStrip(body, -hl * 0.28, 0.7, s * hw * 0.94, unit.length * 0.32, 4, mats, 0.48);
    const fin = addBox(body, unit.length * 0.28, 2.6, 0.52, -hl * 0.64, 2.4, s * hw * 0.76, mats.hull);
    fin.rotation.x = s * 0.34;
    addEngineNozzle(body, -hl, 0.1, s * hw * 0.36, 1.88, 4.4, mats, glows);
  }
}

// =========================================================================
// ROLE-SPECIFIC SILHOUETTES FOR ALL REMAINING 29 UNITS + 2 DEFENSE STATIONS
// =========================================================================

function buildGenericUnitSilhouette(unit: UnitDef, body: THREE.Group, mats: FactionMaterialPack, glows: THREE.Mesh[]): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  const id = unit.id;

  // --- BASES & ORBITAL STATIONS ---
  if (id === 'thanaric_base') {
    // Monumental beveled octagonal Imperial Citadel Fortress with 4 fortified crimson bastion arms, gold trim, spires & dense window galleries
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(42, 52, 22, 8), mats.hullDark);
    basePlinth.position.y = -4;
    body.add(basePlinth);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(36, 44, 18, 8), mats.hull);
    core.position.y = 10;
    body.add(core);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(38, 38, 2.2, 8), mats.trim);
    collar.position.y = 18.5;
    body.add(collar);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(22, 32, 16, 8), mats.hullDark);
    upper.position.y = 26;
    body.add(upper);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(13, 30, 8), mats.accent);
    spire.position.y = 46;
    body.add(spire);
    const spireTip = new THREE.Mesh(new THREE.OctahedronGeometry(4.5, 0), mats.energyAccent);
    spireTip.position.y = 62;
    body.add(spireTip);
    glows.push(spireTip);

    // Outer armored perimeter ring & glowing reactor trench
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(46, 3.6, 8, 8), mats.hullDark);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 6;
    body.add(outerRing);
    const coreGlow = new THREE.Mesh(new THREE.TorusGeometry(30, 2.1, 8, 24), mats.energyAccent);
    coreGlow.rotation.x = Math.PI / 2;
    coreGlow.position.y = 19;
    body.add(coreGlow);
    glows.push(coreGlow);
    const lowerGlow = new THREE.Mesh(new THREE.TorusGeometry(49, 1.4, 8, 24), mats.windowGlow);
    lowerGlow.rotation.x = Math.PI / 2;
    lowerGlow.position.y = -2;
    body.add(lowerGlow);

    // 4 massive fortified bastion arms with gold rails, hangar slits, radiator fins & radar masts
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const arm = new THREE.Group();
      arm.rotation.y = a;
      addBox(arm, 62, 13, 24, 54, 0, 0, mats.hull);
      addBox(arm, 58, 3.2, 18, 52, 7.6, 0, mats.hullDark);
      addBox(arm, 22, 17, 28, 76, 2.5, 0, mats.accent);
      addBox(arm, 24, 1.8, 30, 76, 11.2, 0, mats.trim);
      addBox(arm, 46, 2.0, 2.8, 50, 9.4, 0, mats.trim);
      addBox(arm, 16, 4.2, 12, 87, 0.5, 0, mats.deck);
      addBox(arm, 12, 1.2, 8, 89, 0.5, 0, mats.energyAccent);
      addWindowStrip(arm, 52, 2.2, 12.2, 34, 6, mats, 1.2);
      addWindowStrip(arm, 52, 2.2, -12.2, 34, 6, mats, 1.2);
      addRadiatorFin(arm, 44, 9.5, 9.5, 22, 7.5, mats);
      addRadiatorFin(arm, 44, 9.5, -9.5, 22, 7.5, mats);
      addRadarDish(arm, 76, 12.0, 0, 1.4, mats);
      addDecalPlate(arm, getFactionDecalTexture('thanaric', 'emblem'), 14, 14, 76, 12.25, 0);
      body.add(arm);
    }
    // 4 fortified diagonal PD corner bastion sponsons so the 4 inner point-defense turrets sit rock-solid with zero overhang
    for (const [cx, cz] of [[24, 26], [24, -26], [-26, 24], [-26, -24]] as const) {
      const sponson = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.6, 22, 8), mats.hullDark);
      sponson.position.set(cx, 7.6, cz);
      body.add(sponson);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 7.8, 1.2, 8), mats.trim);
      cap.position.set(cx, 18.8, cz);
      body.add(cap);
    }
    return;
  }

  if (id === 'vanati_base') {
    // Rotating industrial orbital shipyard ring with radial drydock gantries
    const ring = new THREE.Mesh(new THREE.TorusGeometry(74, 8.5, 10, 32), mats.hull);
    ring.rotation.x = Math.PI / 2;
    body.add(ring);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(56, 3.2, 8, 32), mats.hullDark);
    innerRing.rotation.x = Math.PI / 2;
    body.add(innerRing);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(24, 28, 26, 12), mats.hullDark);
    body.add(hub);
    const energy = new THREE.Mesh(new THREE.TorusGeometry(28, 2.0, 8, 24), mats.energyAccent);
    energy.rotation.x = Math.PI / 2;
    body.add(energy);
    glows.push(energy);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const spoke = new THREE.Group();
      spoke.rotation.y = a;
      addBox(spoke, 52, 6.5, 7.5, 48, 0, 0, mats.hullDark);
      addBox(spoke, 14, 11, 14, 74, 1.5, 0, mats.accent);
      addBox(spoke, 2.5, 2.5, 16, 74, 7.6, 0, mats.energyAccent);
      body.add(spoke);
    }
    return;
  }

  if (unit.shipClass === 'structure') {
    // Defense Station
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.6, hw * 0.72, 16, 8), mats.hullDark);
    body.add(oct);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.85, 4.2, 8, 16), mats.hull);
    ring.rotation.x = Math.PI / 2;
    body.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addBox(body, Math.cos(a) === 0 ? 10 : 28, 8, Math.sin(a) === 0 ? 10 : 28, Math.cos(a) * hw * 0.65, 2, Math.sin(a) * hw * 0.65, mats.accent);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(5.5, 10, 10), mats.energyAccent);
    beacon.position.y = 12;
    body.add(beacon);
    glows.push(beacon);
    return;
  }

  // --- CARRIERS (Bulky Solid Original Super-Carriers) ---
  if (id === 'aurelius') {
    // Hero-grade armored Thanaric battlecarrier with dual recessed launch lanes, gold trim rails, radiator fins & dense windows
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.56],
          [hl * 0.74, hw * 0.96],
          [-hl * 0.82, hw * 0.98],
          [-hl, hw * 0.76],
          [-hl, 0],
        ],
        10.8,
        1.5,
        1.3
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.82, 5.2, hw * 1.32, -hl * 0.04, -5.2, mats);
    // Heavy crimson prow bulkhead with gold bumper & central cathedral spine deck
    addBox(body, hl * 0.28, 3.8, hw * 1.56, hl * 0.78, 5.6, 0, mats.accent);
    addBox(body, 6.2, 2.2, hw * 1.48, hl * 0.95, 5.8, 0, mats.trim);
    addBox(body, L * 0.86, 3.2, hw * 0.44, -hl * 0.08, 6.2, 0, mats.hullDark);
    addBox(body, L * 0.76, 0.85, hw * 0.16, -hl * 0.06, 7.9, 0, mats.trim);
    const cCrest = getShipRoleEmblemTexture('carrier', 'thanaric');
    const cId = getHullNumberTexture('CV-02', 'thanaric', 'AURELIUS');
    const cEmb = getFactionDecalTexture('thanaric', 'emblem');
    const cWarn = getHullMarkingStripTexture('reactor_warn', 'thanaric');
    addDecalPlate(body, cWarn, 4.2, hw * 1.24, hl * 0.62, 7.56, 0, Math.PI / 2);
    for (const s of [-1, 1] as const) {
      // Solid recessed dual launch runway decks integrated straight into hull flanks
      addBox(body, L * 0.68, 1.4, hw * 0.44, -hl * 0.06, 6.25, s * hw * 0.62, mats.deck);
      addDecalPlate(body, getCarrierRunwayTexture('thanaric', s > 0 ? '02' : '03'), L * 0.64, hw * 0.38, -hl * 0.06, 7.02, s * hw * 0.62, 0, true);
      // Gold flight-deck edge rails & heavy gantry ribs
      addBox(body, L * 0.66, 0.55, 1.1, -hl * 0.06, 7.1, s * hw * 0.84, mats.trim);
      addBox(body, L * 0.66, 0.55, 1.1, -hl * 0.06, 7.1, s * hw * 0.40, mats.trim);
      for (const gx of [-hl * 0.44, 0, hl * 0.38]) {
        addBox(body, 5.5, 2.6, hw * 0.50, gx, 7.1, s * hw * 0.62, mats.hullDark);
      }
      addRadiatorFin(body, -hl * 0.58, 6.4, s * hw * 0.88, L * 0.16, 5.6, mats);
      addWindowStrip(body, -hl * 0.06, 1.4, s * hw * 0.99, L * 0.62, 10, mats, 0.72);
      addDecalPlate(body, cCrest, Math.min(10.5, hw * 0.28), Math.min(10.5, hw * 0.28), hl * 0.78, 7.58, s * hw * 0.38);
      addDecalPlate(body, cEmb, Math.min(8.4, hw * 0.22), Math.min(8.4, hw * 0.22), -hl * 0.72, 6.82, s * hw * 0.64);
      addSideDecalPlate(body, cId, 16, 4.8, -hl * 0.04, 0.8, s * (hw * 0.99 + 0.5), s);
      addBroadsideCasemates(body, -hl * 0.44, hl * 0.40, 1.2, hw * 0.96, 4, 1.05, mats);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.56, 4.4, 9.2, mats, glows);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.22, 4.2, 8.8, mats, glows);
    }
    addBridgeTower(body, -hl * 0.24, 7.8, 0, 24, 15, 14, mats);
    addRadarDish(body, hl * 0.18, 8.35, 0, 1.05, mats);
    return;
  }

  if (id === 'revered') {
    // Sleek sculpted tri-dock Vanati foundry carrier: beveled armor decks, glowing cyan reactor dome, 3 launch bays & holo-dome bridge
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.32],
          [hl * 0.46, hw * 0.88],
          [-hl * 0.38, hw * 1.04],
          [-hl * 0.96, hw * 0.88],
          [-hl, hw * 0.42],
          [-hl, 0],
        ],
        10.6,
        1.5,
        1.3
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.76, 4.8, hw * 1.24, -hl * 0.12, -5.2, mats);
    // Raised central octagonal foundry armor housing framing glowing cyan fusion dome
    const reactorBase = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.34, hw * 0.40, 3.8, 8), mats.hullDark);
    reactorBase.position.set(-hl * 0.06, 6.2, 0);
    body.add(reactorBase);
    const reactorTrim = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.35, hw * 0.35, 0.7, 8), mats.trim);
    reactorTrim.position.set(-hl * 0.06, 7.8, 0);
    body.add(reactorTrim);
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.23, 1.25, 8, 24), mats.energyAccent);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.set(-hl * 0.06, 8.4, 0);
    body.add(coreRing);
    glows.push(coreRing);
    const coreDome = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.15, 16, 12), mats.energyAccent);
    coreDome.position.set(-hl * 0.06, 8.4, 0);
    body.add(coreDome);
    glows.push(coreDome);
    // Overhead launch gantry ribs & containment buttresses around foundry
    for (const a of [0.6, -0.6, Math.PI - 0.6, Math.PI + 0.6]) {
      const rib = addBox(body, hw * 0.26, 2.2, 2.8, -hl * 0.06 + Math.cos(a) * hw * 0.32, 7.2, Math.sin(a) * hw * 0.32, mats.turretMetal);
      rib.rotation.y = a;
    }
    const cId = getHullNumberTexture('CV-04', 'vanati', 'REVERED');
    const cEmb = getFactionDecalTexture('vanati', 'emblem');
    const cChev = getHullMarkingStripTexture('chevron', 'vanati');
    for (const s of [-1, 1] as const) {
      const bay = addBox(body, L * 0.56, 1.2, hw * 0.32, hl * 0.14, 6.45, s * hw * 0.48, mats.deck);
      bay.rotation.y = s * -0.18;
      const bayRail = addBox(body, L * 0.56, 0.5, 0.9, hl * 0.14, 7.12, s * hw * 0.62, mats.trim);
      bayRail.rotation.y = s * -0.18;
      const strip = addBox(body, L * 0.48, 0.45, hw * 0.09, hl * 0.14, 7.12, s * hw * 0.48, mats.energyAccent);
      strip.rotation.y = s * -0.18;
      addBox(body, L * 0.42, 3.6, hw * 0.22, -hl * 0.42, 5.2, s * hw * 0.78, mats.accent);
      addBox(body, L * 0.34, 0.55, 0.9, -hl * 0.40, 7.1, s * hw * 0.88, mats.trim);
      addRadiatorFin(body, -hl * 0.62, 6.0, s * hw * 0.76, L * 0.18, 5.4, mats);
      addBroadsideCasemates(body, -hl * 0.48, hl * 0.28, 1.0, hw * 0.96, 4, 1.0, mats);
      addWindowStrip(body, -hl * 0.18, 1.2, s * hw * 1.0, L * 0.46, 9, mats, 0.68);
      addDecalPlate(body, cEmb, 9.2, 9.2, -hl * 0.42, 7.08, s * hw * 0.78);
      addDecalPlate(body, cChev, 18, 3.4, hl * 0.18, 7.12, s * hw * 0.30, s * -0.18);
      addSideDecalPlate(body, cId, 16, 4.6, -hl * 0.26, 0.8, s * (hw * 0.98 + 0.6), s);
      addEngineNozzle(body, -hl * 0.98, 0.4, s * hw * 0.62, 4.6, 9.2, mats, glows);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.26, 4.4, 9.0, mats, glows);
    }
    const midStrip = addBox(body, hl * 0.66, 0.55, hw * 0.16, hl * 0.58, 6.95, 0, mats.energyAccent);
    midStrip.name = 'revered_fwd_strip';
    addDecalPlate(body, getShipRoleEmblemTexture('carrier', 'vanati'), 12.0, 12.0, hl * 0.46, 7.30, 0);
    addDecalPlate(body, cId, 13.5, 5.6, -hl * 0.28, 8.2, 0);
    addVanatiDomeBridge(body, -hl * 0.54, 6.8, 0, 1.48, mats, glows);
    addRadarDish(body, -hl * 0.76, 6.8, 0, 0.95, mats);
    return;
  }

  // --- SPECIALIZED CAPITALS & CRUISERS (Bulky Solid Original Warships) ---
  if (id === 'victrix') {
    // Heavy squared Thanaric ironclad breach brawler: crimson cheek bulwarks, gold ram trim, framed siege mortar pit & decals
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.72],
          [hl * 0.35, hw * 0.98],
          [-hl * 0.72, hw * 0.92],
          [-hl, hw * 0.68],
          [-hl, 0],
        ],
        11.6,
        1.5,
        1.3
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.82, 5.2, hw * 1.32, -hl * 0.04, -5.6, mats);
    // Bold armored front ram bumper with gold trim & recessed orange siege mortar pit
    addBox(body, hl * 0.36, 10.8, hw * 1.56, hl * 0.78, 0.4, 0, mats.hullDark);
    addBox(body, 4.2, 2.2, hw * 1.62, hl * 0.96, 1.0, 0, mats.trim);
    addBox(body, 25, 3.0, 25, hl * 0.22, 5.6, 0, mats.hullDark);
    addBox(body, 21, 3.2, 21, hl * 0.22, 5.8, 0, mats.deck);
    const mortarRing = new THREE.Mesh(new THREE.TorusGeometry(8.2, 1.55, 8, 20), mats.energyAccent);
    mortarRing.rotation.x = Math.PI / 2;
    mortarRing.position.set(hl * 0.22, 7.1, 0);
    body.add(mortarRing);
    glows.push(mortarRing);
    const mortarRim = new THREE.Mesh(new THREE.TorusGeometry(10.0, 0.7, 8, 20), mats.trim);
    mortarRim.rotation.x = Math.PI / 2;
    mortarRim.position.set(hl * 0.22, 7.25, 0);
    body.add(mortarRim);
    for (const a of [0.78, -0.78, 2.35, -2.35]) {
      addBox(body, 4.2, 2.6, 3.2, hl * 0.22 + Math.cos(a) * 11.2, 6.8, Math.sin(a) * 11.2, mats.turretMetal);
    }
    const vEmb = getFactionDecalTexture('thanaric', 'emblem');
    const vChev = getHullMarkingStripTexture('chevron', 'thanaric');
    const vWarn = getHullMarkingStripTexture('reactor_warn', 'thanaric');
    addDecalPlate(body, vWarn, 4.2, hw * 1.1, hl * 0.56, 7.25, 0, Math.PI / 2);
    for (const s of [-1, 1] as const) {
      addBox(body, hl * 0.52, 8.2, hw * 0.34, hl * 0.88, 0.2, s * hw * 0.68, mats.accent);
      addBox(body, hl * 0.44, 0.9, 1.2, hl * 0.86, 4.5, s * hw * 0.82, mats.trim);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 4.2, 10), mats.hullDark);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(hl * 1.08, 0.2, s * hw * 0.68);
      body.add(collar);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.85, 12.2, 10), mats.turretMetal);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(hl * 1.18, 0.2, s * hw * 0.68);
      body.add(barrel);
      // Crimson flank armor plate & gold edge trim
      addBox(body, L * 0.50, 1.6, hw * 0.26, -hl * 0.16, 6.6, s * hw * 0.72, mats.accent);
      addBox(body, L * 0.52, 0.6, 1.1, -hl * 0.16, 7.45, s * hw * 0.84, mats.trim);
      addRadiatorFin(body, -hl * 0.62, 6.2, s * hw * 0.74, L * 0.18, 5.4, mats);
      addWindowStrip(body, -hl * 0.08, 1.2, s * hw * 0.96, L * 0.50, 9, mats, 0.72);
      addDecalPlate(body, vEmb, 8.4, 8.4, -hl * 0.64, 7.22, s * hw * 0.54);
      addDecalPlate(body, vChev, 18, 3.6, hl * 0.24, 7.22, s * hw * 0.72);
      addBroadsideCasemates(body, -hl * 0.42, hl * 0.32, 1.2, hw * 0.90, 4, 1.05, mats);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.44, 4.6, 9.2, mats, glows);
    }
    addEngineNozzle(body, -hl, 0.4, 0, 5.2, 9.8, mats, glows);
    addBridgeTower(body, -hl * 0.46, 6.8, 0, 26, 20, 15, mats);
    addRadarDish(body, -hl * 0.12, 7.3, 0, 1.0, mats);
    return;
  }

  if (id === 'xeraphen') {
    // Heavy armored T-prow siege battlecruiser: thick full-height spine, multi-ring Solar Prism focusing muzzle, gold trim & decals
    const spine = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.28],
          [hl * 0.80, hw * 0.84],
          [hl * 0.32, hw * 0.82],
          [hl * 0.16, hw * 0.56],
          [-hl * 0.34, hw * 0.58],
          [-hl * 0.56, hw * 0.96],
          [-hl * 0.98, hw * 0.92],
          [-hl, hw * 0.48],
          [-hl, 0],
        ],
        12.0,
        1.6,
        1.4
      ),
      mats.hull
    );
    body.add(spine);
    addVentralKeel(body, L * 0.82, 5.4, hw * 0.96, 0, -5.8, mats);
    // Glowing amber Solar Prism focusing trench with twin armored cowl collars
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 10.6, 8), mats.energyAccent);
    prism.rotation.z = Math.PI / 2;
    prism.position.set(hl * 0.96, 0.6, 0);
    body.add(prism);
    glows.push(prism);
    for (const rx of [hl * 0.84, hl * 0.98]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.85, 8, 8), mats.trim);
      collar.rotation.y = Math.PI / 2;
      collar.position.set(rx, 0.6, 0);
      body.add(collar);
    }
    addBox(body, hl * 0.46, 2.8, hw * 1.24, hl * 0.56, 6.6, 0, mats.accent);
    addBox(body, hl * 0.42, 0.7, hw * 1.28, hl * 0.56, 8.05, 0, mats.trim);
    // Heavy stepped spine armor buttresses connecting prow to aft reactor wings
    addBox(body, L * 0.44, 5.6, hw * 0.86, -hl * 0.10, 4.8, 0, mats.hullDark);
    addBox(body, L * 0.40, 0.85, hw * 0.18, -hl * 0.10, 7.65, 0, mats.trim);
    addBroadsideCasemates(body, -hl * 0.34, hl * 0.22, 1.4, hw * 0.62, 4, 1.05, mats);
    const xEmb = getFactionDecalTexture('thanaric', 'emblem');
    const xWarn = getHullMarkingStripTexture('reactor_warn', 'thanaric');
    addDecalPlate(body, xWarn, 4.2, hw * 0.96, hl * 0.78, 8.15, 0, Math.PI / 2);
    for (const s of [-1, 1] as const) {
      addBox(body, hl * 0.40, 4.2, hw * 0.34, -hl * 0.72, 6.0, s * hw * 0.68, mats.hullDark);
      addBox(body, hl * 0.32, 0.85, hw * 0.24, -hl * 0.72, 8.2, s * hw * 0.68, mats.accent);
      addRadiatorFin(body, -hl * 0.68, 5.2, s * hw * 0.78, L * 0.20, 6.8, mats);
      addWindowStrip(body, -hl * 0.08, 1.2, s * hw * 0.58, L * 0.34, 7, mats, 0.72);
      addWindowStrip(body, -hl * 0.74, 1.2, s * hw * 0.96, L * 0.24, 5, mats, 0.72);
      addDecalPlate(body, xEmb, 9.2, 9.2, -hl * 0.70, 8.68, s * hw * 0.68);
      addEngineNozzle(body, -hl * 0.98, 0.5, s * hw * 0.74, 4.8, 9.5, mats, glows);
      addEngineNozzle(body, -hl * 0.96, 0.5, s * hw * 0.36, 4.4, 9.0, mats, glows);
    }
    addBridgeTower(body, hl * 0.46, 7.6, 0, 24, 18, 15, mats);
    addRadarDish(body, -hl * 0.20, 7.9, 0, 1.05, mats);
    return;
  }

  if (id === 'legatus') {
    // Hero-grade Thanaric broadside ironclad cruiser: crimson citadel tiers, gold shoulder trim, radiator fins, radar & dense windows
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.24],
          [hl * 0.68, hw * 0.82],
          [hl * 0.18, hw * 0.98],
          [-hl * 0.66, hw * 0.94],
          [-hl, hw * 0.66],
          [-hl, 0],
        ],
        9.4,
        1.4,
        1.2
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.78, 4.2, hw * 1.12, -hl * 0.04, -4.6, mats);
    // Stepped armored crimson citadel decks with gold trim edging
    const tier1 = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl * 0.74, hw * 0.18],
          [hl * 0.44, hw * 0.62],
          [-hl * 0.54, hw * 0.62],
          [-hl * 0.76, hw * 0.38],
          [-hl * 0.76, 0],
        ],
        2.4,
        0.55,
        0.45
      ),
      mats.accent
    );
    tier1.position.y = 5.4;
    body.add(tier1);
    addBox(body, L * 0.54, 1.0, hw * 0.16, -hl * 0.04, 6.85, 0, mats.trim);
    // Armored prow ram beak with gold edge
    addBox(body, 10.2, 5.2, hw * 0.40, hl * 0.92, 0.2, 0, mats.hullDark);
    addBox(body, 3.0, 1.6, hw * 0.42, hl * 1.02, 0.6, 0, mats.trim);
    const lEmb = getFactionDecalTexture('thanaric', 'emblem');
    const lPenn = getHullMarkingStripTexture('pennant', 'thanaric');
    for (const s of [-1, 1] as const) {
      addBroadsideCasemates(body, -hl * 0.48, hl * 0.44, 1.2, hw * 0.94, 5, 1.05, mats);
      addBox(body, L * 0.38, 0.65, 1.1, -hl * 0.06, 6.0, s * hw * 0.86, mats.trim);
      addBox(body, L * 0.24, 3.8, hw * 0.22, -hl * 0.66, 5.2, s * hw * 0.60, mats.hullDark);
      addRadiatorFin(body, -hl * 0.62, 5.2, s * hw * 0.76, L * 0.18, 4.8, mats);
      addWindowStrip(body, -hl * 0.06, 1.1, s * hw * 0.97, L * 0.54, 9, mats, 0.68);
      addDecalPlate(body, lEmb, 7.6, 7.6, -hl * 0.64, 7.12, s * hw * 0.58);
      addDecalPlate(body, lPenn, 20, 3.6, -hl * 0.04, 6.05, s * hw * 0.72);
      addEngineNozzle(body, -hl, 0.3, s * hw * 0.44, 3.6, 8.0, mats, glows);
      addEngineNozzle(body, -hl, 0.3, s * hw * 0.16, 3.4, 7.6, mats, glows);
    }
    addBridgeTower(body, -hl * 0.30, 6.8, 0, 20, 16, 12.5, mats);
    addRadarDish(body, hl * 0.22, 7.1, 0, 0.92, mats);
    return;
  }

  if (id === 'defiler') {
    // Sleek sculpted asymmetric Vanati EMP dreadnought: layered armor decks, ringed EMP Nova Mortar, glowing spine & holo-dome bridge
    const coreHull = new THREE.Mesh(
      makeExtrudedPolyXZ(
        [
          [hl * 0.56, -hw * 0.22],
          [hl * 0.42, -hw * 0.96],
          [-hl * 0.88, -hw * 0.94],
          [-hl, -hw * 0.36],
          [-hl, hw * 0.36],
          [-hl * 0.88, hw * 0.94],
          [hl * 0.90, hw * 0.86],
          [hl * 1.02, hw * 0.24],
        ],
        11.2,
        1.5
      ),
      mats.hull
    );
    body.add(coreHull);
    addVentralKeel(body, L * 0.80, 5.2, hw * 1.38, -hl * 0.08, -5.6, mats);
    // Raised armored port EMP siege housing + multi-ring violet EMP Nova Mortar well with containment fins
    addBox(body, L * 0.74, 2.2, hw * 0.66, hl * 0.14, 6.4, -hw * 0.46, mats.hullDark);
    addBox(body, L * 0.66, 0.55, 1.1, hl * 0.10, 7.55, -hw * 0.78, mats.trim);
    const empWell = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.6, 2.4, 16), mats.hullDark);
    empWell.position.set(hl * 0.66, 7.0, -hw * 0.48);
    body.add(empWell);
    const empRing = new THREE.Mesh(new THREE.TorusGeometry(6.9, 1.25, 8, 24), mats.empGlow);
    empRing.rotation.x = Math.PI / 2;
    empRing.position.set(hl * 0.66, 8.2, -hw * 0.48);
    body.add(empRing);
    glows.push(empRing);
    const empOuter = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.55, 8, 24), mats.trim);
    empOuter.rotation.x = Math.PI / 2;
    empOuter.position.set(hl * 0.66, 8.3, -hw * 0.48);
    body.add(empOuter);
    const empOrb = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 12), mats.empGlow);
    empOrb.position.set(hl * 0.66, 8.0, -hw * 0.48);
    body.add(empOrb);
    glows.push(empOrb);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const fin = addBox(body, 3.6, 2.4, 1.8, hl * 0.66 + Math.cos(a) * 9.0, 8.1, -hw * 0.48 + Math.sin(a) * 9.0, mats.turretMetal);
      fin.rotation.y = a;
    }
    // Starboard elevated slate plasma deck + glowing cyan reactor spine trench
    addBox(body, L * 0.66, 2.4, hw * 0.66, -hl * 0.16, 6.4, hw * 0.48, mats.accent);
    addBox(body, L * 0.58, 0.55, 1.0, -hl * 0.16, 7.65, hw * 0.78, mats.trim);
    addBox(body, L * 0.76, 1.4, 3.8, -hl * 0.18, 6.9, 0, mats.energyAccent);
    const dEmb = getFactionDecalTexture('vanati', 'emblem');
    const dChev = getHullMarkingStripTexture('chevron', 'vanati');
    const dWarn = getHullMarkingStripTexture('reactor_warn', 'vanati');
    addDecalPlate(body, dWarn, 4.0, hw * 0.62, hl * 0.36, 7.62, -hw * 0.48, Math.PI / 2);
    addDecalPlate(body, dEmb, 9.5, 9.5, -hl * 0.44, 7.62, -hw * 0.48);
    addDecalPlate(body, dChev, 22, 3.6, hl * 0.08, 7.68, hw * 0.48);
    for (const s of [-1, 1] as const) {
      addRadiatorFin(body, -hl * 0.64, 6.2, s * hw * 0.72, L * 0.18, 5.8, mats);
      addWindowStrip(body, -hl * 0.16, 1.3, s * hw * 0.96, L * 0.54, 10, mats, 0.72);
    }
    addBroadsideCasemates(body, -hl * 0.52, hl * 0.28, 1.6, hw * 0.96, 5, 1.15, mats);
    addVanatiDomeBridge(body, -hl * 0.42, 7.5, hw * 0.46, 1.5, mats, glows);
    addRadarDish(body, -hl * 0.70, 6.7, -hw * 0.36, 1.0, mats);
    for (const z of [-hw * 0.64, -hw * 0.24, hw * 0.24, hw * 0.64]) {
      addEngineNozzle(body, -hl, 0.4, z, 4.6, 9.6, mats, glows);
    }
    return;
  }

  if (id === 'zanshin') {
    // New Vanati Assault Battleship: razor arrow-wedged hull, twin swept forward mandibles framing a recessed Helix Rail accelerator,
    // heavy forward main barbette, swept broadside wing sponsons, quad thruster array, and stern citadel dome bridge.
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl * 0.84, hw * 0.24],
          [hl * 0.48, hw * 0.74],
          [hl * 0.08, hw * 0.96],
          [-hl * 0.48, hw * 1.02],
          [-hl * 0.88, hw * 0.80],
          [-hl, hw * 0.46],
          [-hl, 0],
        ],
        10.8,
        1.5,
        1.3
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.82, 5.2, hw * 1.38, -hl * 0.04, -5.2, mats);

    // Twin forward swept assault mandibles + Helix Magnetic Accelerator slot
    const helixCore = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, L * 0.34, 10), mats.energyAccent);
    helixCore.rotation.z = Math.PI / 2;
    helixCore.position.set(hl * 0.68, 3.0, 0);
    helixCore.userData.isNonDeck = true;
    body.add(helixCore);
    glows.push(helixCore);
    for (const ax of [hl * 0.64, hl * 0.78, hl * 0.91]) {
      const ring = addBox(body, 3.4, 2.4, hw * 0.46, ax, 3.0, 0, mats.turretMetal);
      ring.userData.isNonDeck = true;
    }

    // Elevated forward Helix Railgun main barbette deck (supports forward turret at tx=46, tz=0)
    addBox(body, L * 0.30, 3.6, hw * 0.58, hl * 0.52, 6.9, 0, mats.hullDark);
    addBox(body, L * 0.24, 1.0, hw * 0.46, hl * 0.54, 8.8, 0, mats.accent);

    for (const s of [-1, 1] as const) {
      // Swept forward assault mandibles
      addBox(body, L * 0.32, 5.8, hw * 0.28, hl * 0.68, 2.2, s * hw * 0.34, mats.hullDark);
      addBox(body, L * 0.28, 1.4, hw * 0.20, hl * 0.66, 5.6, s * hw * 0.34, mats.accent);
      const bladeTrim = addBox(body, L * 0.28, 0.55, 0.9, hl * 0.68, 6.45, s * hw * 0.44, mats.trim);
      bladeTrim.userData.isNonDeck = true;

      // Broadside heavy wing sponsons & turret gallery (supports mid-ship & stern PD turrets cleanly)
      addBox(body, L * 0.60, 3.8, hw * 0.62, -hl * 0.12, 6.2, s * hw * 0.62, mats.hullDark);
      addBox(body, L * 0.48, 1.2, hw * 0.44, -hl * 0.10, 8.1, s * hw * 0.60, mats.accent);
      const wingTrim = addBox(body, L * 0.54, 0.55, 1.0, -hl * 0.12, 8.75, s * hw * 0.86, mats.trim);
      wingTrim.userData.isNonDeck = true;

      addRadiatorFin(body, -hl * 0.68, 6.2, s * hw * 0.78, L * 0.16, 5.4, mats);
      addWindowStrip(body, -hl * 0.12, 1.3, s * hw * 0.96, L * 0.54, 9, mats, 0.7);
      addBroadsideCasemates(body, -hl * 0.46, hl * 0.34, 1.4, hw * 0.94, 4, 1.12, mats);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.58, 4.9, 9.8, mats, glows);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.22, 4.5, 9.2, mats, glows);
    }

    // Stern armored citadel pedestal & Vanati holo-dome bridge (between aft PD turrets)
    addBox(body, L * 0.22, 3.8, hw * 0.42, -hl * 0.58, 7.6, 0, mats.hullDark);
    addVanatiDomeBridge(body, -hl * 0.58, 9.5, 0, 1.52, mats, glows);
    addRadarDish(body, -hl * 0.74, 9.5, 0, 1.0, mats);
    return;
  }

  if (id === 'zanshin_carrier') {
    // Repurposed twin-spine hexagonal Vanati Support Carrier with central through-deck runway & starfighter catapult rails
    const baseHull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.36],
          [hl * 0.66, hw * 0.88],
          [-hl * 0.26, hw * 0.98],
          [-hl * 0.88, hw * 0.82],
          [-hl, hw * 0.46],
          [-hl, 0],
        ],
        10.6,
        1.5,
        1.3
      ),
      mats.hull
    );
    body.add(baseHull);
    addVentralKeel(body, L * 0.82, 5.2, hw * 1.42, -hl * 0.04, -5.2, mats);
    for (const s of [-1, 1] as const) {
      addBox(body, L * 0.78, 3.2, hw * 0.56, -hl * 0.02, 6.2, s * hw * 0.56, mats.hullDark);
      addBox(body, L * 0.62, 1.1, hw * 0.36, hl * 0.04, 8.0, s * hw * 0.56, mats.accent);
      const rail = addBox(body, L * 0.60, 0.5, 1.0, hl * 0.04, 8.6, s * hw * 0.74, mats.trim);
      rail.userData.isNonDeck = true;
      // Catapult guide light strips along the center flight trench edge
      const catStrip = addBox(body, L * 0.64, 0.45, 0.75, hl * 0.04, 6.62, s * hw * 0.19, mats.energyAccent);
      catStrip.userData.isNonDeck = true;
      glows.push(catStrip);
      addRadiatorFin(body, -hl * 0.62, 6.2, s * hw * 0.76, L * 0.18, 5.6, mats);
      addWindowStrip(body, -hl * 0.08, 1.3, s * hw * 0.96, L * 0.56, 9, mats, 0.7);
      addBroadsideCasemates(body, -hl * 0.44, hl * 0.40, 1.4, hw * 0.92, 4, 1.05, mats);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.58, 4.6, 9.4, mats, glows);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.22, 4.3, 9.0, mats, glows);
    }
    // Central sunken armored carrier runway flight deck
    addBox(body, L * 0.76, 1.8, hw * 0.44, hl * 0.04, 5.6, 0, mats.deck);
    // Forward launch gantry collar spanning across runway ahead of central turret
    const gantry = addBox(body, 5.6, 2.8, hw * 0.68, hl * 0.50, 7.6, 0, mats.turretMetal);
    gantry.userData.isNonDeck = true;
    addVanatiDomeBridge(body, -hl * 0.54, 7.6, 0, 1.48, mats, glows);
    return;
  }

  if (id === 'yongsa') {
    // Sleek faceted Vanati diamond-chevron fast destroyer: swept shoulder nacelles, cyan rails, holo-dome bridge & decals
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.16],
          [hl * 0.56, hw * 0.58],
          [hl * 0.02, hw * 0.96],
          [-hl * 0.72, hw * 0.92],
          [-hl, hw * 0.58],
          [-hl, 0],
        ],
        10.2,
        1.4,
        1.2
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.78, 4.6, hw * 1.16, -hl * 0.06, -4.8, mats);
    // Crisp central armored dorsal spine with twin forward rail barrels & trim
    addBox(body, L * 0.74, 2.4, hw * 0.36, hl * 0.02, 6.0, 0, mats.accent);
    addBox(body, L * 0.58, 0.9, hw * 0.16, hl * 0.14, 7.3, 0, mats.trim);
    const yId = getHullNumberTexture('DD-09', 'vanati', 'YONGSA');
    const yEmb = getFactionDecalTexture('vanati', 'emblem');
    const yChev = getHullMarkingStripTexture('chevron', 'vanati');
    for (const s of [-1, 1] as const) {
      // Integrated sculpted shoulder pods cradling fast thruster nacelles
      addBox(body, L * 0.60, 5.2, hw * 0.42, -hl * 0.28, 3.8, s * hw * 0.68, mats.hullDark);
      addBox(body, L * 0.46, 1.0, 1.6, -hl * 0.24, 6.65, s * hw * 0.68, mats.energyAccent);
      addBox(body, L * 0.44, 0.5, 0.9, -hl * 0.22, 6.2, s * hw * 0.88, mats.trim);
      // Forward railgun cheek blade
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, L * 0.24, 8), mats.turretMetal);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(hl * 0.76, 2.4, s * hw * 0.26);
      body.add(barrel);
      addRadiatorFin(body, -hl * 0.64, 5.8, s * hw * 0.78, L * 0.18, 5.0, mats);
      addBroadsideCasemates(body, -hl * 0.42, hl * 0.24, 1.2, hw * 0.92, 4, 0.98, mats);
      addWindowStrip(body, -hl * 0.16, 1.2, s * hw * 0.95, L * 0.48, 8, mats, 0.68);
      addDecalPlate(body, yEmb, 7.6, 7.6, -hl * 0.52, 6.5, s * hw * 0.68);
      addDecalPlate(body, yChev, 18, 3.2, hl * 0.16, 5.95, s * hw * 0.48);
      addSideDecalPlate(body, yId, 14, 4.4, -hl * 0.18, 0.6, s * (hw * 0.96 + 0.5), s);
      addEngineNozzle(body, -hl * 0.96, 0.8, s * hw * 0.62, 4.2, 9.2, mats, glows);
      addEngineNozzle(body, -hl, 0.8, s * hw * 0.24, 3.8, 8.6, mats, glows);
    }
    addVanatiDomeBridge(body, -hl * 0.34, 6.8, 0, 1.26, mats, glows);
    addRadarDish(body, -hl * 0.68, 6.4, 0, 0.88, mats);
    return;
  }

  if (id === 'falk') {
    // Sleek sculpted Vanati escort carrier cruiser: beveled runway coaming, gantry arches, holo-dome island & decals
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.52],
          [hl * 0.74, hw * 0.94],
          [-hl * 0.82, hw * 0.96],
          [-hl, hw * 0.68],
          [-hl, 0],
        ],
        8.2,
        1.2,
        1.0
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.76, 3.6, hw * 1.12, -hl * 0.04, -4.0, mats);
    // Recessed flat-top launch runway strip on port side with coaming rails & overhead launch arch
    addBox(body, L * 0.78, 1.1, hw * 0.58, -hl * 0.02, 4.85, -hw * 0.36, mats.deck);
    addDecalPlate(body, getCarrierRunwayTexture('vanati', '03'), L * 0.74, hw * 0.52, -hl * 0.02, 5.46, -hw * 0.36, 0, true);
    addBox(body, L * 0.76, 0.55, 0.9, -hl * 0.02, 5.5, -hw * 0.66, mats.trim);
    addBox(body, L * 0.76, 0.55, 0.9, -hl * 0.02, 5.5, -hw * 0.06, mats.trim);
    for (const gx of [-hl * 0.36, hl * 0.24]) {
      addBox(body, 4.2, 2.2, hw * 0.62, gx, 5.85, -hw * 0.36, mats.hullDark);
    }
    // Raised sleek Vanati command & sensor island on starboard side with holo-dome bridge
    addBox(body, L * 0.60, 2.8, hw * 0.44, -hl * 0.14, 5.5, hw * 0.50, mats.hullDark);
    addBox(body, L * 0.46, 0.9, hw * 0.30, -hl * 0.10, 7.1, hw * 0.50, mats.accent);
    addBox(body, L * 0.44, 0.48, 0.85, -hl * 0.10, 7.6, hw * 0.65, mats.trim);
    addVanatiDomeBridge(body, -hl * 0.16, 6.9, hw * 0.48, 0.98, mats, glows);
    addRadarDish(body, hl * 0.16, 7.2, hw * 0.50, 0.78, mats);
    // Heavy chamfered bow ramp with energy trim
    addBox(body, 6.5, 4.8, hw * 1.44, hl * 0.92, 0.2, 0, mats.hullDark);
    addBox(body, 2.0, 1.1, hw * 1.38, hl * 0.98, 1.6, 0, mats.trim);
    const fEmb = getFactionDecalTexture('vanati', 'emblem');
    const fChev = getHullMarkingStripTexture('chevron', 'vanati');
    addDecalPlate(body, fEmb, 7.2, 7.2, -hl * 0.52, 7.02, hw * 0.50);
    addDecalPlate(body, fChev, 14, 3.0, hl * 0.36, 7.02, hw * 0.50);
    for (const s of [-1, 1] as const) {
      addRadiatorFin(body, -hl * 0.62, 4.8, s * hw * 0.74, L * 0.16, 3.8, mats);
      addBroadsideCasemates(body, -hl * 0.42, hl * 0.34, 0.8, hw * 0.94, 3, 0.85, mats);
      addWindowStrip(body, -hl * 0.08, 1.0, s * hw * 0.96, L * 0.48, 8, mats, 0.6);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.52, 3.4, 7.4, mats, glows);
      addEngineNozzle(body, -hl, 0.4, s * hw * 0.18, 3.1, 7.0, mats, glows);
    }
    return;
  }

  if (id === 'aegis') {
    // Hero-grade Thanaric diamond-hex bastion cruiser: crimson armor shoulders, gold trim, multi-ring shield emitter & radial buttresses
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.32],
          [hl * 0.56, hw * 0.92],
          [-hl * 0.46, hw * 0.98],
          [-hl, hw * 0.56],
          [-hl, 0],
        ],
        8.6,
        1.2,
        1.0
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.72, 3.8, hw * 1.18, -hl * 0.04, -4.2, mats);
    // Stepped armored octagonal shield bastion deck & glowing projector dome with gold outer rim
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.56, hw * 0.66, 2.6, 8), mats.hullDark);
    plinth.position.set(hl * 0.06, 5.2, 0);
    body.add(plinth);
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.54, 0.55, 8, 24), mats.trim);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.set(hl * 0.06, 6.55, 0);
    body.add(outerRim);
    const domeRing = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.42, 1.0, 8, 24), mats.energyAccent);
    domeRing.rotation.x = Math.PI / 2;
    domeRing.position.set(hl * 0.06, 6.65, 0);
    body.add(domeRing);
    glows.push(domeRing);
    const shieldCore = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.24, 16, 12), mats.energyAccent);
    shieldCore.scale.set(1, 0.62, 1);
    shieldCore.position.set(hl * 0.06, 6.85, 0);
    body.add(shieldCore);
    glows.push(shieldCore);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const rib = addBox(body, hw * 0.80, 1.6, 3.8, hl * 0.06 + Math.cos(a) * hw * 0.52, 5.0, Math.sin(a) * hw * 0.52, mats.accent);
      rib.rotation.y = a;
      const pylon = addBox(body, 2.2, 2.6, 2.2, hl * 0.06 + Math.cos(a) * hw * 0.60, 6.2, Math.sin(a) * hw * 0.60, mats.turretMetal);
      pylon.rotation.y = a;
    }
    const aEmb = getFactionDecalTexture('thanaric', 'emblem');
    for (const s of [-1, 1] as const) {
      addBox(body, L * 0.34, 0.9, hw * 0.22, -hl * 0.26, 4.9, s * hw * 0.72, mats.accent);
      addBox(body, L * 0.32, 0.48, 0.85, -hl * 0.26, 5.4, s * hw * 0.82, mats.trim);
      addRadiatorFin(body, -hl * 0.60, 4.8, s * hw * 0.66, L * 0.16, 3.8, mats);
      addBroadsideCasemates(body, -hl * 0.42, hl * 0.36, 0.8, hw * 0.94, 3, 0.88, mats);
      addWindowStrip(body, -hl * 0.06, 1.0, s * hw * 0.97, L * 0.46, 8, mats, 0.62);
      addDecalPlate(body, aEmb, 6.8, 6.8, -hl * 0.62, 4.92, s * hw * 0.56);
      addEngineNozzle(body, -hl, 0.2, s * hw * 0.34, 3.1, 6.6, mats, glows);
    }
    addBridgeTower(body, -hl * 0.46, 5.2, 0, 16, 12, 9.8, mats);
    addRadarDish(body, hl * 0.62, 5.1, 0, 0.78, mats);
    return;
  }

  if (id === 'hound') {
    // Hero-grade Thanaric flared-bow EMP frigate: crimson shoulder plates, gilded capacitor bow frame, dorsal ECM spine & radar
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.76],
          [hl * 0.66, hw * 0.98],
          [-hl * 0.58, hw * 0.78],
          [-hl, hw * 0.56],
          [-hl, 0],
        ],
        6.2,
        0.95,
        0.82
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.76, 2.6, hw * 0.96, 0, -3.0, mats);
    // Reinforced blunt EMP ram bow housing with gold frame & vertical violet capacitor grille
    addBox(body, L * 0.24, 6.6, hw * 1.56, hl * 0.80, 0.4, 0, mats.hullDark);
    addBox(body, L * 0.08, 1.1, hw * 1.66, hl * 0.92, 3.6, 0, mats.trim);
    addBox(body, L * 0.08, 1.1, hw * 1.66, hl * 0.92, -2.8, 0, mats.trim);
    for (const gz of [-hw * 0.48, -hw * 0.16, hw * 0.16, hw * 0.48]) {
      addBox(body, L * 0.10, 2.6, hw * 0.20, hl * 0.93, 0.5, gz, mats.empGlow);
    }
    addBox(body, L * 0.48, 0.9, hw * 0.26, -hl * 0.06, 3.8, 0, mats.hullDark);
    addRadarDish(body, hl * 0.16, 4.3, 0, 0.68, mats);
    addAntenna(body, -hl * 0.44, 12.6, 0, 5.2, mats);
    const hEmb = getFactionDecalTexture('thanaric', 'emblem');
    for (const s of [-1, 1] as const) {
      addBox(body, L * 0.58, 2.2, hw * 0.34, -hl * 0.08, 3.8, s * hw * 0.44, mats.accent);
      addBox(body, L * 0.54, 0.48, 0.85, -hl * 0.08, 4.95, s * hw * 0.58, mats.trim);
      addRadiatorFin(body, -hl * 0.58, 3.6, s * hw * 0.56, L * 0.18, 3.4, mats);
      addWindowStrip(body, -hl * 0.06, 0.8, s * hw * 0.86, L * 0.42, 6, mats, 0.55);
      addDecalPlate(body, hEmb, 5.4, 5.4, hl * 0.28, 4.95, s * hw * 0.44);
      addEngineNozzle(body, -hl, 0.1, s * hw * 0.34, 2.45, 5.4, mats, glows);
    }
    addBridgeTower(body, -hl * 0.42, 4.0, 0, 12, 10, 7.6, mats);
    return;
  }

  if (id === 'praetor') {
    // Hero-grade Thanaric split-prow Gauss ram cruiser: crimson flank armor, gold rail jaws, coil ribs, casemates & decals
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl * 0.86, hw * 0.58],
          [hl * 0.36, hw * 0.88],
          [-hl * 0.72, hw * 0.96],
          [-hl, hw * 0.66],
          [-hl, 0],
        ],
        8.6,
        1.2,
        1.0
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.80, 4.0, hw * 1.24, -hl * 0.04, -4.2, mats);
    // Heavy twin armored Gauss accelerator jaws with gold trim rails & glowing coil rings
    const pEmb = getFactionDecalTexture('thanaric', 'emblem');
    const pChev = getHullMarkingStripTexture('chevron', 'thanaric');
    for (const s of [-1, 1] as const) {
      addBox(body, L * 0.60, 4.4, hw * 0.36, hl * 0.50, 1.8, s * hw * 0.36, mats.hullDark);
      addBox(body, L * 0.54, 1.0, 2.0, hl * 0.54, 4.2, s * hw * 0.36, mats.trim);
      addBox(body, L * 0.48, 0.9, hw * 0.24, -hl * 0.44, 5.2, s * hw * 0.68, mats.accent);
      addBox(body, L * 0.46, 0.48, 0.95, -hl * 0.44, 5.7, s * hw * 0.82, mats.trim);
      addBox(body, L * 0.36, 1.8, hw * 0.22, hl * 0.08, 4.6, s * hw * 0.68, mats.accent);
      addRadiatorFin(body, -hl * 0.64, 5.2, s * hw * 0.72, L * 0.18, 4.6, mats);
      addBroadsideCasemates(body, -hl * 0.46, hl * 0.28, 1.0, hw * 0.94, 4, 0.96, mats);
      addWindowStrip(body, -hl * 0.14, 1.0, s * hw * 0.95, L * 0.48, 8, mats, 0.64);
      addDecalPlate(body, pEmb, 6.8, 6.8, -hl * 0.58, 5.68, s * hw * 0.68);
      addDecalPlate(body, pChev, 16, 3.0, hl * 0.08, 5.55, s * hw * 0.68);
      addEngineNozzle(body, -hl, 0.3, s * hw * 0.42, 3.5, 7.4, mats, glows);
    }
    addBox(body, L * 0.64, 1.8, hw * 0.20, hl * 0.46, 2.8, 0, mats.energyAccent);
    for (const cx of [hl * 0.24, hl * 0.44, hl * 0.64]) {
      addBox(body, 2.6, 2.8, hw * 0.42, cx, 3.2, 0, mats.turretMetal);
    }
    addBridgeTower(body, -hl * 0.44, 5.4, 0, 18, 14, 11, mats);
    addRadarDish(body, -hl * 0.08, 5.45, 0, 0.84, mats);
    return;
  }

  if (id === 'striker') {
    // Sleek sculpted Vanati pentagonal missile salvo cruiser: coamed VLS silo decks, holo-dome bridge, trim rails & decals
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.24],
          [hl * 0.42, hw * 0.92],
          [-hl * 0.48, hw * 0.98],
          [-hl, hw * 0.68],
          [-hl, 0],
        ],
        8.2,
        1.15,
        1.0
      ),
      mats.hull
    );
    body.add(hull);
    addVentralKeel(body, L * 0.74, 3.6, hw * 1.14, -hl * 0.06, -4.0, mats);
    addBox(body, L * 0.74, 2.0, hw * 0.34, -hl * 0.04, 4.8, 0, mats.hullDark);
    addBox(body, L * 0.66, 0.5, 1.0, hl * 0.02, 5.85, 0, mats.trim);
    const sEmb = getFactionDecalTexture('vanati', 'emblem');
    const sWarn = getHullMarkingStripTexture('reactor_warn', 'vanati');
    addDecalPlate(body, sWarn, 3.6, hw * 0.82, hl * 0.40, 5.12, 0, Math.PI / 2);
    for (const s of [-1, 1] as const) {
      // Recessed framed VLS launch deck coaming
      addBox(body, L * 0.54, 1.4, hw * 0.44, hl * 0.02, 4.6, s * hw * 0.56, mats.hullDark);
      addBox(body, L * 0.54, 0.45, 0.85, hl * 0.02, 5.32, s * hw * 0.78, mats.trim);
      for (let m = 0; m < 4; m++) {
        const mx = -hl * 0.16 + m * (L * 0.12);
        addBox(body, 4.8, 0.55, 4.0, mx, 5.35, s * hw * 0.56, mats.hullDark);
        addBox(body, 3.6, 0.75, 2.9, mx, 5.55, s * hw * 0.56, mats.energyAccent);
      }
      addRadiatorFin(body, -hl * 0.62, 4.8, s * hw * 0.74, L * 0.16, 4.0, mats);
      addBroadsideCasemates(body, -hl * 0.40, hl * 0.24, 0.8, hw * 0.94, 3, 0.85, mats);
      addWindowStrip(body, -hl * 0.08, 1.0, s * hw * 0.96, L * 0.46, 8, mats, 0.6);
      addDecalPlate(body, sEmb, 6.4, 6.4, -hl * 0.54, 5.2, s * hw * 0.66);
      addEngineNozzle(body, -hl, 0.2, s * hw * 0.46, 3.2, 6.8, mats, glows);
      addEngineNozzle(body, -hl, 0.2, s * hw * 0.18, 3.0, 6.4, mats, glows);
    }
    addVanatiDomeBridge(body, -hl * 0.44, 5.6, 0, 1.0, mats, glows);
    addRadarDish(body, hl * 0.36, 5.8, 0, 0.76, mats);
    return;
  }

  if (id === 'bastion') {
    // Sleek high-detail Vanati catamaran repair tender: armored alabaster arms, glowing repair ring, gantry trusses & holo-dome bridge
    const hull = new THREE.Mesh(
      makeExtrudedSymHull(
        [
          [hl, hw * 0.96],
          [-hl * 0.84, hw * 0.98],
          [-hl, hw * 0.74],
          [-hl, 0],
        ],
        7.6,
        1.1,
        0.95
      ),
      mats.hullDark
    );
    body.add(hull);
    addVentralKeel(body, L * 0.72, 3.2, hw * 1.18, -hl * 0.08, -3.8, mats);
    const bEmb = getFactionDecalTexture('vanati', 'emblem');
    const bCrest = getShipRoleEmblemTexture('repair', 'vanati');
    for (const s of [-1, 1] as const) {
      // Sculpted alabaster flank repair boom arms with angled shields, trim rails & conduit strips
      addBox(body, L * 0.92, 3.6, hw * 0.46, 0, 4.2, s * hw * 0.70, mats.hull);
      addBox(body, L * 0.68, 0.65, hw * 0.22, -hl * 0.04, 6.08, s * hw * 0.70, mats.energyAccent);
      addBox(body, L * 0.82, 0.48, 0.85, 0, 6.1, s * hw * 0.92, mats.trim);
      addBox(body, 6.5, 4.8, hw * 0.48, hl * 0.86, 3.8, s * hw * 0.70, mats.accent);
      addRadiatorFin(body, -hl * 0.62, 5.8, s * hw * 0.78, L * 0.16, 3.8, mats);
      addWindowStrip(body, -hl * 0.02, 0.8, s * hw * 0.99, L * 0.56, 9, mats, 0.56);
      addDecalPlate(body, bEmb, 5.8, 5.8, -hl * 0.54, 6.12, s * hw * 0.70);
      addDecalPlate(body, bCrest, 5.6, 5.6, hl * 0.56, 6.12, s * hw * 0.70);
      addEngineNozzle(body, -hl, 0.2, s * hw * 0.54, 3.0, 6.2, mats, glows);
    }
    // Dual overhead industrial repair gantry crane arches + 4 emitter pylons around cyan core
    for (const gx of [hl * 0.18, -hl * 0.12]) {
      addBox(body, 6.0, 2.0, hw * 1.44, gx, 6.9, 0, mats.turretMetal);
      addBox(body, 3.2, 0.45, hw * 1.48, gx, 7.95, 0, mats.trim);
    }
    const repRing = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.36, 1.2, 8, 24), mats.energyAccent);
    repRing.rotation.x = Math.PI / 2;
    repRing.position.set(hl * 0.16, 4.6, 0);
    body.add(repRing);
    glows.push(repRing);
    const repOuter = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.46, 0.45, 8, 24), mats.trim);
    repOuter.rotation.x = Math.PI / 2;
    repOuter.position.set(hl * 0.16, 4.75, 0);
    body.add(repOuter);
    const repCore = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 12), mats.energyAccent);
    repCore.position.set(hl * 0.16, 4.8, 0);
    body.add(repCore);
    glows.push(repCore);
    addVanatiDomeBridge(body, -hl * 0.48, 4.8, 0, 1.0, mats, glows);
    addRadarDish(body, -hl * 0.76, 4.8, 0, 0.74, mats);
    return;
  }

  // --- BOMBERS (Sculpted Multi-Part Heavy Twin-Boom vs Armored Torpedo Delta) ---
  if (unit.shipClass === 'bomber') {
    if (id === 'aquilus') {
      const center = new THREE.Mesh(
        makeExtrudedSymHull(
          [
            [hl, hw * 0.22],
            [hl * 0.35, hw * 0.52],
            [-hl * 0.58, hw * 0.48],
            [-hl * 0.68, 0],
          ],
          3.0,
          0.45,
          0.4
        ),
        mats.hull
      );
      body.add(center);
      addBox(body, 5.2, 0.75, 2.8, hl * 0.32, 1.48, 0, mats.hullDark);
      addBox(body, 4.4, 1.4, 2.3, hl * 0.34, 1.9, 0, mats.cockpit);
      addBox(body, L * 0.44, 1.8, hw * 1.62, -hl * 0.14, 0.2, 0, mats.hullDark);
      addBox(body, L * 0.18, 0.42, hw * 1.4, -hl * 0.14, 1.15, 0, mats.trim);
      for (const s of [-1, 1] as const) {
        const boom = new THREE.Mesh(
          makeExtrudedPolyXZ(
            [
              [hl * 0.48, s * hw * 0.62],
              [hl * 0.18, s * hw * 0.98],
              [-hl * 0.90, s * hw * 0.95],
              [-hl * 0.94, s * hw * 0.58],
            ],
            2.4,
            0.35
          ),
          mats.accent
        );
        body.add(boom);
        addBox(body, 4.0, 0.85, 1.6, hl * 0.18, 1.35, s * hw * 0.76, mats.energyAccent);
        const fin = addBox(body, 3.8, 2.2, 0.42, -hl * 0.68, 1.8, s * hw * 0.78, mats.hullDark);
        fin.rotation.x = s * 0.24;
        addEngineNozzle(body, -hl * 0.90, 0, s * hw * 0.76, 1.8, 4.2, mats, glows);
      }
      return;
    }
    // Reaper: Sculpted beveled Vanati heavy torpedo delta bomber with dorsal spine, wingtip fins & armored bomb pods
    const wing = new THREE.Mesh(
      makeExtrudedSymHull([[hl, 0], [hl * 0.32, hw * 0.54], [-hl * 0.62, hw * 1.06], [-hl, hw * 0.50], [-hl * 0.76, 0]], 2.8, 0.5, 0.42),
      mats.hullDark
    );
    body.add(wing);
    // Crisp alabaster upper armor carapace & dorsal bomb-bay spine
    const cap = new THREE.Mesh(
      makeExtrudedSymHull([[hl * 0.76, 0], [hl * 0.24, hw * 0.34], [-hl * 0.56, hw * 0.48], [-hl * 0.72, 0]], 1.1, 0.24, 0.2),
      mats.hull
    );
    cap.position.y = 1.6;
    body.add(cap);
    addBox(body, 5.4, 0.68, 3.0, hl * 0.22, 1.95, 0, mats.hullDark);
    addBox(body, 4.6, 1.45, 2.4, hl * 0.24, 2.35, 0, mats.cockpit);
    addBox(body, 6.2, 0.42, 0.75, -hl * 0.36, 2.25, 0, mats.trim);
    for (const s of [-1, 1] as const) {
      addBox(body, L * 0.42, 0.42, 1.15, -hl * 0.16, 1.5, s * hw * 0.62, mats.accent);
      const wingFin = addBox(body, 4.8, 2.8, 0.45, -hl * 0.58, 1.75, s * hw * 0.92, mats.hull);
      wingFin.rotation.x = s * 0.36;
      addBox(body, 3.0, 0.4, 0.48, -hl * 0.62, 2.85, s * hw * 1.0, mats.energyAccent);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 6.8, 8), mats.hull);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(-hl * 0.04, -1.65, s * hw * 0.54);
      body.add(pod);
      const bomb = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 5.0, 6, 8), mats.energyAccent);
      bomb.rotation.z = Math.PI / 2;
      bomb.position.set(hl * 0.06, -1.65, s * hw * 0.54);
      body.add(bomb);
      glows.push(bomb);
      addEngineNozzle(body, -hl * 0.88, 0.1, s * hw * 0.34, 1.58, 3.7, mats, glows);
    }
    return;
  }

  // --- INTERCEPTORS & SPECIAL FIGHTERS (Sleek & Razor-Sharp Multi-Part Craft!) ---
  if (unit.shipClass === 'interceptor' || id === 'spectre' || id === 'revenant') {
    if (id === 'vulture') {
      // Razor Thanaric inverted-chevron interceptor
      const dart = new THREE.Mesh(
        makeExtrudedSymHull(
          [
            [hl, 0],
            [hl * 0.36, hw * 0.26],
            [hl * 0.62, hw * 0.96],
            [-hl * 0.24, hw * 0.86],
            [-hl * 0.84, hw * 0.34],
            [-hl, 0],
          ],
          2.0,
          0.32,
          0.26
        ),
        mats.hullDark
      );
      body.add(dart);
      addBox(body, 4.8, 0.55, 2.2, hl * 0.16, 1.15, 0, mats.hullDark);
      addBox(body, 4.2, 1.15, 1.8, hl * 0.18, 1.45, 0, mats.cockpit);
      for (const s of [-1, 1] as const) {
        addBox(body, L * 0.40, 0.5, 1.1, hl * 0.18, 1.18, s * hw * 0.62, mats.accent);
        addBox(body, L * 0.32, 0.34, 0.6, -hl * 0.18, 1.12, s * hw * 0.48, mats.trim);
        const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 6.8, 6), mats.turretMetal);
        cannon.rotation.z = Math.PI / 2;
        cannon.position.set(hl * 0.72, 0.15, s * hw * 0.86);
        body.add(cannon);
        addEngineNozzle(body, -hl * 0.76, 0, s * hw * 0.22, 1.05, 2.6, mats, glows);
      }
      return;
    }

    if (id === 'phantom') {
      // Completely redesigned sleek needle-nose Vanati razor delta interceptor (NO boxy square tile!)
      const fuse = new THREE.Mesh(
        makeExtrudedSymHull(
          [
            [hl * 1.18, 0],
            [hl * 0.46, hw * 0.22],
            [-hl * 0.56, hw * 0.28],
            [-hl * 0.96, hw * 0.14],
            [-hl * 0.96, 0],
          ],
          1.95,
          0.3,
          0.26
        ),
        mats.hull
      );
      body.add(fuse);
      addBox(body, L * 0.52, 0.62, 1.3, -hl * 0.18, 1.15, 0, mats.hullDark);
      addBox(body, 4.6, 0.55, 1.9, hl * 0.18, 1.08, 0, mats.hullDark);
      addBox(body, 3.8, 1.05, 1.5, hl * 0.22, 1.38, 0, mats.cockpit);
      addBox(body, 3.6, 0.28, 0.5, hl * 0.82, 0.98, 0, mats.trim);
      for (const s of [-1, 1] as const) {
        // Dramatic swept arrowhead wing blades with dark root & cyan leading strip
        const wing = new THREE.Mesh(
          makeExtrudedPolyXZ([[hl * 0.24, s * hw * 0.22], [-hl * 0.42, s * hw * 1.04], [-hl * 0.82, s * hw * 0.92], [-hl * 0.54, s * hw * 0.24]], 0.62, 0.14),
          mats.hull
        );
        body.add(wing);
        addBox(body, L * 0.36, 0.32, 0.55, -hl * 0.28, 0.42, s * hw * 0.62, mats.energyAccent);
        addBox(body, 3.6, 0.72, 0.85, -hl * 0.44, 0.1, s * hw * 0.96, mats.hullDark);
        // Sleek outward-canted twin V-tail stabilizers
        const tail = addBox(body, 4.4, 2.7, 0.40, -hl * 0.72, 1.5, s * hw * 0.28, mats.hullDark);
        tail.rotation.x = s * 0.50;
        addBox(body, 2.6, 0.38, 0.44, -hl * 0.76, 2.65, s * hw * 0.38, mats.energyAccent);
        addEngineNozzle(body, -hl * 0.96, 0, s * hw * 0.18, 1.05, 2.9, mats, glows);
      }
      return;
    }

    if (id === 'spectre') {
      // Razor faceted EMP stealth strike fighter with layered dark/slate plates, violet emitter blades & canted tails
      const star = new THREE.Mesh(
        makeExtrudedSymHull(
          [[hl * 1.08, 0], [hl * 0.28, hw * 0.38], [hl * 0.14, hw * 1.06], [-hl * 0.56, hw * 0.76], [-hl * 0.38, hw * 0.28], [-hl * 0.90, 0]],
          1.95, 0.32, 0.28
        ),
        mats.hullDark
      );
      body.add(star);
      const ridge = new THREE.Mesh(
        makeExtrudedSymHull([[hl * 0.78, 0], [hl * 0.16, hw * 0.24], [-hl * 0.42, hw * 0.22], [-hl * 0.64, 0]], 0.78, 0.16, 0.14),
        mats.hull
      );
      ridge.position.y = 1.1;
      body.add(ridge);
      const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.85, 5.8, 8), mats.empGlow);
      stinger.rotation.z = -Math.PI / 2;
      stinger.position.set(hl * 1.10, 0.2, 0);
      body.add(stinger);
      glows.push(stinger);
      addBox(body, 4.4, 1.15, 1.9, hl * 0.18, 1.48, 0, mats.cockpit);
      for (const s of [-1, 1] as const) {
        addBox(body, 4.4, 0.42, 0.95, hl * 0.04, 1.1, s * hw * 0.62, mats.empGlow);
        addBox(body, 3.6, 0.34, 0.58, -hl * 0.22, 1.08, s * hw * 0.84, mats.trim);
        const fin = addBox(body, 3.8, 2.1, 0.4, -hl * 0.50, 1.5, s * hw * 0.46, mats.hull);
        fin.rotation.x = s * 0.44;
        addEngineNozzle(body, -hl * 0.66, 0, s * hw * 0.24, 1.05, 2.7, mats, glows);
      }
      return;
    }

    // Revenant: sleek heavy armored Vanati twin-wing escort fighter with framed canopy, nacelles & cyan shield vanes
    const fuse = new THREE.Mesh(
      makeExtrudedSymHull([[hl * 1.08, 0], [hl * 0.38, hw * 0.38], [-hl * 0.74, hw * 0.46], [-hl, hw * 0.22], [-hl, 0]], 2.8, 0.36, 0.34),
      mats.hull
    );
    body.add(fuse);
    addBox(body, L * 0.48, 0.82, hw * 0.24, -hl * 0.16, 1.65, 0, mats.hullDark);
    addBox(body, 5.2, 0.62, 2.5, hl * 0.18, 1.45, 0, mats.hullDark);
    addBox(body, 4.4, 1.25, 2.0, hl * 0.22, 1.82, 0, mats.cockpit);
    for (const s of [-1, 1] as const) {
      const wing = new THREE.Mesh(
        makeExtrudedPolyXZ([[hl * 0.32, s * hw * 0.32], [-hl * 0.18, s * hw * 1.04], [-hl * 0.86, s * hw * 0.88], [-hl * 0.62, s * hw * 0.32]], 0.95, 0.18),
        mats.accent
      );
      body.add(wing);
      addBox(body, L * 0.42, 0.48, 0.88, -hl * 0.26, 0.72, s * hw * 0.84, mats.energyAccent);
      // Outboard heavy wing-root nacelle & twin cannons
      addBox(body, L * 0.50, 1.35, 1.45, -hl * 0.24, 0.25, s * hw * 0.64, mats.hullDark);
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 6.4, 6), mats.turretMetal);
      cannon.rotation.z = Math.PI / 2;
      cannon.position.set(hl * 0.42, 0.25, s * hw * 0.64);
      body.add(cannon);
      const fin = addBox(body, 4.2, 2.5, 0.44, -hl * 0.68, 1.65, s * hw * 0.42, mats.hullDark);
      fin.rotation.x = s * 0.36;
      addEngineNozzle(body, -hl * 0.88, 0, s * hw * 0.28, 1.48, 3.0, mats, glows);
    }
    return;
  }

  // Fallback for any unexpected unit id
  const thick = unit.shipClass === 'capital' ? 10 : unit.shipClass === 'cruiser' ? 7.2 : unit.shipClass === 'frigate' ? 5.0 : 3.8;
  const mainHull = new THREE.Mesh(
    makeExtrudedSymHull([[hl, 0], [hl * 0.52, hw * 0.48], [-hl * 0.72, hw * 0.84], [-hl, hw * 0.48], [-hl, 0]], thick, thick * 0.14, thick * 0.12),
    mats.hull
  );
  body.add(mainHull);
  addEngineNozzle(body, -hl, 0, -hw * 0.24, thick * 0.38, 4.5, mats, glows);
  addEngineNozzle(body, -hl, 0, hw * 0.24, thick * 0.38, 4.5, mats, glows);
}

/**
 * Merges static opaque meshes sharing the exact same material reference inside `group`,
 * skipping any subtree rooted in `skipRoots` (animated turrets, barrels, glows, afterburners).
 * Cuts capital ship draw calls by ~80% while preserving UVs, normals, PBR maps, and shadows.
 */
function mergeStaticMeshesInGroup(group: THREE.Group, skipRoots: Set<THREE.Object3D>): void {
  group.updateMatrixWorld(true);
  const invGroupWorld = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== group) {
      if (skipRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const buckets = new Map<THREE.Material, THREE.Mesh[]>();
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
    if (isSkipped(obj)) return;
    if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight) return;
    if (Array.isArray(obj.material)) return;
    const mat = obj.material as THREE.Material & {
      isShaderMaterial?: boolean;
      blending?: THREE.Blending;
      transparent?: boolean;
      depthWrite?: boolean;
      opacity?: number;
    };
    if (!mat || mat.isShaderMaterial) return;
    if (mat.blending === THREE.AdditiveBlending || mat.depthWrite === false) return;
    if (mat.transparent && (mat.opacity ?? 1) < 0.99) return;
    if (!obj.geometry.getAttribute('position')) return;

    relMat.multiplyMatrices(invGroupWorld, obj.matrixWorld);
    // Preserve winding order by leaving negatively scaled (mirrored) meshes untouched
    if (relMat.determinant() <= 0) return;

    let list = buckets.get(mat);
    if (!list) {
      list = [];
      buckets.set(mat, list);
    }
    list.push(obj);
  });

  const mergedMeshes: THREE.Mesh[] = [];
  for (const [mat, meshes] of buckets.entries()) {
    if (meshes.length < 2) continue;

    const geos: THREE.BufferGeometry[] = [];
    for (const m of meshes) {
      relMat.multiplyMatrices(invGroupWorld, m.matrixWorld);
      const cloned = m.geometry.clone();
      cloned.applyMatrix4(relMat);
      const nonIdx = cloned.index ? cloned.toNonIndexed() : cloned;
      if (nonIdx !== cloned) cloned.dispose();
      if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
      const count = nonIdx.getAttribute('position').count;
      if (!nonIdx.getAttribute('uv')) {
        nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      for (const key of Object.keys(nonIdx.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'uv') {
          nonIdx.deleteAttribute(key);
        }
      }
      geos.push(nonIdx);
    }

    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const out = new THREE.Mesh(merged, mat);
    out.castShadow = meshes[0].castShadow;
    out.receiveShadow = meshes[0].receiveShadow;
    out.renderOrder = meshes[0].renderOrder;
    mergedMeshes.push(out);

    for (const m of meshes) {
      m.parent?.remove(m);
      if (!m.geometry.userData?.shared) {
        m.geometry.dispose();
      }
    }
  }

  for (const out of mergedMeshes) {
    group.add(out);
  }
}

let cachedShipVcStdMat: THREE.MeshStandardMaterial | null = null;
let cachedShipVcBasicMat: THREE.MeshBasicMaterial | null = null;
let cachedShipVcTurretMat: THREE.MeshStandardMaterial | null = null;

function getShipVertexColorMaterials(): {
  hullStd: THREE.MeshStandardMaterial;
  turretStd: THREE.MeshStandardMaterial;
  glowBasic: THREE.MeshBasicMaterial;
} {
  if (!cachedShipVcStdMat) {
    const hullMaps = getShipHullMaps(4);
    cachedShipVcStdMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughnessMap: hullMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.46,
      side: THREE.DoubleSide,
    });
    cachedShipVcStdMat.userData.shared = true;
  }
  if (!cachedShipVcTurretMat) {
    cachedShipVcTurretMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.64,
      side: THREE.DoubleSide,
    });
    cachedShipVcTurretMat.userData.shared = true;
  }
  if (!cachedShipVcBasicMat) {
    cachedShipVcBasicMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    cachedShipVcBasicMat.userData.shared = true;
  }
  return {
    hullStd: cachedShipVcStdMat,
    turretStd: cachedShipVcTurretMat,
    glowBasic: cachedShipVcBasicMat,
  };
}

/**
 * Collapses multiple solid-color meshes into one vertex-colored mesh sharing `targetMat`.
 * Reduces capital ship draw calls dramatically (~20× fewer than unbatched) while preserving exact painted colors.
 */
function mergeVertexColoredMeshesInGroup(
  group: THREE.Group,
  skipRoots: Set<THREE.Object3D>,
  predicate: (mesh: THREE.Mesh, mat: THREE.Material) => boolean,
  targetMat: THREE.Material,
  castShadow: boolean,
  receiveShadow: boolean,
  tagUserData?: Record<string, boolean>
): THREE.Mesh | null {
  group.updateMatrixWorld(true);
  const invGroupWorld = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== group) {
      if (skipRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const sources: THREE.Mesh[] = [];
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
    if (isSkipped(obj)) return;
    if (Array.isArray(obj.material) || !obj.material) return;
    if (!obj.geometry.getAttribute('position')) return;
    if (!predicate(obj, obj.material)) return;
    relMat.multiplyMatrices(invGroupWorld, obj.matrixWorld);
    if (relMat.determinant() <= 0) return;
    sources.push(obj);
  });

  if (sources.length < 2) return null;

  const geos: THREE.BufferGeometry[] = [];
  for (const m of sources) {
    relMat.multiplyMatrices(invGroupWorld, m.matrixWorld);
    const cloned = m.geometry.clone();
    cloned.applyMatrix4(relMat);
    const nonIdx = cloned.index ? cloned.toNonIndexed() : cloned;
    if (nonIdx !== cloned) cloned.dispose();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    const count = nonIdx.getAttribute('position').count;
    if (!nonIdx.getAttribute('uv')) {
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    const existingColor = nonIdx.getAttribute('color');
    const col = (m.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
    const colors = new Float32Array(count * 3);
    if (existingColor && existingColor.count === count) {
      for (let i = 0; i < count; i++) {
        colors[i * 3] = existingColor.getX(i) * col.r;
        colors[i * 3 + 1] = existingColor.getY(i) * col.g;
        colors[i * 3 + 2] = existingColor.getZ(i) * col.b;
      }
    } else {
      for (let i = 0; i < count; i++) {
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
    }
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(nonIdx);
  }

  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;

  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  const out = new THREE.Mesh(merged, targetMat);
  out.castShadow = castShadow;
  out.receiveShadow = receiveShadow;
  if (tagUserData) Object.assign(out.userData, tagUserData);
  group.add(out);

  for (const m of sources) {
    m.parent?.remove(m);
    if (!m.geometry.userData?.shared) {
      m.geometry.dispose();
    }
  }
  return out;
}

/** Merges all afterburner cones on a ship into 1 outer + 1 inner anchored shader mesh (2 draw calls total!). */
function mergeShipAfterburners(
  body: THREE.Group,
  afterburners: AfterburnerConeRef[]
): AfterburnerConeRef[] {
  if (afterburners.length <= 1) return afterburners;
  body.updateMatrixWorld(true);
  const invBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const anchorPos = new THREE.Vector3();

  const buildLayer = (isInner: boolean, mat: THREE.ShaderMaterial): THREE.Mesh | null => {
    const geos: THREE.BufferGeometry[] = [];
    for (const ab of afterburners) {
      const child = ab.pivot.children[isInner ? 1 : 0] as THREE.Mesh | undefined;
      if (!child || !child.isMesh || !child.geometry) continue;
      anchorPos.setFromMatrixPosition(ab.pivot.matrixWorld).applyMatrix4(invBody);
      relMat.multiplyMatrices(invBody, child.matrixWorld);
      const cloned = child.geometry.clone();
      cloned.applyMatrix4(relMat);
      const nonIdx = cloned.index ? cloned.toNonIndexed() : cloned;
      if (nonIdx !== cloned) cloned.dispose();
      if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
      const count = nonIdx.getAttribute('position').count;
      const anchors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        anchors[i * 3] = anchorPos.x;
        anchors[i * 3 + 1] = anchorPos.y;
        anchors[i * 3 + 2] = anchorPos.z;
      }
      for (const key of Object.keys(nonIdx.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'uv') {
          nonIdx.deleteAttribute(key);
        }
      }
      nonIdx.setAttribute('aAnchor', new THREE.BufferAttribute(anchors, 3));
      geos.push(nonIdx);
    }
    if (geos.length === 0) return null;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) return null;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.userData.isAfterburner = true;
    mesh.renderOrder = isInner ? 4 : 3;
    return mesh;
  };

  const outerMat = afterburners[0].outerMat;
  const innerMat = afterburners[0].innerMat;
  const outerMesh = buildLayer(false, outerMat);
  const innerMesh = buildLayer(true, innerMat);
  if (!outerMesh || !innerMesh) {
    outerMesh?.geometry.dispose();
    innerMesh?.geometry.dispose();
    return afterburners;
  }

  const combinedPivot = new THREE.Group();
  combinedPivot.userData.isAfterburner = true;
  combinedPivot.userData.isMergedAfterburner = true;
  combinedPivot.add(outerMesh);
  combinedPivot.add(innerMesh);
  body.add(combinedPivot);

  // Remove old per-nozzle pivots and dispose their redundant ShaderMaterials
  for (let i = 0; i < afterburners.length; i++) {
    const ab = afterburners[i];
    ab.pivot.parent?.remove(ab.pivot);
    if (i > 0) {
      ab.outerMat.dispose();
      ab.innerMat.dispose();
    }
  }

  return [
    {
      pivot: combinedPivot,
      outerMat,
      innerMat,
      baseRadius: 1,
      baseLen: 1,
      phase: afterburners[0].phase,
    },
  ];
}

const shieldGeoTemplateCache = new Map<string, THREE.BufferGeometry>();

export function buildShipModel(unitId: string, overrideFaction?: FactionId): BuiltShipModel {
  const unit = UNITS[unitId] ?? UNITS['mars'];
  const faction = overrideFaction ?? unit.faction;
  const mats = getFactionMaterials(faction);

  // Builders author geometry in unscaled base dimensions; apply imposing capital/warship scaling!
  const shipScale = getUnitScaleFactor(unit);
  const rawUnit: UnitDef = shipScale === 1.0
    ? unit
    : {
        ...unit,
        length: unit.length / shipScale,
        width: unit.width / shipScale,
        radius: unit.radius / shipScale,
      };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const engineGlows: THREE.Mesh[] = [];
  const turrets: ShipTurretRig[] = [];

  if (unitId === 'mars') buildMarsDestroyer(body, mats, engineGlows);
  else if (unitId === 'imperator') buildImperatorDreadnought(body, mats, engineGlows);
  else if (unitId === 'alpha') buildAlphaCarrier(body, mats, engineGlows);
  else if (unitId === 'wasp') buildWaspCorvette(body, mats, engineGlows);
  else if (unitId === 'piercer') buildPiercerFighter(body, mats, engineGlows);
  else if (unitId === 'lynx') buildLynxFighter(body, mats, engineGlows);
  else if (unitId === 'sentinel') buildSentinelCorvette(rawUnit, body, mats, engineGlows);
  else if (unitId === 'stalker') buildStalkerCorvette(rawUnit, body, mats, engineGlows);
  else if (unitId === 'lancer') buildLancerFrigate(rawUnit, body, mats, engineGlows);
  else if (unitId === 'vindicator') buildVindicatorFrigate(rawUnit, body, mats, engineGlows);
  else if (unitId === 'hornet') buildHornetCorvette(rawUnit, body, mats, engineGlows);
  else if (unitId === 'ghost') buildGhostCorvette(rawUnit, body, mats, engineGlows);
  else if (unitId === 'mantis') buildMantisCorvette(rawUnit, body, mats, engineGlows);
  else if (
    DRONOS_SHIP_BUILDERS[unitId] ||
    KURAX_SHIP_BUILDERS[unitId] ||
    XYNTARIA_SHIP_BUILDERS[unitId] ||
    XYNTARIA_CAPITAL_EXPANSION_BUILDERS[unitId] ||
    XYNTARIA_ESCORT_EXPANSION_BUILDERS[unitId] ||
    COMMAND_SHIP_BUILDERS[unitId] ||
    CONCEPT_SHIP_BUILDERS[unitId]
  ) {
    const decalFac: DecalFaction = faction;
    const heroKit: HeroBuilderKit = {
      addEngine: (parent, x, y, z, r, len) => addEngineNozzle(parent, x, y, z, r, len, mats, engineGlows),
      makeExtrudedPolyXZ: (pts, thickness, bevel = 0.8) => makeExtrudedPolyXZ(pts, thickness, bevel),
      makeExtrudedSymHull: (halfPts, thickness, bevelSize = 1.2, bevelThickness = 1.0) =>
        makeExtrudedSymHull(halfPts, thickness, bevelSize, bevelThickness),
      addBridgeTower: (parent, x, yBase, z, len, width, height) =>
        addBridgeTower(parent, x, yBase, z, len, width, height, mats),
      addBroadsideCasemates: (parent, xStart, xEnd, y, zHalf, count, scale = 1.0) =>
        addBroadsideCasemates(parent, xStart, xEnd, y, zHalf, count, scale, mats),
      addRadiatorFin: (parent, x, y, z, len, height) => addRadiatorFin(parent, x, y, z, len, height, mats),
      addRadarDish: (parent, x, y, z, scale = 1.0) => addRadarDish(parent, x, y, z, scale, mats),
      addWindowStrip: (parent, x, y, z, lenX, count, height = 0.65) =>
        addWindowStrip(parent, x, y, z, lenX, count, mats, height),
      addVentralKeel: (parent, len, depth, width, x, yTop) => addVentralKeel(parent, len, depth, width, x, yTop, mats),
      addDecalPlate: (parent, tex, w, d, x, y, z, rotY = 0, opaque = false) =>
        addDecalPlate(parent, tex, w, d, x, y, z, rotY, opaque),
      addSideDecalPlate: (parent, tex, w, h, x, y, z, side) => addSideDecalPlate(parent, tex, w, h, x, y, z, side),
      getFactionDecal: (kind = 'emblem') => getFactionDecalTexture(decalFac, kind),
      getRoleCrest: (role) => getShipRoleEmblemTexture(role, decalFac),
      getStrip: (kind) => getHullMarkingStripTexture(kind, decalFac),
      getHullId: (code, sublabel) => getHullNumberTexture(code, decalFac, sublabel),
      getRunwayTex: (bayCode = '01') => getCarrierRunwayTexture(decalFac, bayCode),
    };
    if (DRONOS_SHIP_BUILDERS[unitId]) {
      DRONOS_SHIP_BUILDERS[unitId](rawUnit, body, mats, engineGlows, heroKit);
    } else if (KURAX_SHIP_BUILDERS[unitId]) {
      KURAX_SHIP_BUILDERS[unitId](rawUnit, body, mats, engineGlows, heroKit);
    } else if (XYNTARIA_SHIP_BUILDERS[unitId]) {
      XYNTARIA_SHIP_BUILDERS[unitId](rawUnit, body, mats, engineGlows, heroKit);
    } else if (XYNTARIA_CAPITAL_EXPANSION_BUILDERS[unitId]) {
      XYNTARIA_CAPITAL_EXPANSION_BUILDERS[unitId](rawUnit, body, mats, engineGlows, heroKit);
    } else if (XYNTARIA_ESCORT_EXPANSION_BUILDERS[unitId]) {
      XYNTARIA_ESCORT_EXPANSION_BUILDERS[unitId](rawUnit, body, mats, engineGlows, heroKit);
    } else if (COMMAND_SHIP_BUILDERS[unitId]) {
      COMMAND_SHIP_BUILDERS[unitId](rawUnit, body, mats, heroKit);
    } else {
      CONCEPT_SHIP_BUILDERS[unitId](rawUnit, body, mats, engineGlows, heroKit);
    }
  }
  else buildGenericUnitSilhouette(rawUnit, body, mats, engineGlows);

  // Mount real rotating 3D turrets matching unit.hardpoints (in body's unscaled local space)
  const conceptTurretY =
    getCommandShipTurretDeckY(unitId) ??
    getDronosShipTurretDeckY(unitId) ??
    getKuraxShipTurretDeckY(unitId) ??
    getXyntariaShipTurretDeckY(unitId) ??
    getXyntariaCapitalExpansionTurretDeckY(unitId) ??
    getXyntariaEscortExpansionTurretDeckY(unitId) ??
    getConceptShipTurretDeckY(unitId);
  const baseTurretY =
    conceptTurretY ??
    (unit.shipClass === 'base'
      ? 14
      : unit.shipClass === 'structure'
      ? 9
      : unit.shipClass === 'capital'
      ? 7.2
      : unit.shipClass === 'cruiser'
      ? 5.2
      : unit.shipClass === 'frigate'
      ? 3.6
      : 2.6);

  // Collect solid hull meshes once so every turret seats flush onto its actual 3D flat deck surface
  body.updateMatrixWorld(true);
  const deckMeshes: THREE.Mesh[] = [];
  const deckSizes = new Map<THREE.Object3D, THREE.Vector3>();
  body.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight || obj.userData?.isNonDeck) return;
    const mat = obj.material as THREE.Material & { transparent?: boolean; opacity?: number; depthWrite?: boolean };
    if (mat?.blending === THREE.AdditiveBlending) return;
    if (mat?.transparent && mat.opacity !== undefined && mat.opacity <= 0.35) return;
    if (mat?.depthWrite === false) return;
    const b = new THREE.Box3().setFromObject(obj);
    if (!Number.isFinite(b.min.x)) return;
    deckSizes.set(obj, b.getSize(new THREE.Vector3()));
    deckMeshes.push(obj);
  });
  const turretRay = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const rayDown = new THREE.Vector3(0, -1, 0);
  const worldNormal = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();

  const sampleDeckY = (tx: number, tz: number, baseRad: number, fallbackY: number): number => {
    if (deckMeshes.length === 0) return fallbackY;
    const savedSides: THREE.Side[] = [];
    for (let i = 0; i < deckMeshes.length; i++) {
      const m = deckMeshes[i].material as THREE.Material & { side?: THREE.Side };
      savedSides.push(m.side ?? THREE.FrontSide);
      m.side = THREE.DoubleSide;
    }
    rayOrigin.set(tx, 200, tz);
    turretRay.set(rayOrigin, rayDown);
    const hits = turretRay.intersectObjects(deckMeshes, false);
    for (let i = 0; i < deckMeshes.length; i++) {
      const m = deckMeshes[i].material as THREE.Material & { side?: THREE.Side };
      m.side = savedSides[i];
    }
    if (hits.length === 0) return fallbackY;

    // Prefer a horizontal armored deck surface (skipping skinny decorative trim strips & steep walls, keeping gun spines)
    for (const h of hits) {
      const sz = deckSizes.get(h.object);
      if (sz) {
        const minW = Math.min(sz.x, sz.z);
        if (minW < 2.2) continue;
        if (sz.y < 1.0 && minW < Math.max(3.0, baseRad * 0.95)) continue;
      }
      if (h.face) {
        normalMat.getNormalMatrix(h.object.matrixWorld);
        worldNormal.copy(h.face.normal).applyMatrix3(normalMat).normalize();
        if (Math.abs(worldNormal.y) < 0.65) continue;
      }
      return h.point.y - 0.08;
    }
    return hits[0].point.y - 0.08;
  };

  unit.hardpoints.forEach((hp, idx) => {
    if (!hp.hasTurret || unit.isStarfighter) return;
    const weaponDef = WEAPONS[hp.weaponId];
    const weaponKind: WeaponKind = weaponDef?.kind ?? 'plasma';
    const tSize =
      hp.weaponId.includes('heavy') || hp.weaponId.includes('siege') || hp.weaponId.includes('super') || (weaponDef?.turretSize ?? 0) >= 8
        ? 3.1
        : hp.weaponId.includes('medium') || hp.weaponId.includes('ion') || hp.weaponId.includes('missile') || (weaponDef?.turretSize ?? 0) >= 5
        ? 2.35
        : 1.72;
    const twin =
      (weaponDef?.burstCount ?? 1) >= 2 ||
      hp.weaponId.includes('plasma') ||
      hp.weaponId.includes('flak') ||
      hp.weaponId.includes('railgun') ||
      hp.weaponId.includes('dual') ||
      hp.weaponId.includes('twin');
    const rig =
      faction === 'kurax'
        ? buildKuraxTurretMesh(tSize, weaponKind, twin, weaponDef?.color)
        : buildTurretMesh(tSize, weaponKind, twin, mats, weaponDef?.color);
    const tx = hp.x / shipScale;
    const tz = hp.y / shipScale;
    const seatedY = sampleDeckY(tx, tz, tSize * 1.12, baseTurretY);
    rig.pivot.position.set(tx, seatedY, tz);
    body.add(rig.pivot);
    turrets.push({
      pivot: rig.pivot,
      barrelGroup: rig.barrelGroup,
      hardpointIndex: idx,
      muzzleLocalDist: rig.muzzleDist * shipScale,
      localOffset: new THREE.Vector3(hp.x, (seatedY + tSize * 0.68) * shipScale, hp.y),
    });
  });

  // Clean symmetric port/starboard navigation beacons & unique crisp class decals on non-hero warships
  if (!unit.isStarfighter) {
    if (faction !== 'kurax') addHullNavLights(body, rawUnit, mats);
    const heroWithDecals =
      unitId === 'mars' ||
      unitId === 'imperator' ||
      unitId === 'alpha' ||
      unitId === 'aurelius' ||
      unitId === 'revered' ||
      Boolean(COMMAND_SHIP_BUILDERS[unitId]) ||
      Boolean(CONCEPT_SHIP_BUILDERS[unitId]) ||
      faction === 'xyntaria' ||
      faction === 'dronos' ||
      faction === 'kurax';
    if (!heroWithDecals && unit.shipClass !== 'base' && unit.shipClass !== 'structure') {
      const dFac: DecalFaction = faction;
      const roleCrest = getShipRoleEmblemTexture(getHullRole(unitId), dFac);
      const idTex = getHullNumberTexture(getHullCode(unitId), dFac, getHullSublabel(unitId));
      // Place decals directly flush onto solid flat armor decks & broadsides matching each reworked hull
      const topY = idToTopY(unitId, unit.shipClass);
      const rw = rawUnit.width;
      const rl = rawUnit.length;
      const eSize = Math.min(10.5, Math.max(3.6, rw * 0.22));
      if (unitId === 'xeraphen') {
        for (const s of [-1, 1]) {
          addDecalPlate(body, roleCrest, eSize * 0.78, eSize * 0.78, rl * 0.28, topY + 0.62, s * rw * 0.24);
          addDecalPlate(body, idTex, eSize * 0.88, eSize * 0.44, -rl * 0.36, 7.62, s * rw * 0.34);
          addSideDecalPlate(body, idTex, Math.min(16, rl * 0.16), 5.0, -rl * 0.34, 0.8, s * (rw * 0.47), s as 1 | -1);
        }
      } else if (unitId === 'victrix') {
        for (const s of [-1, 1]) {
          addDecalPlate(body, roleCrest, eSize * 0.82, eSize * 0.82, -rl * 0.04, topY + 0.22, s * rw * 0.29);
          addSideDecalPlate(body, idTex, Math.min(14, rl * 0.16), 5.0, rl * 0.06, 0.8, s * (rw * 0.48), s as 1 | -1);
        }
      } else if (unitId === 'legatus') {
        for (const s of [-1, 1]) {
          addDecalPlate(body, roleCrest, eSize * 0.72, eSize * 0.72, rl * 0.22, 7.12, s * rw * 0.18);
          addSideDecalPlate(body, idTex, Math.min(14, rl * 0.18), 4.6, rl * 0.06, 0.8, s * (rw * 0.49), s as 1 | -1);
        }
        addDecalPlate(body, idTex, eSize * 0.88, eSize * 0.44, rl * 0.10, 7.12, 0);
      } else if (unitId === 'defiler') {
        addDecalPlate(body, roleCrest, eSize * 0.85, eSize * 0.85, rl * 0.06, 7.56, -rw * 0.24);
        addDecalPlate(body, idTex, eSize * 0.95, eSize * 0.48, -rl * 0.08, 7.66, rw * 0.24);
      } else if (unitId === 'zanshin') {
        for (const s of [-1, 1]) {
          addDecalPlate(body, roleCrest, eSize * 0.80, eSize * 0.80, rl * 0.14, 8.74, s * rw * 0.30);
          addDecalPlate(body, idTex, eSize * 0.90, eSize * 0.45, -rl * 0.20, 8.74, s * rw * 0.30);
          addSideDecalPlate(body, idTex, Math.min(15, rl * 0.16), 4.8, -rl * 0.08, 0.8, s * (rw * 0.49), s as 1 | -1);
        }
      } else if (unitId === 'zanshin_carrier') {
        addDecalPlate(body, getCarrierRunwayTexture('vanati', '06'), rl * 0.34, rw * 0.18, rl * 0.16, 6.53, 0, 0, true);
        addDecalPlate(body, getCarrierRunwayTexture('vanati', '06'), rl * 0.22, rw * 0.18, -rl * 0.13, 6.53, 0, 0, true);
        for (const s of [-1, 1]) {
          addDecalPlate(body, roleCrest, eSize * 0.80, eSize * 0.80, rl * 0.12, 8.60, s * rw * 0.28);
          addDecalPlate(body, idTex, eSize * 0.90, eSize * 0.45, -rl * 0.12, 8.60, s * rw * 0.28);
        }
      } else if (unitId === 'yongsa') {
        addDecalPlate(body, roleCrest, eSize * 0.72, eSize * 0.72, rl * 0.16, 7.82, 0);
        addDecalPlate(body, idTex, eSize * 0.86, eSize * 0.43, -rl * 0.02, 7.82, 0);
      } else if (unitId === 'falk') {
        addDecalPlate(body, roleCrest, eSize * 0.70, eSize * 0.70, -rl * 0.06, 7.62, rw * 0.25);
        for (const s of [-1, 1]) {
          addSideDecalPlate(body, idTex, Math.min(13, rl * 0.18), 4.0, rl * 0.06, 0.6, s * (rw * 0.49), s as 1 | -1);
        }
      } else if (unitId === 'aegis') {
        for (const s of [-1, 1]) {
          addSideDecalPlate(body, idTex, Math.min(13, rl * 0.18), 4.2, -rl * 0.06, 0.6, s * (rw * 0.49), s as 1 | -1);
        }
      } else if (unitId === 'praetor') {
        for (const s of [-1, 1]) {
          addDecalPlate(body, idTex, eSize * 0.74, eSize * 0.37, -rl * 0.24, 6.46, s * rw * 0.34);
          addSideDecalPlate(body, idTex, Math.min(14, rl * 0.18), 4.4, 0, 0.6, s * (rw * 0.49), s as 1 | -1);
        }
      } else if (unitId === 'hound') {
        for (const s of [-1, 1]) {
          addSideDecalPlate(body, idTex, Math.min(11, rl * 0.22), 3.6, 0, 0.6, s * (rw * 0.45), s as 1 | -1);
        }
      } else if (unitId === 'lancer') {
        addDecalPlate(body, roleCrest, eSize * 0.66, eSize * 0.66, rl * 0.10, 5.02, 0);
        for (const s of [-1, 1]) {
          addSideDecalPlate(body, idTex, Math.min(11, rl * 0.22), 3.4, -rl * 0.04, 0.6, s * (rw * 0.51), s as 1 | -1);
        }
      } else if (unitId === 'wasp') {
        addDecalPlate(body, roleCrest, 4.6, 4.6, -2.0, 4.86, 0);
        addDecalPlate(body, idTex, 6.2, 3.1, 4.6, 4.86, 0);
      } else if (unitId === 'ghost') {
        for (const s of [-1, 1]) {
          addDecalPlate(body, roleCrest, eSize * 0.68, eSize * 0.68, -rl * 0.08, 4.16, s * rw * 0.14);
        }
        addDecalPlate(body, idTex, eSize * 0.78, eSize * 0.39, -rl * 0.24, 4.16, 0);
      } else if (unitId === 'striker') {
        addDecalPlate(body, roleCrest, eSize * 0.68, eSize * 0.68, rl * 0.14, 5.86, 0);
        addDecalPlate(body, idTex, eSize * 0.86, eSize * 0.43, -rl * 0.24, 5.86, 0);
      } else if (unitId === 'vindicator') {
        for (const s of [-1, 1]) {
          addSideDecalPlate(body, idTex, Math.min(11, rl * 0.22), 3.6, -rl * 0.02, 0.5, s * (rw * 0.50), s as 1 | -1);
        }
      } else if (unitId === 'bastion') {
        for (const s of [-1, 1]) {
          addSideDecalPlate(body, idTex, Math.min(12, rl * 0.22), 3.8, rl * 0.05, 0.4, s * (rw * 0.49), s as 1 | -1);
        }
      }
    }
  }

  // Add deterministic verticality, ventral keels/reactor bells, lateral pods, and diverse auxiliary engines
  // (Skip on Kurax Horde: their organic bone-and-chitin silhouettes must have zero industrial struts/bells)
  if (faction !== 'kurax') {
    applyUniqueShipArchitecture(
      rawUnit,
      faction,
      body,
      mats,
      engineGlows,
      (parent, x, y, z, r, len) => addEngineNozzle(parent, x, y, z, r, len, mats, engineGlows),
      turrets.map((t) => ({ x: t.pivot.position.x, z: t.pivot.position.z })),
    );
  }

  // Apply uniform imposing scale factor (2.9x capitals, 2.0x escorts, 1.0x starfighters)
  body.scale.setScalar(shipScale);

  // Extract scaled nozzle anchors & afterburner cone refs recorded by addEngineNozzle()
  const rawNozzles = (body.userData.engineNozzles as EngineNozzleAnchor[] | undefined) ?? [];
  const engineNozzles: EngineNozzleAnchor[] = rawNozzles.map((n) => ({
    offset: n.offset.clone().multiplyScalar(shipScale),
    radius: n.radius * shipScale,
  }));
  let afterburners = (body.userData.afterburners as AfterburnerConeRef[] | undefined) ?? [];

  // Batch static hull, turret, glow, nav light & afterburner meshes (~20× fewer draw calls than original!)
  const vcMats = getShipVertexColorMaterials();
  const engineGlowSet = new Set<THREE.Object3D>(engineGlows);
  const bodySkip = new Set<THREE.Object3D>();
  for (const t of turrets) bodySkip.add(t.pivot);
  for (const g of engineGlows) bodySkip.add(g);
  for (const ab of afterburners) bodySkip.add(ab.pivot);

  // Undo scale temporarily so merged geometries live cleanly in unscaled body-local coordinates
  body.scale.setScalar(1);

  // 1. Merge textured hull materials (identical material ref)
  mergeStaticMeshesInGroup(body, bodySkip);

  // 2. Collapse all solid-color (untextured) hull armor/trim/deck/metal into 1 vertex-colored MeshStandardMaterial
  mergeVertexColoredMeshesInGroup(
    body,
    bodySkip,
    (m, mat) => {
      if (m.userData?.isDecal || m.userData?.isAfterburner || m.userData?.isNavLight) return false;
      const sm = mat as THREE.MeshStandardMaterial;
      return sm.isMeshStandardMaterial === true && !sm.map && !sm.transparent && sm.depthWrite !== false && sm.blending !== THREE.AdditiveBlending;
    },
    vcMats.hullStd,
    true,
    true
  );

  // 3. Collapse all hull emissive strips/windows/accents into 1 vertex-colored MeshBasicMaterial
  mergeVertexColoredMeshesInGroup(
    body,
    bodySkip,
    (m, mat) => {
      if (m.userData?.isDecal || m.userData?.isAfterburner || m.userData?.isNavLight) return false;
      const bm = mat as THREE.MeshBasicMaterial;
      return bm.isMeshBasicMaterial === true && !bm.map && !bm.transparent && bm.depthWrite !== false && bm.blending !== THREE.AdditiveBlending;
    },
    vcMats.glowBasic,
    false,
    false
  );

  // 4. Collapse all port/starboard navigation beacons into 1 vertex-colored MeshBasicMaterial
  mergeVertexColoredMeshesInGroup(
    body,
    bodySkip,
    (m) => m.userData?.isNavLight === true,
    vcMats.glowBasic,
    false,
    false,
    { isNavLight: true }
  );

  // 5. Collapse all engine glow throats into 1 single mesh per ship (skip per-core local scale shift)
  //    (Skip on Kurax: their glows include textured swirling vortices, veined spore sacs, and gor_eth amber vents)
  if (faction !== 'kurax' && engineGlows.length > 1) {
    const mergedGlow = mergeVertexColoredMeshesInGroup(
      body,
      new Set<THREE.Object3D>(),
      (m) => engineGlowSet.has(m),
      mats.engineGlow,
      false,
      false,
      { isMergedEngineGlow: true }
    );
    if (mergedGlow) {
      engineGlows.length = 0;
      engineGlows.push(mergedGlow);
    }
  }

  // 6. Collapse all afterburner cones into 1 outer + 1 inner anchored shader mesh (2 draw calls total!)
  afterburners = mergeShipAfterburners(body, afterburners);

  // 7. Collapse each turret pivot & barrel group into at most 1 vertex-colored std + 1 glow mesh
  for (const t of turrets) {
    const turretSkip = new Set<THREE.Object3D>([t.barrelGroup]);
    mergeVertexColoredMeshesInGroup(
      t.pivot,
      turretSkip,
      (_m, mat) => (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial === true,
      vcMats.turretStd,
      false,
      true
    );
    mergeVertexColoredMeshesInGroup(
      t.pivot,
      turretSkip,
      (_m, mat) => (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial === true,
      vcMats.glowBasic,
      false,
      false
    );
    mergeVertexColoredMeshesInGroup(
      t.barrelGroup,
      new Set(),
      (_m, mat) => (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial === true,
      vcMats.turretStd,
      false,
      true
    );
    mergeVertexColoredMeshesInGroup(
      t.barrelGroup,
      new Set(),
      (_m, mat) => (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial === true,
      vcMats.glowBasic,
      false,
      false
    );
  }

  // Collect flush decals for distance LOD hiding during zoomed-out 20v20 overviews
  const decalMeshes: THREE.Mesh[] = [];
  body.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.userData?.isDecal) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      decalMeshes.push(obj);
    }
  });

  body.scale.setScalar(shipScale);

  let shieldGeo = shieldGeoTemplateCache.get(unitId)?.clone();
  if (!shieldGeo) {
    // Fit silhouette-hugging 3D hexagonal impact shield tightly around scaled hull & 360° turret sweeps (zero overlaps)
    body.updateMatrixWorld(true);
    const solidMeshes: THREE.Mesh[] = [];
    body.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.isDecal || obj.userData?.isAfterburner || obj.userData?.isNavLight) return;
      const mat = obj.material as THREE.Material & { transparent?: boolean; opacity?: number; depthWrite?: boolean };
      if (mat?.blending === THREE.AdditiveBlending) return;
      if (mat?.transparent && mat.opacity !== undefined && mat.opacity <= 0.4) return;
      if (mat?.depthWrite === false) return;
      solidMeshes.push(obj);
    });

    const builtShieldGeo = buildSilhouetteShieldGeometry(solidMeshes, {
      turrets,
      fallbackLength: unit.length,
      fallbackWidth: unit.width,
      fallbackHeight: unit.radius * 0.9,
    });
    shieldGeoTemplateCache.set(unitId, builtShieldGeo);
    shieldGeo = builtShieldGeo.clone();
    shieldGeo.userData.shieldMetrics = builtShieldGeo.userData.shieldMetrics;
  }
  const shieldMat = createShieldShellMaterial(mats.shieldColor);
  const metrics = shieldGeo.userData.shieldMetrics as SilhouetteShieldMetrics | undefined;
  if (metrics && shieldMat.uniforms?.uHitRadius) {
    shieldMat.uniforms.uHitRadius.value = metrics.hitRadius;
  }
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  return { root, body, turrets, engineGlows, engineNozzles, afterburners, decalMeshes, shieldMesh, radius: unit.radius };
}

/** Merged single-geometry prototype for InstancedMesh starfighters. */
const mergedFighterCache = new Map<string, { hullGeo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }>();

export function getMergedFighterGeometry(unitId: string): {
  hullGeo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
} {
  const cached = mergedFighterCache.get(unitId);
  if (cached) return cached;

  const built = buildShipModel(unitId);
  const parts: THREE.BufferGeometry[] = [];
  built.body.updateMatrixWorld(true);

  built.body.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || mesh.userData.isAfterburner || mesh.userData.isDecal) return;
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    // Ensure consistent non-indexed attributes for mergeGeometries
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip tangents/extra attributes that could mismatch
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    // Bake subtle per-part vertex color so single instanced draw call preserves wing/cockpit/engine contrast!
    const rawMat = mesh.material as THREE.MeshStandardMaterial & { userData?: { bakeTint?: number } };
    const matColor =
      rawMat?.userData?.bakeTint !== undefined
        ? new THREE.Color(rawMat.userData.bakeTint)
        : rawMat?.color ?? new THREE.Color(0xffffff);
    const count = nonIdx.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = matColor.r;
      colors[i * 3 + 1] = matColor.g;
      colors[i * 3 + 2] = matColor.b;
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(nonIdx);
  });

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    const fallback = new THREE.ConeGeometry(4, 14, 4);
    fallback.rotateZ(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x99aabb, roughness: 0.45, metalness: 0.55 });
    return { hullGeo: fallback, mat };
  }
  merged.computeBoundingSphere();

  const unit = UNITS[unitId] ?? UNITS['piercer'];
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.68,
    metalness: unit.faction === 'thanaric' ? 0.36 : unit.faction === 'xyntaria' ? 0.28 : unit.faction === 'dronos' ? 0.56 : 0.22,
  });
  const entry = { hullGeo: merged, mat };
  mergedFighterCache.set(unitId, entry);
  return entry;
}

interface GalaxyMapShipPrototype {
  hullGeo: THREE.BufferGeometry;
  glowGeo: THREE.BufferGeometry | null;
}

const galaxyMapShipCache = new Map<string, GalaxyMapShipPrototype>();
let galaxyMapHullMat: THREE.MeshStandardMaterial | null = null;
let galaxyMapGlowMat: THREE.MeshBasicMaterial | null = null;
const mapScratchMatrix = new THREE.Matrix4();
const mapScratchPos = new THREE.Vector3();
const mapScratchQuat = new THREE.Quaternion();
const mapScratchScale = new THREE.Vector3();

function getGalaxyMapMaterials(): {
  hullMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
} {
  if (!galaxyMapHullMat) {
    galaxyMapHullMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.42,
    });
    galaxyMapHullMat.userData.shared = true;
  }
  if (!galaxyMapGlowMat) {
    galaxyMapGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      toneMapped: false,
    });
    galaxyMapGlowMat.userData.shared = true;
  }
  return { hullMat: galaxyMapHullMat, glowMat: galaxyMapGlowMat };
}

function normalizeForMapMerge(
  sourceGeo: THREE.BufferGeometry,
  matrixWorld: THREE.Matrix4,
  color: THREE.Color,
  liftDarkHull: boolean
): THREE.BufferGeometry {
  const cloned = sourceGeo.clone();
  cloned.applyMatrix4(matrixWorld);
  const nonIdx = cloned.index ? cloned.toNonIndexed() : cloned;
  if (nonIdx !== cloned) cloned.dispose();

  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const count = nonIdx.getAttribute('position').count;
  if (!nonIdx.getAttribute('uv')) {
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIdx.deleteAttribute(key);
    }
  }
  const r = liftDarkHull ? Math.min(1, color.r * 1.18 + 0.03) : color.r;
  const g = liftDarkHull ? Math.min(1, color.g * 1.18 + 0.03) : color.g;
  const b = liftDarkHull ? Math.min(1, color.b * 1.18 + 0.03) : color.b;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIdx;
}

/**
 * Builds and caches a lightweight merged vertex-colored prototype (hull + HDR emissive glow)
 * from the real 3D ship model, normalized to its galaxy map target length and facing +X.
 */
export function getGalaxyMapShipPrototype(unitId: string): GalaxyMapShipPrototype {
  const cached = galaxyMapShipCache.get(unitId);
  if (cached) return cached;

  const built = buildShipModel(unitId);
  built.body.updateMatrixWorld(true);

  const hullParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  built.body.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (
      !mesh.isMesh ||
      !mesh.geometry?.attributes?.position ||
      !mesh.visible ||
      mesh.userData.isAfterburner ||
      mesh.userData.isDecal ||
      mesh.userData.isNavLight
    ) {
      return;
    }
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!rawMat) return;
    const isGlow = (rawMat as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;
    const col = (rawMat as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xcbd5e1);
    const part = normalizeForMapMerge(mesh.geometry, mesh.matrixWorld, col, !isGlow);
    if (isGlow) glowParts.push(part);
    else hullParts.push(part);
  });

  disposeObject3D(built.root);

  let hullGeo = hullParts.length > 0 ? mergeGeometries(hullParts, false) : null;
  let glowGeo = glowParts.length > 0 ? mergeGeometries(glowParts, false) : null;
  for (const p of hullParts) p.dispose();
  for (const p of glowParts) p.dispose();

  if (!hullGeo) {
    const fallbackLen = getMapShipTargetLength(unitId);
    hullGeo = new THREE.ConeGeometry(fallbackLen * 0.28, fallbackLen, 4);
    hullGeo.rotateZ(-Math.PI / 2);
    const count = hullGeo.getAttribute('position').count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = 0.65;
      cols[i * 3 + 1] = 0.72;
      cols[i * 3 + 2] = 0.82;
    }
    hullGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }

  hullGeo.computeBoundingBox();
  const box = hullGeo.boundingBox;
  if (box) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxHoriz = Math.max(size.x, size.z, 0.001);
    const normScale = getMapShipTargetLength(unitId) / maxHoriz;
    const tx = -center.x;
    const ty = -center.y;
    const tz = -center.z;

    hullGeo.translate(tx, ty, tz);
    hullGeo.scale(normScale, normScale, normScale);
    if (glowGeo) {
      glowGeo.translate(tx, ty, tz);
      glowGeo.scale(normScale, normScale, normScale);
    }
  }

  hullGeo.computeBoundingSphere();
  hullGeo.userData.shared = true;
  if (glowGeo) {
    glowGeo.computeBoundingSphere();
    glowGeo.userData.shared = true;
  }

  const entry: GalaxyMapShipPrototype = { hullGeo, glowGeo };
  galaxyMapShipCache.set(unitId, entry);
  return entry;
}

/**
 * Miniature instanced 3D armada for Galaxy Map fleet markers.
 * Uses real ship models matching the actual ships in the fleet, scaling formation size
 * dynamically as more ships join the fleet (2 draw calls per unique unit type).
 */
export function buildGalaxyFleetCluster(
  faction: FactionId,
  shipsOrCount: ReadonlyArray<{ unitId: string }> | number
): THREE.Group {
  const g = new THREE.Group();
  const ships =
    typeof shipsOrCount === 'number'
      ? buildFallbackFleetList(faction, shipsOrCount)
      : shipsOrCount;
  const layout = computeGalaxyFleetLayout(ships);

  const { hullMat, glowMat } = getGalaxyMapMaterials();

  // Group placements by unitId so each unique ship model renders via a single InstancedMesh pair
  const grouped = new Map<string, typeof layout.placements>();
  for (const p of layout.placements) {
    let bucket = grouped.get(p.unitId);
    if (!bucket) {
      bucket = [];
      grouped.set(p.unitId, bucket);
    }
    bucket.push(p);
  }

  for (const [unitId, placements] of grouped.entries()) {
    const proto = getGalaxyMapShipPrototype(unitId);
    const count = placements.length;
    const hullInst = new THREE.InstancedMesh(proto.hullGeo, hullMat, count);
    hullInst.frustumCulled = false;

    let glowInst: THREE.InstancedMesh | null = null;
    if (proto.glowGeo) {
      glowInst = new THREE.InstancedMesh(proto.glowGeo, glowMat, count);
      glowInst.frustumCulled = false;
    }

    for (let i = 0; i < count; i++) {
      const p = placements[i];
      mapScratchPos.set(p.x, p.y, p.z);
      mapScratchScale.setScalar(p.scaleBoost);
      mapScratchMatrix.compose(mapScratchPos, mapScratchQuat, mapScratchScale);
      hullInst.setMatrixAt(i, mapScratchMatrix);
      if (glowInst) glowInst.setMatrixAt(i, mapScratchMatrix);
    }

    hullInst.instanceMatrix.needsUpdate = true;
    hullInst.computeBoundingSphere();
    g.add(hullInst);
    if (glowInst) {
      glowInst.instanceMatrix.needsUpdate = true;
      glowInst.computeBoundingSphere();
      g.add(glowInst);
    }
  }

  // Subtle faction-colored tactical command base ring under larger fleets (4+ ships)
  if (layout.totalCount >= 4) {
    const ringCol =
      faction === 'thanaric' ? 0xd9aa4a : faction === 'xyntaria' ? 0x34d399 : faction === 'dronos' ? 0xea6c24 : faction === 'kurax' ? 0xa855f7 : 0x38bdf8;
    const ringOuter = Math.max(3.2, layout.formationRadius * 1.02);
    const ringInner = Math.max(2.9, ringOuter - Math.min(0.45, 0.22 + layout.formationRadius * 0.015));
    const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const opacity = Math.min(0.30, 0.16 + layout.totalCount * 0.004);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringCol,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = -0.55;
    ringMesh.renderOrder = 1;
    g.add(ringMesh);
  }

  g.userData.formationRadius = layout.formationRadius;
  g.userData.totalCount = layout.totalCount;
  g.userData.displayCount = layout.displayCount;
  g.userData.compositionKey = layout.compositionKey;
  return g;
}
