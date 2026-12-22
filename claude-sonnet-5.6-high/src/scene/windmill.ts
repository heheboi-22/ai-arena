/** A stubby stone-and-plaster windmill whose sails turn with the wind. */
import * as THREE from 'three';
import { TAU } from '../math';
import { Builder } from './kit';
import { heightAt, WINDMILL } from './terrain';
import type { Animated, Frame } from './types';

const HUB_Y = 2.56;
const BLADE_Z = 0.9;
/** Radians per second at full wind. */
export const MAX_SPIN = 3.4;

export interface Windmill extends Animated {
  group: THREE.Group;
  rotor: THREE.Group;
  topAt(x: number, z: number): number;
}

export function createWindmill(): Windmill {
  const group = new THREE.Group();
  const ground = heightAt(WINDMILL.x, WINDMILL.z) - 0.08;
  group.position.set(WINDMILL.x, ground, WINDMILL.z);
  group.rotation.y = WINDMILL.yaw;

  const b = new Builder();
  // Turn the octagons so that a flat facet, not an edge, faces front.
  const facet: [number, number, number] = [0, Math.PI / 8, 0];
  b.cylinder(0.8, 0.88, 0.42, 8, '#a2968a', { pos: [0, 0.2, 0], shade: 0.12, rot: facet });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    b.block(0.2, 0.14, 0.09, i % 2 ? '#bcb0a2' : '#968a7e', {
      pos: [Math.sin(a) * 0.82, 0.12 + (i % 3) * 0.08, Math.cos(a) * 0.82],
      rot: [0, a, 0],
      shade: 0.1,
    });
  }
  b.cylinder(0.52, 0.74, 2.3, 8, '#f1e2c2', { pos: [0, 1.52, 0], shade: 0.05, rot: facet });
  b.cylinder(0.705, 0.725, 0.1, 8, '#8f6141', { pos: [0, 0.66, 0], rot: facet });
  b.cylinder(0.555, 0.575, 0.1, 8, '#8f6141', { pos: [0, 2.2, 0], rot: facet });

  // Cap and weather finial.
  b.cylinder(0.66, 0.6, 0.16, 8, '#8f6141', { pos: [0, 2.72, 0], rot: facet });
  b.add(new THREE.ConeGeometry(0.74, 0.82, 8), '#54857e', { pos: [0, 3.2, 0], shade: 0.14, rot: facet });
  b.cylinder(0.02, 0.02, 0.28, 5, '#5a4535', { pos: [0, 3.72, 0] });
  b.add(new THREE.SphereGeometry(0.07, 8, 6), '#e8b65c', { pos: [0, 3.86, 0] });

  // Door and windows sit on the flat front facet of the octagon.
  const face = (y: number) => (0.74 - ((y - 0.37) / 2.3) * 0.22) * Math.cos(Math.PI / 8);
  const tilt = -Math.atan(0.22 / 2.3);
  b.block(0.36, 0.62, 0.07, '#8f6141', { pos: [0, 0.71, face(0.71) + 0.01], rot: [tilt, 0, 0] });
  b.block(0.27, 0.54, 0.05, '#c4644a', { pos: [0, 0.68, face(0.68) + 0.045], rot: [tilt, 0, 0] });
  for (const [y, yaw] of [
    [1.55, 0],
    [1.55, Math.PI / 2],
    [1.55, -Math.PI / 2],
    [1.95, Math.PI],
  ] as const) {
    const r = face(y) + 0.015;
    const pos: [number, number, number] = [Math.sin(yaw) * r, y, Math.cos(yaw) * r];
    b.block(0.27, 0.32, 0.06, '#8f6141', { pos, rot: [0, yaw, 0] });
    b.box(0.18, 0.23, 0.08, '#56707a', { pos, rot: [0, yaw, 0] });
    b.box(0.022, 0.23, 0.09, '#8f6141', { pos, rot: [0, yaw, 0] });
  }

  // Axle housing.
  b.cylinder(0.1, 0.13, 0.55, 8, '#6e4a33', { pos: [0, HUB_Y, 0.6], rot: [Math.PI / 2, 0, 0] });
  group.add(b.build());

  const sails = new Builder();
  sails.cylinder(0.16, 0.16, 0.14, 8, '#6e4a33', { rot: [Math.PI / 2, 0, 0] });
  sails.add(new THREE.ConeGeometry(0.11, 0.16, 8), '#e8b65c', { pos: [0, 0, 0.14], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Blade-local (across, along) rotated into the rotor plane.
    const put = (x: number, y: number, z: number): [number, number, number] => [x * c - y * s, x * s + y * c, z];
    const rot: [number, number, number] = [0, 0, a];
    sails.block(0.075, 1.72, 0.06, '#7a5238', { pos: put(0, 0.86, 0), rot }, 0.015);
    sails.box(0.37, 1.22, 0.018, i % 2 ? '#f7ecd2' : '#f3e3c2', { pos: put(0.23, 1.04, -0.01), rot });
    for (let k = 0; k <= 5; k++) {
      sails.box(0.42, 0.028, 0.048, '#8f6141', { pos: put(0.23, 0.43 + k * 0.244, -0.008), rot });
    }
    sails.box(0.032, 1.25, 0.048, '#8f6141', { pos: put(0.43, 1.04, -0.008), rot });
  }
  const rotor = new THREE.Group();
  rotor.position.set(0, HUB_Y, BLADE_Z);
  rotor.rotation.z = 0.38;
  rotor.add(sails.build());
  group.add(rotor);

  return {
    group,
    rotor,
    topAt(x, z) {
      const d = Math.hypot(x - WINDMILL.x, z - WINDMILL.z);
      return d < 0.72 ? ground + 3.6 - (d / 0.72) * 0.8 : -Infinity;
    },
    update(f: Frame) {
      // Speed is linear in wind, so calm means perfectly still.
      rotor.rotation.z = (rotor.rotation.z - f.wind * MAX_SPIN * f.dt) % TAU;
    },
  };
}
