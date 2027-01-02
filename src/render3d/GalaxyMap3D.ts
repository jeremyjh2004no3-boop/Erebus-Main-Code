import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CampaignState, FactionId, SectorDef } from '../data/types';
import { computeTravelDurationFromDistance, ECONOMY_CONFIG } from '../data/economyConfig';
import { GALAXY_SECTORS, getSectorDistance, getSectorSystemPos, getSunSafeLanePoints, SECTOR_BY_ID } from '../data/galaxy';
import { getMoonsForSector, MOON_TYPE_META } from '../data/moons';
import {
  canMoveFleetAlongLane,
  canonicalLaneKey,
  computeSectorVisibility,
  getBlockadedLanes,
  isEnemyFleetVisible,
  type SectorIntelSnapshot,
  type SectorVisibilityState,
} from '../engine/rules';
import { generateMoonTextureSet, generatePlanetTextureSet, type PlanetArchetype } from './proceduralTextures';
import { buildGalaxyFleetCluster } from './shipModels';
import { getFleetCompositionKey } from './galaxyFleetFormation';
import { getLodProfile, isMobileDevice, loadGraphicsSettings, subscribeGraphicsSettings, type GraphicsSettings } from './graphicsSettings';
import { loadGameSettings, subscribeGameSettings, type GameSettings } from '../engine/gameSettings';
import {
  afterDraw,
  createAtmosphereMesh,
  createBlackHoleGroup,
  createInstancedAsteroidBelt,
  createPostPipeline,
  createStarfield,
  createStudioEnvironment,
  createSunShaderMaterial,
  createThreeRenderer,
  disposeObject3D,
  releaseWebGLContext,
  getRadialGlowTexture,
  getSoftCircleTexture,
  getStormEyeTexture,
  loadSavedQuality,
  type CinematicPostBundle,
  type OrbitingMoonRef,
} from './threeCore';

export type ZoomTier = 'system' | 'sector' | 'closeup';

export interface GalaxyProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  explored: boolean;
  intelState: SectorVisibilityState;
  showName: boolean;
  showMeta: boolean;
  name: string;
  income: number;
  slotsUsed: number;
  slotsTotal: number;
  playerShips: number;
  enemyShips: number;
  enemyFaction: FactionId | null;
  isSelected: boolean;
  isMoveTarget: boolean;
  moonCount: number;
  ownedMoons: number;
  hasRaidedMoon: boolean;
  incomingEnemy: boolean;
  etaSeconds: number | null;
  isBesieged: boolean;
  siegeProgress: number;
  siegeEtaSec: number | null;
  blockedReason: string | null;
}

export interface GalaxyProjectedBattle {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  label: string;
  kind: 'sector' | 'deep_space';
  factionA: FactionId;
  factionB: FactionId;
  pctA: number;
  pctB: number;
  progress: number;
  hasPlayerSide: boolean;
}

export interface GalaxyMapCallbacks {
  onSectorClick: (sectorId: string) => void;
  onSectorDoubleClick?: (sectorId: string) => void;
  onSectorRightClick?: (sectorId: string) => void;
  onMoonClick?: (moonId: string, parentSectorId: string) => void;
  onFleetClick?: (fleetId: string) => void;
  onEmptyClick?: () => void;
  onLabelsUpdate: (labels: GalaxyProjectedLabel[]) => void;
  onBattlesUpdate?: (battles: GalaxyProjectedBattle[]) => void;
  onZoomTierChange?: (tier: ZoomTier) => void;
  onError?: (message: string | null) => void;
}

interface MoonVisualRef extends OrbitingMoonRef {
  moonId: string;
  parentSectorId: string;
  ownerRing: THREE.Mesh;
  ownerRingMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
}

export function getSectorArchetype(sector: SectorDef): {
  archetype: PlanetArchetype;
  hasRing: boolean;
  dualRing?: boolean;
  hasStorm?: boolean;
  radius: number;
} {
  switch (sector.id) {
    case 'thanaric_prime':
      return { archetype: 'fortified_world', hasRing: false, radius: 3.1 };
    case 'xyntaria_prime':
      return { archetype: 'verdant_world', hasRing: false, radius: 3.1 };
    case 'vanati_prime':
      return { archetype: 'industrial_world', hasRing: false, radius: 3.1 };
    case 'dronos_prime':
      return { archetype: 'industrial_world', hasRing: true, dualRing: false, radius: 3.1 };
    case 'erebus_core':
      return { archetype: 'black_hole', hasRing: false, radius: 2.55 };
    case 'obsidian_maw':
      return { archetype: 'broken_planet', hasRing: false, radius: 2.7 };
    case 'helios_drift':
      return { archetype: 'star', hasRing: false, radius: 3.2 };
    case 'kestrel_belt':
      return { archetype: 'asteroid_belt', hasRing: false, radius: 1.5 };
    case 'iron_gate':
    case 'cobalt_rift':
      return { archetype: 'gas_giant', hasRing: true, dualRing: true, hasStorm: true, radius: 2.85 };
    case 'typhon_reach':
      return { archetype: 'gas_giant', hasRing: true, dualRing: true, hasStorm: true, radius: 3.05 };
    case 'voss_relay':
      return { archetype: 'ice_world', hasRing: true, dualRing: true, radius: 2.55 };
    case 'cygnus_rim':
    case 'solaris_wells':
    case 'drift_anchor':
    case 'aurel_shoals':
    case 'frost_veil':
    case 'zenith_shelf':
    case 'pale_spire':
    case 'stratus_array':
    case 'pelagic_yard':
    case 'halcyon_dock':
      return { archetype: 'ice_world', hasRing: false, radius: 2.25 };
    case 'boreal_crown':
    case 'khor_gate':
    case 'drift_corona':
    case 'sable_mire':
    case 'cerulean_arch':
    case 'hyperion_gate':
      return { archetype: 'gas_giant', hasRing: true, dualRing: true, hasStorm: true, radius: 2.95 };
    case 'cinder_spire':
    case 'marrow_vault':
    case 'orion_trench':
    case 'ember_cradle':
    case 'abyssal_shelf':
      return { archetype: 'broken_planet', hasRing: false, radius: 2.55 };
    case 'valerion_forge':
    case 'rust_haven':
    case 'kepler_ridge':
      return { archetype: 'industrial_world', hasRing: false, radius: 2.65 };
    case 'scarlet_bastion':
      return { archetype: 'fortified_world', hasRing: false, radius: 2.6 };
    case 'talon_drift':
    case 'stygian_belt':
    case 'quartz_chain':
      return { archetype: 'asteroid_belt', hasRing: false, radius: 1.55 };
    case 'eclipse_basin':
    case 'kestrel_well':
      return { archetype: 'ice_world', hasRing: true, dualRing: false, radius: 2.45 };
    default:
      return { archetype: 'desert_world', hasRing: false, radius: 2.35 };
  }
}

export function sectorToWorld(s: SectorDef): THREE.Vector3 {
  const p = getSectorSystemPos(s.id);
  return new THREE.Vector3(p.x, p.y, p.z);
}

interface SectorNodeRig {
  sector: SectorDef;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  planetGroup: THREE.Group;
  ownerRing: THREE.Mesh;
  ownerRingMat: THREE.MeshBasicMaterial;
  ownerDisc: THREE.Mesh;
  ownerDiscMat: THREE.MeshBasicMaterial;
  ownerHalo: THREE.Sprite;
  ownerHaloMat: THREE.SpriteMaterial;
  selectRing: THREE.Mesh;
  moveRing: THREE.Mesh;
  captureArc: THREE.Mesh;
  fogGroup: THREE.Group;
  fogSprites: THREE.Sprite[];
  shroudRing: THREE.Mesh;
  shroudRingMat: THREE.MeshBasicMaterial;
  sensorPulseRing: THREE.Mesh;
  sensorPulseMat: THREE.MeshBasicMaterial;
  hasSensorSource: boolean;
  fogCurrentOpacity: number;
  fogTargetOpacity: number;
  structuresGroup: THREE.Group;
  structureKey: string;
  orbitRing?: THREE.Object3D;
  cloudMesh?: THREE.Mesh;
  planetMat?: THREE.ShaderMaterial;
  warPoints?: THREE.Points;
  warMat?: THREE.ShaderMaterial;
  lastCapturePct?: number;
  sunMat?: THREE.ShaderMaterial;
  bhUpdate?: (t: number) => void;
  satellites?: Array<{ mesh: THREE.Object3D; orbit: number; speed: number; phase: number; yOffset: number; tilt: number }>;
  beaconLights?: Array<{ mat: THREE.MeshBasicMaterial; phase: number; baseOpacity: number }>;
  moons: MoonVisualRef[];
  radius: number;
  position: THREE.Vector3;
  lastIntelState: SectorVisibilityState | null;
}

