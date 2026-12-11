import * as THREE from 'three';
import { GEO, WorldMaterials, ball, beamBetween, box, cyl, createMaterials } from './assets';
import { buildHouse, buildWindmill, makeBlossomTree, makePineTree, makeRoundTree } from './builders';
import { mulberry32 } from './textures';

/**
 * The island diorama itself: grassy top with an irregular blob outline,
 * sculpted rocky underside, pond, house, windmill, trees, paths, fences,
 * clouds and neighbouring mini-islets. All sizes/positions are hand-placed
 * so the composition reads from the opening camera.
 */

export const GRASS_TOP = 0.62;

export const POND = {
  x: 2.5,
  z: 2.3,
  rx: 1.85,
  rz: 1.32,
  rot: -0.35,
  y: GRASS_TOP + 0.055,
};

/** Blob outline radius for a shape-space angle (shape Y runs opposite world Z). */
export function radiusAt(theta: number): number {
  return 6.6 * (1 + 0.05 * Math.sin(theta * 3 + 1.3) + 0.035 * Math.sin(theta * 5 - 0.8) + 0.02 * Math.sin(theta * 8 + 2.1));
}

/** Island rim radius in world space at angle atan2(z, x). */
export function islandRadiusAtWorld(x: number, z: number): number {
  return radiusAt(Math.atan2(-z, x)) + 0.15;
}

function pondLocal(x: number, z: number): { lx: number; lz: number } {
  const dx = x - POND.x;
  const dz = z - POND.z;
  const c = Math.cos(POND.rot);
  const s = Math.sin(POND.rot);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}

export function pondLocalToWorld(lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(POND.rot);
  const s = Math.sin(POND.rot);
  return { x: POND.x + lx * c + lz * s, z: POND.z - lx * s + lz * c };
}

function insidePond(x: number, z: number, scale: number): boolean {
  const { lx, lz } = pondLocal(x, z);
  const e = (lx / (POND.rx * scale)) ** 2 + (lz / (POND.rz * scale)) ** 2;
  return e < 1;
}

/**
 * Approximate ground height used by the rain system so streaks recycle when
 * they reach the grass or the pond instead of falling through the island.
 */
export function heightAt(x: number, z: number): number {
  if (insidePond(x, z, 1)) return POND.y;
  const r = Math.hypot(x, z);
  const rim = islandRadiusAtWorld(x, z);
  if (r < rim) return GRASS_TOP + 0.05;
  return -3.1;
}

export interface SwayTree {
  pivot: THREE.Object3D;
  phase: number;
}

export interface CloudRef {
  group: THREE.Object3D;
  speed: number;
}

export interface MiniIslet {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

export interface WorldRefs {
  /** Bobbing group that contains the whole island and everything on it. */
  group: THREE.Group;
  house: THREE.Group;
  lanternLight: THREE.PointLight;
  chimneyTip: THREE.Object3D;
  blades: THREE.Group;
  swayTrees: SwayTree[];
  clouds: CloudRef[];
  cloudMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshStandardMaterial;
  waterMesh: THREE.Mesh;
  windowMat: THREE.MeshStandardMaterial;
  lanternMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshStandardMaterial;
  miniIslets: MiniIslet[];
  flowerSpots: THREE.Vector3[];
  mats: WorldMaterials;
}

function blobShape(scale: number): THREE.Shape {
  const pts: THREE.Vector2[] = [];
  const n = 48;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = radiusAt(a) * scale;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const shape = new THREE.Shape();
  const mid = (p: THREE.Vector2, q: THREE.Vector2) => new THREE.Vector2((p.x + q.x) / 2, (p.y + q.y) / 2);
  const start = mid(pts[n - 1], pts[0]);
  shape.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    shape.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  return shape;
}

function buildUnderside(mats: WorldMaterials): THREE.Mesh {
  const profile: Array<[number, number]> = [
    [0, 1.05],
    [0.12, 1.0],
    [0.3, 0.9],
    [0.5, 0.67],
    [0.68, 0.47],
    [0.84, 0.28],
    [0.94, 0.09],
    [1, 0.01],
  ];
  const seg = 56;
  const ringPts: THREE.Vector3[][] = [];
  for (let i = 0; i < profile.length; i++) {
    const [t, scale] = profile[i];
    const y = 0.55 - t * 4.25;
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      let noise = 1 + 0.085 * Math.sin(a * 7 + i * 2.1) + 0.06 * Math.sin(a * 13 - i * 1.4);
      if (i > 0 && i < profile.length - 1) noise += 0.03 * Math.sin(a * 3 + i * 1.7);
      // Keep the top rings tucked under the grass rim so no shard spikes out.
      if (i === 0) noise = 1 + (noise - 1) * 0.1;
      if (i === 1) noise = 1 + (noise - 1) * 0.3;
      if (i === 2) noise = 1 + (noise - 1) * 0.6;
      const r = radiusAt(a) * scale * noise;
      // Shape Y maps to world -Z after the grass cap rotation, mirror here too.
      ring.push(new THREE.Vector3(Math.cos(a) * r, y + (i > 0 && i < profile.length - 1 ? 0.04 * Math.sin(a * 9 + i) : 0), -Math.sin(a) * r));
    }
    ringPts.push(ring);
  }

