import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FactionId } from '../data/types';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { getProjectileVisualClass, WEAPONS } from '../data/weapons';
import { BattleSimulation, WORLD_H, WORLD_W, type ShieldRipple, type ShipEntity } from '../engine/simulation';
import { classifyKillCamTarget } from '../engine/rules';
import { getAdmiralProfile } from '../engine/admirals';
import { resolveUnitTacticalDecal } from '../data/shipClassDecals';
import { drawCanvasTacticalDecal } from '../render/shipClassDecalCanvas';
import { generateMoonTextureSet, generatePlanetTextureSet, type PlanetArchetype } from './proceduralTextures';
import { buildShipModel, getMergedFighterGeometry, type BuiltShipModel } from './shipModels';
import { intersectRayWithShieldGeometry } from './shieldSilhouette';
import {
  getLodProfile,
  isMobileDevice,
  loadGraphicsSettings,
  subscribeGraphicsSettings,
  type GraphicsLodProfile,
  type GraphicsSettings,
} from './graphicsSettings';
import { loadGameSettings, subscribeGameSettings, type GameSettings } from '../engine/gameSettings';
import {
  createAtmosphereMesh,
  createBlackHoleGroup,
  createInstancedAsteroidBelt,
  createPostPipeline,
  createStudioEnvironment,
  createSunShaderMaterial,
  createThreeRenderer,
  disposeObject3D,
  releaseWebGLContext,
  getRadialGlowTexture,
  getSoftCircleTexture,
  getStormEyeTexture,
  mulberry32,
  type CinematicPostBundle,
  type GraphicsQuality,
  type OrbitingMoonRef,
} from './threeCore';
import {
  createAmbientSpaceDust,
  createCrispWhiteStarDots,
  createDeepNebulaDepthPlanes,
  createDistantSystemStar,
  createLayeredStarfield,
  createOrbitalFogSeparationLayer,
  createSpaceSkyDome,
  getSpacePaletteForSector,
  type SpaceBackdropPalette,
} from './spaceBackdrop';
import {
  DIRECTOR_SHOT_SHORT_LABEL,
  createDirectorState,
  stepCinematicDirector,
  type DirectorHudState,
  type DirectorMode,
  type DirectorState,
} from './cinematicDirector';

export type { DirectorHudState, DirectorMode };

interface DragRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface KillCamHudState {
  active: boolean;
  unitName: string;
  label: string;
  faction: FactionId;
  progress: number;
}

interface KillCamShot {
  shipId: number;
  x: number;
  y: number;
  z: number;
  angle: number;
  shipLen: number;
  unitName: string;
  label: string;
  faction: FactionId;
  weight: number;
  elapsed: number;
  duration: number;
  targetYawOffset: number;
  targetPitch: number;
  targetDist: number;
  savedPose: {
    targetX: number;
    targetZ: number;
    distance: number;
    pitch: number;
    yaw: number;
    isTopDown: boolean;
  };
}

const KILL_CAM_STORAGE_KEY = 'erebus_kill_cam_v1';

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

interface ShipVisualEntry {
  model: BuiltShipModel;
  unitId: string;
  faction: FactionId;
  prevAngle: number;
  bankAngle: number;
  selRing: THREE.Mesh;
  orderLine: THREE.Line;
  orderLineMat: THREE.LineDashedMaterial;
  lodIcon: THREE.Sprite;
  shieldPulse: number;
  diePitchSeed: number;
  dieRollSeed: number;
  forwardBarrier?: THREE.Mesh;
  forwardBarrierMat?: THREE.MeshBasicMaterial;
  damageMatsCloned?: boolean;
  clonedMats?: THREE.MeshStandardMaterial[];
  hyperSegs?: THREE.LineSegments;
  hyperMat?: THREE.LineBasicMaterial;
  hyperAge?: number;
  hyperDrift?: number;
}

interface FighterPool {
  unitId: string;
  faction: FactionId;
  mesh: THREE.InstancedMesh;
  capacity: number;
}

const MAX_PROJECTILES = 520;
const MAX_PARTICLES = 1200;
const MAX_DEBRIS = 220;
const MAX_TRAIL_QUADS = 3800;

const ICON_CACHE = new Map<string, THREE.CanvasTexture>();
function getFactionIconTexture(faction: FactionId, isCapital: boolean): THREE.CanvasTexture {
  const key = `${faction}_${isCapital ? 'cap' : 'esc'}`;
  const cached = ICON_CACHE.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const col =
    faction === 'thanaric'
      ? '#f59e0b'
      : faction === 'xyntaria'
      ? '#34d399'
      : faction === 'dronos'
      ? '#f97316'
      : faction === 'kurax'
      ? '#c084fc'
      : '#38bdf8';
  ctx.strokeStyle = col;
  ctx.fillStyle =
    faction === 'thanaric'
      ? 'rgba(180,45,35,0.88)'
      : faction === 'xyntaria'
      ? 'rgba(22,101,52,0.88)'
      : faction === 'dronos'
      ? 'rgba(82,90,99,0.9)'
      : faction === 'kurax'
      ? 'rgba(126,34,206,0.88)'
      : 'rgba(12,115,175,0.88)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (isCapital) {
    ctx.moveTo(32, 8);
    ctx.lineTo(56, 32);
    ctx.lineTo(32, 56);
    ctx.lineTo(8, 32);
    ctx.closePath();
  } else {
    ctx.moveTo(32, 12);
    ctx.lineTo(52, 48);
    ctx.lineTo(12, 48);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  ICON_CACHE.set(key, tex);
  return tex;
}

export class BattleRenderer3D {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D | null;
  private renderer: THREE.WebGLRenderer;
  private postPipeline: CinematicPostBundle | null = null;
  private gfxSettings: GraphicsSettings;
  private gameSettings: GameSettings;
  private unsubscribeGfx: (() => void) | null = null;
  private unsubscribeGameSettings: (() => void) | null = null;
  private tacticalGrid: THREE.GridHelper | null = null;
  private tacticalBorder: THREE.Line | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private flashLights: THREE.PointLight[] = [];
  private lodProfile: GraphicsLodProfile;
  private envTex: THREE.Texture;
  public readonly isSoftwareGl: boolean;
  private quality: GraphicsQuality;

  // Camera spherical orbit around ground target (x, 0, z)
  public targetX = WORLD_W / 2;
  public targetZ = WORLD_H / 2;
  public arenaW = WORLD_W;
  public arenaH = WORLD_H;
  public yaw = -0.32;
  public pitch = 0.86; // radians above XZ plane (~49° angled default)
  public distance = 2050;
  public isTopDown = false;
  private savedPitch = 0.86;
  private savedYaw = -0.32;

  // Cinematic auto-switching kill camera state
  private killCamEnabled: boolean;
  private killCamShot: KillCamShot | null = null;
  private triggeredKillIds = new Set<number>();
  // Cinematic Auto-Director camera mode (glides closely across combat shots)
  private directorEnabled = false;
  private directorMode: DirectorMode = 'auto';
  private directorState: DirectorState = createDirectorState();
  private directorHud: DirectorHudState | null = null;
  private directorForceNext = false;
  private _renderFrameIdx = 0;
  private portraitImgCache = new Map<string, HTMLImageElement>();

