import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './util/math';

export const ISLAND_R = 9.25;
export const WATER_Y = -0.18;

export const HOUSE_POS = { x: -1.5, z: -1.65, rotY: 0.24 };
export const WINDMILL_POS = { x: 5.2, z: -3.05, rotY: 0.42 };

export const POND = {
  x: -2.35,
  z: 3.65,
  rx: 3.15,
  rz: 2.18,
  rot: -0.32,
};

export function islandRadiusAt(theta: number): number {
  return (
    ISLAND_R +
    0.62 * Math.sin(2 * theta + 0.55) +
    0.42 * Math.sin(3 * theta - 1.15) +
    0.26 * Math.cos(5 * theta + 0.4) +
    0.14 * Math.sin(8 * theta - 0.7)
  );
}

export function islandPolarRadius(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return r / islandRadiusAt(Math.atan2(z, x));
}

export function isInsideIsland(x: number, z: number, margin = 1): boolean {
  return islandPolarRadius(x, z) <= margin;
}

/** Normalized pond coordinate: 1 is the waterline contour, <1 is water. */
export function pondMetric(x: number, z: number): number {
  const dx = x - POND.x;
  const dz = z - POND.z;
  const c = Math.cos(-POND.rot);
  const s = Math.sin(-POND.rot);
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  const phi = Math.atan2(v / POND.rz, u / POND.rx);
  const shape = 1 + 0.085 * Math.sin(3 * phi + 0.7) + 0.055 * Math.cos(2 * phi - 0.5);
  return Math.hypot(u / POND.rx, v / POND.rz) / shape;
}

/** Point on the pond waterline contour for angle phi in pond-local space. */
export function pondContourPoint(phi: number, scale = 1): { x: number; z: number } {
  const shape = 1 + 0.085 * Math.sin(3 * phi + 0.7) + 0.055 * Math.cos(2 * phi - 0.5);
  const u = POND.rx * shape * Math.cos(phi) * scale;
  const v = POND.rz * shape * Math.sin(phi) * scale;
  const c = Math.cos(POND.rot);
  const s = Math.sin(POND.rot);
  return {
    x: POND.x + u * c - v * s,
    z: POND.z + u * s + v * c,
  };
}

function rawGround(x: number, z: number): number {
  let y =
    0.22 * Math.sin(x * 0.31 + 0.6) * Math.cos(z * 0.28 - 0.2) +
    0.1 * Math.sin(x * 0.65 + z * 0.48) +
    0.05 * Math.cos(x * 1.1 - z * 0.9);

  // Gentle knoll under the windmill.
  const wdx = x - WINDMILL_POS.x;
  const wdz = z - WINDMILL_POS.z;
  y += 0.82 * Math.exp(-(wdx * wdx + wdz * wdz) / (2 * 2.35 * 2.35));
  return y;
}

const HOUSE_PAD_Y = rawGround(HOUSE_POS.x, HOUSE_POS.z) + 0.08;
const WINDMILL_PAD_Y = rawGround(WINDMILL_POS.x, WINDMILL_POS.z);

export function getHousePadY(): number {
  return HOUSE_PAD_Y;
}

export function getWindmillPadY(): number {
  return WINDMILL_PAD_Y;
}

export function terrainHeight(x: number, z: number): number {
  let y = rawGround(x, z);

  // Level building pad for the cottage.
  const hd = Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z);
  y = lerp(HOUSE_PAD_Y, y, smoothstep(2.05, 3.65, hd));

  // Level footing for the windmill.
  const wd = Math.hypot(x - WINDMILL_POS.x, z - WINDMILL_POS.z);
  y = lerp(WINDMILL_PAD_Y, y, smoothstep(1.25, 2.45, wd));

  // Pond basin with a smooth sloping sandy shore crossing WATER_Y at m = 0.96.
  const m = pondMetric(x, z);
  if (m < 1.5) {
    const dm = m - 0.96;
    const yPond = WATER_Y + 1.25 * dm + 0.25 * dm * dm;
    y = lerp(yPond, y, smoothstep(1.12, 1.5, m));
  }
  return y;
}

// Stepping-stone paths (used for placement avoidance and stone laying).
export const MAIN_PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.75, 0, 7.85),
  new THREE.Vector3(2.95, 0, 6.05),
  new THREE.Vector3(2.15, 0, 4.35),
  new THREE.Vector3(1.35, 0, 2.55),
  new THREE.Vector3(0.15, 0, 1.05),
  new THREE.Vector3(-1.28, 0, 0.52),
]);

export const MILL_PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.05, 0, 1.85),
  new THREE.Vector3(2.45, 0, 0.95),
  new THREE.Vector3(3.95, 0, -0.12),
  new THREE.Vector3(5.5, 0, -1.08),
]);

const PATH_SAMPLES: { x: number; z: number }[] = [];
for (const curve of [MAIN_PATH, MILL_PATH]) {
  const pts = curve.getSpacedPoints(90);
  for (const p of pts) PATH_SAMPLES.push({ x: p.x, z: p.z });
}

export function distanceToPath(x: number, z: number): number {
  let best = Infinity;
  for (const p of PATH_SAMPLES) {
    const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export const clampNum = clamp;