interface LaneRig {
  a: string;
  b: string;
  laneKey: string;
  curve: THREE.CatmullRomCurve3;
  tube: THREE.Mesh;
  tubeMat: THREE.MeshBasicMaterial;
  pulses: THREE.Mesh[];
  blockadeRing: THREE.Mesh;
  blockadeRingMat: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

interface FleetMarkerRig {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  warpGlow: THREE.Sprite;
  delegatedHalo?: THREE.Mesh;
  delegated: boolean;
  faction: FactionId;
  compositionKey: string;
  formationRadius: number;
  shipCount: number;
}

interface FleetTrajectoryRig {
  routeKey: string;
  group: THREE.Group;
  tubeMat: THREE.ShaderMaterial;
  destRing: THREE.Mesh;
  destRingMat: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

interface ArrivalShockwave {
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  flash: THREE.Sprite;
  flashMat: THREE.SpriteMaterial;
  age: number;
  duration: number;
}

interface AmbientTrafficShip {
  mesh: THREE.Group;
  bodyMat: THREE.MeshBasicMaterial;
  tailMat: THREE.MeshBasicMaterial;
  laneIdx: number;
  u: number;
  dir: 1 | -1;
  speed: number;
}

interface AmbientComet {
  group: THREE.Group;
  headMat: THREE.SpriteMaterial;
  tailMat: THREE.MeshBasicMaterial;
  angle: number;
  radius: number;
  height: number;
  speed: number;
  tilt: number;
  phase: number;
}

function createNebulaCloudTexture(
  seed: number,
  innerRgb: string,
  midRgb: string,
  size = 256,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < 16; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.75) * size * 0.28;
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist;
    const r = size * (0.14 + rand() * 0.24);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const alpha = 0.14 + rand() * 0.14;
    g.addColorStop(0, `rgba(${innerRgb}, ${alpha.toFixed(3)})`);
    g.addColorStop(0.45, `rgba(${midRgb}, ${(alpha * 0.5).toFixed(3)})`);
    g.addColorStop(1, `rgba(${midRgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWarpTrajectoryMaterial(colorHex: number, direction: 1 | -1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uDirection: { value: direction },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uProgress;
      uniform float uDirection;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float p = uDirection > 0.0 ? vUv.x : (1.0 - vUv.x);
        float radial = 0.74 + 0.26 * sin(vUv.y * 6.2831853);

        // Luminous slipstream wake already traversed behind the fleet
        float behindMask = 1.0 - smoothstep(uProgress - 0.015, uProgress + 0.02, p);
        float wakeFalloff = smoothstep(max(0.0, uProgress - 0.45), uProgress + 0.001, p);
        float wakeGlow = behindMask * (0.20 + 0.80 * wakeFalloff);

        // Streaming directional warp pulses traveling forward toward the destination sector
        float aheadMask = smoothstep(uProgress - 0.015, uProgress + 0.02, p);
        float flowPhase = fract(p * 12.0 - uTime * 2.15);
        float pulse = smoothstep(0.08, 0.34, flowPhase) * (1.0 - smoothstep(0.46, 0.88, flowPhase));
        float aheadGlow = aheadMask * (0.26 + 0.74 * pulse);

        // Hot focal point at the fleet's current warp head + terminal beacon near arrival
        float headDist = abs(p - uProgress);
        float headHotspot = exp(-headDist * 38.0) * 1.15;
        float destBeacon = smoothstep(0.91, 1.0, p) * (0.45 + 0.35 * sin(uTime * 3.8));

        float alpha = clamp((wakeGlow * 0.78 + aheadGlow * 0.90 + headHotspot + destBeacon) * radial, 0.0, 0.96);
        vec3 col = mix(uColor, vec3(1.0), clamp(headHotspot * 0.65 + pulse * aheadMask * 0.32, 0.0, 0.85));

        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

const MAX_WARP_PARTICLES = 420;
const DEFAULT_CAM_POS = new THREE.Vector3(0, 690, 1080);

// Derive camera pan bounds directly from all star sectors so outer rim worlds like Verdant Bastion are always reachable
const PAN_MARGIN = 140;
let panMinX = -440;
let panMaxX = 440;
let panMinZ = -380;
let panMaxZ = 380;
for (const s of GALAXY_SECTORS) {
  const p = getSectorSystemPos(s.id);
  if (p.x - PAN_MARGIN < panMinX) panMinX = p.x - PAN_MARGIN;
  if (p.x + PAN_MARGIN > panMaxX) panMaxX = p.x + PAN_MARGIN;
  if (p.z - PAN_MARGIN < panMinZ) panMinZ = p.z - PAN_MARGIN;
  if (p.z + PAN_MARGIN > panMaxZ) panMaxZ = p.z + PAN_MARGIN;
}
export const GALAXY_PAN_BOUNDS = { minX: panMinX, maxX: panMaxX, minZ: panMinZ, maxZ: panMaxZ };
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 12);

export class GalaxyMap3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private postPipeline: CinematicPostBundle | null = null;
  private gfxSettings: GraphicsSettings = loadGraphicsSettings();
  private unsubscribeGfx: (() => void) | null = null;
  private unsubscribeGameSettings: (() => void) | null = null;
  private gameSettings: GameSettings = loadGameSettings();
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private hemiLight: THREE.HemisphereLight;
  private starLight: THREE.PointLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private centralSunMat: THREE.ShaderMaterial | null = null;
  private centralCorona: THREE.Sprite | null = null;
  private centralRingGroup: THREE.Group | null = null;
  private innerDustBelt: THREE.InstancedMesh | null = null;
  private outerIceBeltMesh: THREE.InstancedMesh | null = null;
  private nebulaGroup: THREE.Group | null = null;
  private twinklingStarsMat: THREE.ShaderMaterial | null = null;
  private dustMotes: THREE.Points | null = null;
  private ambientTraffic: AmbientTrafficShip[] = [];
  private ambientComets: AmbientComet[] = [];
  private spaceTextures: THREE.Texture[] = [];
  private nodes = new Map<string, SectorNodeRig>();
  private pickables: THREE.Object3D[] = [];
  private moonPickables: THREE.Object3D[] = [];
  private fleetPickables: THREE.Object3D[] = [];
  private lanes: LaneRig[] = [];
  private laneCurveMap = new Map<string, THREE.CatmullRomCurve3>();
  private fleetMarkers = new Map<string, FleetMarkerRig>();
  private fleetTrajectories = new Map<string, FleetTrajectoryRig>();
  private fleetPrevDest = new Map<string, string | null>();
  private fleetGroup = new THREE.Group();
  private trajectoryGroup = new THREE.Group();
  private convoyMarkers = new Map<string, { group: THREE.Group; faction: FactionId }>();
  private convoyGroup = new THREE.Group();
  private previewRouteMesh: THREE.Mesh | null = null;

  // Warp trail particle ring buffer
  private warpPoints!: THREE.Points;
  private warpPosArr = new Float32Array(MAX_WARP_PARTICLES * 3);
  private warpColArr = new Float32Array(MAX_WARP_PARTICLES * 3);
  private warpVelArr = new Float32Array(MAX_WARP_PARTICLES * 3);
  private warpAgeArr = new Float32Array(MAX_WARP_PARTICLES);
  private warpLifeArr = new Float32Array(MAX_WARP_PARTICLES);
  private warpBaseCol = new Float32Array(MAX_WARP_PARTICLES * 3);
  private warpCursor = 0;
  private warpSpawnAccum = 0;

  // Expanding arrival shockwaves
  private shockwaves: ArrivalShockwave[] = [];
  private shockwaveGeo = new THREE.RingGeometry(1.0, 1.38, 48);
  private blackEmissiveTex: THREE.DataTexture | null = null;
  private warFlashGeo: THREE.BufferGeometry | null = null;

  // Scratch vectors to avoid per-frame allocations
  private scratchPos = new THREE.Vector3();
  private scratchTan = new THREE.Vector3();
  private scratchFwd = new THREE.Vector3();
  private scratchRight = new THREE.Vector3();
  private scratchPan = new THREE.Vector3();
  private scratchLabel = new THREE.Vector3();
  private _orbitSlots = new Map<string, string[]>();
  private _orbitSlotPool: string[][] = [];
  private _frustumMat = new THREE.Matrix4();
  private _viewFrustum = new THREE.Frustum();
  private _cullSphere = new THREE.Sphere(new THREE.Vector3(), 18);
  private _pShipsBySector = new Map<string, number>();
  private _eShipsBySector = new Map<string, number>();
  private _eFactionCountsBySector = new Map<string, Partial<Record<FactionId, number>>>();
  private _incomingEnemySectors = new Set<string>();
  private _activeBattleSectors = new Set<string>();
  private heldKeys = new Set<string>();
  private lastLoopTime = 0;
  private lastLabelTime = 0;
  private labelsDirty = true;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private downPos = { x: 0, y: 0 };
  private campaign: CampaignState;
  private targetingFleetId: string | null = null;
  private previewTargetSectorId: string | null = null;
  private lastZoomTier: ZoomTier = 'system';
  private hoveredSectorId: string | null = null;
  private lastHoverCheck = 0;
  private showSensorGrid = true;
  private cachedIntel: SectorIntelSnapshot | null = null;

  private onSectorClick: (sectorId: string) => void;
  private onSectorDoubleClick?: (sectorId: string) => void;
  private onSectorRightClick?: (sectorId: string) => void;
  private onMoonClick?: (moonId: string, parentSectorId: string) => void;
  private onFleetClick?: (fleetId: string) => void;
  private onEmptyClick?: () => void;
  private onLabelsUpdate: (labels: GalaxyProjectedLabel[]) => void;
  private onBattlesUpdate?: (battles: GalaxyProjectedBattle[]) => void;
  private onZoomTierChange?: (tier: ZoomTier) => void;
  private onError?: (message: string | null) => void;

  private flyTargetPos: THREE.Vector3 | null = null;
  private flyTargetLook: THREE.Vector3 | null = null;
  private raf = 0;
  private disposed = false;
  private contextLost = false;
  private timers: number[] = [];
  private resizeObserver: ResizeObserver;
  private startTime: number | null = null;
  private lastCamValidPos = DEFAULT_CAM_POS.clone();

  constructor(
    container: HTMLElement,
    campaign: CampaignState,
    callbacks: GalaxyMapCallbacks
  ) {
    this.container = container;
    this.campaign = campaign;
    this.onSectorClick = callbacks.onSectorClick;
    this.onSectorDoubleClick = callbacks.onSectorDoubleClick;
    this.onSectorRightClick = callbacks.onSectorRightClick;
    this.onMoonClick = callbacks.onMoonClick;
    this.onFleetClick = callbacks.onFleetClick;
    this.onEmptyClick = callbacks.onEmptyClick;
    this.onLabelsUpdate = callbacks.onLabelsUpdate;
    this.onBattlesUpdate = callbacks.onBattlesUpdate;
    this.onZoomTierChange = callbacks.onZoomTierChange;
    this.onError = callbacks.onError;

    const quality = loadSavedQuality();
    const bundle = createThreeRenderer(quality, false);
    this.renderer = bundle.renderer;
    this.isSoftwareGl = bundle.isSoftwareGl;

    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || container.clientWidth || window.innerWidth - 340));
    const height = Math.max(1, Math.floor(rect.height || container.clientHeight || window.innerHeight - 52));
    const mobile = isMobileDevice();
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070e);
    this.envTex = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.22;

    const initAspect = width / Math.max(1, height);
    this.camera = new THREE.PerspectiveCamera(this.getEffectiveFov(initAspect), initAspect, 1.5, 6800);
    this.camera.position.copy(DEFAULT_CAM_POS);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = 1.38;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 3200;
    this.controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.gameSettings = loadGameSettings();
    const zoomDir = this.gameSettings.invertZoom ? -1 : 1;
    this.controls.zoomSpeed = 1.9 * this.gfxSettings.scrollSensitivity * zoomDir;
    this.controls.rotateSpeed = 1.0 * this.gameSettings.cameraOrbitSensitivity;
    this.controls.panSpeed = (mobile ? 1.15 : 1.0) * this.gameSettings.cameraPanSpeed;
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.addEventListener('start', () => {
      this.flyTargetPos = null;
      this.flyTargetLook = null;
      this.labelsDirty = true;
    });
    this.controls.addEventListener('change', () => {
      this.labelsDirty = true;
    });

    // Central star lighting + calm rim light scaled by active graphics preset tier
    const initLod = getLodProfile(this.gfxSettings.preset);
    this.hemiLight = new THREE.HemisphereLight(0x88b5e8, 0x161218, initLod.lighting.hemiIntensity * 0.92);
    this.scene.add(this.hemiLight);
    this.starLight = new THREE.PointLight(0xffe9c2, initLod.lighting.galaxyStarLightIntensity, 1950, 0.30);
    this.starLight.position.set(0, 8, 0);
    this.scene.add(this.starLight);
    this.keyLight = new THREE.DirectionalLight(0xf6ead2, initLod.lighting.galaxyKeyIntensity);
    this.keyLight.position.set(160, 260, 140);
    this.scene.add(this.keyLight);
    this.rimLight = new THREE.DirectionalLight(0x52a6dc, initLod.lighting.galaxyRimIntensity);
    this.rimLight.position.set(-220, 90, -180);
    this.rimLight.visible = initLod.lighting.rimEnabled;
    this.scene.add(this.rimLight);

    // Vast deep-space starfield & galactic system dust plane enclosing all 46 worlds
    const starA = mobile ? 750 : quality === 'low' ? 1100 : 2100;
    const starB = mobile ? 340 : 640;
    this.scene.add(createStarfield(starA, 1180, 2950, 3.8, 2025, 0xd8e6ff));
    this.scene.add(createStarfield(starB, 1320, 3150, 4.9, 8191, 0xffd7a8));
    this.buildCentralStarAndDust();

    this.buildSectors();
    this.buildHyperlanes();
    this.buildAmbientTraffic();
    this.buildAmbientComets();
    this.initWarpParticles();
    this.scene.add(this.trajectoryGroup);
    this.scene.add(this.fleetGroup);
    this.scene.add(this.convoyGroup);

    if (!this.isSoftwareGl && quality !== 'low') {
      try {
        this.postPipeline = createPostPipeline(
          this.renderer,
          this.scene,
          this.camera,
          width,
          height,
          this.gfxSettings
        );
      } catch (err) {
        console.error('GalaxyMap3D post pipeline init failed; falling back to direct render:', err);
        this.postPipeline = null;
      }
    }

    this.unsubscribeGfx = subscribeGraphicsSettings((next) => {
      this.gfxSettings = next;
      const lod = getLodProfile(next.preset);
      this.hemiLight.intensity = lod.lighting.hemiIntensity * 0.92;
      this.starLight.intensity = lod.lighting.galaxyStarLightIntensity;
      this.keyLight.intensity = lod.lighting.galaxyKeyIntensity;
      this.rimLight.intensity = lod.lighting.galaxyRimIntensity;
      this.rimLight.visible = lod.lighting.rimEnabled;
      this.scene.environmentIntensity = lod.lighting.envIntensity;

      const zoomDir = this.gameSettings.invertZoom ? -1 : 1;
      this.controls.zoomSpeed = 1.9 * next.scrollSensitivity * zoomDir;
      this.renderer.toneMappingExposure = next.exposure;
      if (next.preset === 'low' && this.postPipeline) {
        this.postPipeline.dispose();
        this.postPipeline = null;
      } else if (this.postPipeline) {
        this.postPipeline.updateSettings(next);
      } else if (!this.isSoftwareGl && next.preset !== 'low') {
        try {
          const rect = this.container.getBoundingClientRect();
          this.postPipeline = createPostPipeline(
            this.renderer,
            this.scene,
            this.camera,
            Math.max(1, Math.floor(rect.width)),
            Math.max(1, Math.floor(rect.height)),
            next
          );
        } catch {
          this.postPipeline = null;
        }
      }
      this.labelsDirty = true;
    });

    this.unsubscribeGameSettings = subscribeGameSettings((next) => {
      const prev = this.gameSettings;
      this.gameSettings = next;
      const zoomDir = next.invertZoom ? -1 : 1;
      this.controls.zoomSpeed = 1.9 * this.gfxSettings.scrollSensitivity * zoomDir;
      this.controls.rotateSpeed = 1.0 * next.cameraOrbitSensitivity;
      this.controls.panSpeed = (isMobileDevice() ? 1.15 : 1.0) * next.cameraPanSpeed;
      if (prev.shadowsEnabled !== next.shadowsEnabled) {
        this.renderer.shadowMap.enabled = !this.isSoftwareGl && !isMobileDevice() && next.shadowsEnabled;
      }
      if (prev.resolutionScale !== next.resolutionScale && !this.isSoftwareGl) {
        const dprCap = isMobileDevice() ? 1.25 : 2;
        const baseDpr = Math.min(window.devicePixelRatio || 1, dprCap);
        this.renderer.setPixelRatio(Math.max(0.5, Math.min(dprCap, baseDpr * next.resolutionScale)));
        const rect = this.container.getBoundingClientRect();
        this.renderer.setSize(Math.max(1, Math.floor(rect.width)), Math.max(1, Math.floor(rect.height)), false);
      }
    });

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('dblclick', this.handleDoubleClick);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearHeldKeys);
    document.addEventListener('visibilitychange', this.clearHeldKeys);

    this.resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || this.disposed) return;
      const nw = Math.floor(entry.contentRect.width);
      const nh = Math.floor(entry.contentRect.height);
      if (nw <= 0 || nh <= 0) return;
      const aspect = nw / nh;
      this.camera.aspect = aspect;
      this.camera.fov = this.getEffectiveFov(aspect);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(nw, nh, false);
      if (this.postPipeline) {
        this.postPipeline.setSize(nw, nh);
      }
      if (!this.contextLost) {
        this.renderFrame();
        this.projectLabels();
      }
    });
    this.resizeObserver.observe(container);

    this.syncCampaign(campaign);
    this.renderFrame();
    this.projectLabels();
    this.raf = requestAnimationFrame(this.loop);
  }

  private getEffectiveFov(aspect: number): number {
    return aspect < 1 ? Math.min(72, 42 / Math.pow(Math.max(0.42, aspect), 0.48)) : 42;
  }

  private buildCentralStarAndDust(): void {
    // One luminous central star anchoring the entire Erebus star system
    const glowTex = getRadialGlowTexture();
    this.centralSunMat = createSunShaderMaterial(0xfff4c8, 0xff8c2b, 1.5);
    const starMesh = new THREE.Mesh(new THREE.SphereGeometry(14.5, 40, 32), this.centralSunMat);
    starMesh.position.set(0, 0, 0);
    this.scene.add(starMesh);

    const corona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffc66e,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    corona.scale.setScalar(76);
    this.centralCorona = corona;
    this.scene.add(corona);

    // Subtle concentric orbital reference rings around the central star
    const ringGroup = new THREE.Group();
    for (const r of [85, 165, 250, 315]) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.35, r + 0.35, 128),
        new THREE.MeshBasicMaterial({
          color: 0x3b587a,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -34;
      ringGroup.add(ring);
    }
    this.centralRingGroup = ringGroup;
    this.scene.add(ringGroup);

    // Tilted delicate accretion dust ring framing the central star
    const coreDust = new THREE.Mesh(
      new THREE.RingGeometry(19, 44, 96),
      new THREE.MeshBasicMaterial({
        map: getRadialGlowTexture(),
        color: 0xffb86b,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    coreDust.rotation.x = Math.PI * 0.44;
    coreDust.rotation.y = 0.22;
    this.scene.add(coreDust);

    // Multi-layered galactic nebula arms (procedural CanvasTexture, zero external files)
    const nebGroup = new THREE.Group();
    nebGroup.position.y = -48;
    const nebulaSpecs = [
      { x: -240, z: -130, scale: 520, seed: 101, inner: '185, 62, 54', mid: '92, 24, 38', opacity: 0.22, rot: 0.4 },
      { x: 250, z: -110, scale: 500, seed: 202, inner: '56, 148, 224', mid: '22, 62, 118', opacity: 0.24, rot: 1.5 },
      { x: -10, z: 275, scale: 520, seed: 303, inner: '42, 188, 128', mid: '16, 82, 62', opacity: 0.22, rot: 2.3 },
      { x: 0, z: 0, scale: 620, seed: 404, inner: '132, 110, 210', mid: '38, 42, 96', opacity: 0.16, rot: 0.9 },
      { x: -340, z: 120, scale: 420, seed: 505, inner: '148, 92, 168', mid: '56, 30, 88', opacity: 0.14, rot: 3.1 },
      { x: 320, z: 165, scale: 430, seed: 606, inner: '58, 168, 198', mid: '24, 62, 92', opacity: 0.14, rot: 4.0 },
    ];
    for (const ns of nebulaSpecs) {
      const tex = createNebulaCloudTexture(ns.seed, ns.inner, ns.mid, 256);
      this.spaceTextures.push(tex);
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(ns.scale, ns.scale),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: ns.opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      plane.rotation.x = -Math.PI / 2;
      plane.rotation.z = ns.rot;
      plane.position.set(ns.x, (ns.seed % 3) * -6, ns.z);
      nebGroup.add(plane);
    }
    this.nebulaGroup = nebGroup;
    this.scene.add(nebGroup);

    // Twinkling multi-color hero starfield driven by shader uTime
    const starCount = isMobileDevice() ? 360 : 720;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starPhase = new Float32Array(starCount);
    const starSize = new Float32Array(starCount);
    let seed = 9941;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const cWarm = new THREE.Color(0xffe1b5);
    const cCool = new THREE.Color(0x9fd0ff);
    const cMint = new THREE.Color(0xb8ffe2);
    const cWhite = new THREE.Color(0xffffff);
    const cTmp = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const r = 980 + rand() * 1950;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const pick = rand();
      cTmp.copy(pick < 0.3 ? cWarm : pick < 0.72 ? cCool : pick < 0.88 ? cMint : cWhite);
      starCol[i * 3] = cTmp.r;
      starCol[i * 3 + 1] = cTmp.g;
      starCol[i * 3 + 2] = cTmp.b;
      starPhase[i] = rand() * Math.PI * 2;
      starSize[i] = 3.2 + rand() * 5.8;
    }
    const twinkleGeo = new THREE.BufferGeometry();
    twinkleGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    twinkleGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    twinkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    twinkleGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    this.twinklingStarsMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute vec3 color;
        attribute float aPhase;
        attribute float aSize;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uTime;
        void main() {
          vColor = color;
          float tw = 0.52 + 0.48 * sin(uTime * (0.9 + fract(aPhase) * 2.1) + aPhase * 6.2831);
          vAlpha = tw;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (0.78 + tw * 0.34) * (900.0 / max(240.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float glow = pow(1.0 - d, 2.2);
          gl_FragColor = vec4(vColor, glow * vAlpha * 0.9);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.scene.add(new THREE.Points(twinkleGeo, this.twinklingStarsMat));

    // Drifting ambient mid-plane dust motes for living depth parallax
    const moteCount = isMobileDevice() ? 160 : 320;
    const motePos = new Float32Array(moteCount * 3);
    const moteCol = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const r = 70 + rand() * 540;
      const a = rand() * Math.PI * 2;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = (rand() - 0.5) * 90;
      motePos[i * 3 + 2] = Math.sin(a) * r;
      cTmp.setHSL(0.55 + (rand() - 0.5) * 0.25, 0.35, 0.72);
      moteCol[i * 3] = cTmp.r;
      moteCol[i * 3 + 1] = cTmp.g;
      moteCol[i * 3 + 2] = cTmp.b;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
    this.dustMotes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        size: 3.1,
        vertexColors: true,
        map: getSoftCircleTexture(),
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.dustMotes);

    // Soft nebula pools beneath each planet hub
    const softTex = getSoftCircleTexture();
    for (const s of GALAXY_SECTORS) {
      const pos = sectorToWorld(s);
      const col = new THREE.Color().setHSL(s.planetHue / 360, 0.55, 0.34);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: softTex,
          color: col,
          transparent: true,
          opacity: s.richness === 'high' ? 0.12 : 0.075,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set(pos.x, pos.y - 6, pos.z);
      sp.scale.setScalar(s.richness === 'high' ? 84 : 58);
      this.scene.add(sp);
    }

    // Wide outer asteroid & ice-debris belts framing the vast system
    const mobileBelts = isMobileDevice();
    const innerDust = createInstancedAsteroidBelt(mobileBelts ? 75 : 145, 210, 18, 6.5, 0x6b778a, 0.45, 1.35, 5150);
    innerDust.position.y = -18;
    this.innerDustBelt = innerDust;
    this.scene.add(innerDust);
    const outerIceBelt = createInstancedAsteroidBelt(mobileBelts ? 90 : 175, 338, 22, 9.0, 0x6b8aa6, 0.55, 1.65, 9021);
    outerIceBelt.position.y = -24;
    this.outerIceBeltMesh = outerIceBelt;
    this.scene.add(outerIceBelt);
  }

  private buildAmbientTraffic(): void {
    if (this.lanes.length === 0) return;
    const bodyGeo = new THREE.ConeGeometry(0.42, 1.5, 5);
    bodyGeo.rotateX(Math.PI / 2);
    const tailGeo = new THREE.PlaneGeometry(0.55, 4.4);
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.translate(0, 0, -2.6);
    const glowTex = getRadialGlowTexture();
    const shipCount = Math.min(20, this.lanes.length);
    for (let i = 0; i < shipCount; i++) {
      const laneIdx = Math.floor((i / shipCount) * this.lanes.length);
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.72,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      group.add(body);
      const tailMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const tail = new THREE.Mesh(tailGeo, tailMat);
      group.add(tail);
      this.scene.add(group);
      this.ambientTraffic.push({
        mesh: group,
        bodyMat,
        tailMat,
        laneIdx,
        u: (i * 0.37) % 1,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.045 + (i % 5) * 0.011,
      });
    }
  }

  private buildAmbientComets(): void {
    const glowTex = getRadialGlowTexture();
    const tailGeo = new THREE.PlaneGeometry(3.2, 64);
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.translate(0, 0, -32);
    const configs = [
      { radius: 520, height: 115, speed: 0.085, tilt: 0.24, phase: 0.4, color: 0xbce6ff },
      { radius: 640, height: -95, speed: -0.062, tilt: -0.18, phase: 2.8, color: 0xffd7a8 },
      { radius: 460, height: 170, speed: 0.072, tilt: 0.35, phase: 4.7, color: 0xa7f3d0 },
    ];
    for (const cfg of configs) {
      const group = new THREE.Group();
      const headMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: cfg.color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const head = new THREE.Sprite(headMat);
      head.scale.setScalar(16);
      group.add(head);
      const tailMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: cfg.color,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const tail = new THREE.Mesh(tailGeo, tailMat);
      group.add(tail);
      this.scene.add(group);
      this.ambientComets.push({
        group,
        headMat,
        tailMat,
        angle: cfg.phase,
        radius: cfg.radius,
        height: cfg.height,
        speed: cfg.speed,
        tilt: cfg.tilt,
        phase: cfg.phase,
      });
    }
  }

  private buildSectors(): void {
    const fogTex = getSoftCircleTexture();
    const glowTex = getRadialGlowTexture();
    const anisotropy = isMobileDevice() ? 1 : this.renderer.capabilities.getMaxAnisotropy();

    if (!this.blackEmissiveTex) {
      const blackData = new Uint8Array([0, 0, 0, 255]);
      this.blackEmissiveTex = new THREE.DataTexture(blackData, 1, 1, THREE.RGBAFormat);
      this.blackEmissiveTex.needsUpdate = true;
    }
    if (!this.warFlashGeo) {
      // Unit-radius realistic war-flash particle sphere shared across contested worlds
      const warCount = 42;
      const warPositions = new Float32Array(warCount * 3);
      const warSeeds = new Float32Array(warCount * 3);
      const warKinds = new Float32Array(warCount);
      const frontCenters: Array<{ lon: number; lat: number; spread: number }> = [];
      for (let f = 0; f < 5; f++) {
        frontCenters.push({
          lon: (f / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.5,
          lat: (Math.random() - 0.5) * 0.95,
          spread: 0.18 + Math.random() * 0.24,
        });
      }
      for (let i = 0; i < warCount; i++) {
        const front = frontCenters[i % frontCenters.length];
        const lon = front.lon + (Math.random() + Math.random() - 1.0) * front.spread;
        const lat = Math.max(
          -1.1,
          Math.min(1.1, front.lat + (Math.random() + Math.random() - 1.0) * front.spread * 0.7),
        );
        const r = 1.018;
        warPositions[i * 3] = r * Math.cos(lat) * Math.cos(lon);
        warPositions[i * 3 + 1] = r * Math.sin(lat);
        warPositions[i * 3 + 2] = r * Math.cos(lat) * Math.sin(lon);
        const roll = Math.random();
        const kind = roll < 0.55 ? 0 : roll < 0.85 ? 1 : 2;
        warKinds[i] = kind;
        warSeeds[i * 3] = kind === 2 ? 0.22 + Math.random() * 0.2 : 0.3 + Math.random() * 0.42;
        warSeeds[i * 3 + 1] = Math.random() * 100.0;
        warSeeds[i * 3 + 2] = kind === 0 ? 5.2 + Math.random() * 5.0 : 6.8 + Math.random() * 6.0;
      }
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(warPositions, 3));
      wg.setAttribute('aSeed', new THREE.BufferAttribute(warSeeds, 3));
      wg.setAttribute('aKind', new THREE.BufferAttribute(warKinds, 1));
      this.warFlashGeo = wg;
    }

    GALAXY_SECTORS.forEach((s, idx) => {
      const pos = sectorToWorld(s);
      const { archetype, hasRing, dualRing, hasStorm, radius } = getSectorArchetype(s);

      const group = new THREE.Group();
      group.position.copy(pos);

      const planetGroup = new THREE.Group();
      group.add(planetGroup);

      let sunMat: THREE.ShaderMaterial | undefined;
      let planetMat: THREE.ShaderMaterial | undefined;
      let warPoints: THREE.Points | undefined;
      let warMat: THREE.ShaderMaterial | undefined;
      let bhUpdate: ((t: number) => void) | undefined;
      let cloudMesh: THREE.Mesh | undefined;
      let orbitRing: THREE.Object3D | undefined;
      const satellites: Array<{ mesh: THREE.Object3D; orbit: number; speed: number; phase: number; yOffset: number; tilt: number }> = [];
      const beaconLights: Array<{ mat: THREE.MeshBasicMaterial; phase: number; baseOpacity: number }> = [];

      if (s.isWormhole) {
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 0.92, 24, 24),
          new THREE.MeshBasicMaterial({ color: 0x090414 })
        );
        planetGroup.add(core);
        const outerSwirl = new THREE.Mesh(
          new THREE.TorusGeometry(radius * 2.15, radius * 0.38, 12, 48),
          new THREE.MeshBasicMaterial({
            color: 0xa855f7,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        outerSwirl.rotation.x = Math.PI * 0.42;
        planetGroup.add(outerSwirl);
        const innerSwirl = new THREE.Mesh(
          new THREE.TorusGeometry(radius * 1.48, radius * 0.18, 10, 40),
          new THREE.MeshBasicMaterial({
            color: 0xd8b4fe,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        innerSwirl.rotation.x = -Math.PI * 0.32;
        planetGroup.add(innerSwirl);
        const riftHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0x9333ea,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        riftHalo.scale.setScalar(radius * 6.8);
        planetGroup.add(riftHalo);
        const riftLight = new THREE.PointLight(0xa855f7, 14, 70, 1.3);
        planetGroup.add(riftLight);
        bhUpdate = (t: number) => {
          outerSwirl.rotation.z = t * 0.75;
          outerSwirl.rotation.y = t * 0.25;
          innerSwirl.rotation.z = -t * 1.45;
          innerSwirl.rotation.x = -Math.PI * 0.32 + Math.sin(t * 0.8) * 0.22;
          const p = 1 + Math.sin(t * 2.2) * 0.08;
          riftHalo.scale.setScalar(radius * 6.8 * p);
        };
      } else if (archetype === 'black_hole') {
        const bh = createBlackHoleGroup(radius * 0.85);
        planetGroup.add(bh.group);
        bhUpdate = bh.update;
      } else if (archetype === 'star') {
        sunMat = createSunShaderMaterial(0xfff1b8, 0xff8022, 1.38);
        const sun = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 32), sunMat);
        planetGroup.add(sun);
        const corona = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xffb347,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        corona.scale.setScalar(radius * 3.8);
        planetGroup.add(corona);
        const light = new THREE.PointLight(0xffcb80, 12, 42, 1.5);
        planetGroup.add(light);
      } else {
        const tex = generatePlanetTextureSet(archetype, s.planetHue, 1000 + idx * 173, hasRing, anisotropy);
        const atmoHex =
          archetype === 'fortified_world'
            ? 0xe87b48
            : archetype === 'verdant_world'
            ? 0x34d399
            : archetype === 'industrial_world'
            ? 0x3ba8dc
            : archetype === 'broken_planet'
            ? 0x9b5de5
            : new THREE.Color().setHSL(s.planetHue / 360, 0.55, 0.56).getHex();
        const dawnHex =
          archetype === 'fortified_world'
            ? 0xff8a3d
            : archetype === 'broken_planet'
            ? 0xc084fc
            : archetype === 'ice_world'
            ? 0xbae6fd
            : 0xffc682;
        const specStrength =
          archetype === 'ice_world'
            ? 0.72
            : archetype === 'industrial_world' || archetype === 'verdant_world'
            ? 0.52
            : archetype === 'fortified_world'
            ? 0.34
            : archetype === 'gas_giant'
            ? 0.08
            : 0.16;
        // Aim each planet's sunlit terminator toward the central Erebus star with slight elevation
        const sunDir = new THREE.Vector3(-pos.x, 38 - pos.y, -pos.z);
        if (sunDir.lengthSq() < 1) sunDir.set(0.84, 0.3, -0.36);
        sunDir.normalize();

        planetMat = new THREE.ShaderMaterial({
          uniforms: {
            uAlbedo: { value: tex.colorMap },
            uHeight: { value: tex.bumpMap },
            uEmissive: { value: tex.emissiveMap ?? this.blackEmissiveTex },
            uSunDir: { value: sunDir },
            uAtmoCol: { value: new THREE.Color(atmoHex) },
            uDawnCol: { value: new THREE.Color(dawnHex) },
            uSpecStrength: { value: specStrength },
            uEmissiveBoost: { value: archetype === 'broken_planet' ? 1.85 : tex.emissiveMap ? 1.45 : 0.0 },
            uIntelTint: { value: 1.0 },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            varying vec3 vWorldPos;
            void main() {
              vUv = uv;
              vWorldNormal = normalize(mat3(modelMatrix) * normal);
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform sampler2D uAlbedo;
            uniform sampler2D uHeight;
            uniform sampler2D uEmissive;
            uniform vec3 uSunDir;
            uniform vec3 uAtmoCol;
            uniform vec3 uDawnCol;
            uniform float uSpecStrength;
            uniform float uEmissiveBoost;
            uniform float uIntelTint;
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            varying vec3 vWorldPos;

            void main() {
              vec3 N = normalize(vWorldNormal);
              vec3 V = normalize(cameraPosition - vWorldPos);
              vec3 L = normalize(uSunDir);

              // Tangent-space bump relief from procedural heightmap
              float hC = texture2D(uHeight, vUv).r;
              float hR = texture2D(uHeight, vUv + vec2(1.0 / 256.0, 0.0)).r;
              float hU = texture2D(uHeight, vUv + vec2(0.0, 1.0 / 128.0)).r;
              vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4, 0.0, 0.0));
              vec3 B = normalize(cross(N, T));
              vec3 Nb = normalize(N - (T * (hR - hC) + B * (hU - hC)) * 2.2);

              float ndlGeom = dot(N, L);
              float ndlBump = dot(Nb, L);
              float dayFactor = smoothstep(-0.12, 0.22, ndlGeom);
              float dawnBand = exp(-pow((ndlGeom + 0.01) / 0.085, 2.0));

              vec3 albedo = texture2D(uAlbedo, vUv).rgb;
              vec3 emissive = texture2D(uEmissive, vUv).rgb * uEmissiveBoost;

              // Slightly lifted ambient so explored worlds remain legible across the whole galactic disc
              vec3 litColor = albedo * (0.28 + 1.48 * max(0.0, ndlBump));
              vec3 dawnTint = uDawnCol * dawnBand * 0.24;

              vec3 H = normalize(L + V);
              float specMask = 1.0 - smoothstep(0.32, 0.72, hC);
              float spec = pow(max(0.0, dot(Nb, H)), 34.0) * specMask * uSpecStrength * max(0.0, ndlGeom + 0.1);
              vec3 specCol = vec3(1.0, 0.94, 0.84) * spec;

              float nightMask = smoothstep(0.10, -0.22, ndlGeom);
              vec3 nightCol = albedo * vec3(0.11, 0.15, 0.22) + emissive * (0.48 + 1.25 * nightMask);

              float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
              vec3 atmoRim = mix(uAtmoCol, uDawnCol, dawnBand * 0.52) * fresnel * (0.18 + 0.95 * dayFactor);

              vec3 finalCol = (mix(nightCol, litColor + specCol, dayFactor) + dawnTint + atmoRim) * uIntelTint;
              gl_FragColor = vec4(finalCol, 1.0);
            }
          `,
        });
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), planetMat);
        planetGroup.add(sphere);

        // Realistic orbital war-flash particles attached to the spinning planet surface
        warMat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uIntensity: { value: 0 },
            uSunDir: { value: sunDir.clone() },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `
            attribute vec3 aSeed;
            attribute float aKind;
            uniform float uTime;
            uniform vec3 uSunDir;
            varying float vFlash;
            varying float vTemp;
            varying float vFacing;
            varying float vNightBoost;
            void main() {
              float cycle = fract(uTime * aSeed.x + aSeed.y);
              float flash = 0.0;
              float temp = 0.0;
              if (aKind < 0.5) {
                float rise = smoothstep(0.0, 0.018, cycle);
                float decay = exp(-cycle * 8.5);
                flash = rise * decay * step(cycle, 0.34);
                temp = clamp(exp(-cycle * 6.8), 0.0, 1.0);
              } else if (aKind < 1.5) {
                float b1 = smoothstep(0.0, 0.018, cycle) * exp(-cycle * 7.2) * step(cycle, 0.36);
                float c2 = max(0.0, cycle - 0.085);
                float b2 = smoothstep(0.0, 0.018, c2) * exp(-c2 * 8.2) * step(0.085, cycle) * step(cycle, 0.42) * 0.82;
                flash = max(b1, b2);
                temp = clamp(max(exp(-cycle * 5.8), exp(-c2 * 6.5) * 0.90 * step(0.085, cycle)), 0.0, 1.0);
              } else {
                float rise = smoothstep(0.0, 0.03, cycle);
                float decay = exp(-cycle * 4.4);
                flash = rise * decay * step(cycle, 0.50) * 0.88;
                temp = clamp(exp(-cycle * 3.8), 0.0, 1.0);
              }
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vec3 N = normalize(mat3(modelMatrix) * position);
              vec3 V = normalize(cameraPosition - wp.xyz);
              vFacing = smoothstep(-0.04, 0.20, dot(N, V));
              float dayFactor = smoothstep(-0.14, 0.30, dot(N, normalize(uSunDir)));
              vNightBoost = mix(1.42, 0.78, dayFactor);
              vFlash = flash;
              vTemp = temp;
              vec4 mv = viewMatrix * wp;
              gl_Position = projectionMatrix * mv;
              gl_PointSize = clamp(aSeed.z * (0.82 + flash * 1.45) * (95.0 / max(10.0, -mv.z)), 1.8, 18.0);
            }
          `,
          fragmentShader: `
            uniform float uIntensity;
            varying float vFlash;
            varying float vTemp;
            varying float vFacing;
            varying float vNightBoost;
            void main() {
              float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
              if (d > 1.0 || vFlash < 0.01 || vFacing < 0.01) discard;
              float core = exp(-d * d * 9.5);
              float bloom = exp(-d * d * 2.8);
              float scatter = pow(max(0.0, 1.0 - d), 2.2);
              vec3 emberCol = vec3(0.88, 0.16, 0.02);
              vec3 amberCol = vec3(1.0, 0.56, 0.12);
              vec3 hotCol = vec3(1.0, 0.96, 0.82);
              float localTemp = clamp(vTemp * (0.48 + 0.82 * core), 0.0, 1.0);
              vec3 col = mix(emberCol, amberCol, smoothstep(0.08, 0.48, localTemp));
              col = mix(col, hotCol, smoothstep(0.56, 0.94, localTemp));
              float intensity = (core * 1.40 + bloom * 0.60 + scatter * 0.28) * vFlash * vFacing * vNightBoost * uIntensity;
              gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
            }
          `,
        });
        warPoints = new THREE.Points(this.warFlashGeo!, warMat);
        warPoints.scale.setScalar(radius);
        warPoints.visible = false;
        sphere.add(warPoints);

        if (tex.cloudMap) {
          cloudMesh = new THREE.Mesh(
            new THREE.SphereGeometry(radius * 1.025, 28, 20),
            new THREE.MeshStandardMaterial({
              map: tex.cloudMap,
              transparent: true,
              opacity: 0.56,
              roughness: 0.92,
              metalness: 0.0,
              depthWrite: false,
            })
          );
          planetGroup.add(cloudMesh);
        }

        // Subtle cyclonic storm eye overlay on gas giants (from 3d-planet.html)
        if (hasStorm) {
          const stormSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: getStormEyeTexture(),
              transparent: true,
              opacity: 0.72,
              depthWrite: false,
            })
          );
          stormSprite.position.set(radius * 0.62, -radius * 0.22, radius * 0.82);
          stormSprite.scale.set(radius * 0.92, radius * 0.45, 1);
          planetGroup.add(stormSprite);
        }

        // Atmosphere Fresnel rim glow (softened to eliminate washout)
        const atmoColor =
          archetype === 'fortified_world'
            ? 0xe87b48
            : archetype === 'verdant_world'
            ? 0x34d399
            : archetype === 'industrial_world'
            ? 0x3ba8dc
            : archetype === 'broken_planet'
            ? 0x9b5de5
            : new THREE.Color().setHSL(s.planetHue / 360, 0.55, 0.54).getHex();
        planetGroup.add(createAtmosphereMesh(radius, atmoColor, 0.44, 3.6));

        // Unique landmarks per faction capital
        if (archetype === 'verdant_world') {
          const fedRing = new THREE.Group();
          const r1 = new THREE.Mesh(
            new THREE.TorusGeometry(radius * 1.52, 0.16, 8, 44),
            new THREE.MeshStandardMaterial({ color: 0x1e3a2f, metalness: 0.6, roughness: 0.34 })
          );
          r1.rotation.x = Math.PI / 2;
          fedRing.add(r1);
          const r2 = new THREE.Mesh(
            new THREE.TorusGeometry(radius * 1.38, 0.06, 6, 44),
            new THREE.MeshBasicMaterial({ color: 0x34d399 })
          );
          r2.rotation.x = Math.PI / 2;
          fedRing.add(r2);
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            const pod = new THREE.Mesh(
              new THREE.BoxGeometry(0.85, 0.32, 0.44),
              new THREE.MeshStandardMaterial({ color: 0x166534, metalness: 0.55, roughness: 0.38 })
            );
            pod.position.set(Math.cos(a) * radius * 1.52, 0, Math.sin(a) * radius * 1.52);
            pod.rotation.y = -a;
            fedRing.add(pod);
          }
          planetGroup.add(fedRing);
          orbitRing = fedRing;
        } else if (archetype === 'fortified_world') {
          // Aurelia Citadel armored planetary ring + bastion spires
          const bastionRing = new THREE.Group();
          const torus = new THREE.Mesh(
            new THREE.TorusGeometry(radius * 1.48, 0.19, 8, 40),
            new THREE.MeshStandardMaterial({ color: 0x647080, metalness: 0.78, roughness: 0.35 })
          );
          torus.rotation.x = Math.PI / 2;
          bastionRing.add(torus);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const node = new THREE.Mesh(
              new THREE.BoxGeometry(0.55, 0.35, 0.55),
              new THREE.MeshStandardMaterial({ color: 0x992522, metalness: 0.6, roughness: 0.4 })
            );
            node.position.set(Math.cos(a) * radius * 1.48, 0, Math.sin(a) * radius * 1.48);
            bastionRing.add(node);
          }
          planetGroup.add(bastionRing);
          orbitRing = bastionRing;
        } else if (archetype === 'industrial_world') {
          // Jungseol Anchor clean rotating orbital shipyard ring
          const yardRing = new THREE.Group();
          const r1 = new THREE.Mesh(
            new THREE.TorusGeometry(radius * 1.54, 0.16, 8, 44),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.32 })
          );
          r1.rotation.x = Math.PI / 2;
          yardRing.add(r1);
          const r2 = new THREE.Mesh(
            new THREE.TorusGeometry(radius * 1.4, 0.06, 6, 44),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
          );
          r2.rotation.x = Math.PI / 2;
          yardRing.add(r2);
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            const bay = new THREE.Mesh(
              new THREE.BoxGeometry(0.95, 0.34, 0.42),
              new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.36 })
            );
            bay.position.set(Math.cos(a) * radius * 1.54, 0, Math.sin(a) * radius * 1.54);
            bay.rotation.y = -a;
            yardRing.add(bay);
          }
          planetGroup.add(yardRing);
          orbitRing = yardRing;
        } else if (archetype === 'broken_planet') {
          // Shattered orbiting debris shards around Obsidian Maw
          const shards = createInstancedAsteroidBelt(46, radius * 1.65, 1.35, 1.1, 0x3a2d4a, 0.18, 0.48, 4242);
          planetGroup.add(shards);
          orbitRing = shards;
        } else if (archetype === 'asteroid_belt') {
          // Dense Kestrel Belt asteroid ring
          const belt = createInstancedAsteroidBelt(115, radius * 2.35, 2.2, 0.9, 0x8f7a65, 0.14, 0.44, 1777);
          planetGroup.add(belt);
          orbitRing = belt;
        }

        // Planetary ice/dust dual-band rings for Gas Giants & Ice Giants (Gautalus inspired)
        if (hasRing && tex.ringMap) {
          const innerR = radius * 1.32;
          const outerR = dualRing ? radius * 2.18 : radius * 1.98;
          const rGeo = new THREE.RingGeometry(innerR, outerR, 72);
          const posAttr = rGeo.attributes.position;
          const uvAttr = rGeo.attributes.uv;
          for (let i = 0; i < posAttr.count; i++) {
            const x = posAttr.getX(i);
            const y = posAttr.getY(i);
            const r = Math.hypot(x, y);
            uvAttr.setXY(i, (r - innerR) / (outerR - innerR), 0.5);
          }
          const ring = new THREE.Mesh(
            rGeo,
            new THREE.MeshBasicMaterial({
              map: tex.ringMap,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.68,
              depthWrite: false,
            })
          );
          ring.rotation.x = Math.PI * 0.43;
          ring.rotation.y = 0.24;
          planetGroup.add(ring);

          if (dualRing) {
            const outerInnerR = radius * 2.3;
            const outerOuterR = radius * 2.66;
            const outerGeo = new THREE.RingGeometry(outerInnerR, outerOuterR, 72);
            const oPos = outerGeo.attributes.position;
            const oUv = outerGeo.attributes.uv;
            for (let i = 0; i < oPos.count; i++) {
              const r = Math.hypot(oPos.getX(i), oPos.getY(i));
              oUv.setXY(i, (r - outerInnerR) / (outerOuterR - outerInnerR), 0.5);
            }
            const outerBand = new THREE.Mesh(
              outerGeo,
              new THREE.MeshBasicMaterial({
                map: tex.ringMap,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.34,
                depthWrite: false,
              })
            );
            outerBand.rotation.x = Math.PI * 0.43;
            outerBand.rotation.y = 0.24;
            planetGroup.add(outerBand);
          }
        }
        // Livelier planets: orbiting orbital traffic/satellites & blinking surface/orbital beacon lights
        const satCount = archetype === 'fortified_world' || archetype === 'industrial_world' || archetype === 'verdant_world' ? 4 : 2;
        const satBeaconColor =
          archetype === 'fortified_world'
            ? 0xf59e0b
            : archetype === 'verdant_world'
            ? 0x34d399
            : archetype === 'industrial_world'
            ? 0x38bdf8
            : archetype === 'broken_planet'
            ? 0xc084fc
            : 0xe2e8f0;
        for (let si = 0; si < satCount; si++) {
          const satPivot = new THREE.Group();
          const satBody = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.11 + (si % 2) * 0.04, 0),
            new THREE.MeshBasicMaterial({ color: 0xcbd5e1 })
          );
          satPivot.add(satBody);
          const bMat = new THREE.MeshBasicMaterial({
            color: satBeaconColor,
            transparent: true,
            opacity: 0.85,
          });
          const bTip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), bMat);
          bTip.position.y = 0.16;
          satPivot.add(bTip);
          group.add(satPivot);
          satellites.push({
            mesh: satPivot,
            orbit: radius * (1.28 + si * 0.22),
            speed: (si % 2 === 0 ? 1 : -1) * (0.45 + si * 0.16),
            phase: idx * 1.1 + (si / satCount) * Math.PI * 2,
            yOffset: ((si % 2 === 0 ? 1 : -1) * 0.35 + (si - 1) * 0.12) * radius * 0.35,
            tilt: (si % 2 === 0 ? 0.18 : -0.22),
          });
          beaconLights.push({ mat: bMat, phase: idx * 0.7 + si * 1.9, baseOpacity: 0.85 });
        }
        // Equatorial orbital shimmer beacons anchored to the planet rotation frame
        const eqBeacons = archetype === 'fortified_world' || archetype === 'industrial_world' || archetype === 'verdant_world' ? 6 : 3;
        for (let bi = 0; bi < eqBeacons; bi++) {
          const ang = (bi / eqBeacons) * Math.PI * 2 + idx * 0.5;
          const lat = ((bi % 3) - 1) * 0.28;
          const mat = new THREE.MeshBasicMaterial({
            color: satBeaconColor,
            transparent: true,
            opacity: 0.65,
          });
          const pip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), mat);
          const rr = radius * 1.035;
          pip.position.set(
            Math.cos(ang) * Math.cos(lat) * rr,
            Math.sin(lat) * rr,
            Math.sin(ang) * Math.cos(lat) * rr
          );
          planetGroup.add(pip);
          beaconLights.push({ mat, phase: idx * 1.3 + bi * 1.1, baseOpacity: 0.7 });
        }
      }

      // Capturable bound moons from shared data/moons.ts with owner ring & clickable hitbox
      const moons: MoonVisualRef[] = [];
      const moonDefs = getMoonsForSector(s.id);
      moonDefs.forEach((ms, mIdx) => {
        const pivot = new THREE.Group();
        pivot.rotation.set(ms.tiltX, 0, ms.tiltZ);
        if (ms.showOrbitLine) {
          const orbitGuide = new THREE.Mesh(
            new THREE.RingGeometry(ms.orbit - 0.05, ms.orbit + 0.05, 64),
            new THREE.MeshBasicMaterial({
              color: 0x64748b,
              transparent: true,
              opacity: 0.22,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          orbitGuide.rotation.x = Math.PI / 2;
          pivot.add(orbitGuide);
        }
        const mTex = generateMoonTextureSet(ms.style, ms.color, 3000 + idx * 137 + mIdx * 41);
        const moonMesh = new THREE.Mesh(
          new THREE.SphereGeometry(ms.radius, 18, 14),
          new THREE.MeshStandardMaterial({
            map: mTex.colorMap,
            bumpMap: mTex.bumpMap,
            bumpScale: 0.16,
            roughness: 0.94,
            metalness: 0.0,
          })
        );
        moonMesh.position.set(Math.cos(ms.phase) * ms.orbit, 0, Math.sin(ms.phase) * ms.orbit);

        // Ownership status ring hugging each moon
        const ownerRingMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(MOON_TYPE_META[ms.type].accent),
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
        const ownerRing = new THREE.Mesh(
          new THREE.RingGeometry(ms.radius * 1.45, ms.radius * 1.85, 24),
          ownerRingMat
        );
        ownerRing.rotation.x = -Math.PI / 2;
        moonMesh.add(ownerRing);

        // Generous clickable moon sphere
        const hitMesh = new THREE.Mesh(
          new THREE.SphereGeometry(ms.radius * 2.4, 10, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.userData.moonId = ms.id;
        hitMesh.userData.parentSectorId = s.id;
        moonMesh.add(hitMesh);
        this.moonPickables.push(hitMesh);

        pivot.add(moonMesh);
        group.add(pivot);
        moons.push({
          moonId: ms.id,
          parentSectorId: s.id,
          pivot,
          mesh: moonMesh,
          ownerRing,
          ownerRingMat,
          hitMesh,
          orbit: ms.orbit,
          speed: ms.speed,
          phase: ms.phase,
        });
      });

      // Faint vertical anchor pin connecting sector height to galactic grid
      const stemH = Math.max(0.5, pos.y + 8.5);
      const stemGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -radius * 1.1, 0),
        new THREE.Vector3(0, -stemH, 0),
      ]);
      const stem = new THREE.Line(
        stemGeo,
        new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.35 })
      );
      group.add(stem);

      // Ownership overlay around planet: bold faction-colored territory ring, translucent radial disc, and soft glow halo
      const ringRadius = Math.max(4.6, radius * 1.9);
      const ownerRingMat = new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ownerRing = new THREE.Mesh(
        new THREE.RingGeometry(ringRadius * 0.88, ringRadius * 1.12, 56),
        ownerRingMat
      );
      ownerRing.rotation.x = -Math.PI / 2;
      ownerRing.position.y = -0.15;
      group.add(ownerRing);

      // Soft translucent radial territory disc clearly visible from full galaxy zoom
      const ownerDiscMat = new THREE.MeshBasicMaterial({
        map: fogTex,
        color: 0x64748b,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      // Soft, wide radial territory aura clearly marking owned planets without pulsing distraction
      const ownerDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(ringRadius * 19.5, ringRadius * 19.5),
        ownerDiscMat
      );
      ownerDisc.rotation.x = -Math.PI / 2;
      ownerDisc.position.y = -0.35;
      ownerDisc.visible = false;
      group.add(ownerDisc);

      // Wide atmospheric faction glow halo replacing expanding sensor pulses
      const ownerHaloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x64748b,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ownerHalo = new THREE.Sprite(ownerHaloMat);
      ownerHalo.scale.setScalar(radius * 20.5);
      ownerHalo.visible = false;
      group.add(ownerHalo);

      // Selection halo ring
      const selectRing = new THREE.Mesh(
        new THREE.RingGeometry(ringRadius + 0.42, ringRadius + 0.68, 48),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      );
      selectRing.rotation.x = -Math.PI / 2;
      selectRing.visible = false;
      group.add(selectRing);

      // Moveable target highlight ring
      const moveRing = new THREE.Mesh(
        new THREE.RingGeometry(ringRadius + 0.2, ringRadius + 0.42, 48),
        new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      moveRing.rotation.x = -Math.PI / 2;
      moveRing.visible = false;
      group.add(moveRing);

      // Capture progress arc
      const captureArc = new THREE.Mesh(
        new THREE.RingGeometry(ringRadius + 0.08, ringRadius + 0.28, 32, 1, 0, Math.PI * 0.5),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
      );
      captureArc.rotation.x = -Math.PI / 2;
      captureArc.visible = false;
      group.add(captureArc);

      // Detailed layered dynamic fog-of-war shroud (dense for unexplored, translucent veil for shrouded)
      const fogGroup = new THREE.Group();
      const fogSprites: THREE.Sprite[] = [];
      for (let f = 0; f < 4; f++) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: fogTex,
            color: f % 2 === 0 ? 0x101a2e : 0x1b2b46,
            transparent: true,
            opacity: 0.56,
            depthWrite: false,
          })
        );
        const angle = (f / 4) * Math.PI * 2;
        sp.position.set(
          Math.cos(angle) * (f === 0 ? 0 : 1.75),
          (f % 2 === 0 ? 0.85 : -0.45),
          Math.sin(angle) * (f === 0 ? 0 : 1.35)
        );
        sp.scale.setScalar(radius * (f === 0 ? 4.8 : 3.6));
        fogGroup.add(sp);
        fogSprites.push(sp);
      }
      fogGroup.visible = false;
      group.add(fogGroup);

      // Subtle tactical veil ring marking shrouded (out-of-sensor) sectors
      const shroudRingMat = new THREE.MeshBasicMaterial({
        color: 0x3b5878,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shroudRing = new THREE.Mesh(
        new THREE.RingGeometry(ringRadius * 1.15, ringRadius * 1.62, 48),
        shroudRingMat
      );
      shroudRing.rotation.x = -Math.PI / 2;
      shroudRing.position.y = -0.35;
      shroudRing.visible = false;
      group.add(shroudRing);

      // Animated expanding sensor sweep ring for Home Bases, Sensor Arrays, Listening Posts & scouts
      const sensorPulseMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const sensorPulseRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.08, 56), sensorPulseMat);
      sensorPulseRing.rotation.x = -Math.PI / 2;
      sensorPulseRing.position.y = -0.6;
      sensorPulseRing.visible = false;
      group.add(sensorPulseRing);

      // Orbiting structures group (populated dynamically from campaign state)
      const structuresGroup = new THREE.Group();
      group.add(structuresGroup);

      // Invisible generous raycast sphere for effortless clicking
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(ringRadius * 1.05, 14, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.userData.sectorId = s.id;
      group.add(hitMesh);
      this.pickables.push(hitMesh);

      this.scene.add(group);
      this.nodes.set(s.id, {
        sector: s,
        group,
        hitMesh,
        planetGroup,
        ownerRing,
        ownerRingMat,
        ownerDisc,
        ownerDiscMat,
        ownerHalo,
        ownerHaloMat,
        selectRing,
        moveRing,
        captureArc,
        fogGroup,
        fogSprites,
        shroudRing,
        shroudRingMat,
        sensorPulseRing,
        sensorPulseMat,
        hasSensorSource: false,
        fogCurrentOpacity: 0,
        fogTargetOpacity: 0,
        structuresGroup,
        structureKey: '',
        orbitRing,
        cloudMesh,
        planetMat,
        warPoints,
        warMat,
        lastCapturePct: -1,
        sunMat,
        bhUpdate,
        satellites,
        beaconLights,
        moons,
        radius,
        position: pos,
        lastIntelState: null,
      });
    });
  }

  private getLaneCurve(fromId: string, toId: string): THREE.CatmullRomCurve3 {
    const key = fromId <= toId ? `${fromId}--${toId}` : `${toId}--${fromId}`;
    let curve = this.laneCurveMap.get(key);
    if (!curve) {
      const a = fromId <= toId ? fromId : toId;
      const b = fromId <= toId ? toId : fromId;
      const pts = getSunSafeLanePoints(a, b, 6.5).map((p) => new THREE.Vector3(p.x, p.y, p.z));
      curve = new THREE.CatmullRomCurve3(pts);
      this.laneCurveMap.set(key, curve);
    }
    return curve;
  }

  private initWarpParticles(): void {
    for (let i = 0; i < MAX_WARP_PARTICLES; i++) {
      this.warpAgeArr[i] = 99;
      this.warpLifeArr[i] = 1;
      this.warpPosArr[i * 3 + 1] = -9999;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.warpPosArr, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.warpColArr, 3));
    const mat = new THREE.PointsMaterial({
      size: 6.5,
      map: getSoftCircleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.warpPoints = new THREE.Points(geo, mat);
    this.warpPoints.frustumCulled = false;
    this.scene.add(this.warpPoints);
  }

  private spawnWarpParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    life: number
  ): void {
    const i = this.warpCursor;
    this.warpCursor = (this.warpCursor + 1) % MAX_WARP_PARTICLES;
    const i3 = i * 3;
    this.warpPosArr[i3] = x;
    this.warpPosArr[i3 + 1] = y;
    this.warpPosArr[i3 + 2] = z;
    this.warpVelArr[i3] = vx;
    this.warpVelArr[i3 + 1] = vy;
    this.warpVelArr[i3 + 2] = vz;
    this.warpBaseCol[i3] = r;
    this.warpBaseCol[i3 + 1] = g;
    this.warpBaseCol[i3 + 2] = b;
    this.warpColArr[i3] = r;
    this.warpColArr[i3 + 1] = g;
    this.warpColArr[i3 + 2] = b;
    this.warpAgeArr[i] = 0;
    this.warpLifeArr[i] = life;
  }

  public triggerArrivalShockwave(sectorId: string, faction: FactionId): void {
    const node = this.nodes.get(sectorId);
    if (!node) return;
    const colHex =
      faction === 'thanaric' ? 0xfbbf24 : faction === 'xyntaria' ? 0x34d399 : faction === 'dronos' ? 0xff7a1a : faction === 'kurax' ? 0xa855f7 : 0x38bdf8;
    const ringMat = new THREE.MeshBasicMaterial({
      color: colHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.shockwaveGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(node.position.x, node.position.y + 0.8, node.position.z);
    ring.scale.setScalar(node.radius * 0.9);
    this.scene.add(ring);

    const flashMat = new THREE.SpriteMaterial({
      map: getRadialGlowTexture(),
      color: colHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flash = new THREE.Sprite(flashMat);
    flash.position.set(node.position.x, node.position.y + 1.2, node.position.z);
    flash.scale.setScalar(node.radius * 4.5);
    this.scene.add(flash);

    this.shockwaves.push({ ring, ringMat, flash, flashMat, age: 0, duration: 1.15 });
  }

  private buildHyperlanes(): void {
    const seen = new Set<string>();
    let laneIdx = 0;
    for (const s of GALAXY_SECTORS) {
      for (const nb of s.neighbors) {
        const key = s.id <= nb ? `${s.id}--${nb}` : `${nb}--${s.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const curve = this.getLaneCurve(s.id, nb);
        const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.34, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: 0x6485ad,
          transparent: true,
          opacity: 0.28,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        this.scene.add(tube);

        const pulses: THREE.Mesh[] = [];
        for (let p = 0; p < 2; p++) {
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(1.15, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 })
          );
          orb.visible = false;
          this.scene.add(orb);
          pulses.push(orb);
        }

        const blockadeRingMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const blockadeRing = new THREE.Mesh(
          new THREE.TorusGeometry(2.6, 0.24, 8, 28),
          blockadeRingMat
        );
        const midPt = curve.getPoint(0.5);
        const midTan = curve.getTangent(0.5).normalize();
        blockadeRing.position.copy(midPt);
        blockadeRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), midTan);
        blockadeRing.visible = false;
        this.scene.add(blockadeRing);

        this.lanes.push({
          a: s.id,
          b: nb,
          laneKey: key,
          curve,
          tube,
          tubeMat,
          pulses,
          blockadeRing,
          blockadeRingMat,
          phaseOffset: laneIdx * 0.17,
        });
        laneIdx++;
      }
    }
  }

  public setTargetingState(targetingFleetId: string | null, previewTargetSectorId: string | null): void {
    this.targetingFleetId = targetingFleetId;
    this.previewTargetSectorId = previewTargetSectorId;
    this.labelsDirty = true;
    this.syncCampaign(this.campaign);
    this.updatePreviewRoute();
  }

  public setShowSensorGrid(show: boolean): void {
    this.showSensorGrid = show;
    this.syncCampaign(this.campaign);
  }

  private updatePreviewRoute(): void {
    if (this.previewRouteMesh) {
      this.scene.remove(this.previewRouteMesh);
      this.previewRouteMesh.geometry.dispose();
      (this.previewRouteMesh.material as THREE.Material).dispose();
      this.previewRouteMesh = null;
    }
    if (!this.targetingFleetId || !this.previewTargetSectorId) return;
    const fleet = this.campaign.fleets.find((f) => f.id === this.targetingFleetId);
    if (!fleet) return;
    if (!SECTOR_BY_ID[fleet.sectorId] || !SECTOR_BY_ID[this.previewTargetSectorId]) return;
    const pts = getSunSafeLanePoints(fleet.sectorId, this.previewTargetSectorId, 11.5).map(
      (p) => new THREE.Vector3(p.x, p.y, p.z)
    );
    const curve = new THREE.CatmullRomCurve3(pts);
    const laneCheck = canMoveFleetAlongLane(this.campaign, fleet.faction, fleet.sectorId, this.previewTargetSectorId);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.9, 8, false),
      new THREE.MeshBasicMaterial({
        color: laneCheck.allowed ? 0x4ade80 : 0xef4444,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.previewRouteMesh = mesh;
    this.scene.add(mesh);
  }

  public syncCampaign(campaign: CampaignState): void {
    this.campaign = campaign;
    const pf = campaign.playerFaction;
    const selectedId =
      campaign.selectedSectorId ??
      (pf === 'thanaric'
        ? 'thanaric_prime'
        : pf === 'xyntaria'
          ? 'xyntaria_prime'
          : pf === 'dronos'
            ? 'dronos_prime'
            : pf === 'kurax'
              ? 'kurax_wormhole'
              : 'vanati_prime');
    const targetingFleet = this.targetingFleetId
      ? campaign.fleets.find((f) => f.id === this.targetingFleetId && f.faction === pf) ?? null
      : null;

    const intel = computeSectorVisibility(campaign, pf);
    this.cachedIntel = intel;

    const battleSectors = new Set<string>();
    for (const b of campaign.activeAiBattles ?? []) {
      if (b.kind !== 'deep_space') battleSectors.add(b.sectorId);
    }

    const showSecretWormhole = pf === 'kurax' || Boolean(campaign.sectors?.kurax_wormhole?.owner);
    for (const [id, rig] of this.nodes.entries()) {
      const st = campaign.sectors?.[id];
      if (!st) continue;
      if (rig.sector.hiddenUnlessDevMode && !showSecretWormhole) {
        rig.group.visible = false;
        continue;
      }
      rig.group.visible = true;
      const intelState = intel.visibility[id] ?? (st.exploredBy?.[pf] ? 'shrouded' : 'unexplored');
      const explored = intelState !== 'unexplored';
      const isLive = intelState === 'visible';
      const structures = Array.isArray(st.structures) ? st.structures : [];
      const isSelected = selectedId === id;
      const isNeighbor = Boolean(
        targetingFleet &&
          !targetingFleet.movingToSectorId &&
          SECTOR_BY_ID[targetingFleet.sectorId]?.neighbors.includes(id)
      );
      const laneAllowed = isNeighbor && targetingFleet
        ? canMoveFleetAlongLane(campaign, pf, targetingFleet.sectorId, id).allowed
        : false;

      rig.selectRing.visible = isSelected;
      rig.moveRing.visible = isNeighbor;
      (rig.moveRing.material as THREE.MeshBasicMaterial).color.setHex(laneAllowed ? 0x4ade80 : 0xef4444);

      rig.fogTargetOpacity = intelState === 'unexplored' ? 0.72 : intelState === 'shrouded' ? 0.30 : 0.0;
      rig.hasSensorSource = intel.sensorSources.has(id);
      // Expanding sensor pulse rings are intentionally disabled in favor of wide steady faction auras
      rig.sensorPulseRing.visible = false;
      rig.shroudRing.visible = intelState === 'shrouded' && this.showSensorGrid;
      rig.shroudRingMat.opacity = intelState === 'shrouded' ? 0.18 : 0;

      if (rig.lastIntelState !== intelState) {
        rig.lastIntelState = intelState;
        const tintHex = intelState === 'visible' ? 0xffffff : intelState === 'shrouded' ? 0x8294ab : 0x324055;
        const intelFloat = intelState === 'visible' ? 1.0 : intelState === 'shrouded' ? 0.56 : 0.24;
        if (rig.planetMat) {
          rig.planetMat.uniforms.uIntelTint.value = intelFloat;
        }
        rig.planetGroup.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh || !m.material) return;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat.isMeshStandardMaterial || (mat as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
            if (mat.color) mat.color.setHex(tintHex);
          }
        });
      }

      // Drive orbital war-flash particles strictly from active battles or captures
      if (rig.warPoints && rig.warMat) {
        const hasBattle = battleSectors.has(id);
        const hasCapture = isLive && st.captureProgress > 0;
        const intensity = hasBattle ? 1.38 : hasCapture ? 0.95 : 0;
        rig.warPoints.visible = intensity > 0 && explored;
        rig.warMat.uniforms.uIntensity.value = intensity;
      }

      if (!explored) {
        rig.ownerRingMat.color.setHex(0x475569);
        rig.ownerRingMat.opacity = 0.18;
        rig.ownerDisc.visible = false;
        rig.ownerHalo.visible = false;
      } else if (st.owner === 'thanaric') {
        // Wide steady crimson territory aura for Thanaric-owned worlds (stronger on sensor-source planets)
        const auraBoost = rig.hasSensorSource ? 1.2 : 1.0;
        rig.ownerRingMat.color.setHex(0xef4444);
        rig.ownerRingMat.opacity = isLive ? 0.92 : 0.48;
        rig.ownerDiscMat.color.setHex(0xdc2626);
        rig.ownerDiscMat.opacity = (isLive ? 0.24 : 0.11) * auraBoost;
        rig.ownerDisc.visible = true;
        rig.ownerHaloMat.color.setHex(0xef4444);
        rig.ownerHaloMat.opacity = (isLive ? 0.22 : 0.09) * auraBoost;
        rig.ownerHalo.visible = true;
      } else if (st.owner === 'xyntaria') {
        // Wide steady dark-green territory aura for Xyntaria-owned worlds
        const auraBoost = rig.hasSensorSource ? 1.2 : 1.0;
        rig.ownerRingMat.color.setHex(0x22c55e);
        rig.ownerRingMat.opacity = isLive ? 0.92 : 0.48;
        rig.ownerDiscMat.color.setHex(0x16a34a);
        rig.ownerDiscMat.opacity = (isLive ? 0.25 : 0.12) * auraBoost;
        rig.ownerDisc.visible = true;
        rig.ownerHaloMat.color.setHex(0x22c55e);
        rig.ownerHaloMat.opacity = (isLive ? 0.23 : 0.10) * auraBoost;
        rig.ownerHalo.visible = true;
      } else if (st.owner === 'dronos') {
        // Wide steady industrial-orange territory aura for Dronos-owned worlds
        const auraBoost = rig.hasSensorSource ? 1.2 : 1.0;
        rig.ownerRingMat.color.setHex(0xff7a1a);
        rig.ownerRingMat.opacity = isLive ? 0.94 : 0.50;
        rig.ownerDiscMat.color.setHex(0xea580c);
        rig.ownerDiscMat.opacity = (isLive ? 0.25 : 0.12) * auraBoost;
        rig.ownerDisc.visible = true;
        rig.ownerHaloMat.color.setHex(0xf97316);
        rig.ownerHaloMat.opacity = (isLive ? 0.23 : 0.10) * auraBoost;
        rig.ownerHalo.visible = true;
      } else if (st.owner === 'kurax') {
        // Wide steady violet-purple territory aura for Kurax-owned worlds
        const auraBoost = rig.hasSensorSource ? 1.2 : 1.0;
        rig.ownerRingMat.color.setHex(0xa855f7);
        rig.ownerRingMat.opacity = isLive ? 0.94 : 0.50;
        rig.ownerDiscMat.color.setHex(0x7e22ce);
        rig.ownerDiscMat.opacity = (isLive ? 0.26 : 0.12) * auraBoost;
        rig.ownerDisc.visible = true;
        rig.ownerHaloMat.color.setHex(0xc084fc);
        rig.ownerHaloMat.opacity = (isLive ? 0.24 : 0.11) * auraBoost;
        rig.ownerHalo.visible = true;
      } else if (st.owner === 'vanati') {
        // Wide steady blue territory aura for Vanati-owned worlds (stronger on sensor-source planets)
        const auraBoost = rig.hasSensorSource ? 1.2 : 1.0;
        rig.ownerRingMat.color.setHex(0x3b82f6);
        rig.ownerRingMat.opacity = isLive ? 0.92 : 0.48;
        rig.ownerDiscMat.color.setHex(0x2563eb);
        rig.ownerDiscMat.opacity = (isLive ? 0.25 : 0.12) * auraBoost;
        rig.ownerDisc.visible = true;
        rig.ownerHaloMat.color.setHex(0x3b82f6);
        rig.ownerHaloMat.opacity = (isLive ? 0.23 : 0.10) * auraBoost;
        rig.ownerHalo.visible = true;
      } else {
        // Neutral / uncaptured world: wide slate-gray aura to distinguish neutral worlds from owned & unexplored sectors
        rig.ownerRingMat.color.setHex(0x94a3b8);
        rig.ownerRingMat.opacity = isLive ? 0.78 : 0.42;
        rig.ownerDiscMat.color.setHex(0x64748b);
        rig.ownerDiscMat.opacity = isLive ? 0.22 : 0.11;
        rig.ownerDisc.visible = true;
        rig.ownerHaloMat.color.setHex(0x94a3b8);
        rig.ownerHaloMat.opacity = isLive ? 0.20 : 0.10;
        rig.ownerHalo.visible = true;
      }

      // Sync moon owner rings (red Thanaric, green Xyntaria, blue Vanati, orange Dronos)
      for (const mRef of rig.moons) {
        const ms = campaign.moons?.[mRef.moonId];
        if (!ms) continue;
        if (explored && ms.owner === 'thanaric') {
          mRef.ownerRingMat.color.setHex(0xef4444);
          mRef.ownerRingMat.opacity = isLive ? 0.90 : 0.42;
        } else if (explored && ms.owner === 'xyntaria') {
          mRef.ownerRingMat.color.setHex(0x22c55e);
          mRef.ownerRingMat.opacity = isLive ? 0.90 : 0.42;
        } else if (explored && ms.owner === 'dronos') {
          mRef.ownerRingMat.color.setHex(0xff7a1a);
          mRef.ownerRingMat.opacity = isLive ? 0.92 : 0.44;
        } else if (explored && ms.owner === 'kurax') {
          mRef.ownerRingMat.color.setHex(0xa855f7);
          mRef.ownerRingMat.opacity = isLive ? 0.92 : 0.44;
        } else if (explored && ms.owner === 'vanati') {
          mRef.ownerRingMat.color.setHex(0x3b82f6);
          mRef.ownerRingMat.opacity = isLive ? 0.90 : 0.42;
        } else {
          mRef.ownerRingMat.color.setHex(0x94a3b8);
          mRef.ownerRingMat.opacity = 0.35;
        }
      }

      const ringPct = Math.round(st.captureProgress);
      if (ringPct > 0 && isLive) {
        rig.captureArc.visible = true;
        if (rig.lastCapturePct !== ringPct) {
          rig.lastCapturePct = ringPct;
          const frac = Math.max(0.05, Math.min(1, ringPct / 100));
          rig.captureArc.geometry.dispose();
          const rr = Math.max(4.4, rig.radius * 1.85);
          rig.captureArc.geometry = new THREE.RingGeometry(rr + 0.08, rr + 0.28, 32, 1, 0, frac * Math.PI * 2);
        }
        const arcColor =
          st.capturingFaction === 'thanaric'
            ? 0xf59e0b
            : st.capturingFaction === 'xyntaria'
              ? 0x34d399
              : st.capturingFaction === 'dronos'
                ? 0xff7a1a
                : st.capturingFaction === 'kurax'
                  ? 0xa855f7
                  : 0x38bdf8;
        (rig.captureArc.material as THREE.MeshBasicMaterial).color.setHex(arcColor);
      } else {
        rig.captureArc.visible = false;
        rig.lastCapturePct = -1;
      }

      const structKey = explored ? structures.join(',') + (st.hasBase ? '|B' : '') : '';
      if (structKey !== rig.structureKey) {
        rig.structureKey = structKey;
        while (rig.structuresGroup.children.length > 0) {
          const ch = rig.structuresGroup.children[0];
          rig.structuresGroup.remove(ch);
          disposeObject3D(ch);
        }
        if (explored) {
          const items: string[] = [...structures];
          if (st.hasBase) items.unshift('home_base');
          items.forEach((kind, idx) => {
            const ang = (idx / Math.max(1, items.length)) * Math.PI * 2 + 0.4;
            const dist = rig.radius * 1.72 + (kind === 'home_base' ? 0.2 : 0);
            const m = this.createMiniStructureMesh(kind, st.owner);
            m.position.set(Math.cos(ang) * dist, 1.35 + (idx % 2) * 0.45, Math.sin(ang) * dist);
            rig.structuresGroup.add(m);
          });
        }
      }
    }

    const blockadedLanes = getBlockadedLanes(campaign);
    for (const lane of this.lanes) {
      const hiddenLane =
        (SECTOR_BY_ID[lane.a]?.hiddenUnlessDevMode || SECTOR_BY_ID[lane.b]?.hiddenUnlessDevMode) &&
        !showSecretWormhole;
      lane.tube.visible = !hiddenLane;
      if (hiddenLane) {
        lane.blockadeRing.visible = false;
        for (const orb of lane.pulses) orb.visible = false;
        continue;
      }
      const reachable = Boolean(
        targetingFleet &&
          !targetingFleet.movingToSectorId &&
          (targetingFleet.sectorId === lane.a || targetingFleet.sectorId === lane.b)
      );
      let laneAllowed = false;
      if (reachable && targetingFleet) {
        const destId = targetingFleet.sectorId === lane.a ? lane.b : lane.a;
        laneAllowed = canMoveFleetAlongLane(campaign, pf, targetingFleet.sectorId, destId).allowed;
      }
      const visA = intel.visibility[lane.a] === 'visible';
      const visB = intel.visibility[lane.b] === 'visible';
      const expA = intel.visibility[lane.a] !== 'unexplored';
      const expB = intel.visibility[lane.b] !== 'unexplored';
      const blockadingFaction = blockadedLanes.get(lane.laneKey) ?? null;
      const showBlockade = Boolean(blockadingFaction && (visA || visB || expA || expB || blockadingFaction === pf));

      if (reachable) {
        lane.tubeMat.color.setHex(laneAllowed ? 0x4ade80 : 0xef4444);
        lane.tubeMat.opacity = 0.82;
      } else if (showBlockade && blockadingFaction) {
        lane.tubeMat.color.setHex(blockadingFaction === pf ? 0xf59e0b : 0xef4444);
        lane.tubeMat.opacity = visA || visB ? 0.64 : 0.38;
      } else if (visA && visB) {
        lane.tubeMat.color.setHex(
          pf === 'thanaric' ? 0x9aaec9 : pf === 'xyntaria' ? 0x4eab82 : pf === 'dronos' ? 0xea580c : pf === 'kurax' ? 0xa855f7 : 0x6ea8dc
        );
        lane.tubeMat.opacity = 0.36;
      } else if (visA || visB) {
        lane.tubeMat.color.setHex(0x6485ad);
        lane.tubeMat.opacity = 0.20;
      } else {
        lane.tubeMat.color.setHex(0x2d4059);
        lane.tubeMat.opacity = 0.085;
      }
      lane.blockadeRing.visible = showBlockade;
      if (showBlockade && blockadingFaction) {
        lane.blockadeRingMat.color.setHex(blockadingFaction === pf ? 0xfbbf24 : 0xf87171);
      }
      for (const orb of lane.pulses) orb.visible = reachable && laneAllowed;
    }

    // Sync live Sector Trade Convoys (visible to player if owned or either endpoint is spotted)
    const activeConvoyIds = new Set<string>();
    for (const c of campaign.tradeConvoys ?? []) {
      const visA = intel.visibility[c.fromSectorId] === 'visible';
      const visB = intel.visibility[c.toSectorId] === 'visible';
      if (c.faction !== pf && !visA && !visB) continue;
      activeConvoyIds.add(c.id);
      let marker = this.convoyMarkers.get(c.id);
      if (!marker || marker.faction !== c.faction) {
        if (marker) {
          this.convoyGroup.remove(marker.group);
          disposeObject3D(marker.group);
        }
        const g = new THREE.Group();
        const hullHex =
          c.faction === 'thanaric' ? 0xfbbf24 : c.faction === 'xyntaria' ? 0x34d399 : c.faction === 'dronos' ? 0xff7a1a : c.faction === 'kurax' ? 0xa855f7 : 0x38bdf8;
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.48, 1.85),
          new THREE.MeshBasicMaterial({ color: hullHex })
        );
        const nose = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 0.72, 6),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        nose.rotation.x = Math.PI / 2;
        nose.position.z = 1.2;
        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getRadialGlowTexture(),
            color: hullHex,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glow.scale.setScalar(3.6);
        glow.position.z = -1.0;
        g.add(body, nose, glow);
        this.convoyGroup.add(g);
        marker = { group: g, faction: c.faction };
        this.convoyMarkers.set(c.id, marker);
      }
    }
    for (const [cid, m] of this.convoyMarkers.entries()) {
      if (!activeConvoyIds.has(cid)) {
        this.convoyGroup.remove(m.group);
        disposeObject3D(m.group);
        this.convoyMarkers.delete(cid);
      }
    }

    // Sync clickable 3D fleet clusters — STRICT dynamic fog-of-war conceals unspotted enemy fleets & movements!
    const activeIds = new Set<string>();
    this.fleetPickables = [];
    for (const f of campaign.fleets) {
      if (f.ships.length === 0) continue;
      if (!isEnemyFleetVisible(f, pf, intel)) {
        this.fleetPrevDest.set(f.id, f.movingToSectorId ?? null);
        continue;
      }

      const prevDest = this.fleetPrevDest.get(f.id) ?? null;
      if (prevDest && !f.movingToSectorId && f.sectorId === prevDest) {
        this.triggerArrivalShockwave(f.sectorId, f.faction);
      }
      this.fleetPrevDest.set(f.id, f.movingToSectorId ?? null);

      activeIds.add(f.id);
      let rig = this.fleetMarkers.get(f.id);
      const isDelegated = Boolean(f.delegated);
      const compositionKey = `${getFleetCompositionKey(f.ships)}${isDelegated ? '|D' : '|P'}`;
      if (!rig || rig.compositionKey !== compositionKey || rig.faction !== f.faction || rig.delegated !== isDelegated) {
        if (rig) {
          this.fleetGroup.remove(rig.group);
          disposeObject3D(rig.group);
        }
        const g = buildGalaxyFleetCluster(f.faction, f.ships);
        const formationRadius = Number(g.userData.formationRadius) || 2.8;
        const fleetAccentHex = isDelegated
          ? f.faction === 'thanaric'
            ? 0xe87948
            : f.faction === 'xyntaria'
              ? 0xa3e635
              : f.faction === 'dronos'
                ? 0xfde047
                : f.faction === 'kurax'
                  ? 0xe879f9
                  : 0x2dd4bf
          : f.faction === 'thanaric'
            ? 0xfbbf24
            : f.faction === 'xyntaria'
              ? 0x34d399
              : f.faction === 'dronos'
                ? 0xff7a1a
                : f.faction === 'kurax'
                  ? 0xa855f7
                  : 0x38bdf8;

        let delegatedHalo: THREE.Mesh | undefined;
        if (isDelegated) {
          const tintCol = new THREE.Color(fleetAccentHex);
          g.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const mat = obj.material;
            if (mat instanceof THREE.MeshStandardMaterial) {
              const cloned = mat.clone();
              cloned.color.lerp(tintCol, 0.34);
              cloned.emissive.lerp(tintCol, 0.28);
              cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity, 0.38);
              obj.material = cloned;
            } else if (mat instanceof THREE.MeshBasicMaterial && mat.visible) {
              const cloned = mat.clone();
              cloned.color.lerp(tintCol, 0.38);
              obj.material = cloned;
            }
          });
          delegatedHalo = new THREE.Mesh(
            new THREE.RingGeometry(Math.max(2.6, formationRadius * 0.88), Math.max(3.0, formationRadius * 1.02), 32),
            new THREE.MeshBasicMaterial({
              color: fleetAccentHex,
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          delegatedHalo.rotation.x = -Math.PI / 2;
          delegatedHalo.position.y = -0.55;
          g.add(delegatedHalo);
        }

        const warpGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getRadialGlowTexture(),
            color: fleetAccentHex,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        warpGlow.scale.setScalar(Math.max(7.5, formationRadius * 1.9));
        warpGlow.visible = Boolean(f.movingToSectorId);
        g.add(warpGlow);

        const hitMesh = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(3.6, formationRadius * 0.95), 10, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.userData.fleetId = f.id;
        g.add(hitMesh);
        this.fleetGroup.add(g);
        rig = {
          group: g,
          hitMesh,
          warpGlow,
          delegatedHalo,
          delegated: isDelegated,
          faction: f.faction,
          compositionKey,
          formationRadius,
          shipCount: f.ships.length,
        };
        this.fleetMarkers.set(f.id, rig);
      } else {
        rig.shipCount = f.ships.length;
      }
      rig.warpGlow.visible = Boolean(f.movingToSectorId);
      this.fleetPickables.push(rig.hitMesh);

      // Sync animated warp transit trajectory line for visible moving fleets
      if (f.movingToSectorId && SECTOR_BY_ID[f.sectorId] && SECTOR_BY_ID[f.movingToSectorId]) {
        const fleetAccentHex = isDelegated
          ? f.faction === 'thanaric'
            ? 0xe87948
            : f.faction === 'xyntaria'
              ? 0xa3e635
              : f.faction === 'dronos'
                ? 0xfde047
                : f.faction === 'kurax'
                  ? 0xe879f9
                  : 0x2dd4bf
          : f.faction === 'thanaric'
            ? 0xfbbf24
            : f.faction === 'xyntaria'
              ? 0x34d399
              : f.faction === 'dronos'
                ? 0xff7a1a
                : f.faction === 'kurax'
                  ? 0xa855f7
                  : 0x38bdf8;
        const routeKey = `${f.sectorId}->${f.movingToSectorId}|${fleetAccentHex}`;
        const existingTraj = this.fleetTrajectories.get(f.id);
        if (!existingTraj || existingTraj.routeKey !== routeKey) {
          if (existingTraj) {
            this.trajectoryGroup.remove(existingTraj.group);
            disposeObject3D(existingTraj.group);
          }
          const trajGroup = new THREE.Group();
          trajGroup.position.y = 0.25;
          const curve = this.getLaneCurve(f.sectorId, f.movingToSectorId);
          const dir: 1 | -1 = f.sectorId <= f.movingToSectorId ? 1 : -1;
          const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.56, 6, false);
          const tubeMat = createWarpTrajectoryMaterial(fleetAccentHex, dir);
          tubeMat.uniforms.uProgress.value = Math.max(
            0,
            Math.min(1, Number.isFinite(f.travelProgress) ? f.travelProgress : 0)
          );
          const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
          tubeMesh.renderOrder = 2;
          trajGroup.add(tubeMesh);

          const destNode = this.nodes.get(f.movingToSectorId);
          const destRadius = destNode ? Math.max(4.6, destNode.radius * 1.9) : 5.2;
          const destRingMat = new THREE.MeshBasicMaterial({
            color: fleetAccentHex,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const destRing = new THREE.Mesh(
            new THREE.RingGeometry(destRadius * 1.12, destRadius * 1.34, 48),
            destRingMat
          );
          destRing.rotation.x = -Math.PI / 2;
          if (destNode) {
            destRing.position.set(destNode.position.x, destNode.position.y - 0.12, destNode.position.z);
          } else {
            destRing.visible = false;
          }
          trajGroup.add(destRing);
          this.trajectoryGroup.add(trajGroup);

          let phaseSeed = 0;
          for (let ci = 0; ci < f.id.length; ci++) phaseSeed = (phaseSeed + f.id.charCodeAt(ci) * 0.37) % (Math.PI * 2);
          this.fleetTrajectories.set(f.id, {
            routeKey,
            group: trajGroup,
            tubeMat,
            destRing,
            destRingMat,
            phaseOffset: phaseSeed,
          });
        }
      } else {
        const oldTraj = this.fleetTrajectories.get(f.id);
        if (oldTraj) {
          this.trajectoryGroup.remove(oldTraj.group);
          disposeObject3D(oldTraj.group);
          this.fleetTrajectories.delete(f.id);
        }
      }
    }
    for (const [id, rig] of this.fleetMarkers.entries()) {
      if (!activeIds.has(id)) {
        this.fleetGroup.remove(rig.group);
        disposeObject3D(rig.group);
        this.fleetMarkers.delete(id);
        this.fleetPrevDest.delete(id);
      }
    }
    for (const [id, traj] of this.fleetTrajectories.entries()) {
      if (!activeIds.has(id)) {
        this.trajectoryGroup.remove(traj.group);
        disposeObject3D(traj.group);
        this.fleetTrajectories.delete(id);
      }
    }
    this.labelsDirty = true;
  }

  private createMiniStructureMesh(kind: string, owner: FactionId | null): THREE.Object3D {
    const col =
      owner === 'thanaric'
        ? 0xd9aa4a
        : owner === 'xyntaria'
          ? 0x34d399
          : owner === 'dronos'
            ? 0xff7a1a
            : owner === 'kurax'
              ? 0xa855f7
              : owner === 'vanati'
                ? 0x38bdf8
                : 0x94a3b8;
    const hullMat = () =>
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.32 });
    const accentMat = () =>
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.32,
        metalness: 0.65,
        roughness: 0.28,
      });
    const glowMat = (hex: number) => new THREE.MeshBasicMaterial({ color: hex });

    const g = new THREE.Group();

    if (kind === 'home_base') {
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.11, 8, 20), accentMat());
      outerRing.rotation.x = Math.PI / 2;
      g.add(outerRing);
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 16), hullMat());
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.y = 0.14;
      g.add(innerRing);
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.48), hullMat());
        spoke.rotation.y = (i * Math.PI) / 4;
        g.add(spoke);
      }
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 0.78, 8), hullMat());
      spire.position.y = 0.08;
      g.add(spire);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), glowMat(0xe0f2fe));
      core.position.y = 0.42;
      g.add(core);
    } else if (kind === 'defense_station') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.28, 8), hullMat());
      g.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 6, 16), accentMat());
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.42), hullMat());
        arm.position.set(Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44);
        arm.rotation.y = -a + Math.PI / 2;
        g.add(arm);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), glowMat(0xf87171));
        beacon.position.set(Math.cos(a) * 0.64, 0.09, Math.sin(a) * 0.64);
        g.add(beacon);
      }
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), glowMat(0xef4444));
      dome.position.y = 0.18;
      g.add(dome);
    } else if (kind === 'orbital_shipyard') {
      // Twin drydock gantry rails + cross trusses + hull silhouette inside
      for (const side of [-0.3, 0.3]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.05), hullMat());
        rail.position.set(side, 0, 0);
        g.add(rail);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.85), glowMat(col));
        lamp.position.set(side * 0.72, 0.08, 0);
        g.add(lamp);
      }
      for (const z of [-0.38, 0, 0.38]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.09), accentMat());
        arch.position.set(0, 0.24, z);
        g.add(arch);
      }
      const hull = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 4), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 }));
      hull.rotation.x = Math.PI / 2;
      hull.position.set(0, 0.02, 0);
      g.add(hull);
    } else if (kind === 'sensor_array') {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.92, 8), hullMat());
      g.add(mast);
      const dish = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
        accentMat()
      );
      dish.rotation.x = Math.PI * 0.82;
      dish.position.y = 0.28;
      g.add(dish);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.03, 6, 18), glowMat(0x38bdf8));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.1;
      g.add(halo);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glowMat(0x7dd3fc));
      tip.position.y = 0.5;
      g.add(tip);
    } else if (kind === 'mining_station') {
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.56), hullMat());
      g.add(hub);
      for (const offset of [-0.28, 0.28]) {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.54, 8), accentMat());
        silo.position.set(offset, 0.04, 0.22);
        g.add(silo);
      }
      const drill = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 6), hullMat());
      drill.rotation.x = Math.PI;
      drill.position.set(0, -0.34, -0.12);
      g.add(drill);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), glowMat(0xfbbf24));
      beacon.position.set(0, 0.22, -0.18);
      g.add(beacon);
    } else if (kind === 'storage_vault') {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.56, 6), i === 0 ? accentMat() : hullMat());
        pod.position.set(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24);
        g.add(pod);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 12), glowMat(0xfbbf24));
      band.rotation.x = Math.PI / 2;
      g.add(band);
    } else if (kind === 'military_academy') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.24, 8), hullMat());
      g.add(base);
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 0.68, 4), accentMat());
      obelisk.position.y = 0.28;
      g.add(obelisk);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.048, 6, 18), glowMat(0xfbbf24));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.04;
      g.add(halo);
    } else if (kind === 'research_lab') {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat(0x7dd3fc));
      g.add(core);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.042, 6, 18), accentMat());
      r1.rotation.set(Math.PI / 3, 0.4, 0);
      g.add(r1);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.042, 6, 18), glowMat(0x38bdf8));
      r2.rotation.set(-Math.PI / 3, -0.4, 0);
      g.add(r2);
      const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.86, 6), hullMat());
      g.add(axis);
    } else if (kind === 'shield_generator') {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.36, 6), hullMat());
      g.add(core);
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glowMat(0x93c5fd));
      emitter.position.y = 0.2;
      g.add(emitter);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 12, 10),
        new THREE.MeshBasicMaterial({
          color: 0x60a5fa,
          transparent: true,
          opacity: 0.26,
          wireframe: true,
          depthWrite: false,
        })
      );
      g.add(dome);
    } else if (kind === 'trade_hub') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.09, 8, 20), accentMat());
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.08), hullMat());
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.1), hullMat());
      g.add(s1, s2);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.56, 8), glowMat(0xfbbf24));
      g.add(spire);
    } else if (kind === 'repair_bay') {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.22), hullMat());
      spine.position.z = -0.34;
      g.add(spine);
      for (const sx of [-0.34, 0.34]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.72), hullMat());
        arm.position.set(sx, 0, 0.06);
        g.add(arm);
        const weld = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), glowMat(0x34d399));
        weld.position.set(sx * 0.72, 0.04, 0.24);
        g.add(weld);
      }
      const bay = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.42), accentMat());
      bay.position.set(0, -0.02, 0.06);
      g.add(bay);
    } else {
      const fallback = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 8), accentMat());
      g.add(fallback);
    }

    g.scale.setScalar(1.22);
    return g;
  }

  /** Pre-compiles WebGL shaders for planets, atmospheres, hyperlanes, and orbital structures during loading screens. */
  public precompileShaders(): void {
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Non-fatal fallback for restricted software WebGL contexts
    }
  }

  public focusSector(sectorId: string, tier: ZoomTier = 'sector'): void {
    const rig = this.nodes.get(sectorId);
    if (!rig) return;
    this.flyTargetLook = rig.position.clone();
    const dist = tier === 'closeup' ? 16 : 36;
    const height = tier === 'closeup' ? 9 : 22;
    this.flyTargetPos = rig.position.clone().add(new THREE.Vector3(0, height, dist));
  }

  public resetView(): void {
    this.flyTargetLook = DEFAULT_TARGET.clone();
    this.flyTargetPos = DEFAULT_CAM_POS.clone();
  }

  public getCameraTarget(): { x: number; z: number } {
    return { x: this.controls.target.x, z: this.controls.target.z };
  }

  public getCameraState(): { pos: [number, number, number]; target: [number, number, number] } {
    return {
      pos: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      target: [this.controls.target.x, this.controls.target.y, this.controls.target.z],
    };
  }

  public setCameraState(state: { pos: [number, number, number]; target: [number, number, number] }): void {
    this.flyTargetPos = null;
    this.flyTargetLook = null;
    this.camera.position.set(state.pos[0], state.pos[1], state.pos[2]);
    this.controls.target.set(state.target[0], state.target[1], state.target[2]);
    this.controls.update();
    this.lastCamValidPos.copy(this.camera.position);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.downPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    // Skip hover raycast on touch devices or while dragging
    if (e.pointerType === 'touch' || e.buttons !== 0) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 75) return;
    this.lastHoverCheck = now;
    this.setPointerFromEvent(e);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    const hitId = hits.length > 0 ? ((hits[0].object.userData.sectorId as string | undefined) ?? null) : null;
    if (hitId !== this.hoveredSectorId) {
      this.hoveredSectorId = hitId;
      this.labelsDirty = true;
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      this.heldKeys.add(e.code);
      this.flyTargetPos = null;
      this.flyTargetLook = null;
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private clearHeldKeys = (): void => {
    this.heldKeys.clear();
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    const moved = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (moved > 8) return;
    this.setPointerFromEvent(e);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const sectorId = hits[0].object.userData.sectorId as string | undefined;
      if (sectorId) {
        this.onSectorRightClick?.(sectorId);
      }
    }
  };

  private setPointerFromEvent(e: PointerEvent | MouseEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 2) return;
    const moved = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    const tapSlop = e.pointerType === 'touch' ? 14 : 6;
    if (moved > tapSlop) return;
    this.setPointerFromEvent(e);

    // 1. Fleet markers have top priority when NOT actively picking a destination
    if (!this.targetingFleetId) {
      const fleetHits = this.raycaster.intersectObjects(this.fleetPickables, false);
      if (fleetHits.length > 0) {
        const fleetId = fleetHits[0].object.userData.fleetId as string | undefined;
        if (fleetId && this.onFleetClick) {
          this.onFleetClick(fleetId);
          return;
        }
      }
      // 2. Moon meshes when zoomed into sector/closeup
      if (this.lastZoomTier !== 'system') {
        const moonHits = this.raycaster.intersectObjects(this.moonPickables, false);
        if (moonHits.length > 0) {
          const moonId = moonHits[0].object.userData.moonId as string | undefined;
          const parentId = moonHits[0].object.userData.parentSectorId as string | undefined;
          if (moonId && parentId && this.onMoonClick) {
            this.onMoonClick(moonId, parentId);
            return;
          }
        }
      }
    }

    // 3. Planet click — strictly selects (never dispatches a fleet!)
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const sectorId = hits[0].object.userData.sectorId as string | undefined;
      if (sectorId) {
        this.onSectorClick(sectorId);
        return;
      }
    }

    // 4. Empty space click — deselect active planet and/or fleet
    this.onEmptyClick?.();
  };

  private handleDoubleClick = (e: MouseEvent): void => {
    this.setPointerFromEvent(e);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const sectorId = hits[0].object.userData.sectorId as string | undefined;
      if (sectorId) {
        this.focusSector(sectorId, 'sector');
        this.onSectorDoubleClick?.(sectorId);
      }
    }
  };

  private projectLabels(): void {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    const pf = this.campaign.playerFaction;
    const selectedId = this.campaign.selectedSectorId;
    const targetingFleet = this.targetingFleetId
      ? this.campaign.fleets.find((f) => f.id === this.targetingFleetId && f.faction === pf) ?? null
      : null;

    const intel = this.cachedIntel ?? computeSectorVisibility(this.campaign, pf);
    const raw: GalaxyProjectedLabel[] = [];
    const tmp = this.scratchLabel;

    // Precompute fleet counts, incoming threats, blockaded lanes, and active battles once (O(F + B) instead of O(48 * F))
    const pShipsBySector = this._pShipsBySector;
    const eShipsBySector = this._eShipsBySector;
    const eFactionCountsBySector = this._eFactionCountsBySector;
    const incomingEnemySectors = this._incomingEnemySectors;
    const activeBattleSectors = this._activeBattleSectors;
    pShipsBySector.clear();
    eShipsBySector.clear();
    eFactionCountsBySector.clear();
    incomingEnemySectors.clear();
    activeBattleSectors.clear();
    const fleets = this.campaign.fleets;
    for (let i = 0; i < fleets.length; i++) {
      const f = fleets[i];
      if (!f.movingToSectorId) {
        if (f.faction === pf) {
          pShipsBySector.set(f.sectorId, (pShipsBySector.get(f.sectorId) ?? 0) + f.ships.length);
        } else {
          eShipsBySector.set(f.sectorId, (eShipsBySector.get(f.sectorId) ?? 0) + f.ships.length);
          let counts = eFactionCountsBySector.get(f.sectorId);
          if (!counts) {
            counts = {};
            eFactionCountsBySector.set(f.sectorId, counts);
          }
          counts[f.faction] = (counts[f.faction] ?? 0) + f.ships.length;
        }
      } else if (f.faction !== pf) {
        const destSt = this.campaign.sectors?.[f.movingToSectorId];
        if (destSt?.owner === pf || isEnemyFleetVisible(f, pf, intel)) {
          incomingEnemySectors.add(f.movingToSectorId);
        }
      }
    }
    const aiBattles = this.campaign.activeAiBattles;
    if (aiBattles) {
      for (let i = 0; i < aiBattles.length; i++) {
        const b = aiBattles[i];
        if (b.kind !== 'deep_space' && b.sectorId) activeBattleSectors.add(b.sectorId);
      }
    }
    const blockadedLanes = targetingFleet ? getBlockadedLanes(this.campaign) : null;
    const camPos = this.camera.position;
    const camDist = camPos.distanceTo(this.controls.target);
    const targetingNeighbors =
      targetingFleet && !targetingFleet.movingToSectorId
        ? SECTOR_BY_ID[targetingFleet.sectorId]?.neighbors
        : undefined;

    for (const [id, rig] of this.nodes.entries()) {
      if (!rig.group.visible) continue;
      const st = this.campaign.sectors?.[id];
      if (!st) continue;
      const intelState = intel.visibility[id] ?? (st.exploredBy?.[pf] ? 'shrouded' : 'unexplored');
      const explored = intelState !== 'unexplored';
      const isLive = intelState === 'visible';
      const structures = Array.isArray(st.structures) ? st.structures : [];
      tmp.copy(rig.position);
      tmp.y -= rig.radius + 3.2;
      tmp.project(this.camera);

      const visible = Number.isFinite(tmp.x) && Number.isFinite(tmp.y) && tmp.z >= -1 && tmp.z <= 1;
      const sx = (tmp.x * 0.5 + 0.5) * width;
      const sy = (-tmp.y * 0.5 + 0.5) * height;
      const pShips = pShipsBySector.get(id) ?? 0;
      const eShips = isLive ? (eShipsBySector.get(id) ?? 0) : 0;
      let enemyFaction: FactionId | null = null;
      if (eShips > 0) {
        const fCounts = eFactionCountsBySector.get(id);
        if (fCounts) {
          let bestCount = -1;
          for (const key in fCounts) {
            const fid = key as FactionId;
            const c = fCounts[fid] ?? 0;
            if (c > bestCount) {
              bestCount = c;
              enemyFaction = fid;
            }
          }
        }
      }
      const moonDefs = getMoonsForSector(id);
      let ownedMoons = 0;
      if (st.owner !== null) {
        const moonsMap = this.campaign.moons;
        if (moonsMap) {
          for (let mi = 0; mi < moonDefs.length; mi++) {
            if (moonsMap[moonDefs[mi].id]?.owner === st.owner) ownedMoons++;
          }
        }
      }
      const hasRaidedMoon = false;
      const incomingEnemy = incomingEnemySectors.has(id);
      const isMoveTarget = Boolean(targetingNeighbors && targetingNeighbors.includes(id));
      const laneCheck =
        isMoveTarget && targetingFleet
          ? canMoveFleetAlongLane(this.campaign, pf, targetingFleet.sectorId, id)
          : null;
      const baseEta =
        isMoveTarget && targetingFleet && laneCheck?.allowed
          ? computeTravelDurationFromDistance(getSectorDistance(targetingFleet.sectorId, id))
          : null;
      const laneBlk =
        baseEta !== null && targetingFleet && blockadedLanes
          ? blockadedLanes.get(canonicalLaneKey(targetingFleet.sectorId, id))
          : null;
      const etaSeconds =
        baseEta !== null
          ? laneBlk && laneBlk !== pf
            ? Math.round(baseEta * ECONOMY_CONFIG.trade.blockadeTransitSlowMult)
            : baseEta
          : null;
      const isBesieged = false;
      const siegeProgress = 0;
      const siegeEtaSec: number | null = null;
      const isCapturing = isLive && st.captureProgress > 0;

      const camToNode = camPos.distanceTo(rig.position);
      const isSelected = selectedId === id;
      const isHovered = this.hoveredSectorId === id;
      const isHome =
        id === 'thanaric_prime' || id === 'vanati_prime' || id === 'xyntaria_prime' || id === 'dronos_prime' || id === 'kurax_wormhole';
      const hasActiveBattle = activeBattleSectors.has(id);
      const isUrgent = isSelected || isMoveTarget || isHovered || isCapturing || incomingEnemy || hasRaidedMoon || hasActiveBattle;

      // Cleaner wide galaxy view: only show key capitals, selections, and active fronts until zoomed closer
      const showName = explored
        ? isUrgent || isHome || camToNode < 215 || camDist < 245
        : isSelected || isMoveTarget || isHovered || incomingEnemy || camToNode < 145;

      const showMeta =
        isSelected || isMoveTarget || isHovered || isCapturing || incomingEnemy || (explored && camToNode < 140);

      raw.push({
        id,
        x: sx,
        y: sy,
        visible,
        explored,
        intelState,
        showName,
        showMeta,
        name: explored ? rig.sector.name : 'Unexplored',
        income: Math.round(rig.sector.income * 0.5),
        slotsUsed: structures.length,
        slotsTotal: rig.sector.buildSlots,
        playerShips: pShips,
        enemyShips: eShips,
        enemyFaction,
        isSelected,
        isMoveTarget,
        moonCount: moonDefs.length,
        ownedMoons,
        hasRaidedMoon,
        incomingEnemy,
        etaSeconds,
        isBesieged,
        siegeProgress,
        siegeEtaSec,
        blockedReason: laneCheck && !laneCheck.allowed ? (laneCheck.reason ?? 'Blocked') : null,
      });
    }

    // Priority-based collision decluttering: keep high-priority labels legible and suppress overlapping low-priority ones
    const getPriority = (l: GalaxyProjectedLabel): number => {
      if (l.isSelected || l.isMoveTarget) return 4;
      if (l.incomingEnemy || l.hasRaidedMoon) return 3;
      if (l.id === 'thanaric_prime' || l.id === 'vanati_prime' || l.id === 'xyntaria_prime' || l.id === 'dronos_prime' || l.id === 'kurax_wormhole') return 2;
      if (l.playerShips > 0 || l.enemyShips > 0) return 1;
      return 0;
    };
    raw.sort((a, b) => getPriority(b) - getPriority(a) || a.y - b.y);
    const placed: GalaxyProjectedLabel[] = [];
    for (let i = 0; i < raw.length; i++) {
      const l = raw[i];
      if (!l.visible) continue;
      const hasBadge = l.playerShips > 0 || l.enemyShips > 0 || l.hasRaidedMoon || l.incomingEnemy;
      if (!l.showName && !hasBadge) continue;
      const prio = getPriority(l);
      let collided = false;
      for (let j = 0; j < placed.length; j++) {
        const p = placed[j];
        if (Math.abs(l.x - p.x) < 112 && Math.abs(l.y - p.y) < 30) {
          collided = true;
          if (prio >= 3) {
            // Shift urgent labels down slightly rather than hiding them
            l.y = p.y + 32;
            collided = false;
          }
          break;
        }
      }
      if (collided && prio < 2) {
        l.showName = false;
        l.showMeta = false;
        if (this.lastZoomTier === 'system' && prio === 0) {
          l.visible = false;
        }
      } else {
        placed.push(l);
      }
    }

    this.onLabelsUpdate(raw);

    if (this.onBattlesUpdate) {
      const projectedBattles: GalaxyProjectedBattle[] = [];
      for (const b of this.campaign.activeAiBattles ?? []) {
        let bx = 0;
        let by = 0;
        let bz = 0;
        let found = false;
        if (b.kind === 'deep_space' && b.originSectorId && b.destSectorId) {
          const rigA = this.nodes.get(b.originSectorId);
          const rigB = this.nodes.get(b.destSectorId);
          if (rigA && rigB) {
            const p = 0.5;
            const curve = this.getLaneCurve(b.originSectorId, b.destSectorId);
            if (curve) {
              const u = 0.5;
              curve.getPoint(u, this.scratchLabel);
              bx = this.scratchLabel.x;
              by = this.scratchLabel.y + 4.5;
              bz = this.scratchLabel.z;
            } else {
              bx = (rigA.position.x + rigB.position.x) * 0.5;
              by = (rigA.position.y + rigB.position.y) * 0.5 + 4.5;
              bz = (rigA.position.z + rigB.position.z) * 0.5;
            }
            found = true;
          }
        }
        if (!found) {
          const rig = this.nodes.get(b.sectorId);
          if (rig) {
            bx = rig.position.x;
            by = rig.position.y + rig.radius + 5.6;
            bz = rig.position.z;
            found = true;
          }
        }
        if (!found) continue;
        tmp.set(bx, by, bz);
        tmp.project(this.camera);
        const visible = Number.isFinite(tmp.x) && Number.isFinite(tmp.y) && tmp.z >= -1 && tmp.z <= 1;
        const sx = (tmp.x * 0.5 + 0.5) * width;
        const sy = (-tmp.y * 0.5 + 0.5) * height;
        const tot = Math.max(0.001, b.currentPowerA + b.currentPowerB);
        const pctA = Math.max(0, Math.min(100, Math.round((b.currentPowerA / tot) * 100)));
        const pctB = 100 - pctA;
        projectedBattles.push({
          id: b.id,
          x: sx,
          y: sy,
          visible,
          label: b.label,
          kind: b.kind,
          factionA: b.factionA,
          factionB: b.factionB,
          pctA,
          pctB,
          progress: Math.max(pctA, pctB),
          hasPlayerSide: b.hasPlayerSide,
        });
      }
      this.onBattlesUpdate(projectedBattles);
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.raf);
    this.onError?.('WebGL rendering context was lost. Click Retry to restore the strategic map.');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.onError?.(null);
    if (!this.disposed) {
      this.startTime = null;
      this.renderFrame();
      this.projectLabels();
      this.raf = requestAnimationFrame(this.loop);
    }
  };

  private renderFrame(): void {
    // Guard against any NaN camera or target state
    if (
      !Number.isFinite(this.camera.position.x) ||
      !Number.isFinite(this.camera.position.y) ||
      !Number.isFinite(this.camera.position.z)
    ) {
      this.camera.position.copy(this.lastCamValidPos);
    } else {
      this.lastCamValidPos.copy(this.camera.position);
    }
    if (
      !Number.isFinite(this.controls.target.x) ||
      !Number.isFinite(this.controls.target.y) ||
      !Number.isFinite(this.controls.target.z)
    ) {
      this.controls.target.copy(DEFAULT_TARGET);
    }

    if (this.postPipeline) {
      this.postPipeline.setTime((performance.now() - (this.startTime ?? performance.now())) / 1000);
      try {
        this.postPipeline.composer.render();
      } catch (err) {
        console.error('GalaxyMap3D post render failed; falling back to direct render:', err);
        this.postPipeline.dispose();
        this.postPipeline = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private loop = (now: number): void => {
    if (this.disposed || this.contextLost) return;
    try {
      if (this.startTime === null) {
        this.startTime = now;
        this.lastLoopTime = now;
      }
      const t = Math.max(0, (now - this.startTime) / 1000);
      const dt = Math.min(0.08, Math.max(0.001, (now - this.lastLoopTime) / 1000));
      this.lastLoopTime = now;

      // WASD / Arrow camera panning across the galactic plane
      if (this.heldKeys.size > 0) {
        let forwardIn = 0;
        let rightIn = 0;
        if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forwardIn += 1;
        if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forwardIn -= 1;
        if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) rightIn += 1;
        if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) rightIn -= 1;
        if (forwardIn !== 0 || rightIn !== 0) {
          this.camera.getWorldDirection(this.scratchFwd);
          this.scratchFwd.y = 0;
          if (this.scratchFwd.lengthSq() < 1e-6) this.scratchFwd.set(0, 0, -1);
          this.scratchFwd.normalize();
          this.scratchRight.set(-this.scratchFwd.z, 0, this.scratchFwd.x);
          const camDistPan = this.camera.position.distanceTo(this.controls.target);
          const speed = Math.max(95, camDistPan * 0.62) * this.gameSettings.cameraPanSpeed * dt;
          this.scratchPan
            .set(0, 0, 0)
            .addScaledVector(this.scratchFwd, forwardIn)
            .addScaledVector(this.scratchRight, rightIn);
          if (this.scratchPan.lengthSq() > 0) {
            this.scratchPan.normalize().multiplyScalar(speed);
            const nextTx = Math.max(
              GALAXY_PAN_BOUNDS.minX,
              Math.min(GALAXY_PAN_BOUNDS.maxX, this.controls.target.x + this.scratchPan.x)
            );
            const nextTz = Math.max(
              GALAXY_PAN_BOUNDS.minZ,
              Math.min(GALAXY_PAN_BOUNDS.maxZ, this.controls.target.z + this.scratchPan.z)
            );
            const dx = nextTx - this.controls.target.x;
            const dz = nextTz - this.controls.target.z;
            this.controls.target.x = nextTx;
            this.controls.target.z = nextTz;
            this.camera.position.x += dx;
            this.camera.position.z += dz;
            this.labelsDirty = true;
          }
        }
      }

      // Smooth camera fly-to easing
      if (this.flyTargetPos && this.flyTargetLook) {
        this.camera.position.lerp(this.flyTargetPos, 0.08);
        this.controls.target.lerp(this.flyTargetLook, 0.09);
        this.labelsDirty = true;
        if (this.camera.position.distanceTo(this.flyTargetPos) < 0.35) {
          this.flyTargetPos = null;
          this.flyTargetLook = null;
        }
      }

      if (this.centralSunMat) this.centralSunMat.uniforms.uTime.value = t;
      if (this.centralCorona) {
        const pulse = 1 + Math.sin(t * 0.72) * 0.055;
        this.centralCorona.scale.setScalar(76 * pulse);
        (this.centralCorona.material as THREE.SpriteMaterial).opacity = 0.58 + Math.sin(t * 1.1) * 0.07;
      }
      if (this.centralRingGroup) this.centralRingGroup.rotation.y = t * 0.008;
      if (this.innerDustBelt) this.innerDustBelt.rotation.y = t * 0.014;
      if (this.outerIceBeltMesh) this.outerIceBeltMesh.rotation.y = -t * 0.009;
      if (this.nebulaGroup) this.nebulaGroup.rotation.y = t * 0.006;
      if (this.dustMotes) this.dustMotes.rotation.y = -t * 0.011;
      if (this.twinklingStarsMat) this.twinklingStarsMat.uniforms.uTime.value = t;

      // Update camera frustum once per frame BEFORE culling convoys, lanes, and worlds
      this.camera.updateMatrixWorld();
      this._frustumMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      this._viewFrustum.setFromProjectionMatrix(this._frustumMat);
      const viewFrustum = this._viewFrustum;
      const cullSphere = this._cullSphere;
      const camDist = this.camera.position.distanceTo(this.controls.target);

      // Update autonomous civilian convoys traveling explored lanes (skip off-screen & distant system zoom)
      const pf = this.campaign.playerFaction;
      const showAmbientTraffic = camDist < 145;
      for (const ship of this.ambientTraffic) {
        if (!showAmbientTraffic) {
          ship.mesh.visible = false;
          continue;
        }
        const lane = this.lanes[ship.laneIdx];
        if (!lane) continue;
        const secA = this.campaign.sectors[lane.a];
        const secB = this.campaign.sectors[lane.b];
        const visibleLane = Boolean(secA?.exploredBy?.[pf] || secB?.exploredBy?.[pf]);
        ship.mesh.visible = visibleLane;
        if (!visibleLane) continue;
        ship.u += ship.dir * ship.speed * dt;
        if (ship.u >= 1) {
          ship.u = 1;
          ship.dir = -1;
        } else if (ship.u <= 0) {
          ship.u = 0;
          ship.dir = 1;
        }
        lane.curve.getPoint(ship.u, this.scratchPos);
        this._cullSphere.center.set(this.scratchPos.x, this.scratchPos.y + 0.55, this.scratchPos.z);
        this._cullSphere.radius = 2.5;
        if (!this._viewFrustum.intersectsSphere(this._cullSphere)) {
          ship.mesh.visible = false;
          continue;
        }
        lane.curve.getTangent(ship.u, this.scratchTan);
        if (ship.dir < 0) this.scratchTan.negate();
        ship.mesh.position.set(this.scratchPos.x, this.scratchPos.y + 0.55, this.scratchPos.z);
        ship.mesh.lookAt(
          ship.mesh.position.x + this.scratchTan.x,
          ship.mesh.position.y + this.scratchTan.y,
          ship.mesh.position.z + this.scratchTan.z,
        );
        const owner = secA?.owner ?? secB?.owner ?? null;
        const tailHex =
          owner === 'thanaric'
            ? 0xfbbf24
            : owner === 'xyntaria'
              ? 0x34d399
              : owner === 'dronos'
                ? 0xff7a1a
                : owner === 'kurax'
                  ? 0xa855f7
                  : owner === 'vanati'
                    ? 0x38bdf8
                    : 0x94a3b8;
        if (ship.tailMat.color.getHex() !== tailHex) {
          ship.tailMat.color.setHex(tailHex);
          ship.bodyMat.color.setHex(
            owner === 'thanaric'
              ? 0xfef3c7
              : owner === 'xyntaria'
                ? 0xd1fae5
                : owner === 'dronos'
                  ? 0xffedd5
                  : owner === 'kurax'
                    ? 0xf3e8ff
                    : owner === 'vanati'
                      ? 0xe0f2fe
                      : 0xe2e8f0
          );
        }
      }

      // Animate hyperlane blockade interdiction rings
      for (const lane of this.lanes) {
        if (!lane.blockadeRing.visible) continue;
        const pulse = 0.92 + Math.sin(t * 3.1 + lane.phaseOffset) * 0.16;
        lane.blockadeRing.scale.setScalar(pulse);
        lane.blockadeRingMat.opacity = 0.62 + Math.sin(t * 3.1 + lane.phaseOffset) * 0.25;
      }

      // Animate active trade convoys along their exact hyperlane curves (frustum-culled)
      for (const c of this.campaign.tradeConvoys ?? []) {
        const marker = this.convoyMarkers.get(c.id);
        if (!marker) continue;
        const curve = this.laneCurveMap.get(canonicalLaneKey(c.fromSectorId, c.toSectorId));
        if (!curve) continue;
        const p = Math.max(0, Math.min(1, c.progress));
        const u = c.fromSectorId <= c.toSectorId ? p : 1 - p;
        curve.getPoint(u, this.scratchPos);
        cullSphere.center.set(this.scratchPos.x, this.scratchPos.y + 0.95, this.scratchPos.z);
        cullSphere.radius = 4;
        if (!viewFrustum.intersectsSphere(cullSphere)) {
          marker.group.visible = false;
          continue;
        }
        marker.group.visible = true;
        curve.getTangent(u, this.scratchTan);
        if (c.fromSectorId > c.toSectorId) this.scratchTan.negate();
        marker.group.position.set(this.scratchPos.x, this.scratchPos.y + 0.95, this.scratchPos.z);
        marker.group.lookAt(
          marker.group.position.x + this.scratchTan.x,
          marker.group.position.y + this.scratchTan.y,
          marker.group.position.z + this.scratchTan.z,
        );
      }

      // Advance distant streaking comets sweeping across the galaxy skybox
      for (const c of this.ambientComets) {
        c.angle += c.speed * dt;
        const x = Math.cos(c.angle) * c.radius;
        const z = Math.sin(c.angle) * c.radius;
        const y = c.height + Math.sin(c.angle * 2 + c.phase) * c.radius * c.tilt * 0.28;
        c.group.position.set(x, y, z);
        const nextA = c.angle + (c.speed >= 0 ? 0.05 : -0.05);
        const nx = Math.cos(nextA) * c.radius;
        const nz = Math.sin(nextA) * c.radius;
        const ny = c.height + Math.sin(nextA * 2 + c.phase) * c.radius * c.tilt * 0.28;
        c.group.lookAt(nx, ny, nz);
        const fade = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.45 + c.phase));
        c.headMat.opacity = fade;
        c.tailMat.opacity = fade * 0.5;
      }

      // Track 3 smooth zoom levels: system / sector / closeup
      const nextTier: ZoomTier = camDist < 26 ? 'closeup' : camDist < 88 ? 'sector' : 'system';
      if (nextTier !== this.lastZoomTier) {
        this.lastZoomTier = nextTier;
        this.onZoomTierChange?.(nextTier);
      }

      const animateMicroDetails = camDist < 120;

      // Animate worlds, stars, black hole, rings, moons & orbiting structures (skip hidden details on fogged/off-screen worlds)
      for (const rig of this.nodes.values()) {
        if (!rig.group.visible) continue;
        // Smooth dynamic fog-of-war drift & opacity transition
        const fogDiff = rig.fogTargetOpacity - rig.fogCurrentOpacity;
        const fogChanged = Math.abs(fogDiff) > 0.0015;
        if (fogChanged) {
          rig.fogCurrentOpacity += fogDiff * Math.min(1, dt * 4.5);
        }
        const showFog = rig.fogCurrentOpacity > 0.01;
        rig.fogGroup.visible = showFog;
        if (showFog) {
          rig.fogGroup.rotation.y = t * 0.035;
          if (fogChanged) {
            for (let fi = 0; fi < rig.fogSprites.length; fi++) {
              const sp = rig.fogSprites[fi];
              const mat = sp.material as THREE.SpriteMaterial;
              mat.opacity = rig.fogCurrentOpacity * (fi === 0 ? 0.92 : 0.62);
            }
          }
        }
        // Sensor pulse ring disabled to keep galaxy map calm; wide faction aura conveys coverage cleanly.
        rig.sensorPulseRing.visible = false;

        if (rig.fogCurrentOpacity > 0.97 && !rig.selectRing.visible) continue;
        cullSphere.center.copy(rig.position);
        cullSphere.radius = rig.radius * 4.5 + 16;
        if (!viewFrustum.intersectsSphere(cullSphere) && !rig.selectRing.visible) continue;

        rig.planetGroup.rotation.y = t * 0.085;
        if (rig.cloudMesh) rig.cloudMesh.rotation.y = t * 0.055;
        if (rig.warPoints?.visible && rig.warMat) {
          rig.warMat.uniforms.uTime.value = t;
        }
        if (rig.orbitRing) {
          rig.orbitRing.rotation.y = -t * 0.16;
          rig.orbitRing.rotation.z = Math.sin(t * 0.25 + rig.position.x * 0.05) * 0.04;
        }
        if (rig.sunMat) rig.sunMat.uniforms.uTime.value = t;
        if (rig.bhUpdate) rig.bhUpdate(t);
        if (animateMicroDetails && rig.satellites) {
          for (const sat of rig.satellites) {
            const ang = sat.phase + t * sat.speed;
            sat.mesh.position.set(
              Math.cos(ang) * sat.orbit,
              sat.yOffset + Math.sin(ang + sat.tilt) * sat.orbit * Math.sin(sat.tilt) * 0.45,
              Math.sin(ang) * sat.orbit
            );
            sat.mesh.rotation.y = -ang;
          }
        }
        if (animateMicroDetails && rig.beaconLights) {
          for (const b of rig.beaconLights) {
            const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.8 + b.phase));
            b.mat.opacity = b.baseOpacity * pulse;
          }
        }
        for (const m of rig.moons) {
          const ang = m.phase + t * m.speed;
          m.mesh.position.set(Math.cos(ang) * m.orbit, 0, Math.sin(ang) * m.orbit);
          m.mesh.rotation.y = t * 0.22;
        }
        rig.structuresGroup.rotation.y = t * 0.34;
        rig.structuresGroup.position.y = Math.sin(t * 0.9 + rig.position.z * 0.04) * 0.14;
        if (rig.selectRing.visible) {
          rig.selectRing.rotation.z = t * 0.4;
        }
      }

      for (const lane of this.lanes) {
        for (let i = 0; i < lane.pulses.length; i++) {
          const orb = lane.pulses[i];
          if (!orb.visible) continue;
          const rawU = (t * 0.26 + i * 0.5 + lane.phaseOffset) % 1;
          const u = rawU < 0 ? rawU + 1 : rawU;
          lane.curve.getPoint(u, orb.position);
        }
      }

      this.warpSpawnAccum += dt;
      const shouldSpawnWarp = this.warpSpawnAccum >= 0.032;
      if (shouldSpawnWarp) this.warpSpawnAccum = 0;

      // Precompute orbital slot assignments for visible stationary fleets sharing the same sector (zero per-frame GC)
      const orbitSlots = this._orbitSlots;
      for (const arr of orbitSlots.values()) {
        arr.length = 0;
        this._orbitSlotPool.push(arr);
      }
      orbitSlots.clear();
      for (const f of this.campaign.fleets) {
        if (!f.movingToSectorId && this.fleetMarkers.has(f.id)) {
          let arr = orbitSlots.get(f.sectorId);
          if (!arr) {
            arr = this._orbitSlotPool.length > 0 ? this._orbitSlotPool.pop()! : [];
            orbitSlots.set(f.sectorId, arr);
          }
          arr.push(f.id);
        }
      }

      let spawnedAnyWarp = false;
      for (const f of this.campaign.fleets) {
        const rig = this.fleetMarkers.get(f.id);
        if (!rig) continue;
        if (f.movingToSectorId) {
          if (!SECTOR_BY_ID[f.sectorId] || !SECTOR_BY_ID[f.movingToSectorId]) continue;
          const curve = this.getLaneCurve(f.sectorId, f.movingToSectorId);
          const progress = Number.isFinite(f.travelProgress) ? f.travelProgress : 0;
          const rawU = Math.max(0, Math.min(1, progress));
          const u = f.sectorId <= f.movingToSectorId ? rawU : 1 - rawU;
          curve.getPoint(u, this.scratchPos);
          curve.getTangent(u, this.scratchTan);
          if (f.sectorId > f.movingToSectorId) this.scratchTan.negate();
          rig.group.position.copy(this.scratchPos);
          rig.group.rotation.y = -Math.atan2(this.scratchTan.z, this.scratchTan.x);
          rig.warpGlow.visible = true;

          const traj = this.fleetTrajectories.get(f.id);
          if (traj) {
            traj.tubeMat.uniforms.uTime.value = t;
            traj.tubeMat.uniforms.uProgress.value = rawU;
            const pulse = 1.0 + Math.sin(t * 3.6 + traj.phaseOffset) * 0.12;
            traj.destRing.scale.setScalar(pulse);
            traj.destRingMat.opacity = 0.56 + 0.28 * Math.sin(t * 3.6 + traj.phaseOffset);
          }

          // Emit luminous warp-trail sparks scaled to the fleet's formation footprint (only when on screen)
          if (shouldSpawnWarp) {
            cullSphere.center.copy(this.scratchPos);
            cullSphere.radius = Math.max(12, rig.formationRadius + 10);
            if (viewFrustum.intersectsSphere(cullSphere)) {
              const isTh = f.faction === 'thanaric';
              const isXy = f.faction === 'xyntaria';
              const isDr = f.faction === 'dronos';
              const isKr = f.faction === 'kurax';
              const isDel = Boolean(f.delegated);
              const cr = isDel
                ? (isTh ? 0.91 : isXy ? 0.64 : isDr ? 0.96 : isKr ? 0.91 : 0.18)
                : (isTh ? 1.0 : isXy ? 0.22 : isDr ? 0.92 : isKr ? 0.66 : 0.26);
              const cg = isDel
                ? (isTh ? 0.47 : isXy ? 0.90 : isDr ? 0.62 : isKr ? 0.47 : 0.83)
                : (isTh ? 0.74 : isXy ? 0.92 : isDr ? 0.42 : isKr ? 0.33 : 0.82);
              const cb = isDel
                ? (isTh ? 0.28 : isXy ? 0.21 : isDr ? 0.08 : isKr ? 0.98 : 0.75)
                : (isTh ? 0.28 : isXy ? 0.48 : isDr ? 0.14 : isKr ? 0.97 : 1.0);
              const sparkCount = Math.min(6, Math.max(2, Math.ceil(rig.shipCount / 4)));
              const spread = Math.max(1.6, rig.formationRadius * 0.62);
              for (let k = 0; k < sparkCount; k++) {
                const back = rig.formationRadius * 0.45 + 1.4 + k * 1.4;
                const jx = (Math.random() - 0.5) * spread;
                const jy = (Math.random() - 0.5) * 1.2;
                const jz = (Math.random() - 0.5) * spread;
                this.spawnWarpParticle(
                  this.scratchPos.x - this.scratchTan.x * back + jx,
                  this.scratchPos.y - this.scratchTan.y * back + jy,
                  this.scratchPos.z - this.scratchTan.z * back + jz,
                  -this.scratchTan.x * (6 + Math.random() * 8) + jx * 1.2,
                  jy * 1.5,
                  -this.scratchTan.z * (6 + Math.random() * 8) + jz * 1.2,
                  cr,
                  cg,
                  cb,
                  0.7 + Math.random() * 0.45
                );
                spawnedAnyWarp = true;
              }
            }
          }
        } else {
          rig.warpGlow.visible = false;
          const node = this.nodes.get(f.sectorId);
          if (!node) continue;
          const slotIds = orbitSlots.get(f.sectorId);
          const slotIdx = slotIds ? Math.max(0, slotIds.indexOf(f.id)) : 0;
          const slotTotal = slotIds ? Math.max(1, slotIds.length) : 1;
          const basePhase = (slotIdx / slotTotal) * Math.PI * 2 + 0.6;
          const orbA = t * 0.32 + basePhase;
          const dist = Math.max(10.5, node.radius * 3.1) + rig.formationRadius * 0.42;
          rig.group.position.set(
            node.position.x + Math.cos(orbA) * dist,
            node.position.y + 1.85 + Math.sin(t * 1.4 + slotIdx * 1.7) * 0.4,
            node.position.z + Math.sin(orbA) * dist
          );
          rig.group.rotation.y = -orbA - Math.PI / 2;
        }
      }

      // Advance warp trail particles
      let anyParticleUpdated = false;
      for (let i = 0; i < MAX_WARP_PARTICLES; i++) {
        if (this.warpAgeArr[i] >= this.warpLifeArr[i]) continue;
        anyParticleUpdated = true;
        this.warpAgeArr[i] += dt;
        const i3 = i * 3;
        if (this.warpAgeArr[i] >= this.warpLifeArr[i]) {
          this.warpPosArr[i3 + 1] = -9999;
          this.warpColArr[i3] = 0;
          this.warpColArr[i3 + 1] = 0;
          this.warpColArr[i3 + 2] = 0;
        } else {
          this.warpPosArr[i3] += this.warpVelArr[i3] * dt;
          this.warpPosArr[i3 + 1] += this.warpVelArr[i3 + 1] * dt;
          this.warpPosArr[i3 + 2] += this.warpVelArr[i3 + 2] * dt;
          const fade = 1 - this.warpAgeArr[i] / this.warpLifeArr[i];
          const f2 = fade * fade;
          this.warpColArr[i3] = this.warpBaseCol[i3] * f2;
          this.warpColArr[i3 + 1] = this.warpBaseCol[i3 + 1] * f2;
          this.warpColArr[i3 + 2] = this.warpBaseCol[i3 + 2] * f2;
        }
      }
      if (anyParticleUpdated || spawnedAnyWarp) {
        (this.warpPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (this.warpPoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      }

      // Advance arrival shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        const p = sw.age / sw.duration;
        if (p >= 1) {
          this.scene.remove(sw.ring);
          this.scene.remove(sw.flash);
          sw.ringMat.dispose();
          sw.flashMat.dispose();
          this.shockwaves.splice(i, 1);
        } else {
          const ease = 1 - Math.pow(1 - p, 2.4);
          sw.ring.scale.setScalar(2.8 + ease * 24);
          sw.ringMat.opacity = (1 - p) * 0.92;
          sw.flash.scale.setScalar(14 + ease * 22);
          sw.flashMat.opacity = Math.max(0, (1 - p * 1.45) * 0.85);
        }
      }

      this.controls.update();
      this.renderFrame();

      // Throttle DOM label updates (~30 Hz desktop, ~18 Hz mobile)
      const labelInterval = isMobileDevice() ? 55 : 33;
      if (this.labelsDirty || now - this.lastLabelTime >= labelInterval) {
        this.projectLabels();
        this.lastLabelTime = now;
        this.labelsDirty = false;
      }

      if (this.isSoftwareGl) {
        afterDraw(this.renderer, () => {
          if (!this.disposed && !this.contextLost) this.raf = requestAnimationFrame(this.loop);
        }, (id) => this.timers.push(id));
      } else {
        this.raf = requestAnimationFrame(this.loop);
      }
    } catch (err) {
      console.error('GalaxyMap3D render loop error:', err);
      this.onError?.(err instanceof Error ? `3D map render error: ${err.message}` : '3D map render failed.');
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.timers.forEach((id) => window.clearTimeout(id));
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('dblclick', this.handleDoubleClick);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearHeldKeys);
    document.removeEventListener('visibilitychange', this.clearHeldKeys);
    if (this.previewRouteMesh) {
      this.scene.remove(this.previewRouteMesh);
      this.previewRouteMesh.geometry.dispose();
      (this.previewRouteMesh.material as THREE.Material).dispose();
      this.previewRouteMesh = null;
    }
    this.shockwaveGeo.dispose();
    this.blackEmissiveTex?.dispose();
    this.blackEmissiveTex = null;
    this.warFlashGeo?.dispose();
    this.warFlashGeo = null;
    for (const tex of this.spaceTextures) tex.dispose();
    this.spaceTextures = [];
    this.ambientTraffic = [];
    this.ambientComets = [];
    this.fleetTrajectories.clear();
    this.controls.dispose();
    disposeObject3D(this.scene);
    this.envTex.dispose();
    this.unsubscribeGfx?.();
    this.unsubscribeGfx = null;
    this.unsubscribeGameSettings?.();
    this.unsubscribeGameSettings = null;
    this.postPipeline?.dispose();
    this.postPipeline = null;
    releaseWebGLContext(this.renderer);
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
