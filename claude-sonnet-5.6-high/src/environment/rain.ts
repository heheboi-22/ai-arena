/**
 * Rain that lives in the scene: a fixed pool of falling streaks that stop on the
 * ground, roofs, canopies or water, and are recycled from above. Nothing is
 * allocated after start-up.
 */
import * as THREE from 'three';
import { createRng, TAU } from '../math';
import { heightAt, insetDistance, ISLAND_RADIUS, pondDistance, undersideRadius, WATER_LEVEL } from '../scene/terrain';
import type { Frame } from '../scene/types';
import { WIND_DIR } from './wind';

const TOP = 7.5;
const FLOOR = -5.5;
const FALL_SPEED = 9.5;
/** Sideways speed at full wind. */
export const RAIN_DRIFT = 6.2;
const SPLASHES = 70;
const SPLASH_LIFE = 0.35;

export interface RainTargets {
  /** Highest solid thing (roof, canopy...) at (x, z), or -Infinity. */
  coverAt(x: number, z: number): number;
  onWaterHit(x: number, z: number): void;
}

export interface Rain {
  group: THREE.Group;
  update(frame: Frame): void;
  /** Introspection used by the development hooks. */
  stats(): { visible: boolean; drops: number; splashes: number; lean: number; lowestOnIsland: number };
}

export function createRain(count: number, targets: RainTargets): Rain {
  const group = new THREE.Group();
  const rng = createRng(123);

  const dropMaterial = new THREE.MeshBasicMaterial({ color: '#d6e8ff', transparent: true, opacity: 0, depthWrite: false });
  const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.3, 0.012), dropMaterial, count);
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const splashMaterial = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ring = new THREE.RingGeometry(0.7, 1, 10);
  ring.rotateX(-Math.PI / 2);
  const splashes = new THREE.InstancedMesh(ring, splashMaterial, SPLASHES);
  splashes.frustumCulled = false;
  splashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(drops, splashes);

  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const pz = new Float32Array(count);
  const speed = new Float32Array(count);
  const alive = new Uint8Array(count);

  const splash = Array.from({ length: SPLASHES }, () => ({ x: 0, y: 0, z: 0, age: 1 }));
  let nextSplash = 0;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tilt = new THREE.Quaternion();
  const flat = new THREE.Quaternion();
  const colour = new THREE.Color();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  let lean = 0;

  const spawn = (i: number, anywhere: boolean, drift: number) => {
    // Aim the spawn disc upwind, so slanted rain still covers the island.
    const fallTime = TOP / FALL_SPEED;
    const radius = Math.sqrt(rng()) * (ISLAND_RADIUS + 1.4);
    const theta = rng() * TAU;
    const height = anywhere ? rng() * TOP : TOP + rng() * 0.8;
    const travelled = anywhere ? (TOP - height) / TOP : 0;
    px[i] = Math.cos(theta) * radius - WIND_DIR.x * drift * fallTime * (0.8 - travelled);
    pz[i] = Math.sin(theta) * radius - WIND_DIR.z * drift * fallTime * (0.8 - travelled);
    py[i] = height;
    speed[i] = 0.85 + rng() * 0.3;
    alive[i] = 1;
  };

  for (let i = 0; i < count; i++) drops.setMatrixAt(i, hidden);
  for (let i = 0; i < SPLASHES; i++) {
    splashes.setMatrixAt(i, hidden);
    splashes.setColorAt(i, colour.setScalar(0));
  }

  let running = false;

  return {
    group,
    stats() {
      let falling = 0;
      let lowest = Infinity;
      for (let i = 0; i < count; i++) {
        if (!alive[i]) continue;
        falling++;
        if (insetDistance(px[i], pz[i]) > 0.3) lowest = Math.min(lowest, py[i] - heightAt(px[i], pz[i]));
      }
      return { visible: drops.visible, drops: falling, splashes: splash.filter((s) => s.age < 1).length, lean, lowestOnIsland: lowest };
    },
    update(f) {
      const active = f.rain > 0.002;
      drops.visible = splashes.visible = active;
      if (!active) {
        // Empty the pool so the next shower starts clean.
        if (running) {
          alive.fill(0);
          for (const s of splash) s.age = 1;
          running = false;
        }
        return;
      }

      const drift = f.wind * RAIN_DRIFT;
      const starting = !running;
      running = true;
      dropMaterial.opacity = 0.52 * f.rain;
      velocity.set(WIND_DIR.x * drift, -FALL_SPEED, WIND_DIR.z * drift);
      lean = Math.atan2(drift, FALL_SPEED);
      tilt.setFromUnitVectors(up, position.copy(velocity).negate().normalize());

      // The shower thickens and thins with the weather transition.
      const wanted = Math.ceil(count * Math.min(1, f.rain * 1.15));
      for (let i = 0; i < count; i++) {
        if (!alive[i]) {
          if (i >= wanted) {
            drops.setMatrixAt(i, hidden);
            continue;
          }
          spawn(i, starting || rng() < 0.02, drift);
        }
        const step = f.dt * speed[i];
        px[i] += velocity.x * step;
        py[i] += velocity.y * step;
        pz[i] += velocity.z * step;

        let hit = false;
        let y = py[i];
        if (y < 3.8) {
          const x = px[i];
          const z = pz[i];
          if (insetDistance(x, z) > 0) {
            const overWater = pondDistance(x, z) < 0.92;
            const ground = overWater ? WATER_LEVEL : heightAt(x, z);
            const surface = Math.max(ground, targets.coverAt(x, z));
            // Nothing gets below the ground, even when spawned under a canopy.
            if (y <= ground || (y <= surface && y > surface - 0.6)) {
              hit = true;
              if (overWater && surface === ground) {
                if (rng() < 0.55) targets.onWaterHit(x, z);
              } else if (rng() < 0.3 && y > ground - 0.6) {
                const s = splash[nextSplash];
                nextSplash = (nextSplash + 1) % SPLASHES;
                s.x = x;
                s.y = (y <= ground ? ground : surface) + 0.025;
                s.z = z;
                s.age = 0;
              }
            }
          } else if (y < 0 && Math.hypot(x, z) < undersideRadius(y)) {
            // Blown in under the rim: stop at the rock.
            hit = true;
          }
          if (y < FLOOR) hit = true;
        }

        if (hit) {
          alive[i] = 0;
          drops.setMatrixAt(i, hidden);
          continue;
        }
        // Streaks shorten to nothing as they fall away past the island.
        const fade = y < -2.5 ? Math.max(0, (y - FLOOR) / (-2.5 - FLOOR)) : 1;
        y += 0.17 * fade;
        matrix.compose(position.set(px[i], y, pz[i]), tilt, scale.set(fade, fade, fade));
        drops.setMatrixAt(i, matrix);
      }
      drops.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < SPLASHES; i++) {
        const s = splash[i];
        if (s.age >= 1) {
          splashes.setMatrixAt(i, hidden);
          continue;
        }
        s.age = Math.min(1, s.age + f.dt / SPLASH_LIFE);
        const size = 0.02 + s.age * 0.08;
        splashes.setMatrixAt(i, matrix.compose(position.set(s.x, s.y, s.z), flat, scale.set(size, size, size)));
        splashes.setColorAt(i, colour.setScalar((1 - s.age) * 0.36 * f.rain));
      }
      splashes.instanceMatrix.needsUpdate = true;
      splashes.instanceColor!.needsUpdate = true;
    },
  };
}
