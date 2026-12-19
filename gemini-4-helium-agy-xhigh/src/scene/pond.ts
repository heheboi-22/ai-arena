import * as THREE from 'three';
import { POND_POS, WATER_LEVEL, getPondSignedDistance, getTerrainHeight } from './terrain';
import { mulberry32 } from './noise';
import type { ProceduralTextureSet } from './textures';
import { clamp01, smoothstep, type WorldVisualState } from '../state/worldState';

interface RippleItem {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  active: boolean;
  age: number;
  life: number;
  maxScale: number;
}

interface ReedSway {
  pivot: THREE.Group;
  phase: number;
  flex: number;
}

export interface PondBuild {
  group: THREE.Group;
  update: (dt: number, elapsed: number, visual: WorldVisualState) => void;
}

function buildWaterGeometry(): THREE.BufferGeometry {
  const segs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const shallowColor = new THREE.Color('#7ca8ad');
  const midColor = new THREE.Color('#4f8498');
  const deepColor = new THREE.Color('#3b6a82');
  const tmp = new THREE.Color();

  // Build radial disc slightly oversized inside basin so edges tuck beneath sandy bank.
  const maxU = POND_POS.rx * 1.18;
  const maxV = POND_POS.rz * 1.18;
  const cos = Math.cos(-0.32);
  const sin = Math.sin(-0.32);

  positions.push(POND_POS.x, WATER_LEVEL, POND_POS.z);
  uvs.push(0.5, 0.5);
  colors.push(deepColor.r, deepColor.g, deepColor.b);

  const rings = 10;
  for (let ir = 1; ir <= rings; ir++) {
    const t = ir / rings;
    for (let ia = 0; ia <= segs; ia++) {
      const a = (ia / segs) * Math.PI * 2;
      const wobble = 1 + 0.085 * Math.sin(a * 2 + 0.4) + 0.055 * Math.cos(a * 3 - 0.9);
      const lx = Math.cos(a) * maxU * wobble * t;
      const lz = Math.sin(a) * maxV * wobble * t;
      const wx = POND_POS.x + lx * cos - lz * sin;
      const wz = POND_POS.z + lx * sin + lz * cos;

      positions.push(wx, WATER_LEVEL, wz);
      uvs.push(0.5 + lx / (maxU * 2), 0.5 + lz / (maxV * 2));

      const depth = Math.max(0, WATER_LEVEL - getTerrainHeight(wx, wz));
      const dNorm = clamp01(depth / 0.65);
      tmp.copy(shallowColor).lerp(midColor, smoothstep(0.05, 0.52, dNorm));
      tmp.lerp(deepColor, smoothstep(0.52, 1.0, dNorm));
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segs + 1;
  for (let ia = 0; ia < segs; ia++) {
    indices.push(0, 1 + ia + 1, 1 + ia);
  }
  for (let ir = 1; ir < rings; ir++) {
    const rowA = 1 + (ir - 1) * stride;
    const rowB = 1 + ir * stride;
    for (let ia = 0; ia < segs; ia++) {
      indices.push(rowA + ia, rowA + ia + 1, rowB + ia + 1);
      indices.push(rowA + ia, rowB + ia + 1, rowB + ia);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addWoodenLanding(group: THREE.Group, textures: ProceduralTextureSet): void {
  const dock = new THREE.Group();
  dock.name = 'pond-landing';
  // West shoreline facing gently into the pond toward the hero view.
  dock.position.set(0.62, WATER_LEVEL + 0.12, 1.44);
  dock.rotation.y = 0.24;

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#f0e2d0',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.02,
    roughness: 0.85,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: '#b09172',
    map: textures.woodMap,
    roughness: 0.9,
  });

  // 5 weathered planks sitting on twin stringers.
  const plankGeo = new THREE.BoxGeometry(0.14, 0.05, 0.62);
  for (let i = 0; i < 5; i++) {
    const plank = new THREE.Mesh(plankGeo, woodMat);
    plank.position.set(i * 0.165, 0.025, 0);
    plank.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.015;
    plank.castShadow = true;
    plank.receiveShadow = true;
    dock.add(plank);
  }
  const railGeo = new THREE.BoxGeometry(0.76, 0.05, 0.07);
  for (const sz of [-0.21, 0.21]) {
    const rail = new THREE.Mesh(railGeo, postMat);
    rail.position.set(0.32, -0.02, sz);
    dock.add(rail);
  }

  // Four timber pilings anchored down into the pond bed.
  const postGeo = new THREE.CylinderGeometry(0.048, 0.054, 0.72, 7);
  for (const px of [0.1, 0.66]) {
    for (const pz of [-0.24, 0.24]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, -0.22, pz);
      post.castShadow = true;
      dock.add(post);
    }
  }
  // Tiny mooring rope post slightly taller at front-right corner.
  const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 7), postMat);
  bollard.position.set(0.66, 0.14, 0.24);
  bollard.castShadow = true;
  dock.add(bollard);

  group.add(dock);
}

