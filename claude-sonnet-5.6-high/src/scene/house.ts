/** The cottage: the focal point, and the thing you can tap to light up. */
import * as THREE from 'three';
import { lerp } from '../math';
import { Builder, glowTexture, materials } from './kit';
import { HOUSE, HOUSE_GROUND } from './terrain';
import type { Animated, Frame } from './types';

const SCALE = 1.14;
const W = 2.3;
const D = 1.7;
const WALL = 1.5;
const RISE = 1.05;
const SLOPE = Math.atan(RISE / (D / 2));
const OVERHANG = 0.2;

const COLORS = {
  cream: '#fbeed3',
  timber: '#8f6141',
  timberDark: '#6e4a33',
  roofA: '#b86a55',
  roofB: '#a95f4e',
  roofC: '#c47a62',
  stone: '#a89c8e',
  shutter: '#5d8c86',
  door: '#557f7a',
};

const AMBER = new THREE.Color('#ffb44d');

export interface House extends Animated {
  group: THREE.Group;
  /** World position of the chimney opening. */
  chimney: THREE.Vector3;
  /** Height of the roof at a world (x, z), or -Infinity when not above it. */
  roofAt(x: number, z: number): number;
}

export function createHouse(skyTint: THREE.Color): House {
  const group = new THREE.Group();
  group.position.set(HOUSE.x, HOUSE_GROUND - 0.01, HOUSE.z);
  group.rotation.y = HOUSE.yaw;
  group.scale.setScalar(SCALE);

  const b = new Builder();

  // Stone footing with a few proud stones.
  b.block(W + 0.14, 0.22, D + 0.14, '#97897b', { pos: [0, 0.09, 0] });
  for (let i = 0; i < 9; i++) {
    const x = -W / 2 + 0.12 + i * ((W - 0.24) / 8);
    for (const z of [D / 2 + 0.07, -D / 2 - 0.07]) {
      b.block(0.22, 0.13, 0.08, i % 2 ? '#b7aa9a' : COLORS.stone, { pos: [x, 0.08 + (i % 3) * 0.012, z], shade: 0.12 });
    }
  }

  // Walls and timber frame.
  b.block(W, WALL - 0.16, D, COLORS.cream, { pos: [0, 0.18 + (WALL - 0.16) / 2, 0] }, 0.03);
  for (const x of [-W / 2, W / 2]) {
    for (const z of [-D / 2, D / 2]) b.block(0.12, WALL - 0.12, 0.12, COLORS.timber, { pos: [x, WALL / 2 + 0.1, z] });
  }
  for (const z of [-D / 2, D / 2]) b.block(W + 0.1, 0.11, 0.1, COLORS.timber, { pos: [0, WALL - 0.02, z] });
  for (const x of [-W / 2, W / 2]) b.block(0.1, 0.11, D + 0.1, COLORS.timber, { pos: [x, WALL - 0.02, 0] });

  // Gable ends.
  const gable = new THREE.Shape();
  gable.moveTo(-D / 2, 0);
  gable.lineTo(D / 2, 0);
  gable.lineTo(0, RISE);
  gable.closePath();
  for (const side of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(gable, { depth: 0.09, bevelEnabled: false });
    g.translate(0, 0, -0.045);
    b.add(g, '#efdcb8', { pos: [side * (W / 2 - 0.045), WALL, 0], rot: [0, Math.PI / 2, 0] });
    b.block(0.08, 0.34, 0.08, COLORS.timber, { pos: [side * (W / 2), WALL + RISE - 0.22, 0] });
  }

  // Shingled roof, row by row.
  const ridgeY = WALL + RISE + 0.05;
  const run = D / 2 + OVERHANG;
  const length = run / Math.cos(SLOPE);
  const rows = 7;
  const rowLength = length / rows;
  const roofWidth = W + 0.44;
  for (const side of [1, -1]) {
    // Solid under-layer, so no gaps show between shingles.
    b.box(roofWidth - 0.08, 0.06, length, COLORS.roofB, {
      pos: [0, ridgeY - (Math.sin(SLOPE) * length) / 2 - 0.02, (side * Math.cos(SLOPE) * length) / 2],
      rot: [side * SLOPE, 0, 0],
    });
    for (let row = 0; row < rows; row++) {
      const s = (row + 0.5) * rowLength;
      const tiles = 9;
      const tileWidth = roofWidth / tiles;
      const offset = row % 2 ? tileWidth / 2 : 0;
      for (let i = 0; i <= tiles; i++) {
        const left = Math.max(-roofWidth / 2, -roofWidth / 2 + i * tileWidth - offset);
        const right = Math.min(roofWidth / 2, -roofWidth / 2 + (i + 1) * tileWidth - offset);
        if (right - left < 0.04) continue;
        const color = [COLORS.roofA, COLORS.roofB, COLORS.roofA, COLORS.roofC][(i * 3 + row * 5) % 4];
        const lift = 0.045 + (row % 2) * 0.004;
        b.block(
          right - left - 0.014,
          0.05,
          rowLength + 0.05,
          color,
          {
            pos: [
              (left + right) / 2,
              ridgeY - Math.sin(SLOPE) * s + Math.cos(SLOPE) * lift,
              side * (Math.cos(SLOPE) * s + Math.sin(SLOPE) * lift),
            ],
            rot: [side * (SLOPE - 0.05), 0, 0],
          },
          0.018,
        );
      }
    }
    // Barge boards along the gable edges.
    for (const x of [-roofWidth / 2 - 0.01, roofWidth / 2 + 0.01]) {
      b.block(0.07, 0.12, length + 0.05, COLORS.timberDark, {
        pos: [x, ridgeY - (Math.sin(SLOPE) * length) / 2 + 0.015, (side * Math.cos(SLOPE) * length) / 2 + side * 0.02],
        rot: [side * SLOPE, 0, 0],
      });
    }
  }
  b.block(roofWidth + 0.1, 0.11, 0.15, COLORS.timberDark, { pos: [0, ridgeY + 0.07, 0] });

  // Dormer above the door.
  const dormerZ = 0.6;
  b.block(0.62, 0.52, 0.5, COLORS.cream, { pos: [0, 2.03, dormerZ - 0.2] }, 0.02);
  const dormerGable = new THREE.Shape();
  dormerGable.moveTo(-0.31, 0);
  dormerGable.lineTo(0.31, 0);
  dormerGable.lineTo(0, 0.25);
  dormerGable.closePath();
  const dg = new THREE.ExtrudeGeometry(dormerGable, { depth: 0.5, bevelEnabled: false });
  b.add(dg, '#efdcb8', { pos: [0, 2.29, dormerZ - 0.45] });
  for (const side of [-1, 1]) {
    b.block(0.48, 0.07, 0.66, COLORS.roofC, { pos: [side * 0.18, 2.435, dormerZ - 0.17], rot: [0, 0, -side * 0.68] }, 0.02);
  }
  b.block(0.09, 0.08, 0.7, COLORS.timberDark, { pos: [0, 2.59, dormerZ - 0.17] });

  // Chimney.
  const chimneyX = 0.68;
  const chimneyZ = -0.4;
  b.block(0.34, 1.05, 0.34, '#b57660', { pos: [chimneyX, 2.34, chimneyZ] }, 0.03);
  for (let i = 0; i < 5; i++) {
    b.block(0.14, 0.07, 0.36, i % 2 ? '#c4836b' : '#a5684f', {
      pos: [chimneyX + (i % 2 ? 0.09 : -0.09), 2.3 + i * 0.12, chimneyZ],
    });
  }
  b.block(0.46, 0.11, 0.46, '#8d8177', { pos: [chimneyX, 2.91, chimneyZ] });
  b.cylinder(0.08, 0.1, 0.16, 8, '#9c5a45', { pos: [chimneyX, 3.03, chimneyZ] });

  // Arched front door.
  const arch = (hw: number, straight: number) => {
    const s = new THREE.Shape();
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(hw, straight);
    s.absarc(0, straight, hw, 0, Math.PI, false);
    s.closePath();
    return s;
  };
  const extrude = (shape: THREE.Shape, depth: number) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 7 });
  b.add(extrude(arch(0.32, 0.72), 0.06), COLORS.timber, { pos: [0, 0.18, D / 2 - 0.01] });
  b.add(extrude(arch(0.245, 0.7), 0.04), COLORS.door, { pos: [0, 0.19, D / 2 + 0.035] });
  for (const x of [-0.12, 0, 0.12]) b.box(0.012, 0.74, 0.01, '#43675f', { pos: [x, 0.57, D / 2 + 0.078] });
  b.add(new THREE.SphereGeometry(0.035, 8, 6), '#f2c76a', { pos: [0.15, 0.62, D / 2 + 0.095] });

  // Doorstep.
  b.block(0.82, 0.11, 0.34, '#bdb0a0', { pos: [0, 0.09, D / 2 + 0.2] });
  b.block(0.62, 0.07, 0.24, '#ab9e8f', { pos: [0, 0.035, D / 2 + 0.45] });

  // Lantern bracket beside the door.
  b.box(0.05, 0.04, 0.16, COLORS.timberDark, { pos: [0.43, 1.07, D / 2 + 0.07] });
  b.cylinder(0.015, 0.1, 0.07, 6, '#3f4a47', { pos: [0.43, 1.04, D / 2 + 0.14] });
  b.cylinder(0.07, 0.055, 0.03, 6, '#3f4a47', { pos: [0.43, 0.87, D / 2 + 0.14] });

  // Glass panes share one emissive material so all windows light together.
  const glass = new THREE.MeshStandardMaterial({
    color: '#8fb0bd',
    emissive: AMBER,
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0.1,
  });
  const glassParts = new Builder();
  const haloTexture = glowTexture(0.1);
  const haloMaterial = new THREE.MeshBasicMaterial({
    map: haloTexture,
    color: '#ffab45',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halos: THREE.Mesh[] = [];
  const addHalo = (x: number, y: number, z: number, yaw: number, size: number) => {
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(size, size), haloMaterial);
    halo.position.set(x, y, z);
    halo.rotation.y = yaw;
    halo.renderOrder = 2;
    halo.userData.noPick = true;
    halos.push(halo);
  };

  /** A framed window; (x, y, z) is on the wall surface and `yaw` faces outwards. */
  const windowAt = (x: number, y: number, z: number, yaw: number, opts: { w?: number; h?: number; shutters?: boolean; box?: boolean } = {}) => {
    const w = opts.w ?? 0.44;
    const h = opts.h ?? 0.5;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    // Local (right, up, out) to house space.
    const at = (r: number, u: number, o: number): [number, number, number] => [x + r * cos + o * sin, y + u, z - r * sin + o * cos];
    const rot: [number, number, number] = [0, yaw, 0];
    glassParts.box(w, h, 0.03, '#ffffff', { pos: at(0, 0, 0.012), rot });
    b.block(w + 0.14, 0.08, 0.09, COLORS.timber, { pos: at(0, h / 2 + 0.03, 0.03), rot }, 0.02);
    b.block(w + 0.18, 0.07, 0.13, COLORS.timberDark, { pos: at(0, -h / 2 - 0.02, 0.05), rot }, 0.02);
    for (const side of [-1, 1]) b.block(0.065, h + 0.04, 0.07, COLORS.timber, { pos: at((side * (w + 0.05)) / 2, 0, 0.028), rot }, 0.015);
    b.box(0.032, h, 0.02, COLORS.timber, { pos: at(0, 0, 0.038), rot });
    b.box(w, 0.032, 0.02, COLORS.timber, { pos: at(0, 0.02, 0.038), rot });
    if (opts.shutters) {
      for (const side of [-1, 1]) {
        const r = side * (w / 2 + 0.17);
        b.block(0.17, h + 0.04, 0.05, COLORS.shutter, { pos: at(r, 0, 0.035), rot }, 0.015);
        for (const u of [-0.14, 0.14]) b.box(0.17, 0.035, 0.02, '#4a716c', { pos: at(r, u, 0.065), rot });
      }
    }
    if (opts.box) {
      b.block(w + 0.14, 0.11, 0.14, COLORS.timber, { pos: at(0, -h / 2 - 0.12, 0.1), rot }, 0.02);
      const blooms = ['#f6d774', '#ee9c96', '#fbf3e4', '#c9a6d8'];
      for (let i = 0; i < 6; i++) {
        const r = -w / 2 + (i * w) / 5;
        b.blob(0.062, '#7ea455', { pos: at(r, -h / 2 - 0.06, 0.11) });
        b.blob(0.038, blooms[(i + (x > 0 ? 1 : 0)) % blooms.length], { pos: at(r + 0.02, -h / 2 - 0.005, 0.15) });
      }
    }
    addHalo(...at(0, 0, 0.075), yaw, Math.max(w, h) * 2.5);
  };

  windowAt(-0.71, 0.8, D / 2, 0, { shutters: true, box: true, w: 0.4 });
  windowAt(0.73, 0.8, D / 2, 0, { shutters: true, box: true, w: 0.4 });
  windowAt(0.55, 0.8, -D / 2, Math.PI);
  windowAt(-0.55, 0.8, -D / 2, Math.PI);
  windowAt(W / 2, 0.8, 0.12, Math.PI / 2, { box: true });
  windowAt(-W / 2, 0.8, 0.12, -Math.PI / 2);
  windowAt(0, 2.07, dormerZ + 0.05, 0, { w: 0.28, h: 0.28 });

  // Round attic windows in the gables.
  for (const side of [-1, 1]) {
    const x = side * (W / 2 + 0.01);
    const yaw = (side * Math.PI) / 2;
    b.add(new THREE.TorusGeometry(0.19, 0.04, 6, 16), COLORS.timber, { pos: [x, WALL + 0.38, 0], rot: [0, yaw, 0] });
    b.box(0.02, 0.36, 0.026, COLORS.timber, { pos: [x + side * 0.02, WALL + 0.38, 0] });
    b.box(0.02, 0.026, 0.36, COLORS.timber, { pos: [x + side * 0.02, WALL + 0.38, 0] });
    glassParts.add(new THREE.CircleGeometry(0.18, 16), '#ffffff', { pos: [x, WALL + 0.38, 0], rot: [0, yaw, 0] });
    addHalo(x + side * 0.05, WALL + 0.38, 0, yaw, 0.95);
  }

  glassParts.add(new THREE.CylinderGeometry(0.062, 0.05, 0.14, 6), '#ffffff', { pos: [0.43, 0.955, D / 2 + 0.14] });
  addHalo(0.43, 0.96, D / 2 + 0.035, 0, 1.0);

  const body = b.build(materials.matte);
  const panes = glassParts.build(glass, { cast: false, receive: false });
  group.add(body, panes, ...halos);

  // Two lamps spill warm light onto the garden. Always present (at zero
  // intensity when off) so toggling never triggers a shader recompile.
  const porch = new THREE.PointLight('#ffb25a', 0, 6.5, 1.8);
  porch.position.set(0.1, 0.95, D / 2 + 0.75);
  const side = new THREE.PointLight('#ffb25a', 0, 5, 1.8);
  side.position.set(W / 2 + 0.7, 0.9, 0.1);
  group.add(porch, side);

  group.updateMatrixWorld(true);
  const chimney = group.localToWorld(new THREE.Vector3(chimneyX, 3.14, chimneyZ));

  const offGlass = new THREE.Color();
  const dayGlass = new THREE.Color('#93b4c0');
  const litGlass = new THREE.Color('#7a4a1e');

  const cos = Math.cos(HOUSE.yaw);
  const sin = Math.sin(HOUSE.yaw);

  return {
    group,
    chimney,
    roofAt(wx, wz) {
      const dx = wx - HOUSE.x;
      const dz = wz - HOUSE.z;
      const lx = (dx * cos - dz * sin) / SCALE;
      const lz = (dx * sin + dz * cos) / SCALE;
      if (Math.abs(lx) > roofWidth / 2 || Math.abs(lz) > run) return -Infinity;
      return group.position.y + (ridgeY + 0.07 - Math.abs(lz) * Math.tan(SLOPE)) * SCALE;
    },
    update(f: Frame) {
      const on = f.lights;
      offGlass.copy(dayGlass).lerp(skyTint, 0.35 + f.night * 0.45).multiplyScalar(lerp(1, 0.55, f.night));
      glass.color.copy(offGlass).lerp(litGlass, on);
      glass.emissiveIntensity = on * lerp(0.95, 1.5, f.night);
      haloMaterial.opacity = on * lerp(0.1, 0.55, f.night);
      for (const halo of halos) halo.visible = on > 0.005;
      porch.intensity = on * lerp(1.2, 7.5, f.night);
      side.intensity = on * lerp(0.6, 4.5, f.night);
    },
  };
}
