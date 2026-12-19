import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng, hash2, smoothstep } from '../utils/math';
import { terrainHeight } from './terrain';

export type TreeKind = 'oak' | 'pine' | 'birch' | 'maple';

export interface TreeHandle {
  group: THREE.Group;
  kind: TreeKind;
  phase: number;
  flex: number;
  freq: number;
  seed: number;
}

interface BlobSpec {
  radius: number;
  scale: [number, number, number];
  offset: [number, number, number];
  color: string;
}

interface BuildSpec {
  kind: TreeKind;
  x: number;
  z: number;
  scale: number;
  seed: number;
}

const WARM_TIP = new THREE.Color('#f6e8a8');

function computeColorAttribute(
  geo: THREE.BufferGeometry,
  base: THREE.Color,
  seed: number,
  yMin: number,
  yMax: number,
  lowMul: number,
  highMul: number,
  jitter: number,
  warm = 0.08,
): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  // Non-indexed geometry: three consecutive vertices form one facet.
  for (let i = 0; i < count; i += 3) {
    const face = i / 3;
    const tone = 1 + (hash2(seed * 3.17 + face * 0.61, face * 1.91 + seed * 0.37) - 0.5) * 2 * jitter;
    const yAvg = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const h = smoothstep(yMin, yMax, yAvg);
    const mul = (lowMul + (highMul - lowMul) * h) * tone;
    c.copy(base).multiplyScalar(mul);
    c.lerp(WARM_TIP, h * warm);
    for (let k = 0; k < 3 && i + k < count; k++) {
      colors[(i + k) * 3] = c.r;
      colors[(i + k) * 3 + 1] = c.g;
      colors[(i + k) * 3 + 2] = c.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function makeBlob(spec: BlobSpec, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(spec.radius, 1);
  geo.deleteAttribute('uv');
  const pos = geo.attributes.position;
  const r = spec.radius;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;
    const f =
      1 +
      0.14 * Math.sin(nx * 3.0 + seed * 1.3) +
      0.1 * Math.cos(ny * 2.6 + seed * 0.7) +
      0.09 * Math.sin(nz * 3.8 + seed * 2.1) +
      0.05 * Math.sin((nx + ny + nz) * 4.0 + seed);
    pos.setXYZ(
      i,
      nx * r * f * spec.scale[0] + spec.offset[0],
      ny * r * f * spec.scale[1] + spec.offset[1],
      nz * r * f * spec.scale[2] + spec.offset[2],
    );
  }
  geo.computeVertexNormals();

  const color = new THREE.Color(spec.color);
  const yMin = spec.offset[1] - r * spec.scale[1];
  const yMax = spec.offset[1] + r * spec.scale[1];
  computeColorAttribute(geo, color, seed * 1.71 + spec.offset[0] * 5.3 + spec.offset[1], yMin, yMax, 0.83, 1.08, 0.075, 0.1);
  return geo;
}

function makeConeTier(
  radius: number,
  height: number,
  offset: [number, number, number],
  color: string,
  seed: number,
  yaw: number,
): THREE.BufferGeometry {
  const base = new THREE.ConeGeometry(radius, height, 8, 1, false);
  const geo = base.toNonIndexed();
  base.dispose();
  geo.deleteAttribute('uv');
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr > radius * 0.15) {
      const angle = Math.atan2(z, x);
      const f = 1 + 0.15 * Math.sin(angle * 3 + seed * 1.3) + 0.11 * Math.cos(angle * 5 + seed * 0.8);
      const drop = (hash2(Math.round(angle * 4), seed) - 0.5) * height * 0.12;
      pos.setXYZ(i, x * f, y + drop * (0.5 - y / height), z * f);
    }
  }
  const yMin = -height / 2;
  const yMax = height / 2;
  geo.computeVertexNormals();
  const c = new THREE.Color(color);
  computeColorAttribute(geo, c, seed * 2.3, yMin, yMax, 0.78, 1.06, 0.085, 0.05);

  const m = new THREE.Matrix4()
    .makeTranslation(offset[0], offset[1], offset[2])
    .multiply(new THREE.Matrix4().makeRotationY(yaw));
  geo.applyMatrix4(m);
  return geo;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  const out = merged ?? parts[0];
  if (merged) {
    for (const p of parts) p.dispose();
  }
  return out;
}

const foliageMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0,
  flatShading: true,
});
const barkDeciduous = new THREE.MeshStandardMaterial({ color: '#7a563c', roughness: 0.9 });
const barkPine = new THREE.MeshStandardMaterial({ color: '#684a37', roughness: 0.9 });
const barkBirch = new THREE.MeshStandardMaterial({ color: '#e8dfd0', roughness: 0.86 });
const birchMark = new THREE.MeshStandardMaterial({ color: '#57483c', roughness: 0.9 });

function addBarkCylinder(
  parent: THREE.Group,
  rTop: number,
  rBottom: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rotZ = 0,
  rotX = 0,
  mat: THREE.Material = barkDeciduous,
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, height, 7, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rotX, 0, rotZ);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildOak(seed: number, palette: string[]): THREE.Group {
  const g = new THREE.Group();
  addBarkCylinder(g, 0.115, 0.2, 1.3, 0, 0.65, 0, 0, 0, barkDeciduous);
  // Root flare.
  addBarkCylinder(g, 0.2, 0.27, 0.24, 0, 0.1, 0, 0, 0, barkDeciduous);
  // Two supporting branches.
  addBarkCylinder(g, 0.055, 0.09, 0.7, 0.2, 1.28, 0.04, -0.68, 0.08, barkDeciduous);
  addBarkCylinder(g, 0.05, 0.08, 0.62, -0.19, 1.24, -0.05, 0.72, -0.1, barkDeciduous);

  const blobs: BlobSpec[] = [
    { radius: 0.76, scale: [1.04, 0.93, 1.04], offset: [0.0, 1.98, 0.0], color: palette[0] },
    { radius: 0.58, scale: [1.0, 0.9, 1.0], offset: [0.63, 1.78, 0.13], color: palette[1] },
    { radius: 0.6, scale: [1.0, 0.9, 1.0], offset: [-0.61, 1.84, -0.1], color: palette[2] },
    { radius: 0.52, scale: [1.0, 0.88, 1.0], offset: [0.1, 2.42, -0.06], color: palette[3] },
    { radius: 0.46, scale: [1.0, 0.9, 1.0], offset: [0.13, 1.74, 0.55], color: palette[1] },
    { radius: 0.5, scale: [1.0, 0.9, 1.0], offset: [-0.17, 1.8, -0.5], color: palette[2] },
  ];
  const parts = blobs.map((b, i) => makeBlob(b, seed + i * 1.37 + 0.4));
  const canopy = new THREE.Mesh(merge(parts), foliageMat);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  return g;
}

function buildMaple(seed: number, palette: string[]): THREE.Group {
  const g = new THREE.Group();
  addBarkCylinder(g, 0.1, 0.17, 1.3, 0, 0.65, 0, 0, 0, barkDeciduous);
  addBarkCylinder(g, 0.17, 0.22, 0.2, 0, 0.08, 0, 0, 0, barkDeciduous);
  addBarkCylinder(g, 0.048, 0.075, 0.6, 0.15, 1.25, 0.04, -0.62, 0.06, barkDeciduous);
  addBarkCylinder(g, 0.045, 0.07, 0.55, -0.16, 1.22, -0.04, 0.66, -0.08, barkDeciduous);

  const blobs: BlobSpec[] = [
    { radius: 0.68, scale: [1.2, 0.8, 1.12], offset: [0.0, 1.86, 0.02], color: palette[0] },
    { radius: 0.5, scale: [1.08, 0.82, 1.0], offset: [-0.58, 1.7, 0.12], color: palette[1] },
    { radius: 0.52, scale: [1.1, 0.82, 1.0], offset: [0.6, 1.72, -0.08], color: palette[2] },
    { radius: 0.42, scale: [1.0, 0.86, 1.0], offset: [0.12, 2.2, -0.08], color: palette[3] },
    { radius: 0.4, scale: [1.0, 0.85, 1.0], offset: [0.18, 1.58, 0.46], color: palette[2] },
    { radius: 0.36, scale: [1.0, 0.85, 1.0], offset: [-0.24, 1.62, -0.42], color: palette[1] },
  ];
  const parts = blobs.map((b, i) => makeBlob(b, seed + i * 1.29 + 2.1));
  const canopy = new THREE.Mesh(merge(parts), foliageMat);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  return g;
}

