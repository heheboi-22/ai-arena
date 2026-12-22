/** The floating island: grassy top, scalloped turf lip, carved rock underside. */
import * as THREE from 'three';
import { createRng, hash3, smoothstep, TAU } from '../math';
import { Builder, jitter, materials } from './kit';
import { distanceToPath } from './paths';
import { heightAt, outlineRadius, polar, pondDistance } from './terrain';
import type { Animated, Frame } from './types';

const SEGMENTS = 120;

type Vertex = { p: THREE.Vector3; c: THREE.Color };

function toMesh(triangles: Vertex[], shade: number): THREE.Mesh {
  const positions = new Float32Array(triangles.length * 3);
  const colors = new Float32Array(triangles.length * 3);
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i].p;
    const k = 1 + (hash3(a.x, a.y + i * 0.01, a.z) - 0.5) * shade;
    for (let j = 0; j < 3; j++) {
      const { p, c } = triangles[i + j];
      positions.set([p.x, p.y, p.z], (i + j) * 3);
      colors.set([c.r * k, c.g * k, c.b * k], (i + j) * 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, materials.matte);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Stitches consecutive rings of equal vertex count, facing outwards/upwards. */
function stitch(rings: Vertex[][], out: Vertex[]): void {
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r];
    const b = rings[r + 1];
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      out.push(a[i], a[j], b[i], a[j], b[j], b[i]);
    }
  }
}

const grassA = new THREE.Color('#8fb865');
const grassB = new THREE.Color('#a9c874');
const grassC = new THREE.Color('#76a35a');
const sand = new THREE.Color('#dcc794');
const bed = new THREE.Color('#5f7466');
const dirt = new THREE.Color('#c4a371');

function groundColor(x: number, z: number): THREE.Color {
  const patch = Math.sin(x * 0.9 + 1.3) * Math.cos(z * 1.15) + 0.5 * Math.sin((x - z) * 2.1);
  const color = grassA.clone();
  if (patch > 0) color.lerp(grassB, Math.min(1, patch));
  else color.lerp(grassC, Math.min(1, -patch));
  color.lerp(dirt, smoothstep(0.42, 0.14, distanceToPath(x, z)) * 0.85);
  const d = pondDistance(x, z);
  color.lerp(sand, smoothstep(1.26, 1.06, d));
  color.lerp(bed, smoothstep(0.93, 0.7, d));
  return color;
}

function buildTop(): THREE.Mesh {
  const RINGS = 46;
  const triangles: Vertex[] = [];
  const rings: Vertex[][] = [];
  for (let r = 1; r <= RINGS; r++) {
    const t = r / RINGS;
    const ring: Vertex[] = [];
    for (let s = 0; s < SEGMENTS; s++) {
      // Nudge interior vertices so the facets don't read as a regular grid.
      const wob = r < RINGS ? (hash3(r, s, 1) - 0.5) * 0.6 : 0;
      const theta = ((s + wob + (r % 2) * 0.5 * (r < RINGS ? 1 : 0)) / SEGMENTS) * TAU;
      const [x, z] = polar(theta, outlineRadius(theta) * t);
      ring.push({ p: new THREE.Vector3(x, heightAt(x, z), z), c: groundColor(x, z) });
    }
    rings.push(ring);
  }
  const centre: Vertex = { p: new THREE.Vector3(0, heightAt(0, 0), 0), c: groundColor(0, 0) };
  for (let s = 0; s < SEGMENTS; s++) triangles.push(centre, rings[0][(s + 1) % SEGMENTS], rings[0][s]);
  stitch(rings, triangles);
  return toMesh(triangles, 0.075);
}

