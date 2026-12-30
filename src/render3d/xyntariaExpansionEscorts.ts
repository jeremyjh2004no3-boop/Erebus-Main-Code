import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ConceptMaterialPack, HeroBuilderKit } from './conceptShipModels';
import {
  addFighterCanopy,
  addIntakeScoop,
  addMultiCellVlsPod,
  addPlasmaPod,
  addTurretPlinth,
  armoredDrum,
  box,
  cyberBridge,
  cyl,
  ringXZ,
  ringYZ,
  sidePlate,
  type XyntariaShipBuilderFn,
} from './xyntariaShipModels';

/**
 * 8. AEGIS RING CORVETTE (aegis_ring_corvette)
 * Shield-Halo Escort: bright horizontal forward-swept glowing emerald torus halo
 * cradling a sleek pointed central hull & twin swept side thruster pods.
 */
function buildAegisRingCorvette(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Forward horizontal glowing emerald shield halo ring extending visibly ahead of nose
  const rx = hl * 0.25;
  const ringR = hw * 0.82;
  ringXZ(body, ringR, 1.45, rx, -0.2, 0, m.hullDark, 36);
  const haloGlow = ringXZ(body, ringR, 1.05, rx, 0.72, 0, m.energyAccent, 36);
  const haloBot = ringXZ(body, ringR, 0.90, rx, -0.82, 0, m.energyAccent, 36);
  glows.push(haloGlow, haloBot);

  // Structural horizontal cross-arm bracing the ring cleanly into central hull & side pods
  box(body, 4.4, 1.7, ringR * 1.96, hl * 0.02, 0, 0, m.hullDark);
  box(body, L * 0.24, 1.5, 3.6, hl * 0.02, 0, 0, m.hull);

  // Sleek pointed central fuselage stopping mid-ring so the glowing emerald front arc shines open
  const coreHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.56, hw * 0.06],
        [hl * 0.20, hw * 0.28],
        [-hl * 0.20, hw * 0.44],
        [-hl * 0.84, hw * 0.34],
        [-hl * 0.94, 0],
      ],
      3.4,
      0.55,
      0.45,
    ),
    m.hull,
  );
  coreHull.position.y = 0.65;
  body.add(coreHull);

  // Raised dorsal bridge carapace + forward cockpit visor + PD turret plinth (-2, 0) + ventral keel
  kit.addVentralKeel(body, L * 0.56, 1.6, hw * 0.44, -hl * 0.14, -1.05);
  addFighterCanopy(body, hl * 0.14, 2.35, 0, 6.2, 3.1, 1.6, m, glows);
  addTurretPlinth(body, -2, 2.5, 0, 1.7, 1.1, m);

  // Twin swept armored side thruster pods anchored to the aft half of the ring
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.22, hw * 0.62],
        [-hl * 0.12, hw * 0.94],
        [-hl * 0.72, hw * 0.84],
        [-hl * 0.80, hw * 0.40],
      ],
      s,
      2.8,
      0.45,
      0.3,
      m.hullDark,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.06, hw * 0.60],
        [-hl * 0.16, hw * 0.82],
        [-hl * 0.60, hw * 0.74],
        [-hl * 0.62, hw * 0.44],
      ],
      s,
      1.1,
      0.2,
      1.8,
      m.accent,
    );
    addIntakeScoop(body, hl * 0.02, 0.2, s * hw * 0.72, 4.8, 1.8, 2.4, m, glows);
    const podFin = box(body, 5.2, 2.4, 0.44, -hl * 0.56, 2.5, s * hw * 0.74, m.hullDark);
    podFin.rotation.x = s * 0.34;
    const emitter = box(body, 2.2, 1.0, 1.4, hl * 0.74, 0.0, s * hw * 0.68, m.trim);
    emitter.rotation.y = s * 0.65;
    addTurretPlinth(body, -8, 2.35, s * 10, 1.85, 1.1, m);
    kit.addEngine(body, -hl * 0.82, 0.2, s * hw * 0.56, 1.75, 4.2);
  }
  kit.addEngine(body, -hl * 0.90, 0.4, 0, 1.8, 4.4);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 3.8, 3.8, -hl * 0.44, 2.38, 0);
  kit.addDecalPlate(body, kit.getHullId('CT-21', 'AEGIS'), 5.2, 2.2, -hl * 0.68, 2.38, 0);
}

