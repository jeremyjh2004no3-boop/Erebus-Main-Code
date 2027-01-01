import * as THREE from 'three';
import type { UnitDef } from '../data/types';
import type { ConceptMaterialPack, HeroBuilderKit } from './conceptShipModels';
import {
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
 * 1. MONOLITH SIEGE DESTROYER (monolith_siege)
 * Box-Frame Bombardier: elongated rectangular armored cage frame enclosing
 * glowing green conduits + twin heavy forward siege tubes + tiered aft engine block.
 */
function buildMonolithSiegeDestroyer(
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

  // Heavy aft engineering & propulsion hull block
  const aftHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [-hl * 0.28, hw * 0.88],
        [-hl * 0.78, hw * 0.96],
        [-hl * 0.98, hw * 0.68],
        [-hl * 0.98, 0],
      ],
      13.6,
      1.3,
      1.1,
    ),
    m.hull,
  );
  body.add(aftHull);

  // Lower armored keel & upper spine girder framing the forward cage
  box(body, L * 0.66, 2.4, hw * 1.34, hl * 0.24, -6.2, 0, m.hullDark);
  box(body, L * 0.62, 1.8, hw * 0.68, hl * 0.22, 6.2, 0, m.hullDark);
  box(body, L * 0.54, 0.7, hw * 0.34, hl * 0.22, 7.2, 0, m.trim);

  // Recessed dark core spine + glowing green siege capacitor conduit inside cage
  box(body, L * 0.58, 7.6, hw * 0.64, hl * 0.22, 0, 0, m.deck);
  const coreConduit = box(body, L * 0.54, 4.2, hw * 0.78, hl * 0.24, 0, 0, m.energyAccent);
  glows.push(coreConduit);

  // 4 Longitudinal corner box-frame trusses + 4 bold transverse armored rib collars
  const railXs = [hl * 0.24];
  for (const sy of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      box(body, L * 0.64, 2.3, 2.5, railXs[0], sy * 6.0, sz * hw * 0.78, m.hull);
      box(body, L * 0.62, 0.7, 0.85, railXs[0], sy * 6.9, sz * hw * 0.86, m.trim);
    }
  }

  for (const rx of [-hl * 0.24, hl * 0.14, hl * 0.52, hl * 0.90]) {
    // Upper & lower crossbeams
    box(body, 5.2, 2.5, hw * 1.72, rx, 6.1, 0, m.hullDark);
    box(body, 5.2, 2.5, hw * 1.72, rx, -6.1, 0, m.hullDark);
    box(body, 3.6, 0.65, hw * 1.76, rx, 7.45, 0, m.trim);
    for (const sz of [-1, 1] as const) {
      // Vertical frame side stanchions
      box(body, 5.2, 13.8, 3.0, rx, 0, sz * hw * 0.82, m.hull);
      const ribGlow = box(body, 2.4, 9.2, 3.3, rx, 0, sz * hw * 0.84, m.energyAccent);
      glows.push(ribGlow);
    }
  }

  // Twin heavy forward siege mortar tubes inside the open rectangular bow bay
  for (const sz of [-1, 1] as const) {
    const mz = sz * hw * 0.34;
    cyl(body, 4.1, 4.4, L * 0.48, 8, hl * 0.56, 0.2, mz, m.turretMetal, Math.PI / 2);
    ringYZ(body, 4.4, 0.85, hl * 0.84, 0.2, mz, m.hullDark, 12);
    const muzzle = ringYZ(body, 3.2, 0.75, hl * 0.91, 0.2, mz, m.energyAccent, 16);
    glows.push(muzzle);

    // Flank cage armor pods + aft window galleries
    box(body, L * 0.24, 5.4, 3.8, -hl * 0.56, 2.2, sz * hw * 0.92, m.accent);
    kit.addWindowStrip(body, -hl * 0.56, 1.8, sz * hw * 0.99, L * 0.26, 6, 0.72);

    // Twin stacked stern engine nozzles (quad thruster pack)
    kit.addEngine(body, -hl * 0.98, 2.6, sz * hw * 0.42, 2.9, 6.8);
    kit.addEngine(body, -hl * 0.98, -2.6, sz * hw * 0.42, 2.9, 6.8);

    // Turret plinths on aft upper rails matching (-24, ±18)
    addTurretPlinth(body, -24, 7.2, sz * 18, 3.4, 2.0, m);
  }

  // Raised aft tiered command superstructure & mast
  box(body, L * 0.26, 3.6, hw * 0.86, -hl * 0.54, 7.4, 0, m.hullDark);
  cyberBridge(body, -hl * 0.58, 8.8, 0, 1.12, m, glows);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 8.8, 8.8, -hl * 0.34, 7.05, 0);
  kit.addDecalPlate(body, kit.getHullId('DD-09', 'MONOLITH'), 11.5, 4.8, hl * 0.14, 7.62, 0);
}

/**
 * 2. HALO ARK CRUISER (halo_ark)
 * Open-Ring Command Hull: concentric glowing horizontal emerald torus rings
 * around a central command hub, linked by radial spokes to twin heavy forward outriggers.
 */
