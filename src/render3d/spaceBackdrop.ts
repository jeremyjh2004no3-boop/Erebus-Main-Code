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
 * Generates a distinct, harmonious, readability-safe deep-space palette for every sector.
 * All emission levels stay below UnrealBloom's threshold so ships, tracers, and HUD pop clearly.
 */
export function getSpacePaletteForSector(
  sectorId: string | null | undefined,
  planetHue: number,
  isDeepSpace: boolean
): SpaceBackdropPalette {
  const sid = sectorId ?? 'skirmish';
  const seed = (isDeepSpace ? 9127 : hashString(sid)) ^ (Math.round(planetHue) * 131);
  const rand = mulberry32(seed);

  // Tilt the Milky Way galactic band uniquely per sector
  const tiltX = (rand() - 0.5) * 0.95 + 0.34;
  const tiltZ = (rand() - 0.5) * 0.85 - 0.18;
  const bandNormal = new THREE.Vector3(tiltX, 1.0, tiltZ).normalize();

  // Pick a core direction lying roughly along the tilted galactic plane
  const coreAngle = rand() * Math.PI * 2;
  const ref = new THREE.Vector3(Math.cos(coreAngle), 0, Math.sin(coreAngle));
  const coreDir = ref
    .clone()
    .sub(bandNormal.clone().multiplyScalar(ref.dot(bandNormal)))
    .normalize();

  if (isDeepSpace) {
    return {
      voidTop: new THREE.Color(0x02040a),
      voidBottom: new THREE.Color(0x040710),
      nebulaPrimary: new THREE.Color().setHSL(222 / 360, 0.52, 0.24),
      nebulaSecondary: new THREE.Color().setHSL(258 / 360, 0.42, 0.18),
      coreColor: new THREE.Color(0x88b4e8),
      bandNormal,
      coreDir,
      bandIntensity: 0.58,
      nebulaIntensity: 0.45,
      dustLaneStrength: 0.72,
      sunColor: 0xfff4e0,
      sunGlowColor: 0x99ccff,
      showDistantSun: true,
      seed,
    };
  }

  if (sid === 'erebus_core') {
    return {
      voidTop: new THREE.Color(0x030208),
      voidBottom: new THREE.Color(0x07030b),
      nebulaPrimary: new THREE.Color(0x52205e),
      nebulaSecondary: new THREE.Color(0x8c3a22),
      coreColor: new THREE.Color(0xd97d42),
      bandNormal,
      coreDir,
      bandIntensity: 0.72,
      nebulaIntensity: 0.78,
      dustLaneStrength: 0.86,
      sunColor: 0xffd2a0,
      sunGlowColor: 0xff6b2b,
      showDistantSun: false,
      seed,
    };
  }

  if (sid === 'helios_drift') {
    return {
      voidTop: new THREE.Color(0x050408),
      voidBottom: new THREE.Color(0x0c0705),
      nebulaPrimary: new THREE.Color(0x6e3a18),
      nebulaSecondary: new THREE.Color(0x28385c),
      coreColor: new THREE.Color(0xffbd6b),
      bandNormal,
      coreDir,
      bandIntensity: 0.68,
      nebulaIntensity: 0.72,
      dustLaneStrength: 0.68,
      sunColor: 0xfff1c4,
      sunGlowColor: 0xff9a3c,
      showDistantSun: false,
      seed,
    };
  }

  // Standard orbital sector: harmonize sector hue with an analog/complementary gas accent
  const h1 = ((planetHue % 360) + 360) % 360;
  const h2 = (h1 + 52 + Math.round(rand() * 34)) % 360;
  const hCore = (h1 > 160 && h1 < 280 ? 32 : 210) + (rand() - 0.5) * 18;
  const isWarm = h1 < 65 || h1 > 300;

  return {
    voidTop: new THREE.Color().setHSL(h1 / 360, 0.35, 0.018),
    voidBottom: new THREE.Color().setHSL(h2 / 360, 0.32, 0.032),
    nebulaPrimary: new THREE.Color().setHSL(h1 / 360, 0.56, 0.25),
    nebulaSecondary: new THREE.Color().setHSL(h2 / 360, 0.48, 0.22),
    coreColor: new THREE.Color().setHSL(((hCore % 360) + 360) % 360 / 360, 0.55, 0.56),
    bandNormal,
    coreDir,
    bandIntensity: 0.68,
    nebulaIntensity: 0.68,
    dustLaneStrength: 0.76,
    sunColor: isWarm ? 0xfff0d4 : 0xf4f8ff,
    sunGlowColor: isWarm ? 0xffb86c : 0x8fd0ff,
    showDistantSun: true,
    seed,
  };
}

