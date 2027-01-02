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

  ctx.fillStyle = dark ? '#8c8378' : '#c6bdb0';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  // Organic mottled bone washes
  for (let i = 0; i < 420; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 6 + rand() * 26;
    const bright = rand() > 0.45;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (bright) {
      g.addColorStop(0, dark ? 'rgba(176,166,152,0.16)' : 'rgba(228,220,206,0.22)');
    } else {
      g.addColorStop(0, dark ? 'rgba(66,56,64,0.24)' : 'rgba(108,95,98,0.18)');
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const bg = bCtx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, bright ? 'rgba(220,220,220,0.16)' : 'rgba(40,40,40,0.18)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fibrous calcified striations
  for (let i = 0; i < 240; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 18 + rand() * 68;
    const dy = (rand() - 0.5) * 8;
    ctx.strokeStyle = rand() > 0.5 ? (dark ? 'rgba(58,48,56,0.26)' : 'rgba(120,108,104,0.22)') : 'rgba(236,228,214,0.16)';
    ctx.lineWidth = 0.6 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + dy);
    ctx.stroke();

    bCtx.strokeStyle = rand() > 0.5 ? 'rgba(45,45,45,0.32)' : 'rgba(215,215,215,0.22)';
    bCtx.lineWidth = ctx.lineWidth;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y + dy);
    bCtx.stroke();
  }

  // Fine porous marrow pits (spongy ossuary texture)
  for (let i = 0; i < 380; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 0.8 + rand() * 2.8;
    ctx.fillStyle = dark ? 'rgba(42,33,44,0.38)' : 'rgba(84,72,76,0.30)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = 'rgba(25,25,25,0.48)';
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

  ctx.fillStyle = '#473e52';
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
    grad.addColorStop(0, '#6a5e78');
    grad.addColorStop(0.28, '#4e4459');
    grad.addColorStop(0.84, '#2f2738');
    grad.addColorStop(1, '#1e1826');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, S, rowH);

    const bGrad = bCtx.createLinearGradient(0, y0, 0, y0 + rowH);
    bGrad.addColorStop(0, '#dcdcdc');
    bGrad.addColorStop(0.75, '#787878');
    bGrad.addColorStop(1, '#181818');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, y0, S, rowH);

    // Subtle violet seam glow under plate lips
    eCtx.strokeStyle = 'rgba(168,85,247,0.34)';
    eCtx.lineWidth = 1.6;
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
    ctx.fillStyle = rand() > 0.5 ? 'rgba(116,102,130,0.14)' : 'rgba(22,16,30,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal hairline carapace cracks + occasional glowing spore vein
  for (let i = 0; i < 28; i++) {
    let x = rand() * S;
    let y = rand() * S;
    const glowVein = rand() > 0.65;
    ctx.strokeStyle = glowVein ? 'rgba(168,85,247,0.42)' : 'rgba(20,14,26,0.46)';
    ctx.lineWidth = glowVein ? 1.1 : 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (glowVein) {
      eCtx.strokeStyle = 'rgba(192,132,252,0.58)';
      eCtx.lineWidth = 1.4;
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

  ctx.fillStyle = '#38333f';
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
    const shade = Math.floor(42 + rand() * 58);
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
    ctx.strokeStyle = 'rgba(18,12,24,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    eCtx.strokeStyle = rand() > 0.45 ? 'rgba(168,85,247,0.48)' : 'rgba(0,0,0,0)';
    eCtx.lineWidth = 1.3;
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

/** Glossy veined violet spore-egg sac texture. */
function buildSporeSacTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  const rand = seededRand(334455);

  const g = ctx.createRadialGradient(S * 0.45, S * 0.42, 8, S * 0.5, S * 0.5, S * 0.62);
  g.addColorStop(0, '#f0ccff');
  g.addColorStop(0.32, '#c87cff');
  g.addColorStop(0.7, '#8932d6');
  g.addColorStop(1, '#3d136b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Organic cellular mottling
  for (let i = 0; i < 90; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 4 + rand() * 18;
    const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, rand() > 0.4 ? 'rgba(245,214,255,0.22)' : 'rgba(58,16,96,0.24)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Branching delicate veins
  ctx.strokeStyle = 'rgba(72,18,108,0.38)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 16; i++) {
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

/** Stretched translucent violet wing/web membrane texture with delicate branching veins. */
function buildMembraneTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  const rand = seededRand(882211);

  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#9a68b8');
  g.addColorStop(0.5, '#6e4290');
  g.addColorStop(1, '#4c266e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Delicate web filaments
  ctx.strokeStyle = 'rgba(220,196,240,0.28)';
  for (let i = 0; i < 24; i++) {
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(rand() * S, 0);
    ctx.quadraticCurveTo(rand() * S, S * 0.5, rand() * S, S);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(42,16,66,0.34)';
  for (let i = 0; i < 18; i++) {
    ctx.lineWidth = 1;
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

  ctx.fillStyle = '#5c3c63';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 80; i++) {
    const x = rand() * S;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(138,88,150,0.32)' : 'rgba(42,20,48,0.4)';
    ctx.lineWidth = 1 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 18, S * 0.35, x + (rand() - 0.5) * 18, S * 0.65, x, S);
    ctx.stroke();
  }
  return configureColorTex(canvas, 1, 2);
}

/** High-contrast swirling violet singularity vortex disc for Zul-Trax, Gor-Maw, and Vor-Oss maw. */
function buildVortexTexture(): THREE.CanvasTexture {
  const S = 256;
  const cx = S / 2;
  const cy = S / 2;
  const { canvas, ctx } = makeCanvas(S, S);

  const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
  bg.addColorStop(0, '#f5d0fe');
  bg.addColorStop(0.14, '#c084fc');
  bg.addColorStop(0.32, '#581c87');
  bg.addColorStop(0.62, '#9333ea');
  bg.addColorStop(0.84, '#d8b4fe');
  bg.addColorStop(1, '#3b0764');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Swirling logarithmic plasma arms
  ctx.save();
  ctx.translate(cx, cy);
  for (let arm = 0; arm < 7; arm++) {
    const baseAngle = (arm / 7) * Math.PI * 2;
    ctx.strokeStyle = arm % 2 === 0 ? 'rgba(245,208,254,0.82)' : 'rgba(168,85,247,0.72)';
    ctx.lineWidth = arm % 2 === 0 ? 4.5 : 6.5;
    ctx.beginPath();
    for (let t = 0; t <= 42; t++) {
      const f = t / 42;
      const r = 6 + f * (cx - 8);
      const a = baseAngle + f * 3.8;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Concentric bright energy rings
  for (const r of [24, 52, 82, 108]) {
    ctx.strokeStyle = 'rgba(233,213,255,0.45)';
    ctx.lineWidth = 2.2;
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
  const vortexMap = buildVortexTexture();

  cachedPack = {
    bone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: boneTex.map,
      bumpMap: boneTex.bumpMap,
      bumpScale: 0.48,
      roughness: 0.78,
      metalness: 0.08,
    }),
    darkBone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: darkBoneTex.map,
      bumpMap: darkBoneTex.bumpMap,
      bumpScale: 0.52,
      roughness: 0.82,
      metalness: 0.1,
    }),
    chitin: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: chitinTex.map,
      bumpMap: chitinTex.bumpMap,
      bumpScale: 0.72,
      emissive: 0xffffff,
      emissiveMap: chitinTex.emissiveMap,
      emissiveIntensity: 0.75,
      roughness: 0.56,
      metalness: 0.18,
    }),
    obsidian: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: obsidianTex.map,
      bumpMap: obsidianTex.bumpMap,
      bumpScale: 0.85,
      emissive: 0xffffff,
      emissiveMap: obsidianTex.emissiveMap,
      emissiveIntensity: 0.92,
      roughness: 0.66,
      metalness: 0.16,
    }),
    sporeSac: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sporeMap,
      emissive: 0x9333ea,
      emissiveIntensity: 0.78,
      roughness: 0.2,
      metalness: 0.08,
    }),
    membrane: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: memMap,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.44,
      transparent: true,
      opacity: 0.42,
      roughness: 0.42,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    flesh: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: fleshMap,
      roughness: 0.46,
      metalness: 0.06,
      emissive: 0x3b0764,
      emissiveIntensity: 0.28,
    }),
    violetGlow: new THREE.MeshBasicMaterial({
      color: 0xe8baff,
    }),
    violetDeep: new THREE.MeshBasicMaterial({
      color: 0x9333ea,
    }),
    emberGlow: new THREE.MeshBasicMaterial({
      color: 0xfb923c,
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
  cachedPack.bone.userData.bakeTint = 0xc6bdb0;
  cachedPack.darkBone.userData.bakeTint = 0x8c8378;
  cachedPack.chitin.userData.bakeTint = 0x473e52;
  cachedPack.obsidian.userData.bakeTint = 0x352f3d;
  cachedPack.sporeSac.userData.bakeTint = 0xb86bff;
  cachedPack.membrane.userData.bakeTint = 0x7e4eb0;
  cachedPack.flesh.userData.bakeTint = 0x5c3c63;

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
