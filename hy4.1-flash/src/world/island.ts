import * as THREE from 'three';
import { clamp, makeRng, smoothstep, TAU } from '../util/math';

export const POND = {
  x: 0.45,
  z: 1.35,
  rx: 1.55,
  rz: 1.08,
  waterLevel: 0.15,
};

/** Irregular hand-drawn outline of the island. */
export function islandRadius(theta: number): number {
  return (
    4.72 +
    0.40 * Math.sin(3 * theta + 0.45) +
    0.28 * Math.cos(5 * theta - 1.15) +
    0.18 * Math.sin(7 * theta + 2.1) +
    0.10 * Math.cos(11 * theta + 0.3)
  );
}

export function islandTopBase(x: number, z: number): number {
  const theta = Math.atan2(z, x);
  const r = Math.hypot(x, z) / islandRadius(theta);
  return (
    0.38 +
    0.12 * (1 - r * r) +
    0.035 * Math.sin(x * 1.4 + 0.6) * Math.cos(z * 1.2 - 0.3) +
    0.018 * Math.sin(x * 3.1 - z * 2.4)
  );
}

/** Height of the grass / pond bed at a world XZ position. */
export function heightAt(x: number, z: number): number {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  const d = Math.hypot(dx, dz);
  const dip = 0.56 * smoothstep(1.34, 0.62, d);
  return islandTopBase(x, z) - dip;
}

export function isInsideIsland(x: number, z: number, margin = 0): boolean {
  const theta = Math.atan2(z, x);
  return Math.hypot(x, z) < islandRadius(theta) - margin;
}