function buildHaloArkCruiser(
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
  const cx = -hl * 0.04;

  // Outer emerald harmonic halo ring (heavy dark bezel + glowing top/inner emerald rings)
  const outerR = hw * 0.68;
  ringXZ(body, outerR, 4.2, cx, 0, 0, m.hullDark, 44);
  ringXZ(body, outerR + 3.0, 1.25, cx, 1.2, 0, m.hull, 44);
  const outerGlowTop = ringXZ(body, outerR, 1.75, cx, 3.6, 0, m.energyAccent, 44);
  const outerGlowBot = ringXZ(body, outerR, 1.55, cx, -3.5, 0, m.energyAccent, 44);
  const innerRim = ringXZ(body, outerR - 3.6, 1.1, cx, 0.4, 0, m.trim, 44);
  glows.push(outerGlowTop, outerGlowBot);
  void innerRim;

  // Concentric inner command ring around the hub
  const innerR = hw * 0.34;
  ringXZ(body, innerR, 2.2, cx, 0.6, 0, m.hull, 32);
  const innerGlow = ringXZ(body, innerR, 1.1, cx, 2.5, 0, m.energyAccent, 32);
  glows.push(innerGlow);

  // Central octagonal armored command hub + cyberBridge spire
  armoredDrum(body, cx, 1.0, 0, hw * 0.21, 9.2, 8, m, glows);
  cyberBridge(body, cx, 5.4, 0, 1.18, m, glows);

  // 4 Heavy radial cross-spokes structurally grounding hub -> inner ring -> outer halo -> outriggers
  box(body, outerR * 2.04, 4.4, 8.6, cx, 0, 0, m.hullDark);
  box(body, outerR * 1.96, 1.0, 3.2, cx, 2.5, 0, m.trim);
  box(body, 9.4, 4.4, hw * 1.66, cx, 0, 0, m.hullDark);
  box(body, 3.4, 1.0, hw * 1.62, cx, 2.5, 0, m.trim);

  // Forward emitter prow arm jutting out cleanly at (+38, 0)
  const fwdBridge = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.86, hw * 0.08],
        [hl * 0.62, hw * 0.22],
        [hl * 0.24, hw * 0.20],
        [hl * 0.24, 0],
      ],
      6.4,
      0.8,
      0.7,
    ),
    m.hull,
  );
  body.add(fwdBridge);
  addTurretPlinth(body, 38, 3.6, 0, 3.8, 2.2, m);

  // Twin heavy forward-extending flanking outrigger pods (z = ±hw * 0.78)
  for (const s of [-1, 1] as const) {
    const oz = s * hw * 0.78;
    const pod = new THREE.Mesh(
      kit.makeExtrudedPolyXZ(
        [
          [hl * 0.94, s * hw * 0.66],
          [hl * 0.94, s * hw * 0.92],
          [hl * 0.56, s * hw * 1.00],
          [-hl * 0.84, s * hw * 0.96],
          [-hl * 0.92, s * hw * 0.62],
          [-hl * 0.68, s * hw * 0.58],
        ],
        8.6,
        1.1,
      ),
      m.hull,
    );
    body.add(pod);
    sidePlate(
      body,
      kit,
      [
        [hl * 0.80, hw * 0.70],
        [hl * 0.80, hw * 0.88],
        [-hl * 0.68, hw * 0.88],
        [-hl * 0.68, hw * 0.68],
      ],
      s,
      2.0,
      0.35,
      4.5,
      m.hullDark,
    );
    box(body, L * 0.64, 0.75, 1.4, 0, 5.8, oz, m.trim);
    const sideVane = box(body, L * 0.62, 1.4, 1.2, hl * 0.04, 0.6, s * hw * 0.98, m.energyAccent);
    glows.push(sideVane);

    // Turret plinths at (+24, ±34) and (-28, ±28)
    addTurretPlinth(body, 24, 5.4, s * 34, 3.2, 2.0, m);
    addTurretPlinth(body, -28, 4.4, s * 28, 2.9, 1.8, m);

    kit.addEngine(body, -hl * 0.90, 0.4, oz, 3.4, 7.2);
    kit.addEngine(body, -hl * 0.78, 0.2, s * hw * 0.28, 2.7, 6.0);
  }
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 8.4, 8.4, hl * 0.50, 3.35, 0);
  kit.addDecalPlate(body, kit.getHullId('CA-10', 'HALO ARK'), 10.8, 4.6, -hl * 0.54, 2.45, 0);
}

/**
 * 3. SPIRE DREADNOUGHT (spire_dreadnought)
 * Twin-Prow Lance Capital: razor twin-blade dagger prows framing a long
 * glowing emerald spinal laser trench + raised aft citadel + cheek sponsons.
 */
