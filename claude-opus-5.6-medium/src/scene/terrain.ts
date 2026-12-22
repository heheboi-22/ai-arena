import { CatmullRomCurve3, Vector3 } from 'three';
import { lerp, noise, smoothstep } from '../core/math';

/**
 * Analytic description of the island. Geometry, object placement and rain
 * collision all query these functions, so they can never disagree.
 *
 * Layout convention: +x is screen-right and +z faces the opening camera.
 */
export const HOUSE = { x: -1.15, z: -0.55, yaw: 0.5, halfWidth: 1.15, halfDepth: 0.9, wall: 1.35, rise: 1.05, overhang: 0.22 };
export const WINDMILL = { x: 3.0, z: -1.75, yaw: -0.22 };
export const POND = { x: 2.35, z: 2.05, level: 0.02 };
export const GARDEN = { x: -3.0, z: 2.15, yaw: 0.42, halfWidth: 0.78, halfDepth: 0.55 };

/** Distance from the centre to the island's rim along an angle. */
export const rimRadius = (angle: number): number => {
  const a = 6.1, b = 4.95;
  const ellipse = (a * b) / Math.hypot(b * Math.cos(angle), a * Math.sin(angle));
  return ellipse * (1
    + 0.045 * Math.sin(2 * angle + 1.0)
    + 0.045 * Math.sin(3 * angle + 2.4)
    + 0.028 * Math.sin(5 * angle + 0.6)
    + 0.014 * Math.sin(11 * angle));
};

/** 0 at the centre, 1 on the rim, >1 off the island. */
export const rimFraction = (x: number, z: number): number => Math.hypot(x, z) / rimRadius(Math.atan2(z, x));

export const pondRadius = (angle: number): number => {
  const a = 1.6, b = 1.12;
  const ellipse = (a * b) / Math.hypot(b * Math.cos(angle), a * Math.sin(angle));
  return ellipse * (1 + 0.07 * Math.sin(2 * angle + 0.4) + 0.06 * Math.sin(3 * angle + 1.8));
};

/** 1 on the pond's shoreline, <1 in the water. */
export const pondFraction = (x: number, z: number): number => {
  const dx = x - POND.x, dz = z - POND.z;
  return Math.hypot(dx, dz) / pondRadius(Math.atan2(dz, dx));
};

const curve = (points: [number, number][]) =>
  new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)));

export const PATHS = {
  front: curve([[-0.78, 0.42], [-0.45, 1.25], [-0.75, 2.3], [-1.25, 3.2], [-1.35, 4.35]]),
  pond: curve([[-0.45, 1.35], [0.05, 1.95], [0.6, 2.2]]),
  mill: curve([[-0.5, 1.1], [0.7, 0.75], [1.8, 0.1], [2.65, -0.75]]),
};
const pathSamples = Object.values(PATHS).flatMap((path) => path.getSpacedPoints(26));

export const pathDistance = (x: number, z: number): number => {
  let best = Infinity;
  for (const p of pathSamples) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(best);
};

const bump = (x: number, z: number, cx: number, cz: number, height: number, spread: number) =>
  height * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * spread * spread));

export const groundHeight = (x: number, z: number): number => {
  let h = 0.16 + 0.09 * noise(x * 0.55 + 4, z * 0.55) + 0.03 * noise(x * 1.7, z * 1.7 + 9);
  h += bump(x, z, WINDMILL.x + 0.2, WINDMILL.z - 0.2, 0.85, 1.35);
  h += bump(x, z, -3.7, -2.0, 0.55, 1.4);

  const level = (cx: number, cz: number, inner: number, outer: number, target: number) => {
    h = lerp(h, target, smoothstep(outer, inner, Math.hypot(x - cx, z - cz)));
  };
  level(HOUSE.x, HOUSE.z, 1.45, 2.3, 0.2);
  level(WINDMILL.x, WINDMILL.z, 0.75, 1.3, 0.95);

  const p = pondFraction(x, z);
  h = lerp(h, 0.09, smoothstep(1.7, 1.15, p));
  h -= 0.42 * smoothstep(1.14, 0.62, p);

  // Roll the lawn over the rim.
  const t = rimFraction(x, z);
  return h - 0.26 * smoothstep(0.88, 1.0, t) ** 2;
};

export interface Collider { x: number; z: number; radius: number; top: number }

/** Obstacles registered by the scene builders for rain to land on. */
export const colliders: Collider[] = [];

/** The first surface below a falling drop, or -Infinity when off the island. */
export const surfaceHeight = (x: number, z: number): number => {
  if (rimFraction(x, z) > 1.0) return -Infinity;
  let top = pondFraction(x, z) < 1 ? POND.level : groundHeight(x, z);

  const dx = x - HOUSE.x, dz = z - HOUSE.z;
  const c = Math.cos(HOUSE.yaw), s = Math.sin(HOUSE.yaw);
  const lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c);
  if (lx < HOUSE.halfWidth + 0.2 && lz < HOUSE.halfDepth + HOUSE.overhang) {
    top = Math.max(top, 0.24 + HOUSE.wall + HOUSE.rise * (1 - lz / HOUSE.halfDepth));
  }
  for (const o of colliders) {
    if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.radius * o.radius) top = Math.max(top, o.top);
  }
  return top;
};