/**
 * 9. PRISM DART FRIGATE (prism_dart)
 * Refractive Lance Frigate: razor-faceted diamond hull with split twin needle
 * prows framing an exposed glowing emerald prism octahedron + swept delta wings.
 */
function buildPrismDartFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Main faceted diamond aft-to-mid hull recessed cleanly behind the open prism cleft
  const mainBody = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.08, hw * 0.34],
        [-hl * 0.28, hw * 0.98],
        [-hl * 0.74, hw * 0.78],
        [-hl * 0.94, hw * 0.32],
        [-hl * 0.94, 0],
      ],
      4.2,
      0.72,
      0.62,
    ),
    m.hull,
  );
  body.add(mainBody);

  // Exposed glowing emerald crystal prism suspended inside open V-cleft between needle fangs
  box(body, L * 0.18, 1.4, hw * 0.22, hl * 0.18, -0.8, 0, m.deck);
  const prism = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 0), m.energyAccent);
  prism.scale.set(1.65, 0.82, 0.88);
  prism.position.set(hl * 0.40, 1.0, 0);
  body.add(prism);
  glows.push(prism);
  ringXZ(body, 3.8, 0.42, hl * 0.40, 0.95, 0, m.trim, 16);

  // Armored dorsal spine & fighter canopy
  const dorsal = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.10, hw * 0.16],
        [-hl * 0.24, hw * 0.34],
        [-hl * 0.76, hw * 0.30],
        [-hl * 0.82, 0],
      ],
      1.7,
      0.3,
      0.22,
    ),
    m.hullDark,
  );
  dorsal.position.y = 2.3;
  body.add(dorsal);
  addFighterCanopy(body, -hl * 0.04, 3.25, 0, 8.2, 3.6, 1.85, m, glows);

  for (const s of [-1, 1] as const) {
    // Split twin sharp forward needle fangs with wide open V-gap framing the emerald prism
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.11],
        [hl * 0.90, hw * 0.19],
        [hl * 0.08, hw * 0.42],
        [hl * 0.08, hw * 0.22],
        [hl * 0.68, hw * 0.15],
      ],
      s,
      3.0,
      0.56,
      0.1,
      m.hull,
    );
    const prowLine = box(body, L * 0.40, 0.36, 0.52, hl * 0.54, 1.65, s * hw * 0.20, m.energyAccent);
    prowLine.rotation.y = s * -0.14;
    glows.push(prowLine);

    // Swept delta wing top plates + leading-edge glow conduits + canted vertical fins
    sidePlate(
      body,
      kit,
      [
        [-hl * 0.04, hw * 0.34],
        [-hl * 0.28, hw * 0.94],
        [-hl * 0.66, hw * 0.72],
        [-hl * 0.52, hw * 0.32],
      ],
      s,
      1.2,
      0.22,
      2.2,
      m.accent,
    );
    const wingGlow = box(body, L * 0.26, 0.38, 0.62, -hl * 0.20, 2.65, s * hw * 0.62, m.energyAccent);
    wingGlow.rotation.y = s * -0.58;
    glows.push(wingGlow);

    const fin = box(body, 7.8, 3.8, 0.62, -hl * 0.70, 2.9, s * hw * 0.36, m.hullDark);
    fin.rotation.x = s * 0.38;

    // Wing laser turret plinths matching (-8, ±10)
    addTurretPlinth(body, -8, 2.85, s * 10, 2.2, 1.2, m);

    kit.addEngine(body, -hl * 0.92, 0.1, s * hw * 0.22, 1.95, 5.2);
  }
  kit.addEngine(body, -hl * 0.96, 0.4, 0, 2.2, 5.6);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 4.8, 4.8, -hl * 0.48, 3.28, 0);
}

/**
 * 10. SPORE CUTTER (spore_cutter)
 * Twin-Boom Breacher: parallel heavy twin catamaran cutter arms connected aft
 * by a thick armored bridge yoke, with glowing emerald conduits along the inner walls.
 */
