import * as THREE from 'three';
import {
  HOUSE_POS,
  WATER_LEVEL,
  WINDMILL_POS,
  getIslandRadius,
  getPondSignedDistance,
  getTerrainHeight,
  isInsideIsland,
  isInsidePond,
} from './terrain';
import { mulberry32 } from './noise';
import type { ProceduralTextureSet } from './textures';
import type { WorldVisualState } from '../state/worldState';

interface SwayTarget {
  pivot: THREE.Group;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  flex: number;
}

export interface FoliageBuild {
  group: THREE.Group;
  update: (elapsed: number, visual: WorldVisualState) => void;
}

function jitterWatertight(geo: THREE.BufferGeometry, rng: () => number, amountY = 0.12): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cache = new Map<string, [number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const key = `${Math.round(vx * 1000)},${Math.round(vy * 1000)},${Math.round(vz * 1000)}`;
    let pair = cache.get(key);
    if (!pair) {
      pair = [0.89 + rng() * 0.22, 1 - amountY + rng() * (amountY * 2)];
      cache.set(key, pair);
    }
    pos.setXYZ(i, vx * pair[0], vy * pair[1], vz * pair[0]);
  }
  geo.computeVertexNormals();
}

function createRoundedTree(
  rng: () => number,
  height: number,
  canopyRadius: number,
  palette: string[],
): { root: THREE.Group; swayPivot: THREE.Group } {
  const root = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6e5038', roughness: 0.92 });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.145, height * 0.56, 7),
    trunkMat,
  );
  trunk.position.y = height * 0.24;
  trunk.rotation.z = (rng() - 0.5) * 0.08;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  root.add(trunk);

  const swayPivot = new THREE.Group();
  swayPivot.position.y = height * 0.44;
  root.add(swayPivot);

  const lobeCount = 4 + Math.floor(rng() * 2);
  for (let i = 0; i < lobeCount; i++) {
    const shade = palette[i % palette.length];
    const mat = new THREE.MeshStandardMaterial({
      color: shade,
      roughness: 0.88,
      flatShading: true,
    });
    const r = canopyRadius * (i === 0 ? 0.72 : 0.46 + rng() * 0.22);
    const geo = new THREE.IcosahedronGeometry(r, 1);
    jitterWatertight(geo, rng, 0.14);

    const mesh = new THREE.Mesh(geo, mat);
    if (i === 0) {
      mesh.position.set(0, r * 0.56, 0);
    } else {
      const a = ((i - 1) / (lobeCount - 1)) * Math.PI * 2 + rng() * 0.45;
      const dist = canopyRadius * (0.36 + rng() * 0.22);
      mesh.position.set(
        Math.cos(a) * dist,
        r * 0.34 + rng() * canopyRadius * 0.35,
        Math.sin(a) * dist,
      );
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    swayPivot.add(mesh);
  }

  return { root, swayPivot };
}

function createLayeredPine(
  rng: () => number,
  height: number,
  baseRadius: number,
  palette: string[],
): { root: THREE.Group; swayPivot: THREE.Group } {
  const root = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#654934', roughness: 0.92 });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.125, height * 0.38, 6),
    trunkMat,
  );
  trunk.position.y = height * 0.14;
  trunk.castShadow = true;
  root.add(trunk);

  const swayPivot = new THREE.Group();
  swayPivot.position.y = height * 0.24;
  root.add(swayPivot);

  const tiers = 4;
  let y = 0.08;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const tierR = baseRadius * (1 - t * 0.58);
    const tierH = height * (0.36 - t * 0.05);
    const mat = new THREE.MeshStandardMaterial({
      color: palette[Math.min(palette.length - 1, i)],
      roughness: 0.88,
      flatShading: true,
    });
    const geo = new THREE.ConeGeometry(tierR, tierH, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const py = pos.getY(v);
      if (py < 0) {
        const angle = Math.atan2(pos.getZ(v), pos.getX(v));
        const scallop = 0.9 + 0.12 * Math.sin(angle * 4 + i * 1.1);
        pos.setX(v, pos.getX(v) * scallop);
        pos.setZ(v, pos.getZ(v) * scallop);
      }
    }
    geo.computeVertexNormals();
    const cone = new THREE.Mesh(geo, mat);
    cone.position.y = y + tierH * 0.4;
    cone.rotation.y = rng() * Math.PI;
    cone.castShadow = true;
    cone.receiveShadow = true;
    swayPivot.add(cone);
    y += tierH * 0.52;
  }

  return { root, swayPivot };
}

