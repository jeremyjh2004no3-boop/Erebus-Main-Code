import * as THREE from 'three';
import type { UnitDef } from '../data/types';

export interface CommandShipMaterialPack {
  hull: THREE.MeshStandardMaterial;
  hullDark: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshBasicMaterial;
  engineGlow: THREE.MeshBasicMaterial;
  energyAccent: THREE.MeshBasicMaterial;
  empGlow: THREE.MeshBasicMaterial;
  cockpit: THREE.MeshPhysicalMaterial;
  turretMetal: THREE.MeshStandardMaterial;
}

type AddEngineFn = (
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  r: number,
  len: number,
) => void;

function buildThanaricCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  addEngine: AddEngineFn,
): void {
  const L = unit.length;
  const W = unit.width;

  // Heavy ceremonial rectangular citadel hull
  const core = new THREE.Mesh(new THREE.BoxGeometry(L * 0.72, 6.2, W * 0.56), mats.hull);
  core.position.set(0, 1.2, 0);
  body.add(core);

  // Blunt gilded ram prow / comms bulkhead
  const prow = new THREE.Mesh(new THREE.BoxGeometry(L * 0.24, 4.6, W * 0.42), mats.hullDark);
  prow.position.set(L * 0.36, 0.8, 0);
  body.add(prow);

  const prowTrim = new THREE.Mesh(new THREE.BoxGeometry(L * 0.08, 5.2, W * 0.46), mats.trim);
  prowTrim.position.set(L * 0.46, 0.8, 0);
  body.add(prowTrim);

  // Port & Starboard crimson command banner wings
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(L * 0.42, 2.2, W * 0.34), mats.accent);
    wing.position.set(-L * 0.06, 0.4, side * W * 0.42);
    body.add(wing);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(L * 0.46, 0.9, 1.4), mats.trim);
    rail.position.set(-L * 0.06, 1.6, side * W * 0.56);
    body.add(rail);

    // Tall Imperial signal fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(L * 0.16, 7.5, 1.0), mats.hullDark);
    fin.position.set(-L * 0.18, 5.5, side * W * 0.24);
    fin.rotation.x = side * 0.18;
    body.add(fin);
  }

  // Elevated ceremonial bridge tower & glowing golden holo-beacon
  const tower = new THREE.Mesh(new THREE.BoxGeometry(L * 0.24, 8.2, W * 0.28), mats.hullDark);
  tower.position.set(-L * 0.12, 7.2, 0);
  body.add(tower);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 2.4, 6), mats.trim);
  crown.position.set(-L * 0.12, 12.1, 0);
  body.add(crown);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), mats.energyAccent);
  beacon.position.set(-L * 0.12, 15.2, 0);
  body.add(beacon);

  // Dorsal mast antennae
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 10, 6), mats.trim);
  mast.position.set(L * 0.08, 9.2, 0);
  body.add(mast);

  // Bridge visor strip
  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, W * 0.22), mats.windowGlow);
  visor.position.set(L * 0.01, 8.6, 0);
  body.add(visor);

  // Twin rear thruster pods
  addEngine(body, -L * 0.39, 1.1, W * 0.18, 2.1, 4.6);
  addEngine(body, -L * 0.39, 1.1, -W * 0.18, 2.1, 4.6);
}

function buildVanatiCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  addEngine: AddEngineFn,
): void {
  const L = unit.length;
  const W = unit.width;

  // Sleek white Republic diplomatic/tactical trimaran center hull
  const center = new THREE.Mesh(new THREE.BoxGeometry(L * 0.8, 4.4, W * 0.28), mats.hull);
  center.position.set(0, 1.0, 0);
  body.add(center);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(W * 0.15, L * 0.28, 6), mats.hull);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(L * 0.5, 1.0, 0);
  body.add(nose);

  // Twin sleek outer outriggers
  for (const side of [-1, 1]) {
    const outrigger = new THREE.Mesh(new THREE.BoxGeometry(L * 0.56, 2.6, W * 0.16), mats.hull);
    outrigger.position.set(-L * 0.06, 0.4, side * W * 0.42);
    body.add(outrigger);

    const strut = new THREE.Mesh(new THREE.BoxGeometry(L * 0.24, 1.4, W * 0.24), mats.hullDark);
    strut.position.set(-L * 0.02, 0.6, side * W * 0.25);
    body.add(strut);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(L * 0.42, 0.5, 0.8), mats.energyAccent);
    strip.position.set(-L * 0.04, 1.85, side * W * 0.42);
    body.add(strip);

    // Forward telemetry blade mast
    const blade = new THREE.Mesh(new THREE.BoxGeometry(L * 0.14, 0.8, 0.6), mats.accent);
    blade.position.set(L * 0.28, 1.2, side * W * 0.42);
    body.add(blade);
  }

  // Central sky-blue tactical holo-dome command bridge
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.8, 2.2, 12), mats.hullDark);
  plinth.position.set(-L * 0.06, 4.2, 0);
  body.add(plinth);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.cockpit);
  dome.position.set(-L * 0.06, 5.2, 0);
  body.add(dome);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.42, 8, 24), mats.energyAccent);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-L * 0.06, 5.0, 0);
  body.add(ring);

  // Overhead comms dish mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.45, 7.6, 6), mats.trim);
  mast.position.set(-L * 0.06, 9.8, 0);
  body.add(mast);

  // Sleek blue dorsal engines
  addEngine(body, -L * 0.42, 1.0, 0, 2.0, 4.4);
  addEngine(body, -L * 0.34, 0.5, W * 0.42, 1.35, 3.4);
  addEngine(body, -L * 0.34, 0.5, -W * 0.42, 1.35, 3.4);
}

function buildXyntariaCommandShip(
  unit: UnitDef,
  body: THREE.Group,
  mats: CommandShipMaterialPack,
  addEngine: AddEngineFn,
): void {
  const L = unit.length;
  const W = unit.width;

  // Asymmetric cyberpunk obsidian & verdant-emerald neural hub hull
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.72, 4.8, W * 0.38), mats.hull);
  mainHull.position.set(-L * 0.02, 1.1, -W * 0.06);
  body.add(mainHull);

  // Port heavy sensor keel (asymmetric cyberpunk silhouette)
  const portArm = new THREE.Mesh(new THREE.BoxGeometry(L * 0.88, 3.0, W * 0.2), mats.hullDark);
  portArm.position.set(L * 0.06, 0.6, W * 0.32);
  body.add(portArm);

  const armGlow = new THREE.Mesh(new THREE.BoxGeometry(L * 0.7, 0.6, 0.9), mats.energyAccent);
  armGlow.position.set(L * 0.06, 2.2, W * 0.32);
  body.add(armGlow);

  // Starboard stabilizer vane
  const stbdVane = new THREE.Mesh(new THREE.BoxGeometry(L * 0.44, 1.8, W * 0.22), mats.accent);
  stbdVane.position.set(-L * 0.14, 0.8, -W * 0.38);
  body.add(stbdVane);

  // Vertical glowing holographic neural uplink ring encircling the bridge
  const uplinkRing = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.58, 10, 28), mats.energyAccent);
  uplinkRing.rotation.y = Math.PI / 2;
  uplinkRing.position.set(-L * 0.04, 7.6, 0);
  body.add(uplinkRing);

  const bridgePod = new THREE.Mesh(new THREE.OctahedronGeometry(4.2, 1), mats.hullDark);
  bridgePod.scale.set(1.25, 0.72, 0.95);
  bridgePod.position.set(-L * 0.04, 7.6, 0);
  body.add(bridgePod);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 5.2), mats.windowGlow);
  visor.position.set(L * 0.06, 7.6, 0);
  body.add(visor);

  // Twin rear green-lit thruster spines
  addEngine(body, -L * 0.38, 1.1, -W * 0.12, 2.0, 4.5);
  addEngine(body, -L * 0.38, 0.6, W * 0.32, 1.5, 3.8);
}

export const COMMAND_SHIP_BUILDERS: Record<
  string,
  (unit: UnitDef, body: THREE.Group, mats: CommandShipMaterialPack, addEngine: AddEngineFn) => void
> = {
  thanaric_command_ship: buildThanaricCommandShip,
  vanati_command_ship: buildVanatiCommandShip,
  xyntaria_command_ship: buildXyntariaCommandShip,
};

export function getCommandShipTurretDeckY(unitId: string): number | null {
  if (unitId === 'thanaric_command_ship') return 4.6;
  if (unitId === 'vanati_command_ship') return 3.3;
  if (unitId === 'xyntaria_command_ship') return 3.6;
  return null;
}