function buildSporeCutter(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Aft armored cross-bridge yoke joining twin parallel booms cleanly (x = -hl * 0.36)
  const bridgeYoke = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [-hl * 0.04, hw * 0.74],
        [-hl * 0.62, hw * 0.78],
        [-hl * 0.84, hw * 0.48],
        [-hl * 0.84, 0],
      ],
      4.2,
      0.62,
      0.52,
    ),
    m.hullDark,
  );
  body.add(bridgeYoke);

  // Raised bridge dome + sleek forward command canopy + aft torpedo turret plinth (-14, 0) on bridge yoke
  box(body, L * 0.24, 1.6, hw * 0.62, -hl * 0.34, 2.5, 0, m.hull);
  box(body, 5.4, 1.4, hw * 1.15, hl * 0.10, -0.9, 0, m.hullDark);
  addFighterCanopy(body, -hl * 0.24, 3.35, 0, 5.6, 2.8, 1.35, m, glows);
  addTurretPlinth(body, -14, 3.1, 0, 2.4, 1.3, m);

  // Parallel twin forward cutter booms
  for (const s of [-1, 1] as const) {
    const bz = s * hw * 0.56;
    const boom = new THREE.Mesh(
      kit.makeExtrudedPolyXZ(
        [
          [hl * 0.96, s * hw * 0.34],
          [hl * 0.96, s * hw * 0.78],
          [hl * 0.64, s * hw * 0.86],
          [-hl * 0.88, s * hw * 0.84],
          [-hl * 0.94, s * hw * 0.36],
          [-hl * 0.64, s * hw * 0.30],
        ],
        4.4,
        0.65,
      ),
      m.hull,
    );
    body.add(boom);

    // Upper armored rib plates, thermal emitter lens cones & side cheek nacelle with intake scoop
    box(body, L * 0.74, 1.1, hw * 0.34, hl * 0.04, 2.5, bz, m.hullDark);
    box(body, L * 0.16, 0.9, hw * 0.38, hl * 0.62, 2.7, bz, m.trim);
    box(body, L * 0.32, 3.6, hw * 0.26, -hl * 0.42, 0.2, s * hw * 0.88, m.accent);
    addIntakeScoop(body, -hl * 0.12, 0.4, s * hw * 0.88, 5.4, 2.0, 2.2, m, glows);
    cyl(body, 0.68, 0.92, 2.8, 8, hl * 0.94, 0.2, bz, m.turretMetal, Math.PI / 2);
    const lens = cyl(body, 0.55, 0.45, 1.2, 8, hl * 0.99, 0.2, bz, m.energyAccent, Math.PI / 2);
    glows.push(lens);

    // Bright emerald cutter conduits along inner faces + recessed nose emitter slit
    const innerConduit = box(body, L * 0.70, 1.5, 0.95, hl * 0.12, 0.2, s * hw * 0.31, m.energyAccent);
    const dorsalStrip = box(body, L * 0.54, 0.42, 0.75, hl * 0.14, 3.1, bz, m.energyAccent);
    const innerNoseGlow = box(body, 4.2, 1.8, 0.95, hl * 0.84, 0.2, s * hw * 0.33, m.energyAccent);
    glows.push(innerConduit, dorsalStrip, innerNoseGlow);

    kit.addEngine(body, -hl * 0.92, 0.2, bz, 1.9, 4.8);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 4.2, 4.2, -hl * 0.42, 3.35, 0);
  kit.addDecalPlate(body, kit.getHullId('CT-22', 'SPORE'), 5.0, 2.2, -hl * 0.55, 3.08, hw * 0.56);
}

/**
 * 11. BASTION SCYTHE FRIGATE (bastion_scythe)
 * Crescent Assault Frigate: heavy armored central fuselage flanked by striking
 * forward-swept inward-curving crescent scythe wing blades.
 */