  const positions: number[] = [];
  const colors: number[] = [];
  const warm = new THREE.Color(0x9a7a5c);
  const grey = new THREE.Color(0x8d867c);
  const deep = new THREE.Color(0x77685a);
  const tmp = new THREE.Color();
  const hash = (i: number, j: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const pushVert = (p: THREE.Vector3, i: number, j: number, t: number) => {
    positions.push(p.x, p.y, p.z);
    tmp.copy(warm).lerp(grey, hash(i, j));
    const strata = 0.92 + 0.08 * Math.sin(p.y * 2.6 + j * 0.35);
    tmp.multiplyScalar(strata);
    tmp.lerp(deep, t * 0.22);
    colors.push(tmp.r, tmp.g, tmp.b);
  };
  for (let i = 0; i < profile.length - 1; i++) {
    const t0 = profile[i][0];
    const t1 = profile[i + 1][0];
    for (let j = 0; j < seg; j++) {
      const j1 = (j + 1) % seg;
      const a = ringPts[i][j];
      const b = ringPts[i][j1];
      const c = ringPts[i + 1][j];
      const d = ringPts[i + 1][j1];
      pushVert(a, i, j, t0);
      pushVert(c, i + 1, j, t1);
      pushVert(b, i, j1, t0);
      pushVert(b, i, j1, t0);
      pushVert(c, i + 1, j, t1);
      pushVert(d, i + 1, j1, t1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mats.rockVertex);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWorld(scene: THREE.Scene): WorldRefs {
  const mats = createMaterials();
  const rnd = mulberry32(4242);
  const group = new THREE.Group();
  scene.add(group);

  // --- Island body ---
  const grassGeo = new THREE.ExtrudeGeometry(blobShape(1), {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.12,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 8,
  });
  grassGeo.rotateX(-Math.PI / 2);
  const grassCap = new THREE.Mesh(grassGeo, [mats.grassTop, mats.dirt]);
  grassCap.position.y = GRASS_TOP - 0.23;
  grassCap.castShadow = true;
  grassCap.receiveShadow = true;
  group.add(grassCap);
  group.add(buildUnderside(mats));

  // Gentle grass mounds away from the buildings.
  const moundSpots: Array<[number, number, number, number]> = [
    [-0.8, -4.1, 1.5, 1.1],
    [4.7, -3.4, 1.2, 0.9],
    [-4.7, 0.3, 1.3, 1.0],
    [1.2, 4.5, 1.4, 1.0],
    [-2.6, 4.4, 1.1, 0.85],
  ];
  for (const [x, z, sx, sz] of moundSpots) {
    const m = ball(group, mats.grassPlain, x, GRASS_TOP - 0.1, z, sx, 0.34, sz, GEO.sphere);
    m.castShadow = false;
  }

  // Hanging root cones and a glowing crystal cluster at the island tip.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.7;
    const rr = 2.1 + rnd() * 0.7;
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.15, 5), mats.root);
    root.position.set(Math.cos(a) * rr, -1.55, Math.sin(a) * rr);
    root.rotation.x = Math.PI;
    root.rotation.z = 0.12 * Math.sin(a * 3);
    root.castShadow = true;
    group.add(root);
  }
  const crystalSpots: Array<[number, number, number]> = [
    [0, -3.85, 0],
    [0.22, -3.6, 0.1],
    [-0.2, -3.68, -0.08],
  ];
  for (const [x, y, z] of crystalSpots) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), mats.crystal);
    c.position.set(x, y, z);
    c.scale.set(1, 2.2, 1);
    c.rotation.z = x * 1.4;
    group.add(c);
  }

  // --- House ---
  const houseBuilt = buildHouse(mats);
  const house = houseBuilt.group;
  house.position.set(-2.1, GRASS_TOP, -1.4);
  house.rotation.y = 0.6;
  group.add(house);

  // --- Windmill ---
  const windmillBuilt = buildWindmill(mats);
  const windmill = windmillBuilt.group;
  windmill.position.set(3.6, GRASS_TOP, -2.7);
  windmill.rotation.y = -0.55;
  group.add(windmill);

  // --- Trees ---
  const swayTrees: SwayTree[] = [];
  const addTree = (
    built: { group: THREE.Group; sway: THREE.Group },
    x: number,
    z: number,
    rotY: number,
  ) => {
    built.group.position.set(x, GRASS_TOP, z);
    built.group.rotation.y = rotY;
    group.add(built.group);
    swayTrees.push({ pivot: built.sway, phase: rnd() * Math.PI * 2 });
  };
  addTree(makeRoundTree(mats, { scale: 1.25, apples: true }), -4.3, 1.9, 0.7);
  addTree(makeBlossomTree(mats, 1.05), -0.6, -4.3, 2.1);
  addTree(makePineTree(mats, 1.3), -3.9, -2.7, 1.2);
  addTree(makePineTree(mats, 0.65), 5.0, -1.7, 2.8);
  addTree(makeRoundTree(mats, { scale: 0.6 }), 5.1, 0.35, 0.3);
  addTree(makeRoundTree(mats, { scale: 0.95 }), -1.5, 3.5, 1.9);
  addTree(makeRoundTree(mats, { scale: 0.55 }), -3.5, -0.5, 0.1);

  // Bushes tucked against buildings and fences.
  const bushSpots: Array<[number, number, number]> = [
    [-3.6, -2.6, 0.42],
    [-0.9, -2.2, 0.36],
    [2.7, -3.9, 0.4],
    [4.5, -1.9, 0.34],
    [0.6, 3.3, 0.38],
    [-4.4, 0.6, 0.34],
  ];
  for (const [x, z, s] of bushSpots) {
    ball(group, mats.leafMats[2], x, GRASS_TOP + s * 0.55, z, s, s * 0.7, s);
    ball(group, mats.leafMats[1], x + s * 0.55, GRASS_TOP + s * 0.4, z + s * 0.2, s * 0.65, s * 0.5, s * 0.65);
  }

  // --- Pond ---
  const pondGroup = new THREE.Group();
  pondGroup.position.set(POND.x, GRASS_TOP, POND.z);
  pondGroup.rotation.y = POND.rot;
  group.add(pondGroup);
  const sandDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 44), mats.sand);
  sandDisc.scale.set(POND.rx * 1.18, POND.rz * 1.18, 1);
  sandDisc.rotation.x = -Math.PI / 2;
  sandDisc.position.y = 0.02;
  sandDisc.receiveShadow = true;
  pondGroup.add(sandDisc);
  const deepDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 44), mats.waterDeep);
  deepDisc.scale.set(POND.rx * 0.97, POND.rz * 0.97, 1);
  deepDisc.rotation.x = -Math.PI / 2;
  deepDisc.position.y = 0.04;
  pondGroup.add(deepDisc);
  const waterMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mats.water);
  waterMesh.scale.set(POND.rx, POND.rz, 1);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = 0.055;
  waterMesh.receiveShadow = true;
  pondGroup.add(waterMesh);
  // Lily pads and one tiny blossom.
  const padSpots: Array<[number, number, number]> = [
    [-0.7, 0.3, 0.2],
    [0.5, -0.35, 0.15],
    [0.95, 0.4, 0.12],
  ];
  for (const [x, z, r] of padSpots) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(r, 14), mats.leafMats[1]);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 0.065, z);
    pondGroup.add(pad);
  }
  const lily = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.12, 8), mats.blossomMats[1]);
  lily.position.set(-0.7, 0.12, 0.3);
  pondGroup.add(lily);

  // --- Stepping-stone paths ---
  const stoneGeo = new THREE.CylinderGeometry(1, 1.08, 1, 7);
  const addPath = (pts: Array<[number, number]>, count: number) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, z]) => new THREE.Vector3(x, GRASS_TOP, z)),
    );
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const lat = (i % 2 === 0 ? 1 : -1) * (0.05 + rnd() * 0.06);
      const r = 0.22 + rnd() * 0.12;
      const stone = new THREE.Mesh(stoneGeo, mats.stonePath);
      stone.scale.set(r, 0.11, r * (0.68 + rnd() * 0.18));
      stone.position.set(p.x - tan.z * lat, GRASS_TOP + 0.06, p.z + tan.x * lat);
      stone.rotation.y = rnd() * Math.PI;
      stone.castShadow = true;
      stone.receiveShadow = true;
      group.add(stone);
    }
  };
  addPath(
    [
      [-1.0, -0.75],
      [-0.25, 0.55],
      [0.85, 1.55],
      [1.8, 2.2],
    ],
    15,
  );
  addPath(
    [
      [-0.2, 0.6],
      [0.7, 1.2],
      [0.7, 2.4],
      [0.2, 3.6],
    ],
    10,
  );
  addPath(
    [
      [0.5, 0.4],
      [1.5, -0.6],
      [2.4, -1.3],
      [3.05, -1.85],
    ],
    10,
  );

  // --- Fences ---
  const addFence = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const posts = Math.max(2, Math.round(len / 0.55) + 1);
    const px: number[] = [];
    const pz: number[] = [];
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      px.push(x);
      pz.push(z);
      const post = box(group, 0.1, 0.58, 0.1, mats.wood, x, GRASS_TOP + 0.29, z);
      post.rotation.y = rnd() * 0.4;
      post.rotation.z = (rnd() - 0.5) * 0.06;
      ball(group, mats.darkWood, x, GRASS_TOP + 0.6, z, 0.07, 0.05, 0.07, GEO.sphere);
    }
    for (let i = 0; i < posts - 1; i++) {
      beamBetween(group, px[i], pz[i], px[i + 1], pz[i + 1], GRASS_TOP + 0.42, 0.09, mats.wood);
      beamBetween(group, px[i], pz[i], px[i + 1], pz[i + 1], GRASS_TOP + 0.2, 0.08, mats.wood);
    }
  };
  addFence(-3.75, -0.35, -3.55, 1.05);
  addFence(2.25, -0.75, 3.15, -1.15);

  // --- Bench facing the pond, mailbox, lamp post ---
  const bench = new THREE.Group();
  bench.position.set(2.0, GRASS_TOP, 4.2);
  bench.rotation.y = Math.atan2(POND.x - 2.0, POND.z - 4.2);
  group.add(bench);
  box(bench, 1.15, 0.08, 0.4, mats.wood, 0, 0.45, 0);
  box(bench, 0.08, 0.45, 0.36, mats.darkWood, -0.48, 0.22, 0);
  box(bench, 0.08, 0.45, 0.36, mats.darkWood, 0.48, 0.22, 0);
  const benchBack = box(bench, 1.15, 0.34, 0.06, mats.wood, 0, 0.82, -0.24);
  benchBack.rotation.x = -0.16;
  box(bench, 0.07, 0.5, 0.07, mats.darkWood, -0.48, 0.68, -0.22);
  box(bench, 0.07, 0.5, 0.07, mats.darkWood, 0.48, 0.68, -0.22);

  const mailbox = new THREE.Group();
  mailbox.position.set(-1.5, GRASS_TOP, 0.2);
  mailbox.rotation.y = 0.9;
  group.add(mailbox);
  box(mailbox, 0.09, 0.62, 0.09, mats.darkWood, 0, 0.31, 0);
  box(mailbox, 0.44, 0.28, 0.32, mats.apple, 0, 0.74, 0);
  const mbTop = cyl(mailbox, mats.apple, 0.16, 0.16, 0.44, 0, 0.88, 0, 10);
  mbTop.rotation.z = Math.PI / 2;
  mbTop.scale.set(1, 1, 0.55);
  const mbDoor = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), mats.darkWood);
  mbDoor.position.set(0, 0.78, 0.17);
  mailbox.add(mbDoor);
  box(mailbox, 0.05, 0.22, 0.03, mats.brass, 0.26, 0.92, 0.08);

  const lampPost = new THREE.Group();
  lampPost.position.set(0.15, GRASS_TOP, 2.35);
  group.add(lampPost);
  cyl(lampPost, mats.iron, 0.035, 0.055, 1.12, 0, 0.56, 0, 8);
  ball(lampPost, mats.iron, 0, 0.06, 0, 0.11, 0.08, 0.11, GEO.sphere);
  box(lampPost, 0.2, 0.04, 0.2, mats.iron, 0, 1.34, 0);
  box(lampPost, 0.2, 0.04, 0.2, mats.iron, 0, 1.06, 0);
  const lampCore2 = ball(lampPost, mats.lantern, 0, 1.2, 0, 0.075, 0.1, 0.075, GEO.sphere);
  lampCore2.castShadow = false;
  const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 8), mats.iron);
  lampCap.position.y = 1.43;
  lampCap.castShadow = true;
  lampPost.add(lampCap);

  // --- Scattered rocks ---
  const rockSpots: Array<[number, number, number]> = [
    [0.7, 2.0, 0.3],
    [4.6, 2.4, 0.42],
    [-4.9, -1.2, 0.48],
    [1.8, -4.3, 0.34],
    [-1.2, 4.6, 0.3],
    [4.9, -2.2, 0.26],
  ];
  for (const [x, z, s] of rockSpots) {
    const rock = new THREE.Mesh(GEO.rock, mats.rockPlain);
    rock.position.set(x, GRASS_TOP + s * 0.35, z);
    rock.scale.set(s, s * 0.72, s * (0.7 + rnd() * 0.4));
    rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // --- Instanced grass tufts and flowers ---
  const clearOfProps = (x: number, z: number) => {
    if (insidePond(x, z, 1.3)) return false;
    if (Math.hypot(x + 2.1, z + 1.4) < 2.1) return false;
    if (Math.hypot(x - 3.6, z + 2.7) < 1.4) return false;
    return true;
  };
  const scatterPos = (): { x: number; z: number } => {
    for (let tries = 0; tries < 40; tries++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 5.6;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x, z) < islandRadiusAtWorld(x, z) - 0.35 && clearOfProps(x, z)) {
        return { x, z };
      }
    }
    return { x: 0, z: 0 };
  };
  const dummy = new THREE.Object3D();
  const tuftGeo = new THREE.ConeGeometry(0.075, 0.26, 5);
  tuftGeo.translate(0, 0.13, 0);
  const tufts = new THREE.InstancedMesh(tuftGeo, mats.leafMats[1], 150);
  tufts.castShadow = false;
  tufts.receiveShadow = true;
  for (let i = 0; i < 150; i++) {
    const p = scatterPos();
    dummy.position.set(p.x, GRASS_TOP, p.z);
    dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * Math.PI, (rnd() - 0.5) * 0.25);
    const sc = 0.7 + rnd() * 0.9;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  group.add(tufts);

  const patchCenters: Array<[number, number]> = [
    [-1.75, 0.35],
    [1.0, 3.55],
    [2.95, -1.65],
    [-2.9, 3.0],
    [0.25, 1.25],
  ];
  const flowerSpots = patchCenters.map(
    ([x, z]) => new THREE.Vector3(x, GRASS_TOP + 0.3, z),
  );
  const FLOWER_COUNT = 80;
  const headGeo = new THREE.SphereGeometry(0.06, 7, 6);
  headGeo.translate(0, 0.24, 0);
  const stemGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.24, 4);
  stemGeo.translate(0, 0.12, 0);
  const heads = new THREE.InstancedMesh(headGeo, stdWhite(), FLOWER_COUNT);
  const stems = new THREE.InstancedMesh(stemGeo, mats.leafMats[3], FLOWER_COUNT);
  heads.castShadow = false;
  const headPalette = [0xe86a8a, 0xf2c14e, 0xffffff, 0xb48ce0, 0xef8354].map((c) => new THREE.Color(c));
  const tmpColor = new THREE.Color();
  for (let i = 0; i < FLOWER_COUNT; i++) {
    let x: number;
    let z: number;
    if (i % 4 === 3) {
      const p = scatterPos();
      x = p.x;
      z = p.z;
    } else {
      const c = patchCenters[Math.floor(rnd() * patchCenters.length)];
      x = c[0] + (rnd() - 0.5) * 1.1;
      z = c[1] + (rnd() - 0.5) * 0.9;
      if (!clearOfProps(x, z) || Math.hypot(x, z) > islandRadiusAtWorld(x, z) - 0.35) {
        const p = scatterPos();
        x = p.x;
        z = p.z;
      }
    }
    dummy.position.set(x, GRASS_TOP, z);
    dummy.rotation.set(0, rnd() * Math.PI, 0);
    const sc = 0.8 + rnd() * 0.5;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
    stems.setMatrixAt(i, dummy.matrix);
    tmpColor.copy(headPalette[Math.floor(rnd() * headPalette.length)]);
    heads.setColorAt(i, tmpColor);
  }
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  group.add(heads);
  group.add(stems);

  // --- Clouds (shared material so rain can darken them all at once) ---
  const clouds: CloudRef[] = [];
  const addCloud = (x: number, y: number, z: number, s: number) => {
    const cloud = new THREE.Group();
    cloud.position.set(x, y, z);
    const puffs = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < puffs; i++) {
      const px = (i - puffs / 2) * 0.62 + (rnd() - 0.5) * 0.4;
      const m = ball(cloud, mats.cloud, px * s, (rnd() - 0.5) * 0.24 * s, (rnd() - 0.5) * 0.55 * s, (0.8 + rnd() * 0.8) * s, (0.38 + rnd() * 0.22) * s, (0.7 + rnd() * 0.4) * s, GEO.sphere);
      m.castShadow = false;
      m.receiveShadow = false;
    }
    scene.add(cloud);
    clouds.push({ group: cloud, speed: 0.7 + rnd() * 0.6 });
  };
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.6;
    const r = 18 + rnd() * 9;
    addCloud(Math.cos(a) * r, 6.8 + rnd() * 3.0, Math.sin(a) * r, 0.85 + rnd() * 0.6);
  }
  addCloud(-19, -6.5, 9, 1.3);
  addCloud(21, -7.2, -9, 1.5);

  // --- Neighbouring mini-islets ---
  const miniIslets: MiniIslet[] = [];
  const addMiniIslet = (x: number, y: number, z: number, s: number, withTree: boolean, withCrystal: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    const coneGeo = new THREE.ConeGeometry(1.05, 1.8, 7);
    coneGeo.rotateX(Math.PI);
    const cone = new THREE.Mesh(coneGeo, mats.rockPlain);
    cone.position.y = -0.65;
    cone.castShadow = true;
    g.add(cone);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.0, 0.32, 9), mats.grassPlain);
    capTop.position.y = 0.32;
    capTop.castShadow = true;
    capTop.receiveShadow = true;
    g.add(capTop);
    if (withTree) {
      const t = makeRoundTree(mats, { scale: 0.55 });
      t.group.position.y = 0.46;
      g.add(t.group);
      swayTrees.push({ pivot: t.sway, phase: rnd() * Math.PI * 2 });
    }
    if (withCrystal) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), mats.crystal);
      c.position.set(0.25, 0.75, 0.1);
      c.scale.set(1, 1.9, 1);
      g.add(c);
    }
    scene.add(g);
    miniIslets.push({ group: g, baseY: y, phase: rnd() * Math.PI * 2 });
  };
  addMiniIslet(-9, 1.4, -4.5, 1.1, true, false);
  addMiniIslet(11, 3.4, -8, 0.9, false, false);
  addMiniIslet(9.5, -2.8, 7.5, 1.25, false, true);
  addMiniIslet(-9.5, -3.2, 8, 0.8, false, false);
  addMiniIslet(-3, 3.4, -15, 1.3, true, false);

  return {
    group,
    house,
    lanternLight: houseBuilt.lanternLight,
    chimneyTip: houseBuilt.chimneyTip,
    blades: windmillBuilt.blades,
    swayTrees,
    clouds,
    cloudMat: mats.cloud,
    waterMat: mats.water,
    waterMesh,
    windowMat: mats.window,
    lanternMat: mats.lantern,
    crystalMat: mats.crystal,
    miniIslets,
    flowerSpots,
    mats,
  };
}

function stdWhite(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
}
