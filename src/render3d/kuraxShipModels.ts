import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ConceptMaterialPack, HeroBuilderKit } from './conceptShipModels';

export type KuraxShipBuilderFn = (
  unit: UnitDef,
  body: THREE.Group,
  mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
) => void;

/**
 * Shared organic materials for the Kurax Horde (cached lazily for reuse across meshes).
 * Visual language: calcified bone-gray carapace, bruised basalt chitin, violet-purple bioluminescence.
 * Zero rivets, zero hazard stripes, zero industrial gantry cranes.
 */
let _boneMat: THREE.MeshStandardMaterial | null = null;
let _chitinMat: THREE.MeshStandardMaterial | null = null;
let _violetGlowMat: THREE.MeshBasicMaterial | null = null;
let _membraneMat: THREE.MeshStandardMaterial | null = null;
let _sporeSacMat: THREE.MeshStandardMaterial | null = null;

function getBoneMat(): THREE.MeshStandardMaterial {
  if (!_boneMat) {
    _boneMat = new THREE.MeshStandardMaterial({
      color: 0xb8b0a4,
      roughness: 0.72,
      metalness: 0.14,
    });
  }
  return _boneMat;
}

function getChitinMat(): THREE.MeshStandardMaterial {
  if (!_chitinMat) {
    _chitinMat = new THREE.MeshStandardMaterial({
      color: 0x2b2236,
      roughness: 0.56,
      metalness: 0.28,
    });
  }
  return _chitinMat;
}

function getVioletGlowMat(): THREE.MeshBasicMaterial {
  if (!_violetGlowMat) {
    _violetGlowMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
    });
  }
  return _violetGlowMat;
}

function getMembraneMat(): THREE.MeshStandardMaterial {
  if (!_membraneMat) {
    _membraneMat = new THREE.MeshStandardMaterial({
      color: 0x5b21b6,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.68,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
  }
  return _membraneMat;
}

function getSporeSacMat(): THREE.MeshStandardMaterial {
  if (!_sporeSacMat) {
    _sporeSacMat = new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      emissive: 0xa855f7,
      emissiveIntensity: 0.62,
      roughness: 0.32,
      metalness: 0.12,
    });
  }
  return _sporeSacMat;
}

function addSymRibPair(
  body: THREE.Group,
  x: number,
  y: number,
  halfSpan: number,
  thickness: number,
  archHeight: number,
  mat: THREE.Material,
): void {
  for (const s of [-1, 1]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(halfSpan * 0.62, thickness, 6, 14, Math.PI * 0.85),
      mat,
    );
    rib.position.set(x, y + archHeight * 0.22, s * halfSpan * 0.46);
    rib.rotation.y = Math.PI * 0.5;
    rib.rotation.x = s * 0.48;
    rib.castShadow = true;
    body.add(rib);
  }
}

function addSymMandibles(
  body: THREE.Group,
  xStart: number,
  len: number,
  zSpread: number,
  thickness: number,
  mat: THREE.Material,
): void {
  for (const s of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.ConeGeometry(thickness, len, 6), mat);
    prong.position.set(xStart + len * 0.42, 0.2, s * zSpread);
    prong.rotation.z = -Math.PI * 0.5;
    prong.rotation.y = -s * 0.22;
    prong.castShadow = true;
    body.add(prong);
  }
}

function addVioletThrusters(
  body: THREE.Group,
  x: number,
  y: number,
  zOffsets: number[],
  r: number,
  glows: THREE.Mesh[],
): void {
  const glowMat = getVioletGlowMat();
  const chitin = getChitinMat();
  for (const z of zOffsets) {
    const bell = new THREE.Mesh(new THREE.ConeGeometry(r * 1.15, r * 1.6, 8), chitin);
    bell.position.set(x + r * 0.5, y, z);
    bell.rotation.z = Math.PI * 0.5;
    body.add(bell);
    const plume = new THREE.Mesh(new THREE.SphereGeometry(r * 0.78, 8, 8), glowMat);
    plume.scale.set(2.1, 0.85, 0.85);
    plume.position.set(x - r * 0.6, y, z);
    body.add(plume);
    glows.push(plume);
  }
}

