import * as THREE from 'three';
import { LAYOUT, WIND_DIR, fromLocal, toLocal } from './layout';
import { heightAt, islandFraction, rimRadius } from './terrain';
import { PALETTE } from './materials';
import type { Materials } from './materials';
import { TAU, rng } from '../lib/mathx';
import { mergeStatic } from '../lib/merge';

export interface Footprint {
  x: number;
  z: number;
  r: number;
}

interface Swaying {
  pivot: THREE.Group;
  phase: number;
}

export interface Nature {
  group: THREE.Group;
  /** Trunk and structure positions so props can keep their distance. */
  footprints: Footprint[];
  /** Tree pivots only — the pick ray tests these, not the grass or flowers. */
  treePivots: THREE.Object3D[];
  update(time: number, effectiveWind: number, motionScale: number): void;
}

const TREES: { x: number; z: number; pine: boolean }[] = [
  { x: -3.1, z: -1.6, pine: false },
  { x: 0.45, z: -2.95, pine: false },
  { x: 3.4, z: 0.3, pine: false },
  { x: -0.6, z: 3.05, pine: false },
  { x: 1.3, z: 2.9, pine: false },
  { x: -3.55, z: 0.55, pine: true },
  { x: 3.05, z: -0.95, pine: true },
];

const FLOWER_COLORS = ['#e86a8a', '#f2c14e', '#f7f1e3', '#b07cc6', '#ef8f5a'];

function blocked(x: number, z: number, footprints: Footprint[], margin: number): boolean {
  if (islandFraction(x, z) > 0.94 - margin * 0.05) return true;
  if (heightAt(x, z) < LAYOUT.waterLevel + 0.04) return true;
  const dc = Math.hypot(x - LAYOUT.cottage.x, z - LAYOUT.cottage.z);
  if (dc < LAYOUT.cottage.pad * 0.8 + margin) return true;
  const dp = Math.hypot(x - LAYOUT.pond.x, z - LAYOUT.pond.z);
  if (dp < LAYOUT.pond.r + 0.25 + margin) return true;
  const dw = Math.hypot(x - LAYOUT.windmill.x, z - LAYOUT.windmill.z);
  if (dw < 0.95 + margin) return true;
  const gl = toLocal(x, z, LAYOUT.garden.x, LAYOUT.garden.z, LAYOUT.garden.rotY);
  if (Math.abs(gl.x) < LAYOUT.garden.w / 2 + 0.2 + margin && Math.abs(gl.z) < LAYOUT.garden.d / 2 + 0.2 + margin) {
    return true;
  }
  for (const f of footprints) {
    if (Math.hypot(x - f.x, z - f.z) < f.r + margin) return true;
  }
  return false;
}

function createTree(M: Materials, x: number, z: number, pine: boolean, rand: () => number): Swaying {
  const pivot = new THREE.Group();
  pivot.position.set(x, heightAt(x, z), z);
  const s = 0.85 + rand() * 0.35;
  pivot.scale.setScalar(s);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.62, 7), M.bark);
  trunk.position.y = 0.31;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  pivot.add(trunk);

  if (pine) {
    const tiers: [number, number, number, THREE.Material][] = [
      [0.4, 0.55, 0.62, M.pine],
      [0.31, 0.48, 0.95, M.pineLight],
      [0.22, 0.4, 1.24, M.pine],
    ];
    for (const [r, h, y, mat] of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat);
      cone.position.y = y;
      cone.rotation.y = rand() * TAU;
      cone.castShadow = true;
      cone.receiveShadow = true;
      pivot.add(cone);
    }
  } else {
    const blobs: [number, number, number, number, THREE.Material][] = [
      [0, 0.3, 0, 0.4, M.leafA],
      [0.24, 0.12, 0.1, 0.28, M.leafB],
      [-0.2, 0.16, -0.12, 0.24, M.leafC],
      [0.05, 0.05, -0.24, 0.2, M.leafB],
    ];
    for (const [bx, by, bz, r, mat] of blobs) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.85 + rand() * 0.3), 0), mat);
      blob.position.set(bx + (rand() - 0.5) * 0.08, by, bz + (rand() - 0.5) * 0.08);
      blob.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU);
      blob.castShadow = true;
      blob.receiveShadow = true;
      pivot.add(blob);
    }
  }
  return { pivot, phase: rand() * TAU };
}

function createGrass(count: number, footprints: Footprint[], rand: () => number): {
  mesh: THREE.InstancedMesh;
  uniforms: { uTime: { value: number }; uWind: { value: number }; uWindDir: { value: THREE.Vector2 }; uIdle: { value: number } };
} {
  const geo = new THREE.ConeGeometry(0.04, 0.26, 4, 1, true);
  geo.translate(0, 0.13, 0);

  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: 0 },
    uWindDir: { value: new THREE.Vector2(WIND_DIR.x, WIND_DIR.z) },
    uIdle: { value: 1 },
  };

  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.uniforms.uWindDir = uniforms.uWindDir;
    shader.uniforms.uIdle = uniforms.uIdle;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWind;
        uniform vec2 uWindDir;
        uniform float uIdle;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 iPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float bladePhase = iPos.x * 2.7 + iPos.z * 3.9;
          float bend = position.y / 0.26;
          float gust = 0.55 + 0.45 * sin(uTime * 2.3 + bladePhase);
          float sway = uWind * gust * 0.16 + sin(uTime * 1.7 + bladePhase) * 0.01 * uIdle;
          transformed.x += uWindDir.x * bend * sway;
          transformed.z += uWindDir.y * bend * sway;
        #endif`,
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'grass';

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const color = new THREE.Color();
  const cA = new THREE.Color(PALETTE.grass);
  const cB = new THREE.Color(PALETTE.grassLight);
  const cC = new THREE.Color(PALETTE.grassDeep);

  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 30) {
    guard++;
    const theta = rand() * TAU;
    const r = Math.sqrt(rand()) * rimRadius(theta) * 0.97;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    if (blocked(x, z, footprints, 0.02)) continue;
    const y = heightAt(x, z);
    p.set(x, y - 0.015, z);
    e.set((rand() - 0.5) * 0.25, rand() * TAU, (rand() - 0.5) * 0.25);
    q.setFromEuler(e);
    const s = 0.7 + rand() * 0.7;
    sc.set(s, s * (0.8 + rand() * 0.5), s);
    m.compose(p, q, sc);
    mesh.setMatrixAt(placed, m);
    const t = rand();
    color.copy(t < 0.5 ? cA : t < 0.85 ? cB : cC).multiplyScalar(0.9 + rand() * 0.2);
    mesh.setColorAt(placed, color);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, uniforms };
}