  private skyDome: THREE.Mesh | null = null;
  private starfield: THREE.Points | null = null;
  private whiteStarDots: THREE.Points | null = null;
  private distantStarGroup: THREE.Group | null = null;
  private spaceDust: THREE.Points | null = null;
  private backdropPalette: SpaceBackdropPalette | null = null;
  private backdropGroup = new THREE.Group();
  private backdropSectorKey = '';
  private backdropSunMat: THREE.ShaderMaterial | null = null;
  private backdropFogMats: THREE.ShaderMaterial[] = [];
  private backdropBhUpdate: ((t: number) => void) | null = null;
  private backdropSpinner: THREE.Object3D | null = null;
  private backdropMoons: OrbitingMoonRef[] = [];
  private terrainGroup = new THREE.Group();
  private terrainKey = '';
  private terrainRockMesh: THREE.InstancedMesh | null = null;
  private terrainRocksMeta: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rx: number;
    ry: number;
    rz: number;
    spin: number;
  }> = [];
  private terrainNebulaSprites: Array<{
    sprite: THREE.Sprite;
    baseX: number;
    baseZ: number;
    baseOpacity: number;
    phase: number;
    scale: number;
    isIon: boolean;
  }> = [];

  private shipLayer = new THREE.Group();
  private shipVisuals = new Map<number, ShipVisualEntry>();
  private fighterPools = new Map<string, FighterPool>();
  private fxLayer = new THREE.Group();

  // Instanced pools for weapon-specific projectiles, particles & debris
  private projMesh: THREE.InstancedMesh; // Plasma / energy / ion / disruptor bolts
  private projSlugMesh: THREE.InstancedMesh; // Ballistic / flak / PD / railgun kinetic tracers
  private projMissileMesh: THREE.InstancedMesh; // Finned guided missiles & EMP rockets
  private projTorpedoMesh: THREE.InstancedMesh; // Heavy armored torpedo warheads
  private projOrbMesh: THREE.InstancedMesh; // Pulsing gravity bombs & EMP nova orbs
  private partMesh: THREE.InstancedMesh;
  private smokeMesh: THREE.InstancedMesh;
  private debrisMesh: THREE.InstancedMesh;

  // Single-draw-call pooled billboarded exhaust ribbon mesh for all moving warships & fighters
  private trailMesh: THREE.Mesh;
  private trailPosArr: Float32Array;
  private trailColArr: Float32Array;
  private trailQuadCount = 0;

  // Pooled dynamic beams / cores / shockwaves (InstancedMesh = 1 draw call each!)
  private beamMesh: THREE.InstancedMesh;
  private beamCoreMesh: THREE.InstancedMesh;
  private ringMesh: THREE.InstancedMesh;
  private pingGroup = new THREE.Group();
  private chargeGroup = new THREE.Group();

  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private raycaster = new THREE.Raycaster();
  private tmpVec = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private _whiteColor = new THREE.Color(0xffffff);
  private dummy = new THREE.Object3D();

  // Reusable per-frame scratch containers to eliminate render-loop GC pressure
  private _frustumMat = new THREE.Matrix4();
  private _viewFrustum = new THREE.Frustum();
  private _cullSphere = new THREE.Sphere(new THREE.Vector3(), 120);
  private _rippleMap = new Map<number, { count: number; items: Array<ShieldRipple | null>; intensities: Float32Array }>();
  private _ripplePool: Array<{ count: number; items: Array<ShieldRipple | null>; intensities: Float32Array }> = [];
  private _rippleLocalCache = new WeakMap<ShieldRipple, { x: number; y: number; z: number }>();
  private _aliveNonFighters = new Set<number>();
  private _fighterGroups = new Map<string, ShipEntity[]>();
  private _chargesScratch: Array<{ x: number; y: number; r: number; color: string }> = [];
  private _labelWidthCache = new Map<string, number>();
  private _admiralShortCache = new Map<string, string>();
  private _projPt = { x: 0, y: 0 };
  private _ndcVec = new THREE.Vector2();
  private _selectedCapScratch: ShipEntity[] = [];
  private _prevProjCount = -1;
  private _prevSlugCount = -1;
  private _prevMissileCount = -1;
  private _prevTorpedoCount = -1;
  private _prevOrbCount = -1;
  private _prevPartCount = -1;
  private _prevSmokeCount = -1;
  private _prevDebrisCount = -1;
  private _prevBeamCount = -1;
  private _prevBeamCoreCount = -1;
  private _prevRingCount = -1;
  private _prevTrailQuads = -1;

  private resizeObserver: ResizeObserver;
  private width = 1280;
  private height = 720;
  private disposed = false;

  // Reusable shared geometries
  private selRingGeo = new THREE.RingGeometry(0.955, 1.0, 64);
  private beamCylGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  private waveGeo = new THREE.RingGeometry(0.86, 1.0, 40);

  constructor(container: HTMLElement, initialQuality: GraphicsQuality) {
    this.container = container;
    this.quality = initialQuality;
    this.gfxSettings = loadGraphicsSettings();
    this.gameSettings = loadGameSettings();
    try {
      this.killCamEnabled = localStorage.getItem(KILL_CAM_STORAGE_KEY) !== '0';
    } catch {
      this.killCamEnabled = true;
    }

    const bundle = createThreeRenderer(initialQuality, false);
    this.renderer = bundle.renderer;
    this.renderer.toneMappingExposure = this.gfxSettings.exposure;
    this.isSoftwareGl = bundle.isSoftwareGl;
    this.lodProfile = getLodProfile(this.gfxSettings.preset);
    this.applyRendererQualityPrefs();

    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.setAttribute('data-testid', 'battle-canvas');

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Crisp 2D overlay canvas for sharp health bars, target marks & drag-selection box
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.style.position = 'absolute';
    this.overlayCanvas.style.inset = '0';
    this.overlayCanvas.style.width = '100%';
    this.overlayCanvas.style.height = '100%';
    this.overlayCanvas.style.pointerEvents = 'none';
    this.overlayCanvas.style.display = 'block';
    container.appendChild(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070e);
    this.envTex = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.24;

    this.camera = new THREE.PerspectiveCamera(this.getEffectiveFov(this.gameSettings.battleFov), this.width / Math.max(1, this.height), 8, 120000);
    this.updateCameraTransform(0, 0);

    // Space lighting rig — scaled dynamically by preset LOD lighting tier
    this.hemiLight = new THREE.HemisphereLight(0x88b5e8, 0x161216, this.lodProfile.lighting.hemiIntensity);
    this.scene.add(this.hemiLight);
    this.keyLight = new THREE.DirectionalLight(0xf6ead2, this.lodProfile.lighting.keyIntensity);
    this.keyLight.position.set(2600, 3200, 1800);
    this.scene.add(this.keyLight);
    this.rimLight = new THREE.DirectionalLight(0x52a6dc, this.lodProfile.lighting.rimIntensity);
    this.rimLight.position.set(-2200, 900, -1600);
    this.rimLight.visible = this.lodProfile.lighting.rimEnabled;
    this.scene.add(this.rimLight);
    this.scene.environmentIntensity = this.lodProfile.lighting.envIntensity;

    // Pooled dynamic combat flash lights (up to 3 simultaneous explosion/shockwave bounces)
    for (let fl = 0; fl < 3; fl++) {
      const pLight = new THREE.PointLight(0xffaa55, 0, 1450, 1.45);
      pLight.visible = false;
      this.scene.add(pLight);
      this.flashLights.push(pLight);
    }

    // Faint tactical plane boundary & reference grid
    const borderGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(WORLD_W, -1, 0),
      new THREE.Vector3(WORLD_W, -1, WORLD_H),
      new THREE.Vector3(0, -1, WORLD_H),
      new THREE.Vector3(0, -1, 0),
    ]);
    this.tacticalBorder = new THREE.Line(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34 })
    );
    this.tacticalBorder.visible = this.gameSettings.tacticalGridVisible;
    this.scene.add(this.tacticalBorder);
    const grid = new THREE.GridHelper(WORLD_W, 22, 0x2a568a, 0x13243b);
    grid.position.set(WORLD_W / 2, -2, WORLD_H / 2);
    grid.scale.set(1, 1, WORLD_H / WORLD_W);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.24;
    grid.visible = this.gameSettings.tacticalGridVisible;
    this.tacticalGrid = grid;
    this.scene.add(grid);

    this.scene.add(this.backdropGroup);
    this.scene.add(this.terrainGroup);
    this.scene.add(this.shipLayer);
    this.scene.add(this.fxLayer);
    this.scene.add(this.pingGroup);
    this.scene.add(this.chargeGroup);

    // Shared geometry orientation helpers
    this.selRingGeo.rotateX(-Math.PI / 2);
    this.waveGeo.rotateX(-Math.PI / 2);
    this.beamCylGeo.rotateZ(Math.PI / 2);

    // Instanced additive beam sheaths, white-hot cores, and shockwave rings (1 draw call each!)
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.beamMesh = new THREE.InstancedMesh(this.beamCylGeo, beamMat, 256);
    this.beamMesh.count = 0;
    this.beamMesh.frustumCulled = false;
    this.fxLayer.add(this.beamMesh);

    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.beamCoreMesh = new THREE.InstancedMesh(this.beamCylGeo, beamCoreMat, 256);
    this.beamCoreMesh.count = 0;
    this.beamCoreMesh.frustumCulled = false;
    this.fxLayer.add(this.beamCoreMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.InstancedMesh(this.waveGeo, ringMat, 160);
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;
    this.fxLayer.add(this.ringMesh);

    // Weapon-specific instanced projectile pools (HDR emissive so selective bloom catches tracers cleanly)
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

    // 1. Energy / Plasma / Ion / Disruptor teardrop bolts
    const boltGeo = new THREE.CapsuleGeometry(1.4, 7.2, 3, 6);
    boltGeo.rotateZ(Math.PI / 2);
    this.projMesh = new THREE.InstancedMesh(boltGeo, projMat, MAX_PROJECTILES);
    this.projMesh.count = 0;
    this.projMesh.frustumCulled = false;
    this.fxLayer.add(this.projMesh);

    // 2. Ballistic / Flak / PD / Railgun razor-sharp kinetic tracer rods
    const slugGeo = new THREE.CylinderGeometry(0.45, 0.72, 14.0, 6);
    slugGeo.rotateZ(-Math.PI / 2);
    this.projSlugMesh = new THREE.InstancedMesh(slugGeo, projMat, MAX_PROJECTILES);
    this.projSlugMesh.count = 0;
    this.projSlugMesh.frustumCulled = false;
    this.fxLayer.add(this.projSlugMesh);

    // 3. Sculpted finned rocket missile (fuselage + nose cone + cruciform tail fins)
    const mBody = new THREE.CylinderGeometry(0.95, 1.05, 8.8, 7).toNonIndexed();
    mBody.rotateZ(-Math.PI / 2);
    const mNose = new THREE.ConeGeometry(0.98, 4.2, 7).toNonIndexed();
    mNose.rotateZ(-Math.PI / 2);
    mNose.translate(6.5, 0, 0);
    const mFinV = new THREE.BoxGeometry(3.2, 3.8, 0.36).toNonIndexed();
    mFinV.translate(-3.1, 0, 0);
    const mFinH = new THREE.BoxGeometry(3.2, 0.36, 3.8).toNonIndexed();
    mFinH.translate(-3.1, 0, 0);
    const missileGeo = mergeGeometries([mBody, mNose, mFinV, mFinH], false) ?? mBody;
    this.projMissileMesh = new THREE.InstancedMesh(missileGeo, projMat, MAX_PROJECTILES);
    this.projMissileMesh.count = 0;
    this.projMissileMesh.frustumCulled = false;
    this.fxLayer.add(this.projMissileMesh);

    // 4. Heavy armored torpedo warhead (thick streamlined body + dome warhead + drive ring)
    const tBody = new THREE.CylinderGeometry(1.6, 1.5, 9.6, 10).toNonIndexed();
    tBody.rotateZ(-Math.PI / 2);
    const tHead = new THREE.SphereGeometry(1.6, 8, 6).toNonIndexed();
    tHead.translate(4.8, 0, 0);
    const tCollar = new THREE.CylinderGeometry(1.95, 1.95, 1.6, 10).toNonIndexed();
    tCollar.rotateZ(-Math.PI / 2);
    tCollar.translate(-4.6, 0, 0);
    const torpedoGeo = mergeGeometries([tBody, tHead, tCollar], false) ?? tBody;
    this.projTorpedoMesh = new THREE.InstancedMesh(torpedoGeo, projMat, MAX_PROJECTILES);
    this.projTorpedoMesh.count = 0;
    this.projTorpedoMesh.frustumCulled = false;
    this.fxLayer.add(this.projTorpedoMesh);

    // 5. Pulsing gravity bomb & EMP nova energy orbs
    const orbGeo = new THREE.IcosahedronGeometry(2.6, 1);
    this.projOrbMesh = new THREE.InstancedMesh(orbGeo, projMat, MAX_PROJECTILES);
    this.projOrbMesh.count = 0;
    this.projOrbMesh.frustumCulled = false;
    this.fxLayer.add(this.projOrbMesh);

    // Instanced particle burst pool
    const partGeo = new THREE.IcosahedronGeometry(1, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.partMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.partMesh.count = 0;
    this.partMesh.frustumCulled = false;
    this.fxLayer.add(this.partMesh);

    // Instanced dark smoke plume pool (NormalBlending so charcoal smoke reads clearly over bright explosions)
    const smokeGeo = new THREE.IcosahedronGeometry(1, 0);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.54,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_PARTICLES);
    this.smokeMesh.count = 0;
    this.smokeMesh.frustumCulled = false;
    this.fxLayer.add(this.smokeMesh);

    // Instanced spinning hull debris pool
    const debGeo = new THREE.DodecahedronGeometry(1, 0);
    const debMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.72,
      flatShading: true,
    });
    this.debrisMesh = new THREE.InstancedMesh(debGeo, debMat, MAX_DEBRIS);
    this.debrisMesh.count = 0;
    this.debrisMesh.frustumCulled = false;
    this.fxLayer.add(this.debrisMesh);

    // Pooled camera-facing additive plasma exhaust ribbon trails (1 draw call for entire battle!)
    this.trailPosArr = new Float32Array(MAX_TRAIL_QUADS * 6 * 3);
    this.trailColArr = new Float32Array(MAX_TRAIL_QUADS * 6 * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPosArr, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(this.trailColArr, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.trailMesh = new THREE.Mesh(trailGeo, trailMat);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.renderOrder = 2;
    this.fxLayer.add(this.trailMesh);

    this.rebuildStarfield();
    this.rebuildComposer();

    this.unsubscribeGfx = subscribeGraphicsSettings((next) => {
      this.gfxSettings = next;
      this.lodProfile = getLodProfile(next.preset);
      this.applyLightingTier();
      this.renderer.toneMappingExposure = next.exposure;
      if (this.postPipeline) {
        this.postPipeline.updateSettings(next);
      } else if (!this.isSoftwareGl && next.preset !== 'low') {
        this.rebuildComposer();
      }
    });

    this.unsubscribeGameSettings = subscribeGameSettings((next) => {
      const prev = this.gameSettings;
      this.gameSettings = next;
      if (prev.battleFov !== next.battleFov) {
        this.camera.fov = this.getEffectiveFov(next.battleFov);
        this.camera.updateProjectionMatrix();
      }
      if (prev.tacticalGridVisible !== next.tacticalGridVisible) {
        if (this.tacticalGrid) this.tacticalGrid.visible = next.tacticalGridVisible;
        if (this.tacticalBorder) this.tacticalBorder.visible = next.tacticalGridVisible;
      }
      if (prev.resolutionScale !== next.resolutionScale || prev.shadowsEnabled !== next.shadowsEnabled) {
        this.applyRendererQualityPrefs();
        this.renderer.setSize(this.width, this.height, false);
      }
      if (Math.abs(prev.starfieldDensity - next.starfieldDensity) > 0.01) {
        this.rebuildStarfield();
      }
    });

    this.resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || this.disposed) return;
      this.width = Math.max(1, Math.floor(entry.contentRect.width));
      this.height = Math.max(1, Math.floor(entry.contentRect.height));
      this.camera.aspect = this.width / this.height;
      if (!this.directorEnabled) {
        this.camera.fov = this.getEffectiveFov(this.gameSettings.battleFov);
      }
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height, false);
      if (this.postPipeline) this.postPipeline.setSize(this.width, this.height);
    });
    this.resizeObserver.observe(container);
  }

  private getEffectiveFov(baseFov: number): number {
    const aspect = this.width / Math.max(1, this.height);
    if (aspect < 1) {
      return Math.min(76, baseFov / Math.pow(Math.max(0.42, aspect), 0.52));
    }
    return baseFov;
  }

  private applyRendererQualityPrefs(): void {
    const mobile = isMobileDevice();
    const dprLimit = mobile ? 1.0 : 2;
    const baseDpr = this.isSoftwareGl
      ? 1
      : this.quality === 'low' || mobile
      ? 1
      : this.quality === 'medium'
      ? 1.2
      : Math.min(window.devicePixelRatio || 1, dprLimit);
    const scaled = this.isSoftwareGl
      ? 1
      : Math.max(0.5, Math.min(dprLimit, baseDpr * (this.gameSettings.resolutionScale ?? 1)));
    this.renderer.setPixelRatio(scaled);
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl &&
      !mobile &&
      this.quality === 'high' &&
      this.lodProfile.lighting.shadowsAllowed &&
      this.gameSettings.shadowsEnabled;
  }

  private applyLightingTier(): void {
    const l = this.lodProfile.lighting;
    this.hemiLight.intensity = l.hemiIntensity;
    this.keyLight.intensity = l.keyIntensity;
    this.rimLight.intensity = l.rimIntensity;
    this.rimLight.visible = l.rimEnabled;
    this.scene.environmentIntensity = l.envIntensity;
    this.applyRendererQualityPrefs();
  }

  private rebuildStarfield(): void {
    if (this.starfield) {
      this.scene.remove(this.starfield);
      this.starfield.geometry.dispose();
      (this.starfield.material as THREE.Material).dispose();
      this.starfield = null;
    }
    if (this.whiteStarDots) {
      this.scene.remove(this.whiteStarDots);
      this.whiteStarDots.geometry.dispose();
      (this.whiteStarDots.material as THREE.Material).dispose();
      this.whiteStarDots = null;
    }
    const palette = this.backdropPalette ?? getSpacePaletteForSector(null, 212, false);
    this.backdropPalette = palette;
    const mobileScale = isMobileDevice() ? 0.55 : 1;
    const density = (this.gameSettings.starfieldDensity ?? 1) * mobileScale;
    const baseCount = this.quality === 'low' ? 260 : this.quality === 'medium' ? 500 : 780;
    const count = Math.max(120, Math.round(baseCount * density));
    // World-space anchored star shell pushed beyond the colossal orbital planet so stars never bleed through it
    this.starfield = createLayeredStarfield(count, palette, 46000, 78000);
    const mat = this.starfield.material as THREE.ShaderMaterial;
    mat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.starfield.position.set(this.arenaW / 2, 0, this.arenaH / 2);
    this.scene.add(this.starfield);

    // Sparse soft circular background star dots
    const dotBase = this.quality === 'low' ? 110 : this.quality === 'medium' ? 200 : 340;
    const dotCount = Math.max(60, Math.round(dotBase * density));
    this.whiteStarDots = createCrispWhiteStarDots(dotCount, palette.seed ^ 0x7071, 48000, 74000);
    this.whiteStarDots.position.set(this.arenaW / 2, 0, this.arenaH / 2);
    this.scene.add(this.whiteStarDots);
  }

  private rebuildComposer(): void {
    this.postPipeline?.dispose();
    this.postPipeline = null;
    if (!this.isSoftwareGl && this.quality !== 'low') {
      try {
        this.postPipeline = createPostPipeline(
          this.renderer,
          this.scene,
          this.camera,
          this.width,
          this.height,
          this.gfxSettings
        );
      } catch (err) {
        console.error('BattleRenderer3D post pipeline init failed; falling back to direct render:', err);
        this.postPipeline = null;
      }
    }
  }

  public setQuality(q: GraphicsQuality): void {
    if (q === this.quality) return;
    this.quality = q;
    this.lodProfile = getLodProfile(this.gfxSettings.preset);
    this.applyLightingTier();
    this.renderer.setSize(this.width, this.height, false);
    this.rebuildStarfield();
    this.rebuildComposer();
  }

  public setCameraPose(tx: number, tz: number, distance?: number, pitch?: number, yaw?: number): void {
    this.targetX = Math.max(80, Math.min(this.arenaW - 80, tx));
    this.targetZ = Math.max(80, Math.min(this.arenaH - 80, tz));
    if (distance !== undefined) this.distance = Math.max(110, Math.min(8200, distance));
    if (pitch !== undefined) this.pitch = Math.max(0.10, Math.min(1.52, pitch));
    if (yaw !== undefined) this.yaw = yaw;
  }

  public panByScreenAxes(rightDelta: number, forwardDelta: number): void {
    // Move target along camera's horizontal right/forward axes so WASD always matches view!
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    this.targetX = Math.max(80, Math.min(this.arenaW - 80, this.targetX + rx * rightDelta + fx * forwardDelta));
    this.targetZ = Math.max(80, Math.min(this.arenaH - 80, this.targetZ + rz * rightDelta + fz * forwardDelta));
  }

  public rotateBy(deltaYaw: number, deltaPitch: number): void {
    this.isTopDown = false;
    this.yaw -= deltaYaw;
    this.pitch = Math.max(0.10, Math.min(1.48, this.pitch + deltaPitch));
    this.savedYaw = this.yaw;
    this.savedPitch = this.pitch;
  }

  public zoomBy(factor: number): void {
    this.distance = Math.max(110, Math.min(8400, this.distance * factor));
  }

  public toggleTopDown(): boolean {
    this.isTopDown = !this.isTopDown;
    if (this.isTopDown) {
      this.savedPitch = this.pitch;
      this.savedYaw = this.yaw;
      this.pitch = 1.52;
      this.yaw = 0;
    } else {
      this.pitch = this.savedPitch;
      this.yaw = this.savedYaw;
    }
    return this.isTopDown;
  }

  public focusOnShips(ships: ShipEntity[]): void {
    if (ships.length === 0) return;
    const avgX = ships.reduce((a, s) => a + s.x, 0) / ships.length;
    const avgY = ships.reduce((a, s) => a + s.y, 0) / ships.length;
    this.targetX = Math.max(80, Math.min(this.arenaW - 80, avgX));
    this.targetZ = Math.max(80, Math.min(this.arenaH - 80, avgY));
    const maxR = Math.max(...ships.map((s) => UNITS[s.unitId]?.radius ?? 60));
    this.distance = Math.max(480, Math.min(2900, maxR * 8.5 + ships.length * 24));
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: this.targetX, y: this.targetZ };
    this._ndcVec.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this._ndcVec, this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.tmpVec)) {
      return { x: this.tmpVec.x, y: this.tmpVec.z };
    }
    return { x: this.targetX, y: this.targetZ };
  }

  public getMinimapViewport(): { cx: number; cy: number; vw: number; vh: number } {
    const aspect = this.width / Math.max(1, this.height);
    const spanY = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * this.distance * 2;
    return {
      cx: this.targetX,
      cy: this.targetZ,
      vw: Math.min(this.arenaW, spanY * aspect),
      vh: Math.min(this.arenaH, spanY / Math.max(0.45, Math.sin(this.pitch))),
    };
  }

  /** Returns player-controlled ship IDs whose world coordinates fall inside the current camera frustum. */
  public getOnScreenShipIds(ships: ShipEntity[], playerFaction: FactionId): number[] {
    this.camera.updateMatrixWorld();
    this._frustumMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._viewFrustum.setFromProjectionMatrix(this._frustumMat);
    const out: number[] = [];
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.faction !== playerFaction || s.dyingTimer > 0 || s.isAlliedAi) continue;
      this.tmpVec.set(s.x, 0, s.y);
      if (this._viewFrustum.containsPoint(this.tmpVec)) out.push(s.id);
    }
    return out;
  }

  public setKillCamEnabled(on: boolean): void {
    this.killCamEnabled = on;
    try {
      localStorage.setItem(KILL_CAM_STORAGE_KEY, on ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (!on) this.cancelKillCam();
  }

  public isKillCamEnabled(): boolean {
    return this.killCamEnabled;
  }

  public isKillCamActive(): boolean {
    return this.killCamShot !== null;
  }

  public setDirectorEnabled(on: boolean): void {
    if (this.directorEnabled === on) return;
    this.directorEnabled = on;
    if (on) {
      if (this.isTopDown) {
        this.isTopDown = false;
        this.pitch = this.savedPitch;
        this.yaw = this.savedYaw;
      }
      this.directorState = createDirectorState(this.targetX, this.targetZ, this.directorMode);
      const activeShot = this.directorMode === 'auto' ? 'duel' : this.directorMode;
      this.directorHud = {
        active: true,
        mode: this.directorMode,
        activeShotType: activeShot,
        shotLabel: DIRECTOR_SHOT_SHORT_LABEL[activeShot],
        transitionLabel: 'GLIDE',
        primaryShipId: null,
        primaryName: '',
        engagementLabel: 'Acquiring Close Engagement…',
        status: 'standby',
      };
      this.directorForceNext = false;
    } else {
      this.directorHud = null;
      this.directorForceNext = false;
      const targetFov = this.getEffectiveFov(this.gameSettings.battleFov);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
      }
    }
  }

  public setDirectorMode(mode: DirectorMode): void {
    this.directorMode = mode;
    if (!this.directorEnabled) {
      this.setDirectorEnabled(true);
      return;
    }
    this.directorState.mode = mode;
    this.directorState.activeShotType = mode === 'auto' ? this.directorState.activeShotType : mode;
    this.directorState.dwellElapsed = 0;
    this.directorState.shotTime = 0;
    this.directorState.transitionElapsed = 0;
    this.directorForceNext = mode !== 'auto';
    if (this.directorHud) {
      const activeShot = mode === 'auto' ? this.directorState.activeShotType : mode;
      this.directorHud = {
        ...this.directorHud,
        mode,
        activeShotType: activeShot,
        shotLabel: DIRECTOR_SHOT_SHORT_LABEL[activeShot],
      };
    }
  }

  public getDirectorMode(): DirectorMode {
    return this.directorMode;
  }

  public isDirectorEnabled(): boolean {
    return this.directorEnabled;
  }

  public cycleDirectorNext(): void {
    if (!this.directorEnabled) {
      this.setDirectorEnabled(true);
    }
    this.directorForceNext = true;
  }

  public getDirectorHudState(): DirectorHudState | null {
    if (!this.directorEnabled) return null;
    const activeShot = this.directorMode === 'auto' ? this.directorState.activeShotType : this.directorMode;
    return (
      this.directorHud ?? {
        active: true,
        mode: this.directorMode,
        activeShotType: activeShot,
        shotLabel: DIRECTOR_SHOT_SHORT_LABEL[activeShot],
        transitionLabel: 'GLIDE',
        primaryShipId: null,
        primaryName: '',
        engagementLabel: 'Acquiring Close Engagement…',
        status: 'standby',
      }
    );
  }

  public getKillCamHudState(): KillCamHudState | null {
    const shot = this.killCamShot;
    if (!shot) return null;
    return {
      active: true,
      unitName: shot.unitName,
      label: shot.label,
      faction: shot.faction,
      progress: Math.max(0, Math.min(1, shot.elapsed / Math.max(0.01, shot.duration))),
    };
  }

  public getKillCamTimeScale(): number {
    const shot = this.killCamShot;
    if (!shot) return 1.0;
    if (shot.elapsed < 1.35) return 0.36;
    if (shot.elapsed < 2.2) {
      const k = (shot.elapsed - 1.35) / 0.85;
      return 0.36 + easeInOutCubic(k) * 0.64;
    }
    return 1.0;
  }

  public cancelKillCam(): void {
    if (!this.killCamShot) return;
    const sp = this.killCamShot.savedPose;
    this.targetX = sp.targetX;
    this.targetZ = sp.targetZ;
    this.distance = sp.distance;
    this.pitch = sp.pitch;
    this.yaw = sp.yaw;
    this.isTopDown = sp.isTopDown;
    this.killCamShot = null;
  }

  public triggerKillCamForShip(ship: ShipEntity): boolean {
    const def = UNITS[ship.unitId];
    const cls = classifyKillCamTarget(def);
    if (!def || cls.priority === 'none') return false;
    const savedPose = this.killCamShot
      ? this.killCamShot.savedPose
      : {
          targetX: this.targetX,
          targetZ: this.targetZ,
          distance: this.distance,
          pitch: this.pitch,
          yaw: this.yaw,
          isTopDown: this.isTopDown,
        };
    const isMajor = cls.priority === 'flagship' || cls.priority === 'base';
    const sideSign = ship.id % 2 === 0 ? 1 : -1;
    // Place camera on a dramatic low 3/4 broadside angle off the bow
    const desiredDist = Math.max(290, Math.min(720, def.length * (cls.priority === 'base' ? 1.8 : 2.1)));
    this.triggeredKillIds.add(ship.id);
    this.killCamShot = {
      shipId: ship.id,
      x: ship.x,
      y: 0,
      z: ship.y,
      angle: ship.angle,
      shipLen: def.length,
      unitName: def.name,
      label: cls.label,
      faction: ship.faction,
      weight: cls.weight,
      elapsed: 0,
      duration: isMajor ? 4.6 : 3.8,
      targetYawOffset: sideSign * 0.72,
      targetPitch: cls.priority === 'base' ? 0.34 : 0.27,
      targetDist: desiredDist,
      savedPose,
    };
    return true;
  }

  private updateCameraTransform(shakeX: number, shakeY: number): void {
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    this.camera.position.set(
      this.targetX + Math.sin(this.yaw) * horiz + shakeX,
      vert + shakeY * 0.5,
      this.targetZ + Math.cos(this.yaw) * horiz + shakeY
    );
    this.camera.lookAt(this.targetX, 0, this.targetZ);
  }

  private syncBackdrop(sim: BattleSimulation): void {
    const key = `${sim.isDeepSpace ? 'deep_space' : sim.sectorId ?? 'skirmish'}_${sim.planetHue}_${Math.round(sim.worldW)}`;
    if (key === this.backdropSectorKey) return;
    this.backdropSectorKey = key;

    while (this.backdropGroup.children.length > 0) {
      const ch = this.backdropGroup.children[0];
      this.backdropGroup.remove(ch);
      disposeObject3D(ch);
    }
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      disposeObject3D(this.skyDome);
      this.skyDome = null;
    }
    if (this.distantStarGroup) {
      this.scene.remove(this.distantStarGroup);
      disposeObject3D(this.distantStarGroup);
      this.distantStarGroup = null;
    }
    if (this.spaceDust) {
      this.scene.remove(this.spaceDust);
      disposeObject3D(this.spaceDust);
      this.spaceDust = null;
    }
    this.backdropSunMat = null;
    this.backdropFogMats = [];
    this.backdropBhUpdate = null;
    this.backdropSpinner = null;
    this.backdropMoons = [];

    // Sector-reactive procedural Milky Way sky dome, spectral starfield & parallax dust
    const palette = getSpacePaletteForSector(sim.sectorId, sim.planetHue, sim.isDeepSpace);
    this.backdropPalette = palette;
    this.skyDome = createSpaceSkyDome(palette);
    this.skyDome.position.copy(this.camera.position);
    this.scene.add(this.skyDome);

    this.rebuildStarfield();

    if (palette.showDistantSun) {
      const keyLightDir = new THREE.Vector3(2600, 3200, 1800).normalize();
      this.distantStarGroup = createDistantSystemStar(
        keyLightDir,
        palette.sunColor,
        palette.sunGlowColor,
        78000
      );
      this.distantStarGroup.position.copy(this.camera.position);
      this.scene.add(this.distantStarGroup);
    }

    const mobileScale = isMobileDevice() ? 0.55 : 1;
    const dustBase = this.quality === 'low' ? 32 : this.quality === 'medium' ? 60 : 95;
    const dustCount = Math.max(20, Math.round(dustBase * mobileScale));
    this.spaceDust = createAmbientSpaceDust(
      dustCount,
      sim.worldW,
      sim.worldH,
      palette.coreColor.getHex(),
      palette.seed ^ 0x22af
    );
    (this.spaceDust.material as THREE.ShaderMaterial).uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.scene.add(this.spaceDust);

    // Pure deep-space hyperlane intercept: open rift starfield & tilted 3D nebula depth planes (no flat sprites)
    if (sim.isDeepSpace) {
      this.backdropGroup.add(createDeepNebulaDepthPlanes(palette, sim.worldW, sim.worldH));
      const fogLayer = createOrbitalFogSeparationLayer(palette, sim.worldW, sim.worldH, true);
      this.backdropGroup.add(fogLayer.group);
      this.backdropFogMats = fogLayer.materials;
      return;
    }

    const sid = sim.sectorId;
    const anisotropy = isMobileDevice() ? 1 : this.renderer.capabilities.getMaxAnisotropy();

    // True 3D tilted translucent nebula planes at varied depths beneath the tactical plane
    this.backdropGroup.add(createDeepNebulaDepthPlanes(palette, sim.worldW, sim.worldH));

    // Atmospheric mist veil separating the playable arena from bright orbital planets below
    const fogLayer = createOrbitalFogSeparationLayer(palette, sim.worldW, sim.worldH, false);
    this.backdropGroup.add(fogLayer.group);
    this.backdropFogMats = fogLayer.materials;

    // Colossal landmark anchored far beneath and behind the tactical plane so it dominates the sky without interfering with ships
    const anchor = new THREE.Vector3(WORLD_W * 1.15, -15200, -WORLD_H * 1.55);
    if (sid === 'erebus_core') {
      const bh = createBlackHoleGroup(5200);
      bh.group.position.copy(anchor);
      this.backdropGroup.add(bh.group);
      this.backdropBhUpdate = bh.update;
    } else if (sid === 'helios_drift') {
      const mat = createSunShaderMaterial(0xfff1b8, 0xff8022, 1.38);
      const sun = new THREE.Mesh(new THREE.SphereGeometry(6400, 48, 34), mat);
      sun.position.copy(anchor);
      this.backdropGroup.add(sun);
      const corona = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getRadialGlowTexture(),
          color: 0xffb347,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      corona.position.copy(anchor);
      corona.scale.setScalar(26000);
      this.backdropGroup.add(corona);
      this.backdropSunMat = mat;
    } else {
      let archetype: PlanetArchetype = 'gas_giant';
      let hasRing = true;
      let dualRing = true;
      let hasStorm = true;
      if (sid === 'thanaric_prime' || sid === 'scarlet_bastion') { archetype = 'fortified_world'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'xyntaria_prime') { archetype = 'verdant_world'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'vanati_prime' || sid === 'dronos_prime' || sid === 'valerion_forge' || sid === 'rust_haven' || sid === 'kepler_ridge') { archetype = 'industrial_world'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'obsidian_maw' || sid === 'cinder_spire' || sid === 'marrow_vault' || sid === 'orion_trench' || sid === 'ember_cradle' || sid === 'abyssal_shelf') { archetype = 'broken_planet'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'kestrel_belt' || sid === 'talon_drift' || sid === 'stygian_belt' || sid === 'quartz_chain') { archetype = 'asteroid_belt'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'voss_relay') { archetype = 'ice_world'; hasRing = true; dualRing = true; hasStorm = false; }
      else if (sid === 'eclipse_basin' || sid === 'kestrel_well') { archetype = 'ice_world'; hasRing = true; dualRing = false; hasStorm = false; }
      else if (sid === 'solaris_wells' || sid === 'drift_anchor' || sid === 'cygnus_rim' || sid === 'aurel_shoals' || sid === 'frost_veil' || sid === 'zenith_shelf' || sid === 'pale_spire' || sid === 'stratus_array' || sid === 'pelagic_yard' || sid === 'halcyon_dock') { archetype = 'ice_world'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'vermillion_reach' || sid === 'ash_expanse' || sid === 'nadir_basin' || sid === 'pyre_reach' || sid === 'verdigris_rim' || sid === 'trench_relay') { archetype = 'desert_world'; hasRing = false; dualRing = false; hasStorm = false; }
      else if (sid === 'typhon_reach' || sid === 'iron_gate' || sid === 'cobalt_rift' || sid === 'boreal_crown' || sid === 'khor_gate' || sid === 'drift_corona' || sid === 'sable_mire' || sid === 'cerulean_arch' || sid === 'hyperion_gate') { archetype = 'gas_giant'; hasRing = true; dualRing = true; hasStorm = true; }

      const radius = 10800;
      const isMob = isMobileDevice();
      const sphereSegW = isMob ? 40 : 64;
      const sphereSegH = isMob ? 30 : 48;
      const tex = generatePlanetTextureSet(archetype, sim.planetHue, 3100 + sim.planetHue * 17, hasRing, anisotropy);
      const planet = new THREE.Group();
      planet.position.copy(anchor);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, sphereSegW, sphereSegH),
        new THREE.MeshStandardMaterial({
          map: tex.colorMap,
          bumpMap: tex.bumpMap,
          bumpScale: archetype === 'gas_giant' ? 28 : 72,
          roughness: archetype === 'ice_world' ? 0.62 : 0.88,
          metalness: archetype === 'fortified_world' || archetype === 'industrial_world' ? 0.14 : 0.02,
          ...(tex.emissiveMap
            ? {
                emissive: new THREE.Color(0xffffff),
                emissiveMap: tex.emissiveMap,
                emissiveIntensity: archetype === 'broken_planet' ? 0.95 : 0.65,
              }
            : {}),
        })
      );
      planet.add(mesh);
      if (tex.cloudMap) {
        planet.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(radius * 1.022, isMob ? 32 : 48, isMob ? 24 : 36),
            new THREE.MeshStandardMaterial({ map: tex.cloudMap, transparent: true, opacity: 0.52, roughness: 0.94, metalness: 0.0, depthWrite: false })
          )
        );
      }
      if (hasStorm) {
        const storm = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getStormEyeTexture(),
            transparent: true,
            opacity: 0.68,
            depthWrite: false,
          })
        );
        storm.position.set(radius * 0.6, -radius * 0.22, radius * 0.82);
        storm.scale.set(radius * 0.9, radius * 0.44, 1);
        planet.add(storm);
      }
      planet.add(
        createAtmosphereMesh(
          radius,
          new THREE.Color().setHSL(sim.planetHue / 360, 0.55, 0.54).getHex(),
          0.44,
          3.6
        )
      );
      if (hasRing && tex.ringMap) {
        const innerR = radius * 1.32;
        const outerR = dualRing ? radius * 2.18 : radius * 2.02;
        const rGeo = new THREE.RingGeometry(innerR, outerR, 96);
        const posA = rGeo.attributes.position;
        const uvA = rGeo.attributes.uv;
        for (let i = 0; i < posA.count; i++) {
          uvA.setXY(i, (Math.hypot(posA.getX(i), posA.getY(i)) - innerR) / (outerR - innerR), 0.5);
        }
        const ring = new THREE.Mesh(
          rGeo,
          new THREE.MeshBasicMaterial({
            map: tex.ringMap,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.64,
            depthWrite: false,
          })
        );
        ring.rotation.x = Math.PI * 0.46;
        ring.rotation.y = 0.22;
        planet.add(ring);

        if (dualRing) {
          const outerInnerR = radius * 2.3;
          const outerOuterR = radius * 2.66;
          const outerGeo = new THREE.RingGeometry(outerInnerR, outerOuterR, 96);
          const oPos = outerGeo.attributes.position;
          const oUv = outerGeo.attributes.uv;
          for (let i = 0; i < oPos.count; i++) {
            oUv.setXY(i, (Math.hypot(oPos.getX(i), oPos.getY(i)) - outerInnerR) / (outerOuterR - outerInnerR), 0.5);
          }
          const outerBand = new THREE.Mesh(
            outerGeo,
            new THREE.MeshBasicMaterial({
              map: tex.ringMap,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.3,
              depthWrite: false,
            })
          );
          outerBand.rotation.x = Math.PI * 0.46;
          outerBand.rotation.y = 0.22;
          planet.add(outerBand);
        }
      }
      this.backdropGroup.add(planet);
      this.backdropSpinner = planet;

      // Colossal cratered matte orbiting moons framing the planet in the deep background
      const moonCount = archetype === 'asteroid_belt' ? 2 : 3;
      const styles: Array<'rocky' | 'icy' | 'volcanic' | 'dust'> =
        archetype === 'ice_world'
          ? ['icy', 'rocky', 'icy']
          : archetype === 'desert_world'
          ? ['dust', 'volcanic', 'rocky']
          : ['icy', 'rocky', 'dust'];
      const moonColors =
        archetype === 'ice_world'
          ? [0xc2d8e4, 0x9ab0c0, 0x8ea0b2]
          : archetype === 'desert_world'
          ? [0xc2926d, 0x99745c, 0x9b8e84]
          : [0xc2c8d2, 0x9ea3ad, 0x878d99];
      const moonPhases = [2.25, 2.85, 1.55];

      for (let m = 0; m < moonCount; m++) {
        const pivot = new THREE.Group();
        pivot.position.copy(anchor);
        pivot.rotation.set(0.08 - m * 0.04, 0, 0.04 + (m % 2) * 0.05);
        const orbit = radius * (hasRing ? 2.15 + m * 0.36 : 1.48 + m * 0.34);
        const mRadius = radius * (0.145 - m * 0.022);
        const speed = 0.018 / (1 + m * 0.45);
        const phase = moonPhases[m % moonPhases.length];
        const mTex = generateMoonTextureSet(styles[m % styles.length], moonColors[m % moonColors.length], 4200 + sim.planetHue * 11 + m * 57);
        const moonMesh = new THREE.Mesh(
          new THREE.SphereGeometry(mRadius, isMob ? 24 : 32, isMob ? 18 : 24),
          new THREE.MeshStandardMaterial({
            map: mTex.colorMap,
            bumpMap: mTex.bumpMap,
            bumpScale: 42,
            roughness: 0.96,
            metalness: 0.0,
          })
        );
        moonMesh.position.set(Math.cos(phase) * orbit, 0, Math.sin(phase) * orbit);
        pivot.add(moonMesh);
        this.backdropGroup.add(pivot);
        this.backdropMoons.push({ pivot, mesh: moonMesh, orbit, speed, phase });
      }
    }

    // Subtle asteroid cluster drifting beneath the tactical edge
    const beltCount = sid === 'kestrel_belt' ? 160 : 64;
    const asteroids = createInstancedAsteroidBelt(beltCount, 2200, 1600, 260, 0x6c6560, 14, 46, 9911);
    asteroids.position.set(WORLD_W * 0.5, -340, WORLD_H * 0.5);
    this.backdropGroup.add(asteroids);
  }

  private syncTacticalTerrain(sim: BattleSimulation): void {
    const terrain = sim.terrain;
    let h = terrain.length | 0;
    for (let i = 0; i < terrain.length; i++) {
      const f = terrain[i];
      h = Math.imul(h ^ ((Math.round(f.x) << 1) ^ Math.round(f.y) ^ ((f.rocks?.length ?? 0) << 16)), 16777619) | 0;
    }
    const key = `${terrain.length}:${h}`;
    if (key === this.terrainKey) return;
    this.terrainKey = key;

    while (this.terrainGroup.children.length > 0) {
      const ch = this.terrainGroup.children[0];
      this.terrainGroup.remove(ch);
      disposeObject3D(ch);
    }
    this.terrainRockMesh = null;
    this.terrainRocksMeta = [];
    this.terrainNebulaSprites = [];

    const rand = mulberry32(4179 ^ Math.round(sim.planetHue * 19));
    const colorScratch = new THREE.Color();
    const rockColors: number[] = [];

    for (const tf of sim.terrain) {
      // Tactical zone perimeter loop on the XZ naval plane
      const segs = 48;
      const pts: THREE.Vector3[] = [];
      const cos = Math.cos(tf.angle);
      const sin = Math.sin(tf.angle);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const lx = Math.cos(a) * tf.halfLength;
        const ly = Math.sin(a) * tf.halfWidth;
        pts.push(new THREE.Vector3(tf.x + lx * cos - ly * sin, -1.2, tf.y + lx * sin + ly * cos));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineCol =
        tf.kind === 'asteroid_belt'
          ? 0x94a3b8
          : tf.nebulaKind === 'ion_storm'
            ? 0xa855f7
            : 0x38bdf8;
      const ring = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({
          color: lineCol,
          transparent: true,
          opacity: tf.kind === 'asteroid_belt' ? 0.22 : 0.28,
          depthWrite: false,
        })
      );
      this.terrainGroup.add(ring);

      if (tf.kind === 'asteroid_belt' && tf.rocks) {
        for (const rk of tf.rocks) {
          const rRand = mulberry32(rk.seed + 17);
          const squoosh = 0.65 + rRand() * 0.45;
          this.terrainRocksMeta.push({
            x: rk.x,
            y: (rRand() - 0.5) * 14,
            z: rk.y,
            sx: rk.radius * (0.85 + rRand() * 0.35),
            sy: rk.radius * squoosh,
            sz: rk.radius * (0.85 + rRand() * 0.35),
            rx: rRand() * Math.PI * 2,
            ry: rRand() * Math.PI * 2,
            rz: rRand() * Math.PI * 2,
            spin: (rRand() < 0.5 ? -1 : 1) * (0.06 + rRand() * 0.14),
          });
          rockColors.push(rRand() < 0.35 ? 0x8b7e74 : rRand() < 0.7 ? 0x6b7280 : 0x575d69);

          // 2 small ambient satellite fragments around each tactical boulder
          for (let sub = 0; sub < 2; sub++) {
            const ang = rRand() * Math.PI * 2;
            const dist = rk.radius * (1.3 + rRand() * 0.9);
            const subR = Math.max(5, rk.radius * (0.22 + rRand() * 0.2));
            this.terrainRocksMeta.push({
              x: rk.x + Math.cos(ang) * dist,
              y: (rRand() - 0.5) * 32,
              z: rk.y + Math.sin(ang) * dist,
              sx: subR,
              sy: subR * 0.78,
              sz: subR * 0.92,
              rx: rRand() * Math.PI * 2,
              ry: rRand() * Math.PI * 2,
              rz: rRand() * Math.PI * 2,
              spin: (rRand() < 0.5 ? -1 : 1) * (0.18 + rRand() * 0.28),
            });
            rockColors.push(0x646b75);
          }
        }
      } else if (tf.kind === 'nebula') {
        const isIon = tf.nebulaKind === 'ion_storm';
        const cloudTex = getSoftCircleTexture();
        const puffCount = this.quality === 'low' ? 12 : 20;
        for (let i = 0; i < puffCount; i++) {
          const u = (rand() * 2 - 1) * 0.78;
          const v = (rand() * 2 - 1) * 0.78;
          const lx = u * tf.halfLength;
          const ly = v * tf.halfWidth;
          const wx = tf.x + lx * cos - ly * sin;
          const wz = tf.y + lx * sin + ly * cos;
          const wy = (rand() - 0.5) * 42;
          const tintHex = isIon
            ? i % 3 === 0
              ? 0xc084fc
              : i % 3 === 1
                ? 0x7e22ce
                : 0x38bdf8
            : i % 3 === 0
              ? 0x7dd3fc
              : i % 3 === 1
                ? 0x0284c7
                : 0x2dd4bf;
          const baseOp = isIon ? 0.13 + rand() * 0.08 : 0.11 + rand() * 0.07;
          const scale = (isIon ? 230 : 250) + rand() * 220;
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: cloudTex,
              color: tintHex,
              transparent: true,
              opacity: baseOp,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          sp.position.set(wx, wy, wz);
          sp.scale.set(scale * 1.15, scale * 0.72, 1);
          this.terrainGroup.add(sp);
          this.terrainNebulaSprites.push({
            sprite: sp,
            baseX: wx,
            baseZ: wz,
            baseOpacity: baseOp,
            phase: rand() * Math.PI * 2,
            scale,
            isIon,
          });
        }
      }
    }

    if (this.terrainRocksMeta.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1, 1);
      const pos = rockGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const jitter = 0.84 + Math.abs(Math.sin(vx * 7.3 + vy * 11.1 + vz * 5.7)) * 0.34;
        pos.setXYZ(i, vx * jitter, vy * jitter, vz * jitter);
      }
      rockGeo.computeVertexNormals();
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.91,
        metalness: 0.08,
        flatShading: true,
      });
      const mesh = new THREE.InstancedMesh(rockGeo, rockMat, this.terrainRocksMeta.length);
      mesh.frustumCulled = false;
      for (let i = 0; i < this.terrainRocksMeta.length; i++) {
        const m = this.terrainRocksMeta[i];
        this.dummy.position.set(m.x, m.y, m.z);
        this.dummy.rotation.set(m.rx, m.ry, m.rz);
        this.dummy.scale.set(m.sx, m.sy, m.sz);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        colorScratch.setHex(rockColors[i] ?? 0x6b7280);
        mesh.setColorAt(i, colorScratch);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.terrainRockMesh = mesh;
      this.terrainGroup.add(mesh);
    }
  }

  public clearDynamicShips(): void {
    for (const entry of this.shipVisuals.values()) {
      this.shipLayer.remove(entry.model.root);
      this.shipLayer.remove(entry.selRing);
      this.shipLayer.remove(entry.orderLine);
      this.shipLayer.remove(entry.lodIcon);
      disposeObject3D(entry.model.root);
      if (entry.clonedMats) {
        for (const m of entry.clonedMats) m.dispose();
        entry.clonedMats = undefined;
      }
      entry.orderLine.geometry.dispose();
      entry.orderLineMat.dispose();
    }
    this.shipVisuals.clear();
    this._fighterGroups.clear();
    for (const pool of this.fighterPools.values()) {
      pool.mesh.count = 0;
    }
    this.killCamShot = null;
    this.triggeredKillIds.clear();
    this.directorEnabled = false;
    this.directorState = createDirectorState(this.targetX, this.targetZ, this.directorMode);
    this.directorHud = null;
    this.directorForceNext = false;
    const targetFov = this.getEffectiveFov(this.gameSettings.battleFov);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private getOrCreateFighterPool(unitId: string, faction: FactionId): FighterPool {
    let pool = this.fighterPools.get(unitId);
    if (pool) return pool;
    const { hullGeo, mat } = getMergedFighterGeometry(unitId);
    const capacity = 96;
    const mesh = new THREE.InstancedMesh(hullGeo, mat, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.shipLayer.add(mesh);
    pool = { unitId, faction, mesh, capacity };
    this.fighterPools.set(unitId, pool);
    return pool;
  }

  /**
   * Pre-compiles WebGL shaders for the battle scene (backdrop, terrain, ships, projectiles, beams, particles)
   * while the loading overlay is visible to eliminate first-shot and first-explosion frame hitches.
   */
  public precompileShaders(sim?: BattleSimulation): void {
    if (this.disposed) return;
    try {
      if (sim) {
        this.syncBackdrop(sim);
        this.syncTacticalTerrain(sim);
        this.render(sim, 0.001, null);
      }
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Non-fatal fallback for restricted WebGL contexts
    }
  }

  public render(sim: BattleSimulation, dt: number, drag: DragRect | null): void {
    if (this.disposed) return;
    const safeDt = Math.max(0.001, Math.min(0.05, dt));

    this.syncBackdrop(sim);
    this.syncTacticalTerrain(sim);
    this._renderFrameIdx = (this._renderFrameIdx + 1) | 0;
    const isMobile = isMobileDevice();
    const bgStride = isMobile
      ? Math.max(3, this.lodProfile.backgroundUpdateStride)
      : this.lodProfile.backgroundUpdateStride;
    const updateBg = this._renderFrameIdx % bgStride === 0;
    const t = sim.elapsed;

    // Reduce background strain: skip rock/nebula motion on Low/mobile and throttle shaders by stride
    if (this.quality !== 'low' && !isMobile && updateBg) {
      if (this.terrainRockMesh && this.terrainRocksMeta.length > 0) {
        for (let i = 0; i < this.terrainRocksMeta.length; i++) {
          const m = this.terrainRocksMeta[i];
          this.dummy.position.set(m.x, m.y + Math.sin(t * 0.4 + i) * 2.2, m.z);
          this.dummy.rotation.set(m.rx + t * m.spin * 0.4, m.ry + t * m.spin, m.rz);
          this.dummy.scale.set(m.sx, m.sy, m.sz);
          this.dummy.updateMatrix();
          this.terrainRockMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.terrainRockMesh.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < this.terrainNebulaSprites.length; i++) {
        const n = this.terrainNebulaSprites[i];
        n.sprite.position.x = n.baseX + Math.sin(t * 0.16 + n.phase) * 18;
        n.sprite.position.z = n.baseZ + Math.cos(t * 0.13 + n.phase) * 14;
        const mat = n.sprite.material as THREE.SpriteMaterial;
        if (n.isIon) {
          const surge = Math.pow(Math.max(0, Math.sin(t * 2.6 + n.phase * 3.1)), 6);
          mat.opacity = n.baseOpacity + surge * 0.14;
        } else {
          mat.opacity = n.baseOpacity * (0.9 + Math.sin(t * 0.45 + n.phase) * 0.12);
        }
      }
    }
    if (this.skyDome) {
      this.skyDome.position.copy(this.camera.position);
      if (updateBg) (this.skyDome.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    }
    if (this.distantStarGroup) {
      this.distantStarGroup.position.copy(this.camera.position);
    }
    if (updateBg) {
      const pr = this.renderer.getPixelRatio();
      if (this.starfield) {
        const sm = this.starfield.material as THREE.ShaderMaterial;
        sm.uniforms.uTime.value = t;
        sm.uniforms.uPixelRatio.value = pr;
      }
      if (this.spaceDust) {
        const dm = this.spaceDust.material as THREE.ShaderMaterial;
        dm.uniforms.uTime.value = t;
        dm.uniforms.uPixelRatio.value = pr;
      }
      if (this.backdropSunMat) this.backdropSunMat.uniforms.uTime.value = t;
      for (const fm of this.backdropFogMats) {
        fm.uniforms.uTime.value = t;
      }
      if (this.backdropBhUpdate) this.backdropBhUpdate(t);
      if (this.backdropSpinner) this.backdropSpinner.rotation.y = t * 0.014;
      for (const m of this.backdropMoons) {
        const ang = m.phase + t * m.speed;
        m.mesh.position.set(Math.cos(ang) * m.orbit, 0, Math.sin(ang) * m.orbit);
        m.mesh.rotation.y = t * 0.08;
      }
    }

    // Auto-detect dying capital warships, flagships & home bases for cinematic kill camera
    if (!sim.isDemo && this.killCamEnabled) {
      let bestShip: ShipEntity | null = null;
      let bestWeight = 0;
      for (const s of sim.ships) {
        if (s.dyingTimer <= 0 || this.triggeredKillIds.has(s.id)) continue;
        if (s.faction === sim.enemyFaction && !s.detected && !sim.revealAll) continue;
        const cls = classifyKillCamTarget(UNITS[s.unitId]);
        if (cls.priority !== 'none' && cls.weight > bestWeight) {
          bestShip = s;
          bestWeight = cls.weight;
        }
      }
      if (bestShip) {
        const active = this.killCamShot;
        if (!active || bestWeight >= active.weight || active.elapsed > 1.0) {
          this.triggerKillCamForShip(bestShip);
        }
      }
    }

    // Camera shake strictly clamped to [0..1] trauma and scaled by user preference (disabled under reduced motion)
    const clampedTrauma = Math.max(0, Math.min(1, sim.shakeTrauma));
    const shakeScale = this.gameSettings.reducedMotion ? 0 : this.gfxSettings.screenShake;
    const shakeMag = clampedTrauma * clampedTrauma * 22 * shakeScale;
    const shakeX = shakeMag > 0.01 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
    const shakeY = shakeMag > 0.01 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

    if (this.killCamShot) {
      const shot = this.killCamShot;
      shot.elapsed += safeDt;
      const liveShip = sim.getShip(shot.shipId);
      if (liveShip) {
        shot.x = liveShip.x;
        shot.z = liveShip.y;
        shot.angle = liveShip.angle;
        const dp = 1 - liveShip.dyingTimer / Math.max(0.1, liveShip.dyingDuration);
        shot.y = -dp * 22;
      }

      if (shot.elapsed >= shot.duration) {
        if (this.directorEnabled) {
          // Hand off directly from Kill-Cam's final position so Auto-Director glides smoothly to next clash
          this.targetX = Math.max(80, Math.min(this.arenaW - 80, shot.x));
          this.targetZ = Math.max(80, Math.min(this.arenaH - 80, shot.z));
          this.distance = shot.targetDist;
          this.pitch = shot.targetPitch;
          this.yaw = -shot.angle + Math.PI * 0.5 + shot.targetYawOffset + shot.elapsed * 0.24;
          this.isTopDown = false;
          this.killCamShot = null;
        } else {
          this.cancelKillCam();
        }
        this.updateCameraTransform(shakeX, shakeY);
      } else {
        const inTime = 0.62;
        const outTime = 0.85;
        const outStart = shot.duration - outTime;
        const sp = shot.savedPose;
        const heroYaw = -shot.angle + Math.PI * 0.5 + shot.targetYawOffset + shot.elapsed * 0.24;

        let blend = 1.0;
        if (shot.elapsed < inTime) {
          blend = easeOutCubic(shot.elapsed / inTime);
        } else if (shot.elapsed > outStart) {
          blend = 1 - easeInOutCubic((shot.elapsed - outStart) / outTime);
        }

        // Shortest-angle lerp for yaw
        let dy = heroYaw - sp.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;

        const lookX = sp.targetX + (shot.x - sp.targetX) * blend;
        const lookY = shot.y * blend;
        const lookZ = sp.targetZ + (shot.z - sp.targetZ) * blend;
        const curYaw = sp.yaw + dy * blend;
        const curPitch = sp.pitch + (shot.targetPitch - sp.pitch) * blend;
        const curDist = sp.distance + (shot.targetDist - sp.distance) * blend;

        const horiz = Math.cos(curPitch) * curDist;
        const vert = Math.sin(curPitch) * curDist;
        this.camera.position.set(
          lookX + Math.sin(curYaw) * horiz + shakeX * 1.15,
          lookY + vert + shakeY * 0.65,
          lookZ + Math.cos(curYaw) * horiz + shakeY * 1.15
        );
        this.camera.lookAt(lookX, lookY + 4 * blend, lookZ);
      }
    } else {
      if (!sim.isDemo && this.directorEnabled) {
        const dirRes = stepCinematicDirector(
          this.directorState,
          {
            targetX: this.targetX,
            targetZ: this.targetZ,
            distance: this.distance,
            pitch: this.pitch,
            yaw: this.yaw,
            fov: this.camera.fov,
          },
          {
            ships: sim.ships,
            worldW: sim.worldW,
            worldH: sim.worldH,
            playerFaction: sim.playerFaction,
            revealAll: sim.revealAll,
            areFactionsHostile: (a, b) => sim.areFactionsHostile(a, b),
            isShipVisible: (ship) => sim.isShipVisibleToFaction(ship, sim.playerFaction),
          },
          safeDt,
          { forceNext: this.directorForceNext },
        );
        this.directorForceNext = false;
        this.targetX = dirRes.pose.targetX;
        this.targetZ = dirRes.pose.targetZ;
        this.distance = dirRes.pose.distance;
        this.pitch = dirRes.pose.pitch;
        this.yaw = dirRes.pose.yaw;
        this.savedPitch = dirRes.pose.pitch;
        this.savedYaw = dirRes.pose.yaw;
        this.isTopDown = false;
        if (dirRes.pose.fov !== undefined && Math.abs(dirRes.pose.fov - this.camera.fov) > 0.08) {
          this.camera.fov = dirRes.pose.fov;
          this.camera.updateProjectionMatrix();
        }
        this.directorHud = dirRes.hud;
      }
      this.updateCameraTransform(shakeX, shakeY);
    }

    // Collect up to 4 active localized shield hits per shipId (zero per-frame GC allocations)
    const rippleMap = this._rippleMap;
    for (const val of rippleMap.values()) {
      val.count = 0;
      this._ripplePool.push(val);
    }
    rippleMap.clear();
    for (let i = 0; i < sim.ripples.length; i++) {
      const r = sim.ripples[i];
      const a = Math.max(0, r.life / Math.max(0.01, r.maxLife));
      let slot = rippleMap.get(r.shipId);
      if (!slot) {
        slot =
          this._ripplePool.length > 0
            ? this._ripplePool.pop()!
            : { count: 0, items: [null, null, null, null], intensities: new Float32Array(4) };
        slot.count = 1;
        slot.items[0] = r;
        slot.intensities[0] = a;
        rippleMap.set(r.shipId, slot);
      } else if (slot.count < 4) {
        const idx = slot.count++;
        slot.items[idx] = r;
        slot.intensities[idx] = a;
      } else {
        let minIdx = 0;
        let minVal = slot.intensities[0];
        for (let k = 1; k < 4; k++) {
          if (slot.intensities[k] < minVal) {
            minVal = slot.intensities[k];
            minIdx = k;
          }
        }
        if (a > minVal) {
          slot.items[minIdx] = r;
          slot.intensities[minIdx] = a;
        }
      }
    }

    const showLodIcons = !this.killCamShot && this.distance > 4200;
    const isHeavyFleet = sim.ships.length > 42;
    const isExtremeFleet = sim.ships.length > 90;
    this.camera.updateMatrixWorld();
    this._frustumMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this._viewFrustum.setFromProjectionMatrix(this._frustumMat);
    const viewFrustum = this._viewFrustum;
    const cullPt = this._cullSphere;
    const camPosX = this.camera.position.x;
    const camPosZ = this.camera.position.z;
    const aliveNonFighters = this._aliveNonFighters;
    aliveNonFighters.clear();
    const fighterGroups = this._fighterGroups;
    for (const arr of fighterGroups.values()) arr.length = 0;

    // Keep tactical grid/border/starfield synced to expanded arenas (e.g., 1v1v1 3-way battles)
    if (this.arenaW !== sim.worldW || this.arenaH !== sim.worldH) {
      this.arenaW = sim.worldW;
      this.arenaH = sim.worldH;
      if (this.tacticalGrid) {
        this.tacticalGrid.position.set(this.arenaW / 2, -2, this.arenaH / 2);
        this.tacticalGrid.scale.set(this.arenaW / WORLD_W, 1, this.arenaH / WORLD_W);
      }
      if (this.tacticalBorder) {
        this.tacticalBorder.scale.set(this.arenaW / WORLD_W, 1, this.arenaH / WORLD_H);
      }
      if (this.starfield) {
        this.starfield.position.set(this.arenaW / 2, 0, this.arenaH / 2);
      }
      if (this.whiteStarDots) {
        this.whiteStarDots.position.set(this.arenaW / 2, 0, this.arenaH / 2);
      }
    }

    let onScreenWarships = 0;
    for (let si = 0; si < sim.ships.length; si++) {
      const s = sim.ships[si];
      const def = UNITS[s.unitId];
      if (!def) continue;
      if (s.faction !== sim.playerFaction && !s.detected && !sim.revealAll && s.dyingTimer <= 0) {
        continue;
      }

      if (def.isStarfighter) {
        let arr = fighterGroups.get(s.unitId);
        if (!arr) {
          arr = [];
          fighterGroups.set(s.unitId, arr);
        }
        arr.push(s);
        continue;
      }

      aliveNonFighters.add(s.id);
      let entry = this.shipVisuals.get(s.id);
      if (!entry) {
        const model = buildShipModel(s.unitId, s.faction);
        const selMat = new THREE.MeshBasicMaterial({
          color: s.faction === 'thanaric' ? 0xf59e0b : s.faction === 'xyntaria' ? 0x22c55e : s.faction === 'dronos' ? 0xf97316 : 0x38bdf8,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        });
        const selRing = new THREE.Mesh(this.selRingGeo, selMat);
        selRing.scale.set(def.length * 0.58, 1, def.width * 0.72);
        selRing.position.y = -4;
        selRing.visible = false;

        const orderLineMat = new THREE.LineDashedMaterial({
          color: 0x38bdf8,
          dashSize: 16,
          gapSize: 10,
          transparent: true,
          opacity: 0.72,
        });
        const orderGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(),
          new THREE.Vector3(),
        ]);
        const orderLine = new THREE.Line(orderGeo, orderLineMat);
        orderLine.visible = false;

        const lodIcon = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getFactionIconTexture(s.faction, def.shipClass === 'capital' || def.shipClass === 'base'),
            transparent: true,
            opacity: 0.9,
            depthTest: false,
          })
        );
        lodIcon.scale.setScalar(def.shipClass === 'base' ? 110 : def.shipClass === 'capital' ? 88 : 62);
        lodIcon.visible = false;

        let forwardBarrier: THREE.Mesh | undefined;
        let forwardBarrierMat: THREE.MeshBasicMaterial | undefined;
        if (s.unitId === 'providence') {
          const arcR = def.length * 0.64;
          const arcH = Math.max(44, def.width * 0.65);
          const barGeo = new THREE.CylinderGeometry(
            arcR,
            arcR * 0.94,
            arcH,
            24,
            1,
            true,
            Math.PI * 0.5 - Math.PI * 0.42,
            Math.PI * 0.84
          );
          forwardBarrierMat = new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false,
          });
          forwardBarrier = new THREE.Mesh(barGeo, forwardBarrierMat);
          forwardBarrier.position.set(def.length * 0.14, 4, 0);
          model.root.add(forwardBarrier);
        }

        // Localized per-ship hyperspace arrival streaks (brief 1.9s exit wake on mobile warships)
        let hyperSegs: THREE.LineSegments | undefined;
        let hyperMat: THREE.LineBasicMaterial | undefined;
        let hyperDrift = 0;
        if (def.shipClass !== 'base' && def.shipClass !== 'structure' && s.dyingTimer <= 0 && !hideCheckPending(s.faction, sim.playerFaction, s.identified, sim.revealAll)) {
          const streaks = isExtremeFleet ? 5 : 7;
          const shipLen = Math.max(36, def.length);
          const shipRad = Math.max(16, def.width * 0.72);
          const hColorHex =
            s.faction === 'thanaric' ? 0xfbbf24 : s.faction === 'xyntaria' ? 0x34d399 : s.faction === 'dronos' ? 0xfb923c : 0x38bdf8;
          const headCol = this.tmpColor.setHex(hColorHex).lerp(this._whiteColor, 0.5);
          const hr = headCol.r;
          const hg = headCol.g;
          const hb = headCol.b;
          const posArr = new Float32Array(streaks * 6);
          const colArr = new Float32Array(streaks * 6);
          for (let k = 0; k < streaks; k++) {
            const ang = (k / streaks) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const rad = shipRad * (0.9 + Math.random() * 0.65);
            const ry = Math.sin(ang) * rad * 0.6;
            const rz = Math.cos(ang) * rad;
            const headX = shipLen * (0.18 + Math.random() * 0.24);
            const tailX = headX - shipLen * (0.72 + Math.random() * 0.68);
            posArr[k * 6] = headX;
            posArr[k * 6 + 1] = ry;
            posArr[k * 6 + 2] = rz;
            posArr[k * 6 + 3] = tailX;
            posArr[k * 6 + 4] = ry;
            posArr[k * 6 + 5] = rz;
            const bright = 0.58 + Math.random() * 0.35;
            colArr[k * 6] = hr * bright;
            colArr[k * 6 + 1] = hg * bright;
            colArr[k * 6 + 2] = hb * bright;
            colArr[k * 6 + 3] = hr * bright * 0.03;
            colArr[k * 6 + 4] = hg * bright * 0.03;
            colArr[k * 6 + 5] = hb * bright * 0.03;
          }
          const hGeo = new THREE.BufferGeometry();
          hGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
          hGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
          hyperMat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          });
          hyperSegs = new THREE.LineSegments(hGeo, hyperMat);
          model.root.add(hyperSegs);
          hyperDrift = shipLen * 0.55;
        }

        this.shipLayer.add(model.root);
        this.shipLayer.add(selRing);
        this.shipLayer.add(orderLine);
        this.shipLayer.add(lodIcon);

        entry = {
          model,
          unitId: s.unitId,
          faction: s.faction,
          prevAngle: s.angle,
          bankAngle: 0,
          selRing,
          orderLine,
          orderLineMat,
          lodIcon,
          shieldPulse: 0,
          diePitchSeed: (s.id % 2 === 0 ? 1 : -1) * 0.25,
          dieRollSeed: (s.id % 3 === 0 ? 1 : -1) * 0.55,
          forwardBarrier,
          forwardBarrierMat,
          hyperSegs,
          hyperMat,
          hyperAge: 0,
          hyperDrift,
        };
        this.shipVisuals.set(s.id, entry);
      }

      // Compute weighted banking into turns
      let dAng = s.angle - entry.prevAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      entry.prevAngle = s.angle;
      const targetBank = Math.max(-0.34, Math.min(0.34, (dAng / Math.max(0.016, safeDt)) * 0.16));
      entry.bankAngle += (targetBank - entry.bankAngle) * Math.min(1, safeDt * 6);

      // Gentle vertical bobbing for living warships; staged pitch/roll sink during destruction
      let yPos = Math.sin(t * 0.9 + s.id * 1.1) * 2.2;
      let pitchRot = 0;
      let rollRot = entry.bankAngle;
      let alphaScale = 1.0;

      if (s.dyingTimer > 0) {
        const dp = 1 - s.dyingTimer / Math.max(0.1, s.dyingDuration);
        const elapsedDie = Math.max(0, s.dyingDuration - s.dyingTimer);
        yPos -= dp * (def.shipClass === 'base' ? 18 : 34);
        pitchRot = (s.deadSpinPitch ?? entry.diePitchSeed) * elapsedDie * 0.42;
        rollRot += (s.deadSpinRoll ?? entry.dieRollSeed) * elapsedDie * 0.46;
        alphaScale = Math.max(0.76, 1 - dp * 0.18);
      }

      // Strict frustum culling: off-screen assets are never rendered regardless of fleet size
      const hideUnidentified = s.faction !== sim.playerFaction && !s.identified && !sim.revealAll && s.dyingTimer <= 0;
      const tierScale = Math.max(1, s.commandTierScale ?? 1);
      const cullRadius = Math.max(def.length, def.width, 150) * tierScale * 1.45;
      cullPt.center.set(s.x, yPos, s.y);
      cullPt.radius = cullRadius;
      const inFrustum = !hideUnidentified && viewFrustum.intersectsSphere(cullPt);
      const distToCam = Math.hypot(s.x - camPosX, s.y - camPosZ);
      const lod = this.lodProfile;
      const detailCutoff = isMobile ? lod.shipDetailDist * 0.72 : lod.shipDetailDist;
      const abCutoff = isMobile ? lod.afterburnerDist * 0.72 : lod.afterburnerDist;
      const skipDetailAnim =
        !inFrustum ||
        (!s.selected && distToCam > detailCutoff) ||
        (isExtremeFleet && distToCam > Math.min(1800, detailCutoff) && !s.selected) ||
        (isHeavyFleet && distToCam > Math.min(2800, detailCutoff) && !s.selected);
      const showAfterburners = inFrustum && (s.selected || distToCam <= abCutoff);

      entry.model.root.visible = inFrustum;
      if (!inFrustum) {
        entry.selRing.visible = false;
        entry.orderLine.visible = false;
        entry.lodIcon.visible = false;
        continue;
      }
      onScreenWarships++;

      entry.model.root.position.set(s.x, yPos, s.y);
      entry.model.root.rotation.order = 'YXZ';
      entry.model.root.rotation.y = -s.angle;
      entry.model.body.rotation.x = rollRot;
      entry.model.body.rotation.z = pitchRot;
      entry.model.root.scale.setScalar(alphaScale * (s.commandTierScale ?? 1));

      // Animate & retire localized hyperspace arrival streaks strictly after 1.45s
      if (entry.hyperSegs && entry.hyperMat) {
        const age = (entry.hyperAge ?? 0) + safeDt;
        entry.hyperAge = age;
        if (age >= 1.45 || s.dyingTimer > 0) {
          entry.model.root.remove(entry.hyperSegs);
          entry.hyperSegs.geometry.dispose();
          entry.hyperMat.dispose();
          entry.hyperSegs = undefined;
          entry.hyperMat = undefined;
        } else {
          const p = age / 1.45;
          entry.hyperMat.opacity = Math.max(0, 1 - Math.pow(p, 1.8)) * 0.68;
          entry.hyperSegs.position.x = -age * (entry.hyperDrift ?? 0);
        }
      }

      // Hide tiny flush hull decals on distant unselected ships during heavy 20v20 fleet overviews
      const showDecals = s.selected || distToCam <= lod.shipDetailDist * 0.85;
      const decals = entry.model.decalMeshes;
      for (let di = 0; di < decals.length; di++) {
        decals[di].visible = showDecals;
      }

      if (!skipDetailAnim) {
        // Live rotating turrets aligned to sim turret states
        for (const rig of entry.model.turrets) {
          const st = s.turrets[rig.hardpointIndex];
          if (!st) continue;
          // Relative yaw inside ship frame (since ship yaw = -s.angle, world turret angle = -st.angle)
          rig.pivot.rotation.y = -(st.angle - s.angle);
          rig.barrelGroup.position.x = -st.recoil * 0.9;
        }

        // Live volumetric Mach afterburners + reactor throat pulse (dead ships cut power with sputters)
        const speedMag = Math.hypot(s.vx, s.vy);
        const speedRatio = Math.min(1.6, speedMag / Math.max(10, def.speed));
        const dpDead = s.dyingTimer > 0 ? 1 - s.dyingTimer / Math.max(0.1, s.dyingDuration) : 0;
        const aliveDrive =
          s.dyingTimer > 0
            ? dpDead < 0.28 && Math.sin(t * 42 + s.id * 3.1) > 0.35
              ? 0.22 * (1 - dpDead / 0.28)
              : 0
            : 1.0;
        for (const eg of entry.model.engineGlows) {
          eg.visible = aliveDrive > 0.02;
          if (!eg.userData?.isMergedEngineGlow) {
            const pulse = (0.72 + speedRatio * 0.52 + Math.sin(t * 14 + s.id) * 0.08) * aliveDrive;
            eg.scale.set(Math.max(0.05, pulse), 1, 1);
          }
        }
        for (const ab of entry.model.afterburners) {
          if (!showAfterburners) {
            ab.pivot.visible = false;
            continue;
          }
          const flicker = 0.92 + Math.sin(t * 28 + s.id * 1.7 + ab.phase) * 0.09;
          const thrust = Math.max(0.28, Math.min(1.65, 0.36 + speedRatio * 1.15)) * aliveDrive;
          const lenFactor = thrust * flicker;
          const radFactor = 0.72 + 0.34 * Math.min(1.2, speedRatio);
          ab.pivot.visible = aliveDrive > 0.04;
          if (ab.pivot.userData?.isMergedAfterburner) {
            ab.outerMat.uniforms.uThrustLen.value = lenFactor;
            ab.outerMat.uniforms.uThrustRad.value = radFactor;
            ab.innerMat.uniforms.uThrustLen.value = lenFactor;
            ab.innerMat.uniforms.uThrustRad.value = radFactor;
          } else {
            const lenScale = ab.baseLen * lenFactor;
            const radScale = ab.baseRadius * radFactor;
            ab.pivot.scale.set(lenScale / Math.max(0.01, ab.baseLen), radScale / Math.max(0.01, ab.baseRadius), radScale / Math.max(0.01, ab.baseRadius));
          }
          ab.outerMat.uniforms.uTime.value = t + ab.phase;
          ab.outerMat.uniforms.uIntensity.value = thrust * 0.95;
          ab.innerMat.uniforms.uTime.value = t + ab.phase * 1.3;
          ab.innerMat.uniforms.uIntensity.value = thrust * 1.15;
        }

        // Progressive hull scorch darkening & fiery breach glow for damaged/dead hulls (disabled on Low preset)
        // Clone shared faction materials once per damaged ship so healthy ships stay pristine
        const hpFrac = s.maxHull > 0 ? Math.max(0, Math.min(1, s.hull / s.maxHull)) : 1;
        if (lod.damageScorchEnabled && (hpFrac < 0.72 || s.dyingTimer > 0)) {
          if (!entry.damageMatsCloned) {
            entry.damageMatsCloned = true;
            const matMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
            const clonedList: THREE.MeshStandardMaterial[] = [];
            entry.model.body.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
              if (mesh.userData?.isDecal || mesh.userData?.isNavLight) return;
              const orig = mesh.material as THREE.MeshStandardMaterial;
              if (orig.isMeshStandardMaterial && orig.color && !orig.transparent) {
                let clone = matMap.get(orig);
                if (!clone) {
                  clone = orig.clone();
                  clone.userData.__baseColor = orig.color.getHex();
                  matMap.set(orig, clone);
                  clonedList.push(clone);
                }
                mesh.material = clone;
              }
            });
            entry.clonedMats = clonedList;
          }
          const damageAmt = s.dyingTimer > 0 ? 1 : (0.72 - hpFrac) / 0.72;
          const flickerEmber =
            s.dyingTimer > 0 || hpFrac < 0.35
              ? Math.max(0, 0.14 + Math.sin(t * 16 + s.id * 2.3) * 0.11) * damageAmt
              : 0;
          const scorch = s.dyingTimer > 0 ? 0.34 : 1 - damageAmt * 0.42;
          if (entry.clonedMats) {
            for (const mat of entry.clonedMats) {
              const baseHex = mat.userData.__baseColor as number | undefined;
              if (baseHex !== undefined) {
                this.tmpColor.setHex(baseHex).multiplyScalar(scorch);
                mat.color.copy(this.tmpColor);
              }
              if (mat.emissive && flickerEmber > 0) {
                mat.emissive.setRGB(flickerEmber * 1.4, flickerEmber * 0.42, flickerEmber * 0.08);
              }
            }
          }
        }
      }

      // Non-spinning localized hexagonal Fresnel shield impact flashes on silhouette shell (distance-LOD culled)
      const ripSlot = rippleMap.get(s.id);
      if (ripSlot && ripSlot.count > 0 && s.maxShield > 0 && s.shield > 0 && distToCam <= lod.shieldRippleDist) {
        entry.model.shieldMesh.visible = true;
        entry.model.shieldMesh.rotation.set(rollRot, 0, pitchRot);
        const sm = entry.model.shieldMesh.material as THREE.ShaderMaterial;
        const shieldGeo = entry.model.shieldMesh.geometry;
        if (sm.uniforms && shieldGeo) {
          if (!shieldGeo.boundingBox) shieldGeo.computeBoundingBox();
          const bb = shieldGeo.boundingBox!;
          const bcx = (bb.min.x + bb.max.x) * 0.5;
          const bcy = (bb.min.y + bb.max.y) * 0.5;
          const bcz = (bb.min.z + bb.max.z) * 0.5;
          const bhx = Math.max(1, (bb.max.x - bb.min.x) * 0.5);
          const bhy = Math.max(1, (bb.max.y - bb.min.y) * 0.5);
          const bhz = Math.max(1, (bb.max.z - bb.min.z) * 0.5);
          const maxRayDist = Math.hypot(bhx, bhy, bhz) * 1.8;
          const cosA = Math.cos(s.angle);
          const sinA = Math.sin(s.angle);
          const tierScale = Math.max(1, s.commandTierScale ?? 1);

          const uHits = sm.uniforms.uHits.value as THREE.Vector4[];
          const uAges = sm.uniforms.uHitAges.value as THREE.Vector4;
          let peakIntensity = 0;

          for (let hi = 0; hi < 4; hi++) {
            if (hi < ripSlot.count && ripSlot.items[hi]) {
              const r = ripSlot.items[hi]!;
              let cached = this._rippleLocalCache.get(r);
              if (!cached) {
                const targetY = bcy + (r.vertJitter ?? 0) * bhy * 0.7;
                let hitOk = false;
                if (r.hitX !== undefined && r.hitY !== undefined) {
                  const rxW = (r.hitX - s.x) / tierScale;
                  const rzW = (r.hitY - s.y) / tierScale;
                  const lx = rxW * cosA + rzW * sinA;
                  const lz = -rxW * sinA + rzW * cosA;
                  let ldx = 0;
                  let ldz = 0;
                  if (r.dirX !== undefined && r.dirY !== undefined && Math.hypot(r.dirX, r.dirY) > 1e-4) {
                    ldx = r.dirX * cosA + r.dirY * sinA;
                    ldz = -r.dirX * sinA + r.dirY * cosA;
                  } else {
                    ldx = bcx - lx;
                    ldz = bcz - lz;
                  }
                  const dLen = Math.hypot(ldx, ldz);
                  if (dLen > 1e-4) {
                    const ndx = ldx / dLen;
                    const ndz = ldz / dLen;
                    const ox = lx - ndx * maxRayDist;
                    const oz = lz - ndz * maxRayDist;
                    hitOk = intersectRayWithShieldGeometry(ox, targetY, oz, ndx, 0, ndz, shieldGeo, this.tmpVec);
                    if (!hitOk) {
                      const tx = Math.max(bb.min.x + bhx * 0.25, Math.min(bb.max.x - bhx * 0.25, lx));
                      const tz = Math.max(bb.min.z + bhz * 0.25, Math.min(bb.max.z - bhz * 0.25, lz));
                      hitOk = intersectRayWithShieldGeometry(ox, targetY, oz, tx - ox, 0, tz - oz, shieldGeo, this.tmpVec);
                    }
                  }
                }
                if (!hitOk) {
                  const localAngle = r.angle - s.angle;
                  const dxOut = Math.cos(localAngle);
                  const dzOut = Math.sin(localAngle);
                  const ox = bcx + dxOut * maxRayDist;
                  const oz = bcz + dzOut * maxRayDist;
                  hitOk = intersectRayWithShieldGeometry(ox, targetY, oz, -dxOut, 0, -dzOut, shieldGeo, this.tmpVec);
                }
                if (!hitOk) {
                  const localAngle = r.angle - s.angle;
                  this.tmpVec.set(bcx + Math.cos(localAngle) * bhx * 0.9, targetY, bcz + Math.sin(localAngle) * bhz * 0.9);
                }
                cached = { x: this.tmpVec.x, y: this.tmpVec.y, z: this.tmpVec.z };
                this._rippleLocalCache.set(r, cached);
              }

              const frac = Math.max(0, Math.min(1, ripSlot.intensities[hi]));
              const eased = Math.pow(frac, 0.72);
              const age = 1 - frac;
              if (eased > peakIntensity) peakIntensity = eased;
              uHits[hi].set(cached.x, cached.y, cached.z, eased);
              if (hi === 0) uAges.x = age;
              else if (hi === 1) uAges.y = age;
              else if (hi === 2) uAges.z = age;
              else uAges.w = age;
            } else {
              uHits[hi].set(0, 0, 0, 0);
            }
          }
          sm.uniforms.uIntensity.value = peakIntensity;
          sm.uniforms.uTime.value = t;
        }
      } else {
        entry.model.shieldMesh.visible = false;
      }

      // Providence directional frontal shield barrier wall (arc + impact flash)
      if (entry.forwardBarrier && entry.forwardBarrierMat) {
        const active =
          s.dyingTimer <= 0 &&
          (s.forwardBarrierCooldown ?? 0) <= 0 &&
          (s.forwardBarrierHp ?? 0) > 0;
        entry.forwardBarrier.visible = active;
        if (active) {
          const flash = Math.max(0, Math.min(1, (s.barrierFlashTimer ?? 0) / 0.22));
          const hpFrac = Math.max(0.25, (s.forwardBarrierHp ?? 1) / Math.max(1, s.maxForwardBarrierHp ?? 1));
          entry.forwardBarrierMat.opacity = 0.24 * hpFrac + flash * 0.52;
          entry.forwardBarrierMat.color.setHex(flash > 0.15 ? 0xa7f3d0 : 0x34d399);
        }
      }

      // Sleek hull-hugging elliptical selection ring (hidden during title demo)
      entry.selRing.visible = !sim.isDemo && s.selected && s.dyingTimer <= 0;
      if (entry.selRing.visible) {
        entry.selRing.position.set(s.x, -4, s.y);
        entry.selRing.rotation.y = -s.angle;
      }

      // Order vector dashed line
      if (!sim.isDemo && s.selected && s.dyingTimer <= 0 && (s.order === 'move' || s.order === 'attack' || s.order === 'escort' || s.order === 'retreat')) {
        let tx = s.orderX;
        let ty = s.orderY;
        if (s.orderTargetId !== null) {
          const tgt = sim.getShip(s.orderTargetId);
          if (tgt) {
            tx = tgt.x;
            ty = tgt.y;
          }
        }
        const dxOrd = tx - s.x;
        const dyOrd = ty - s.y;
        const minOrdDist = def.radius + 16;
        if (this.gameSettings.showOrderLines && dxOrd * dxOrd + dyOrd * dyOrd > minOrdDist * minOrdDist) {
          entry.orderLine.visible = true;
          const posArr = entry.orderLine.geometry.attributes.position as THREE.BufferAttribute;
          const prevX0 = posArr.getX(0);
          const prevZ0 = posArr.getZ(0);
          const prevX1 = posArr.getX(1);
          const prevZ1 = posArr.getZ(1);
          if (
            Math.abs(prevX0 - s.x) > 0.25 ||
            Math.abs(prevZ0 - s.y) > 0.25 ||
            Math.abs(prevX1 - tx) > 0.25 ||
            Math.abs(prevZ1 - ty) > 0.25
          ) {
            posArr.setXYZ(0, s.x, -2, s.y);
            posArr.setXYZ(1, tx, -2, ty);
            posArr.needsUpdate = true;
            entry.orderLine.computeLineDistances();
          }
          const lineHex =
            s.order === 'attack'
              ? 0xf87171
              : s.order === 'escort'
              ? 0x4ade80
              : s.order === 'retreat'
              ? 0xfbbf24
              : 0x38bdf8;
          if (entry.orderLineMat.color.getHex() !== lineHex) {
            entry.orderLineMat.color.setHex(lineHex);
          }
        } else {
          entry.orderLine.visible = false;
        }
      } else {
        entry.orderLine.visible = false;
      }

      // Distant tactical LOD icon
      entry.lodIcon.visible = showLodIcons && s.dyingTimer <= 0;
      if (entry.lodIcon.visible) {
        entry.lodIcon.position.set(s.x, 45, s.y);
      }
    }

    // Update dynamic FX LOD based on actual frustum-visible warship count
    sim.setOnScreenWarshipCount(onScreenWarships);

    // Remove dead/expired ship meshes
    for (const [id, entry] of this.shipVisuals.entries()) {
      if (!aliveNonFighters.has(id)) {
        this.shipLayer.remove(entry.model.root);
        this.shipLayer.remove(entry.selRing);
        this.shipLayer.remove(entry.orderLine);
        this.shipLayer.remove(entry.lodIcon);
        disposeObject3D(entry.model.root);
        if (entry.clonedMats) {
          for (const m of entry.clonedMats) m.dispose();
          entry.clonedMats = undefined;
        }
        entry.orderLine.geometry.dispose();
        entry.orderLineMat.dispose();
        if (entry.hyperSegs) {
          entry.hyperSegs.geometry.dispose();
          entry.hyperMat?.dispose();
          entry.hyperSegs = undefined;
          entry.hyperMat = undefined;
        }
        this.shipVisuals.delete(id);
      }
    }

    // Update instanced starfighter pools (frustum + distance culled so off-screen fighters aren't rendered)
    const lodFxLoop = this.lodProfile;
    const fighterCullSq = (lodFxLoop.fighterCullDist * (isMobile ? 0.72 : 1.0)) ** 2;
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;

    for (const pool of this.fighterPools.values()) {
      pool.mesh.count = 0;
    }
    for (const [unitId, list] of fighterGroups.entries()) {
      if (list.length === 0) continue;
      const pool = this.getOrCreateFighterPool(unitId, list[0].faction);
      const cap = Math.min(pool.capacity, list.length);
      let drawn = 0;
      for (let i = 0; i < cap; i++) {
        const s = list[i];
        const dxF = s.x - camX;
        const dzF = s.y - camZ;
        if (dxF * dxF + dzF * dzF > fighterCullSq) continue;
        cullPt.center.set(s.x, s.alt, s.y);
        cullPt.radius = 65;
        if (!viewFrustum.intersectsSphere(cullPt)) continue;

        if (s.dyingTimer > 0) {
          const elapsedDie = Math.max(0, s.dyingDuration - s.dyingTimer);
          const alt = s.alt - elapsedDie * 58;
          this.dummy.position.set(s.x, alt, s.y);
          this.dummy.rotation.order = 'YXZ';
          this.dummy.rotation.y = -s.angle + (s.deadSpinYaw ?? 8) * elapsedDie;
          this.dummy.rotation.x = (s.deadSpinPitch ?? 6) * elapsedDie;
          this.dummy.rotation.z = (s.deadSpinRoll ?? 10) * elapsedDie;
          this.dummy.scale.setScalar(Math.max(0.55, 1 - (elapsedDie / Math.max(0.1, s.dyingDuration)) * 0.35));
        } else {
          const alt = s.alt + Math.sin(t * 2.2 + s.id * 1.7) * 3.5;
          const bank = (s.strafeBank ?? 0) + Math.sin(t * 1.9 + s.id * 0.9) * 0.07;
          const strafePitch = s.strafePhase === 'extend' ? 0.14 : -0.07;
          this.dummy.position.set(s.x, alt, s.y);
          this.dummy.rotation.order = 'YXZ';
          this.dummy.rotation.y = -s.angle;
          this.dummy.rotation.x = bank;
          this.dummy.rotation.z = strafePitch + Math.cos(t * 2.2 + s.id * 1.7) * 0.06;
          this.dummy.scale.setScalar(1);
        }
        this.dummy.updateMatrix();
        pool.mesh.setMatrixAt(drawn++, this.dummy.matrix);
      }
      pool.mesh.count = drawn;
      if (drawn > 0) {
        pool.mesh.instanceMatrix.clearUpdateRanges();
        pool.mesh.instanceMatrix.addUpdateRange(0, drawn * 16);
        pool.mesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Build pooled camera-facing exhaust plasma ribbon trails (frustum + distance + aggressive LOD culled)
    this.trailQuadCount = 0;
    const trailCullDist = lodFxLoop.trailCullDist * (isMobile ? 0.68 : 1.0);
    const trailCullSq = trailCullDist * trailCullDist;
    const singleNozzleSq = (lodFxLoop.shipDetailDist * (isMobile ? 0.55 : 0.95)) ** 2;
    for (const s of sim.ships) {
      if (this.trailQuadCount >= lodFxLoop.maxTrailQuads) break;
      const def = UNITS[s.unitId];
      if (!def || s.dyingTimer > 0) continue;
      if (s.faction !== sim.playerFaction && !s.identified && !sim.revealAll) continue;
      const speedMag = Math.hypot(s.vx, s.vy);
      if (speedMag < 5) continue;

      const dxTr = s.x - camX;
      const dzTr = s.y - camZ;
      const distTrSq = dxTr * dxTr + dzTr * dzTr;
      if (distTrSq > trailCullSq) continue;

      const isThan = s.faction === 'thanaric';
      const isXyn = s.faction === 'xyntaria';
      const isDro = s.faction === 'dronos';
      const rCol = isThan ? 1.38 : isXyn ? 0.26 : isDro ? 1.48 : 0.36;
      const gCol = isThan ? 0.68 : isXyn ? 1.38 : isDro ? 0.56 : 1.05;
      const bCol = isThan ? 0.22 : isXyn ? 0.62 : isDro ? 0.14 : 1.55;
      const boost = Math.min(1.25, 0.35 + (speedMag / Math.max(10, def.speed)) * 0.9);

      if (def.isStarfighter) {
        if (!lodFxLoop.fighterTrailsEnabled || isMobile || s.trail.length < 1) continue;
        cullPt.center.set(s.x, s.alt, s.y);
        cullPt.radius = 160;
        if (!viewFrustum.intersectsSphere(cullPt)) continue;
        const alt = s.alt + Math.sin(t * 2.2 + s.id * 1.7) * 5;
        const headX = s.x - Math.cos(s.angle) * (def.length * 0.48);
        const headZ = s.y - Math.sin(s.angle) * (def.length * 0.48);
        const pts = s.trail;
        const total = pts.length;
        for (let k = total - 1; k >= 0; k--) {
          const x0 = k === total - 1 ? headX : pts[k + 1].x;
          const z0 = k === total - 1 ? headZ : pts[k + 1].y;
          const x1 = pts[k].x;
          const z1 = pts[k].y;
          const a0 = ((k + 1) / total) * boost * 0.92;
          const a1 = (k / total) * boost * 0.92;
          const w0 = (1.6 + (k + 1) / total * 2.2) * (def.shipClass === 'bomber' ? 1.25 : 1.0);
          const w1 = (0.4 + k / total * 2.2) * (def.shipClass === 'bomber' ? 1.25 : 1.0);
          this.pushTrailQuad(x0, alt, z0, x1, alt, z1, w0, w1, rCol * a0, gCol * a0, bCol * a0, rCol * a1, gCol * a1, bCol * a1, camX, camY, camZ);
        }
      } else {
        const entry = this.shipVisuals.get(s.id);
        if (!entry || !entry.model.root.visible || entry.model.engineNozzles.length === 0) continue;
        const yShip = entry.model.root.position.y;
        const cosA = Math.cos(s.angle);
        const sinA = Math.sin(s.angle);
        const pts = s.trail;
        const total = pts.length;
        const nozzles = entry.model.engineNozzles;
        const singleRibbon = isMobile || this.quality === 'low' || distTrSq > singleNozzleSq;
        const nozzleLimit = singleRibbon ? 1 : nozzles.length;
        const trailStep = (isExtremeFleet ? 3 : isHeavyFleet ? 2 : 1) + lodFxLoop.trailStepAdd + (isMobile ? 1 : 0);

        for (let ni = 0; ni < nozzleLimit; ni++) {
          const noz = nozzles[ni];
          const latOff = singleRibbon ? 0 : noz.offset.z;
          const headX = s.x + noz.offset.x * cosA - latOff * sinA;
          const headZ = s.y + noz.offset.x * sinA + latOff * cosA;
          const headY = yShip + noz.offset.y;

          if (total < 1) {
            const tailLen = noz.radius * 7.5 * boost;
            const x1 = headX - cosA * tailLen;
            const z1 = headZ - sinA * tailLen;
            this.pushTrailQuad(headX, headY, headZ, x1, headY, z1, noz.radius * 0.85, noz.radius * 0.12, rCol * boost, gCol * boost, bCol * boost, 0, 0, 0, camX, camY, camZ);
            continue;
          }

          const sternX = s.x - cosA * (def.length * 0.46);
          const sternZ = s.y - sinA * (def.length * 0.46);
          const radScale = singleRibbon && nozzles.length > 1 ? 1.55 : 1.0;
          const invTotal = 1 / total;
          let prevF = 1;
          let prevA = boost * 0.72;
          let prevW = noz.radius * radScale * 1.06;
          for (let k = total - 1; k >= 0; k -= trailStep) {
            const p0 = k === total - 1 ? null : pts[Math.min(total - 1, k + trailStep)];
            const p1 = pts[k];
            const refAX = p0 ? p0.x : sternX;
            const refAZ = p0 ? p0.y : sternZ;
            const dx = refAX - p1.x;
            const dz = refAZ - p1.y;
            const dLenSq = dx * dx + dz * dz;
            let perpX = -sinA;
            let perpZ = cosA;
            if (dLenSq > 0.0001) {
              const invLen = 1 / Math.sqrt(dLenSq);
              perpX = -dz * invLen;
              perpZ = dx * invLen;
            }

            const x0 = k === total - 1 ? headX : p0!.x + perpX * latOff;
            const z0 = k === total - 1 ? headZ : p0!.y + perpZ * latOff;
            const x1 = p1.x + perpX * latOff;
            const z1 = p1.y + perpZ * latOff;

            const f0 = k === total - 1 ? 1 : prevF;
            const f1 = k * invTotal;
            const a0 = k === total - 1 ? boost * 0.72 : prevA;
            const f1Ease = f1 * Math.sqrt(Math.sqrt(f1));
            const a1 = f1Ease * boost * 0.72;
            const w0 = k === total - 1 ? noz.radius * radScale * (0.28 + f0 * 0.78) : prevW;
            const w1 = noz.radius * radScale * (0.28 + f1 * 0.78);
            this.pushTrailQuad(x0, headY, z0, x1, headY, z1, w0, w1, rCol * a0, gCol * a0, bCol * a0, rCol * a1, gCol * a1, bCol * a1, camX, camY, camZ);
            prevF = f1;
            prevA = a1;
            prevW = w1;
          }
        }
      }
    }
    const trailGeo = this.trailMesh.geometry;

    // Weapon-specific instanced projectiles (frustum + distance culled so off-screen ordnance isn't rendered)
    const projCullDist = lodFxLoop.projectileCullDist * (isMobile ? 0.68 : 1.0);
    const projCullSq = projCullDist * projCullDist;
    const projContrailSq = (projCullDist * 0.62) ** 2;
    const pCount = Math.min(MAX_PROJECTILES, sim.projectiles.length);
    let boltIdx = 0;
    let slugIdx = 0;
    let missileIdx = 0;
    let torpedoIdx = 0;
    let orbIdx = 0;
    const pulsePhase = Math.sin(sim.elapsed * 22);
    for (let i = 0; i < pCount; i++) {
      const p = sim.projectiles[i];
      const dxP = p.x - camX;
      const dzP = p.y - camZ;
      const distPSq = dxP * dxP + dzP * dzP;
      if (distPSq > projCullSq) continue;
      cullPt.center.set(p.x, 4, p.y);
      cullPt.radius = 48;
      if (!viewFrustum.intersectsSphere(cullPt)) continue;

      const w = WEAPONS[p.weaponId];
      const vClass = w ? getProjectileVisualClass(w) : 'energy_bolt';
      const sc = p.interceptable ? 1.25 : w && w.damage > 40 ? 1.45 : 1.0;
      this.tmpColor.set(p.color || (vClass === 'missile' ? '#cbd5e1' : '#ffb84d'));
      const rT = this.tmpColor.r;
      const gT = this.tmpColor.g;
      const bT = this.tmpColor.b;

      // Render crisp exhaust / ion contrails for nearby guided ordnance & hypervelocity rails
      if (
        !isMobile &&
        distPSq <= projContrailSq &&
        (vClass === 'missile' || vClass === 'torpedo' || vClass === 'rail_slug' || vClass === 'bomb_orb') &&
        p.trail.length > 1
      ) {
        const baseW = vClass === 'torpedo' ? 2.4 : vClass === 'bomb_orb' ? 2.8 : vClass === 'rail_slug' ? 1.3 : 1.8;
        const nT = p.trail.length;
        const invNt = 1 / Math.max(1, nT - 1);
        for (let k = nT - 1; k >= 1; k--) {
          const p0 = p.trail[k];
          const p1 = p.trail[k - 1];
          const f0 = k * invNt;
          const f1 = (k - 1) * invNt;
          const a0 = f0 * 0.72;
          const a1 = f1 * 0.42;
          this.pushTrailQuad(
            p0.x, 4, p0.y,
            p1.x, 4, p1.y,
            baseW * (0.28 + f0 * 0.72), baseW * (0.2 + f1 * 0.6),
            rT * a0, gT * a0, bT * a0,
            rT * a1, gT * a1, bT * a1,
            camX, camY, camZ
          );
        }
      }

      this.dummy.position.set(p.x, 4, p.y);
      this.dummy.rotation.set(0, -p.angle, 0);
      this.tmpColor.setRGB(rT, gT, bT);

      if (vClass === 'slug') {
        const isFlak = w?.kind === 'flak';
        this.dummy.scale.set(isFlak ? 1.1 : 1.55 * sc, isFlak ? 1.25 : 0.82, isFlak ? 1.25 : 0.82);
        this.dummy.updateMatrix();
        this.projSlugMesh.setMatrixAt(slugIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(1.82);
        this.projSlugMesh.setColorAt(slugIdx, this.tmpColor);
        slugIdx++;
      } else if (vClass === 'rail_slug') {
        this.dummy.scale.set(2.75 * sc, 1.18, 1.18);
        this.dummy.updateMatrix();
        this.projSlugMesh.setMatrixAt(slugIdx, this.dummy.matrix);
        this.tmpColor.lerp(this._whiteColor, 0.35).multiplyScalar(2.0);
        this.projSlugMesh.setColorAt(slugIdx, this.tmpColor);
        slugIdx++;
      } else if (vClass === 'missile') {
        this.dummy.scale.set(sc * 1.16, sc * 1.16, sc * 1.16);
        this.dummy.updateMatrix();
        this.projMissileMesh.setMatrixAt(missileIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(1.52);
        this.projMissileMesh.setColorAt(missileIdx, this.tmpColor);
        missileIdx++;
      } else if (vClass === 'torpedo') {
        this.dummy.scale.set(sc * 1.24, sc * 1.24, sc * 1.24);
        this.dummy.updateMatrix();
        this.projTorpedoMesh.setMatrixAt(torpedoIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(1.65);
        this.projTorpedoMesh.setColorAt(torpedoIdx, this.tmpColor);
        torpedoIdx++;
      } else if (vClass === 'bomb_orb' || vClass === 'emp_orb') {
        const os = (vClass === 'bomb_orb' ? 1.3 : 1.02) * sc * (0.92 + 0.16 * pulsePhase);
        this.dummy.scale.set(os, os, os);
        this.dummy.updateMatrix();
        this.projOrbMesh.setMatrixAt(orbIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(1.78);
        this.projOrbMesh.setColorAt(orbIdx, this.tmpColor);
        orbIdx++;
      } else {
        const isPlasma = w?.kind === 'plasma';
        const isEnergy = w?.kind === 'energy';
        this.dummy.scale.set(
          isEnergy ? sc * 1.92 : isPlasma ? sc * 1.38 : sc * 1.72,
          isPlasma ? sc * 1.05 : sc * 0.74,
          isPlasma ? sc * 1.05 : sc * 0.74
        );
        this.dummy.updateMatrix();
        this.projMesh.setMatrixAt(boltIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(1.85);
        this.projMesh.setColorAt(boltIdx, this.tmpColor);
        boltIdx++;
      }
    }

    // Upload active exhaust + contrail ribbon vertices ONCE per frame (partial GPU buffer upload!)
    if (this.trailQuadCount > 0 || this._prevTrailQuads > 0) {
      trailGeo.setDrawRange(0, this.trailQuadCount * 6);
      if (this.trailQuadCount > 0) {
        const floatCount = this.trailQuadCount * 6 * 3;
        const posAttr = trailGeo.attributes.position as THREE.BufferAttribute;
        const colAttr = trailGeo.attributes.color as THREE.BufferAttribute;
        posAttr.clearUpdateRanges();
        posAttr.addUpdateRange(0, floatCount);
        posAttr.needsUpdate = true;
        colAttr.clearUpdateRanges();
        colAttr.addUpdateRange(0, floatCount);
        colAttr.needsUpdate = true;
      }
      this._prevTrailQuads = this.trailQuadCount;
    }

    const syncInstancedPool = (mesh: THREE.InstancedMesh, count: number, prev: number): number => {
      mesh.count = count;
      if (count > 0 || prev > 0) {
        if (count > 0) {
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0, count * 16);
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) {
            mesh.instanceColor.clearUpdateRanges();
            mesh.instanceColor.addUpdateRange(0, count * 3);
            mesh.instanceColor.needsUpdate = true;
          }
        }
      }
      return count;
    };
    this._prevProjCount = syncInstancedPool(this.projMesh, boltIdx, this._prevProjCount);
    this._prevSlugCount = syncInstancedPool(this.projSlugMesh, slugIdx, this._prevSlugCount);
    this._prevMissileCount = syncInstancedPool(this.projMissileMesh, missileIdx, this._prevMissileCount);
    this._prevTorpedoCount = syncInstancedPool(this.projTorpedoMesh, torpedoIdx, this._prevTorpedoCount);
    this._prevOrbCount = syncInstancedPool(this.projOrbMesh, orbIdx, this._prevOrbCount);

    // Instanced particles with preset budget, frustum culling, dynamic on-screen LOD & mobile stride
    const lodFx = this.lodProfile;
    const dynFx = sim.dynamicFxLod;
    const mobileScale = isMobile ? 0.65 : 1.0;
    const partCap = Math.min(MAX_PARTICLES, Math.max(36, Math.round(lodFx.maxParticles * dynFx.particleBudgetScale * mobileScale)));
    const smokeCap = Math.min(MAX_PARTICLES, Math.max(18, Math.round(lodFx.maxSmoke * dynFx.particleBudgetScale * mobileScale)));
    const debrisCap = Math.min(MAX_DEBRIS, Math.max(10, Math.round(lodFx.maxDebris * dynFx.debrisBudgetScale * mobileScale)));
    const partCullDist = lodFx.particleCullDist * dynFx.cullDistScale * mobileScale;
    const smokeCullDist = lodFx.smokeCullDist * dynFx.cullDistScale * mobileScale;
    const debrisCullDist = lodFx.debrisCullDist * dynFx.cullDistScale * mobileScale;
    const partCullSq = partCullDist * partCullDist;
    const partMidSq = (partCullDist * 0.52) * (partCullDist * 0.52);
    const smokeCullSq = smokeCullDist * smokeCullDist;
    const debrisCullSq = debrisCullDist * debrisCullDist;
    const strideFar = Math.max(lodFx.particleStrideFar, dynFx.renderStride, isMobile ? 3 : 1);

    let ptIdx = 0;
    let smIdx = 0;
    for (let i = 0; i < sim.particles.length; i++) {
      if (ptIdx >= partCap && smIdx >= smokeCap) break;
      const pt = sim.particles[i];
      if (!pt.active) continue;
      const dxC = pt.x - camX;
      const dzC = pt.y - camZ;
      const distSq = dxC * dxC + dzC * dzC;
      if (distSq > partCullSq) continue;
      if (strideFar > 1 && distSq > partMidSq && (i % strideFar) !== 0) continue;
      cullPt.center.set(pt.x, 12, pt.y);
      cullPt.radius = Math.max(32, pt.size * 3.5);
      if (!viewFrustum.intersectsSphere(cullPt)) continue;

      const lifeRatio = Math.max(0.05, pt.life / Math.max(0.01, pt.maxLife));
      this.tmpColor.set(pt.color || '#ffaa44');
      const luma = 0.2126 * this.tmpColor.r + 0.7152 * this.tmpColor.g + 0.0722 * this.tmpColor.b;
      if (luma < 0.14) {
        if (smIdx >= smokeCap || distSq > smokeCullSq) continue;
        const sz = Math.max(2.0, pt.size * (0.9 + (1 - lifeRatio) * 1.9));
        this.dummy.position.set(pt.x, 10 + (1 - lifeRatio) * 24, pt.y);
        if (distSq < partMidSq) {
          this.dummy.rotation.set(t * 0.6 + i * 0.4, i * 0.9, t * 0.3);
        } else {
          this.dummy.rotation.set(0, i * 0.9, 0);
        }
        this.dummy.scale.setScalar(sz);
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(smIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(0.35 + lifeRatio * 0.65);
        this.smokeMesh.setColorAt(smIdx, this.tmpColor);
        smIdx++;
      } else if (ptIdx < partCap) {
        const sz = Math.max(1.0, pt.size * (0.75 + (1 - lifeRatio) * 1.25));
        this.dummy.position.set(pt.x, 8 + (1 - lifeRatio) * 14, pt.y);
        if (distSq < partMidSq) {
          this.dummy.rotation.set(t + i, i * 0.7, 0);
        } else {
          this.dummy.rotation.set(0, i * 0.7, 0);
        }
        this.dummy.scale.setScalar(sz);
        this.dummy.updateMatrix();
        this.partMesh.setMatrixAt(ptIdx, this.dummy.matrix);
        this.tmpColor.multiplyScalar(0.68 + Math.pow(lifeRatio, 1.25) * 1.95);
        this.partMesh.setColorAt(ptIdx, this.tmpColor);
        ptIdx++;
      }
    }
    this._prevPartCount = syncInstancedPool(this.partMesh, ptIdx, this._prevPartCount);
    this._prevSmokeCount = syncInstancedPool(this.smokeMesh, smIdx, this._prevSmokeCount);

    // Instanced spinning debris chunks with frustum & distance LOD culling
    let dOut = 0;
    for (let i = 0; i < sim.debris.length && dOut < debrisCap; i++) {
      const d = sim.debris[i];
      const dxD = d.x - camX;
      const dzD = d.y - camZ;
      if (dxD * dxD + dzD * dzD > debrisCullSq) continue;
      cullPt.center.set(d.x, 0, d.y);
      cullPt.radius = Math.max(24, d.size * 2.5);
      if (!viewFrustum.intersectsSphere(cullPt)) continue;
      const lr = Math.max(0.1, d.life / Math.max(0.01, d.maxLife));
      this.dummy.position.set(d.x, (1 - lr) * -14, d.y);
      this.dummy.rotation.set(d.angle * 0.7, -d.angle, d.spin * t);
      this.dummy.scale.set(d.size * 1.35, d.size * 0.62, d.size * 0.95);
      this.dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(dOut, this.dummy.matrix);
      this.tmpColor.set(d.color || '#525b68');
      this.debrisMesh.setColorAt(dOut, this.tmpColor);
      dOut++;
    }
    this._prevDebrisCount = syncInstancedPool(this.debrisMesh, dOut, this._prevDebrisCount);

    // Instanced additive beams (frustum-culled bounding sphere along beam span)
    const maxBeams = this.beamMesh.instanceMatrix.count;
    let beamIdx = 0;
    let coreIdx = 0;
    const beamCap = Math.min(maxBeams, sim.beams.length);
    for (let i = 0; i < beamCap; i++) {
      const b = sim.beams[i];
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const mx = (b.x1 + b.x2) * 0.5;
      const mz = (b.y1 + b.y2) * 0.5;
      cullPt.center.set(mx, 6, mz);
      cullPt.radius = len * 0.52 + 24;
      if (!viewFrustum.intersectsSphere(cullPt)) continue;
      const ang = Math.atan2(dy, dx);
      const fade = Math.max(0, b.life / Math.max(0.01, b.maxLife));
      const rad = Math.max(1.2, b.width * (0.45 + fade * 0.75));
      this.dummy.position.set(mx, 6, mz);
      this.dummy.rotation.set(0, -ang, 0);
      this.dummy.scale.set(len, rad, rad);
      this.dummy.updateMatrix();
      this.beamMesh.setMatrixAt(beamIdx, this.dummy.matrix);
      const op = Math.min(1, fade * (b.kind === 'shield_tether' || b.kind === 'repair_beam' ? 0.66 : 1.0));
      this.tmpColor.set(b.color).multiplyScalar(1.85 * op);
      this.beamMesh.setColorAt(beamIdx, this.tmpColor);
      beamIdx++;

      if (b.kind === 'supercannon' || b.kind === 'ion_lance' || b.kind === 'laser_beam') {
        const coreRad = Math.max(0.6, b.width * 0.4 * (0.45 + fade * 0.65));
        this.dummy.position.set(mx, 6.2, mz);
        this.dummy.scale.set(len, coreRad, coreRad);
        this.dummy.updateMatrix();
        this.beamCoreMesh.setMatrixAt(coreIdx, this.dummy.matrix);
        const coreOp = Math.min(1, fade * 1.22);
        this.tmpColor.setScalar(2.35 * coreOp);
        this.beamCoreMesh.setColorAt(coreIdx, this.tmpColor);
        coreIdx++;
      }
    }
    this._prevBeamCount = syncInstancedPool(this.beamMesh, beamIdx, this._prevBeamCount);
    this._prevBeamCoreCount = syncInstancedPool(this.beamCoreMesh, coreIdx, this._prevBeamCoreCount);

    // Instanced additive expanding shockwave rings (frustum-culled!)
    const ringCap = Math.min(this.ringMesh.instanceMatrix.count, sim.rings.length);
    let ringIdx = 0;
    for (let i = 0; i < ringCap; i++) {
      const r = sim.rings[i];
      cullPt.center.set(r.x, 4, r.y);
      cullPt.radius = Math.max(24, r.radius * 1.15);
      if (!viewFrustum.intersectsSphere(cullPt)) continue;
      const fade = Math.max(0, r.life / Math.max(0.01, r.maxLife));
      this.dummy.position.set(r.x, 4, r.y);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(Math.max(4, r.radius));
      this.dummy.updateMatrix();
      this.ringMesh.setMatrixAt(ringIdx, this.dummy.matrix);
      this.tmpColor.set(r.color).multiplyScalar(fade * 1.15);
      this.ringMesh.setColorAt(ringIdx, this.tmpColor);
      ringIdx++;
    }
    this._prevRingCount = syncInstancedPool(this.ringMesh, ringIdx, this._prevRingCount);

    // Drive pooled dynamic explosion PointLights from freshest shockwaves (disabled on Low/software GL)
    if (this.flashLights.length > 0) {
      const allowFlashLights = this.lodProfile.lighting.rimEnabled && !this.isSoftwareGl;
      let usedLights = 0;
      if (allowFlashLights) {
        // Prefer strongest expanding shockwave rings closest to peak flash
        for (let i = sim.rings.length - 1; i >= 0 && usedLights < this.flashLights.length; i--) {
          const r = sim.rings[i];
          const fade = Math.max(0, r.life / Math.max(0.01, r.maxLife));
          if (fade < 0.08) continue;
          const pl = this.flashLights[usedLights++];
          pl.visible = true;
          pl.position.set(r.x, 65, r.y);
          pl.color.set(r.color);
          pl.intensity = Math.min(18, fade * fade * 16 * Math.max(0.75, r.radius / 160));
          pl.distance = Math.max(700, r.radius * 5.2);
        }
        // Fill remaining flash light slot with any dying capital hull
        if (usedLights < this.flashLights.length) {
          for (let i = 0; i < sim.ships.length && usedLights < this.flashLights.length; i++) {
            const s = sim.ships[i];
            if (s.dyingTimer <= 0) continue;
            const dDef = UNITS[s.unitId];
            if (!dDef || (dDef.shipClass !== 'capital' && dDef.shipClass !== 'base')) continue;
            const flicker = 0.55 + 0.45 * Math.sin(t * 28 + s.id * 4.1);
            const pl = this.flashLights[usedLights++];
            pl.visible = true;
            pl.position.set(s.x, 72, s.y);
            pl.color.setHex(0xff8a2b);
            pl.intensity = 10 * flicker * Math.max(0.2, s.dyingTimer / Math.max(0.1, s.dyingDuration));
            pl.distance = 1250;
          }
        }
      }
      for (let i = usedLights; i < this.flashLights.length; i++) {
        this.flashLights[i].visible = false;
        this.flashLights[i].intensity = 0;
      }
    }

    // Dynamic order pings
    this.syncDynamicGroup(this.pingGroup, sim.orderPings.length, () => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      return new THREE.Mesh(this.waveGeo, mat);
    });
    for (let i = 0; i < sim.orderPings.length; i++) {
      const p = sim.orderPings[i];
      const mesh = this.pingGroup.children[i] as THREE.Mesh;
      const prog = 1 - Math.max(0, p.life / Math.max(0.01, p.maxLife));
      mesh.position.set(p.x, -1, p.y);
      mesh.scale.setScalar(12 + prog * 48);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.set(p.color);
      mat.opacity = (1 - prog) * 0.9;
    }

    // Charging weapon telegraph glows (distance-LOD culled by preset)
    const chargeCullSq = lodFx.chargeGlowDist * lodFx.chargeGlowDist;
    const charges = this._chargesScratch;
    let chargeCount = 0;
    for (let si = 0; si < sim.ships.length; si++) {
      const s = sim.ships[si];
      if (s.dyingTimer > 0) continue;
      const dxCh = s.x - camX;
      const dzCh = s.y - camZ;
      if (dxCh * dxCh + dzCh * dzCh > chargeCullSq) continue;
      const turrets = s.turrets;
      let hasCharging = false;
      for (let ti = 0; ti < turrets.length; ti++) {
        if (turrets[ti].chargeTimer > 0) {
          hasCharging = true;
          break;
        }
      }
      if (!hasCharging) continue;
      const c = Math.cos(s.angle);
      const sn = Math.sin(s.angle);
      for (let ti = 0; ti < turrets.length; ti++) {
        const tr = turrets[ti];
        if (tr.chargeTimer > 0) {
          const w = WEAPONS[tr.weaponId];
          if (w && w.chargeTime) {
            const p = 1 - tr.chargeTimer / w.chargeTime;
            const wx = s.x + tr.x * c - tr.y * sn;
            const wy = s.y + tr.x * sn + tr.y * c;
            const rad = 18 + p * 46;
            const col = w.color ?? '#ffc84d';
            if (chargeCount < charges.length) {
              const slot = charges[chargeCount];
              slot.x = wx;
              slot.y = wy;
              slot.r = rad;
              slot.color = col;
            } else {
              charges.push({ x: wx, y: wy, r: rad, color: col });
            }
            chargeCount++;
          }
        }
      }
    }
    this.syncDynamicGroup(this.chargeGroup, chargeCount, () => {
      const mat = new THREE.SpriteMaterial({
        map: getRadialGlowTexture(),
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      return new THREE.Sprite(mat);
    });
    for (let i = 0; i < chargeCount; i++) {
      const c = charges[i];
      const sp = this.chargeGroup.children[i] as THREE.Sprite;
      sp.position.set(c.x, 8, c.y);
      sp.scale.setScalar(c.r);
      (sp.material as THREE.SpriteMaterial).color.set(c.color);
    }

    // Render 3D scene through adjustable cinematic post-processing pipeline
    if (this.postPipeline) {
      this.postPipeline.setTime(t);
      try {
        this.postPipeline.composer.render();
      } catch (err) {
        console.error('BattleRenderer3D post render failed; falling back to direct render:', err);
        this.postPipeline.dispose();
        this.postPipeline = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Draw crisp 2D screen-space overlay (health bars, target marks, drag selection box)
    this.drawOverlay(sim, drag);
  }

  private pushTrailQuad(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    w0: number, w1: number,
    r0: number, g0: number, b0: number,
    r1: number, g1: number, b1: number,
    camX: number, camY: number, camZ: number
  ): void {
    if (this.trailQuadCount >= Math.min(MAX_TRAIL_QUADS, this.lodProfile.maxTrailQuads)) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const segLenSq = dx * dx + dy * dy + dz * dz;
    if (segLenSq < 0.25 || segLenSq > 260000) return;

    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const vx = camX - mx;
    const vy = camY - my;
    const vz = camZ - mz;

    // Cross(segDir, toCamera) gives camera-facing billboarded ribbon width vector
    let sx = dy * vz - dz * vy;
    let sy = dz * vx - dx * vz;
    let sz = dx * vy - dy * vx;
    const slSq = sx * sx + sy * sy + sz * sz;
    if (slSq < 1e-8) {
      sx = 0; sy = 1; sz = 0;
    } else {
      const invSl = 1 / Math.sqrt(slSq);
      sx *= invSl; sy *= invSl; sz *= invSl;
    }

    const base = this.trailQuadCount * 18;
    const p = this.trailPosArr;
    const c = this.trailColArr;

    const ax = x0 + sx * w0, ay = y0 + sy * w0, az = z0 + sz * w0;
    const bx = x0 - sx * w0, by = y0 - sy * w0, bz = z0 - sz * w0;
    const cx = x1 + sx * w1, cy = y1 + sy * w1, cz = z1 + sz * w1;
    const ex = x1 - sx * w1, ey = y1 - sy * w1, ez = z1 - sz * w1;

    // Triangle 1: A, B, C
    p[base] = ax; p[base + 1] = ay; p[base + 2] = az;
    p[base + 3] = bx; p[base + 4] = by; p[base + 5] = bz;
    p[base + 6] = cx; p[base + 7] = cy; p[base + 8] = cz;
    // Triangle 2: B, E, C
    p[base + 9] = bx; p[base + 10] = by; p[base + 11] = bz;
    p[base + 12] = ex; p[base + 13] = ey; p[base + 14] = ez;
    p[base + 15] = cx; p[base + 16] = cy; p[base + 17] = cz;

    c[base] = r0; c[base + 1] = g0; c[base + 2] = b0;
    c[base + 3] = r0; c[base + 4] = g0; c[base + 5] = b0;
    c[base + 6] = r1; c[base + 7] = g1; c[base + 8] = b1;
    c[base + 9] = r0; c[base + 10] = g0; c[base + 11] = b0;
    c[base + 12] = r1; c[base + 13] = g1; c[base + 14] = b1;
    c[base + 15] = r1; c[base + 16] = g1; c[base + 17] = b1;

    this.trailQuadCount++;
  }

  private syncDynamicGroup(group: THREE.Group, needed: number, createFn: () => THREE.Object3D): void {
    while (group.children.length < needed) {
      group.add(createFn());
    }
    for (let i = 0; i < group.children.length; i++) {
      group.children[i].visible = i < needed;
    }
  }

  private drawOverlay(sim: BattleSimulation, drag: DragRect | null): void {
    const ctx = this.overlayCtx;
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobileDevice() ? 1.25 : 2);
    const pw = Math.floor(this.width * dpr);
    const ph = Math.floor(this.height * dpr);
    if (this.overlayCanvas.width !== pw || this.overlayCanvas.height !== ph) {
      this.overlayCanvas.width = pw;
      this.overlayCanvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (sim.isDemo || this.killCamShot) return;

    // Helper: project a ground-plane point (wx, wz) onto the 2D overlay canvas without GC allocation
    const projPt = this._projPt;
    const projectGround = (wx: number, wz: number): { x: number; y: number } | null => {
      this.tmpVec.set(wx, 0, wz);
      this.tmpVec.project(this.camera);
      if (this.tmpVec.z < -1 || this.tmpVec.z > 1) return null;
      projPt.x = (this.tmpVec.x * 0.5 + 0.5) * this.width;
      projPt.y = (-this.tmpVec.y * 0.5 + 0.5) * this.height;
      return projPt;
    };

    const drawGroundRing = (cx: number, cz: number, radius: number, stroke: string, dash: number[] = []) => {
      const segs = 40;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.25;
      ctx.setLineDash(dash);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = projectGround(cx + Math.cos(a) * radius, cz + Math.sin(a) * radius);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
      if (dash.length > 0) ctx.setLineDash([]);
    };

    const drawGroundWedge = (
      cx: number, cz: number, radius: number, startAng: number, endAng: number,
      fill: string, stroke: string
    ) => {
      const center = projectGround(cx, cz);
      if (!center) return;
      const cx2d = center.x;
      const cy2d = center.y;
      const steps = 16;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx2d, cy2d);
      for (let i = 0; i <= steps; i++) {
        const a = startAng + (endAng - startAng) * (i / steps);
        const p = projectGround(cx + Math.cos(a) * radius, cz + Math.sin(a) * radius);
        if (p) ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    // Render Skirmish Domination Capture Zones (ALPHA / BETA / GAMMA / DELTA)
    if (sim.captureZones.length > 0) {
      for (const z of sim.captureZones) {
        const displayFaction = z.owner ?? z.capturingFaction ?? null;
        const isAlliedOwned = z.owner !== null && sim.areFactionsAllied(z.owner, sim.playerFaction);
        const isHostileOwned = z.owner !== null && !isAlliedOwned;
        const isAlliedCapping = displayFaction !== null && sim.areFactionsAllied(displayFaction, sim.playerFaction);
        const ringColor = z.contested
          ? 'rgba(251, 191, 36, 0.9)'
          : isAlliedOwned || (!z.owner && isAlliedCapping)
            ? 'rgba(56, 189, 248, 0.88)'
            : displayFaction === 'thanaric'
              ? 'rgba(248, 113, 113, 0.88)'
              : displayFaction === 'xyntaria'
                ? 'rgba(52, 211, 153, 0.88)'
                : displayFaction === 'dronos'
                  ? 'rgba(251, 146, 60, 0.88)'
                  : displayFaction === 'kurax'
                    ? 'rgba(192, 132, 252, 0.90)'
                    : displayFaction
                      ? 'rgba(248, 113, 113, 0.88)'
                      : 'rgba(148, 163, 184, 0.55)';
        const fillColor = z.contested
          ? 'rgba(251, 191, 36, 0.14)'
          : isAlliedOwned || (!z.owner && isAlliedCapping)
            ? 'rgba(56, 189, 248, 0.13)'
            : displayFaction === 'kurax'
              ? 'rgba(147, 51, 234, 0.16)'
              : isHostileOwned || displayFaction
                ? 'rgba(248, 113, 113, 0.13)'
                : 'rgba(148, 163, 184, 0.06)';
        drawGroundRing(z.x, z.y, z.radius, ringColor, z.contested ? [10, 6] : [14, 8]);
        drawGroundWedge(
          z.x,
          z.y,
          z.radius * 0.94,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.min(100, Math.abs(z.progress)) / 100) * Math.PI * 2,
          fillColor,
          ringColor
        );
        const center = projectGround(z.x, z.y);
        if (center) {
          ctx.save();
          ctx.font = 'bold 11px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const ownerTag = z.owner
            ? isAlliedOwned
              ? 'ALLIED'
              : FACTIONS[z.owner].shortName.toUpperCase()
            : null;
          const statusLabel = z.contested
            ? `[${z.label[0]}] ${z.label} · CONTESTED`
            : ownerTag
              ? `[${z.label[0]}] ${z.label} · ${ownerTag}`
              : `[${z.label[0]}] ${z.label} · ${Math.round(Math.abs(z.progress))}%`;
          const twKey = `11m|${statusLabel}`;
          let tw = this._labelWidthCache.get(twKey);
          if (tw === undefined) {
            tw = ctx.measureText(statusLabel).width + 14;
            if (this._labelWidthCache.size > 256) this._labelWidthCache.clear();
            this._labelWidthCache.set(twKey, tw);
          }
          ctx.fillStyle = 'rgba(4, 8, 16, 0.86)';
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 1.25;
          ctx.fillRect(center.x - tw / 2, center.y - 10, tw, 20);
          ctx.strokeRect(center.x - tw / 2, center.y - 10, tw, 20);
          ctx.fillStyle = z.contested ? '#fde68a' : isAlliedOwned ? '#bae6fd' : isHostileOwned ? '#fecaca' : '#e2e8f0';
          ctx.fillText(statusLabel, center.x, center.y + 0.5);
          ctx.restore();
        }
      }
    }

    // Draw weapon range rings & fire-arc wedges for SELECTED warships (cap at 5 ships to keep crisp)
    const selectedCap = this._selectedCapScratch;
    selectedCap.length = 0;
    if (this.gameSettings.showTacticalArcs) {
      for (let i = 0; i < sim.ships.length; i++) {
        const s = sim.ships[i];
        if (s.selected && s.faction === sim.playerFaction && s.dyingTimer <= 0 && !UNITS[s.unitId].isStarfighter) {
          selectedCap.push(s);
          if (selectedCap.length >= 5) break;
        }
      }
    }
    for (const s of selectedCap) {
      const def = UNITS[s.unitId];
      let maxRange = 0;
      let hasSpinal = false;
      for (const hp of def.hardpoints) {
        const w = WEAPONS[hp.weaponId];
        if (!w) continue;
        if (w.range > maxRange) maxRange = w.range;
        if (w.kind === 'supercannon' || (!hp.hasTurret && hp.arc <= 90)) hasSpinal = true;
      }
      if (maxRange > 0) {
        // Primary weapon range ring
        drawGroundRing(s.x, s.y, maxRange, 'rgba(56, 189, 248, 0.34)', [8, 6]);
        // Sensor sight ring (subtle violet)
        drawGroundRing(s.x, s.y, def.sensorRange, 'rgba(167, 139, 250, 0.22)', [3, 6]);

        const deg = Math.PI / 180;
        // Forward spinal weapon cone
        if (hasSpinal) {
          drawGroundWedge(
            s.x, s.y, maxRange,
            s.angle - 28 * deg, s.angle + 28 * deg,
            'rgba(251, 191, 36, 0.08)', 'rgba(251, 191, 36, 0.42)'
          );
        }
        // Aft blind-spot / vulnerable rear engine wedge
        drawGroundWedge(
          s.x, s.y, Math.min(260, def.radius * 4.5),
          s.angle + 145 * deg, s.angle + 215 * deg,
          'rgba(248, 113, 113, 0.11)', 'rgba(248, 113, 113, 0.38)'
        );
      }
    }

    // Crisp shield/armor/hull micro-bars AND Unknown Radar Contacts
    const showAllBars = this.distance < 2400;
    for (const s of sim.ships) {
      if (s.dyingTimer > 0) continue;
      if (s.faction === sim.enemyFaction && !s.detected && !sim.revealAll) continue;
      const def = UNITS[s.unitId];
      if (!def) continue;

      // Unknown radar contact diamond (detected by long-range sensors, not yet identified by scouts)
      if (s.faction === sim.enemyFaction && !s.identified && !sim.revealAll) {
        if (def.isStarfighter) continue;
        this.tmpVec.set(s.x, 22, s.y);
        this.tmpVec.project(this.camera);
        if (this.tmpVec.z < -1 || this.tmpVec.z > 1) continue;
        const cx = (this.tmpVec.x * 0.5 + 0.5) * this.width;
        const cy = (-this.tmpVec.y * 0.5 + 0.5) * this.height;
        if (cx < -30 || cx > this.width + 30 || cy < -30 || cy > this.height + 30) continue;
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
        ctx.fillStyle = 'rgba(124, 45, 18, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 11);
        ctx.lineTo(cx + 11, cy);
        ctx.lineTo(cx, cy + 11);
        ctx.lineTo(cx - 11, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fed7aa';
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', cx, cy + 0.5);
        continue;
      }

      if (def.isStarfighter) {
        if (s.rearming) {
          this.tmpVec.set(s.x, s.alt + 14, s.y);
          this.tmpVec.project(this.camera);
          if (this.tmpVec.z >= -1 && this.tmpVec.z <= 1) {
            const rx = (this.tmpVec.x * 0.5 + 0.5) * this.width;
            const ry = (-this.tmpVec.y * 0.5 + 0.5) * this.height;
            if (rx >= -30 && rx <= this.width + 30 && ry >= -20 && ry <= this.height + 20) {
              ctx.fillStyle = '#fde68a';
              ctx.font = 'bold 9px ui-monospace, monospace';
              ctx.textAlign = 'center';
              ctx.fillText('REARM', rx, ry);
            }
          }
        }
        continue;
      }

      const damaged =
        s.hull < s.maxHull * 0.99 ||
        s.armor < s.maxArmor * 0.99 ||
        (s.maxShield > 0 && s.shield < s.maxShield * 0.99);
      const hbMode = this.gameSettings.healthBarsMode;
      const shouldShowBar =
        hbMode === 'always'
          ? true
          : hbMode === 'off'
          ? false
          : hbMode === 'selected'
          ? s.selected
          : s.selected || damaged || showAllBars;
      if (!shouldShowBar && !s.markedTimer && s.retreatTimer <= 0 && !s.delegatedAdmiralId) continue;

      this.tmpVec.set(s.x, def.shipClass === 'base' ? 92 : def.shipClass === 'capital' ? 54 : 34, s.y);
      this.tmpVec.project(this.camera);
      if (this.tmpVec.z < -1 || this.tmpVec.z > 1) continue;
      const sx = (this.tmpVec.x * 0.5 + 0.5) * this.width;
      const sy = (-this.tmpVec.y * 0.5 + 0.5) * this.height;
      if (sx < -60 || sx > this.width + 60 || sy < -60 || sy > this.height + 60) continue;

      const bw = Math.max(28, Math.min(68, def.radius * (540 / Math.max(420, this.distance))));
      const bx = sx - bw / 2;
      const by = sy - 10;
      const barH = s.maxShield > 0 ? 10 : 7;

      ctx.fillStyle = 'rgba(4, 8, 16, 0.8)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, barH + 1);
      let yy = by;
      if (s.maxShield > 0) {
        ctx.fillStyle = s.faction === 'thanaric' ? '#f59e0b' : s.faction === 'xyntaria' ? '#34d399' : s.faction === 'dronos' ? '#f97316' : '#38bdf8';
        ctx.fillRect(bx, yy, bw * Math.max(0, s.shield / s.maxShield), 2.5);
        yy += 3;
      }
      ctx.fillStyle = '#eab308';
      ctx.fillRect(bx, yy, bw * Math.max(0, s.armor / Math.max(1, s.maxArmor)), 2.5);
      yy += 3;
      const hr = Math.max(0, s.hull / Math.max(1, s.maxHull));
      ctx.fillStyle = hr > 0.5 ? '#22c55e' : hr > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(bx, yy, bw * hr, 2.5);

      const decalSize = Math.max(12, Math.min(18, Math.round(bw * 0.34)));
      drawCanvasTacticalDecal(ctx, resolveUnitTacticalDecal(def), sx, by - 2, decalSize);

      if (s.markedTimer > 0) {
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy + 6, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
      const labelY = by - decalSize - 5;
      if (s.retreatTimer > 0) {
        ctx.fillStyle = '#c4b5fd';
        ctx.font = 'bold 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`RETREAT ${s.retreatTimer.toFixed(0)}s`, sx, labelY);
      } else if (s.delegatedAdmiralId && s.faction === sim.playerFaction) {
        const delAdm = getAdmiralProfile(s.delegatedAdmiralId);
        let shortName = this._admiralShortCache.get(s.delegatedAdmiralId);
        if (!shortName) {
          shortName = delAdm ? (delAdm.name.split(' ').pop() ?? 'ADM') : 'ADM';
          this._admiralShortCache.set(s.delegatedAdmiralId, shortName);
        }
        ctx.fillStyle = delAdm?.accentColor ?? '#34d399';
        ctx.font = 'bold 8px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`AI · ${shortName}`, sx, labelY);
      }
    }

    // Total War-style floating Admiral portrait banners above Command Ships
    if (this.gameSettings.showAdmiralBanners) for (const s of sim.ships) {
      if (!s.isCommandShip || s.dyingTimer > 0) continue;
      if (s.faction === sim.enemyFaction && !s.detected && !sim.revealAll) continue;
      const adm = getAdmiralProfile(s.admiralId);
      if (!adm) continue;

      this.tmpVec.set(s.x, 82, s.y);
      this.tmpVec.project(this.camera);
      if (this.tmpVec.z < -1 || this.tmpVec.z > 1) continue;
      const px = (this.tmpVec.x * 0.5 + 0.5) * this.width;
      const py = (-this.tmpVec.y * 0.5 + 0.5) * this.height;
      if (px < -48 || px > this.width + 48 || py < -64 || py > this.height + 64) continue;

      let img = this.portraitImgCache.get(adm.src);
      if (!img) {
        img = new Image();
        img.src = adm.src;
        this.portraitImgCache.set(adm.src, img);
      }

      const size = 40;
      const bx = px - size / 2;
      const by = py - size - 14;
      const hullRatio = Math.max(0, Math.min(1, s.hull / Math.max(1, s.maxHull)));
      const isPlayer = s.faction === sim.playerFaction;

      ctx.save();
      // Soft drop shadow + pointer arrow down to the Command Ship
      ctx.fillStyle = 'rgba(4, 8, 16, 0.9)';
      ctx.strokeStyle = adm.accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 6, by + size + 2);
      ctx.lineTo(px + 6, by + size + 2);
      ctx.lineTo(px, by + size + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Banner frame
      ctx.fillStyle = '#070c14';
      ctx.fillRect(bx - 2, by - 2, size + 4, size + 9);
      ctx.strokeStyle = isPlayer ? adm.accentColor : '#f87171';
      ctx.lineWidth = s.selected ? 2.6 : 2;
      ctx.strokeRect(bx - 2, by - 2, size + 4, size + 9);

      // Portrait image (clipped cleanly)
      if (img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, by, size, size);
        ctx.clip();
        ctx.drawImage(img, bx, by, size, size);
        ctx.restore();
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(bx, by, size, size);
      }

      // Rank pips (1..5) along top edge
      const pipW = 4;
      const pipGap = 2;
      const totalPipW = adm.rankTier * pipW + (adm.rankTier - 1) * pipGap;
      let pipX = px - totalPipW / 2;
      for (let i = 0; i < adm.rankTier; i++) {
        ctx.fillStyle = adm.accentColor;
        ctx.fillRect(pipX, by - 8, pipW, 4);
        pipX += pipW + pipGap;
      }

      // Mini hull bar embedded below portrait
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bx, by + size + 1, size, 4);
      ctx.fillStyle = hullRatio > 0.5 ? '#22c55e' : hullRatio > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(bx, by + size + 1, size * hullRatio, 4);

      // Name label when selected or reasonably zoomed in
      if (s.selected || this.distance < 3000) {
        ctx.font = 'bold 10px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(4, 8, 16, 0.8)';
        const label = adm.name;
        const twKey = `10s|${label}`;
        let tw = this._labelWidthCache.get(twKey);
        if (tw === undefined) {
          tw = ctx.measureText(label).width + 8;
          if (this._labelWidthCache.size > 256) this._labelWidthCache.clear();
          this._labelWidthCache.set(twKey, tw);
        }
        ctx.fillRect(px - tw / 2, by - 25, tw, 14);
        ctx.fillStyle = isPlayer ? '#f8fafc' : '#fecaca';
        ctx.fillText(label, px, by - 13);
      }
      ctx.restore();
    }

    // Left-drag tactical selection marquee rectangle
    if (drag) {
      const rx = Math.min(drag.x1, drag.x2);
      const ry = Math.min(drag.y1, drag.y2);
      const rw = Math.abs(drag.x2 - drag.x1);
      const rh = Math.abs(drag.y2 - drag.y1);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.88)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.unsubscribeGfx?.();
    this.unsubscribeGfx = null;
    this.unsubscribeGameSettings?.();
    this.unsubscribeGameSettings = null;
    this.resizeObserver.disconnect();
    this.clearDynamicShips();
    for (const pool of this.fighterPools.values()) {
      this.shipLayer.remove(pool.mesh);
      pool.mesh.geometry.dispose();
      const mats = Array.isArray(pool.mesh.material) ? pool.mesh.material : [pool.mesh.material];
      mats.forEach((m) => m.dispose());
    }
    this.fighterPools.clear();
    if (this.skyDome) {
      this.scene.remove(this.skyDome);
      disposeObject3D(this.skyDome);
      this.skyDome = null;
    }
    if (this.starfield) {
      this.scene.remove(this.starfield);
      disposeObject3D(this.starfield);
      this.starfield = null;
    }
    if (this.whiteStarDots) {
      this.scene.remove(this.whiteStarDots);
      disposeObject3D(this.whiteStarDots);
      this.whiteStarDots = null;
    }
    if (this.distantStarGroup) {
      this.scene.remove(this.distantStarGroup);
      disposeObject3D(this.distantStarGroup);
      this.distantStarGroup = null;
    }
    if (this.spaceDust) {
      this.scene.remove(this.spaceDust);
      disposeObject3D(this.spaceDust);
      this.spaceDust = null;
    }
    disposeObject3D(this.backdropGroup);
    disposeObject3D(this.terrainGroup);
    disposeObject3D(this.pingGroup);
    disposeObject3D(this.chargeGroup);
    (this.beamMesh.material as THREE.Material).dispose();
    (this.beamCoreMesh.material as THREE.Material).dispose();
    (this.ringMesh.material as THREE.Material).dispose();
    this.trailMesh.geometry.dispose();
    (this.trailMesh.material as THREE.Material).dispose();
    this.projMesh.geometry.dispose();
    (this.projMesh.material as THREE.Material).dispose();
    this.projSlugMesh.geometry.dispose();
    this.projMissileMesh.geometry.dispose();
    this.projTorpedoMesh.geometry.dispose();
    this.projOrbMesh.geometry.dispose();
    this.partMesh.geometry.dispose();
    (this.partMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();
    this.selRingGeo.dispose();
    this.beamCylGeo.dispose();
    this.waveGeo.dispose();
    for (const pl of this.flashLights) {
      this.scene.remove(pl);
    }
    this.flashLights = [];
    this.envTex.dispose();
    this.postPipeline?.dispose();
    this.postPipeline = null;
    releaseWebGLContext(this.renderer);
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (this.overlayCanvas.parentNode === this.container) {
      this.container.removeChild(this.overlayCanvas);
    }
  }
}

function hideCheckPending(
  faction: FactionId,
  playerFaction: FactionId,
  identified: boolean | undefined,
  revealAll: boolean
): boolean {
  return faction !== playerFaction && !identified && !revealAll;
}
