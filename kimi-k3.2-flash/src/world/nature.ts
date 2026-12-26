import * as THREE from 'three';
import {
  distanceToPath,
  HOUSE_POS,
  isInsideIsland,
  MAIN_PATH,
  MILL_PATH,
  POND,
  pondMetric,
  terrainHeight,
  WINDMILL_POS,
} from '../layout';
import { mulberry32 } from '../util/math';

export interface NatureHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number, wind: number, reducedMotion: boolean) => void;
  getSampleSwayZ: () => number;
}

interface SwayTree {
  group: THREE.Group;
  canopy: THREE.Group;
  phase: number;
  flex: number;
}

const UP = new THREE.Vector3(0, 1, 0);

function branchBetween(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, mat: THREE.Material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r2, r1, len, 6);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeLumpySphere(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n =
      Math.sin(x * 4.1 + seed) * Math.cos(y * 3.7 + seed * 1.3) * 0.09 +
      Math.sin(z * 4.6 - seed * 0.7) * 0.07;
    const s = 1 + n;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createNature(): NatureHandle {
  const group = new THREE.Group();
  group.name = 'nature';
  const rng = mulberry32(7712);

  const barkMat = new THREE.MeshStandardMaterial({ color: '#6b4b34', roughness: 0.94 });

  const greenPalette = ['#6d9d4e', '#83ad59', '#5b8b46', '#93b862'];
  const pinePalette = ['#4d7f4c', '#5b8d56', '#447346'];
  const blossomPalette = ['#eab4be', '#f2c8d0', '#dc9fae'];
  const leafMats = new Map<string, THREE.MeshStandardMaterial>();
  for (const hex of [...greenPalette, ...pinePalette, ...blossomPalette]) {
    leafMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88 }));
  }

  const swayTrees: SwayTree[] = [];

  function buildBroadleaf(x: number, z: number, scale: number, blossom = false) {
    const tree = new THREE.Group();
    tree.position.set(x, terrainHeight(x, z) - 0.06, z);
    tree.scale.setScalar(scale);
    const rot = rng() * Math.PI * 2;
    tree.rotation.y = rot;

    const trunkH = 1.45;
    branchBetween(tree, new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.06, trunkH, 0), 0.24, 0.14, barkMat);
    branchBetween(tree, new THREE.Vector3(0.03, trunkH * 0.65, 0), new THREE.Vector3(0.62, trunkH + 0.55, 0.2), 0.11, 0.06, barkMat);
    branchBetween(tree, new THREE.Vector3(0.04, trunkH * 0.7, 0), new THREE.Vector3(-0.55, trunkH + 0.6, -0.28), 0.11, 0.06, barkMat);
    branchBetween(tree, new THREE.Vector3(0.05, trunkH * 0.75, 0), new THREE.Vector3(0.08, trunkH + 0.6, -0.5), 0.1, 0.05, barkMat);

    const canopy = new THREE.Group();
    canopy.position.set(0, trunkH + 0.35, 0);
    const palette = blossom ? blossomPalette : greenPalette;
    const blobs = [
      { x: 0, y: 0.48, z: 0, r: 1.02 },
      { x: 0.74, y: 0.12, z: 0.22, r: 0.74 },
      { x: -0.68, y: 0.18, z: -0.28, r: 0.78 },
      { x: 0.12, y: 0.2, z: -0.72, r: 0.72 },
      { x: -0.2, y: 0.16, z: 0.7, r: 0.68 },
      { x: 0.1, y: 1.12, z: 0.05, r: 0.72 },
    ];
    blobs.forEach((b, i) => {
      const m = new THREE.Mesh(makeLumpySphere(b.r, i * 3.7 + x), leafMats.get(palette[i % palette.length])!);
      m.position.set(b.x, b.y, b.z);
      m.castShadow = true;
      m.receiveShadow = true;
      canopy.add(m);
    });
    tree.add(canopy);
    group.add(tree);
    swayTrees.push({ group: tree, canopy, phase: rng() * Math.PI * 2, flex: blossom ? 0.155 : 0.13 });
  }

  function buildPine(x: number, z: number, scale: number) {
    const tree = new THREE.Group();
    tree.position.set(x, terrainHeight(x, z) - 0.06, z);
    tree.scale.setScalar(scale);
    tree.rotation.y = rng() * Math.PI * 2;

    const trunkH = 1.1;
    branchBetween(tree, new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, trunkH, 0), 0.2, 0.13, barkMat);

    const canopy = new THREE.Group();
    canopy.position.set(0, 0.65, 0);
    const tiers = [
      { y: 0.85, r: 1.22, h: 1.55 },
      { y: 1.68, r: 0.98, h: 1.42 },
      { y: 2.48, r: 0.7, h: 1.25 },
      { y: 3.15, r: 0.44, h: 0.95 },
    ];
    tiers.forEach((t, i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 9), leafMats.get(pinePalette[i % pinePalette.length])!);
      cone.position.y = t.y;
      cone.rotation.y = i * 0.45;
      cone.castShadow = true;
      cone.receiveShadow = true;
      canopy.add(cone);
    });
    tree.add(canopy);
    group.add(tree);
    swayTrees.push({ group: tree, canopy, phase: rng() * Math.PI * 2, flex: 0.09 });
  }

  // Intentional placement: frames house & pond without blocking the three-quarter view.
  buildBroadleaf(-6.55, -3.65, 1.14, false);
  buildPine(-7.45, 0.35, 1.05);
  buildPine(-6.55, 1.95, 0.8);
  buildBroadleaf(-5.85, 5.95, 0.92, true);
  buildBroadleaf(7.65, 0.75, 0.98, false);
  buildPine(3.05, -6.85, 1.0);
  buildBroadleaf(-3.2, -6.85, 0.88, false);
  buildPine(0.45, -7.65, 0.78);
  buildBroadleaf(7.25, 5.15, 0.72, true);

  // ---------------- Stepping-stone paths ----------------
  const pathMats = ['#d5cab3', '#c4baa4', '#ded3bd', '#bcb29c'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.93 }),
  );
  const stoneGeo = new THREE.CylinderGeometry(0.5, 0.53, 0.1, 7);
  const layPath = (curve: THREE.CatmullRomCurve3, count: number) => {
    const pts = curve.getSpacedPoints(count);
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const t = curve.getTangent(i / count);
      const perp = new THREE.Vector3(-t.z, 0, t.x);
      const offset = (i % 2 === 0 ? 1 : -1) * (0.06 + rng() * 0.08);
      const sx = p.x + perp.x * offset;
      const sz = p.z + perp.z * offset;
      if (pondMetric(sx, sz) < 1.15) continue;
      const stone = new THREE.Mesh(stoneGeo, pathMats[i % pathMats.length]);
      // Set into the turf so stone tops sit nearly flush with the grass.
      stone.position.set(sx, terrainHeight(sx, sz) - 0.028, sz);
      stone.scale.set(0.72 + rng() * 0.22, 1, 0.58 + rng() * 0.18);
      stone.rotation.y = Math.atan2(t.x, t.z) + (rng() - 0.5) * 0.5;
      stone.receiveShadow = true;
      group.add(stone);
    }
  };
  layPath(MAIN_PATH, 22);
  layPath(MILL_PATH, 12);

  // ---------------- Rustic wooden fence ----------------
  const fenceMat = new THREE.MeshStandardMaterial({ color: '#a17c56', roughness: 0.9 });
  const fenceDark = new THREE.MeshStandardMaterial({ color: '#84623f', roughness: 0.9 });
  const fenceCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(8.05, 0, 4.85),
    new THREE.Vector3(8.55, 0, 3.1),
    new THREE.Vector3(8.6, 0, 1.4),
    new THREE.Vector3(8.35, 0, -0.25),
  ]);
  const fencePts = fenceCurve.getSpacedPoints(12);
  for (let i = 0; i < fencePts.length; i++) {
    const p = fencePts[i];
    const gy = terrainHeight(p.x, p.z);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 0.12), fenceDark);
    post.position.set(p.x, gy + 0.36, p.z);
    post.rotation.z = (rng() - 0.5) * 0.06;
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.09, 4), fenceMat);
    cap.position.set(p.x, gy + 0.83, p.z);
    cap.rotation.y = Math.PI / 4;
    group.add(cap);

    if (i < fencePts.length - 1) {
      const q = fencePts[i + 1];
      const qy = terrainHeight(q.x, q.z);
      for (const railH of [0.3, 0.6]) {
        branchBetween(
          group,
          new THREE.Vector3(p.x, gy + railH, p.z),
          new THREE.Vector3(q.x, qy + railH, q.z),
          0.035,
          0.035,
          fenceMat,
        );
      }
    }
  }

  // ---------------- Mossy boulders ----------------
  const boulderSpots: [number, number, number][] = [
    [-8.1, -2.1, 0.62],
    [-7.9, 3.6, 0.48],
    [-4.3, 6.95, 0.42],
    [-4.7, 7.35, 0.28],
    [4.2, 6.8, 0.45],
    [8.5, -2.4, 0.55],
    [-1.2, -8.3, 0.52],
    [-5.5, -5.6, 0.44],
    [1.8, -8.3, 0.36],
    [-0.3, 6.4, 0.26],
  ];
  for (const [bx, bz, br] of boulderSpots) {
    const geo = new THREE.IcosahedronGeometry(br, 1);
    const pos = geo.attributes.position;
    const colors: number[] = [];
    const rockCol = new THREE.Color('#90897d');
    const darkCol = new THREE.Color('#79746b');
    const mossCol = new THREE.Color('#6f9951');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = Math.sin(x * 6.1 + bx) * Math.cos(z * 5.3 + bz) * 0.14;
      pos.setXYZ(i, x * (1 + n), y * 0.72 * (1 + n), z * (1 - n));
      const c = rockCol.clone().lerp(darkCol, rng() * 0.6);
      if (y > br * 0.12) c.lerp(mossCol, 0.85);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const b = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    b.position.set(bx, terrainHeight(bx, bz) + br * 0.2, bz);
    b.rotation.y = rng() * Math.PI * 2;
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // ---------------- Toadstool mushroom clusters ----------------
  const mushroomStemMat = new THREE.MeshStandardMaterial({ color: '#f4ead6', roughness: 0.85 });
  const capRed = new THREE.MeshStandardMaterial({ color: '#d94b3c', roughness: 0.65 });
  const dotMat = new THREE.MeshStandardMaterial({ color: '#fbf5e8', roughness: 0.8 });
  const mushroomSpots = [
    [-5.35, 4.85],
    [-6.9, -2.35],
    [-2.95, -5.7],
    [6.7, 2.05],
  ];
  for (const [mx, mz] of mushroomSpots) {
    for (let j = 0; j < 3; j++) {
      const ox = (j - 1) * 0.2 + (rng() - 0.5) * 0.08;
      const oz = (rng() - 0.5) * 0.26;
      const s = 0.75 + rng() * 0.45;
      const m = new THREE.Group();
      m.position.set(mx + ox, terrainHeight(mx + ox, mz + oz), mz + oz);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * s, 0.04 * s, 0.16 * s, 7), mushroomStemMat);
      stem.position.y = 0.08 * s;
      m.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), capRed);
      cap.scale.y = 0.82;
      cap.position.y = 0.11 * s;
      cap.castShadow = true;
      m.add(cap);
      for (let d = 0; d < 5; d++) {
        const a = (d / 5) * Math.PI * 2 + j;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016 * s, 5, 4), dotMat);
        dot.position.set(Math.cos(a) * 0.075 * s, 0.165 * s, Math.sin(a) * 0.075 * s);
        m.add(dot);
      }
      group.add(m);
    }
  }

  // ---------------- Bench overlooking the pond ----------------
  const darkTimberShared = new THREE.MeshStandardMaterial({ color: '#6b4d32', roughness: 0.9 });
  const bench = new THREE.Group();
  const bx = -6.25, bz = 3.35;
  bench.position.set(bx, terrainHeight(bx, bz), bz);
  bench.rotation.y = Math.atan2(POND.x - bx, POND.z - bz);
  const benchWood = new THREE.MeshStandardMaterial({ color: '#9a714a', roughness: 0.85 });
  for (const lx of [-0.48, 0.48]) {
    for (const lz of [-0.16, 0.16]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.07), darkTimberShared);
      leg.position.set(lx, 0.18, lz);
      leg.castShadow = true;
      bench.add(leg);
    }
    const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), darkTimberShared);
    backPost.position.set(lx, 0.5, -0.2);
    backPost.rotation.x = -0.16;
    bench.add(backPost);
  }
  for (const pz of [-0.12, 0.1]) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.19), benchWood);
    plank.position.set(0, 0.36, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bench.add(plank);
  }
  for (const py of [0.58, 0.74]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.04), benchWood);
    back.position.set(0, py, -0.23 - (py - 0.58) * 0.15);
    back.rotation.x = -0.16;
    back.castShadow = true;
    bench.add(back);
  }
  group.add(bench);

  // ---------------- Little wooden signpost at the path junction ----------------
  const sign = new THREE.Group();
  const sx = 1.1, sz = 1.5;
  sign.position.set(sx, terrainHeight(sx, sz), sz);
  sign.rotation.y = 0.35;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 7), fenceDark);
  post.position.y = 0.55;
  post.castShadow = true;
  sign.add(post);
  for (const [sy, ry] of [[0.92, -0.45], [0.74, 0.75]] as const) {
    const arrow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.035), benchWood);
    arrow.position.set(0, sy, 0);
    arrow.rotation.y = ry;
    arrow.translateX(0.18);
    arrow.castShadow = true;
    sign.add(arrow);
  }
  group.add(sign);

  // ---------------- Instanced grass tufts with shared wind shader ----------------
  const windUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.3 },
    uOscillate: { value: 1 },
  };

  const bladePositions: number[] = [];
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI + 0.3;
    const dx = Math.cos(a), dz = Math.sin(a);
    const h = 0.24 + (b % 2) * 0.08;
    const w = 0.042;
    bladePositions.push(
      -dz * w, 0, dx * w,
      dz * w, 0, -dx * w,
      dx * 0.05, h, dz * 0.05,
    );
  }
  const tuftGeo = new THREE.BufferGeometry();
  tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePositions, 3));
  tuftGeo.computeVertexNormals();

  const injectWind = (mat: THREE.MeshStandardMaterial, bendScale: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.uniforms.uWind = windUniforms.uWind;
      shader.uniforms.uOscillate = windUniforms.uOscillate;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           uniform float uWind;
           uniform float uOscillate;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           #ifdef USE_INSTANCING
             vec4 wWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
             float hFactor = max(position.y, 0.0);
             float osc = sin(uTime * 2.6 + wWorld.x * 0.85 + wWorld.z * 0.65) * uOscillate;
             float bendAmt = hFactor * uWind * (${bendScale.toFixed(2)} * (0.45 + 0.55 * osc));
             transformed.x += bendAmt;
             transformed.z += bendAmt * 0.22;
           #endif`,
        );
    };
  };

  const tuftMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  injectWind(tuftMat, 2.4);

  const houseClear = (x: number, z: number) => Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z) > 2.65;
  const millClear = (x: number, z: number) => Math.hypot(x - WINDMILL_POS.x, z - WINDMILL_POS.z) > 2.0;

  const grassMatrices: THREE.Matrix4[] = [];
  const grassColors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();
  const gc1 = new THREE.Color('#7ea957');
  const gc2 = new THREE.Color('#9cbf68');
  for (let attempt = 0; attempt < 4200 && grassMatrices.length < 780; attempt++) {
    const x = (rng() - 0.5) * 21;
    const z = (rng() - 0.5) * 21;
    if (!isInsideIsland(x, z, 0.955)) continue;
    if (pondMetric(x, z) < 1.24) continue;
    if (!houseClear(x, z) || !millClear(x, z)) continue;
    if (distanceToPath(x, z) < 0.46) continue;
    dummy.position.set(x, terrainHeight(x, z) - 0.02, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.75 + rng() * 0.85);
    dummy.updateMatrix();
    grassMatrices.push(dummy.matrix.clone());
    grassColors.push(gc1.clone().lerp(gc2, rng()));
  }
  const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, grassMatrices.length);
  grassMatrices.forEach((m, i) => {
    grassInst.setMatrixAt(i, m);
    grassInst.setColorAt(i, grassColors[i]);
  });
  grassInst.receiveShadow = true;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // Wildflower patches (instanced stems + instanced heads).
  const stemGeo = new THREE.CylinderGeometry(0.011, 0.015, 0.22, 4);
  stemGeo.translate(0, 0.11, 0);
  const headGeo = new THREE.IcosahedronGeometry(0.055, 1);
  headGeo.scale(1, 0.52, 1);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#4f8341', roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  injectWind(headMat, 1.4);

  const flowerColors = ['#fbf5e4', '#f3c94e', '#e67059', '#a996d6', '#f0a9bc'].map((c) => new THREE.Color(c));
  const patchCenters = [
    [-4.2, -4.3],
    [3.6, 3.6],
    [-6.4, -0.8],
    [5.8, 2.0],
    [1.6, -4.4],
    [-0.6, 7.3],
    [-8.0, 2.3],
    [6.2, -5.7],
  ];
  interface FlowerInst { x: number; y: number; z: number; c: THREE.Color; s: number }
  const flowers: FlowerInst[] = [];
  for (const [px, pz] of patchCenters) {
    const col = flowerColors[flowers.length % flowerColors.length];
    for (let j = 0; j < 32; j++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 1.25;
      const x = px + Math.cos(a) * r;
      const z = pz + Math.sin(a) * r;
      if (!isInsideIsland(x, z, 0.92)) continue;
      if (pondMetric(x, z) < 1.28) continue;
      if (!houseClear(x, z) || !millClear(x, z)) continue;
      if (distanceToPath(x, z) < 0.42) continue;
      flowers.push({ x, y: terrainHeight(x, z), z, c: rng() > 0.78 ? flowerColors[Math.floor(rng() * flowerColors.length)] : col, s: 0.8 + rng() * 0.5 });
    }
  }
  const stemsInst = new THREE.InstancedMesh(stemGeo, stemMat, flowers.length);
  const headsInst = new THREE.InstancedMesh(headGeo, headMat, flowers.length);
  flowers.forEach((f, i) => {
    dummy.position.set(f.x, f.y - 0.01, f.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(f.s);
    dummy.updateMatrix();
    stemsInst.setMatrixAt(i, dummy.matrix);
    dummy.position.y = f.y + 0.22 * f.s;
    dummy.rotation.set(rng() * 0.3, rng() * 3, 0);
    dummy.updateMatrix();
    headsInst.setMatrixAt(i, dummy.matrix);
    headsInst.setColorAt(i, f.c);
  });
  stemsInst.instanceMatrix.needsUpdate = true;
  headsInst.instanceMatrix.needsUpdate = true;
  if (headsInst.instanceColor) headsInst.instanceColor.needsUpdate = true;
  group.add(stemsInst);
  group.add(headsInst);

  // ---------------- Two fluffy sheep grazing in the meadow ----------------
  const woolMat = new THREE.MeshStandardMaterial({ color: '#f7f2e6', roughness: 0.95 });
  const darkFaceMat = new THREE.MeshStandardMaterial({ color: '#3e3935', roughness: 0.85 });
  const sheepHeads: { pivot: THREE.Group; phase: number }[] = [];
  const makeSheep = (x: number, z: number, rotY: number, phase: number) => {
    const s = new THREE.Group();
    s.position.set(x, terrainHeight(x, z), z);
    s.rotation.y = rotY;
    const body = new THREE.Mesh(makeLumpySphere(0.34, phase), woolMat);
    body.scale.set(1.0, 0.86, 1.32);
    body.position.y = 0.43;
    body.castShadow = true;
    body.receiveShadow = true;
    s.add(body);
    for (const lx of [-0.16, 0.16]) {
      for (const lz of [-0.26, 0.26]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.3, 6), darkFaceMat);
        leg.position.set(lx, 0.14, lz);
        leg.castShadow = true;
        s.add(leg);
      }
    }
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.52, 0.38);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), darkFaceMat);
    head.scale.set(0.82, 0.95, 1.2);
    head.position.set(0, -0.06, 0.08);
    head.castShadow = true;
    pivot.add(head);
    const woolCap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), woolMat);
    woolCap.position.set(0, 0.03, 0.03);
    pivot.add(woolCap);
    for (const ex of [-0.13, 0.13]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), darkFaceMat);
      ear.scale.set(1.6, 0.6, 0.8);
      ear.position.set(ex, -0.01, 0.05);
      pivot.add(ear);
    }
    s.add(pivot);
    group.add(s);
    sheepHeads.push({ pivot, phase });
  };
  makeSheep(5.85, 3.65, 0.9, 0.4);
  makeSheep(6.75, 4.35, -0.55, 2.3);

  return {
    group,
    update(_dt, elapsed, wind, reducedMotion) {
      windUniforms.uTime.value = elapsed;
      windUniforms.uWind.value = wind;
      windUniforms.uOscillate.value = reducedMotion ? 0 : 1;

      // Trees lean downwind (+x, slight +z) in proportion to the shared wind.
      const oscWeight = reducedMotion ? 0 : 1;
      const w = wind < 0.002 ? 0 : wind;
      for (const t of swayTrees) {
        const gust = (0.72 + 0.28 * Math.sin(elapsed * 1.65 + t.phase)) * oscWeight + (1 - oscWeight) * 0.85;
        const lean = w * t.flex * gust;
        t.group.rotation.z = -lean;
        t.group.rotation.x = lean * 0.2;
        const flutter = Math.sin(elapsed * 2.7 + t.phase * 1.3) * w * 0.025 * oscWeight;
        t.canopy.rotation.z = -lean * 0.35 + flutter;
      }

      // Grazing sheep bob their heads gently (still pose in reduced motion).
      for (const sh of sheepHeads) {
        sh.pivot.rotation.x = reducedMotion ? 0.35 : 0.28 + Math.sin(elapsed * 1.4 + sh.phase) * 0.22;
      }
    },
    getSampleSwayZ() {
      return swayTrees.length > 0 ? swayTrees[0].group.rotation.z : 0;
    },
  };
}
