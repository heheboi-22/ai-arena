import * as THREE from 'three';
import { LAYOUT, toLocal } from './layout';
import { heightAt } from './terrain';
import { glowTexture } from './textures';
import type { Materials } from './materials';
import { mergeStatic } from '../lib/merge';

const W = 1.5;
const D = 1.2;
const BASE_H = 0.16;
const WALL_H = 0.85;
const WALL_TOP = BASE_H + WALL_H;
const RISE = 0.55;
const HALF_D = D / 2 + 0.16;
const DOOR_X = -0.35;

export interface Cottage {
  group: THREE.Group;
  light: THREE.PointLight;
  glow: THREE.SpriteMaterial;
  /** Walls get a faint warm emissive while the house is hovered. */
  wallMaterial: THREE.MeshStandardMaterial;
  /** World-space smoke origin at the chimney mouth. */
  chimneyTop: THREE.Vector3;
}

function box(
  parent: THREE.Object3D,
  material: THREE.Material,
  size: [number, number, number],
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

interface WindowOpts {
  x: number;
  y: number;
  z: number;
  rotY: number;
  w?: number;
  h?: number;
  flowers?: string[];
}

function addWindow(parent: THREE.Object3D, M: Materials, glow: THREE.SpriteMaterial, opts: WindowOpts): void {
  const g = new THREE.Group();
  g.position.set(opts.x, opts.y, opts.z);
  g.rotation.y = opts.rotY;
  const w = opts.w ?? 0.34;
  const h = opts.h ?? 0.32;
  const f = 0.045;

  box(g, M.window, [w, h, 0.02], [0, 0, 0.005]);
  box(g, M.woodLight, [w + f, f, 0.05], [0, h / 2, 0.02]);
  box(g, M.woodLight, [w + f, f, 0.05], [0, -h / 2, 0.02]);
  box(g, M.woodLight, [f, h, 0.05], [-w / 2, 0, 0.02]);
  box(g, M.woodLight, [f, h, 0.05], [w / 2, 0, 0.02]);
  box(g, M.woodLight, [0.02, h, 0.03], [0, 0, 0.02]);
  box(g, M.woodLight, [w, 0.02, 0.03], [0, 0, 0.02]);
  box(g, M.woodLight, [w + 0.12, 0.035, 0.09], [0, -h / 2 - 0.035, 0.04]);

  const sw = 0.11;
  box(g, M.shutter, [sw, h + 0.02, 0.025], [-(w / 2 + sw / 2 + 0.035), 0, 0.02], [0, 0.16, 0]);
  box(g, M.shutter, [sw, h + 0.02, 0.025], [w / 2 + sw / 2 + 0.035, 0, 0.02], [0, -0.16, 0]);

  if (opts.flowers) {
    box(g, M.woodDark, [w + 0.1, 0.07, 0.08], [0, -h / 2 - 0.085, 0.05]);
    opts.flowers.forEach((color, i) => {
      const bloom = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.028, 0),
        new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }),
      );
      bloom.position.set(-w / 2 + 0.05 + (i * (w - 0.1)) / Math.max(1, opts.flowers!.length - 1), -h / 2 - 0.03, 0.05);
      bloom.castShadow = true;
      g.add(bloom);
    });
  }

  // A soft halo just outside the glass, faded in by the atmosphere at night.
  const sprite = new THREE.Sprite(glow);
  sprite.scale.setScalar(Math.max(w, h) * 2.6);
  sprite.position.z = 0.09;
  g.add(sprite);
  parent.add(g);
}