function buildSpireDreadnought(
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

  // Main rear wedge hull tapering sharply forward
  const coreHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.28, hw * 0.48],
        [-hl * 0.14, hw * 0.92],
        [-hl * 0.72, hw * 0.96],
        [-hl * 0.98, hw * 0.58],
        [-hl * 0.98, 0],
      ],
      10.6,
      1.3,
      1.1,
    ),
    m.hull,
  );
  body.add(coreHull);

  // Recessed central glowing emerald spinal lance trench + containment rings
  box(body, L * 0.48, 4.4, hw * 0.26, hl * 0.46, 0.2, 0, m.deck);
  const lanceBeam = box(body, L * 0.44, 1.8, hw * 0.16, hl * 0.52, 2.2, 0, m.energyAccent);
  glows.push(lanceBeam);
  for (const lx of [hl * 0.30, hl * 0.52, hl * 0.74]) {
    const ring = ringYZ(body, 3.8, 0.65, lx, 1.8, 0, m.trim, 12);
    void ring;
  }

  // Twin beveled dagger prows extending to +hl*0.99
  for (const s of [-1, 1] as const) {
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.12],
        [hl * 0.66, hw * 0.42],
        [hl * 0.10, hw * 0.58],
        [hl * 0.10, hw * 0.14],
      ],
      s,
      7.4,
      1.0,
      0.4,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.86, hw * 0.16],
        [hl * 0.22, hw * 0.48],
        [hl * 0.22, hw * 0.22],
      ],
      s,
      1.8,
      0.32,
      4.4,
      m.hullDark,
    );
    const prowStrip = box(body, L * 0.34, 0.55, 0.75, hl * 0.56, 5.1, s * hw * 0.22, m.energyAccent);
    prowStrip.rotation.y = s * -0.18;
    glows.push(prowStrip);

    // Swept broadside cheek armor sponsons with recessed emerald vents
    sidePlate(
      body,
      kit,
      [
        [hl * 0.18, hw * 0.44],
        [hl * 0.02, hw * 0.98],
        [-hl * 0.66, hw * 1.00],
        [-hl * 0.78, hw * 0.54],
      ],
      s,
      6.4,
      0.85,
      1.8,
      m.hullDark,
    );
    const ventStrip = box(body, L * 0.30, 1.3, 1.2, -hl * 0.28, 2.0, s * hw * 0.98, m.energyAccent);
    glows.push(ventStrip);
    kit.addWindowStrip(body, -hl * 0.34, 0.8, s * hw * 0.99, L * 0.32, 7, 0.72);

    // Cheek plasma turrets (4, ±20) and aft shoulder PD (-34, ±15)
    addTurretPlinth(body, 4, 5.4, s * 20, 3.6, 2.2, m);
    addTurretPlinth(body, -34, 5.8, s * 15, 2.9, 1.8, m);

    kit.addEngine(body, -hl * 0.98, 1.4, s * hw * 0.42, 3.6, 8.2);
    kit.addEngine(body, -hl * 0.98, -1.6, s * hw * 0.22, 3.1, 7.0);
  }

  // Stepped central armor spine + tall aft citadel bridge
  box(body, L * 0.42, 3.4, hw * 0.44, -hl * 0.30, 6.2, 0, m.accent);
  box(body, L * 0.36, 0.7, hw * 0.20, -hl * 0.28, 8.0, 0, m.trim);
  cyberBridge(body, -hl * 0.48, 7.8, 0, 1.42, m, glows);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 9.2, 9.2, -hl * 0.04, 5.45, 0);
  kit.addDecalPlate(body, kit.getHullId('BB-11', 'SPIRE'), 11.8, 5.0, -hl * 0.78, 5.45, 0);
}

/**
 * 4. SWARM HIVE CARRIER (swarm_hive)
 * Cantilevered Hangar Deck: iconic wide angled flattop aircraft-carrier deck
 * with crisp runway striping decals, starboard cantilevered island tower,
 * lower illuminated hangar alcoves, and perimeter deck-edge turrets.
 */
function buildSwarmHiveCarrier(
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

  // Lower main carrier fuselage keel & armored sponsons
  const lowerHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.92, hw * 0.44],
        [hl * 0.52, hw * 0.72],
        [-hl * 0.78, hw * 0.74],
        [-hl * 0.98, hw * 0.48],
        [-hl * 0.98, 0],
      ],
      9.4,
      1.2,
      1.0,
    ),
    m.hullDark,
  );
  lowerHull.position.y = -2.2;
  body.add(lowerHull);

  // Massive cantilevered flat flight deck overhanging lower hull (wider forward & port-angled waist)
  const flightDeck = new THREE.Mesh(
    kit.makeExtrudedPolyXZ(
      [
        [hl * 0.99, -hw * 0.52],
        [hl * 0.99, hw * 0.46],
        [hl * 0.46, hw * 0.76],
        [-hl * 0.78, hw * 0.80],
        [-hl * 0.96, hw * 0.52],
        [-hl * 0.96, -hw * 0.68],
        [-hl * 0.24, -hw * 0.94],
        [hl * 0.48, -hw * 0.78],
      ],
      3.0,
      0.55,
    ),
    m.hull,
  );
  flightDeck.position.y = 4.2;
  body.add(flightDeck);

  // Recessed dark runway surface & twin emerald edge coaming trim rails
  const runwayBase = new THREE.Mesh(
    kit.makeExtrudedPolyXZ(
      [
        [hl * 0.94, -hw * 0.42],
        [hl * 0.94, hw * 0.34],
        [-hl * 0.88, hw * 0.38],
        [-hl * 0.88, -hw * 0.56],
      ],
      0.55,
      0.1,
    ),
    m.deck,
  );
  runwayBase.position.y = 5.65;
  body.add(runwayBase);

  // Crisp primary runway & angled waist recovery runway decals
  kit.addDecalPlate(body, kit.getRunwayTex('07'), L * 0.84, hw * 0.52, hl * 0.04, 6.02, -hw * 0.06, 0, true);
  kit.addDecalPlate(body, kit.getRunwayTex('08'), L * 0.48, hw * 0.38, -hl * 0.16, 6.04, -hw * 0.42, 0.22, true);

  // Bow catapult guide glows + deck edge trim strips
  for (const cz of [-hw * 0.22, hw * 0.12]) {
    const cat = box(body, L * 0.22, 0.3, 0.85, hl * 0.72, 5.95, cz, m.energyAccent);
    glows.push(cat);
  }
  box(body, L * 0.82, 0.65, 1.35, hl * 0.02, 5.95, hw * 0.44, m.trim);
  box(body, L * 0.76, 0.65, 1.35, hl * 0.02, 5.95, -hw * 0.62, m.trim);

  // Starboard cantilevered island bridge tower (x = -hl*0.18, z = +hw*0.64) — kept clear of runway
  box(body, L * 0.26, 7.6, hw * 0.28, -hl * 0.18, 9.2, hw * 0.64, m.hullDark);
  box(body, L * 0.20, 4.4, hw * 0.22, -hl * 0.20, 14.2, hw * 0.64, m.hull);
  const islVisor = box(body, 2.2, 1.25, hw * 0.25, -hl * 0.08, 14.8, hw * 0.64, m.windowGlow);
  glows.push(islVisor);
  const islMast = cyl(body, 0.28, 0.48, 8.5, 6, -hl * 0.22, 19.6, hw * 0.64, m.trim);
  void islMast;

  // Side hangar bay alcoves beneath deck overhangs + perimeter defensive turrets
  for (const s of [-1, 1] as const) {
    box(body, L * 0.48, 4.2, 3.2, hl * 0.04, 0.2, s * hw * 0.70, m.deck);
    const bayGlow = box(body, L * 0.42, 1.5, 2.2, hl * 0.04, 0.2, s * hw * 0.73, m.energyAccent);
    glows.push(bayGlow);
    kit.addWindowStrip(body, -hl * 0.46, -0.4, s * hw * 0.74, L * 0.28, 6, 0.68);

    // Stern engine bank nestled beneath flight deck overhang
    kit.addEngine(body, -hl * 0.94, -1.6, s * hw * 0.36, 3.8, 8.4);
    kit.addEngine(body, -hl * 0.92, -1.8, s * hw * 0.14, 3.2, 7.2);
  }

  // Perimeter turret plinths matching (42, 24), (40, -26), (-30, 26), (-32, -26)
  addTurretPlinth(body, 42, 5.7, 24, 3.0, 1.6, m);
  addTurretPlinth(body, 40, 5.7, -26, 3.0, 1.6, m);
  addTurretPlinth(body, -30, 5.7, 26, 3.2, 1.8, m);
  addTurretPlinth(body, -32, 5.7, -26, 3.2, 1.8, m);

  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 9.2, 9.2, -hl * 0.18, 16.55, hw * 0.64);
  kit.addDecalPlate(body, kit.getHullId('CV-12', 'SWARM HIVE'), 12.2, 5.2, hl * 0.66, 5.96, hw * 0.26);
}