function addSteppingStones(group: THREE.Group, textures: ProceduralTextureSet, rng: () => number): void {
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#f2ece0',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.02,
    roughness: 0.9,
  });

  // Main curved path from cottage stoop toward the wooden pond landing.
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0, 1.06),
    new THREE.Vector3(0.08, 0, 1.38),
    new THREE.Vector3(0.38, 0, 1.5),
    new THREE.Vector3(0.62, 0, 1.45),
  ]);
  const mainPoints = mainCurve.getPoints(5);
  for (const pt of mainPoints) {
    const y = getTerrainHeight(pt.x, pt.z);
    if (y < WATER_LEVEL + 0.02) continue;
    const stone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 + rng() * 0.05, 0.2 + rng() * 0.05, 0.07, 7),
      stoneMat,
    );
    stone.position.set(pt.x + (rng() - 0.5) * 0.04, y + 0.015, pt.z + (rng() - 0.5) * 0.04);
    stone.scale.set(1.0 + rng() * 0.25, 1, 0.8 + rng() * 0.25);
    stone.rotation.y = rng() * Math.PI;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Secondary curved trail winding up to the windmill knoll doorway.
  const wmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 0, 1.18),
    new THREE.Vector3(-1.32, 0, 0.94),
    new THREE.Vector3(-2.12, 0, 0.25),
    new THREE.Vector3(-2.62, 0, -0.52),
  ]);
  const wmPoints = wmCurve.getPoints(8);
  for (const pt of wmPoints) {
    const y = getTerrainHeight(pt.x, pt.z);
    const stone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15 + rng() * 0.045, 0.19 + rng() * 0.05, 0.065, 7),
      stoneMat,
    );
    stone.position.set(pt.x + (rng() - 0.5) * 0.05, y + 0.014, pt.z + (rng() - 0.5) * 0.05);
    stone.rotation.y = rng() * Math.PI;
    stone.receiveShadow = true;
    group.add(stone);
  }
}

function addSplitRailFence(group: THREE.Group, textures: ProceduralTextureSet): void {
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#efe1cf',
    map: textures.woodMap,
    roughness: 0.88,
  });

  // Gentle curved fence framing the side meadow behind the cottage toward the pond.
  const postCoords = [
    [0.88, -0.58],
    [1.48, -0.78],
    [2.12, -0.82],
    [2.72, -0.68],
  ];
  const tops: THREE.Vector3[] = [];
  for (const [px, pz] of postCoords) {
    const py = getTerrainHeight(px, pz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.48, 0.085), woodMat);
    post.position.set(px, py + 0.18, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
    tops.push(new THREE.Vector3(px, py, pz));
  }

  for (let i = 0; i < tops.length - 1; i++) {
    const a = tops[i];
    const b = tops[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    for (const h of [0.16, 0.34]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.04), woodMat);
      rail.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + h, (a.z + b.z) / 2);
      rail.rotation.y = -angle;
      rail.rotation.z = Math.atan2(b.y - a.y, len);
      rail.castShadow = true;
      group.add(rail);
    }
  }
}

