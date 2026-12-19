import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng, TAU, lerp } from '../utils/math';
import {
  HOUSE,
  POND,
  dockLayout,
  edgeRadius,
  isInPondBowl,
  isOnGrass,
  pondShoreRadius,
  terrainHeight,
} from './terrain';
import { createRockGeometry, rockMaterial } from './rocks';

/** Cubic bezier helpers for the stepping-stone path. */
const PATH_P0 = new THREE.Vector2(1.26, 2.02);
const PATH_P1 = new THREE.Vector2(1.75, 2.3);
const PATH_P2 = new THREE.Vector2(2.45, 2.75);
const PATH_P3 = new THREE.Vector2(2.05, 3.82);
const BRANCH: Array<[number, number]> = [
  [1.6, 2.66],
  [1.36, 2.82],
  [1.14, 2.95],
];

function bezierPoint(t: number, out: THREE.Vector2): THREE.Vector2 {
  const u = 1 - t;
  out.x =
    u * u * u * PATH_P0.x + 3 * u * u * t * PATH_P1.x + 3 * u * t * t * PATH_P2.x + t * t * t * PATH_P3.x;
  out.y =
    u * u * u * PATH_P0.y + 3 * u * u * t * PATH_P1.y + 3 * u * t * t * PATH_P2.y + t * t * t * PATH_P3.y;
  return out;
}

const PATH_SAMPLES: THREE.Vector2[] = [];
for (let i = 0; i <= 44; i++) PATH_SAMPLES.push(bezierPoint(i / 44, new THREE.Vector2()));

function distanceToPath(x: number, z: number): number {
  let best = Infinity;
  for (const p of PATH_SAMPLES) {
    const d = Math.hypot(p.x - x, p.y - z);
    if (d < best) best = d;
  }
  for (const b of BRANCH) {
    const d = Math.hypot(b[0] - x, b[1] - z);
    if (d < best) best = d;
  }
  return best;
}

/** World → cottage-local coordinates (ignores y). */
function inHouseFootprint(x: number, z: number, halfW: number, halfD: number): boolean {
  const dx = x - HOUSE.x;
  const dz = z - HOUSE.z;
  const c = Math.cos(-HOUSE.rotY);
  const s = Math.sin(-HOUSE.rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) < halfW && Math.abs(lz) < halfD;
}