function buildBastionScytheFrigate(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Sleek tapered central armored dart fuselage
  const coreHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.92, hw * 0.08],
        [hl * 0.34, hw * 0.32],
        [-hl * 0.36, hw * 0.38],
        [-hl * 0.94, hw * 0.26],
        [-hl * 0.94, 0],
      ],
      5.0,
      0.8,
      0.68,
    ),
    m.hull,
  );
  body.add(coreHull);

  // Raised dorsal armored turret deck & glowing emerald central nose vent
  box(body, L * 0.44, 2.1, hw * 0.38, -hl * 0.18, 3.2, 0, m.hullDark);
  const coreVisor = box(body, L * 0.20, 0.68, hw * 0.22, hl * 0.24, 2.95, 0, m.energyAccent);
  glows.push(coreVisor);
  addTurretPlinth(body, -8, 4.2, 0, 2.7, 1.4, m);

  for (const s of [-1, 1] as const) {
    // Open-channel swept-forward inward-curving crescent scythe wing blades
    sidePlate(
      body,
      kit,
      [
        [-hl * 0.22, hw * 0.34],
        [-hl * 0.02, hw * 0.66],
        [hl * 0.32, hw * 0.92],
        [hl * 0.78, hw * 0.56],
        [hl * 0.84, hw * 0.46],
        [hl * 0.32, hw * 1.00],
        [-hl * 0.30, hw * 0.88],
        [-hl * 0.52, hw * 0.36],
      ],
      s,
      2.8,
      0.52,
      0.15,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.64, hw * 0.64],
        [hl * 0.32, hw * 0.92],
        [-hl * 0.22, hw * 0.80],
        [-hl * 0.08, hw * 0.62],
      ],
      s,
      1.1,
      0.22,
      1.6,
      m.accent,
    );
    // Glowing green razor rim along the outer scythe elbow
    const bladeGlow = box(body, L * 0.28, 0.44, 0.72, hl * 0.56, 1.8, s * hw * 0.76, m.energyAccent);
    bladeGlow.rotation.y = s * 0.54;
    glows.push(bladeGlow);

    // Ion cannon elbow turret plinths at (4, ±13) on forward shoulder root
    addTurretPlinth(body, 4, 2.2, s * 13, 2.35, 1.2, m);

    // Sleek aft nacelle pods tucked behind the crescent wing root so the front channel stays wide open
    addIntakeScoop(body, -hl * 0.54, 0.3, s * hw * 0.50, 7.6, 2.8, 3.8, m, glows);
    kit.addEngine(body, -hl * 0.82, 0.3, s * hw * 0.48, 2.1, 5.2);
    kit.addEngine(body, -hl * 0.92, 0.2, s * hw * 0.18, 1.9, 4.8);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 4.8, 4.8, -hl * 0.54, 2.75, 0);
}

/**
 * 12. CONDUIT CRUISER (conduit_cruiser)
 * Axial Plasma Cruiser: long cylindrical glowing emerald plasma core tube
 * encircled by 4 thick octagonal armored collar rings + aft bridge & flank nacelles.
 */
function buildConduitCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Aft armored engineering/command block (x = -hl * 0.96 .. -hl * 0.28)
  const aftHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [-hl * 0.24, hw * 0.64],
        [-hl * 0.46, hw * 0.96],
        [-hl * 0.88, hw * 0.94],
        [-hl * 0.98, hw * 0.56],
        [-hl * 0.98, 0],
      ],
      8.8,
      1.1,
      0.95,
    ),
    m.hull,
  );
  body.add(aftHull);

  // Full-length axial dark armor backbone + glowing emerald core cylinder tube
  cyl(body, hw * 0.26, hw * 0.26, L * 0.74, 12, hl * 0.16, 0, 0, m.deck, Math.PI / 2);
  const coreTube = cyl(body, hw * 0.19, hw * 0.19, L * 0.70, 12, hl * 0.18, 0, 0, m.energyAccent, Math.PI / 2);
  glows.push(coreTube);

  // Longitudinal framing rails bracing the 4 collars cleanly
  for (const sy of [-1, 1] as const) {
    box(body, L * 0.66, 1.4, 2.2, hl * 0.16, sy * hw * 0.34, 0, m.hullDark);
  }
  for (const sz of [-1, 1] as const) {
    box(body, L * 0.66, 2.0, 1.6, hl * 0.16, 0, sz * hw * 0.34, m.hullDark);
  }

  // 4 Thick octagonal armored collar rings spaced cleanly along the plasma conduit
  const collarXs = [-hl * 0.20, hl * 0.16, hl * 0.52, hl * 0.86];
  for (let i = 0; i < collarXs.length; i++) {
    const cx = collarXs[i];
    const r = i === 3 ? hw * 0.40 : hw * 0.46;
    cyl(body, r, r, 5.4, 8, cx, 0, 0, m.hull, Math.PI / 2);
    cyl(body, r * 1.05, r * 1.05, 1.6, 8, cx, 0, 0, m.trim, Math.PI / 2);
    const colGlow = ringYZ(body, r * 0.92, 0.58, cx + 2.8, 0, 0, m.energyAccent, 16);
    glows.push(colGlow);
  }
  // Hexagonal glowing forward plasma muzzle aperture
  const muzzle = ringYZ(body, hw * 0.28, 0.75, hl * 0.94, 0, 0, m.energyAccent, 12);
  glows.push(muzzle);

  // Turret plinth on top of aft collar bridge platform (-12, 0) + shoulder turrets (-24, ±11)
  box(body, 9.0, 2.8, 8.2, -12, hw * 0.36, 0, m.hullDark);
  addTurretPlinth(body, -12, hw * 0.36 + 1.4, 0, 2.4, 1.3, m);

  for (const s of [-1, 1] as const) {
    box(body, L * 0.28, 5.6, hw * 0.32, -hl * 0.56, 0.6, s * hw * 0.72, m.hullDark);
    const podGlow = box(body, L * 0.22, 1.0, 1.0, -hl * 0.56, 1.2, s * hw * 0.92, m.energyAccent);
    glows.push(podGlow);
    addTurretPlinth(body, -24, 3.8, s * 11, 2.8, 1.5, m);

    kit.addEngine(body, -hl * 0.98, 1.4, s * hw * 0.52, 2.5, 5.8);
    kit.addEngine(body, -hl * 0.98, -1.4, s * hw * 0.26, 2.2, 5.2);
  }
  cyberBridge(body, -hl * 0.68, 4.6, 0, 1.05, m, glows);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 6.6, 6.6, -hl * 0.42, 4.45, 0);
  kit.addDecalPlate(body, kit.getHullId('CA-12', 'CONDUIT'), 8.8, 4.0, -hl * 0.20, hw * 0.47, 0);
}

