import * as THREE from 'three';
import {
  WATER_LEVEL,
  getIslandRadius,
  getPondSignedDistance,
  getTerrainHeight,
  getUndersideDepth,
} from './terrain';
import { fbm2D, mulberry32 } from './noise';
import type { ProceduralTextureSet } from './textures';
import { clamp01, smoothstep } from '../state/worldState';

export interface FloatingShard {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  speed: number;
  amp: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

export interface IslandBuild {
  group: THREE.Group;
  shards: FloatingShard[];
  update: (elapsed: number, reducedMotion: boolean) => void;
}

function buildTopTerrainGeometry(radialSegs: number, angularSegs: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const meadowLight = new THREE.Color('#86ab68');
  const meadowMid = new THREE.Color('#6f9658');
  const meadowDeep = new THREE.Color('#587d48');
  const shoreSand = new THREE.Color('#c8b68e');
  const shoreWet = new THREE.Color('#978c6f');
  const pondBed = new THREE.Color('#63746c');
  const tmpColor = new THREE.Color();

  // Ring 0 is center vertex; rings 1..radialSegs extend to outer rim.
  const centerY = getTerrainHeight(0, 0);
  positions.push(0, centerY, 0);
  uvs.push(0.5, 0.5);
  colors.push(meadowMid.r, meadowMid.g, meadowMid.b);

  for (let ir = 1; ir <= radialSegs; ir++) {
    const t = ir / radialSegs;
    // Slight bunching near outer rim so the rounded edge overhang looks plush.
    const rFrac = t < 0.78 ? t / 0.78 * 0.84 : 0.84 + ((t - 0.78) / 0.22) * 0.16;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const angle = (ia / angularSegs) * Math.PI * 2;
      const maxR = getIslandRadius(angle);
      const r = rFrac * maxR;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = getTerrainHeight(x, z);

      positions.push(x, y, z);
      uvs.push(0.5 + x / 11.5, 0.5 + z / 11.5);

      const n = fbm2D(x * 0.55 - 0.4, z * 0.55 + 1.3, 2) * 0.5 + 0.5;
      tmpColor.copy(meadowMid).lerp(meadowLight, smoothstep(0.1, 0.85, n) * 0.72);
      // Enrich knoll crest warmth and edge moss depth.
      tmpColor.lerp(meadowLight, smoothstep(0.28, 0.68, y) * 0.32);
      tmpColor.lerp(meadowDeep, smoothstep(0.84, 1.0, rFrac) * 0.42);

      // Blend sandy bank and damp pond bed based on pond signed distance.
      const pondSd = getPondSignedDistance(x, z);
      if (pondSd < 0.28) {
        const sandFactor = 1 - smoothstep(-0.08, 0.28, pondSd);
        tmpColor.lerp(shoreSand, sandFactor * 0.88);
        if (y < WATER_LEVEL + 0.08) {
          const wetFactor = 1 - smoothstep(WATER_LEVEL - 0.16, WATER_LEVEL + 0.08, y);
          tmpColor.lerp(shoreWet, wetFactor * 0.65);
        }
        if (y < WATER_LEVEL - 0.18) {
          const deepFactor = 1 - smoothstep(WATER_LEVEL - 0.75, WATER_LEVEL - 0.18, y);
          tmpColor.lerp(pondBed, deepFactor * 0.85);
        }
      }

      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  const ringStride = angularSegs + 1;
  // Center fan.
  for (let ia = 0; ia < angularSegs; ia++) {
    indices.push(0, 1 + ia + 1, 1 + ia);
  }
  // Outer quads.
  for (let ir = 1; ir < radialSegs; ir++) {
    const rowA = 1 + (ir - 1) * ringStride;
    const rowB = 1 + ir * ringStride;
    for (let ia = 0; ia < angularSegs; ia++) {
      const a0 = rowA + ia;
      const a1 = rowA + ia + 1;
      const b0 = rowB + ia;
      const b1 = rowB + ia + 1;
      indices.push(a0, a1, b1);
      indices.push(a0, b1, b0);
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

function buildTurfSkirtGeometry(angularSegs: number): THREE.BufferGeometry {
  const rows = 5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const grassRim = new THREE.Color('#668c50');
  const grassSide = new THREE.Color('#547542');
  const grassUnder = new THREE.Color('#3f5633');
  const tmp = new THREE.Color();

  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const angle = (ia / angularSegs) * Math.PI * 2;
      const baseR = getIslandRadius(angle);
      const topX = Math.cos(angle) * baseR;
      const topZ = Math.sin(angle) * baseR;
      const rimY = getTerrainHeight(topX, topZ);

      // Gentle scalloped overhang droop varies organically around the rim.
      const scallop = 0.4 + 0.14 * Math.sin(angle * 7 + 0.5) + 0.09 * Math.cos(angle * 11 - 0.8);
      const bulge = Math.sin(t * Math.PI) * 0.16;
      const tuck = t > 0.72 ? smoothstep(0.72, 1.0, t) * 0.24 : 0;
      const radius = baseR + bulge - tuck;
      const y = rimY - t * scallop;

      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      uvs.push((ia / angularSegs) * 4, t * 0.5);

      tmp.copy(grassRim).lerp(grassSide, smoothstep(0, 0.6, t));
      tmp.lerp(grassUnder, smoothstep(0.55, 1.0, t));
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = angularSegs + 1;
  for (let r = 0; r < rows; r++) {
    const rowA = r * stride;
    const rowB = (r + 1) * stride;
    for (let ia = 0; ia < angularSegs; ia++) {
      // Outward winding so sun lights the curved rim instead of the interior back wall.
      indices.push(rowA + ia, rowB + ia + 1, rowB + ia);
      indices.push(rowA + ia, rowA + ia + 1, rowB + ia + 1);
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

function buildUndersideRockGeometry(angularSegs: number): THREE.BufferGeometry {
  const depthSegs = 13;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const soilTop = new THREE.Color('#8e6847');
  const soilWarm = new THREE.Color('#ac8159');
  const sandstone = new THREE.Color('#baa180');
  const slateMid = new THREE.Color('#82878f');
  const slateDeep = new THREE.Color('#57606c');
  const tipOffset = { x: -0.35, z: -0.22 };
  const tmp = new THREE.Color();

  for (let ir = 0; ir <= depthSegs; ir++) {
    const t = ir / depthSegs;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const angle = (ia / angularSegs) * Math.PI * 2;
      const baseR = getIslandRadius(angle) - 0.16;
      const rimX = Math.cos(angle) * baseR;
      const rimZ = Math.sin(angle) * baseR;
      const rimY = getTerrainHeight(rimX, rimZ) - 0.24;

      const fullDepth = getUndersideDepth(angle, t);
      // Curved tapering belly with stepped rocky ledges.
      const taper = Math.pow(1 - t, 0.72);
      const ledge =
        Math.sin(t * Math.PI * 3.8 + Math.sin(angle * 3) * 0.45) * 0.14 * (1 - t);
      const facet =
        0.22 * fbm2D(Math.cos(angle) * 2.1 + t * 1.4, Math.sin(angle) * 2.1 - t * 1.1, 3);
      const cragNoise = (1 - t * 0.8) * (ledge + facet * 0.9);
      const radius = Math.max(0.0, baseR * taper + cragNoise * (1 - t * 0.6));

      const x = Math.cos(angle) * radius + tipOffset.x * Math.pow(t, 1.5);
      const z = Math.sin(angle) * radius + tipOffset.z * Math.pow(t, 1.5);
      const y = rimY - Math.pow(t, 1.08) * fullDepth + facet * 0.24 * (1 - t);

      positions.push(x, y, z);

      // Sedimentary color strata from rich soil down to cool bedrock.
      const strata = Math.sin(t * 15 + Math.cos(angle * 4) * 0.7) * 0.08;
      const s = clamp01(t + strata);
      if (s < 0.2) {
        tmp.copy(soilTop).lerp(soilWarm, s / 0.2);
      } else if (s < 0.46) {
        tmp.copy(soilWarm).lerp(sandstone, (s - 0.2) / 0.26);
      } else if (s < 0.76) {
        tmp.copy(sandstone).lerp(slateMid, (s - 0.46) / 0.3);
      } else {
        tmp.copy(slateMid).lerp(slateDeep, (s - 0.76) / 0.24);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < depthSegs; ir++) {
    const rowA = ir * stride;
    const rowB = (ir + 1) * stride;
    for (let ia = 0; ia < angularSegs; ia++) {
      // Outward winding so facets catch sunlight and underside bounce properly.
      indices.push(rowA + ia, rowB + ia + 1, rowB + ia);
      indices.push(rowA + ia, rowA + ia + 1, rowB + ia + 1);
    }
  }

  const rawGeo = new THREE.BufferGeometry();
  rawGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rawGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  rawGeo.setIndex(indices);
  // Subtle faceted chisel feel on underside bedrock while keeping top meadow smooth.
  const faceted = rawGeo.toNonIndexed();
  rawGeo.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

function createFloatingShards(rng: () => number): FloatingShard[] {
  const specs = [
    { x: -2.4, y: -4.25, z: 2.35, s: 0.42 },
    { x: 2.85, y: -3.75, z: -1.4, s: 0.34 },
    { x: 0.75, y: -5.35, z: 0.65, s: 0.28 },
    { x: -0.95, y: -4.95, z: -2.6, s: 0.32 },
  ];

  const shardMat = new THREE.MeshStandardMaterial({
    color: '#8a8e96',
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });

  const shards: FloatingShard[] = [];
  for (const spec of specs) {
    const geo = new THREE.DodecahedronGeometry(spec.s, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cache = new Map<string, [number, number]>();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const key = `${Math.round(vx * 1000)},${Math.round(vy * 1000)},${Math.round(vz * 1000)}`;
      let pair = cache.get(key);
      if (!pair) {
        pair = [0.86 + rng() * 0.28, 0.9 + rng() * 0.16];
        cache.set(key, pair);
      }
      const scaleY = vy < 0 ? 1.45 : 0.78;
      pos.setXYZ(i, vx * pair[0], vy * scaleY * pair[1], vz * pair[0]);
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, shardMat);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    shards.push({
      mesh,
      baseY: spec.y,
      phase: rng() * Math.PI * 2,
      speed: 0.45 + rng() * 0.25,
      amp: 0.14 + rng() * 0.08,
      rotSpeedX: (rng() - 0.5) * 0.04,
      rotSpeedY: (rng() - 0.5) * 0.08,
    });
  }
  return shards;
}

function addRootsAndVines(group: THREE.Group, rng: () => number): void {
  const rootMat = new THREE.MeshStandardMaterial({
    color: '#6b4c35',
    roughness: 0.92,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: '#4e733f',
    roughness: 0.86,
  });

  // Exposed wooden roots curving out from beneath the overhanging soil collar.
  const rootAngles = [-2.55, -1.8, 0.98, 2.25, -0.45];
  for (const angle of rootAngles) {
    const r = getIslandRadius(angle) - 0.56;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const rimY = getTerrainHeight(x, z) - 0.58;
    const len = 0.72 + rng() * 0.75;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * 0.92, rimY + 0.14, z * 0.92),
      new THREE.Vector3(x * 0.99, rimY - len * 0.44, z * 0.99),
      new THREE.Vector3(x * 0.88 + (rng() - 0.5) * 0.24, rimY - len, z * 0.88 + (rng() - 0.5) * 0.24),
    ]);
    const tube = new THREE.TubeGeometry(curve, 8, 0.042 + rng() * 0.025, 5, false);
    const mesh = new THREE.Mesh(tube, rootMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Hanging moss-green vines tucked sparingly under the scalloped turf overhang.
  const vineAngles = [-2.2, -1.1, 0.15, 0.72, 1.55, 2.75, 3.05];
  for (const angle of vineAngles) {
    const r = getIslandRadius(angle) - 0.06;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const rimY = getTerrainHeight(x, z) - 0.34;
    const strandCount = 2 + Math.floor(rng() * 2);
    for (let s = 0; s < strandCount; s++) {
      const a = angle + (s - 0.5) * 0.07;
      const sx = Math.cos(a) * (r + (rng() - 0.5) * 0.08);
      const sz = Math.sin(a) * (r + (rng() - 0.5) * 0.08);
      const drop = 0.42 + rng() * 0.82;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, rimY, sz),
        new THREE.Vector3(sx * 1.01, rimY - drop * 0.5, sz * 1.01),
        new THREE.Vector3(sx * 0.99, rimY - drop, sz * 0.99),
      ]);
      const geo = new THREE.TubeGeometry(curve, 6, 0.022, 4, false);
      const vine = new THREE.Mesh(geo, vineMat);
      group.add(vine);

      // Tiny leaf bead at vine tip.
      const leaf = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), vineMat);
      leaf.position.set(sx * 0.99, rimY - drop, sz * 0.99);
      leaf.scale.set(0.75, 1.35, 0.5);
      group.add(leaf);
    }
  }
}

export function createFloatingIsland(textures: ProceduralTextureSet): IslandBuild {
  const group = new THREE.Group();
  group.name = 'floating-island';
  const rng = mulberry32(99123);

  const topGeo = buildTopTerrainGeometry(22, 72);
  const topMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.meadowMap,
    bumpMap: textures.meadowBump,
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.02,
  });
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.name = 'island-top';
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  group.add(topMesh);

  const skirtGeo = buildTurfSkirtGeometry(72);
  const skirtMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.meadowMap,
    bumpMap: textures.meadowBump,
    bumpScale: 0.03,
    roughness: 0.94,
    metalness: 0.02,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.name = 'island-turf-lip';
  skirtMesh.receiveShadow = true;
  skirtMesh.castShadow = true;
  group.add(skirtMesh);

  const rockGeo = buildUndersideRockGeometry(46);
  const rockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const rockMesh = new THREE.Mesh(rockGeo, rockMat);
  rockMesh.name = 'island-underside';
  rockMesh.receiveShadow = true;
  rockMesh.castShadow = true;
  group.add(rockMesh);

  addRootsAndVines(group, rng);

  const shards = createFloatingShards(rng);
  for (const shard of shards) {
    group.add(shard.mesh);
  }

  return {
    group,
    shards,
    update: (elapsed: number, reducedMotion: boolean) => {
      if (reducedMotion) return;
      for (const shard of shards) {
        shard.mesh.position.y = shard.baseY + Math.sin(elapsed * shard.speed + shard.phase) * shard.amp;
        shard.mesh.rotation.y += shard.rotSpeedY * 0.016;
        shard.mesh.rotation.x += shard.rotSpeedX * 0.016;
      }
    },
  };
}
