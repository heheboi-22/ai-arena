import * as THREE from 'three';
import { clamp, makeRng, TAU } from '../util/math';
import { heightAt, isInsideIsland, POND } from '../world/island';

export interface RainHandle {
  group: THREE.Group;
  update(dt: number, rain: number, wind: number): void;
}

interface Drop {
  x: number;
  y: number;
  z: number;
  speed: number;
  length: number;
}

export function buildRain(count: number): RainHandle {
  const group = new THREE.Group();
  group.name = 'rain';
  const rand = makeRng(414141);

  const geo = new THREE.BoxGeometry(0.012, 1, 0.012);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xbdd3e0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  group.add(mesh);

  const drops: Drop[] = [];
  const respawn = (d: Drop, initial: boolean) => {
    const a = rand() * TAU;
    const r = 0.7 + Math.sqrt(rand()) * 5.1;
    d.x = Math.cos(a) * r;
    d.z = Math.sin(a) * r;
    d.y = initial ? 0.2 + rand() * 8.4 : 6.8 + rand() * 2.0;
    d.speed = 6.0 + rand() * 3.4;
    d.length = 0.24 + rand() * 0.22;
  };
  for (let i = 0; i < count; i++) {
    const d: Drop = { x: 0, y: 0, z: 0, speed: 7, length: 0.3 };
    respawn(d, true);
    drops.push(d);
  }

  const dummy = new THREE.Object3D();
  const driftX = () => wind * 3.6;
  let wind = 0;

  return {
    group,
    update(dt, rain, currentWind) {
      wind = currentWind;
      const strength = clamp(rain, 0, 1);
      mesh.visible = strength > 0.004;
      if (!mesh.visible) return;
      mat.opacity = strength * 0.46;
      const active = Math.max(1, Math.floor(count * strength));
      mesh.count = active;

      const dx = driftX();
      const dz = wind * 0.8;
      const tiltZ = -Math.atan2(dx, 7.5);
      const tiltX = Math.atan2(dz, 7.5);
      const step = Math.min(dt, 0.05);

      for (let i = 0; i < active; i++) {
        const d = drops[i];
        d.x += dx * step;
        d.y -= d.speed * step;
        d.z += dz * step;

        // Rain stops at the island surface (or pond) and recycles above.
        let hit = false;
        if (isInsideIsland(d.x, d.z)) {
          const surface = heightAt(d.x, d.z);
          const dxp = (d.x - POND.x) / POND.rx;
          const dzp = (d.z - POND.z) / POND.rz;
          if (Math.hypot(dxp, dzp) < 1.15) {
            if (d.y <= POND.waterLevel) hit = true;
          } else if (d.y <= surface + 0.02) {
            hit = true;
          }
        }
        if (hit || d.y < -4.6 || Math.hypot(d.x, d.z) > 7.2) {
          respawn(d, false);
        }

        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(tiltX, 0, tiltZ);
        dummy.scale.set(1, d.length * (0.75 + 0.35 * strength), 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
