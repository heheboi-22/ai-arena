import * as THREE from 'three';
import type { WindField } from './wind';
import { LAYOUT } from '../scene/layout';
import { heightAt, islandFraction } from '../scene/terrain';
import { cottageRoofAt } from '../scene/cottage';
import { windmillRoofAt } from '../scene/windmill';
import { isOnWater } from '../scene/pond';

const TOP = 9.5;
const BOTTOM = -6;
const RADIUS = 6.2;
const STREAK = 0.3;
const PARKED = -1000;

export interface Rain {
  object: THREE.LineSegments;
  material: THREE.LineBasicMaterial;
  /**
   * @param intensity smoothed rain amount 0..1; drops beyond the active budget finish
   * their fall and are parked instead of respawning, so rain tapers off naturally.
   * @param onSplash called when a drop lands on the pond.
   */
  update(dt: number, intensity: number, wind: WindField, onSplash: (x: number, z: number) => void): void;
  /** Drops currently falling (for diagnostics). */
  readonly active: number;
}

// Scratch results for floorAt — called per drop per frame, so it must not allocate.
let floorY = BOTTOM;
let floorSplash = false;

/** Where a drop stops, and whether it makes a ripple. */
function floorAt(x: number, z: number): void {
  floorSplash = false;
  if (islandFraction(x, z) > 1.0) {
    floorY = BOTTOM;
    return;
  }
  const ground = heightAt(x, z);
  const roof = cottageRoofAt(x, z);
  if (roof !== null) {
    floorY = ground + roof;
    return;
  }
  const cap = windmillRoofAt(x, z);
  if (cap !== null) {
    floorY = ground + cap;
    return;
  }
  if (ground < LAYOUT.waterLevel && isOnWater(x, z)) {
    floorY = LAYOUT.waterLevel;
    floorSplash = true;
    return;
  }
  floorY = Math.max(ground, LAYOUT.waterLevel);
}

export function createRain(maxDrops: number): Rain {
  const positions = new Float32Array(maxDrops * 6).fill(PARKED);
  const drops = new Float32Array(maxDrops * 3);
  const speed = new Float32Array(maxDrops);
  const alive = new Uint8Array(maxDrops);
  let activeCount = 0;

  // RGBA per vertex: the head of each streak is opaque, the tail fades out, and the
  // head dims again as a drop falls past the island before it is recycled.
  const colors = new Float32Array(maxDrops * 8).fill(1);
  for (let i = 0; i < maxDrops; i++) colors[i * 8 + 7] = 0;

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  const colAttr = new THREE.BufferAttribute(colors, 4);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('color', colAttr);

  const material = new THREE.LineBasicMaterial({
    color: '#d4deea',
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: true,
  });
  const object = new THREE.LineSegments(geometry, material);
  object.frustumCulled = false;
  object.visible = false;
  object.name = 'rain';

  for (let i = 0; i < maxDrops; i++) speed[i] = 8.5 + Math.random() * 3;

  const spawn = (i: number, windX: number, windZ: number, anywhere: boolean): void => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * RADIUS;
    const y = anywhere ? BOTTOM * 0.2 + Math.random() * (TOP - BOTTOM * 0.2) : TOP + Math.random() * 2;
    // Start upwind so slanted rain still lands on the island.
    const fall = y / speed[i];
    drops[i * 3] = Math.cos(a) * r - windX * fall;
    drops[i * 3 + 1] = y;
    drops[i * 3 + 2] = Math.sin(a) * r - windZ * fall;
    alive[i] = 1;
  };

  const park = (i: number): void => {
    alive[i] = 0;
    positions.fill(PARKED, i * 6, i * 6 + 6);
  };

  return {
    object,
    material,
    get active() {
      return activeCount;
    },
    update(dt, intensity, wind, onSplash) {
      const budget = Math.round(maxDrops * Math.min(1, intensity * 1.15));
      const windSpeed = wind.effective * 5.5;
      const windX = wind.direction.x * windSpeed;
      const windZ = wind.direction.z * windSpeed;
      activeCount = 0;

      for (let i = 0; i < maxDrops; i++) {
        if (!alive[i]) {
          // Bring a few parked drops in each frame so rain starts as a shower, not a sheet.
          if (i < budget && Math.random() < dt * 2.5) spawn(i, windX, windZ, true);
          else continue;
        }
        const v = speed[i];
        let x = drops[i * 3] + windX * dt;
        let y = drops[i * 3 + 1] - v * dt;
        let z = drops[i * 3 + 2] + windZ * dt;

        if (y < 4) floorAt(x, z);
        else {
          floorY = BOTTOM;
          floorSplash = false;
        }
        if (y <= floorY) {
          if (floorSplash) onSplash(x, z);
          if (i < budget) {
            spawn(i, windX, windZ, false);
            x = drops[i * 3];
            y = drops[i * 3 + 1];
            z = drops[i * 3 + 2];
          } else {
            park(i);
            continue;
          }
        }
        drops[i * 3] = x;
        drops[i * 3 + 1] = y;
        drops[i * 3 + 2] = z;

        // The streak points back along the velocity, so it slants with the wind.
        const len = Math.hypot(windX, v, windZ);
        const k = STREAK / len;
        const o = i * 6;
        positions[o] = x;
        positions[o + 1] = y;
        positions[o + 2] = z;
        positions[o + 3] = x - windX * k;
        positions[o + 4] = y + v * k;
        positions[o + 5] = z - windZ * k;
        const fadeBelow = (y - BOTTOM) / 3.5;
        colors[i * 8 + 3] = fadeBelow >= 1 ? 1 : Math.max(0, fadeBelow);
        activeCount++;
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      object.visible = activeCount > 0;
    },
  };
}