/** Living calyx-citadel grown around the Kurax breach (Spore-Bloom Citadel). */
function buildKuraxBase(
  unit: UnitDef,
  body: THREE.Group,
  _mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  const bone = getBoneMat();
  const chitin = getChitinMat();
  const sac = getSporeSacMat();
  const mem = getMembraneMat();
  const glow = getVioletGlowMat();
  const r = unit.radius * 0.85;

  // Solid basalt-chitin calyx foundation so all 7 base hardpoints seat flush
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.24, 9, 18), chitin);
  plinth.position.set(0, 0, 0);
  plinth.receiveShadow = true;
  body.add(plinth);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.42, 2), sac);
  core.position.set(0, 6, 0);
  body.add(core);
  glows.push(core);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 2.8, 10, 32), glow);
  halo.rotation.x = Math.PI * 0.5;
  halo.position.set(0, 5, 0);
  body.add(halo);
  glows.push(halo);

  // 6 sweeping bone petals cradling the pulsing violet heart
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const petalGroup = new THREE.Group();
    petalGroup.rotation.y = ang;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(r * 0.55, 8, 14), bone);
    blade.position.set(r * 0.55, 4, 0);
    blade.rotation.z = 0.28;
    petalGroup.add(blade);
    const spine = new THREE.Mesh(new THREE.ConeGeometry(7, r * 0.6, 6), chitin);
    spine.position.set(r * 0.82, 11, 0);
    spine.rotation.z = -0.55;
    petalGroup.add(spine);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.48, 16), mem);
    sail.position.set(r * 0.48, 10, 0);
    petalGroup.add(sail);
    body.add(petalGroup);
  }
}

/** Layered basalt-and-bone orbital bunker dome (Carapace Bastion Dome). */
function buildKuraxBastion(
  unit: UnitDef,
  body: THREE.Group,
  _mats: ConceptMaterialPack,
  glows: THREE.Mesh[],
): void {
  const bone = getBoneMat();
  const chitin = getChitinMat();
  const sac = getSporeSacMat();
  const r = unit.radius * 0.86;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, 10, 12), chitin);
  base.position.y = 0;
  body.add(base);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), bone);
  dome.position.y = 4;
  body.add(dome);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.22, 10, 10), sac);
  eye.position.y = r * 0.52;
  body.add(eye);
  glows.push(eye);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(r * 0.52, 8, 9), bone);
    buttress.position.set(Math.cos(a) * r * 0.72, 3, Math.sin(a) * r * 0.72);
    buttress.rotation.y = -a;
    body.add(buttress);
  }
}

