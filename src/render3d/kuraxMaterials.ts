import * as THREE from 'three';
import type { WeaponKind } from '../data/types';

export interface KuraxMaterialPack {
  bone: THREE.MeshStandardMaterial;
  darkBone: THREE.MeshStandardMaterial;
  chitin: THREE.MeshStandardMaterial;
  obsidian: THREE.MeshStandardMaterial;
  sporeSac: THREE.MeshStandardMaterial;
  membrane: THREE.MeshStandardMaterial;
  violetGlow: THREE.MeshBasicMaterial;
  violetDeep: THREE.MeshBasicMaterial;
  emberGlow: THREE.MeshBasicMaterial;
  vortex: THREE.MeshBasicMaterial;
  flesh: THREE.MeshStandardMaterial;
  sinew: THREE.MeshStandardMaterial;
  occlusion: THREE.MeshStandardMaterial;
}

let cachedPack: KuraxMaterialPack | null = null;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function configureColorTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function configureDataTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** Calcified porous bone-gray albedo & bump map matching Kurax reference sheets. */
function buildBoneTextures(dark: boolean): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 256;
  const { canvas: cCol, ctx } = makeCanvas(S, S);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(S, S);
  const rand = seededRand(dark ? 912341 : 448811);

  ctx.fillStyle = dark ? '#6e6a76' : '#b7b2be';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  // Organic mottled bone washes with cool chalk-bone crests and bruised basalt hollows
  for (let i = 0; i < 460; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 6 + rand() * 26;
    const bright = rand() > 0.45;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (bright) {
      g.addColorStop(0, dark ? 'rgba(148,142,158,0.24)' : 'rgba(218,214,226,0.28)');
    } else {
      g.addColorStop(0, dark ? 'rgba(36,28,46,0.36)' : 'rgba(72,62,82,0.28)');
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const bg = bCtx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, bright ? 'rgba(228,228,228,0.20)' : 'rgba(32,32,32,0.22)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fibrous calcified striations
  for (let i = 0; i < 280; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 18 + rand() * 72;
    const dy = (rand() - 0.5) * 8;
    ctx.strokeStyle = rand() > 0.5 ? (dark ? 'rgba(34,26,44,0.38)' : 'rgba(76,66,86,0.32)') : 'rgba(222,218,232,0.22)';
    ctx.lineWidth = 0.6 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + dy);
    ctx.stroke();

    bCtx.strokeStyle = rand() > 0.5 ? 'rgba(36,36,36,0.38)' : 'rgba(225,225,225,0.28)';
    bCtx.lineWidth = ctx.lineWidth;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y + dy);
    bCtx.stroke();
  }

  // Fine porous marrow pits (spongy ossuary texture)
  for (let i = 0; i < 420; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 0.8 + rand() * 2.8;
    ctx.fillStyle = dark ? 'rgba(34,26,38,0.44)' : 'rgba(72,60,66,0.34)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = 'rgba(20,20,20,0.54)';
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  return {
    map: configureColorTex(cCol, 2, 2),
    bumpMap: configureDataTex(cBump, 2, 2),
  };
}

/** Bruised basalt-purple chitin with overlapping scale ridges & faint violet bioluminescent seams. */
function buildChitinTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const S = 256;
  const { canvas: cCol, ctx } = makeCanvas(S, S);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(S, S);
  const { canvas: cEm, ctx: eCtx } = makeCanvas(S, S);
  const rand = seededRand(772103);

  ctx.fillStyle = '#3f354b';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, S, S);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, S, S);

  // Overlapping horizontal armor plate strata
  const rows = 7;
  const rowH = S / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + rowH);
    grad.addColorStop(0, '#625573');
    grad.addColorStop(0.28, '#463b53');
    grad.addColorStop(0.84, '#292133');
    grad.addColorStop(1, '#181320');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, S, rowH);

    const bGrad = bCtx.createLinearGradient(0, y0, 0, y0 + rowH);
    bGrad.addColorStop(0, '#e2e2e2');
    bGrad.addColorStop(0.75, '#787878');
    bGrad.addColorStop(1, '#141414');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, y0, S, rowH);

    // Subtle deep violet seam glow under plate lips
    eCtx.strokeStyle = 'rgba(147,51,234,0.34)';
    eCtx.lineWidth = 1.4;
    eCtx.beginPath();
    eCtx.moveTo(0, y0 + rowH - 1);
    for (let x = 0; x <= S; x += 16) {
      eCtx.lineTo(x, y0 + rowH - 1 + (rand() - 0.5) * 2.5);
    }
    eCtx.stroke();
  }

  // Bruised stone/chitin pitting & scratches
  for (let i = 0; i < 420; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rad = 1 + rand() * 8;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(116,102,130,0.14)' : 'rgba(18,12,26,0.26)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal hairline carapace cracks + occasional glowing spore vein
  for (let i = 0; i < 28; i++) {
    let x = rand() * S;
    let y = rand() * S;
    const glowVein = rand() > 0.65;
    ctx.strokeStyle = glowVein ? 'rgba(147,51,234,0.44)' : 'rgba(16,10,22,0.52)';
    ctx.lineWidth = glowVein ? 1.1 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (glowVein) {
      eCtx.strokeStyle = 'rgba(168,85,247,0.54)';
      eCtx.lineWidth = 1.3;
      eCtx.beginPath();
      eCtx.moveTo(x, y);
    }
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.35) * 24;
      y += (rand() - 0.5) * 18;
      ctx.lineTo(x, y);
      if (glowVein) eCtx.lineTo(x, y);
    }
    ctx.stroke();
    if (glowVein) eCtx.stroke();
  }

  return {
    map: configureColorTex(cCol, 1, 1),
    bumpMap: configureDataTex(cBump, 1, 1),
    emissiveMap: configureColorTex(cEm, 1, 1),
  };
}