/**
 * 5. FLUX LEVIATHAN FLAGSHIP (flux_leviathan)
 * Angled Catamaran Titan: wide beveled forward catamaran prongs framing a glowing
 * emerald flux core + swept broadside delta wings + tall tiered dreadnought bridge.
 */
function buildFluxLeviathan(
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

  // Massive aft-to-mid main delta citadel body
  const mainHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.36, hw * 0.44],
        [hl * 0.08, hw * 0.96],
        [-hl * 0.64, hw * 0.98],
        [-hl * 0.98, hw * 0.56],
        [-hl * 0.98, 0],
      ],
      12.8,
      1.6,
      1.4,
    ),
    m.hull,
  );
  body.add(mainHull);

  // Layered armored dorsal carapace breaking up the central green deck completely
  const upperDeck = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.24, hw * 0.34],
        [hl * 0.02, hw * 0.72],
        [-hl * 0.62, hw * 0.74],
        [-hl * 0.84, hw * 0.42],
        [-hl * 0.84, 0],
      ],
      2.6,
      0.55,
      0.45,
    ),
    m.hullDark,
  );
  upperDeck.position.y = 6.2;
  body.add(upperDeck);

  // === HERO CENTERPIECE: CAGED MULTI-RING FLUX CORE CONTAINMENT CHAMBER ===
  const coreX = hl * 0.44;
  box(body, L * 0.24, 5.2, hw * 0.52, hl * 0.34, -0.6, 0, m.deck);
  // Heavy octagonal dark-armor containment collar around the glowing core
  armoredDrum(body, coreX, 0.2, 0, 12.8, 5.8, 8, m, glows);
  // Glowing multi-layered emerald Flux Core (outer crystal + inner hot heart)
  const fluxCore = new THREE.Mesh(new THREE.OctahedronGeometry(8.2, 1), m.energyAccent);
  fluxCore.position.set(coreX, 3.8, 0);
  body.add(fluxCore);
  glows.push(fluxCore);
  // Three intersecting thickened armored & glowing flux containment rings!
  ringXZ(body, 11.4, 1.75, coreX, 3.8, 0, m.trim, 28);
  const ringGlowH = ringXZ(body, 10.6, 1.1, coreX, 6.4, 0, m.energyAccent, 28);
  glows.push(ringGlowH);
  ringYZ(body, 10.6, 1.25, coreX, 3.8, 0, m.turretMetal, 24);
  // 4 diagonal armored containment claws gripping the glowing Flux Core
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const claw = box(
      body,
      8.8,
      2.6,
      3.4,
      coreX + Math.cos(ang) * 9.8,
      6.4,
      Math.sin(ang) * 9.8,
      m.turretMetal,
    );
    claw.rotation.y = -ang;
    claw.rotation.z = 0.28;
    const clawGlow = box(
      body,
      3.4,
      0.9,
      2.2,
      coreX + Math.cos(ang) * 8.0,
      7.9,
      Math.sin(ang) * 8.0,
      m.energyAccent,
    );
    clawGlow.rotation.y = -ang;
    glows.push(clawGlow);
  }
  // Cross-arch bridge tying both catamaran prongs firmly over the rear edge of the Flux Core
  box(body, 8.2, 3.4, hw * 0.90, hl * 0.25, 7.8, 0, m.hullDark);
  box(body, 4.6, 1.0, hw * 0.84, hl * 0.25, 9.8, 0, m.trim);

  // Heavy layered mid-hull reactor spine trench & transverse bulkhead ribs (eliminating flat dorsal slab)
  box(body, L * 0.34, 2.2, 11.4, hl * 0.02, 7.4, 0, m.hullDark);
  const spineCore = box(body, L * 0.31, 1.3, 4.2, hl * 0.02, 8.4, 0, m.energyAccent);
  glows.push(spineCore);
  for (const bx of [hl * 0.16, hl * 0.03, -hl * 0.10]) {
    box(body, 4.4, 3.0, 22.0, bx, 8.1, 0, m.hullDark);
    box(body, 2.0, 0.9, 23.0, bx, 9.8, 0, m.trim);
  }

  for (const s of [-1, 1] as const) {
    // Raised armored conduit rails & slotted flank reactor louvers filling the wide mid-hull deck
    box(body, L * 0.28, 2.4, 5.2, hl * 0.02, 7.6, s * 10.6, m.turretMetal);
    box(body, L * 0.24, 0.8, 1.8, hl * 0.02, 9.0, s * 10.6, m.trim);
    const midSlit = box(body, L * 0.22, 1.1, 2.4, hl * 0.01, 7.6, s * 18.2, m.energyAccent);
    glows.push(midSlit);
    box(body, L * 0.24, 1.6, 4.6, hl * 0.01, 7.1, s * 18.2, m.hullDark);
    for (const lx of [hl * 0.09, hl * 0.01, -hl * 0.07]) {
      box(body, 2.0, 1.8, 5.2, lx, 8.0, s * 18.2, m.turretMetal);
    }

    // Wide beveled forward catamaran prongs extending to +hl*0.99
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.26],
        [hl * 0.99, hw * 0.58],
        [hl * 0.20, hw * 0.72],
        [hl * 0.06, hw * 0.28],
      ],
      s,
      9.8,
      1.3,
      0.2,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.88, hw * 0.31],
        [hl * 0.88, hw * 0.54],
        [hl * 0.16, hw * 0.60],
        [hl * 0.16, hw * 0.31],
      ],
      s,
      2.6,
      0.42,
      5.4,
      m.hullDark,
    );
    // Heavy transverse armor ribs wrapping over each forward catamaran jaw
    for (const rx of [hl * 0.28, hl * 0.50, hl * 0.72, hl * 0.90]) {
      box(body, 4.8, 10.6, hw * 0.36, rx, 0.8, s * hw * 0.44, m.hullDark);
      box(body, 2.8, 1.0, hw * 0.38, rx, 6.4, s * hw * 0.44, m.trim);
    }
    // Reinforced dark-steel prow emitter ram-cap on each jaw tip
    box(body, 11.0, 10.8, hw * 0.28, hl * 0.98, 0.4, s * hw * 0.42, m.turretMetal);
    const tipGlow = box(body, 3.2, 6.4, hw * 0.16, hl * 1.02, 0.6, s * hw * 0.34, m.energyAccent);
    glows.push(tipGlow);
    // Outer armored keel flank rib framing each forward jaw
    box(body, L * 0.36, 4.8, 2.8, hl * 0.58, 1.2, s * hw * 0.62, m.hullDark);

    // Armored clamp pincer reaching inward toward the glowing central Flux Core
    const pincer = box(body, 12.0, 3.8, 6.4, coreX + 6.0, 3.2, s * hw * 0.24, m.turretMetal);
    pincer.rotation.y = s * 0.38;

    // Segmented glowing inner flux accelerator conduits along inner prong walls
    const prongConduit = box(body, L * 0.42, 2.2, 1.8, hl * 0.64, 2.0, s * hw * 0.26, m.energyAccent);
    glows.push(prongConduit);
    box(body, L * 0.38, 0.85, 1.4, hl * 0.60, 6.9, s * hw * 0.42, m.trim);

    // Swept broadside delta shoulder wings with armored skirts & louvered emerald radiator bezels
    sidePlate(
      body,
      kit,
      [
        [hl * 0.14, hw * 0.56],
        [-hl * 0.06, hw * 1.00],
        [-hl * 0.62, hw * 0.96],
        [-hl * 0.70, hw * 0.52],
      ],
      s,
      4.4,
      0.6,
      5.6,
      m.accent,
    );
    // Bolted outer wing armor bumper skirt
    box(body, L * 0.38, 6.2, 4.6, -hl * 0.32, 1.8, s * hw * 0.98, m.hullDark);
    for (const [vx, vz] of [[hl * 0.02, 0.80], [-hl * 0.18, 0.86], [-hl * 0.38, 0.82]] as const) {
      // Heavy armored bezel frame + recessed glowing vent + 2 cross louver bars
      box(body, 11.4, 1.7, 7.6, vx, 7.5, s * hw * vz, m.hullDark);
      const wVent = box(body, 9.2, 1.35, 5.4, vx, 7.9, s * hw * vz, m.energyAccent);
      glows.push(wVent);
      box(body, 1.4, 1.7, 6.2, vx - 2.2, 8.2, s * hw * vz, m.turretMetal);
      box(body, 1.4, 1.7, 6.2, vx + 2.2, 8.2, s * hw * vz, m.turretMetal);
    }
    // Heavy diagonal structural dorsal ribs spanning from bridge toward wings
    const diagRib = box(body, 4.6, 2.4, hw * 0.48, -hl * 0.14, 8.2, s * hw * 0.48, m.hullDark);
    diagRib.rotation.y = s * -0.45;
    const aftRib = box(body, 4.2, 2.6, hw * 0.42, -hl * 0.54, 8.0, s * hw * 0.40, m.turretMetal);
    aftRib.rotation.y = s * 0.35;
    kit.addRadiatorFin(body, -hl * 0.62, 7.2, s * hw * 0.56, 26, 8.2);
    kit.addWindowStrip(body, -hl * 0.36, 1.4, s * hw * 1.02, L * 0.36, 9, 0.82);

    // === BROADSIDE FLANK ARMOR BELTS (eliminating dark flat side wall) ===
    box(body, L * 0.38, 2.2, 3.2, -hl * 0.32, -3.4, s * hw * 0.99, m.trim);
    const sideFluxTrench = box(body, L * 0.34, 1.8, 1.8, -hl * 0.32, 0.2, s * hw * 1.01, m.energyAccent);
    glows.push(sideFluxTrench);
    for (const bx of [-hl * 0.54, -hl * 0.32, -hl * 0.10]) {
      box(body, 4.4, 11.4, 3.8, bx, 0.0, s * hw * 0.98, m.turretMetal);
    }
    // Forward prong broadside armor ribs & glowing emerald side slit
    const prongSideGlow = box(body, L * 0.34, 1.8, 1.6, hl * 0.58, 0.6, s * hw * 0.66, m.energyAccent);
    glows.push(prongSideGlow);
    box(body, L * 0.36, 2.0, 2.8, hl * 0.58, -3.2, s * hw * 0.64, m.trim);

    // === VENTRAL UNDERSIDE: Wing Delta Ribs, Louvered Heat-Sinks & Under-Prong Keel ===
    box(body, L * 0.36, 3.4, 6.2, hl * 0.58, -5.8, s * hw * 0.42, m.hullDark);
    const vProngGlow = box(body, L * 0.38, 1.4, 2.0, hl * 0.62, -6.2, s * hw * 0.28, m.energyAccent);
    glows.push(vProngGlow);
    for (const rx of [hl * 0.30, hl * 0.52, hl * 0.74, hl * 0.90]) {
      box(body, 4.2, 3.2, hw * 0.36, rx, -6.2, s * hw * 0.42, m.turretMetal);
    }
    // Sweeping transverse belly ribs & armored emerald wing heat-sink bays
    for (const [vx, vz] of [[hl * 0.02, 0.68], [-hl * 0.22, 0.74], [-hl * 0.48, 0.68]] as const) {
      box(body, 11.6, 2.2, 11.0, vx, -6.8, s * hw * vz, m.hullDark);
      const vWingVent = box(body, 9.0, 1.4, 7.6, vx, -7.8, s * hw * vz, m.energyAccent);
      glows.push(vWingVent);
      box(body, 1.8, 1.8, 8.6, vx, -8.3, s * hw * vz, m.turretMetal);
    }
    const vWingRib = box(body, 5.2, 3.4, hw * 0.86, -hl * 0.24, -6.8, s * hw * 0.44, m.hullDark);
    vWingRib.rotation.y = s * -0.22;

    // Turret plinths matching upgraded Flux Leviathan wing, prong, and aft batteries
    addTurretPlinth(body, 52, 6.6, s * 22, 4.6, 2.4, m);
    addTurretPlinth(body, 6, 7.6, s * 30, 4.8, 2.4, m);
    addTurretPlinth(body, -22, 7.6, s * 34, 4.6, 2.2, m);
    addTurretPlinth(body, -46, 6.4, s * 26, 3.8, 2.0, m);

    // Flanking armored reactor pylons next to the main bridge
    box(body, 18, 12.6, 5.4, -hl * 0.44, 11.4, s * hw * 0.24, m.hullDark);
    const pylonGlow = box(body, 12, 1.4, 5.8, -hl * 0.44, 14.2, s * hw * 0.24, m.energyAccent);
    glows.push(pylonGlow);

    kit.addEngine(body, -hl * 0.98, 1.6, s * hw * 0.46, 4.6, 10.2);
    kit.addEngine(body, -hl * 0.98, -1.8, s * hw * 0.22, 3.8, 8.8);
  }
  // === VENTRAL HERO CENTERPIECE: Downward Flux Containment Core & Deep Armored Keel Spine ===
  armoredDrum(body, coreX, -5.8, 0, 12.2, 5.2, 8, m, glows);
  const vFluxCore = new THREE.Mesh(new THREE.OctahedronGeometry(6.8, 1), m.energyAccent);
  vFluxCore.scale.set(1.0, 0.58, 1.0);
  vFluxCore.position.set(coreX, -8.2, 0);
  body.add(vFluxCore);
  glows.push(vFluxCore);
  ringXZ(body, 10.6, 1.45, coreX, -8.0, 0, m.trim, 24);
  // Deep stepped ventral armored spine & twin plasma conduits running aft to engines
  box(body, L * 0.62, 4.4, hw * 0.34, -hl * 0.22, -6.8, 0, m.hullDark);
  const vSpineCore = box(body, L * 0.56, 1.6, 4.8, -hl * 0.22, -9.2, 0, m.energyAccent);
  glows.push(vSpineCore);
  for (const bx of [hl * 0.14, -hl * 0.08, -hl * 0.32, -hl * 0.56, -hl * 0.78]) {
    box(body, 5.2, 2.8, hw * 0.46, bx, -8.2, 0, m.turretMetal);
  }
  // Center heavy armored stern engine cowling & core drive
  box(body, 18, 5.6, hw * 0.86, -hl * 0.92, 6.8, 0, m.hullDark);
  kit.addEngine(body, -hl * 0.98, 0.6, 0, 5.4, 11.6);

  // Tall tiered central dreadnought bridge citadel
  box(body, L * 0.42, 4.6, hw * 0.56, -hl * 0.34, 7.2, 0, m.hullDark);
  cyberBridge(body, -hl * 0.36, 9.4, 0, 1.66, m, glows);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 11.2, 11.2, -hl * 0.02, 7.65, 0);
  kit.addDecalPlate(body, kit.getHullId('BB-13', 'FLUX LEVIATHAN'), 13.5, 5.6, hl * 0.52, 6.85, hw * 0.42);
}

