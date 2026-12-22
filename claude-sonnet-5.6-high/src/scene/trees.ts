/** Broadleaf, blossom and pine trees that lean and rustle with the wind. */
import * as THREE from 'three';
import { LEAN_AXIS, WIND_DIR } from '../environment/wind';
import { createRng, lerp, TAU } from '../math';
import { Builder, jitter } from './kit';
import { heightAt } from './terrain';
import type { Animated, Frame } from './types';

type Kind = 'oak' | 'blossom' | 'pine';

const PLANTING: [kind: Kind, x: number, z: number, scale: number][] = [
  ['oak', -3.55, -0.45, 1.3],
  ['pine', -2.75, -3.05, 1.22],
  ['pine', -1.45, -3.85, 0.86],
  ['pine', -4.05, -2.3, 0.78],
  ['pine', 0.75, -3.95, 1.02],
  ['pine', 1.55, -4.15, 0.66],
  ['blossom', -3.35, 2.15, 0.82],
  ['oak', 4.4, 0.15, 0.66],
  ['pine', 4.2, -3.05, 0.7],
];

const FOLIAGE = {
  oak: ['#75a457', '#89b563', '#639150'],
  blossom: ['#eaaaa4', '#f4c3b8', '#dc9299'],
  pine: ['#46714f', '#538259', '#60905f'],
};

export interface Canopy {
  x: number;
  z: number;
  radius: number;
  top: number;
}

export interface Trees extends Animated {
  group: THREE.Group;
  canopies: Canopy[];
  /** Where blossom petals let go from. */
  blossom: THREE.Vector3;
}

export function createTrees(): Trees {
  const group = new THREE.Group();
  const rng = createRng(7);
  const canopies: Canopy[] = [];
  const blossom = new THREE.Vector3();

  const trees = PLANTING.map(([kind, x, z, scale]) => {
    const root = new THREE.Group();
    root.position.set(x, heightAt(x, z) - 0.05, z);
    root.scale.setScalar(scale);

    const trunk = new Builder();
    const crown = new Builder();
    const colors = FOLIAGE[kind];
    let crownY: number;
    let radius: number;
    let top: number;

    if (kind === 'pine') {
      crownY = 0.42;
      radius = 0.55;
      top = 2.3;
      trunk.cylinder(0.09, 0.14, 0.62, 6, '#86603f', { pos: [0, 0.3, 0] });
      const tiers: [r: number, h: number, y: number][] = [
        [0.72, 0.82, 0.3],
        [0.6, 0.74, 0.68],
        [0.46, 0.66, 1.06],
        [0.31, 0.6, 1.45],
      ];
      tiers.forEach(([r, h, y], i) => {
        const cone = new THREE.ConeGeometry(r, h, 9, 1);
        jitter(cone, 0.09, x * 9 + i);
        crown.add(cone, colors[i % 3], { pos: [0, y + h / 2 - 0.12, 0], rot: [0, rng() * TAU, 0], shade: 0.14 });
      });
    } else {
      crownY = 0.85;
      radius = 0.95;
      top = 2.55;
      trunk.cylinder(0.12, 0.22, 1.15, 7, '#8a6142', { pos: [0, 0.55, 0], shade: 0.1 });
      trunk.cylinder(0.05, 0.09, 0.62, 5, '#8a6142', { pos: [0.22, 1.08, 0.04], rot: [0, 0, -0.75] });
      trunk.cylinder(0.04, 0.08, 0.55, 5, '#8a6142', { pos: [-0.19, 0.98, -0.05], rot: [0.1, 0, 0.85] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.6;
        trunk.cylinder(0.02, 0.08, 0.32, 5, '#7c563a', {
          pos: [Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2],
          rot: [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15],
        });
      }
      const clumps: [number, number, number, number][] = [
        [0, 1.68, 0, 0.74],
        [0.55, 1.45, 0.14, 0.46],
        [-0.55, 1.5, -0.05, 0.5],
        [0.08, 1.42, 0.52, 0.42],
        [-0.12, 1.5, -0.52, 0.45],
        [0.22, 2.14, -0.08, 0.44],
        [-0.3, 2.02, 0.22, 0.38],
      ];
      clumps.forEach(([cx, cy, cz, r], i) => {
        crown.blob(r, colors[i % 3], { pos: [cx, cy - crownY, cz], shade: 0.13, rot: [rng(), rng() * TAU, rng()] }, 1, 0.2);
      });
      if (kind === 'blossom') {
        for (let i = 0; i < 26; i++) {
          const a = rng() * TAU;
          const v = rng() * 1.6 - 0.6;
          crown.blob(0.042, '#fbe0db', {
            pos: [Math.cos(a) * 0.82, 1.68 + v * 0.55 - crownY, Math.sin(a) * 0.74],
          });
        }
        blossom.set(x, root.position.y + 1.6 * scale, z);
      }
    }

    // Pine tiers are authored from the ground; shift them under the crown pivot.
    const crownMesh = crown.build();
    if (kind === 'pine') crownMesh.position.y = -crownY;
    const crownPivot = new THREE.Group();
    crownPivot.position.y = crownY;
    crownPivot.add(crownMesh);
    root.add(trunk.build(), crownPivot);
    group.add(root);
    canopies.push({ x, z, radius: radius * scale, top: root.position.y + top * scale });

    return { root, crownPivot, phase: rng() * TAU, stiffness: lerp(0.75, 1.15, rng()), phaseAcc: 0 };
  });

  const q = new THREE.Quaternion();
  let phase = 0;
  let flutter = 0;

  return {
    group,
    canopies,
    blossom,
    update(f: Frame) {
      // Accumulating phase (rather than time * speed) avoids jumps while the slider moves.
      phase += f.dt * (0.9 + 1.9 * f.wind);
      flutter += f.dt * (2.6 + 4.2 * f.wind);
      const gust = 0.75 + 0.25 * Math.sin(phase * 0.37);
      const calm = f.motion === 0 ? 0.4 : 1;
      for (const t of trees) {
        const along = t.phase - (t.root.position.x * WIND_DIR.x + t.root.position.z * WIND_DIR.z) * 0.6;
        const lean = f.wind * (0.035 + 0.04 * Math.sin(phase + along) * gust) * t.stiffness * calm;
        t.root.quaternion.setFromAxisAngle(LEAN_AXIS, lean);
        const rustle = f.wind * 0.04 * Math.sin(flutter + t.phase * 2) * gust * calm;
        t.crownPivot.quaternion.setFromAxisAngle(LEAN_AXIS, lean * 0.9 + rustle);
        q.setFromAxisAngle(WIND_DIR, rustle * 0.6);
        t.crownPivot.quaternion.multiply(q);
      }
    },
  };
}
