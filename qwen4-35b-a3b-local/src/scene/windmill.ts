import * as THREE from 'three';
import { LAYOUT, WIND_DIR } from './layout';
import { heightAt } from './terrain';
import type { Materials } from './materials';
import { mergeStatic } from '../lib/merge';

const TOWER_H = 2.1;
const CAP_CENTER_Y = TOWER_H + 0.14;
const CAP_TOP = CAP_CENTER_Y + 0.5;
const ROTOR_Y = 2.45;
const ROTOR_Z = 0.58;

export interface Windmill {
  group: THREE.Group;
  /** Spin the rotor. `effectiveWind` is the smoothed, gusting strength 0..1. */
  update(dt: number, effectiveWind: number, motionScale: number): void;
}

function box(
  parent: THREE.Object3D,
  material: THREE.Material,
  size: [number, number, number],
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

export function createWindmill(M: Materials): Windmill {
  const group = new THREE.Group();
  group.name = 'windmill';

  // Stone footing and tapered plaster tower.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.26, 12), M.stone);
  base.position.y = 0.13;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, TOWER_H, 12), M.plaster);
  tower.position.y = 0.26 + TOWER_H / 2 - 0.1;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  for (const y of [0.85, 1.55]) {
    const r = 0.62 - ((y - 0.16) / TOWER_H) * 0.2 + 0.015;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 12), M.wood);
    band.position.y = y;
    band.castShadow = true;
    group.add(band);
  }

  // Gallery: platform, posts and a rail ring.
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 12), M.woodDark);
  deck.position.y = 1.42;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    box(group, M.wood, [0.035, 0.24, 0.035], [Math.cos(a) * 0.74, 1.57, Math.sin(a) * 0.74]);
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.018, 6, 20), M.wood);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 1.68;
  rail.castShadow = true;
  group.add(rail);

  // Door and a small lit window on the tower.
  box(group, M.woodDark, [0.3, 0.52, 0.05], [0, 0.52, 0.6]);
  box(group, M.window, [0.16, 0.16, 0.04], [0, 1.15, 0.5]);

  // Cap: a half-dome with a finial.
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    M.roofDark,
  );
  cap.position.y = TOWER_H + 0.14;
  cap.castShadow = true;
  group.add(cap);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.brass);
  finial.position.y = CAP_TOP + 0.02;
  group.add(finial);

  // Rotor: hub plus four lattice sails, built in the XY plane and spun around Z.
  // Mounted high and forward so the blade sweep (radius ~0.95) clears the gallery
  // deck (top at y≈1.45) and never dips into the tower.
  const yaw = new THREE.Group();
  yaw.position.set(0, ROTOR_Y, ROTOR_Z);
  group.add(yaw);

  // Axle from the cap out to the hub.
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8), M.woodDark);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, ROTOR_Y, ROTOR_Z - 0.2);
  axle.castShadow = true;
  group.add(axle);

  const rotor = new THREE.Group();
  yaw.add(rotor);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 10), M.woodDark);
  hub.rotation.x = Math.PI / 2;
  hub.castShadow = true;
  rotor.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    box(arm, M.woodDark, [0.045, 0.9, 0.035], [0, 0.5, 0]);
    box(arm, M.wood, [0.2, 0.035, 0.028], [0.12, 0.3, 0.014]);
    box(arm, M.wood, [0.2, 0.035, 0.028], [0.12, 0.62, 0.014]);
    box(arm, M.wood, [0.035, 0.72, 0.028], [0.2, 0.47, 0.014]);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.68), M.canvas);
    sail.position.set(0.115, 0.47, 0.032);
    sail.castShadow = true;
    arm.add(sail);
    rotor.add(arm);
  }

  mergeStatic(group, (o) => o === yaw);
  mergeStatic(rotor);

  // Face the rotor into the wind.
  yaw.rotation.y = Math.atan2(WIND_DIR.x, WIND_DIR.z);

  const groundY = heightAt(LAYOUT.windmill.x, LAYOUT.windmill.z);
  group.position.set(LAYOUT.windmill.x, groundY, LAYOUT.windmill.z);

  let spin = 0;
  return {
    group,
    update(dt, effectiveWind, motionScale) {
      spin += dt * (0.45 + effectiveWind * 3.4) * (0.35 + 0.65 * motionScale);
      rotor.rotation.z = spin;
    },
  };
}

/** Cap height above the windmill's ground at a world XZ point, or null when off-target. */
export function windmillRoofAt(x: number, z: number): number | null {
  const dx = x - LAYOUT.windmill.x;
  const dz = z - LAYOUT.windmill.z;
  if (dx * dx + dz * dz > 0.3) return null;
  return CAP_TOP - 0.05;
}