function isNearDock(x: number, z: number, margin: number): boolean {
  const d = dockLayout();
  const dx = d.shore[0] - d.tip[0];
  const dz = d.shore[1] - d.tip[1];
  const len2 = dx * dx + dz * dz;
  let t = ((x - d.tip[0]) * dx + (z - d.tip[1]) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = d.tip[0] + dx * t;
  const pz = d.tip[1] + dz * t;
  return Math.hypot(x - px, z - pz) < margin;
}

function isClearGround(x: number, z: number, pathMargin: number, edgeClearance = 0.32): boolean {
  if (!isOnGrass(x, z, edgeClearance)) return false;
  if (inHouseFootprint(x, z, 1.28, 1.1)) return false;
  if (Math.hypot(x + 1.86, z + 0.96) < 1.0) return false;
  if (distanceToPath(x, z) < pathMargin) return false;
  if (isNearDock(x, z, 0.32)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Stepping stones
// ---------------------------------------------------------------------------

function createSteppingStone(radius: number, stretch: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.92, radius * 1.04, 0.068, 10, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const f = 1 + 0.12 * Math.sin(ang * 3 + seed) + 0.07 * Math.cos(ang * 5 + seed * 1.9);
    const y = pos.getY(i);
    pos.setXYZ(i, x * f, y + (y > 0 ? 0.012 * Math.sin(ang * 2 + seed) : 0), z * f * stretch);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSteppingStones(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'stepping-stones';
  const mats = [
    new THREE.MeshStandardMaterial({ color: '#d9c7a3', roughness: 0.93, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#cdb892', roughness: 0.93, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#e1d0af', roughness: 0.93, flatShading: true }),
  ];
  const rng = createRng(302);
  const tmp = new THREE.Vector2();

  const place = (x: number, z: number, radius: number, stretch: number, seed: number) => {
    const geo = createSteppingStone(radius, stretch, seed);
    const m = new THREE.Mesh(geo, mats[seed % mats.length]);
    m.position.set(x, terrainHeight(x, z) + 0.024, z);
    m.rotation.y = seed * 1.37;
    m.rotation.x = (rng() - 0.5) * 0.05;
    m.rotation.z = (rng() - 0.5) * 0.05;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };

  const ts = [0.05, 0.17, 0.3, 0.44, 0.58, 0.72, 0.86, 0.985];
  const radii = [0.22, 0.175, 0.195, 0.175, 0.2, 0.175, 0.19, 0.17];
  ts.forEach((t, i) => {
    bezierPoint(t, tmp);
    place(tmp.x + (i > 0 ? (rng() - 0.5) * 0.07 : 0), tmp.y, radii[i], 0.8 + rng() * 0.16, 3 + i * 2);
  });
  BRANCH.forEach(([x, z], i) => {
    place(x, z, 0.135 - i * 0.005, 0.86, 41 + i * 3);
  });
  return group;
}

// ---------------------------------------------------------------------------
// Rustic fence along the right rim
// ---------------------------------------------------------------------------

function buildFence(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fence';
  const postMat = new THREE.MeshStandardMaterial({ color: '#8c6244', roughness: 0.88 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#9c7150', roughness: 0.88 });
  const rng = createRng(404);
  const count = 6;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const theta = lerp(0.1, 0.66, i / (count - 1));
    const r = edgeRadius(theta) - 0.6;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    pts.push(new THREE.Vector3(x, terrainHeight(x, z), z));
  }

  // Posts.
  pts.forEach((p, i) => {
    const h = 0.4 + (i % 2) * 0.035;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, h, 0.075), postMat);
    post.position.set(p.x, p.y + h / 2 - 0.03, p.z);
    post.rotation.y = rng() * 0.5;
    post.rotation.z = (rng() - 0.5) * 0.06;
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
    // Little cap block.
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.035, 0.095), railMat);
    cap.position.set(p.x, p.y + h - 0.02, p.z);
    cap.rotation.y = post.rotation.y;
    cap.castShadow = true;
    group.add(cap);
  });

  // Two rails between each pair of posts, following terrain height.
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const yaw = -Math.atan2(dz, dx);
    for (const h of [0.15, 0.3]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.09, 0.05, 0.035), railMat);
      rail.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + h, (a.z + b.z) / 2);
      rail.rotation.y = yaw;
      rail.castShadow = true;
      group.add(rail);
    }
  }
  return group;
}

// ---------------------------------------------------------------------------
// Rocks, bushes, grass & flowers
// ---------------------------------------------------------------------------