/** Cracked angular dark obsidian rock texture for monolith, bastion dome, and slag armor. */
function buildObsidianTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const S = 256;
  const { canvas: cCol, ctx } = makeCanvas(S, S);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(S, S);
  const { canvas: cEm, ctx: eCtx } = makeCanvas(S, S);
  const rand = seededRand(559012);

  ctx.fillStyle = '#322d3a';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, S, S);

  // Faceted volcanic rock blotches
  for (let i = 0; i < 160; i++) {
    const cx = rand() * S;
    const cy = rand() * S;
    const rad = 8 + rand() * 34;
    const sides = 4 + Math.floor(rand() * 3);
    const shade = Math.floor(38 + rand() * 54);
    ctx.fillStyle = `rgb(${shade + 4},${shade},${shade + 12})`;
    ctx.beginPath();
    bCtx.fillStyle = `rgb(${shade * 2.2},${shade * 2.2},${shade * 2.2})`;
    bCtx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + rand() * 0.4;
      const rr = rad * (0.65 + rand() * 0.45);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (k === 0) {
        ctx.moveTo(px, py);
        bCtx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
        bCtx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.fill();
    bCtx.closePath();
    bCtx.fill();
  }

  // Deep fissure cracks glowing faintly violet
  for (let i = 0; i < 20; i++) {
    let x = rand() * S;
    let y = rand() * S;
    ctx.strokeStyle = 'rgba(14,10,20,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    eCtx.strokeStyle = rand() > 0.45 ? 'rgba(147,51,234,0.46)' : 'rgba(0,0,0,0)';
    eCtx.lineWidth = 1.25;
    eCtx.beginPath();
    eCtx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.5) * 44;
      ctx.lineTo(x, y);
      eCtx.lineTo(x, y);
    }
    ctx.stroke();
    eCtx.stroke();
  }

  return {
    map: configureColorTex(cCol, 1, 1),
    bumpMap: configureDataTex(cBump, 1, 1),
    emissiveMap: configureColorTex(cEm, 1, 1),
  };
}

/** Deep glossy veined royal-violet spore-egg sac texture (dark-rimmed so it never reads as pastel pink). */
function buildSporeSacTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  const rand = seededRand(334455);

  const g = ctx.createRadialGradient(S * 0.44, S * 0.4, 4, S * 0.5, S * 0.5, S * 0.56);
  g.addColorStop(0, '#e9c8ff');
  g.addColorStop(0.18, '#a855f7');
  g.addColorStop(0.55, '#6d28d9');
  g.addColorStop(0.84, '#3b0764');
  g.addColorStop(1, '#1e0536');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Organic cellular mottling
  for (let i = 0; i < 95; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 4 + rand() * 18;
    const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, rand() > 0.45 ? 'rgba(216,180,254,0.18)' : 'rgba(32,6,60,0.34)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Branching dark capillary veins
  ctx.strokeStyle = 'rgba(32,6,58,0.52)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 20; i++) {
    let x = rand() * S;
    let y = rand() * S;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 34;
      y += (rand() - 0.5) * 34;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return configureColorTex(canvas, 1, 1);
}

