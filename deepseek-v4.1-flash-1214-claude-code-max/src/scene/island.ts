import * as THREE from 'three';
import { createGrainTexture } from '../utils/textures';
import { TAU, clamp, hash2, smoothstep } from '../utils/math';
import {
  POND_WATER_Y,
  edgeRadius,
  pondLocal,
  pondShoreRadius,
  terrainHeight,
} from './terrain';

export interface IslandBuild {
  group: THREE.Group;
  ground: THREE.Mesh;
}

const GRASS_LIGHT = new THREE.Color('#95bd66');
const GRASS_BASE = new THREE.Color('#7ca655');
const GRASS_DEEP = new THREE.Color('#658f49');
const GRASS_DRY = new THREE.Color('#a3b569');
const SAND_LIGHT = new THREE.Color('#dcc9a0');
const SAND_DARK = new THREE.Color('#bfa77c');
const MUD_SHALLOW = new THREE.Color('#7d9586');
const MUD_DEEP = new THREE.Color('#3f5f63');
const GRASS_EDGE = new THREE.Color('#688f4e');
const DIRT_EDGE = new THREE.Color('#78543a');
const DIRT = new THREE.Color('#a2724a');
const DIRT_WARM = new THREE.Color('#b8865b');
const ROCK_COOL = new THREE.Color('#6c7180');
const ROCK_WARM = new THREE.Color('#a38e77');
const ROCK_LIGHT = new THREE.Color('#cdbba0');
const ROCK_DEEP = new THREE.Color('#555b74');
const MOSS = new THREE.Color('#7b9860');
const MOSS_LIGHT = new THREE.Color('#97ae70');
const UNDER_LIP_GREEN = new THREE.Color('#7d9c59');