/**
 * 13. WEDGE BREAKER CRUISER (wedge_breaker)
 * VLS Ramming Cruiser: blunt faceted diamond-wedge ram prow with bright glowing
 * green chin emitter tapering into a spine packed with dorsal VLS missile cells.
 */
function buildWedgeBreakerCruiser(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Blunt faceted chisel-wedge prow & heavy spine hull
  const mainHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.98, hw * 0.42],
        [hl * 0.72, hw * 0.92],
        [hl * 0.26, hw * 0.54],
        [-hl * 0.42, hw * 0.58],
        [-hl * 0.56, hw * 0.98],
        [-hl * 0.96, hw * 0.94],
        [-hl, hw * 0.48],
        [-hl, 0],
      ],
      8.2,
      1.15,
      1.0,
    ),
    m.hull,
  );
  body.add(mainHull);

  // Blunt wedge bow armor cap + glowing emerald lower chin emitter strip
  box(body, 6.5, 4.2, hw * 0.96, hl * 0.88, 0.4, 0, m.hullDark);
  const chinGlow = box(body, 4.6, 1.4, hw * 0.86, hl * 0.94, -2.0, 0, m.energyAccent);
  glows.push(chinGlow);
  addTurretPlinth(body, 30, 4.1, 0, 3.6, 1.8, m);

  // Central armored spine divider + aft fortress bridge block
  box(body, L * 0.58, 2.8, hw * 0.26, -hl * 0.08, 4.8, 0, m.hullDark);
  box(body, L * 0.24, 4.2, hw * 0.72, -hl * 0.62, 5.2, 0, m.hullDark);
  addTurretPlinth(body, -26, 7.2, 0, 2.4, 1.3, m);
  cyberBridge(body, -hl * 0.74, 7.0, 0, 1.05, m, glows);

  // Twin long dorsal multi-cell VLS missile silo banks along mid-hull (-4, ±10)
  for (const s of [-1, 1] as const) {
    addMultiCellVlsPod(body, -4, 4.5, s * 10, L * 0.36, hw * 0.38, 2.4, 2, 5, m, glows);

    // Flared aft thruster sponsons with glowing green vent grilles
    box(body, L * 0.28, 5.8, hw * 0.42, -hl * 0.74, 0.8, s * hw * 0.74, m.hullDark);
    const ventGrille = box(body, L * 0.14, 2.6, hw * 0.32, -hl * 0.56, 2.0, s * hw * 0.78, m.energyAccent);
    glows.push(ventGrille);
    kit.addWindowStrip(body, -hl * 0.14, 1.0, s * hw * 0.58, L * 0.30, 6, 0.62);

    kit.addEngine(body, -hl * 0.98, 1.2, s * hw * 0.68, 2.8, 6.4);
    kit.addEngine(body, -hl * 0.98, -0.8, s * hw * 0.28, 2.5, 5.8);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 7.2, 7.2, hl * 0.52, 4.18, 0);
  kit.addDecalPlate(body, kit.getHullId('CG-13', 'BREAKER'), 9.2, 4.2, hl * 0.74, 4.18, 0);
}