/** Standard organic living warship silhouette tailored by archetype. */
function buildOrganicHull(
  unit: UnitDef,
  body: THREE.Group,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
  opts: {
    ribCount?: number;
    mandibles?: boolean;
    riftRing?: boolean;
    carrierSacs?: boolean;
    webWings?: boolean;
    gullet?: boolean;
    monolith?: boolean;
    tendrils?: boolean;
    crownFrill?: boolean;
  } = {},
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;
  const thick = Math.max(1.8, Math.min(12, unit.length * 0.085));
  const bone = getBoneMat();
  const chitin = getChitinMat();
  const sac = getSporeSacMat();
  const mem = getMembraneMat();
  const glow = getVioletGlowMat();

  if (opts.monolith) {
    // Kel-Oss: fractured levitating monolith spire flanked by orbiting bone shards
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.35, hw * 0.55, L * 0.78, 8), chitin);
    spire.rotation.z = Math.PI * 0.5;
    spire.scale.set(1, 1, 0.72);
    spire.castShadow = true;
    body.add(spire);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(hw * 0.28, 1), glow);
    core.position.set(hl * 0.14, 0.6, 0);
    body.add(core);
    glows.push(core);
    // Broad carapace deck slab linking orbiting shards into the monolith
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L * 0.78, Math.max(4, hw * 0.22), W * 0.76), chitin);
    deck.position.set(-hl * 0.06, -hw * 0.08, 0);
    body.add(deck);
    for (const s of [-1, 1]) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(hw * 0.22, L * 0.54, 6), bone);
      shard.rotation.z = -Math.PI * 0.5;
      shard.position.set(hl * 0.08, 1.5, s * hw * 0.72);
      body.add(shard);
    }
    addVioletThrusters(body, -hl * 0.72, 0, [-hw * 0.28, 0, hw * 0.28], Math.max(1.6, hw * 0.16), glows);
    return;
  }

  // Symmetric organic bone-and-chitin primary hull
  const baseHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.94, 0],
        [hl * 0.68, hw * 0.56],
        [hl * 0.25, hw * 0.82],
        [-hl * 0.18, hw * 0.88],
        [-hl * 0.66, hw * 0.72],
        [-hl * 0.94, hw * 0.36],
        [-hl * 0.94, 0],
      ],
      thick,
      Math.max(0.5, thick * 0.22),
      Math.max(0.4, thick * 0.18),
    ),
    chitin,
  );
  baseHull.castShadow = true;
  baseHull.receiveShadow = true;
  body.add(baseHull);

  // Dorsal calcified bone ridge along the spine
  const dorsalSpine = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.78, 0],
        [hl * 0.35, hw * 0.34],
        [-hl * 0.3, hw * 0.42],
        [-hl * 0.76, hw * 0.22],
        [-hl * 0.76, 0],
      ],
      thick * 0.75,
      Math.max(0.35, thick * 0.14),
      Math.max(0.35, thick * 0.14),
    ),
    bone,
  );
  dorsalSpine.position.y = thick * 0.52;
  dorsalSpine.castShadow = true;
  body.add(dorsalSpine);

  // Glowing violet neural vein along dorsal midline
  const vein = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.62, thick * 0.22, Math.max(0.5, hw * 0.14)),
    glow,
  );
  vein.position.set(0, thick * 0.92, 0);
  body.add(vein);
  glows.push(vein);

  // Sweeping skeletal rib arches
  const ribCount = opts.ribCount ?? (unit.shipClass === 'capital' ? 5 : unit.shipClass === 'cruiser' ? 3 : 2);
  for (let i = 0; i < ribCount; i++) {
    const t = ribCount === 1 ? 0 : i / (ribCount - 1);
    const rx = hl * (0.48 - t * 0.98);
    const span = W * (0.72 + Math.sin(t * Math.PI) * 0.28);
    addSymRibPair(body, rx, thick * 0.3, span * 0.45, Math.max(0.45, thick * 0.16), thick * 0.7, bone);
  }

  // Forward pincer mandibles
  if (opts.mandibles) {
    addSymMandibles(body, hl * 0.62, L * 0.32, hw * 0.42, Math.max(0.7, hw * 0.14), bone);
  }

  // Vertical torus rift-ring (Zul-Trax interdictor)
  if (opts.riftRing) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(hw * 0.72, Math.max(0.9, thick * 0.22), 10, 28),
      bone,
    );
    ring.rotation.y = Math.PI * 0.5;
    ring.position.set(hl * 0.08, thick * 0.85, 0);
    body.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(hw * 0.58, 20), mem);
    disc.rotation.y = Math.PI * 0.5;
    disc.position.set(hl * 0.08, thick * 0.85, 0);
    body.add(disc);
    glows.push(disc);
  }

  // Bulbous purple spore-womb sacs for hive carriers (Gor-Trax / Thrax-Vec)
  if (opts.carrierSacs) {
    for (const s of [-1, 1]) {
      for (const xo of [-0.28, 0.06, 0.36]) {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.22, 10, 8), sac);
        pod.scale.set(1.35, 0.82, 0.92);
        pod.position.set(hl * xo, thick * 0.52, s * hw * 0.54);
        body.add(pod);
        glows.push(pod);
      }
    }
  }

  // Translucent violet membrane web wings (Mor-Oss / Zan)
  if (opts.webWings) {
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.62, hw * 0.9), mem);
      wing.rotation.x = -Math.PI * 0.5;
      wing.position.set(-hl * 0.06, thick * 0.22, s * hw * 0.68);
      body.add(wing);
      const spar = new THREE.Mesh(new THREE.BoxGeometry(L * 0.14, thick * 0.25, hw * 0.92), bone);
      spar.position.set(hl * 0.14, thick * 0.25, s * hw * 0.66);
      body.add(spar);
    }
  }

  // Glowing volcanic violet vortex gullet (Gor-Maw)
  if (opts.gullet) {
    const maw = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.38, 12, 10), glow);
    maw.scale.set(1.2, 0.65, 0.95);
    maw.position.set(hl * 0.68, thick * 0.25, 0);
    body.add(maw);
    glows.push(maw);
  }

  // Brood-Seer Synapse Ark crown frill
  if (opts.crownFrill) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.28, 12, 12), glow);
    orb.position.set(hl * 0.05, thick * 1.45, 0);
    body.add(orb);
    glows.push(orb);
    const frill = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.55, thick * 0.18, 8, 20, Math.PI * 1.25), bone);
    frill.position.set(-hl * 0.18, thick * 1.2, 0);
    frill.rotation.z = Math.PI * 0.88;
    body.add(frill);
  }

  // Trailing organic tendril fins
  if (opts.tendrils) {
    for (const s of [-1, 1]) {
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(Math.max(0.5, hw * 0.09), L * 0.36, 5), mem);
      tendril.rotation.z = Math.PI * 0.5;
      tendril.position.set(-hl * 0.86, 0.2, s * hw * 0.38);
      body.add(tendril);
    }
  }

  const thrZ =
    unit.isStarfighter
      ? [0]
      : unit.shipClass === 'capital'
        ? [-hw * 0.42, -hw * 0.14, hw * 0.14, hw * 0.42]
        : [-hw * 0.28, 0, hw * 0.28];
  addVioletThrusters(
    body,
    -hl * 0.86,
    thick * 0.25,
    thrZ,
    Math.max(0.75, hw * (unit.isStarfighter ? 0.24 : 0.13)),
    glows,
  );
}