/**
 * 6. CITADEL BEHEMOTH (citadel_behemoth)
 * Tiered Fortress Battleship: blunt slotted twin-fork prow, rising terraced
 * battleship superstructure decks, dual superfiring forward centerline barbettes,
 * and heavy flank casemate batteries.
 */
function buildCitadelBehemoth(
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

  // Heavy angular fortress hull tapered at bow behind twin-fork prow prongs
  const baseHull = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.72, hw * 0.42],
        [hl * 0.46, hw * 0.78],
        [-hl * 0.14, hw * 0.96],
        [-hl * 0.82, hw * 0.94],
        [-hl * 0.98, hw * 0.60],
        [-hl * 0.98, 0],
      ],
      12.4,
      1.5,
      1.3,
    ),
    m.hull,
  );
  body.add(baseHull);

  // Recessed armored bow bay channel between the deep twin-fork ramming prongs
  box(body, 16, 6.6, hw * 0.34, hl * 0.72, -0.4, 0, m.deck);
  const bowGlow = box(body, 11, 2.6, hw * 0.24, hl * 0.76, 0.4, 0, m.energyAccent);
  glows.push(bowGlow);

  // Multi-tiered terraced superstructure climbing cleanly toward aft fortress citadel
  const tier1 = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.40, hw * 0.36],
        [hl * 0.12, hw * 0.68],
        [-hl * 0.72, hw * 0.68],
        [-hl * 0.86, hw * 0.44],
        [-hl * 0.86, 0],
      ],
      3.4,
      0.55,
      0.45,
    ),
    m.hullDark,
  );
  tier1.position.y = 6.2;
  body.add(tier1);

  const tier2 = new THREE.Mesh(
    kit.makeExtrudedSymHull(
      [
        [hl * 0.04, hw * 0.28],
        [-hl * 0.18, hw * 0.52],
        [-hl * 0.74, hw * 0.50],
        [-hl * 0.82, 0],
      ],
      3.4,
      0.48,
      0.4,
    ),
    m.accent,
  );
  tier2.position.y = 8.4;
  body.add(tier2);

  // Superfiring centerline dual-barbette plinths at (44, 0) and stepped-up (20, 0)
  addTurretPlinth(body, 44, 6.2, 0, 4.8, 2.2, m);
  addTurretPlinth(body, 20, 8.0, 0, 4.8, 2.4, m);

  for (const s of [-1, 1] as const) {
    // Deep beveled twin-fork prow prongs jutting cleanly out to +hl*0.99
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.16],
        [hl * 0.99, hw * 0.44],
        [hl * 0.66, hw * 0.52],
        [hl * 0.66, hw * 0.18],
      ],
      s,
      10.8,
      1.3,
      0.1,
      m.hullDark,
    );
    box(body, 22, 1.0, hw * 0.28, hl * 0.82, 5.8, s * hw * 0.31, m.trim);

    // Distinct protruding broadside casemate armor sponsons at (-2, ±26), (-24, ±28), & aft (-48, ±20)
    for (const cx of [hl * 0.02, -hl * 0.20, -hl * 0.42]) {
      box(body, 11.5, 6.8, 7.2, cx, 1.6, s * hw * 0.96, m.hullDark);
      box(body, 9.2, 1.0, 7.6, cx, 4.6, s * hw * 0.96, m.trim);
      const casGlow = box(body, 7.6, 1.2, 1.2, cx, 0.2, s * hw * 1.04, m.energyAccent);
      glows.push(casGlow);
    }
    addTurretPlinth(body, -2, 6.0, s * 26, 3.6, 2.2, m);
    addTurretPlinth(body, -24, 6.0, s * 28, 3.6, 2.2, m);
    addTurretPlinth(body, -48, 6.6, s * 20, 3.1, 1.8, m);

    kit.addWindowStrip(body, -hl * 0.22, 2.4, s * hw * 0.99, L * 0.42, 9, 0.72);

    kit.addEngine(body, -hl * 0.98, 1.4, s * hw * 0.44, 4.2, 9.2);
    kit.addEngine(body, -hl * 0.98, -1.6, s * hw * 0.20, 3.6, 8.2);
  }

  // Towering aft battleship fortress bridge
  cyberBridge(body, -hl * 0.50, 9.8, 0, 1.62, m, glows);
  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 9.6, 9.6, -hl * 0.04, 10.22, 0);
  kit.addDecalPlate(body, kit.getHullId('BB-14', 'BEHEMOTH'), 12.6, 5.2, hl * 0.62, 6.28, 0);
}