/**
 * Procedural deep-space sky dome with tilted Milky Way band, domain-warped FBM emission
 * nebulae, warm galactic core bulge, dark absorption dust lanes, and anti-banding dither.
 */
export function createSpaceSkyDome(palette: SpaceBackdropPalette): THREE.Mesh {
  const geo = new THREE.SphereGeometry(28000, 48, 32);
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
      uSeedOffset: { value: new THREE.Vector3((palette.seed % 97) * 0.73, ((palette.seed >> 4) % 89) * 0.61, ((palette.seed >> 8) % 83) * 0.59) },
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

      // Fast NaN-safe 3D value noise & FBM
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

        // Rich void vertical gradient
        float upMix = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uVoidBottom, uVoidTop, smoothstep(0.08, 0.92, upMix));

        // Slow subtle warp coordinates for organic filament depth
        vec3 sampleP = d * 2.6 + uSeedOffset;
        vec3 warp = vec3(
          fbm4(sampleP + vec3(0.0, 3.1, 1.7)),
          fbm4(sampleP + vec3(5.2, 1.3, 8.3)),
          fbm4(sampleP + vec3(2.4, 7.6, 0.9))
        );
        float nA = fbm4(sampleP * 1.15 + warp * 1.45);
        float nB = fbm4(sampleP * 1.85 - warp * 1.2 + vec3(4.1, 2.3, 6.2));
        float fine = noise3(d * 18.0 + uSeedOffset + warp * 2.0);

        // Tilted Milky Way / galactic plane mask
        float planeDist = abs(dot(d, nBand) + (warp.x - 0.5) * 0.14);
        float bandWide = exp(-pow(planeDist * 3.1, 2.0));
        float bandCore = exp(-pow(planeDist * 8.2, 2.0));
        float coreAlign = pow(max(0.0, dot(d, nCore)), 3.2);

        // Faint wide cosmic gas veil across the entire celestial sphere
        float globalWisps = smoothstep(0.34, 0.86, nA) * 0.42 + smoothstep(0.46, 0.92, nB) * 0.28;
        vec3 gasColor = mix(uNebulaA, uNebulaB, smoothstep(0.3, 0.72, nB));
        col += gasColor * globalWisps * uNebulaIntensity * 0.34;

        // Luminous Milky Way dust ribbon with warm core bulge
        float shimmer = 0.96 + 0.04 * sin(uTime * 0.08 + nA * 6.0);
        float bandGlow = bandWide * (0.35 + 0.85 * smoothstep(0.26, 0.82, nA));
        col += mix(uNebulaA * 0.85, uCoreColor * 0.62, bandCore * 0.68) * bandGlow * uBandIntensity * 0.52 * shimmer;
        col += uCoreColor * (bandCore * coreAlign * 0.48 + bandWide * coreAlign * 0.22) * uBandIntensity;

        // Secondary ionized filament highlights (hydrogen / oxygen wisps)
        float filA = smoothstep(0.48, 0.88, nA * 0.75 + fine * 0.25);
        float filB = smoothstep(0.52, 0.92, nB * 0.8 + fine * 0.2);
        col += uNebulaA * filA * bandWide * uNebulaIntensity * 0.42;
        col += uNebulaB * filB * (0.28 + bandWide * 0.72) * uNebulaIntensity * 0.36;

        // Dark cosmic absorption dust lanes carving dramatic rifts across the bright band
        float dustNoise = fbm4(sampleP * 2.55 + warp * 1.9 + vec3(9.4, 1.8, 3.7));
        float dustRift = smoothstep(0.42, 0.74, dustNoise) * exp(-pow((planeDist - 0.02 * (warp.y - 0.5)) * 10.5, 2.0));
        col *= 1.0 - dustRift * uDustStrength * 0.68;

        // Subtle unresolved micro-star dust speckle inside the galactic plane
        float micro = pow(max(0.0, noise3(d * 95.0 + uSeedOffset)), 16.0);
        col += mix(vec3(0.75, 0.84, 1.0), uCoreColor, 0.4) * micro * (bandWide * 0.65 + 0.08) * 0.55;

        // Anti-banding triangular-ish hash dither
        float dith = (hash31(d * 1024.0) - 0.5) * 0.004;
        col = max(vec3(0.0), col + dith);

        // Clamp strictly below UnrealBloom threshold so the skybox never blooms into fog
        col = min(col, vec3(0.68));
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
 * Multi-layered realistic starfield rendered with custom circular soft-halo shader sprites,
 * spectral O/B/A/F/G/K/M color temperatures, rare 4-point hero diffraction spikes,
 * gentle twinkling, and natural clustering along the tilted galactic plane.
 */
