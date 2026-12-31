import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SpaceBackdropPalette {
  voidTop: THREE.Color;
  voidBottom: THREE.Color;
  nebulaPrimary: THREE.Color;
  nebulaSecondary: THREE.Color;
  coreColor: THREE.Color;
  bandNormal: THREE.Vector3;
  coreDir: THREE.Vector3;
  bandIntensity: number;
  nebulaIntensity: number;
  dustLaneStrength: number;
  sunColor: number;
  sunGlowColor: number;
  showDistantSun: boolean;
  seed: number;
}

function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Deep-space sector palette tuned for high contrast so white star dots and ships
 * read sharply against a dark, atmospheric 3D cosmos.
 */
export function getSpacePaletteForSector(
  sectorId: string | null | undefined,
  planetHue: number,
  isDeepSpace: boolean
): SpaceBackdropPalette {
  const sid = sectorId ?? 'skirmish';
  const seed = (isDeepSpace ? 9127 : hashString(sid)) ^ (Math.round(planetHue) * 131);
  const rand = mulberry32(seed);

  const tiltX = (rand() - 0.5) * 0.95 + 0.34;
  const tiltZ = (rand() - 0.5) * 0.85 - 0.18;
  const bandNormal = new THREE.Vector3(tiltX, 1.0, tiltZ).normalize();

  const coreAngle = rand() * Math.PI * 2;
  const ref = new THREE.Vector3(Math.cos(coreAngle), 0, Math.sin(coreAngle));
  const coreDir = ref
    .clone()
    .sub(bandNormal.clone().multiplyScalar(ref.dot(bandNormal)))
    .normalize();

  if (isDeepSpace) {
    return {
      voidTop: new THREE.Color(0x010308),
      voidBottom: new THREE.Color(0x03060d),
      nebulaPrimary: new THREE.Color().setHSL(222 / 360, 0.5, 0.16),
      nebulaSecondary: new THREE.Color().setHSL(258 / 360, 0.4, 0.12),
      coreColor: new THREE.Color(0x6e9ed8),
      bandNormal,
      coreDir,
      bandIntensity: 0.42,
      nebulaIntensity: 0.32,
      dustLaneStrength: 0.78,
      sunColor: 0xfff6e5,
      sunGlowColor: 0x8bc2ff,
      showDistantSun: true,
      seed,
    };
  }

  if (sid === 'erebus_core') {
    return {
      voidTop: new THREE.Color(0x020106),
      voidBottom: new THREE.Color(0x050209),
      nebulaPrimary: new THREE.Color(0x3f174a),
      nebulaSecondary: new THREE.Color(0x6c2b18),
      coreColor: new THREE.Color(0xc46b38),
      bandNormal,
      coreDir,
      bandIntensity: 0.54,
      nebulaIntensity: 0.52,
      dustLaneStrength: 0.88,
      sunColor: 0xffd2a0,
      sunGlowColor: 0xff6b2b,
      showDistantSun: false,
      seed,
    };
  }

  if (sid === 'helios_drift') {
    return {
      voidTop: new THREE.Color(0x030206),
      voidBottom: new THREE.Color(0x080403),
      nebulaPrimary: new THREE.Color(0x562b12),
      nebulaSecondary: new THREE.Color(0x1c2b48),
      coreColor: new THREE.Color(0xeeaa5c),
      bandNormal,
      coreDir,
      bandIntensity: 0.5,
      nebulaIntensity: 0.48,
      dustLaneStrength: 0.72,
      sunColor: 0xfff1c4,
      sunGlowColor: 0xff9a3c,
      showDistantSun: false,
      seed,
    };
  }

  const h1 = ((planetHue % 360) + 360) % 360;
  const h2 = (h1 + 52 + Math.round(rand() * 34)) % 360;
  const hCore = (h1 > 160 && h1 < 280 ? 32 : 210) + (rand() - 0.5) * 18;
  const isWarm = h1 < 65 || h1 > 300;

  return {
    voidTop: new THREE.Color().setHSL(h1 / 360, 0.34, 0.012),
    voidBottom: new THREE.Color().setHSL(h2 / 360, 0.32, 0.022),
    nebulaPrimary: new THREE.Color().setHSL(h1 / 360, 0.52, 0.16),
    nebulaSecondary: new THREE.Color().setHSL(h2 / 360, 0.46, 0.14),
    coreColor: new THREE.Color().setHSL(((hCore % 360) + 360) % 360 / 360, 0.5, 0.44),
    bandNormal,
    coreDir,
    bandIntensity: 0.48,
    nebulaIntensity: 0.46,
    dustLaneStrength: 0.78,
    sunColor: isWarm ? 0xfff2da : 0xf6faff,
    sunGlowColor: isWarm ? 0xffb86c : 0x8fd0ff,
    showDistantSun: true,
    seed,
  };
}

