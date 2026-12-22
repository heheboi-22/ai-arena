/** Path stones, fence, garden bits, rocks, flowers and grass tufts. */
import * as THREE from 'three';
import { createRng, TAU } from '../math';
import { Builder } from './kit';
import { distanceToPath, PATHS } from './paths';
import { heightAt, HOUSE, insetDistance, outlineRadius, polar, pondDistance, WINDMILL } from './terrain';

const TREE_SPOTS: [number, number][] = [
  [-3.55, -0.45],
  [-2.75, -3.05],
  [-1.45, -3.85],
  [-4.05, -2.3],
  [0.75, -3.95],
  [-3.35, 2.15],
  [4.4, 0.15],
  [4.2, -3.05],
];

/** True where small plants can grow without poking through something. */
function isOpenGround(x: number, z: number, margin = 0): boolean {
  return (
    insetDistance(x, z) > 0.35 &&
    pondDistance(x, z) > 1.3 + margin &&
    distanceToPath(x, z) > 0.4 + margin &&
    Math.hypot((x - HOUSE.x) / 1.2, z - HOUSE.z) > 1.55 + margin &&
    Math.hypot(x - WINDMILL.x, z - WINDMILL.z) > 1.05 + margin &&
    TREE_SPOTS.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 0.32)
  );
}

function pathStones(b: Builder): void {
  const rng = createRng(3);
  PATHS.forEach((line, index) => {
    let carry = index ? 0.42 : 0.12;
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      for (; carry < length; carry += 0.4) {
        const t = carry / length;
        const x = ax + (bx - ax) * t + (rng() - 0.5) * 0.12;
        const z = az + (bz - az) * t + (rng() - 0.5) * 0.12;
        if (insetDistance(x, z) < 0.18) continue;
        const r = 0.14 + rng() * 0.06;
        b.cylinder(r, r * 1.08, 0.07, 7, ['#d9cdb6', '#cabca5', '#e3d8c2'][Math.floor(rng() * 3)], {
          pos: [x, heightAt(x, z) + 0.012, z],
          rot: [0, rng() * TAU, 0],
          scale: [1.15, 1, 0.85],
        });
      }
      carry -= length;
    }
  });
}

/** Post-and-rail fence following the coastline between two angles. */
function fence(b: Builder, from: number, to: number): void {
  const count = Math.max(2, Math.round(((to - from) * 5.2) / 0.52));
  const posts = Array.from({ length: count + 1 }, (_, i) => {
    const theta = from + ((to - from) * i) / count;
    const [x, z] = polar(theta, outlineRadius(theta) - 0.34);
    return new THREE.Vector3(x, heightAt(x, z), z);
  });
  posts.forEach((p, i) => {
    b.block(0.11, 0.52, 0.11, '#b07f55', { pos: [p.x, p.y + 0.22, p.z], rot: [0, i * 0.3, 0], shade: 0.16 }, 0.025);
    b.add(new THREE.ConeGeometry(0.082, 0.09, 4), '#a0714b', { pos: [p.x, p.y + 0.52, p.z], rot: [0, i * 0.3 + Math.PI / 4, 0] });
    const next = posts[i + 1];
    if (!next) return;
    const mid = p.clone().add(next).multiplyScalar(0.5);
    const dx = next.x - p.x;
    const dz = next.z - p.z;
    const length = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);
    const roll = Math.atan2(next.y - p.y, length);
    for (const h of [0.18, 0.37]) {
      b.box(length, 0.055, 0.045, '#c28f62', { pos: [mid.x, mid.y + h, mid.z], rot: [0, yaw, roll], shade: 0.1 });
    }
  });
}

