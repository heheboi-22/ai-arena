import * as THREE from 'three';

/**
 * Where everything sits (XZ plane, island centre at the origin) and the shared wind
 * direction. Terrain shaping, prop placement and particle effects all read from here
 * so they can never disagree.
 */
export const LAYOUT = {
  cottage: { x: -1.0, z: -0.55, rotY: 0.35, pad: 1.7 },
  pond: { x: 2.0, z: 1.5, r: 1.15 },
  windmill: { x: 2.5, z: -2.15, hill: 0.45 },
  garden: { x: -2.6, z: 1.6, w: 1.8, d: 1.3, rotY: -0.25 },
  /** Water surface height. The pond bowl is carved below it. */
  waterLevel: -0.08,
} as const;

/** The direction the wind blows toward (unit vector on XZ). Every wind effect reads this. */
export const WIND_DIR = new THREE.Vector3(0.3, 0, -1).normalize();

/** World XZ point → the local frame of an object placed at (cx, cz) with yaw rotY. */
export function toLocal(x: number, z: number, cx: number, cz: number, rotY: number): { x: number; z: number } {
  const dx = x - cx;
  const dz = z - cz;
  const c = Math.cos(-rotY);
  const s = Math.sin(-rotY);
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
}

/** Local XZ point of an object → world XZ. */
export function fromLocal(x: number, z: number, cx: number, cz: number, rotY: number): { x: number; z: number } {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return { x: cx + x * c + z * s, z: cz - x * s + z * c };
}