function createGarden(M: Materials, rand: () => number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'garden';
  const { x, z, w, d, rotY } = LAYOUT.garden;
  const baseY = heightAt(x, z);
  group.position.set(x, baseY, z);
  group.rotation.y = rotY;

  const groundLocal = (lx: number, lz: number): number => {
    const wp = fromLocal(lx, lz, x, z, rotY);
    return heightAt(wp.x, wp.z) - baseY;
  };

  // Picket fence around the plot.
  const fence = new THREE.Group();
  const hw = w / 2;
  const hd = d / 2;
  const posts: [number, number][] = [];
  for (let lx = -hw; lx <= hw + 0.001; lx += 0.42) {
    posts.push([lx, -hd], [lx, hd]);
  }
  for (let lz = -hd + 0.42; lz <= hd - 0.42 + 0.001; lz += 0.42) {
    posts.push([-hw, lz], [hw, lz]);
  }
  for (const [lx, lz] of posts) {
    const gy = groundLocal(lx, lz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.045), M.wood);
    post.position.set(lx, gy + 0.17, lz);
    post.castShadow = true;
    post.receiveShadow = true;
    fence.add(post);
  }
  const rails: [number, number, number, number][] = [
    [0, -hd, w, 0],
    [0, hd, w, 0],
    [-hw, 0, d, Math.PI / 2],
    [hw, 0, d, Math.PI / 2],
  ];
  for (const [lx, lz, len, rot] of rails) {
    for (const ry of [0.12, 0.24]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.025, 0.025), M.woodLight);
      rail.position.set(lx, groundLocal(lx, lz) + ry, lz);
      rail.rotation.y = rot;
      rail.castShadow = true;
      fence.add(rail);
    }
  }
  mergeStatic(fence);
  group.add(fence);

  // Flowers: instanced stems plus instanced heads in a few colours.
  const flowerCount = 32;
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.14, 5);
  stemGeo.translate(0, 0.07, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: PALETTE.leafB, roughness: 0.9 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
  const headGeo = new THREE.IcosahedronGeometry(0.034, 0);
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
  const heads = new THREE.InstancedMesh(headGeo, headMat, flowerCount);
  heads.castShadow = true;

  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < flowerCount; i++) {
    const lx = (rand() - 0.5) * (w - 0.3);
    const lz = (rand() - 0.5) * (d - 0.3);
    const gy = groundLocal(lx, lz);
    const s = 0.8 + rand() * 0.5;
    m.makeScale(s, s, s).setPosition(lx, gy, lz);
    stems.setMatrixAt(i, m);
    m.makeScale(s, s, s).setPosition(lx, gy + 0.14 * s, lz);
    heads.setMatrixAt(i, m);
    color.set(FLOWER_COLORS[i % FLOWER_COLORS.length]);
    heads.setColorAt(i, color);
  }
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  group.add(stems, heads);

  return group;
}

export function createNature(M: Materials, grassTufts: number): Nature {
  const group = new THREE.Group();
  group.name = 'nature';
  const rand = rng(1234);

  const footprints: Footprint[] = [];
  const swaying: Swaying[] = [];
  for (const t of TREES) {
    const tree = createTree(M, t.x, t.z, t.pine, rand);
    group.add(tree.pivot);
    swaying.push(tree);
    footprints.push({ x: t.x, z: t.z, r: 0.34 });
  }

  const grass = createGrass(grassTufts, footprints, rand);
  group.add(grass.mesh);
  group.add(createGarden(M, rand));

  // The windmill deserves a footprint too, for props placed later.
  footprints.push({ x: LAYOUT.windmill.x, z: LAYOUT.windmill.z, r: 0.95 });

  const leanBase = 0.055;
  return {
    group,
    footprints,
    treePivots: swaying.map((t) => t.pivot),
    update(time, effectiveWind, motionScale) {
      grass.uniforms.uTime.value = time;
      grass.uniforms.uWind.value = effectiveWind * motionScale;
      grass.uniforms.uIdle.value = motionScale;
      for (const t of swaying) {
        const osc = (0.012 + 0.05 * effectiveWind) * motionScale;
        const lean = leanBase * effectiveWind * motionScale;
        t.pivot.rotation.z = -WIND_DIR.x * lean + Math.sin(time * 1.2 + t.phase) * osc;
        t.pivot.rotation.x = WIND_DIR.z * lean + Math.cos(time * 0.9 + t.phase * 1.7) * osc * 0.5;
      }
    },
  };
}

/** True when a prop should not be placed at this world XZ point. */
export function isSpotBlocked(x: number, z: number, footprints: Footprint[], margin = 0.1): boolean {
  return blocked(x, z, footprints, margin);
}