function garden(b: Builder): void {
  // Mailbox where the path meets the edge.
  {
    const x = 0.28;
    const z = 4.3;
    const y = heightAt(x, z);
    b.cylinder(0.035, 0.045, 0.55, 6, '#8f6141', { pos: [x, y + 0.25, z] });
    b.block(0.24, 0.2, 0.34, '#c4644a', { pos: [x, y + 0.6, z], rot: [0, 0.25, 0] }, 0.09);
    b.box(0.02, 0.16, 0.05, '#f2c76a', { pos: [x + 0.14, y + 0.7, z - 0.02], rot: [0, 0.25, 0] });
  }
  // Woodpile against the left side of the house.
  {
    const rows = [4, 3, 2];
    rows.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        const x = -2.45;
        const z = -0.75 + i * 0.19 + row * 0.095;
        const y = heightAt(x, z) + 0.09 + row * 0.16;
        b.cylinder(0.09, 0.095, 0.52, 7, '#a8764c', { pos: [x, y, z], rot: [0, 0, Math.PI / 2], shade: 0.12 });
        for (const side of [-0.262, 0.262]) b.cylinder(0.07, 0.07, 0.012, 7, '#e0bd8c', { pos: [x + side, y, z], rot: [0, 0, Math.PI / 2] });
      }
    });
  }
  // Barrel by the front corner.
  {
    const x = 0.93;
    const z = 0.05;
    const y = heightAt(x, z);
    b.cylinder(0.17, 0.16, 0.42, 10, '#a06e46', { pos: [x, y + 0.2, z], shade: 0.14 });
    for (const h of [0.07, 0.31]) b.cylinder(0.18, 0.18, 0.04, 10, '#5d5a55', { pos: [x, y + h, z] });
    b.cylinder(0.14, 0.14, 0.02, 10, '#7fa7b5', { pos: [x, y + 0.415, z] });
  }
  // Bench under the oak, facing the pond.
  {
    const x = -2.2;
    const z = 1.7;
    const y = heightAt(x, z);
    const yaw = 1.2;
    const at = (lx: number, ly: number, lz: number): [number, number, number] => [
      x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      y + ly,
      z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
    ];
    b.block(0.82, 0.07, 0.28, '#c28f62', { pos: at(0, 0.27, 0), rot: [0, yaw, 0] });
    b.block(0.82, 0.14, 0.05, '#c28f62', { pos: at(0, 0.5, -0.14), rot: [-0.18, yaw, 0] });
    for (const lx of [-0.33, 0.33]) {
      b.box(0.07, 0.28, 0.24, '#7a5238', { pos: at(lx, 0.13, 0), rot: [0, yaw, 0] });
      b.box(0.06, 0.34, 0.05, '#7a5238', { pos: at(lx, 0.4, -0.13), rot: [-0.18, yaw, 0] });
    }
  }
}

function rocksAndMushrooms(b: Builder): void {
  const rocks: [number, number, number][] = [
    [3.95, 2.55, 0.34],
    [4.35, 2.2, 0.2],
    [3.7, 2.95, 0.16],
    [-4.75, 0.9, 0.3],
    [-4.5, 1.25, 0.17],
    [1.55, -3.2, 0.26],
    [4.75, -1.2, 0.3],
    [1.2, 4.55, 0.22],
    [-1.9, 4.2, 0.18],
    [3.5, -3.6, 0.2],
    [-0.1, -4.6, 0.24],
  ];
  rocks.forEach(([x, z, r], i) => {
    b.blob(r, i % 2 ? '#b5aca0' : '#a29a92', { pos: [x, heightAt(x, z) + r * 0.3, z], scale: [1.15, 0.75, 1], shade: 0.14 }, 0, 0.4);
    if (r > 0.25) b.blob(r * 0.42, '#86ad60', { pos: [x - r * 0.3, heightAt(x, z) + r * 0.75, z], scale: [1.2, 0.5, 1.2] });
  });
  const shrooms: [number, number, number][] = [
    [-2.05, -2.75, 1],
    [-1.85, -2.62, 0.65],
    [-3.6, 1.45, 0.8],
    [0.35, -3.45, 0.7],
  ];
  for (const [x, z, s] of shrooms) {
    const y = heightAt(x, z);
    b.cylinder(0.04 * s, 0.055 * s, 0.18 * s, 6, '#f3e8d0', { pos: [x, y + 0.08 * s, z] });
    b.add(new THREE.SphereGeometry(0.13 * s, 8, 4, 0, TAU, 0, Math.PI / 2), '#cf6650', { pos: [x, y + 0.15 * s, z] });
    for (let i = 0; i < 3; i++) {
      b.blob(0.022 * s, '#fbf1de', { pos: [x + Math.cos(i * 2.1) * 0.08 * s, y + 0.25 * s, z + Math.sin(i * 2.1) * 0.08 * s] });
    }
  }
}