function addRocks(group: THREE.Group, rng: () => number): void {
  const rockMatA = new THREE.MeshStandardMaterial({
    color: '#9c968b',
    roughness: 0.9,
    flatShading: true,
  });
  const rockMatB = new THREE.MeshStandardMaterial({
    color: '#807e78',
    roughness: 0.92,
    flatShading: true,
  });

  const rockSpots = [
    // Shoreline pebbles around the pond rim.
    { x: 3.12, z: 0.62, s: 0.28 },
    { x: 3.36, z: 1.56, s: 0.24 },
    { x: 2.38, z: 2.38, s: 0.22 },
    { x: 1.02, z: 2.15, s: 0.19 },
    { x: 1.24, z: 0.32, s: 0.21 },
    // Small clusters near windmill knoll and meadow edges.
    { x: -3.72, z: -0.25, s: 0.34 },
    { x: -3.45, z: -0.02, s: 0.2 },
    { x: -1.85, z: -2.95, s: 0.3 },
    { x: 0.68, z: -3.3, s: 0.36 },
    { x: 2.8, z: -2.18, s: 0.26 },
    { x: -1.42, z: 3.35, s: 0.24 },
  ];

  for (let i = 0; i < rockSpots.length; i++) {
    const r = rockSpots[i];
    const geo = new THREE.DodecahedronGeometry(r.s, 0);
    jitterWatertight(geo, rng, 0.1);
    geo.scale(1.0, 0.7, 1.0);
    const mesh = new THREE.Mesh(geo, i % 2 === 0 ? rockMatA : rockMatB);
    const gy = getTerrainHeight(r.x, r.z);
    mesh.position.set(r.x, gy + r.s * 0.18, r.z);
    mesh.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function addFlowersAndGrass(group: THREE.Group, rng: () => number): void {
  // Instanced wildflower petals around meadow patches, away from structures and pond.
  const flowerColors = ['#f0d379', '#e8dfd1', '#d9907d', '#a9b8dc'];
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.16, 4);
  const bloomGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#5b8247', roughness: 0.9 });
  const bloomMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });

  const spots: Array<{ x: number; y: number; z: number; s: number; c: number }> = [];
  for (let i = 0; i < 240 && spots.length < 52; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (getIslandRadius(a) - 0.75);
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    if (!isInsideIsland(x, z, 0.55) || isInsidePond(x, z, -0.32)) continue;
    if (getPondSignedDistance(x, z) < 0.22) continue;
    if (Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z) < 1.65) continue;
    if (Math.hypot(x - WINDMILL_POS.x, z - WINDMILL_POS.z) < 1.35) continue;
    spots.push({
      x,
      y: getTerrainHeight(x, z),
      z,
      s: 0.78 + rng() * 0.5,
      c: Math.floor(rng() * flowerColors.length),
    });
  }

  const stems = new THREE.InstancedMesh(stemGeo, stemMat, spots.length);
  const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, spots.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  spots.forEach((p, idx) => {
    dummy.position.set(p.x, p.y + 0.06 * p.s, p.z);
    dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI, (rng() - 0.5) * 0.22);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    stems.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, p.y + 0.145 * p.s, p.z);
    dummy.scale.set(p.s * 1.1, p.s * 0.75, p.s * 1.1);
    dummy.updateMatrix();
    blooms.setMatrixAt(idx, dummy.matrix);
    col.set(flowerColors[p.c]);
    blooms.setColorAt(idx, col);
  });
  stems.instanceMatrix.needsUpdate = true;
  blooms.instanceMatrix.needsUpdate = true;
  if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true;
  group.add(stems, blooms);

  // Instanced low grass tufts giving tactile miniature meadow grain.
  const bladeGeo = new THREE.ConeGeometry(0.032, 0.22, 4);
  bladeGeo.translate(0, 0.11, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#6b9454', roughness: 0.92 });
  const tufts: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
  for (let i = 0; i < 320 && tufts.length < 96; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (getIslandRadius(a) - 0.55);
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    if (getPondSignedDistance(x, z) < 0.16) continue;
    if (Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z) < 1.38) continue;
    if (Math.hypot(x - WINDMILL_POS.x, z - WINDMILL_POS.z) < 1.12) continue;
    tufts.push({ x, y: getTerrainHeight(x, z), z, s: 0.65 + rng() * 0.75, ry: rng() * Math.PI * 2 });
  }
  const grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, tufts.length);
  tufts.forEach((t, idx) => {
    dummy.position.set(t.x, t.y - 0.02, t.z);
    dummy.rotation.set((rng() - 0.5) * 0.25, t.ry, (rng() - 0.5) * 0.25);
    dummy.scale.set(t.s, t.s * (0.85 + rng() * 0.35), t.s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(idx, dummy.matrix);
  });
  grassMesh.instanceMatrix.needsUpdate = true;
  grassMesh.receiveShadow = true;
  group.add(grassMesh);
}