/** Stretched translucent deep-violet wing/web membrane texture with crisp branching veins. */
function buildMembraneTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  const rand = seededRand(882211);

  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#784ba0');
  g.addColorStop(0.5, '#4c2670');
  g.addColorStop(1, '#2b1246');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Delicate web filaments
  ctx.strokeStyle = 'rgba(216,190,240,0.28)';
  for (let i = 0; i < 24; i++) {
    ctx.lineWidth = 0.8 + rand() * 1.3;
    ctx.beginPath();
    ctx.moveTo(rand() * S, 0);
    ctx.quadraticCurveTo(rand() * S, S * 0.5, rand() * S, S);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(28,8,48,0.45)';
  for (let i = 0; i < 18; i++) {
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, rand() * S);
    ctx.quadraticCurveTo(S * 0.5, rand() * S, S, rand() * S);
    ctx.stroke();
  }
  return configureColorTex(canvas, 1, 1);
}

/** Fleshy sinew/tendon texture for inner gullets, roots, and repair tendrils. */
function buildFleshTexture(): THREE.CanvasTexture {
  const S = 128;
  const { canvas, ctx } = makeCanvas(S, S);
  const rand = seededRand(616161);

  ctx.fillStyle = '#4e3156';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 80; i++) {
    const x = rand() * S;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(130,78,144,0.34)' : 'rgba(32,12,38,0.48)';
    ctx.lineWidth = 1 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 18, S * 0.35, x + (rand() - 0.5) * 18, S * 0.65, x, S);
    ctx.stroke();
  }
  return configureColorTex(canvas, 1, 2);
}

/** Moist fibrous violet-crimson sinew/tendon texture with directional tension stretch. */
function buildSinewTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const S = 128;
  const { canvas: cCol, ctx } = makeCanvas(S, S);
  const { canvas: cBump, ctx: bCtx } = makeCanvas(S, S);
  const rand = seededRand(717319);

  ctx.fillStyle = '#4f2444';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, S, S);

  // Braided longitudinal tension fibers
  for (let i = 0; i < 120; i++) {
    const x = rand() * S;
    const isBright = rand() > 0.45;
    ctx.strokeStyle = isBright ? 'rgba(138,58,108,0.48)' : 'rgba(28,10,30,0.62)';
    ctx.lineWidth = 0.8 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = (rand() - 0.5) * 10;
    ctx.bezierCurveTo(x + wave, S * 0.33, x - wave, S * 0.66, x, S);
    ctx.stroke();

    bCtx.strokeStyle = isBright ? 'rgba(220,220,220,0.42)' : 'rgba(20,20,20,0.52)';
    bCtx.lineWidth = ctx.lineWidth;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.bezierCurveTo(x + wave, S * 0.33, x - wave, S * 0.66, x, S);
    bCtx.stroke();
  }

  return {
    map: configureColorTex(cCol, 1, 3),
    bumpMap: configureDataTex(cBump, 1, 3),
  };
}

