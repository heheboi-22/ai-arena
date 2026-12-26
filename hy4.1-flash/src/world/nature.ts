import * as THREE from 'three';
import { makeRng, TAU } from '../util/math';
import { heightAt, isInPond, isInsideIsland } from './island';
import { HOUSE_POS } from './house';
import { WINDMILL_POS } from './windmill';

export interface NatureHandle {
  group: THREE.Group;
  update(elapsed: number, wind: number, reducedMotion: boolean): void;
}

interface SwayNode {
  pivot: THREE.Group;
  phase: number;
  amp: number;
  speed: number;
}

function isNearHouse(x: number, z: number, pad = 0): boolean {
  const dx = x - HOUSE_POS.x;
  const dz = z - HOUSE_POS.z;
  const c = Math.cos(HOUSE_POS.rotation);
  const s = Math.sin(HOUSE_POS.rotation);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) < 1.32 + pad && Math.abs(lz) < 1.15 + pad;
}

function isNearWindmill(x: number, z: number, pad = 0): boolean {
  return Math.hypot(x - WINDMILL_POS.x, z - WINDMILL_POS.z) < 0.95 + pad;
}

function isClearForFoliage(x: number, z: number, margin = 0.55): boolean {
  if (!isInsideIsland(x, z, margin)) return false;
  if (isInPond(x, z, -0.18)) return false;
  if (isNearHouse(x, z, 0.1)) return false;
  if (isNearWindmill(x, z, 0.1)) return false;
  return true;
}

