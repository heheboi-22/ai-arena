import * as THREE from 'three';
import { mulberry32 } from './noise';
import type { WorldVisualState } from '../state/worldState';

interface CloudItem {
  group: THREE.Group;
  speedMul: number;
  baseY: number;
  baseScale: number;
  bobPhase: number;
  lateralOffset: number;
  progress: number;
}

export interface CloudsBuild {
  group: THREE.Group;
  update: (dt: number, elapsed: number, visual: WorldVisualState) => void;
}

const TRACK_SPAN = 23;

function buildCloudMesh(rng: () => number, material: THREE.MeshStandardMaterial, scale: number): THREE.Group {
  const cloud = new THREE.Group();
  const puffs = [
    { x: 0, y: 0.14, z: 0, r: 0.62 },
    { x: -0.58, y: 0.0, z: 0.05, r: 0.48 },
    { x: 0.56, y: 0.02, z: -0.04, r: 0.5 },
    { x: -0.25, y: 0.34, z: -0.08, r: 0.4 },
    { x: 0.24, y: 0.28, z: 0.12, r: 0.38 },
  ];
  for (const p of puffs) {
    const geo = new THREE.IcosahedronGeometry(p.r, 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(p.x + (rng() - 0.5) * 0.08, p.y, p.z + (rng() - 0.5) * 0.08);
    // Slightly flatten bottom so clouds sit like soft sculpted toys.
    mesh.scale.set(1.18, 0.76, 0.94);
    cloud.add(mesh);
  }
  cloud.scale.setScalar(scale);
  return cloud;
}

export function createClouds(): CloudsBuild {
  const group = new THREE.Group();
  group.name = 'clouds';
  const rng = mulberry32(88317);

  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#fdfaf4',
    roughness: 0.94,
    metalness: 0.0,
    flatShading: false,
  });

  // Place clouds cleanly around the back-upper sky arc so they frame rather than block the windmill.
  const specs = [
    { progress: -7.8, y: 5.7, lat: -5.8, scale: 0.96, speed: 0.92 },
    { progress: -1.6, y: 6.35, lat: -7.6, scale: 1.24, speed: 0.78 },
    { progress: 3.4, y: 5.45, lat: -5.6, scale: 0.94, speed: 1.08 },
    { progress: 7.4, y: 5.95, lat: -6.8, scale: 1.12, speed: 0.86 },
    { progress: -5.2, y: 6.1, lat: -9.2, scale: 1.04, speed: 0.74 },
  ];

  const items: CloudItem[] = [];
  for (const s of specs) {
    const cg = buildCloudMesh(rng, cloudMat, s.scale);
    group.add(cg);
    items.push({
      group: cg,
      speedMul: s.speed,
      baseY: s.y,
      baseScale: s.scale,
      bobPhase: rng() * Math.PI * 2,
      lateralOffset: s.lat,
      progress: s.progress,
    });
  }

  const dayClear = new THREE.Color('#fcf9f3');
  const sunsetClear = new THREE.Color('#f6cba4');
  const nightClear = new THREE.Color('#5c7296');
  const dayRain = new THREE.Color('#7f8a98');
  const nightRain = new THREE.Color('#3f4d66');
  const tmpColor = new THREE.Color();
  const rainColor = new THREE.Color();

  return {
    group,
    update: (dt: number, elapsed: number, visual: WorldVisualState) => {
      // Cloud hue tracks sky time-of-day and darkens naturally when raining.
      tmpColor.copy(dayClear).lerp(sunsetClear, visual.sunsetFactor * 0.72);
      tmpColor.lerp(nightClear, visual.nightFactor * 0.9);
      rainColor.copy(dayRain).lerp(nightRain, visual.nightFactor * 0.9);
      tmpColor.lerp(rainColor, visual.rainIntensity * 0.92);
      cloudMat.color.copy(tmpColor);

      // Zero wind stops cloud drift completely.
      const baseSpeed = visual.wind < 0.008 ? 0 : visual.wind * 2.15;
      const perpX = -visual.windDirZ;
      const perpZ = visual.windDirX;

      for (const item of items) {
        item.progress += baseSpeed * item.speedMul * dt;
        const half = TRACK_SPAN / 2;
        if (item.progress > half) item.progress -= TRACK_SPAN;
        if (item.progress < -half) item.progress += TRACK_SPAN;

        const bob = visual.reducedMotion ? 0 : Math.sin(elapsed * 0.55 + item.bobPhase) * 0.12;
        item.group.position.set(
          visual.windDirX * item.progress + perpX * item.lateralOffset,
          item.baseY + bob,
          visual.windDirZ * item.progress + perpZ * item.lateralOffset,
        );
        // Subtle gentle scale puffing during rain overcast.
        const rainSwell = item.baseScale * (1 + visual.rainIntensity * 0.24);
        item.group.scale.set(rainSwell, rainSwell * 0.96, rainSwell);
      }
    },
  };
}