/** Distance from pond center outward to where the terrain meets the water. */
export function pondShoreRadius(angle: number): number {
  const dirX = Math.cos(angle);
  const dirZ = Math.sin(angle);
  let lo = 0;
  let hi = 1.5;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    const x = POND.x + dirX * mid;
    const z = POND.z + dirZ * mid;
    if (heightAt(x, z) < POND.waterLevel) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

export function isInPond(x: number, z: number, margin = 0): boolean {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  return Math.hypot(dx, dz) < 1.28 - margin;
}

function pushTriangle(
  positions: number[],
  colors: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  color: THREE.Color,
): void {
  positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
}

function makeFlatMesh(positions: number[], colors: number[], roughness = 0.95): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness: 0,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function colorForGrass(rand: number, height: number, distToPond: number): THREE.Color {
  const palette = [0x648c4f, 0x6e9755, 0x76a05b, 0x5d8449, 0x81a861];
  const c = new THREE.Color(palette[Math.floor(rand * palette.length) % palette.length]);
  // A touch of sandy warm earth near the pond shoreline.
  const shore = 1 - smoothstep(0.0, 0.24, Math.abs(height - (POND.waterLevel + 0.02)));
  c.lerp(new THREE.Color(0x9d8b67), shore * 0.42 * (distToPond < 2.6 ? 1 : 0));
  return c;
}

export interface FloatingShard {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
}

export interface IslandHandleParts {
  group: THREE.Group;
  shards: FloatingShard[];
}

/** Sculpted grassy top, turf lip and faceted rocky underside. */
export function buildIsland(): IslandHandleParts {
  const group = new THREE.Group();
  group.name = 'island';
  const rand = makeRng(104729);
  const segments = 96;
  const rings = 26;

  // --- Grassy top ----------------------------------------------------------
  const topPos: number[] = [];
  const topCol: number[] = [];
  const grid: THREE.Vector3[][] = [];
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * TAU;
      const radius = islandRadius(theta) * r;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;
      row.push(new THREE.Vector3(x, heightAt(x, z), z));
    }
    grid.push(row);
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segments; i++) {
      const i2 = (i + 1) % segments;
      const a = grid[j][i];
      const b = grid[j][i2];
      const c = grid[j + 1][i2];
      const d = grid[j + 1][i];
      const cx = (a.x + c.x) * 0.5;
      const cz = (a.z + c.z) * 0.5;
      const dp = Math.hypot(cx - POND.x, cz - POND.z);
      const col1 = colorForGrass(rand(), a.y, dp);
      const col2 = colorForGrass(rand(), c.y, dp);
      pushTriangle(topPos, topCol, a, b, c, col1);
      pushTriangle(topPos, topCol, a, c, d, col2);
    }
  }
  group.add(makeFlatMesh(topPos, topCol, 0.98));

  // --- Turf overhang lip (gives the "cut miniature" silhouette) ------------
  const lipPos: number[] = [];
  const lipCol: number[] = [];
  const turfTop = new THREE.Color(0x5e8547);
  const turfBottom = new THREE.Color(0x465f38);
  const soil = new THREE.Color(0x735b42);
  for (let i = 0; i < segments; i++) {
    const t0 = (i / segments) * TAU;
    const t1 = ((i + 1) / segments) * TAU;
    const p = (theta: number, scale: number, y: number) => {
      const r = islandRadius(theta) * scale;
      return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
    };
    const h0 = heightAt(Math.cos(t0) * islandRadius(t0), Math.sin(t0) * islandRadius(t0));
    const h1 = heightAt(Math.cos(t1) * islandRadius(t1), Math.sin(t1) * islandRadius(t1));
    const a0 = p(t0, 1.008, h0 + 0.01);
    const a1 = p(t1, 1.008, h1 + 0.01);
    const b0 = p(t0, 1.015, h0 - 0.16);
    const b1 = p(t1, 1.015, h1 - 0.16);
    const c0 = p(t0, 0.975, h0 - 0.34);
    const c1 = p(t1, 0.975, h1 - 0.34);
    const g = turfTop.clone().lerp(turfBottom, 0.25 + rand() * 0.35);
    pushTriangle(lipPos, lipCol, a0, a1, b0, g);
    pushTriangle(lipPos, lipCol, a1, b1, b0, g);
    const s = soil.clone().multiplyScalar(0.88 + rand() * 0.22);
    pushTriangle(lipPos, lipCol, b0, b1, c0, s);
    pushTriangle(lipPos, lipCol, b1, c1, c0, s);
  }
  group.add(makeFlatMesh(lipPos, lipCol, 0.98));

  // --- Sculpted rocky underside -------------------------------------------
  const rockPos: number[] = [];
  const rockCol: number[] = [];
  const depthLevels = 11;
  const rockRings: THREE.Vector3[][] = [];
  for (let j = 0; j <= depthLevels; j++) {
    const t = j / depthLevels;
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * TAU;
      const jag =
        0.085 * Math.sin(theta * 5 + t * 5.2) +
        0.06 * Math.cos(theta * 9 - t * 3.6) +
        0.045 * Math.sin(theta * 13 + t * 8.1);
      const taper = Math.pow(1 - t, 0.78) * (1 - 0.12 * Math.sin(t * Math.PI));
      const radiusScale = clamp(taper + jag * (1 - t * 0.55) * Math.sin(t * Math.PI), 0.02, 1.03);
      const rimH = heightAt(Math.cos(theta) * islandRadius(theta), Math.sin(theta) * islandRadius(theta));
      const y = rimH - 0.32 - t * 2.88 + 0.22 * Math.sin(theta * 4 + t * 6) * t * (1 - t);
      const r = islandRadius(theta) * radiusScale;
      row.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }
    rockRings.push(row);
  }
  const rockPalette = [0xa5937d, 0x948371, 0x847467, 0xb09c82, 0x72685d, 0x9d8a75];
  for (let j = 0; j < depthLevels; j++) {
    for (let i = 0; i < segments; i++) {
      const i2 = (i + 1) % segments;
      const a = rockRings[j][i];
      const b = rockRings[j][i2];
      const c = rockRings[j + 1][i2];
      const d = rockRings[j + 1][i];
      const base = new THREE.Color(rockPalette[Math.floor(rand() * rockPalette.length)]);
      // Darker, cooler rock at depth; a hint of moss near the top.
      base.lerp(new THREE.Color(0x4a4b4c), (j / depthLevels) * 0.42);
      if (j < 2) base.lerp(new THREE.Color(0x6b7c52), (2 - j) * 0.18);
      base.multiplyScalar(0.9 + rand() * 0.2);
      pushTriangle(rockPos, rockCol, a, b, c, base);
      pushTriangle(rockPos, rockCol, a, c, d, base.clone().multiplyScalar(0.94));
    }
  }
  // Close the bottom cap.
  const tip = new THREE.Vector3(0.05, -3.15, -0.1);
  const last = rockRings[depthLevels];
  for (let i = 0; i < segments; i++) {
    const i2 = (i + 1) % segments;
    pushTriangle(rockPos, rockCol, last[i], last[i2], tip, new THREE.Color(0x4d4c4a));
  }
  group.add(makeFlatMesh(rockPos, rockCol, 0.94));

  // --- Protruding boulders on the cliff face -------------------------------
  const boulderGeo = new THREE.DodecahedronGeometry(1, 0);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0x837565,
    roughness: 0.95,
    flatShading: true,
  });
  for (let i = 0; i < 14; i++) {
    const theta = rand() * TAU;
    const t = 0.14 + rand() * 0.58;
    const r = islandRadius(theta) * Math.pow(1 - t, 0.78) * 0.96;
    const rimH = heightAt(Math.cos(theta) * islandRadius(theta), Math.sin(theta) * islandRadius(theta));
    const y = rimH - 0.32 - t * 2.88;
    const b = new THREE.Mesh(boulderGeo, boulderMat);
    b.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    b.scale.set(0.28 + rand() * 0.42, 0.22 + rand() * 0.35, 0.28 + rand() * 0.42);
    b.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // --- Hanging roots / vines ----------------------------------------------
  const rootMat = new THREE.MeshStandardMaterial({ color: 0x6b5642, roughness: 1 });
  for (let i = 0; i < 11; i++) {
    const theta = rand() * TAU;
    const r = islandRadius(theta) * (0.86 + rand() * 0.1);
    const rimH = heightAt(Math.cos(theta) * r, Math.sin(theta) * r);
    const len = 0.35 + rand() * 0.7;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(theta) * r, rimH - 0.1, Math.sin(theta) * r),
      new THREE.Vector3(Math.cos(theta) * (r + 0.06), rimH - len * 0.45, Math.sin(theta) * (r + 0.06)),
      new THREE.Vector3(Math.cos(theta) * (r - 0.04), rimH - len, Math.sin(theta) * (r - 0.04)),
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.016 + rand() * 0.014, 4, false), rootMat);
    root.castShadow = true;
    group.add(root);
  }

  // --- Small floating stone fragments around the underside ----------------
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x7c7063,
    roughness: 0.96,
    flatShading: true,
  });
  const shardSpecs = [
    { x: -3.5, y: -2.0, z: 2.6, s: 0.34 },
    { x: 3.2, y: -2.35, z: -1.9, s: 0.26 },
    { x: 0.4, y: -3.75, z: 1.1, s: 0.42 },
    { x: -1.9, y: -3.5, z: -1.2, s: 0.24 },
    { x: 2.4, y: -3.3, z: 2.9, s: 0.19 },
    { x: -4.6, y: -1.0, z: -1.8, s: 0.15 },
  ];
  const shards: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  shardSpecs.forEach((spec, idx) => {
    const mesh = new THREE.Mesh(boulderGeo, shardMat);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.scale.set(spec.s, spec.s * (0.7 + rand() * 0.4), spec.s * 0.9);
    mesh.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    mesh.castShadow = true;
    group.add(mesh);
    shards.push({ mesh, baseY: spec.y, phase: idx * 1.7 });
  });

  return { group, shards };
}