/** Shared deck height for seated rotating turrets matching Kurax dorsal spines. */
export function getKuraxShipTurretDeckY(unitId: string): number | null {
  switch (unitId) {
    case 'kurax_base':
      return 12.5;
    case 'defense_station_kurax':
      return 9.2;
    case 'vor_oss':
    case 'gor_trax':
    case 'kel_rax':
    case 'thrax_vec':
    case 'mal_oss':
    case 'vex_vec':
    case 'mor_oss':
    case 'sil_rax':
    case 'gor_maw':
    case 'kel_oss':
      return 7.8;
    case 'vor_kath':
    case 'khor_vec':
    case 'zul_trax':
    case 'gor_eth':
    case 'vex':
    case 'mor_yik':
    case 'kel_vec':
    case 'oss_hull':
    case 'mal_gor':
    case 'zan_vec':
      return 5.2;
    case 'kel_rak_corv':
    case 'thrax':
    case 'mor_vec':
    case 'zan':
    case 'chor':
    case 'sil':
    case 'kel':
    case 'oss':
      return 3.2;
    default:
      return null;
  }
}

export const KURAX_SHIP_BUILDERS: Record<string, KuraxShipBuilderFn> = {
  kurax_base: (u, b, m, g) => buildKuraxBase(u, b, m, g),
  defense_station_kurax: (u, b, m, g) => buildKuraxBastion(u, b, m, g),
  kurax_command_ship: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 4, crownFrill: true, mandibles: true }),

  // Sheet 1 — Light fleet & harvesters
  vor_ket: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 1, mandibles: true }),
  gor_val: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2, carrierSacs: true }),
  kel_rak_corv: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2, mandibles: true }),
  thrax: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2, webWings: true, tendrils: true }),
  mor_vec: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, mandibles: true }),
  zan: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2, webWings: true }),
  chor: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2, mandibles: true }),
  sil: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2 }),
  kel: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 2, carrierSacs: true }),
  oss: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, tendrils: true }),

  // Sheet 2 — Frigates, destroyers & cruisers
  vor_kath: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, mandibles: true }),
  khor_vec: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, gullet: true }),
  zul_trax: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, riftRing: true }),
  gor_eth: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, webWings: true }),
  vex: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 4, mandibles: true }),
  mor_yik: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, carrierSacs: true }),
  kel_vec: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 4 }),
  oss_hull: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 4, tendrils: true }),
  mal_gor: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 3, gullet: true, mandibles: true }),
  zan_vec: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 4, riftRing: true }),

  // Sheet 3 — Capitals & leviathans
  vor_oss: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, mandibles: true, crownFrill: true }),
  gor_trax: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, carrierSacs: true }),
  kel_rax: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, mandibles: true, gullet: true }),
  thrax_vec: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, carrierSacs: true, webWings: true }),
  mal_oss: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, mandibles: true, tendrils: true }),
  vex_vec: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 6, crownFrill: true, gullet: true }),
  mor_oss: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 4, webWings: true, tendrils: true }),
  sil_rax: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, riftRing: true }),
  gor_maw: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { ribCount: 5, gullet: true, mandibles: true }),
  kel_oss: (u, b, _m, g, k) => buildOrganicHull(u, b, g, k, { monolith: true }),
};