export function createCottage(M: Materials): Cottage {
  const group = new THREE.Group();
  group.name = 'cottage';

  const glow = new THREE.SpriteMaterial({
    map: glowTexture(),
    color: new THREE.Color('#ffc98a'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const wallMaterial = M.plaster.clone();
  wallMaterial.emissive = new THREE.Color('#ffd9a0');
  wallMaterial.emissiveIntensity = 0;

  // Stone footing.
  box(group, M.stone, [W + 0.16, BASE_H + 0.1, D + 0.16], [0, (BASE_H - 0.1) / 2 + 0.05, 0]);

  // Plaster walls and gable ends.
  box(group, wallMaterial, [W, WALL_H, D], [0, BASE_H + WALL_H / 2, 0]);
  const gable = new THREE.Shape();
  gable.moveTo(-D / 2, 0);
  gable.lineTo(D / 2, 0);
  gable.lineTo(0, RISE);
  gable.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth: 0.06, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(gableGeo, wallMaterial);
    mesh.position.set(side * (W / 2 - 0.03) + (side > 0 ? -0.03 : 0.03), WALL_TOP, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Timber frame: corner posts, plates and studs.
  const post = 0.07;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(group, M.wood, [post, WALL_H, post], [sx * (W / 2 - post / 2), BASE_H + WALL_H / 2, sz * (D / 2 - post / 2)]);
    }
  }
  box(group, M.wood, [W + 0.02, 0.06, D + 0.02], [0, WALL_TOP - 0.03, 0]);
  box(group, M.wood, [W + 0.02, 0.06, D + 0.02], [0, BASE_H + 0.03, 0]);
  for (const sx of [-1, 1]) {
    box(group, M.wood, [0.055, WALL_H, 0.055], [sx * 0.36, BASE_H + WALL_H / 2, D / 2 - 0.02]);
    box(group, M.wood, [0.055, WALL_H, 0.055], [sx * 0.36, BASE_H + WALL_H / 2, -D / 2 + 0.02]);
  }

  // Roof: two slopes plus a ridge cap.
  const slopeLen = Math.hypot(HALF_D, RISE);
  const slopeAngle = Math.atan2(RISE, HALF_D);
  for (const side of [-1, 1]) {
    box(
      group,
      M.roof,
      [W + 0.34, 0.05, slopeLen],
      [0, WALL_TOP + RISE / 2 + 0.02, side * (HALF_D / 2)],
      [side * slopeAngle, 0, 0],
    );
  }
  box(group, M.roofDark, [W + 0.4, 0.07, 0.14], [0, WALL_TOP + RISE + 0.035, 0]);

  // Chimney through the back slope.
  const cx = -0.42;
  const cz = -0.18;
  box(group, M.stone, [0.26, 0.95, 0.26], [cx, 1.47, cz]);
  box(group, M.stoneLight, [0.34, 0.07, 0.34], [cx, 1.97, cz]);

  // Door with frame, knob, step and a little awning.
  box(group, M.wood, [0.36, 0.62, 0.045], [DOOR_X, BASE_H + 0.31, D / 2 + 0.012]);
  box(group, M.woodLight, [0.05, 0.68, 0.055], [DOOR_X - 0.205, BASE_H + 0.34, D / 2 + 0.02]);
  box(group, M.woodLight, [0.05, 0.68, 0.055], [DOOR_X + 0.205, BASE_H + 0.34, D / 2 + 0.02]);
  box(group, M.woodLight, [0.51, 0.055, 0.06], [DOOR_X, BASE_H + 0.7, D / 2 + 0.02]);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), M.brass);
  knob.position.set(DOOR_X + 0.12, BASE_H + 0.31, D / 2 + 0.045);
  knob.castShadow = true;
  group.add(knob);
  box(group, M.stoneLight, [0.52, 0.1, 0.24], [DOOR_X, 0.05, D / 2 + 0.2]);
  box(group, M.roof, [0.58, 0.035, 0.26], [DOOR_X, BASE_H + 0.78, D / 2 + 0.12], [0.32, 0, 0]);

  // Windows: front (with flower box), right side, back.
  const wy = BASE_H + 0.46;
  addWindow(group, M, glow, {
    x: 0.38,
    y: wy,
    z: D / 2 + 0.01,
    rotY: 0,
    w: 0.38,
    flowers: ['#f2a3b3', '#fff2d4', '#e8b3ef', '#f2a3b3'],
  });
  addWindow(group, M, glow, { x: W / 2 + 0.01, y: wy, z: 0.05, rotY: Math.PI / 2, flowers: ['#fff2d4', '#f6c469'] });
  addWindow(group, M, glow, { x: 0, y: wy, z: -D / 2 - 0.01, rotY: Math.PI, w: 0.32 });

  // Lantern beside the door.
  const lantern = new THREE.Group();
  lantern.position.set(DOOR_X + 0.34, BASE_H + 0.62, D / 2 + 0.03);
  box(lantern, M.woodDark, [0.03, 0.03, 0.1], [0, 0.08, -0.04]);
  box(lantern, M.woodDark, [0.1, 0.02, 0.1], [0, -0.065, 0]);
  box(lantern, M.lamp, [0.075, 0.11, 0.075], [0, 0, 0]);
  box(lantern, M.woodDark, [0.02, 0.13, 0.02], [0.045, 0, 0.045]);
  box(lantern, M.woodDark, [0.02, 0.13, 0.02], [-0.045, 0, 0.045]);
  const lanternGlow = new THREE.Sprite(glow);
  lanternGlow.scale.setScalar(0.42);
  lantern.add(lanternGlow);
  group.add(lantern);

  // The light that actually spills out of the house.
  const light = new THREE.PointLight('#ffb463', 0, 6, 2);
  light.position.set(0, BASE_H + 0.45, 0);
  group.add(light);

  mergeStatic(group);

  group.position.set(LAYOUT.cottage.x, heightAt(LAYOUT.cottage.x, LAYOUT.cottage.z), LAYOUT.cottage.z);
  group.rotation.y = LAYOUT.cottage.rotY;
  group.updateMatrixWorld(true);

  const chimneyTop = group.localToWorld(new THREE.Vector3(cx, 2.04, cz));

  return { group, light, glow, wallMaterial, chimneyTop };
}

/**
 * Roof surface height above the cottage's ground at a world XZ point, or null when
 * the point is not over the roof. Rain uses this so drops land on the roof, not in it.
 */
export function cottageRoofAt(x: number, z: number): number | null {
  const local = toLocal(x, z, LAYOUT.cottage.x, LAYOUT.cottage.z, LAYOUT.cottage.rotY);
  if (Math.abs(local.x) > W / 2 + 0.17 || Math.abs(local.z) > HALF_D) return null;
  return WALL_TOP + RISE * (1 - Math.abs(local.z) / HALF_D) + 0.05;
}