function buildBirch(seed: number, palette: string[]): THREE.Group {
  const g = new THREE.Group();
  // Slender, slightly leaning trunk made of two segments.
  addBarkCylinder(g, 0.075, 0.115, 1.45, 0, 0.72, 0, 0, 0, barkBirch);
  addBarkCylinder(g, 0.05, 0.075, 0.9, 0.08, 1.86, 0.02, -0.13, 0.04, barkBirch);
  // Dark birch marks.
  for (const [my, mx] of [
    [0.5, 0],
    [0.92, 0.01],
    [1.32, -0.01],
    [1.85, 0.06],
    [2.2, 0.1],
  ] as Array<[number, number]>) {
    const mark = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.1, 0.03, 7), birchMark);
    mark.position.set(mx, my, 0);
    if (my > 1.4) mark.scale.setScalar(0.62);
    mark.castShadow = false;
    g.add(mark);
  }
  addBarkCylinder(g, 0.035, 0.05, 0.6, -0.13, 2.12, 0.02, 0.65, 0, barkBirch);
  addBarkCylinder(g, 0.03, 0.045, 0.55, 0.22, 2.26, 0.0, -0.7, 0.05, barkBirch);

  const blobs: BlobSpec[] = [
    { radius: 0.52, scale: [1.0, 1.05, 1.0], offset: [0.16, 2.36, 0.02], color: palette[0] },
    { radius: 0.42, scale: [1.0, 1.0, 1.0], offset: [-0.26, 2.18, 0.05], color: palette[1] },
    { radius: 0.4, scale: [1.0, 1.0, 1.0], offset: [0.32, 2.78, -0.04], color: palette[2] },
    { radius: 0.38, scale: [1.0, 1.0, 1.0], offset: [-0.14, 2.76, -0.08], color: palette[1] },
    { radius: 0.36, scale: [1.0, 1.0, 1.0], offset: [0.06, 2.02, 0.24], color: palette[2] },
  ];
  const parts = blobs.map((b, i) => makeBlob(b, seed + i * 1.53 + 0.2));
  const canopy = new THREE.Mesh(merge(parts), foliageMat);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  return g;
}

function buildPine(seed: number, palette: string[]): THREE.Group {
  const g = new THREE.Group();
  addBarkCylinder(g, 0.085, 0.16, 1.45, 0, 0.72, 0, 0, 0, barkPine);
  const tiers: Array<{ r: number; h: number; y: number; dx: number; dz: number }> = [
    { r: 0.8, h: 0.9, y: 1.24, dx: 0.0, dz: 0.02 },
    { r: 0.65, h: 0.84, y: 1.62, dx: 0.04, dz: -0.03 },
    { r: 0.5, h: 0.76, y: 2.0, dx: -0.03, dz: 0.03 },
    { r: 0.34, h: 0.7, y: 2.36, dx: 0.02, dz: 0.0 },
  ];
  const parts = tiers.map((t, i) =>
    makeConeTier(t.r, t.h, [t.dx, t.y, t.dz], palette[i % palette.length], seed + i * 2.11 + 0.5, i * 0.7 + seed),
  );
  const canopy = new THREE.Mesh(merge(parts), foliageMat);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  return g;
}