/** Moody deep indigo-violet singularity vortex texture with dark-slate membrane folds (zero blown-out white center). */
function buildVortexTexture(): THREE.CanvasTexture {
  const S = 256;
  const cx = S / 2;
  const cy = S / 2;
  const { canvas, ctx } = makeCanvas(S, S);

  const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
  bg.addColorStop(0, '#c084fc');
  bg.addColorStop(0.18, '#9333ea');
  bg.addColorStop(0.38, '#6d28d9');
  bg.addColorStop(0.58, '#4c1d95');
  bg.addColorStop(0.76, '#7e22ce');
  bg.addColorStop(0.9, '#2e104d');
  bg.addColorStop(1, '#12081c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Swirling organic membrane folds
  ctx.save();
  ctx.translate(cx, cy);
  for (let arm = 0; arm < 8; arm++) {
    const baseAngle = (arm / 8) * Math.PI * 2;
    ctx.strokeStyle = arm % 2 === 0 ? 'rgba(216,180,254,0.72)' : 'rgba(139,92,246,0.62)';
    ctx.lineWidth = arm % 2 === 0 ? 4.2 : 6.4;
    ctx.beginPath();
    for (let t = 0; t <= 42; t++) {
      const f = t / 42;
      const r = 10 + f * (cx - 10);
      const a = baseAngle + f * 3.9;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Stepped dark occlusion rings framing muted violet folds
  for (const [r, col, lw] of [
    [28, 'rgba(14,6,26,0.75)', 5],
    [54, 'rgba(147,91,218,0.34)', 2.4],
    [82, 'rgba(18,8,30,0.72)', 6],
    [108, 'rgba(126,58,202,0.38)', 2.8],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  return configureColorTex(canvas, 1, 1);
}

export function getKuraxMaterials(): KuraxMaterialPack {
  if (cachedPack) return cachedPack;

  const boneTex = buildBoneTextures(false);
  const darkBoneTex = buildBoneTextures(true);
  const chitinTex = buildChitinTextures();
  const obsidianTex = buildObsidianTextures();
  const sporeMap = buildSporeSacTexture();
  const memMap = buildMembraneTexture();
  const fleshMap = buildFleshTexture();
  const sinewTex = buildSinewTextures();
  const vortexMap = buildVortexTexture();

  cachedPack = {
    bone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: boneTex.map,
      bumpMap: boneTex.bumpMap,
      bumpScale: 0.78,
      roughness: 0.84,
      metalness: 0.04,
    }),
    darkBone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: darkBoneTex.map,
      bumpMap: darkBoneTex.bumpMap,
      bumpScale: 0.82,
      roughness: 0.87,
      metalness: 0.05,
    }),
    chitin: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: chitinTex.map,
      bumpMap: chitinTex.bumpMap,
      bumpScale: 0.92,
      emissive: 0xffffff,
      emissiveMap: chitinTex.emissiveMap,
      emissiveIntensity: 0.28,
      roughness: 0.78,
      metalness: 0.08,
    }),
    obsidian: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: obsidianTex.map,
      bumpMap: obsidianTex.bumpMap,
      bumpScale: 0.98,
      emissive: 0xffffff,
      emissiveMap: obsidianTex.emissiveMap,
      emissiveIntensity: 0.34,
      roughness: 0.85,
      metalness: 0.08,
    }),
    sporeSac: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sporeMap,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.34,
      roughness: 0.28,
      metalness: 0.06,
    }),
    membrane: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: memMap,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.26,
      transparent: true,
      opacity: 0.62,
      roughness: 0.45,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    flesh: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: fleshMap,
      roughness: 0.48,
      metalness: 0.04,
      emissive: 0x2a0844,
      emissiveIntensity: 0.2,
    }),
    sinew: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sinewTex.map,
      bumpMap: sinewTex.bumpMap,
      bumpScale: 0.65,
      roughness: 0.44,
      metalness: 0.05,
      emissive: 0x26082c,
      emissiveIntensity: 0.14,
    }),
    occlusion: new THREE.MeshStandardMaterial({
      color: 0x100818,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    violetGlow: new THREE.MeshBasicMaterial({
      color: 0xa855f7,
    }),
    violetDeep: new THREE.MeshBasicMaterial({
      color: 0x6b21a8,
    }),
    emberGlow: new THREE.MeshBasicMaterial({
      color: 0xf97316,
    }),
    vortex: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: vortexMap,
      side: THREE.DoubleSide,
    }),
  };

  for (const mat of Object.values(cachedPack)) {
    mat.userData.shared = true;
  }
  cachedPack.bone.userData.bakeTint = 0xb7b2be;
  cachedPack.darkBone.userData.bakeTint = 0x6e6a76;
  cachedPack.chitin.userData.bakeTint = 0x3f354b;
  cachedPack.obsidian.userData.bakeTint = 0x2d2836;
  cachedPack.sporeSac.userData.bakeTint = 0x7c3aed;
  cachedPack.membrane.userData.bakeTint = 0x5b21b6;
  cachedPack.flesh.userData.bakeTint = 0x4a2f52;
  cachedPack.sinew.userData.bakeTint = 0x5a2548;
  cachedPack.occlusion.userData.bakeTint = 0x100818;

  return cachedPack;
}

/**
 * Bespoke organic bone-and-chitin bio-turret for Kurax Horde warships.
 * Uses vertex-friendly bone/chitin/violet colors so shipModels.ts batching keeps draw calls ultra-lean
 * while eliminating boxy industrial metallic gun boxes.
 */