/**
 * 14. TALON GUNSHIP (talon_gunship)
 * Pincer Strike Corvette: twin curved forward mandible pincers + sleek gunship
 * canopy + tall central dorsal tail fin + swept wings with prominent outboard cannon pods.
 */
function buildTalonGunship(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Muscular central gunship fuselage + swept wing body
  const mainHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.52, hw * 0.26],
        [hl * 0.14, hw * 0.56],
        [-hl * 0.36, hw * 0.96],
        [-hl * 0.78, hw * 0.62],
        [-hl * 0.92, hw * 0.24],
        [-hl * 0.92, 0],
      ],
      3.8,
      0.55,
      0.45,
    ),
    m.hull,
  );
  body.add(mainHull);

  // Armored forward gunship cockpit canopy + tall central dorsal stabilizer fin + ventral keel
  kit.addVentralKeel(body, L * 0.58, 1.7, hw * 0.44, -hl * 0.12, -1.9);
  addFighterCanopy(body, hl * 0.18, 2.35, 0, 7.4, 3.6, 1.85, m, glows);
  const dorsalFin = box(body, L * 0.34, 5.2, 0.72, -hl * 0.54, 4.0, 0, m.hullDark);
  dorsalFin.rotation.z = 0.26;
  const finTrim = box(body, L * 0.24, 0.55, 0.78, -hl * 0.56, 6.4, 0, m.energyAccent);
  finTrim.rotation.z = 0.26;
  glows.push(finTrim);

  // Recessed central mandible VLS missile salvo bay at (12, 0)
  box(body, 6.4, 1.6, 3.6, hl * 0.44, 0.4, 0, m.deck);
  addMultiCellVlsPod(body, hl * 0.52, 0.85, 0, 4.6, 2.8, 1.15, 2, 3, m, glows);
  const noseSensor = box(body, 2.4, 0.85, 2.2, hl * 0.54, 0.6, 0, m.energyAccent);
  glows.push(noseSensor);

  for (const s of [-1, 1] as const) {
    // Aggressive inward-curving twin forward mandible pincers (+hl*0.99)
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.16],
        [hl * 0.72, hw * 0.42],
        [hl * 0.18, hw * 0.46],
        [hl * 0.18, hw * 0.24],
        [hl * 0.64, hw * 0.26],
      ],
      s,
      2.6,
      0.45,
      0.1,
      m.hullDark,
    );
    const pincerEdge = box(body, L * 0.28, 0.4, 0.62, hl * 0.62, 1.45, s * hw * 0.32, m.energyAccent);
    pincerEdge.rotation.y = s * 0.24;
    glows.push(pincerEdge);

    // Swept outboard wing cannon pods, canted wingtip fins & long forward gun barrels (hardpoints x=6, z=±12)
    box(body, L * 0.34, 2.0, 3.4, -hl * 0.10, 0.6, s * 12, m.hullDark);
    addPlasmaPod(body, 2.2, 0.6, s * 12, 8.2, 1.15, 7.6, 0.42, m, glows);
    addIntakeScoop(body, hl * 0.04, 0.3, s * hw * 0.44, 6.2, 2.0, 2.6, m, glows);
    const tipFin = box(body, 5.4, 2.5, 0.46, -hl * 0.38, 1.85, s * hw * 0.92, m.hullDark);
    tipFin.rotation.x = s * 0.42;

    kit.addEngine(body, -hl * 0.88, 0.3, s * hw * 0.24, 1.85, 4.6);
  }
  kit.addEngine(body, -hl * 0.92, 0.5, 0, 1.9, 4.8);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 4.2, 4.2, -hl * 0.36, 1.96, -hw * 0.42);
  kit.addDecalPlate(body, kit.getHullId('CT-23', 'TALON'), 5.0, 2.2, -hl * 0.36, 1.96, hw * 0.42);
}

/**
 * 15. RELAY MONITOR (relay_monitor)
 * Tri-Ring EMP Frigate: blunt forward sensor pod linked via exposed axial shaft
 * to an armored aft command-and-engine block, encircled by 3 bright parallel vertical rings (ringYZ).
 */