const TREE_SPECS: BuildSpec[] = [
  { kind: 'oak', x: 3.85, z: -0.45, scale: 1.06, seed: 3 },
  { kind: 'pine', x: 2.55, z: -2.25, scale: 1.04, seed: 5 },
  { kind: 'pine', x: 1.0, z: -3.05, scale: 0.84, seed: 8 },
  { kind: 'birch', x: -0.55, z: -3.15, scale: 0.98, seed: 12 },
  { kind: 'oak', x: -3.3, z: 0.45, scale: 1.0, seed: 17 },
  { kind: 'oak', x: -3.78, z: -1.55, scale: 0.72, seed: 21 },
  { kind: 'maple', x: -1.78, z: 2.82, scale: 0.82, seed: 27 },
];

const PALETTES: Record<TreeKind, string[]> = {
  oak: ['#7fae58', '#95bf61', '#70a052', '#9bc565', '#8ab65c', '#69974d'],
  maple: ['#e3a048', '#ecb659', '#d98f3e', '#f1c066', '#e7a94f', '#d5853b'],
  birch: ['#a4c768', '#95bd60', '#b3d174', '#a9cb6e', '#9bc264'],
  pine: ['#4f7d5d', '#5a8a64', '#4a7659', '#629069'],
};

export function buildTrees(): { group: THREE.Group; handles: TreeHandle[] } {
  const group = new THREE.Group();
  group.name = 'trees';
  const handles: TreeHandle[] = [];
  const rng = createRng(2026);

  for (const spec of TREE_SPECS) {
    let tree: THREE.Group;
    const palette = PALETTES[spec.kind];
    if (spec.kind === 'oak') tree = buildOak(spec.seed, palette);
    else if (spec.kind === 'maple') tree = buildMaple(spec.seed, palette);
    else if (spec.kind === 'birch') tree = buildBirch(spec.seed, palette);
    else tree = buildPine(spec.seed, palette);

    tree.name = `tree-${spec.kind}`;
    const y = terrainHeight(spec.x, spec.z);
    tree.position.set(spec.x, y - 0.04, spec.z);
    tree.scale.setScalar(spec.scale);
    tree.rotation.y = rng() * Math.PI * 2;
    group.add(tree);

    const flexByKind: Record<TreeKind, number> = { oak: 1.0, pine: 0.55, birch: 1.35, maple: 1.08 };
    const phase = rng() * Math.PI * 2;
    handles.push({
      group: tree,
      kind: spec.kind,
      phase,
      flex: flexByKind[spec.kind],
      freq: 1.15 + rng() * 0.55,
      seed: spec.seed,
    });
    tree.rotation.set(0, tree.rotation.y, 0);
  }

  return { group, handles };
}

/**
 * Shared-wind sway. At zero wind the amplitude collapses to zero; stronger
 * wind bends more, with a slow gust modulation so the grove feels alive.
 */
export function updateTrees(handles: TreeHandle[], time: number, wind: number): void {
  const w = Math.max(0, wind);
  const baseLean = 0.1 * Math.pow(w, 1.35);
  for (const t of handles) {
    const gust = 0.72 + 0.2 * Math.sin(time * 0.63 + t.phase * 0.4) + 0.1 * Math.sin(time * 1.71 + t.seed);
    const amp = 0.092 * Math.pow(w, 1.05) * t.flex * gust;
    const freq = t.freq * (0.75 + 0.65 * w);
    const swing = Math.sin(time * freq + t.phase);
    const swing2 = Math.sin(time * freq * 1.83 + t.phase * 1.7) * 0.32;
    const rotZ = -(baseLean + amp * (swing + swing2)) * 0.92 * (1 + (t.flex - 1) * 0.35);
    const rotX = (baseLean * 0.42 + amp * 0.5 * Math.cos(time * freq * 0.81 + t.phase * 1.3)) * 0.55;
    t.group.rotation.z = rotZ;
    t.group.rotation.x = rotX;
  }
}