export function buildNature(): NatureHandle {
  const group = new THREE.Group();
  group.name = 'nature';
  const rand = makeRng(90210);
  const swayNodes: SwayNode[] = [];

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4e38, roughness: 0.95, flatShading: true });
  const birchMat = new THREE.MeshStandardMaterial({ color: 0xd8d1c2, roughness: 0.92, flatShading: true });
  const leafPalette = [0x4d7d47, 0x5a8c4d, 0x689954, 0x7aa65d, 0x467348, 0x88ae66];
  const leafMats = leafPalette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, flatShading: true }),
  );
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xe8a7b7, roughness: 0.9, flatShading: true });

  const addSway = (pivot: THREE.Group) => {
    swayNodes.push({
      pivot,
      phase: rand() * TAU,
      amp: 0.06 + rand() * 0.05,
      speed: 0.85 + rand() * 0.5,
    });
  };

  // --- Broadleaf tree ------------------------------------------------------
  const makeBroadleaf = (x: number, z: number, scale: number, blossom = false) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, heightAt(x, z) - 0.04, z);
    pivot.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.92, 6), trunkMat);
    trunk.position.y = 0.46;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    pivot.add(trunk);
    const blobs: [number, number, number, number][] = [
      [0, 1.18, 0, 0.52],
      [-0.28, 1.02, 0.14, 0.36],
      [0.3, 1.05, -0.12, 0.38],
      [0.05, 1.44, 0.08, 0.34],
      [-0.1, 1.05, -0.28, 0.34],
    ];
    blobs.forEach(([bx, by, bz, r], i) => {
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 0),
        blossom && i % 2 === 0 ? blossomMat : leafMats[Math.floor(rand() * leafMats.length)],
      );
      crown.position.set(bx, by, bz);
      crown.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      crown.castShadow = true;
      crown.receiveShadow = true;
      pivot.add(crown);
    });
    group.add(pivot);
    addSway(pivot);
  };

  // --- Conifer -------------------------------------------------------------
  const makeConifer = (x: number, z: number, scale: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, heightAt(x, z) - 0.04, z);
    pivot.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.55, 6), trunkMat);
    trunk.position.y = 0.27;
    trunk.castShadow = true;
    pivot.add(trunk);
    const tiers: [number, number, number][] = [
      [0.56, 0.72, 0.58],
      [0.46, 0.66, 1.02],
      [0.34, 0.62, 1.42],
      [0.2, 0.42, 1.76],
    ];
    tiers.forEach(([r, h, y], i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), leafMats[(i + 1) % leafMats.length]);
      cone.position.y = y;
      cone.rotation.y = i * 0.5;
      cone.castShadow = true;
      cone.receiveShadow = true;
      pivot.add(cone);
    });
    group.add(pivot);
    addSway(pivot);
  };

  // --- Slender birch -------------------------------------------------------
  const makeBirch = (x: number, z: number, scale: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, heightAt(x, z) - 0.04, z);
    pivot.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 1.25, 6), birchMat);
    trunk.position.y = 0.62;
    trunk.castShadow = true;
    pivot.add(trunk);
    const blobs: [number, number, number, number][] = [
      [0, 1.42, 0, 0.34],
      [-0.18, 1.22, 0.12, 0.26],
      [0.2, 1.28, -0.1, 0.25],
      [0, 1.68, -0.04, 0.24],
    ];
    blobs.forEach(([bx, by, bz, r]) => {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leafMats[Math.floor(rand() * leafMats.length)]);
      crown.position.set(bx, by, bz);
      crown.scale.set(1, 1.2, 1);
      crown.castShadow = true;
      crown.receiveShadow = true;
      pivot.add(crown);
    });
    group.add(pivot);
    addSway(pivot);
  };

  // Deliberate tree placement around the perimeter, leaving the center open.
  const trees: { x: number; z: number; kind: 'broad' | 'conifer' | 'birch'; s: number; blossom?: boolean }[] = [
    { x: -3.45, z: -0.45, kind: 'broad', s: 1.12 },
    { x: -3.52, z: 1.62, kind: 'broad', s: 0.88, blossom: true },
    { x: -2.52, z: 2.82, kind: 'birch', s: 1.0 },
    { x: -0.95, z: 3.42, kind: 'conifer', s: 0.95 },
    { x: 1.05, z: 3.48, kind: 'broad', s: 0.78 },
    { x: 3.25, z: 2.25, kind: 'conifer', s: 1.06 },
    { x: 3.72, z: -2.35, kind: 'conifer', s: 0.96 },
    { x: 1.05, z: -3.32, kind: 'conifer', s: 1.14 },
    { x: -0.92, z: -3.25, kind: 'broad', s: 0.94 },
    { x: 4.05, z: 0.28, kind: 'broad', s: 0.7 },
    { x: -4.02, z: -2.05, kind: 'conifer', s: 0.75 },
    { x: 2.62, z: 3.12, kind: 'birch', s: 0.82 },
  ];
  for (const t of trees) {
    if (!isInsideIsland(t.x, t.z, 0.55)) continue;
    if (t.kind === 'broad') makeBroadleaf(t.x, t.z, t.s, t.blossom);
    else if (t.kind === 'conifer') makeConifer(t.x, t.z, t.s);
    else makeBirch(t.x, t.z, t.s);
  }

  // --- Stepping-stone path -------------------------------------------------
  const pathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.33, 0, -0.15),
    new THREE.Vector3(-0.72, 0, 0.08),
    new THREE.Vector3(-0.05, 0, 0.16),
    new THREE.Vector3(0.72, 0, 0.34),
    new THREE.Vector3(1.32, 0, 0.76),
    new THREE.Vector3(1.58, 0, 1.34),
  ]);
  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.72, 0, 0.34),
    new THREE.Vector3(1.55, 0, 0.1),
    new THREE.Vector3(2.28, 0, -0.35),
    new THREE.Vector3(3.05, 0, -0.74),
  ]);
  const stoneGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.045, 7);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc6bba4, roughness: 0.96, flatShading: true });
  const addPath = (curve: THREE.CatmullRomCurve3, count: number) => {
    for (let i = 0; i <= count; i++) {
      const p = curve.getPoint(i / count);
      const jitter = (rand() - 0.5) * 0.08;
      const x = p.x + jitter;
      const z = p.z + (rand() - 0.5) * 0.08;
      const step = new THREE.Mesh(stoneGeo, stoneMat);
      step.position.set(x, heightAt(x, z) + 0.018, z);
      step.scale.set(0.8 + rand() * 0.45, 1, 0.75 + rand() * 0.4);
      step.rotation.y = rand() * TAU;
      step.receiveShadow = true;
      group.add(step);
    }
  };
  addPath(pathCurve, 16);
  addPath(branchCurve, 10);

  // --- Low bushes ----------------------------------------------------------
  const bushGeo = new THREE.IcosahedronGeometry(0.26, 0);
  const bushSpots: [number, number, number][] = [
    [-2.95, -1.85, 1.0], [-2.85, 0.15, 0.85], [-1.2, -2.35, 0.9],
    [0.35, -2.55, 0.8], [2.35, -2.9, 0.95], [3.55, 1.15, 0.9],
    [2.55, 2.65, 0.8], [-2.15, 2.2, 0.85], [-3.95, 0.65, 0.75],
    [1.85, -0.45, 0.65],
  ];
  for (const [bx, bz, s] of bushSpots) {
    if (!isClearForFoliage(bx, bz, 0.25)) continue;
    const bush = new THREE.Mesh(bushGeo, leafMats[Math.floor(rand() * leafMats.length)]);
    bush.position.set(bx, heightAt(bx, bz) + 0.14 * s, bz);
    bush.scale.set(s * 1.2, s * 0.75, s);
    bush.rotation.y = rand() * TAU;
    bush.castShadow = true;
    bush.receiveShadow = true;
    group.add(bush);
    if (rand() > 0.6) {
      const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), blossomMat);
      berry.position.set(bx + 0.1 * s, heightAt(bx, bz) + 0.24 * s, bz);
      group.add(berry);
    }
  }

  // --- Grass tufts (instanced) ---------------------------------------------
  const bladeGeo = new THREE.ConeGeometry(0.028, 0.2, 3);
  bladeGeo.translate(0, 0.1, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x7ea55b, roughness: 0.95, flatShading: true });
  const grassCount = 480;
  const grass = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  let attempts = 0;
  while (placed < grassCount && attempts < grassCount * 12) {
    attempts++;
    const a = rand() * TAU;
    const r = Math.sqrt(rand()) * 5.1;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!isClearForFoliage(x, z, 0.28)) continue;
    // Thin out grass on the stepping-stone path
    const nearPath = (curve: THREE.CatmullRomCurve3) => {
      for (let i = 0; i <= 12; i++) {
        const p = curve.getPoint(i / 12);
        if (Math.hypot(x - p.x, z - p.z) < 0.22) return true;
      }
      return false;
    };
    if (nearPath(pathCurve) || nearPath(branchCurve)) continue;
    dummy.position.set(x, heightAt(x, z) - 0.015, z);
    dummy.scale.set(0.7 + rand() * 0.9, 0.55 + rand() * 1.05, 0.7 + rand() * 0.9);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * TAU, (rand() - 0.5) * 0.3);
    dummy.updateMatrix();
    grass.setMatrixAt(placed, dummy.matrix);
    tint.setHex(rand() > 0.5 ? 0x7da657 : 0x638b4c).multiplyScalar(0.85 + rand() * 0.3);
    grass.setColorAt(placed, tint);
    placed++;
  }
  grass.count = placed;
  grass.castShadow = false;
  grass.receiveShadow = true;
  group.add(grass);

  // --- Wildflowers (instanced heads + stems) -------------------------------
  const flowerColors = [0xf2d266, 0xf0e8d8, 0xe48fa3, 0xb79ad8, 0xf2a46d];
  const flowerCount = 130;
  const headGeo = new THREE.IcosahedronGeometry(0.048, 0);
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true });
  const heads = new THREE.InstancedMesh(headGeo, headMat, flowerCount);
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.01, 0.18, 4);
  stemGeo.translate(0, 0.09, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c8448, roughness: 1 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
  let fPlaced = 0;
  attempts = 0;
  while (fPlaced < flowerCount && attempts < flowerCount * 15) {
    attempts++;
    const a = rand() * TAU;
    const r = Math.sqrt(rand()) * 4.85;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!isClearForFoliage(x, z, 0.4)) continue;
    const y = heightAt(x, z);
    const h = 0.75 + rand() * 0.6;
    dummy.position.set(x, y - 0.01, z);
    dummy.scale.set(1, h, 1);
    dummy.rotation.set(0, rand() * TAU, 0);
    dummy.updateMatrix();
    stems.setMatrixAt(fPlaced, dummy.matrix);
    dummy.position.set(x, y + 0.17 * h, z);
    dummy.scale.setScalar(0.75 + rand() * 0.6);
    dummy.updateMatrix();
    heads.setMatrixAt(fPlaced, dummy.matrix);
    heads.setColorAt(fPlaced, tint.setHex(flowerColors[Math.floor(rand() * flowerColors.length)]));
    fPlaced++;
  }
  heads.count = fPlaced;
  stems.count = fPlaced;
  group.add(stems, heads);

  // --- Scattered rocks -----------------------------------------------------
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x968c7d, roughness: 0.96, flatShading: true });
  const rockSpots: [number, number, number][] = [
    [-3.9, 0.9, 0.24], [-1.9, 2.6, 0.2], [0.3, 3.7, 0.28],
    [3.7, 0.9, 0.22], [2.9, -3.1, 0.3], [-2.6, -2.8, 0.19],
    [-0.65, 0.65, 0.15], [2.05, 0.65, 0.16], [1.85, 2.7, 0.18],
    [-3.2, 3.0, 0.17], [4.1, -0.85, 0.2],
  ];
  for (const [rx, rz, s] of rockSpots) {
    if (!isInsideIsland(rx, rz, 0.35)) continue;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(rx, heightAt(rx, rz) + s * 0.35, rz);
    rock.scale.set(s * 1.2, s * 0.72, s);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // --- Picket fence along the front-left rim -------------------------------
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xe6d8bd, roughness: 0.9, flatShading: true });
  const fenceStart = new THREE.Vector3(-3.58, 0, 1.15);
  const fenceEnd = new THREE.Vector3(-2.55, 0, 2.68);
  const fenceCount = 9;
  const picketGeo = new THREE.BoxGeometry(0.075, 0.36, 0.045);
  const capGeo = new THREE.ConeGeometry(0.055, 0.07, 4);
  for (let i = 0; i < fenceCount; i++) {
    const t = i / (fenceCount - 1);
    const x = fenceStart.x + (fenceEnd.x - fenceStart.x) * t;
    const z = fenceStart.z + (fenceEnd.z - fenceStart.z) * t;
    if (!isInsideIsland(x, z, 0.3)) continue;
    const y = heightAt(x, z);
    const picket = new THREE.Mesh(picketGeo, fenceMat);
    picket.position.set(x, y + 0.17, z);
    picket.rotation.y = 0.95;
    picket.castShadow = true;
    group.add(picket);
    const cap = new THREE.Mesh(capGeo, fenceMat);
    cap.position.set(x, y + 0.38, z);
    cap.rotation.y = 0.95 + Math.PI / 4;
    group.add(cap);
  }
  for (const railH of [0.12, 0.26]) {
    const midX = (fenceStart.x + fenceEnd.x) / 2;
    const midZ = (fenceStart.z + fenceEnd.z) / 2;
    const len = fenceStart.distanceTo(fenceEnd);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, len), fenceMat);
    rail.position.set(midX, heightAt(midX, midZ) + railH, midZ);
    rail.rotation.y = Math.atan2(fenceEnd.x - fenceStart.x, fenceEnd.z - fenceStart.z);
    rail.castShadow = true;
    group.add(rail);
  }

  return {
    group,
    update(elapsed, wind, reducedMotion) {
      const factor = reducedMotion ? 0.35 : 1;
      const sway = (0.002 + wind * 0.095) * factor;
      const speed = 0.9 + wind * 1.6;
      for (const node of swayNodes) {
        const wave = Math.sin(elapsed * speed * node.speed + node.phase);
        node.pivot.rotation.z = wave * sway * node.amp * 12;
        node.pivot.rotation.x = Math.cos(elapsed * speed * 0.8 * node.speed + node.phase) * sway * node.amp * 6;
      }
    },
  };
}