function buildGround(): THREE.Mesh {
  const rings = 46;
  const segs = 140;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const c = new THREE.Color();
  const tmp = new THREE.Color();

  const pushVertex = (x: number, z: number, y: number) => {
    positions.push(x, y, z);
    uvs.push(x * 0.42, z * 0.42);

    // --- Painted grass ---
    const lf =
      0.5 +
      0.28 * Math.sin(x * 0.75 + 1.1) * Math.cos(z * 0.62 - 0.3) +
      0.16 * Math.sin(x * 1.9 + z * 1.4 + 0.4) +
      0.1 * Math.cos(z * 2.6 - x * 1.2);
    c.copy(GRASS_BASE).lerp(GRASS_LIGHT, clamp(lf - 0.25, 0, 1));
    c.lerp(GRASS_DEEP, clamp(0.55 - lf, 0, 1) * 0.9);
    const dry = smoothstep(0.55, 0.9, 0.5 + 0.5 * Math.sin(x * 0.9 - z * 0.7 + 2.1));
    c.lerp(GRASS_DRY, dry * 0.22);
    // Subtle per-vertex brush jitter.
    const jit = 1 + (hash2(Math.round(x * 9.7), Math.round(z * 9.1)) - 0.5) * 0.07;
    c.multiplyScalar(jit);

    // --- Pond bowl: sand, wet mud, then depth ---
    const p = pondLocal(x, z);
    const shoreR = pondShoreRadius(p.angle);
    if (p.r < shoreR * 1.25) {
      const rel = y - POND_WATER_Y;
      const sandMix = 1 - smoothstep(0.035, 0.145, rel);
      if (sandMix > 0.001) {
        const sandTone = 0.5 + 0.5 * Math.sin(p.angle * 7 + p.r * 9);
        tmp.copy(SAND_LIGHT).lerp(SAND_DARK, sandTone * 0.55 + 0.15);
        // A darker "wet" band right at the waterline.
        tmp.lerp(MUD_SHALLOW, (1 - smoothstep(-0.01, 0.035, rel)) * 0.6);
        c.lerp(tmp, sandMix);
      }
      const mudMix = 1 - smoothstep(-0.08, -0.005, rel);
      if (mudMix > 0.001) {
        const depth = clamp(-rel / 0.42, 0, 1);
        tmp.copy(MUD_SHALLOW).lerp(MUD_DEEP, depth);
        c.lerp(tmp, mudMix * 0.92);
      }
    }

    // Slightly darker, richer grass at the very rim to frame the top.
    const r = Math.hypot(x, z);
    const rho = r / edgeRadius(Math.atan2(z, x));
    c.lerp(GRASS_DEEP, smoothstep(0.86, 1.0, rho) * 0.28);

    colors.push(c.r, c.g, c.b);
  };

  // Centre vertex.
  pushVertex(0, 0, terrainHeight(0, 0));

  for (let i = 1; i <= rings; i++) {
    const rho = i / rings;
    for (let j = 0; j < segs; j++) {
      const angle = (j / segs) * TAU;
      const R = edgeRadius(angle);
      const r = R * rho;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = i === rings ? 0 : terrainHeight(x, z);
      pushVertex(x, z, y);
    }
  }

  const ringIndex = (i: number, j: number) => 1 + (i - 1) * segs + ((j + segs) % segs);

  // Centre fan (counter-clockwise seen from above).
  for (let j = 0; j < segs; j++) {
    indices.push(0, ringIndex(1, j + 1), ringIndex(1, j));
  }
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = ringIndex(i, j);
      const b = ringIndex(i + 1, j + 1);
      const cIdx = ringIndex(i + 1, j);
      const d = ringIndex(i, j + 1);
      indices.push(a, b, cIdx, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const grain = createGrainTexture(11, 1, 1, 0.1);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: grain,
    roughness: 0.96,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-ground';
  mesh.receiveShadow = true;
  return mesh;
}

interface ProfilePoint {
  s: number;
  rad: number;
  y: number;
}

// Radial silhouette of the floating rock: grassy lip, soil cliff, rocky shelf,
// then a tapering, slightly crooked keel.
const PROFILE: ProfilePoint[] = [
  { s: 0.0, rad: 0.99, y: 0.012 },
  { s: 0.016, rad: 1.004, y: -0.012 },
  { s: 0.042, rad: 1.02, y: -0.055 },
  { s: 0.075, rad: 1.018, y: -0.11 },
  { s: 0.11, rad: 1.0, y: -0.19 },
  { s: 0.148, rad: 0.97, y: -0.285 },
  { s: 0.18, rad: 0.952, y: -0.36 },
  { s: 0.2, rad: 1.012, y: -0.44 },
  { s: 0.245, rad: 1.026, y: -0.53 },
  { s: 0.3, rad: 1.0, y: -0.68 },
  { s: 0.37, rad: 0.95, y: -0.9 },
  { s: 0.4, rad: 0.9, y: -1.02 },
  { s: 0.48, rad: 0.882, y: -1.28 },
  { s: 0.56, rad: 0.81, y: -1.55 },
  { s: 0.6, rad: 0.71, y: -1.7 },
  { s: 0.68, rad: 0.675, y: -1.98 },
  { s: 0.77, rad: 0.56, y: -2.3 },
  { s: 0.81, rad: 0.43, y: -2.52 },
  { s: 0.87, rad: 0.36, y: -2.72 },
  { s: 0.93, rad: 0.24, y: -2.98 },
  { s: 0.975, rad: 0.13, y: -3.2 },
  { s: 1.0, rad: 0.0, y: -3.36 },
];

function buildUnderside(): THREE.Mesh {
  const segs = 68;
  const rows = PROFILE.length;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const c = new THREE.Color();
  const tmp = new THREE.Color();

  for (let j = 0; j < segs; j++) {
    const theta = (j / segs) * TAU;
    const R = edgeRadius(theta);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    // The keel hangs lower and leans slightly off-centre.
    const depthScale = 1 + 0.1 * Math.sin(2 * theta + 0.7) + 0.05 * Math.sin(4 * theta + 1.9);
    const cx = -0.34;
    const cz = 0.22;

    for (let k = 0; k < rows; k++) {
      const p = PROFILE[k];
      const s = p.s;
      const rockW = smoothstep(0.17, 0.32, s);
      const jitterRad = rockW * (hash2(j * 0.73 + 1.3, k * 1.91 + 0.5) - 0.5) * 0.075;
      const lobe =
        1 +
        rockW *
          (0.07 * Math.sin(3 * theta + s * 3.6 + 1.2) +
            0.055 * Math.sin(5 * theta - s * 4.6 + 0.4) +
            0.04 * Math.sin(8 * theta + s * 6.0 + 2.0) +
            0.055 * Math.cos(2 * theta - s * 2.2 + 0.6) +
            jitterRad);

      const rad = p.rad <= 0 ? 0 : R * p.rad * lobe;
      const shift = Math.pow(s, 1.4);
      const yLump = rockW * (0.09 * Math.sin(4 * theta + s * 6.5 + 0.6) * s + (hash2(j * 1.7 + 0.4, k * 0.9 + 2.2) - 0.5) * 0.09);
      const x = cx * shift + cosT * rad;
      const z = cz * shift + sinT * rad;
      const y = p.rad <= 0 ? -3.36 + 0.1 * Math.sin(2 * theta + 0.8) : p.y * depthScale + yLump;

      positions.push(x, y, z);
      uvs.push((j / segs) * 6, s * 4.0);

      // ---- Painted soil, patchy moss and layered rock ----
      if (s < 0.2) {
        const depthT = smoothstep(0.0, 0.18, s);
        c.copy(DIRT_EDGE).lerp(DIRT, depthT).lerp(DIRT_WARM, 0.2 + 0.3 * Math.sin(theta * 4 + s * 9));
        // Turf stain right under the grass lip.
        const green = (1 - smoothstep(0.0, 0.06, s)) * (0.55 + 0.25 * Math.sin(theta * 5 + 1.0));
        c.lerp(UNDER_LIP_GREEN, clamp(green, 0, 1) * 0.7);
        c.lerp(GRASS_EDGE, (1 - smoothstep(0.0, 0.028, s)) * 0.45);
        c.multiplyScalar(1 + 0.09 * Math.sin(theta * 7 + s * 12));
      } else {
        const warp = 1.35 * Math.sin(theta * 2 + 0.4) + 0.8 * Math.sin(theta * 3.5 + 1.0);
        const strata = 0.5 + 0.5 * Math.sin(y * 4.4 + warp + s * 2.2);
        c.copy(ROCK_COOL).lerp(ROCK_WARM, smoothstep(0.15, 0.85, strata));
        // Broad patches of lighter stone so the cliff doesn't look banded.
        const patch = 0.5 + 0.5 * Math.sin(theta * 2.7 + s * 2.4 + 1.3);
        c.lerp(ROCK_LIGHT, patch * 0.24);
        // Pale mineral veins that meander across the cliff.
        const vein = smoothstep(0.6, 0.9, 0.5 + 0.5 * Math.sin(y * 6.2 - theta * 2.8 + 0.8 * Math.sin(theta * 5 + 1.0)));
        c.lerp(ROCK_LIGHT, vein * 0.45);
        // Deep keel sinks into cooler shadow tones.
        c.lerp(ROCK_DEEP, smoothstep(-1.3, -3.2, y) * 0.42);
        // Patchy moss cushions on the shelf under the soil cliff.
        const mossPatches = smoothstep(0.05, 0.7, Math.sin(theta * 2.6 + 0.8) + 0.3 * Math.sin(theta * 5 + 2.1));
        const shelf = smoothstep(0.29, 0.205, s) * smoothstep(0.185, 0.2, s);
        const mossTone = 0.5 + 0.5 * Math.sin(theta * 3.2 + 0.9);
        tmp.copy(MOSS).lerp(MOSS_LIGHT, mossTone);
        c.lerp(tmp, clamp(shelf * (0.28 + 0.8 * mossPatches), 0, 1) * 0.85);
        // Facet-to-facet value shift keeps the hand-chiselled feel.
        c.multiplyScalar(1 + (hash2(j * 0.6 + 2.1, k * 1.3 + 0.7) - 0.5) * 0.16);
      }
      colors.push(c.r, c.g, c.b);
    }
  }

  // Vertices were pushed column-major (angle outer, profile row inner).
  const idx = (k: number, j: number) => ((j + segs) % segs) * rows + k;
  for (let k = 0; k < rows - 1; k++) {
    for (let j = 0; j < segs; j++) {
      const a = idx(k, j);
      const b = idx(k, j + 1);
      const cIdx = idx(k + 1, j);
      const d = idx(k + 1, j + 1);
      indices.push(a, b, cIdx, b, d, cIdx);
    }
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexed.setIndex(indices);
  const geo = indexed.toNonIndexed();
  indexed.dispose();
  geo.computeVertexNormals();

  const grain = createGrainTexture(23, 1, 1, 0.08);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: grain,
    roughness: 0.94,
    metalness: 0,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-underside';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Dangling roots peeking out from beneath the soil band. */
function buildRoots(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'island-roots';
  const mat = new THREE.MeshStandardMaterial({ color: '#5e412d', roughness: 0.9 });
  const defs: Array<{ angle: number; length: number; radial: number; wobble: number }> = [
    { angle: 0.72, length: 1.05, radial: -0.28, wobble: 0.16 },
    { angle: 2.28, length: 1.3, radial: -0.34, wobble: 0.2 },
    { angle: 3.72, length: 0.95, radial: -0.22, wobble: 0.14 },
    { angle: 5.15, length: 1.15, radial: -0.3, wobble: 0.18 },
    { angle: 5.85, length: 0.8, radial: -0.2, wobble: 0.12 },
  ];

  defs.forEach((d, i) => {
    const R = edgeRadius(d.angle);
    const startR = R * 0.955;
    const p0 = new THREE.Vector3(Math.cos(d.angle) * startR, -0.26, Math.sin(d.angle) * startR);
    const p1 = new THREE.Vector3(
      Math.cos(d.angle + 0.08) * (startR + d.radial * 0.45) + d.wobble * 0.3,
      -0.26 - d.length * 0.36,
      Math.sin(d.angle + 0.08) * (startR + d.radial * 0.45) - d.wobble * 0.2,
    );
    const p2 = new THREE.Vector3(
      Math.cos(d.angle - 0.05) * (startR + d.radial * 0.9) - d.wobble * 0.4,
      -0.26 - d.length * 0.7,
      Math.sin(d.angle - 0.05) * (startR + d.radial * 0.9) + d.wobble * 0.25,
    );
    const p3 = new THREE.Vector3(
      Math.cos(d.angle + 0.02) * (startR + d.radial * 1.2) + (i % 2 ? 0.08 : -0.06),
      -0.26 - d.length,
      Math.sin(d.angle + 0.02) * (startR + d.radial * 1.2) + 0.05,
    );
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const tube = new THREE.TubeGeometry(curve, 14, 0.02 + (i % 2) * 0.005, 5, false);
    const mesh = new THREE.Mesh(tube, mat);
    mesh.castShadow = false;
    group.add(mesh);
  });
  return group;
}

export function buildIsland(): IslandBuild {
  const group = new THREE.Group();
  group.name = 'island';
  const ground = buildGround();
  const underside = buildUnderside();
  group.add(ground, underside, buildRoots());
  return { group, ground };
}