function plants(b: Builder): void {
  const rng = createRng(19);
  const bush = (x: number, z: number, r: number) => {
    const y = heightAt(x, z);
    b.blob(r, '#6f9e56', { pos: [x, y + r * 0.6, z], shade: 0.14 }, 1);
    b.blob(r * 0.7, '#83b060', { pos: [x + r * 0.8, y + r * 0.4, z + r * 0.2], shade: 0.14 }, 1);
    b.blob(r * 0.6, '#5f8c4d', { pos: [x - r * 0.75, y + r * 0.35, z + r * 0.35], shade: 0.14 }, 1);
  };
  bush(-2.2, -1.95, 0.3);
  bush(0.95, -1.95, 0.26);
  bush(-4.2, -1.05, 0.24);
  bush(3.95, -1.55, 0.22);
  bush(-1.6, 3.9, 0.2);

  const petals = ['#fbf4e3', '#f6d36b', '#f0a09a', '#c7a4dc', '#fbf4e3'];
  const clusters: [number, number, number][] = [
    [-1.55, 0.95, 7],
    [-2.55, 3.1, 8],
    [-1.45, 2.75, 6],
    [0.55, 3.75, 9],
    [1.9, 4.05, 6],
    [-4.35, 0.2, 5],
    [4.35, 1.2, 6],
    [0.95, -2.7, 5],
    [-2.0, 4.0, 5],
  ];
  for (const [cx, cz, count] of clusters) {
    const color = petals[Math.floor(rng() * petals.length)];
    for (let i = 0; i < count; i++) {
      const x = cx + (rng() - 0.5) * 0.8;
      const z = cz + (rng() - 0.5) * 0.65;
      if (!isOpenGround(x, z, -0.12)) continue;
      const y = heightAt(x, z);
      const h = 0.1 + rng() * 0.1;
      b.box(0.018, h, 0.018, '#5f8a48', { pos: [x, y + h / 2, z] });
      b.add(new THREE.CylinderGeometry(0.058, 0.03, 0.028, 6), color, { pos: [x, y + h, z], rot: [(rng() - 0.5) * 0.5, rng() * TAU, 0] });
      b.box(0.028, 0.028, 0.028, '#e9a83f', { pos: [x, y + h + 0.018, z] });
    }
  }

  // Grass tufts.
  let placed = 0;
  for (let i = 0; i < 900 && placed < 240; i++) {
    const theta = rng() * TAU;
    const [x, z] = polar(theta, Math.sqrt(rng()) * outlineRadius(theta));
    if (!isOpenGround(x, z)) continue;
    placed++;
    const y = heightAt(x, z);
    const color = rng() > 0.5 ? '#80ab58' : '#9cc06a';
    for (let k = 0; k < 3; k++) {
      const h = 0.09 + rng() * 0.09;
      b.add(new THREE.ConeGeometry(0.028, h, 4), color, {
        pos: [x + (k - 1) * 0.045, y + h / 2 - 0.01, z + (rng() - 0.5) * 0.05],
        rot: [(rng() - 0.5) * 0.5, 0, (k - 1) * -0.35],
      });
    }
  }
}

export function createDetails(): THREE.Group {
  const group = new THREE.Group();
  const solid = new Builder();
  pathStones(solid);
  // Two runs of fence, leaving a gap where the path reaches the edge.
  fence(solid, 1.78, 2.62);
  fence(solid, 0.98, 1.44);
  fence(solid, -0.28, 0.2);
  garden(solid);
  rocksAndMushrooms(solid);
  group.add(solid.build());

  const soft = new Builder();
  plants(soft);
  group.add(soft.build(undefined, { cast: false }));
  return group;
}