/**
 * 7. NEXUS SOVEREIGN DREADNOUGHT (nexus_sovereign)
 * Crown-Ring Dreadnought: sweeping armored + emerald outer crown halo ring
 * encircling the central hexagonal spire, sharp bow mandibles framing a hyper-lance,
 * and wide swept outboard turret wing platforms.
 */
function buildNexusSovereign(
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
  const cx = -hl * 0.06;

  // Sweeping outer crown halo ring (dark armor bezel + glowing top/inner emerald rings)
  const haloR = hw * 0.64;
  ringXZ(body, haloR, 4.8, cx, 0, 0, m.hullDark, 48);
  ringXZ(body, haloR + 3.4, 1.35, cx, 1.4, 0, m.hull, 48);
  const haloGlowTop = ringXZ(body, haloR, 1.95, cx, 4.2, 0, m.energyAccent, 48);
  const haloGlowBot = ringXZ(body, haloR, 1.65, cx, -4.0, 0, m.energyAccent, 48);
  glows.push(haloGlowTop, haloGlowBot);

  // Central multi-tiered octagonal fortress citadel + Sovereign cyberBridge spire
  armoredDrum(body, cx, 1.4, 0, hw * 0.25, 11.4, 8, m, glows);
  cyberBridge(body, cx - hl * 0.04, 6.8, 0, 1.65, m, glows);

  // 6 Heavy radial structural spokes anchoring hub -> halo -> swept wings & aft engine bank
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const spoke = box(body, haloR * 1.12, 4.8, 8.2, cx + Math.cos(a) * haloR * 0.54, 0.2, Math.sin(a) * haloR * 0.54, m.hullDark);
    spoke.rotation.y = -a;
    const trimBar = box(body, haloR * 1.06, 0.9, 2.4, cx + Math.cos(a) * haloR * 0.54, 2.9, Math.sin(a) * haloR * 0.54, m.trim);
    trimBar.rotation.y = -a;
  }

  // Forward central hyper-lance trench jutting ahead through crown ring
  box(body, L * 0.38, 6.2, hw * 0.24, hl * 0.58, 0.4, 0, m.deck);
  const hyperLance = box(body, L * 0.34, 2.4, hw * 0.14, hl * 0.62, 2.4, 0, m.energyAccent);
  glows.push(hyperLance);

  for (const s of [-1, 1] as const) {
    // Pointed forward bow mandibles framing the hyper-lance
    sidePlate(
      body,
      kit,
      [
        [hl * 0.99, hw * 0.10],
        [hl * 0.62, hw * 0.34],
        [hl * 0.22, hw * 0.38],
        [hl * 0.22, hw * 0.12],
      ],
      s,
      7.2,
      1.0,
      0.4,
      m.hull,
    );
    const mandibleGlow = box(body, L * 0.28, 0.6, 0.85, hl * 0.60, 4.4, s * hw * 0.20, m.energyAccent);
    mandibleGlow.rotation.y = s * -0.18;
    glows.push(mandibleGlow);

    // Wide swept outboard wing turret platforms anchored directly into the outer crown ring
    sidePlate(
      body,
      kit,
      [
        [hl * 0.36, hw * 0.46],
        [hl * 0.18, hw * 0.96],
        [-hl * 0.32, hw * 1.00],
        [-hl * 0.56, hw * 0.58],
      ],
      s,
      7.8,
      1.1,
      0.2,
      m.hull,
    );
    sidePlate(
      body,
      kit,
      [
        [hl * 0.22, hw * 0.54],
        [hl * 0.08, hw * 0.88],
        [-hl * 0.24, hw * 0.90],
        [-hl * 0.42, hw * 0.60],
      ],
      s,
      1.8,
      0.32,
      4.5,
      m.hullDark,
    );
    const wingTrim = box(body, L * 0.28, 0.95, 1.4, -hl * 0.04, 4.8, s * hw * 0.94, m.energyAccent);
    wingTrim.rotation.y = s * 0.06;
    glows.push(wingTrim);

    // Turret plinths at (26, ±34), (-8, ±38), (-44, ±24)
    addTurretPlinth(body, 26, 4.8, s * 34, 3.8, 2.2, m);
    addTurretPlinth(body, -8, 5.4, s * 38, 4.0, 2.2, m);
    addTurretPlinth(body, -44, 5.4, s * 24, 3.2, 1.8, m);

    // Heavy aft thruster block behind the ring
    box(body, L * 0.26, 9.6, hw * 0.34, -hl * 0.78, 0.4, s * hw * 0.38, m.hullDark);
    kit.addWindowStrip(body, -hl * 0.14, 1.2, s * hw * 0.99, L * 0.24, 6, 0.72);
    kit.addEngine(body, -hl * 0.96, 1.4, s * hw * 0.44, 4.6, 9.8);
    kit.addEngine(body, -hl * 0.96, -1.6, s * hw * 0.22, 4.0, 8.8);
  }
  kit.addEngine(body, -hl * 0.88, 0.2, 0, 4.4, 9.2);

  kit.addDecalPlate(body, kit.getFactionDecal('emblem'), 11.5, 11.5, hl * 0.24, 6.95, 0);
  kit.addDecalPlate(body, kit.getHullId('SBB-15', 'NEXUS SOVEREIGN'), 13.5, 5.4, -hl * 0.44, 5.25, 0);
}

export const XYNTARIA_CAPITAL_EXPANSION_BUILDERS: Record<string, XyntariaShipBuilderFn> = {
  monolith_siege: buildMonolithSiegeDestroyer,
  halo_ark: buildHaloArkCruiser,
  spire_dreadnought: buildSpireDreadnought,
  swarm_hive: buildSwarmHiveCarrier,
  flux_leviathan: buildFluxLeviathan,
  citadel_behemoth: buildCitadelBehemoth,
  nexus_sovereign: buildNexusSovereign,
};

export function getXyntariaCapitalExpansionTurretDeckY(unitId: string): number | undefined {
  switch (unitId) {
    case 'monolith_siege': return 7.2;
    case 'halo_ark': return 5.2;
    case 'spire_dreadnought': return 5.6;
    case 'swarm_hive': return 5.8;
    case 'flux_leviathan': return 7.2;
    case 'citadel_behemoth': return 6.4;
    case 'nexus_sovereign': return 5.4;
    default: return undefined;
  }
}