/** The turf that curls over the edge, with uneven little drips. */
function buildLip(): THREE.Mesh {
  const profile: { f: number; y: (edge: number, theta: number) => number; c: string }[] = [
    { f: 1, y: (edge) => edge, c: '#8bb462' },
    { f: 1.028, y: (edge) => edge - 0.1, c: '#82ad5b' },
    {
      f: 1.012,
      y: (edge, t) => edge - 0.3 - 0.2 * Math.abs(Math.sin(t * 17 + Math.sin(t * 5))) - 0.08 * Math.abs(Math.sin(t * 31)),
      c: '#6d964d',
    },
    { f: 0.93, y: (edge) => edge - 0.3, c: '#5c7f44' },
  ];
  const rings = profile.map(({ f, y, c }) => {
    const color = new THREE.Color(c);
    return Array.from({ length: SEGMENTS }, (_, s) => {
      const theta = (s / SEGMENTS) * TAU;
      const radius = outlineRadius(theta);
      const [ex, ez] = polar(theta, radius);
      const [x, z] = polar(theta, radius * f);
      return { p: new THREE.Vector3(x, y(heightAt(ex, ez), theta), z), c: color };
    });
  });
  const triangles: Vertex[] = [];
  stitch(rings, triangles);
  return toMesh(triangles, 0.06);
}

function buildRock(): THREE.Mesh {
  const SEG = 44;
  const bands: [factor: number, y: number, color: string, rough: number][] = [
    [0.95, -0.2, '#8d5f40', 0],
    [0.985, -0.62, '#a26f48', 0.12],
    [0.92, -1.0, '#8a5c40', 0.2],
    [0.82, -1.22, '#b39a83', 0.3],
    [0.75, -2.15, '#a68d79', 0.42],
    [0.56, -2.55, '#8e7769', 0.45],
    [0.47, -3.75, '#9a8274', 0.55],
    [0.29, -4.25, '#7d6a62', 0.5],
    [0.2, -5.65, '#8a7369', 0.5],
    [0.08, -6.45, '#6e5d59', 0.4],
  ];
  const rings = bands.map(([factor, y, hex, rough], b) => {
    const color = new THREE.Color(hex);
    return Array.from({ length: SEG }, (_, s) => {
      const theta = ((s + (b % 2) * 0.5) / SEG) * TAU;
      // Chunky ridges that line up between bands read as carved stone.
      const ridge = 1 + rough * 0.22 * Math.sin(theta * 7 + b * 0.9) + rough * (hash3(s, b, 3) - 0.5) * 0.55;
      const [x, z] = polar(theta, outlineRadius(theta) * factor * ridge);
      return { p: new THREE.Vector3(x, y + (hash3(b, s, 9) - 0.5) * rough * 0.75, z), c: color };
    });
  });
  const tipColor = new THREE.Color('#62534f');
  rings.push(Array.from({ length: SEG }, () => ({ p: new THREE.Vector3(0.3, -7.55, -0.2), c: tipColor })));
  const triangles: Vertex[] = [];
  stitch(rings, triangles);
  return toMesh(triangles, 0.14);
}