/**
 * Procedural deep-space sky dome kept dark and crisp so 3D stars and distant worlds pop with strong depth.
 */
export function createSpaceSkyDome(palette: SpaceBackdropPalette): THREE.Mesh {
  const geo = new THREE.SphereGeometry(96000, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uVoidTop: { value: palette.voidTop.clone() },
      uVoidBottom: { value: palette.voidBottom.clone() },
      uNebulaA: { value: palette.nebulaPrimary.clone() },
      uNebulaB: { value: palette.nebulaSecondary.clone() },
      uCoreColor: { value: palette.coreColor.clone() },
      uBandNormal: { value: palette.bandNormal.clone() },
      uCoreDir: { value: palette.coreDir.clone() },
      uBandIntensity: { value: palette.bandIntensity },
      uNebulaIntensity: { value: palette.nebulaIntensity },
      uDustStrength: { value: palette.dustLaneStrength },
      uSeedOffset: {
        value: new THREE.Vector3(
          (palette.seed % 97) * 0.73,
          ((palette.seed >> 4) % 89) * 0.61,
          ((palette.seed >> 8) % 83) * 0.59
        ),
      },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uVoidTop;
      uniform vec3 uVoidBottom;
      uniform vec3 uNebulaA;
      uniform vec3 uNebulaB;
      uniform vec3 uCoreColor;
      uniform vec3 uBandNormal;
      uniform vec3 uCoreDir;
      uniform float uBandIntensity;
      uniform float uNebulaIntensity;
      uniform float uDustStrength;
      uniform vec3 uSeedOffset;
      uniform float uTime;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        float nxy0 = mix(nx00, nx10, f.y);
        float nxy1 = mix(nx01, nx11, f.y);
        return mix(nxy0, nxy1, f.z);
      }

      float fbm4(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.07 + vec3(11.3, 7.1, 5.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir + vec3(0.0001));
        vec3 nBand = normalize(uBandNormal + vec3(0.0001));
        vec3 nCore = normalize(uCoreDir + vec3(0.0001));

        float upMix = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uVoidBottom, uVoidTop, smoothstep(0.08, 0.92, upMix));

        vec3 sampleP = d * 2.7 + uSeedOffset;
        vec3 warp = vec3(
          fbm4(sampleP + vec3(0.0, 3.1, 1.7)),
          fbm4(sampleP + vec3(5.2, 1.3, 8.3)),
          fbm4(sampleP + vec3(2.4, 7.6, 0.9))
        );
        float nA = fbm4(sampleP * 1.15 + warp * 1.45);
        float nB = fbm4(sampleP * 1.85 - warp * 1.2 + vec3(4.1, 2.3, 6.2));
        float fine = noise3(d * 18.0 + uSeedOffset + warp * 2.0);

        float planeDist = abs(dot(d, nBand) + (warp.x - 0.5) * 0.14);
        float bandWide = exp(-pow(planeDist * 3.3, 2.0));
        float bandCore = exp(-pow(planeDist * 8.6, 2.0));
        float coreAlign = pow(max(0.0, dot(d, nCore)), 3.4);

        // Subtle localized gas wisps (kept dark so stars & 3D depth stand out)
        float globalWisps = smoothstep(0.42, 0.88, nA) * 0.34 + smoothstep(0.50, 0.94, nB) * 0.22;
        vec3 gasColor = mix(uNebulaA, uNebulaB, smoothstep(0.3, 0.72, nB));
        col += gasColor * globalWisps * uNebulaIntensity * 0.26;

        // Milky Way galactic ribbon & core glow
        float shimmer = 0.97 + 0.03 * sin(uTime * 0.08 + nA * 6.0);
        float bandGlow = bandWide * (0.3 + 0.85 * smoothstep(0.28, 0.84, nA));
        col += mix(uNebulaA * 0.8, uCoreColor * 0.58, bandCore * 0.65) * bandGlow * uBandIntensity * 0.45 * shimmer;
        col += uCoreColor * (bandCore * coreAlign * 0.42 + bandWide * coreAlign * 0.18) * uBandIntensity;

        float filA = smoothstep(0.50, 0.90, nA * 0.75 + fine * 0.25);
        float filB = smoothstep(0.54, 0.92, nB * 0.8 + fine * 0.2);
        col += uNebulaA * filA * bandWide * uNebulaIntensity * 0.32;
        col += uNebulaB * filB * (0.2 + bandWide * 0.8) * uNebulaIntensity * 0.28;

        // Dark dust rifts
        float dustNoise = fbm4(sampleP * 2.6 + warp * 1.9 + vec3(9.4, 1.8, 3.7));
        float dustRift = smoothstep(0.40, 0.72, dustNoise) * exp(-pow((planeDist - 0.02 * (warp.y - 0.5)) * 10.5, 2.0));
        col *= 1.0 - dustRift * uDustStrength * 0.74;

        // Subtle distant pinpoint stars embedded in the far sky (sparse & crisp, not noisy snow)
        float pinpoint = smoothstep(0.955, 0.992, noise3(d * 290.0 + uSeedOffset));
        col += vec3(0.75, 0.84, 1.0) * pinpoint * (0.06 + bandWide * 0.14);

        float dith = (hash31(d * 1024.0) - 0.5) * 0.0025;
        col = min(max(vec3(0.0), col + dith), vec3(0.48));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -100;
  dome.frustumCulled = false;
  return dome;
}