export function createFoliageAndDetails(textures: ProceduralTextureSet): FoliageBuild {
  const group = new THREE.Group();
  group.name = 'foliage-and-details';
  const rng = mulberry32(14421);
  const swayTargets: SwayTarget[] = [];

  const greenOak = ['#6d9555', '#5e854c', '#7ba060'];
  const oliveOak = ['#829a59', '#6e884b', '#8fa664'];
  const apricotAccent = ['#cfa181', '#c79374', '#d8b295'];
  const pineColors = ['#466c49', '#507850', '#5a8458', '#689262'];

  const placements = [
    // Back-left cluster framing the windmill.
    { type: 'pine' as const, x: -4.45, z: -1.18, h: 2.32, r: 0.68, colors: pineColors, flex: 1.0 },
    { type: 'pine' as const, x: -3.55, z: -3.25, h: 1.95, r: 0.62, colors: pineColors, flex: 0.9 },
    { type: 'pine' as const, x: -1.68, z: -3.62, h: 1.72, r: 0.56, colors: pineColors, flex: 0.85 },
    // Mid-back backdrop behind cottage.
    { type: 'oak' as const, x: -0.52, z: -2.42, h: 2.1, r: 0.86, colors: greenOak, flex: 0.82 },
    { type: 'oak' as const, x: 1.02, z: -1.92, h: 1.72, r: 0.68, colors: apricotAccent, flex: 0.92 },
    // Right backdrop behind pond.
    { type: 'oak' as const, x: 2.55, z: -1.62, h: 2.02, r: 0.8, colors: oliveOak, flex: 0.85 },
    { type: 'pine' as const, x: 3.72, z: -0.92, h: 2.08, r: 0.64, colors: pineColors, flex: 0.96 },
    { type: 'oak' as const, x: 3.92, z: 0.58, h: 1.48, r: 0.6, colors: greenOak, flex: 0.78 },
    // Left foreground framing rim kept clear of cottage door sightline.
    { type: 'oak' as const, x: -3.38, z: 1.45, h: 1.65, r: 0.68, colors: oliveOak, flex: 0.95 },
    { type: 'pine' as const, x: -2.38, z: 2.82, h: 1.38, r: 0.48, colors: pineColors, flex: 1.0 },
  ];

  for (const p of placements) {
    const built =
      p.type === 'pine'
        ? createLayeredPine(rng, p.h, p.r, p.colors)
        : createRoundedTree(rng, p.h, p.r, p.colors);
    const y = getTerrainHeight(p.x, p.z);
    built.root.position.set(p.x, y - 0.04, p.z);
    built.root.rotation.y = rng() * Math.PI * 2;
    group.add(built.root);
    swayTargets.push({
      pivot: built.swayPivot,
      baseRotX: built.swayPivot.rotation.x,
      baseRotZ: built.swayPivot.rotation.z,
      phase: rng() * Math.PI * 2,
      flex: p.flex,
    });
  }

  // Low rounded bushes near cottage corners and windmill stone base.
  const bushMatA = new THREE.MeshStandardMaterial({ color: '#587d47', roughness: 0.9, flatShading: true });
  const bushMatB = new THREE.MeshStandardMaterial({ color: '#6b8f54', roughness: 0.9, flatShading: true });
  const bushSpots = [
    { x: -1.78, z: -0.05, s: 0.3 },
    { x: -1.52, z: -0.35, s: 0.24 },
    { x: 0.48, z: -0.68, s: 0.26 },
    { x: -4.08, z: -2.26, s: 0.3 },
    { x: 3.12, z: 2.02, s: 0.25 },
  ];
  for (let i = 0; i < bushSpots.length; i++) {
    const b = bushSpots[i];
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(b.s, 1),
      i % 2 === 0 ? bushMatA : bushMatB,
    );
    const y = getTerrainHeight(b.x, b.z);
    mesh.position.set(b.x, y + b.s * 0.48, b.z);
    mesh.scale.set(1.18, 0.78, 1.05);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  addSteppingStones(group, textures, rng);
  addSplitRailFence(group, textures);
  addRocks(group, rng);
  addFlowersAndGrass(group, rng);

  return {
    group,
    update: (elapsed: number, visual: WorldVisualState) => {
      // At zero wind trees stay completely still; moderate/high wind gives plausible shared lean + gust sway.
      const leanMag = visual.wind * 0.145;
      const gustAmp = visual.reducedMotion ? 0 : visual.wind * 0.055;
      for (const target of swayTargets) {
        const gust =
          (Math.sin(elapsed * (1.25 + visual.wind * 2.1) + target.phase) * 0.65 +
            Math.sin(elapsed * (2.6 + visual.wind * 3.1) + target.phase * 1.7) * 0.35) *
          gustAmp;
        const bend = (leanMag + gust) * target.flex;
        // Convert world breeze tilt into each tree root's local frame (we use parent rotation).
        const parentRotY = target.pivot.parent ? target.pivot.parent.rotation.y : 0;
        const cos = Math.cos(-parentRotY);
        const sin = Math.sin(-parentRotY);
        const lx = visual.windDirX * cos - visual.windDirZ * sin;
        const lz = visual.windDirX * sin + visual.windDirZ * cos;
        target.pivot.rotation.z = target.baseRotZ - lx * bend;
        target.pivot.rotation.x = target.baseRotX + lz * bend;
      }
    },
  };
}