/** Stalactites, hanging vines and embedded stones that break up the underside. */
function buildUndersideDetails(): THREE.Mesh {
  const rng = createRng(11);
  const b = new Builder();
  const shard = (x: number, y: number, z: number, r: number, len: number, color: string) => {
    const g = new THREE.ConeGeometry(r, len, 6, 2);
    g.rotateX(Math.PI);
    jitter(g, r * 0.45, x * 3 + z);
    b.add(g, color, { pos: [x, y - len / 2, z], shade: 0.12, rot: [(rng() - 0.5) * 0.2, rng() * TAU, (rng() - 0.5) * 0.2] });
  };
  shard(2.6, -2.1, 1.4, 0.55, 1.9, '#927a6c');
  shard(-2.9, -2.0, 0.9, 0.62, 2.1, '#8a7368');
  shard(0.4, -3.1, 2.3, 0.5, 1.7, '#846f66');
  shard(-0.9, -3.4, -1.9, 0.55, 1.8, '#7d6a62');
  shard(1.9, -2.4, -2.4, 0.48, 1.5, '#8f786b');
  shard(-1.6, -3.9, 0.9, 0.38, 1.4, '#77655f');
  shard(3.7, -1.2, -0.6, 0.34, 1.1, '#a08875');
  shard(-3.6, -1.1, -1.8, 0.38, 1.2, '#a08875');

  // Stones peeking out of the soil band.
  for (let i = 0; i < 26; i++) {
    const theta = rng() * TAU;
    const [x, z] = polar(theta, outlineRadius(theta) * (0.93 + rng() * 0.04));
    b.blob(0.13 + rng() * 0.16, rng() > 0.5 ? '#c2ab90' : '#a89079', { pos: [x, -0.55 - rng() * 0.5, z], shade: 0.1 });
  }

  // Trailing vines.
  for (let i = 0; i < 17; i++) {
    const theta = (i / 17) * TAU + rng() * 0.25;
    const [x, z] = polar(theta, outlineRadius(theta) * 1.015);
    const top = heightAt(x * 0.98, z * 0.98) - 0.28;
    const length = 0.45 + rng() * 1.15;
    for (let y = 0; y < length; y += 0.15) {
      const sway = Math.sin(y * 4 + i) * 0.06;
      b.box(0.025, 0.17, 0.025, '#5e7f45', { pos: [x + sway, top - y, z] });
      b.blob(0.085 * (1 - (y / length) * 0.5), y % 0.3 > 0.15 ? '#7ea455' : '#93b864', {
        pos: [x + sway + Math.cos(theta + y * 9) * 0.07, top - y - 0.05, z + Math.sin(theta + y * 9) * 0.07],
        scale: [1, 0.6, 1],
      });
    }
  }
  return b.build();
}

/** Small rocks that drift around the island and sell the "floating" idea. */
function buildSatellites(): { group: THREE.Group; update: (f: Frame) => void } {
  const group = new THREE.Group();
  const rng = createRng(29);
  const spots: [number, number, number, number][] = [
    [6.6, -2.2, 1.0, 0.5],
    [-6.4, -1.4, 2.0, 0.62],
    [-4.4, -4.3, 3.0, 0.3],
    [4.2, -4.6, -1.2, 0.38],
    [1.6, -6.7, 1.4, 0.22],
    [-6.0, -3.1, -2.4, 0.26],
  ];
  const rocks = spots.map(([x, y, z, size], i) => {
    const b = new Builder();
    const rock = new THREE.ConeGeometry(size, size * 1.7, 7, 2);
    rock.rotateX(Math.PI);
    jitter(rock, size * 0.4, i * 4);
    b.add(rock, '#96806f', { pos: [0, -size * 0.85, 0], shade: 0.16 });
    b.blob(size * 1.12, '#8db563', { pos: [0, size * 0.02, 0], scale: [1, 0.34, 1], shade: 0.12 }, 1, 0.2);
    b.blob(size * 0.34, '#b5aca0', { pos: [-size * 0.45, size * 0.34, size * 0.2], scale: [1, 0.7, 1] });
    if (size > 0.45) {
      b.cylinder(0.04, 0.05, 0.22, 5, '#8a6142', { pos: [0, size * 0.22, 0] });
      b.cylinder(0, 0.22, 0.5, 7, '#5b8a5e', { pos: [0.02, size * 0.22 + 0.32, 0] });
    }
    const mesh = b.build();
    mesh.position.set(x, y, z);
    group.add(mesh);
    return { mesh, y, phase: rng() * TAU };
  });
  return {
    group,
    update(f) {
      for (const r of rocks) r.mesh.position.y = r.y + Math.sin(f.elapsed * 0.55 + r.phase) * 0.14 * f.motion;
    },
  };
}

export function createIsland(): { group: THREE.Group; satellites: THREE.Group } & Animated {
  const group = new THREE.Group();
  group.add(buildTop(), buildLip(), buildRock(), buildUndersideDetails());
  const satellites = buildSatellites();
  return { group, satellites: satellites.group, update: satellites.update };
}