function buildRelayMonitor(
  unit: UnitDef,
  body: THREE.Group,
  m: ConceptMaterialPack,
  glows: THREE.Mesh[],
  kit: HeroBuilderKit,
): void {
  const L = unit.length;
  const W = unit.width;
  const hl = L * 0.5;
  const hw = W * 0.5;

  // Exposed axial spine shaft spanning forward sensor pod to aft engineering block
  cyl(body, 2.8, 2.8, L * 0.72, 10, hl * 0.04, 0, 0, m.hullDark, Math.PI / 2);
  const coreShaft = cyl(body, 1.5, 1.5, L * 0.64, 10, hl * 0.04, 0, 0, m.energyAccent, Math.PI / 2);
  glows.push(coreShaft);
  box(body, L * 0.62, 1.6, 2.6, hl * 0.04, -2.2, 0, m.hull);

  // Blunt armored forward sensor/disruptor pod (x = +hl * 0.76)
  armoredDrum(body, hl * 0.76, 0, 0, hw * 0.34, 8.2, 8, m, glows);
  box(body, 11.2, 5.8, hw * 0.74, hl * 0.76, 0, 0, m.hull);
  const noseLens = ringYZ(body, 3.0, 0.75, hl * 0.94, 0, 0, m.energyAccent, 16);
  glows.push(noseLens);

  // 3 Bright parallel vertical rings encircling the axial shaft (ringYZ)
  for (const rx of [hl * 0.34, hl * 0.08, -hl * 0.18]) {
    ringYZ(body, hw * 0.56, 1.45, rx, 0, 0, m.hullDark, 28, 10);
    const vGlow = ringYZ(body, hw * 0.52, 0.92, rx, 0, 0, m.energyAccent, 28, 10);
    glows.push(vGlow);
    // Quad radial spokes physically grounding each vertical ring to the axial shaft
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const strut = box(body, 2.2, hw * 0.52, 1.35, rx, Math.cos(a) * hw * 0.28, Math.sin(a) * hw * 0.28, m.trim);
      strut.rotation.x = a;
    }
  }

  // Heavy armored aft command & engine block (x = -hl * 0.64)
  const aftBlock = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [-hl * 0.34, hw * 0.56],
        [-hl * 0.54, hw * 0.96],
        [-hl * 0.92, hw * 0.92],
        [-hl, hw * 0.48],
        [-hl, 0],
      ],
      7.4,
      1.0,
      0.85,
    ),
    m.hull,
  );
  body.add(aftBlock);

  box(body, L * 0.28, 2.4, hw * 0.62, -hl * 0.62, 4.4, 0, m.hullDark);
  // Dual centerline aft turret plinths matching (-14, 0) and (-24, 0)
  addTurretPlinth(body, -14, 5.5, 0, 2.4, 1.3, m);
  addTurretPlinth(body, -24, 5.5, 0, 2.2, 1.2, m);

  for (const s of [-1, 1] as const) {
    box(body, L * 0.24, 4.2, hw * 0.28, -hl * 0.64, 0.4, s * hw * 0.78, m.accent);
    kit.addEngine(body, -hl * 0.98, 0.6, s * hw * 0.48, 2.3, 5.4);
    kit.addEngine(body, -hl * 0.98, -0.4, s * hw * 0.20, 2.0, 4.8);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 5.4, 5.4, hl * 0.76, 4.18, 0);
  kit.addDecalPlate(body, kit.getHullId('EW-15', 'RELAY'), 7.2, 3.6, -hl * 0.76, 5.65, 0);
}

export const XYNTARIA_ESCORT_EXPANSION_BUILDERS: Record<string, XyntariaShipBuilderFn> = {
  aegis_ring_corvette: buildAegisRingCorvette,
  prism_dart: buildPrismDartFrigate,
  spore_cutter: buildSporeCutter,
  bastion_scythe: buildBastionScytheFrigate,
  conduit_cruiser: buildConduitCruiser,
  wedge_breaker: buildWedgeBreakerCruiser,
  talon_gunship: buildTalonGunship,
  relay_monitor: buildRelayMonitor,
};

export function getXyntariaEscortExpansionTurretDeckY(unitId: string): number | undefined {
  switch (unitId) {
    case 'aegis_ring_corvette': return 2.4;
    case 'prism_dart': return 2.95;
    case 'spore_cutter': return 3.1;
    case 'bastion_scythe': return 3.6;
    case 'conduit_cruiser': return 4.2;
    case 'wedge_breaker': return 5.2;
    case 'talon_gunship': return 2.4;
    case 'relay_monitor': return 5.5;
    default: return undefined;
  }
}