export function createPond(textures: ProceduralTextureSet): PondBuild {
  const group = new THREE.Group();
  group.name = 'pond-group';
  const rng = mulberry32(55109);

  const waterGeo = buildWaterGeometry();
  const waterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    roughness: 0.16,
    metalness: 0.12,
    bumpMap: textures.waterBumpMap,
    bumpScale: 0.018,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'pond-water';
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  addWoodenLanding(group, textures);

  // Lily pads with one subtle folded blossom.
  const padMat = new THREE.MeshStandardMaterial({ color: '#588751', roughness: 0.72 });
  const padSpecs = [
    { x: 2.38, z: 1.56, r: 0.19, notch: 0.4, flower: true },
    { x: 2.66, z: 1.32, r: 0.14, notch: 2.1, flower: false },
    { x: 2.12, z: 1.72, r: 0.12, notch: -1.1, flower: false },
    { x: 1.78, z: 0.65, r: 0.15, notch: 1.3, flower: false },
  ];
  const padObjects: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
  for (let i = 0; i < padSpecs.length; i++) {
    const spec = padSpecs[i];
    const padGroup = new THREE.Group();
    const padGeo = new THREE.CylinderGeometry(spec.r, spec.r, 0.02, 12, 1, false, 0.25, Math.PI * 1.82);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.y = spec.notch;
    pad.receiveShadow = true;
    padGroup.add(pad);
    if (spec.flower) {
      const petalMat = new THREE.MeshStandardMaterial({ color: '#ebd2cb', roughness: 0.65 });
      const centerMat = new THREE.MeshStandardMaterial({ color: '#e2bd64', roughness: 0.7 });
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), petalMat);
        petal.position.set(Math.cos(pa) * 0.042, 0.036, Math.sin(pa) * 0.042);
        petal.scale.set(0.9, 1.15, 0.55);
        petal.rotation.y = -pa;
        petal.rotation.x = 0.4;
        padGroup.add(petal);
      }
      const stamen = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), centerMat);
      stamen.position.y = 0.034;
      padGroup.add(stamen);
    }
    const baseY = WATER_LEVEL + 0.015;
    padGroup.position.set(spec.x, baseY, spec.z);
    group.add(padGroup);
    padObjects.push({ mesh: padGroup, baseY, phase: i * 1.6 });
  }

  // Shoreline cattails and reed tufts leaning subtly in shared wind.
  const reedMat = new THREE.MeshStandardMaterial({ color: '#567844', roughness: 0.88 });
  const cattailMat = new THREE.MeshStandardMaterial({ color: '#6b4730', roughness: 0.9 });
  const reedClusters = [
    { x: 2.82, z: 0.48 },
    { x: 3.16, z: 0.95 },
    { x: 2.95, z: 1.98 },
    { x: 1.38, z: 2.22 },
  ];
  const reeds: ReedSway[] = [];
  for (const cluster of reedClusters) {
    const count = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < count; i++) {
      const rx = cluster.x + (rng() - 0.5) * 0.34;
      const rz = cluster.z + (rng() - 0.5) * 0.34;
      const gy = Math.max(WATER_LEVEL - 0.14, getTerrainHeight(rx, rz));
      const h = 0.42 + rng() * 0.28;
      const pivot = new THREE.Group();
      pivot.position.set(rx, gy, rz);
      pivot.rotation.y = rng() * Math.PI * 2;

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, h, 5), reedMat);
      stem.position.y = h / 2;
      pivot.add(stem);

      if (i % 2 === 0) {
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.11, 6), cattailMat);
        head.position.y = h - 0.09;
        pivot.add(head);
      }

      group.add(pivot);
      reeds.push({ pivot, phase: rng() * Math.PI * 2, flex: 0.75 + rng() * 0.55 });
    }
  }

  // Pooled ripple rings positioned strictly on open pond water during rain.
  const rippleGeo = new THREE.RingGeometry(0.07, 0.096, 20);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripplePool: RippleItem[] = [];
  const rippleCount = 26;
  for (let i = 0; i < rippleCount; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#e5f0f4',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    mesh.position.y = WATER_LEVEL + 0.012;
    group.add(mesh);
    ripplePool.push({ mesh, active: false, age: 0, life: 1, maxScale: 1 });
  }

  // Precompute valid spawn coordinates strictly over deep pond water.
  const spawnPoints: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < 160; i++) {
    const px = POND_POS.x + (rng() * 2 - 1) * POND_POS.rx * 0.85;
    const pz = POND_POS.z + (rng() * 2 - 1) * POND_POS.rz * 0.85;
    if (getPondSignedDistance(px, pz) < -0.22 && getTerrainHeight(px, pz) < WATER_LEVEL - 0.12) {
      // Avoid spawning ripples right underneath the wooden landing planks.
      if (px < 1.32 && Math.abs(pz - 1.44) < 0.42) continue;
      spawnPoints.push({ x: px, z: pz });
    }
  }

  let spawnAccumulator = 0;
  let spawnCursor = 0;
  const dayWaterTint = new THREE.Color('#ffffff');
  const nightWaterTint = new THREE.Color('#667fa3');
  const rainWaterTint = new THREE.Color('#8e9ca8');
  const tmpTint = new THREE.Color();

  return {
    group,
    update: (dt: number, elapsed: number, visual: WorldVisualState) => {
      // Gently drift water bump map and tint response with sky lighting.
      const rippleSpeed = 0.02 + visual.wind * 0.06 + visual.rainIntensity * 0.05;
      if (!visual.reducedMotion) {
        textures.waterBumpMap.offset.x += visual.windDirX * rippleSpeed * dt;
        textures.waterBumpMap.offset.y += visual.windDirZ * rippleSpeed * dt;
      }
      waterMat.bumpScale = 0.012 + visual.rainIntensity * 0.028 + visual.wind * 0.012;
      waterMat.roughness = 0.14 + visual.rainIntensity * 0.16;

      tmpTint.copy(dayWaterTint).lerp(nightWaterTint, visual.nightFactor * 0.72);
      tmpTint.lerp(rainWaterTint, visual.rainIntensity * 0.34);
      waterMat.color.copy(tmpTint);

      // Gentle bob on lily pads.
      if (!visual.reducedMotion) {
        for (const pad of padObjects) {
          pad.mesh.position.y =
            pad.baseY +
            Math.sin(elapsed * 1.4 + pad.phase) * (0.006 + visual.rainIntensity * 0.008 + visual.wind * 0.005);
        }
      }

      // Shared wind bends shoreline reeds consistently.
      const leanBase = visual.wind * 0.28;
      const swayAmp = visual.reducedMotion ? 0 : visual.wind * 0.09;
      for (const reed of reeds) {
        const gust = Math.sin(elapsed * (1.8 + visual.wind * 2.4) + reed.phase) * swayAmp;
        const amount = (leanBase + gust) * reed.flex;
        reed.pivot.rotation.z = -visual.windDirX * amount;
        reed.pivot.rotation.x = visual.windDirZ * amount;
      }

      // Spawn pooled rain ripples when rain is active.
      if (visual.rainIntensity > 0.05 && spawnPoints.length > 0) {
        spawnAccumulator += dt * (4 + visual.rainIntensity * 18);
        while (spawnAccumulator >= 1) {
          spawnAccumulator -= 1;
          const slot = ripplePool.find((r) => !r.active);
          if (!slot) break;
          const idx = (spawnCursor + Math.floor(rng() * 7)) % spawnPoints.length;
          spawnCursor = (spawnCursor + 1) % spawnPoints.length;
          const pt = spawnPoints[idx];
          slot.active = true;
          slot.age = 0;
          slot.life = 0.85 + rng() * 0.55;
          slot.maxScale = 1.65 + rng() * 1.35;
          slot.mesh.position.set(pt.x, WATER_LEVEL + 0.012, pt.z);
          slot.mesh.scale.setScalar(0.2);
          slot.mesh.visible = true;
        }
      } else {
        spawnAccumulator = 0;
      }

      // Advance active ripples and recycle cleanly once faded.
      for (const r of ripplePool) {
        if (!r.active) continue;
        r.age += dt;
        const t = r.age / r.life;
        if (t >= 1) {
          r.active = false;
          r.mesh.visible = false;
          r.mesh.material.opacity = 0;
          continue;
        }
        const eased = 1 - Math.pow(1 - t, 2);
        const s = 0.25 + eased * r.maxScale;
        r.mesh.scale.set(s, 1, s);
        const visibility = (1 - t) * (1 - t) * (0.42 + visual.rainIntensity * 0.34);
        r.mesh.material.opacity = visual.nightFactor > 0.6 ? visibility * 0.72 : visibility;
      }
    },
  };
}