export function createLayeredStarfield(
  count: number,
  palette: SpaceBackdropPalette,
  innerRadius = 7000,
  outerRadius = 23500
): THREE.Points {
  const rand = mulberry32(palette.seed ^ 0x5f3759df);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const spikes = new Float32Array(count);

  // Build orthonormal basis for the tilted galactic plane so dense stars align with the Milky Way band
  const n = palette.bandNormal.clone().normalize();
  const helper = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(helper, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();

  // Realistic stellar temperature palette
  const paletteCols = [
    new THREE.Color(0x9bc4ff), // O/B blue giant
    new THREE.Color(0xcde2ff), // A blue-white
    new THREE.Color(0xf6f8ff), // F pure white
    new THREE.Color(0xfff4d6), // G yellow-white
    new THREE.Color(0xffd7a3), // K warm gold
    new THREE.Color(0xffb482), // M soft orange-red
  ];
  const tmp = new THREE.Color();
  const dir = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const inBand = rand() < 0.44;
    if (inBand) {
      // Gaussian-like spread around the tilted galactic plane
      const lon = rand() * Math.PI * 2;
      const lat = (rand() + rand() + rand() - 1.5) * 0.24;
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

    const r = innerRadius + rand() * (outerRadius - innerRadius);
    positions[i * 3] = dir.x * r;
    positions[i * 3 + 1] = dir.y * r;
    positions[i * 3 + 2] = dir.z * r;

    // Spectral pick weighted toward crisp white/blue-white with warm accents
    const pRoll = rand();
    const cIdx = pRoll < 0.14 ? 0 : pRoll < 0.34 ? 1 : pRoll < 0.62 ? 2 : pRoll < 0.80 ? 3 : pRoll < 0.93 ? 4 : 5;
    tmp.copy(paletteCols[cIdx]);

    const tier = rand();
    let bright: number;
    let sz: number;
    let spike = 0;

    if (tier > 0.986) {
      // Rare bright hero beacon stars with crisp subtle diffraction spikes
      bright = 0.95 + rand() * 0.2;
      sz = 18 + rand() * 14;
      spike = 1.0;
    } else if (tier > 0.88) {
      // Mid-bright landmark stars
      bright = 0.72 + rand() * 0.28;
      sz = 6.5 + rand() * 5.0;
    } else {
      // Dense crisp background dust stars
      bright = 0.28 + rand() * 0.44;
      sz = 1.6 + rand() * 3.0;
    }

    colors[i * 3] = tmp.r * bright;
    colors[i * 3 + 1] = tmp.g * bright;
    colors[i * 3 + 2] = tmp.b * bright;
    sizes[i] = sz;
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
        float tw = 0.86 + 0.14 * sin(uTime * (0.9 + fract(aPhase) * 1.4) + aPhase * 6.2831);
        vColor = aColor;
        vSpike = aSpike;
        vTwinkle = tw;
        float ptSize = aSize * uPixelRatio * (0.92 + 0.08 * tw);
        gl_PointSize = clamp(ptSize, 1.2, 42.0);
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

        // Sharp pinhole core + smooth airy scattering halo
        float core = exp(-d * d * 16.0);
        float halo = pow(max(0.0, 1.0 - d), 2.8) * 0.42;
        float alpha = core + halo;

        // Rare subtle 4-point diffraction spike on hero beacon stars
        if (vSpike > 0.5) {
          float ax = abs(p.x);
          float ay = abs(p.y);
          float sx = exp(-ay * 52.0) * pow(max(0.0, 1.0 - ax * 2.05), 1.6);
          float sy = exp(-ax * 52.0) * pow(max(0.0, 1.0 - ay * 2.05), 1.6);
          alpha += (sx + sy) * 0.58;
        }

        vec3 col = mix(vColor, vec3(1.0), core * 0.45) * vTwinkle;
        // Clamp below bloom runaway while keeping bright hero stars sparkling
        col = min(col, vec3(1.15));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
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

const nebulaRibbonCache = new Map<number, THREE.CanvasTexture>();

/**
 * Generates a soft wispy multi-octave nebula cloud sprite texture (cached) to replace flat circles.
 */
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

  // Small precomputed lattice for smooth fast 2D noise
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
      const alpha = Math.pow(wisp, 1.35) * radial;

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
  grad.addColorStop(0.08, 'rgba(255, 248, 232, 0.92)');
  grad.addColorStop(0.24, 'rgba(210, 230, 255, 0.36)');
  grad.addColorStop(0.55, 'rgba(130, 180, 255, 0.1)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal anamorphic streak
  const streak = ctx.createLinearGradient(0, half, size, half);
  streak.addColorStop(0.0, 'rgba(160, 210, 255, 0)');
  streak.addColorStop(0.32, 'rgba(190, 225, 255, 0.14)');
  streak.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
  streak.addColorStop(0.68, 'rgba(190, 225, 255, 0.14)');
  streak.addColorStop(1.0, 'rgba(160, 210, 255, 0)');
  ctx.save();
  ctx.translate(half, half);
  ctx.scale(1, 0.045);
  ctx.translate(-half, -half);
  ctx.fillStyle = streak;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedFlareTex = tex;
  return tex;
}

/**
 * Distant system star aligned with the scene key light so ships and planet terminators
 * share a believable light source in the sky.
 */
export function createDistantSystemStar(
  lightDir: THREE.Vector3,
  coreColorHex: number,
  glowColorHex: number,
  distance = 24500
): THREE.Group {
  const g = new THREE.Group();
  const dir = lightDir.clone().normalize();
  const tex = getStarFlareTexture();

  // Wide atmospheric scattering halo
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(glowColorHex),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  halo.position.copy(dir).multiplyScalar(distance);
  halo.scale.set(9200, 6200, 1);
  halo.renderOrder = -92;
  g.add(halo);

  // Crisp bright core + horizontal anamorphic streak
  const core = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(coreColorHex),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  core.position.copy(dir).multiplyScalar(distance - 200);
  core.scale.set(3600, 2100, 1);
  core.renderOrder = -91;
  g.add(core);

  return g;
}

/**
 * Faint slow-drifting ambient micro-dust particles around the tactical battle plane so
 * panning and zooming feels genuinely three-dimensional (like Homeworld / Starsector).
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
  const pad = 900;

  for (let i = 0; i < count; i++) {
    positions[i * 3] = -pad + rand() * (arenaW + pad * 2);
    positions[i * 3 + 1] = -520 + rand() * 920;
    positions[i * 3 + 2] = -pad + rand() * (arenaH + pad * 2);
    alphas[i] = 0.25 + rand() * 0.55;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(tintHex) },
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
        p.x += sin(uTime * 0.14 + position.z * 0.0012) * 18.0;
        p.y += cos(uTime * 0.11 + position.x * 0.0011) * 10.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(120.0, -mv.z);
        gl_PointSize = clamp((1350.0 / dist) * uPixelRatio, 1.0, 4.2);
        // Fade gently if too close or very far
        vAlpha = aAlpha * smoothstep(90.0, 320.0, dist) * (1.0 - smoothstep(4200.0, 7200.0, dist));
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
        float glow = pow(max(0.0, 1.0 - d), 2.2);
        gl_FragColor = vec4(uColor, glow * vAlpha * 0.38);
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