export function buildKuraxTurretMesh(
  size: number,
  weaponKind: WeaponKind,
  twin: boolean,
  weaponColor?: string,
): { pivot: THREE.Group; barrelGroup: THREE.Group; muzzleDist: number } {
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xc2b8aa, roughness: 0.76, metalness: 0.08 });
  const chitinMat = new THREE.MeshStandardMaterial({ color: 0x473a54, roughness: 0.56, metalness: 0.2 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(weaponColor ?? '#d8b4fe') });

  const pivot = new THREE.Group();

  // Organic fused socket collar sinking into the carapace so turrets never float
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.92, size * 1.18, size * 0.72, 10), chitinMat);
  socket.position.y = -size * 0.22;
  pivot.add(socket);

  // Calcified bone ring lip cradling the rotating sac
  const collar = new THREE.Mesh(new THREE.TorusGeometry(size * 0.78, size * 0.16, 6, 12), boneMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = size * 0.16;
  pivot.add(collar);

  const carapace = new THREE.Mesh(new THREE.SphereGeometry(size * 0.72, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), boneMat);
  carapace.scale.set(1.25, 0.78, 0.95);
  carapace.position.y = size * 0.24;
  pivot.add(carapace);

  // Small dorsal chitin spine ridge
  const crest = new THREE.Mesh(new THREE.ConeGeometry(size * 0.26, size * 0.95, 5), chitinMat);
  crest.rotation.z = 0.65;
  crest.position.set(-size * 0.42, size * 0.72, 0);
  pivot.add(crest);

  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(size * 0.36, size * 0.46, 0);
  let muzzleDist = size * 1.9;

  if (weaponKind === 'beam' || weaponKind === 'supercannon' || weaponKind === 'ion' || weaponKind === 'disruptor') {
    // Twin curved bone pincer fangs cradling a glowing violet eye orb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(size * 0.34, 8, 8), glowMat);
    orb.position.set(size * 0.48, 0, 0);
    barrelGroup.add(orb);
    const prongLen = size * (weaponKind === 'supercannon' ? 2.4 : 1.72);
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(size * 0.19, prongLen, 6), boneMat);
      fang.rotation.z = -Math.PI * 0.5;
      fang.rotation.y = -s * 0.18;
      fang.position.set(prongLen * 0.45, 0, s * size * 0.42);
      barrelGroup.add(fang);
    }
    muzzleDist = size * 0.36 + prongLen;
  } else if (weaponKind === 'torpedo' || weaponKind === 'gravityBomb') {
    // Bulbous spore-mortar maw housing a glowing purple egg sac
    const maw = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.48, size * 0.56, size * 1.25, 9), chitinMat);
    maw.rotation.z = Math.PI * 0.5;
    maw.position.set(size * 0.5, 0, 0);
    barrelGroup.add(maw);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(size * 0.44, size * 0.12, 6, 10), boneMat);
    rim.rotation.y = Math.PI * 0.5;
    rim.position.set(size * 1.08, 0, 0);
    barrelGroup.add(rim);
    const sac = new THREE.Mesh(new THREE.SphereGeometry(size * 0.32, 8, 8), glowMat);
    sac.position.set(size * 1.06, 0, 0);
    barrelGroup.add(sac);
    muzzleDist = size * 1.6;
  } else if (weaponKind === 'railgun') {
    // Long serrated calcified bone spine lance
    const len = size * 2.55;
    const spine = new THREE.Mesh(new THREE.ConeGeometry(size * 0.22, len, 6), boneMat);
    spine.rotation.z = -Math.PI * 0.5;
    spine.position.set(len * 0.5, 0, 0);
    barrelGroup.add(spine);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(len * 0.72, size * 0.14, size * 0.16), glowMat);
    vein.position.set(len * 0.4, size * 0.08, 0);
    barrelGroup.add(vein);
    muzzleDist = size * 0.36 + len;
  } else if (weaponKind === 'flak' || weaponKind === 'pointDefense') {
    // Compact thorn-spitter cluster
    const offs = twin ? [-size * 0.26, size * 0.26] : [0];
    for (const tz of offs) {
      const thorn = new THREE.Mesh(new THREE.ConeGeometry(size * 0.14, size * 1.25, 5), boneMat);
      thorn.rotation.z = -Math.PI * 0.5;
      thorn.position.set(size * 0.58, 0, tz);
      barrelGroup.add(thorn);
    }
    const gland = new THREE.Mesh(new THREE.SphereGeometry(size * 0.2, 6, 6), glowMat);
    gland.position.set(size * 0.25, size * 0.2, 0);
    barrelGroup.add(gland);
    muzzleDist = size * 1.65;
  } else {
    // Organic acid/ichor spitter barrels with pulsing violet glands
    const offs = twin ? [-size * 0.28, size * 0.28] : [0];
    const bLen = size * 1.85;
    for (const tz of offs) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.13, size * 0.21, bLen, 7), chitinMat);
      tube.rotation.z = Math.PI * 0.5;
      tube.position.set(bLen * 0.46, 0, tz);
      barrelGroup.add(tube);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(size * 0.12, 6, 6), glowMat);
      tip.position.set(bLen * 0.96, 0, tz);
      barrelGroup.add(tip);
    }
    muzzleDist = size * 0.36 + bLen;
  }

  pivot.add(barrelGroup);
  return { pivot, barrelGroup, muzzleDist };
}