function buildRocks(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'rocks';
  const addRock = (
    x: number,
    z: number,
    scale: [number, number, number],
    seed: number,
    opts: { detail?: 0 | 1; mossy?: boolean; warm?: number; yOffset?: number } = {},
  ) => {
    const geo = createRockGeometry({
      seed,
      detail: opts.detail ?? 0,
      scale: [1, 1, 1],
      mossy: opts.mossy ?? false,
      warm: opts.warm ?? 0.55,
    });
    const mesh = new THREE.Mesh(geo, rockMaterial);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.position.set(x, terrainHeight(x, z) + (opts.yOffset ?? scale[1] * 0.45), z);
    mesh.rotation.y = seed * 1.17;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Pond-shore and meadow boulders.
  const shoreDefs: Array<[number, number, number, number]> = [
    [2.95, 1.04, 0.25, 31],
    [-0.62, 1.12, 0.18, 33],
    [1.92, 1.03, 0.17, 37],
  ];
  for (const [angle, rMul, size, seed] of shoreDefs) {
    const R = pondShoreRadius(angle) * rMul;
    const x = POND.x + Math.cos(angle) * R;
    const z = POND.z + Math.sin(angle) * R;
    addRock(x, z, [size, size * 0.7, size * 0.86], seed, { mossy: seed !== 33, warm: 0.5 });
  }
  addRock(2.86, 3.12, [0.24, 0.16, 0.2], 41, { mossy: true, warm: 0.65 });
  addRock(2.62, 3.3, [0.12, 0.085, 0.11], 42, { warm: 0.6 });
  addRock(-2.96, -0.18, [0.22, 0.15, 0.18], 43, { mossy: true, warm: 0.45 });
  addRock(-0.88, -2.42, [0.2, 0.14, 0.18], 45, { warm: 0.5 });

  // Heavy boulders embedded in the underside for a sculpted cliff.
  const under: Array<{ angle: number; rFrac: number; y: number; scale: [number, number, number]; seed: number }> = [
    { angle: 0.55, rFrac: 0.8, y: -1.55, scale: [0.52, 0.64, 0.48], seed: 51 },
    { angle: 1.62, rFrac: 0.77, y: -1.95, scale: [0.46, 0.58, 0.44], seed: 53 },
    { angle: 2.72, rFrac: 0.8, y: -1.42, scale: [0.55, 0.6, 0.46], seed: 55 },
    { angle: 3.86, rFrac: 0.76, y: -1.85, scale: [0.5, 0.62, 0.46], seed: 57 },
    { angle: 5.02, rFrac: 0.8, y: -1.5, scale: [0.48, 0.66, 0.42], seed: 59 },
    { angle: 5.9, rFrac: 0.82, y: -1.3, scale: [0.38, 0.46, 0.36], seed: 61 },
  ];
  for (const b of under) {
    const R = edgeRadius(b.angle) * b.rFrac;
    const geo = createRockGeometry({ seed: b.seed, detail: 1, scale: [1, 1, 1], mossy: false, warm: 0.32 });
    const mesh = new THREE.Mesh(geo, rockMaterial);
    mesh.scale.set(b.scale[0], b.scale[1], b.scale[2]);
    mesh.position.set(Math.cos(b.angle) * R, b.y, Math.sin(b.angle) * R);
    mesh.rotation.set(b.seed * 0.3, b.seed * 0.9, b.seed * 0.17);
    group.add(mesh);
  }

  // Tapering rock spires hanging from the keel enliven the silhouette from
  // below without needing a heavier underside mesh.
  const spires: Array<{ pos: [number, number, number]; scale: [number, number, number]; seed: number }> = [
    { pos: [0.02, -3.62, 0.34], scale: [0.3, 0.78, 0.28], seed: 63 },
    { pos: [-0.74, -3.42, 0.44], scale: [0.24, 0.62, 0.24], seed: 65 },
    { pos: [0.16, -3.38, -0.1], scale: [0.24, 0.52, 0.22], seed: 67 },
    { pos: [-0.58, -3.34, -0.14], scale: [0.2, 0.5, 0.2], seed: 69 },
  ];
  for (const sp of spires) {
    const geo = createRockGeometry({ seed: sp.seed, detail: 0, scale: [1, 1, 1], mossy: false, warm: 0.42 });
    const mesh = new THREE.Mesh(geo, rockMaterial);
    mesh.scale.set(sp.scale[0], sp.scale[1], sp.scale[2]);
    mesh.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    mesh.rotation.set(sp.seed * 0.21, sp.seed * 0.37, sp.seed * 0.13);
    group.add(mesh);
  }
  return group;
}

function makeBushBlobGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    const f = 1 + 0.13 * Math.sin((x / l) * 3 + seed) + 0.1 * Math.cos((y / l) * 3.2 + seed * 1.4) + 0.08 * Math.sin((z / l) * 4 + seed);
    pos.setXYZ(i, (x / l) * radius * f, (y / l) * radius * 0.82 * f, (z / l) * radius * f);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildBushes(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'bushes';
  const mats = [
    new THREE.MeshStandardMaterial({ color: '#6f9f54', roughness: 0.92, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#84ae5d', roughness: 0.92, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#5f8e50', roughness: 0.92, flatShading: true }),
  ];
  const defs: Array<{ x: number; z: number; r: number; seed: number }> = [
    { x: 2.78, z: 1.28, r: 0.31, seed: 2 },
    { x: -2.52, z: -0.22, r: 0.3, seed: 5 },
    { x: 2.52, z: -1.32, r: 0.3, seed: 8 },
    { x: -0.78, z: -2.2, r: 0.28, seed: 11 },
    { x: -2.42, z: 1.92, r: 0.28, seed: 14 },
  ];
  for (const d of defs) {
    const ground = terrainHeight(d.x, d.z);
    const g = new THREE.Group();
    const blobs: Array<[number, number, number, number]> = [
      [0, 0.2, 0, 0.95],
      [0.26, 0.15, 0.08, 0.68],
      [-0.22, 0.16, -0.08, 0.72],
      [0.02, 0.38, -0.05, 0.6],
    ];
    blobs.forEach(([bx, by, bz, bs], i) => {
      const mesh = new THREE.Mesh(makeBushBlobGeometry(d.r * bs, d.seed + i * 1.3), mats[(d.seed + i) % mats.length]);
      mesh.position.set(bx * d.r, by * d.r, bz * d.r);
      mesh.rotation.y = i * 1.3 + d.seed;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    });
    g.position.set(d.x, ground - 0.03, d.z);
    g.rotation.y = d.seed * 0.7;
    group.add(g);
  }
  return group;
}

function buildGrassTufts(): THREE.InstancedMesh {
  const blade = new THREE.ConeGeometry(0.03, 0.18, 3);
  blade.translate(0, 0.09, 0);
  const parts: THREE.BufferGeometry[] = [];
  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 0.0],
    [0.045, 0.005, 0.03, 0.32],
    [-0.04, 0, 0.035, -0.28],
  ];
  for (const [ox, oy, oz, tilt] of offsets) {
    const g = blade.clone();
    g.rotateZ(tilt);
    g.rotateY(ox * 20);
    g.translate(ox, oy, oz);
    parts.push(g);
  }
  blade.dispose();
  const geo = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) p.dispose();
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  const count = 230;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'grass-tufts';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  const rng = createRng(717);
  const palette = ['#6f9c4f', '#7ca858', '#88b15c', '#95ba66', '#67924b'].map((c) => new THREE.Color(c));
  const dummy = new THREE.Object3D();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 30) {
    guard++;
    const angle = rng() * TAU;
    const rr = Math.sqrt(rng()) * 5.4;
    const x = Math.cos(angle) * rr;
    const z = Math.sin(angle) * rr;
    if (!isClearGround(x, z, 0.24, 0.22)) continue;
    if (isInPondBowl(x, z, 0.14)) continue;
    if (inHouseFootprint(x, z, 1.3, 1.12)) continue;
    if (Math.hypot(x - 2.78, z - 1.28) < 0.34) continue; // keep the bush clear
    dummy.position.set(x, terrainHeight(x, z) - 0.012, z);
    dummy.rotation.set(0, rng() * TAU, 0);
    const s = 0.72 + rng() * 0.72;
    dummy.scale.set(s * (0.85 + rng() * 0.3), s * (0.8 + rng() * 0.55), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    mesh.setColorAt(placed, palette[Math.floor(rng() * palette.length)]);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function buildFlowers(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'flowers';
  const rng = createRng(919);
  const patches: Array<{ x: number; z: number; r: number; n: number }> = [
    { x: 0.68, z: 1.7, r: 0.34, n: 10 }, // left of the path, by the cottage corner
    { x: 2.72, z: 2.88, r: 0.36, n: 11 }, // right-hand yard near the fence
    { x: 2.72, z: 1.38, r: 0.24, n: 6 }, // around the front-right bush
    { x: -0.62, z: 1.52, r: 0.3, n: 8 }, // west pond bank
    { x: -2.68, z: 0.85, r: 0.38, n: 9 }, // foot of the windmill hill
    { x: 0.62, z: -1.32, r: 0.3, n: 5 }, // behind the cottage
    { x: -1.05, z: 3.95, r: 0.24, n: 5 }, // pond-side front
  ];
  const maxCount = patches.reduce((a, p) => a + p.n, 0);
  const stemGeo = new THREE.CylinderGeometry(0.007, 0.011, 1, 5);
  stemGeo.translate(0, 0.5, 0);
  const headGeo = new THREE.IcosahedronGeometry(0.042, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, flatShading: true });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, maxCount);
  const heads = new THREE.InstancedMesh(headGeo, headMat, maxCount);
  stems.frustumCulled = false;
  heads.frustumCulled = false;
  stems.castShadow = false;
  heads.castShadow = false;

  const petalColors = ['#fff2dc', '#ffd66e', '#f58f86', '#ee7f9b', '#b9a4e2', '#f26f55', '#ffc4cf'].map((c) => new THREE.Color(c));
  const stemColors = ['#6f9851', '#7ea658', '#628c4c'].map((c) => new THREE.Color(c));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let placed = 0;

  for (const patch of patches) {
    let tries = 0;
    let inPatch = 0;
    while (inPatch < patch.n && tries < 80) {
      tries++;
      const a = rng() * TAU;
      const rr = Math.sqrt(rng()) * patch.r;
      const x = patch.x + Math.cos(a) * rr;
      const z = patch.z + Math.sin(a) * rr;
      if (!isOnGrass(x, z, 0.3)) continue;
      if (isInPondBowl(x, z, 0.12)) continue;
      if (inHouseFootprint(x, z, 1.26, 1.1)) continue;
      if (distanceToPath(x, z) < 0.2) continue;
      if (isNearDock(x, z, 0.3)) continue;
      if (Math.hypot(x + 1.86, z + 0.96) < 1.0) continue;
      const ground = terrainHeight(x, z);
      const h = 0.12 + rng() * 0.13;

      dummy.position.set(x, ground - 0.01, z);
      dummy.rotation.set((rng() - 0.5) * 0.18, rng() * TAU, (rng() - 0.5) * 0.18);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(placed, dummy.matrix);
      stems.setColorAt(placed, stemColors[Math.floor(rng() * stemColors.length)]);

      // Head sits at the tip of the (slightly tilted) stem.
      const tiltX = dummy.rotation.x;
      const tiltZ = dummy.rotation.z;
      const tipY = ground - 0.01 + h * Math.cos(tiltX) * Math.cos(tiltZ);
      const tipX = x + Math.sin(tiltZ) * h;
      const tipZ = z - Math.sin(tiltX) * h;
      dummy.position.set(tipX, tipY, tipZ);
      dummy.rotation.set(rng() * 2, rng() * TAU, rng() * 2);
      const hs = 0.8 + rng() * 0.55;
      dummy.scale.set(hs, hs * (0.72 + rng() * 0.2), hs);
      dummy.updateMatrix();
      heads.setMatrixAt(placed, dummy.matrix);
      color.copy(petalColors[Math.floor(rng() * petalColors.length)]);
      heads.setColorAt(placed, color);

      placed++;
      inPatch++;
    }
  }
  stems.count = placed;
  heads.count = placed;
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (stems.instanceColor) stems.instanceColor.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  group.add(stems, heads);
  return group;
}

export function buildGroundDetails(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ground-details';
  group.add(buildSteppingStones());
  group.add(buildFence());
  group.add(buildRocks());
  group.add(buildBushes());
  group.add(buildGrassTufts());
  group.add(buildFlowers());
  return group;
}