/**
 * Multi-depth 3D parallax starfield anchored in world space (NOT glued to the camera) so panning,
 * zooming, and orbiting creates unmistakable 3D depth separation between close, mid, and far stars.
 * Renders crisp bright white dots with spectral blue/gold tints and subtle twinkling.
 */
export function createLayeredStarfield(
  count: number,
  palette: SpaceBackdropPalette,
  innerRadius = 3800,
  outerRadius = 21000
): THREE.Points {
  const rand = mulberry32(palette.seed ^ 0x5f3759df);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const spikes = new Float32Array(count);

  const n = palette.bandNormal.clone().normalize();
  const helper = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(helper, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();

  // Weighted heavily toward pure bright white dots with subtle realistic warm/cool star tints
  const paletteCols = [
    new THREE.Color(0xffffff), // pure white (majority)
    new THREE.Color(0xf4f8ff), // crisp white-blue
    new THREE.Color(0xdbeaff), // cool blue-white
    new THREE.Color(0xfff8ea), // warm white
    new THREE.Color(0xffe4b8), // gold accent
    new THREE.Color(0xb8d6ff), // O/B blue accent
  ];
  const tmp = new THREE.Color();
  const dir = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const inBand = rand() < 0.36;
    if (inBand) {
      const lon = rand() * Math.PI * 2;
      const lat = (rand() + rand() + rand() - 1.5) * 0.25;
      const cLat = Math.cos(lat);
      dir
        .copy(u)
        .multiplyScalar(Math.cos(lon) * cLat)
        .addScaledVector(v, Math.sin(lon) * cLat)
        .addScaledVector(n, Math.sin(lat))
        .normalize();
    } else {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      dir.set(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      );
    }

    // Spread across multiple 3D radial shells (close, mid, deep) for strong 3D parallax
    const depthRoll = rand();
    const tR = depthRoll < 0.22 ? rand() * 0.28 : depthRoll < 0.62 ? 0.28 + rand() * 0.38 : 0.66 + rand() * 0.34;
    const r = innerRadius + tR * (outerRadius - innerRadius);
    positions[i * 3] = dir.x * r;
    positions[i * 3 + 1] = dir.y * r;
    positions[i * 3 + 2] = dir.z * r;

    // 72% crisp white / white-blue dots, 28% subtle spectral warm/cool stars
    const pRoll = rand();
    const cIdx = pRoll < 0.48 ? 0 : pRoll < 0.72 ? 1 : pRoll < 0.82 ? 2 : pRoll < 0.90 ? 3 : pRoll < 0.96 ? 4 : 5;
    tmp.copy(paletteCols[cIdx]);

    const tier = rand();
    let bright: number;
    let worldSize: number;
    let spike = 0;

    if (tier > 0.988) {
      // Sparse subtle hero stars with delicate 4-point sparkle
      bright = 0.72;
      worldSize = 24 + rand() * 14;
      spike = 1.0;
    } else if (tier > 0.86) {
      // Subtle medium background stars
      bright = 0.48 + rand() * 0.18;
      worldSize = 11 + rand() * 7;
    } else {
      // Quiet deep-space pinpoint dots
      bright = 0.24 + rand() * 0.24;
      worldSize = 6 + rand() * 5;
    }

    colors[i * 3] = tmp.r * bright;
    colors[i * 3 + 1] = tmp.g * bright;
    colors[i * 3 + 2] = tmp.b * bright;
    sizes[i] = worldSize;
    phases[i] = rand() * Math.PI * 2;
    spikes[i] = spike;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpike', new THREE.BufferAttribute(spikes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpike;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vSpike;
      varying float vTwinkle;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float tw = 0.88 + 0.12 * sin(uTime * (1.1 + fract(aPhase) * 1.5) + aPhase * 6.2831);
        vColor = aColor;
        vSpike = aSpike;
        vTwinkle = tw;
        float viewDist = max(400.0, -mvPosition.z);
        float atten = aSize * (1600.0 / viewDist) * uPixelRatio;
        gl_PointSize = clamp(atten * (0.94 + 0.06 * tw), 1.0, 6.5);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vSpike;
      varying float vTwinkle;
      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float d = length(p) * 2.0;
        if (d > 1.0) discard;

        // Crisp solid white circular star dot with soft anti-aliased edge
        float dotCore = smoothstep(0.95, 0.25, d);
        float halo = pow(max(0.0, 1.0 - d), 2.4) * 0.35;
        float alpha = clamp(dotCore + halo, 0.0, 1.0);

        if (vSpike > 0.5) {
          float ax = abs(p.x);
          float ay = abs(p.y);
          float sx = exp(-ay * 44.0) * pow(max(0.0, 1.0 - ax * 2.05), 1.5);
          float sy = exp(-ax * 44.0) * pow(max(0.0, 1.0 - ay * 2.05), 1.5);
          alpha = clamp(alpha + (sx + sy) * 0.65, 0.0, 1.0);
        }

        vec3 col = mix(vColor, vec3(1.0), dotCore * 0.65) * vTwinkle;
        col = min(col, vec3(1.22));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const points = new THREE.Points(geo, mat);
  points.renderOrder = -95;
  points.frustumCulled = false;
  return points;
}

let cachedStarDotTex: THREE.CanvasTexture | null = null;
function getSoftStarDotTexture(): THREE.CanvasTexture {
  if (cachedStarDotTex) return cachedStarDotTex;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.35, 'rgba(235,244,255,0.75)');
  grad.addColorStop(0.75, 'rgba(180,210,255,0.18)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedStarDotTex = tex;
  return tex;
}

/**
 * Generates sparse, soft circular pinpoint star dots distributed in the far background
 * so ships, projectiles, and tactical overlays always read cleanly.
 */
export function createCrispWhiteStarDots(
  count: number,
  seed = 7071,
  innerRadius = 7000,
  outerRadius = 20000
): THREE.Points {
  const rand = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const r = innerRadius + Math.pow(rand(), 0.72) * (outerRadius - innerRadius);
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const b = 0.36 + rand() * 0.3;
    colors[i * 3] = b;
    colors[i * 3 + 1] = b;
    colors[i * 3 + 2] = Math.min(1, b * 1.05);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 8.5,
    sizeAttenuation: true,
    map: getSoftStarDotTexture(),
    vertexColors: true,
    color: 0xffffff,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = -93;
  pts.frustumCulled = false;
  return pts;
}

const nebulaRibbonCache = new Map<number, THREE.CanvasTexture>();

export function getNebulaRibbonTexture(variant = 0): THREE.CanvasTexture {
  const key = variant % 3;
  const existing = nebulaRibbonCache.get(key);
  if (existing) return existing;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = mulberry32(8801 + key * 317);

  const gridN = 16;
  const grid = new Float32Array(gridN * gridN);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  const sample = (x: number, y: number): number => {
    const gx = ((x % gridN) + gridN) % gridN;
    const gy = ((y % gridN) + gridN) % gridN;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const ix1 = (ix + 1) % gridN;
    const iy1 = (iy + 1) % gridN;
    const a = grid[iy * gridN + ix];
    const b = grid[iy * gridN + ix1];
    const c0 = grid[iy1 * gridN + ix];
    const d0 = grid[iy1 * gridN + ix1];
    return (a + (b - a) * sx) + ((c0 + (d0 - c0) * sx) - (a + (b - a) * sx)) * sy;
  };

  const stretchX = 1.0 + key * 0.25;
  const stretchY = 1.35 - key * 0.12;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const dist = Math.hypot(nx * stretchX, ny * stretchY);
      const mask = Math.max(0, 1 - dist);
      const radial = mask * mask * (3 - 2 * mask);
      if (radial <= 0.001) continue;

      const u = (x / size) * 4.5 + key * 2.1;
      const v = (y / size) * 4.5 + key * 1.3;
      const n1 = sample(u, v);
      const n2 = sample(u * 2.1 + 3.7, v * 2.1 + 1.9);
      const n3 = sample(u * 4.3 + n1 * 1.8, v * 4.3 + n2 * 1.8);
      const wisp = Math.max(0, Math.min(1, n1 * 0.5 + n2 * 0.32 + n3 * 0.18));
      const alpha = Math.pow(wisp, 1.45) * radial;

      const idx = (y * size + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(Math.min(255, alpha * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  nebulaRibbonCache.set(key, tex);
  return tex;
}

/**
 * True 3D tilted translucent nebula planes placed at varied depths beneath the tactical plane
 * (DoubleSide world-space 3D geometry instead of flat camera-facing sprites, so orbiting and
 * tilting produces real 3D perspective foreshortening).
 */
export function createDeepNebulaDepthPlanes(
  palette: SpaceBackdropPalette,
  arenaW: number,
  arenaH: number
): THREE.Group {
  const g = new THREE.Group();
  const rand = mulberry32(palette.seed ^ 0x41c6);
  const specs = [
    { x: arenaW * 0.25, y: -1850, z: arenaH * 0.22, w: 6800, h: 4200, rx: -Math.PI * 0.42, ry: 0.24, rz: 0.35, op: 0.042 },
    { x: arenaW * 0.78, y: -2350, z: arenaH * 0.68, w: 7600, h: 4800, rx: -Math.PI * 0.36, ry: -0.28, rz: -0.45, op: 0.036 },
    { x: arenaW * 0.48, y: -3100, z: arenaH * 0.45, w: 9200, h: 5600, rx: -Math.PI * 0.48, ry: 0.14, rz: 0.9, op: 0.03 },
  ];
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const geo = new THREE.PlaneGeometry(s.w, s.h);
    const col = i === 0 ? palette.nebulaPrimary : i === 1 ? palette.nebulaSecondary : palette.coreColor;
    const mat = new THREE.MeshBasicMaterial({
      map: getNebulaRibbonTexture(i),
      color: col,
      transparent: true,
      opacity: s.op + rand() * 0.015,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(s.x, s.y, s.z);
    m.rotation.set(s.rx, s.ry, s.rz);
    m.renderOrder = -80;
    g.add(m);
  }
  return g;
}

let cachedFlareTex: THREE.CanvasTexture | null = null;
function getStarFlareTexture(): THREE.CanvasTexture {
  if (cachedFlareTex) return cachedFlareTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.1, 'rgba(255, 248, 232, 0.9)');
  grad.addColorStop(0.32, 'rgba(210, 230, 255, 0.3)');
  grad.addColorStop(0.68, 'rgba(130, 180, 255, 0.06)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedFlareTex = tex;
  return tex;
}

/**
 * Compact physical 3D distant system star + tight atmospheric corona along the scene key light.
 */
export function createDistantSystemStar(
  lightDir: THREE.Vector3,
  coreColorHex: number,
  glowColorHex: number,
  distance = 22500
): THREE.Group {
  const g = new THREE.Group();
  const dir = lightDir.clone().normalize();
  const starPos = dir.clone().multiplyScalar(distance);

  const starMesh = new THREE.Mesh(
    new THREE.SphereGeometry(240, 20, 14),
    new THREE.MeshBasicMaterial({ color: coreColorHex, fog: false })
  );
  starMesh.position.copy(starPos);
  starMesh.renderOrder = -90;
  g.add(starMesh);

  const corona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getStarFlareTexture(),
      color: new THREE.Color(glowColorHex),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  corona.position.copy(starPos);
  corona.scale.set(2200, 2200, 1);
  corona.renderOrder = -91;
  g.add(corona);

  return g;
}

/**
 * Midground 3D crisp white/blue floating space dust motes spread across X/Y/Z around the
 * battlefield so camera movement immediately communicates 3D volume.
 */
export function createAmbientSpaceDust(
  count: number,
  arenaW: number,
  arenaH: number,
  tintHex: number,
  seed = 4099
): THREE.Points {
  const rand = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const alphas = new Float32Array(count);
  const pad = 1200;

  for (let i = 0; i < count; i++) {
    positions[i * 3] = -pad + rand() * (arenaW + pad * 2);
    positions[i * 3 + 1] = -850 + rand() * 1450;
    positions[i * 3 + 2] = -pad + rand() * (arenaH + pad * 2);
    alphas[i] = 0.45 + rand() * 0.55;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(tintHex).lerp(new THREE.Color(0xffffff), 0.72) },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.14 + position.z * 0.0012) * 14.0;
        p.y += cos(uTime * 0.11 + position.x * 0.0011) * 9.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(120.0, -mv.z);
        gl_PointSize = clamp((1400.0 / dist) * uPixelRatio, 0.9, 2.2);
        vAlpha = aAlpha * smoothstep(180.0, 420.0, dist) * (1.0 - smoothstep(3800.0, 6800.0, dist));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float d = length(p) * 2.0;
        if (d > 1.0) discard;
        float dotShape = smoothstep(0.95, 0.25, d);
        gl_FragColor = vec4(uColor, dotShape * vAlpha * 0.18);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = -10;
  pts.frustumCulled = false;
  return pts;
}

/**
 * Dual-layer translucent atmospheric mist veil suspended between the playable tactical plane (y=0)
 * and the colossal orbital planet below (y=-15200). Softens bright planet glare and surface contrast
 * directly beneath the battle arena while feathering smoothly outward so the planet, rings, and moons
 * remain clearly visible around the flanks.
 */
export function createOrbitalFogSeparationLayer(
  palette: SpaceBackdropPalette,
  arenaW: number,
  arenaH: number,
  isDeepSpace: boolean
): { group: THREE.Group; materials: THREE.ShaderMaterial[] } {
  const group = new THREE.Group();
  const materials: THREE.ShaderMaterial[] = [];

  // Dark, slightly cool-slate tinted haze color derived from the sector palette so it feels like
  // high-orbit atmospheric depth rather than a flat black cutout.
  const baseDark = new THREE.Color(0x050a14)
    .lerp(palette.voidBottom, 0.35)
    .lerp(palette.nebulaPrimary, 0.14);
  const wispTint = palette.coreColor
    .clone()
    .lerp(new THREE.Color(0x506b8f), 0.55)
    .multiplyScalar(0.32);

  const layers = [
    {
      y: -210,
      scaleW: 2.05,
      scaleH: 2.15,
      peakAlpha: isDeepSpace ? 0.24 : 0.60,
      wispGain: isDeepSpace ? 0.18 : 0.28,
      driftSpeed: 0.018,
      freq: 2.4,
      order: -40,
      seed: (palette.seed % 101) * 0.37,
    },
    {
      y: -760,
      scaleW: 2.85,
      scaleH: 2.95,
      peakAlpha: isDeepSpace ? 0.16 : 0.34,
      wispGain: isDeepSpace ? 0.14 : 0.22,
      driftSpeed: -0.011,
      freq: 1.7,
      order: -45,
      seed: ((palette.seed >> 3) % 89) * 0.53 + 13.7,
    },
  ];

  for (const cfg of layers) {
    const geo = new THREE.PlaneGeometry(arenaW * cfg.scaleW, arenaH * cfg.scaleH, 1, 1);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: baseDark.clone() },
        uWispColor: { value: wispTint.clone() },
        uPeakAlpha: { value: cfg.peakAlpha },
        uWispGain: { value: cfg.wispGain },
        uDriftSpeed: { value: cfg.driftSpeed },
        uFreq: { value: cfg.freq },
        uSeed: { value: cfg.seed },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBaseColor;
        uniform vec3 uWispColor;
        uniform float uPeakAlpha;
        uniform float uWispGain;
        uniform float uDriftSpeed;
        uniform float uFreq;
        uniform float uSeed;
        uniform float uTime;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise2(p);
            p = p * 2.03 + vec2(7.1, 13.3);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 centered = (vUv - vec2(0.5)) * 2.0;
          // Soft rounded radial mask that concentrates haze under the arena and feathers out smoothly
          // so the planet rim, rings, and orbiting moons stay clear around the edges.
          float dist = length(centered * vec2(0.95, 1.02));
          float arenaMask = 1.0 - smoothstep(0.28, 1.0, dist);
          float softOuter = 1.0 - smoothstep(0.45, 1.05, dist);

          vec2 drift = vec2(uTime * uDriftSpeed, uTime * uDriftSpeed * 0.45);
          vec2 p = centered * uFreq + vec2(uSeed, uSeed * 0.71) + drift;
          float n1 = fbm(p);
          float n2 = fbm(p * 1.65 - drift * 1.4 + vec2(4.2, 9.1));
          float cloud = smoothstep(0.22, 0.88, n1 * 0.62 + n2 * 0.38);

          // Slight edge glow breakup from atmospheric wisps while keeping the center calm and low-contrast
          vec3 col = mix(uBaseColor, uBaseColor + uWispColor, cloud * uWispGain + (1.0 - arenaMask) * 0.12);
          float alpha = uPeakAlpha * (arenaMask * (0.78 + 0.22 * cloud) + softOuter * cloud * 0.24);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(arenaW * 0.5, cfg.y, arenaH * 0.5);
    mesh.renderOrder = cfg.order;
    mesh.frustumCulled = false;
    group.add(mesh);
    materials.push(mat);
  }

  return { group, materials };
}

