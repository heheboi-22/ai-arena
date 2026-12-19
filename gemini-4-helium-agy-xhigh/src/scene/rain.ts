import * as THREE from 'three';
import { WATER_LEVEL, getTerrainHeight, isInsideIsland, isInsidePond } from './terrain';
import { mulberry32 } from './noise';
import type { WorldVisualState } from '../state/worldState';

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  length: number;
  phase: number;
}

export interface RainBuild {
  group: THREE.Group;
  update: (dt: number, visual: WorldVisualState) => void;
}

const SPAWN_RADIUS = 7.4;
const TOP_Y = 7.8;
const LOWER_BOUND_Y = -4.2;

export function createRainSystem(isCompact: boolean): RainBuild {
  const group = new THREE.Group();
  group.name = 'rain-system';
  const rng = mulberry32(314159);
  const count = isCompact ? 340 : 620;

  // Slender tapered raindrop streaks recycled through a single instanced draw call.
  const geo = new THREE.CylinderGeometry(0.0065, 0.011, 0.52, 4);
  const mat = new THREE.MeshBasicMaterial({
    color: '#dcebf7',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  group.add(mesh);

  const drops: RainDrop[] = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * SPAWN_RADIUS;
    drops.push({
      x: Math.cos(a) * r,
      y: LOWER_BOUND_Y + rng() * (TOP_Y - LOWER_BOUND_Y),
      z: Math.sin(a) * r,
      speed: 7.4 + rng() * 3.1,
      length: 0.78 + rng() * 0.56,
      phase: rng(),
    });
  }

  const dummy = new THREE.Object3D();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const velDir = new THREE.Vector3();
  const dayRain = new THREE.Color('#ddebf5');
  const nightRain = new THREE.Color('#95b2d6');

  function respawnDrop(drop: RainDrop, windShiftX: number, windShiftZ: number): void {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * SPAWN_RADIUS;
    // Bias spawn slightly upwind so strong gusts keep full coverage across the island.
    drop.x = Math.cos(a) * r - windShiftX;
    drop.z = Math.sin(a) * r - windShiftZ;
    drop.y = TOP_Y + rng() * 2.2;
  }

  return {
    group,
    update: (dt: number, visual: WorldVisualState) => {
      const intensity = visual.rainIntensity;
      if (intensity <= 0.008) {
        mesh.visible = false;
        mat.opacity = 0;
        return;
      }

      mesh.visible = true;
      mat.opacity = intensity * (0.42 - visual.nightFactor * 0.06);
      mat.color.copy(dayRain).lerp(nightRain, visual.nightFactor * 0.72);

      const windDrift = visual.wind < 0.008 ? 0 : visual.wind * 5.2;
      const vx = visual.windDirX * windDrift;
      const vz = visual.windDirZ * windDrift;
      const windBiasX = vx * 0.42;
      const windBiasZ = vz * 0.42;

      for (let i = 0; i < drops.length; i++) {
        const drop = drops[i];
        drop.x += vx * dt;
        drop.z += vz * dt;
        drop.y -= drop.speed * dt;

        // Clip cleanly at terrain or pond surface so rain never passes straight through the island.
        let floorY = LOWER_BOUND_Y;
        if (isInsideIsland(drop.x, drop.z, 0)) {
          floorY = isInsidePond(drop.x, drop.z, 0)
            ? WATER_LEVEL + 0.05
            : getTerrainHeight(drop.x, drop.z) + 0.05;
        }

        if (drop.y < floorY) {
          respawnDrop(drop, windBiasX, windBiasZ);
        }

        // Align streak along instantaneous rain velocity so zero wind drops straight vertically.
        velDir.set(vx, -drop.speed, vz).normalize();
        dummy.position.set(drop.x, drop.y, drop.z);
        dummy.quaternion.setFromUnitVectors(upAxis, velDir);
        const speedStretch = Math.hypot(vx, drop.speed, vz) / 9.0;
        const activeScale = intensity * drop.length * speedStretch;
        // Fade individual drops in across rain intensity threshold so rain builds gracefully.
        const appear = drop.phase <= Math.min(1, intensity * 1.15) ? 1 : 0;
        dummy.scale.set(appear, appear * activeScale, appear);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }

      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
