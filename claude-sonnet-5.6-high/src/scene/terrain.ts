/**
 * The island's shape as pure math. Every object is placed with `heightAt`, so
 * nothing floats or sinks, and rain knows where the ground is.
 */
import { lerp, smoothstep, TAU } from '../math';

export const ISLAND_RADIUS = 5.8;

/** Irregular coastline radius for an angle measured in the XZ plane. */
export function outlineRadius(theta: number): number {
  return (
    ISLAND_RADIUS *
    (1 + 0.065 * Math.sin(3 * theta + 0.6) + 0.04 * Math.sin(5 * theta + 2.1) + 0.022 * Math.sin(9 * theta + 4))
  );
}

/** Signed "how far from the edge" for a point: positive means inside. */
export function insetDistance(x: number, z: number): number {
  return outlineRadius(Math.atan2(z, x)) - Math.hypot(x, z);
}

export const HOUSE = { x: -0.75, z: -0.7, yaw: 0.12 };
export const WINDMILL = { x: 2.85, z: -2.15, yaw: 0.32 };
export const POND = { x: 2.15, z: 1.85, radius: 1.45, angle: -0.55 };

const POND_LEVEL_BASE = 0.02;
export const WATER_LEVEL = POND_LEVEL_BASE - 0.11;

/**
 * Normalised distance from the pond centre: 1 is the nominal rim, smaller is
 * inside. The outline is a slightly stretched, wobbly ellipse.
 */
export function pondDistance(x: number, z: number): number {
  const dx = x - POND.x;
  const dz = z - POND.z;
  const c = Math.cos(POND.angle);
  const s = Math.sin(POND.angle);
  const u = (dx * c + dz * s) / 1.1;
  const v = (-dx * s + dz * c) / 0.9;
  const a = Math.atan2(v, u);
  const wobble = 1 + 0.09 * Math.sin(2 * a + 0.5) + 0.06 * Math.sin(3 * a + 2);
  return Math.hypot(u, v) / (POND.radius * wobble);
}

/** Point on the pond outline at local angle `a` scaled by `d` (1 = rim). */
export function pondPoint(a: number, d: number): [number, number] {
  const wobble = 1 + 0.09 * Math.sin(2 * a + 0.5) + 0.06 * Math.sin(3 * a + 2);
  const u = Math.cos(a) * POND.radius * wobble * d * 1.1;
  const v = Math.sin(a) * POND.radius * wobble * d * 0.9;
  const c = Math.cos(POND.angle);
  const s = Math.sin(POND.angle);
  return [POND.x + u * c - v * s, POND.z + u * s + v * c];
}

const bump = (x: number, z: number, cx: number, cz: number, radius: number, height: number): number => {
  const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (radius * radius);
  return height * Math.exp(-d2 * 2.2);
};

function rollingHeight(x: number, z: number): number {
  return (
    0.05 * Math.sin(x * 1.3 + 0.4) * Math.cos(z * 1.1 - 0.7) +
    0.03 * Math.sin((x + z) * 2.3) +
    bump(x, z, WINDMILL.x, WINDMILL.z, 2.0, 0.55) +
    bump(x, z, -3.0, -2.4, 2.4, 0.45) +
    bump(x, z, HOUSE.x, HOUSE.z, 2.6, 0.2) +
    bump(x, z, -3.4, 2.0, 1.4, 0.14)
  );
}

export const HOUSE_GROUND = rollingHeight(HOUSE.x, HOUSE.z);

/** Ground height of the grassy top at (x, z). */
export function heightAt(x: number, z: number): number {
  let h = rollingHeight(x, z);

  // Level plot under the house and its doorstep.
  const houseDist = Math.hypot((x - HOUSE.x) / 1.15, z - HOUSE.z - 0.15);
  h = lerp(h, HOUSE_GROUND, smoothstep(2.0, 1.35, houseDist));

  // Pond: flatten the surroundings, then carve the basin.
  const d = pondDistance(x, z);
  h = lerp(h, POND_LEVEL_BASE, smoothstep(1.55, 1.08, d));
  h -= 0.42 * smoothstep(1.08, 0.62, d);

  // Soft rounding towards the coastline.
  h -= 0.16 * smoothstep(0.55, 0, insetDistance(x, z));
  return h;
}

export const polar = (theta: number, radius: number): [number, number] => [
  Math.cos(theta) * radius,
  Math.sin(theta) * radius,
];

/** Radius of the rock underside at depth y (used to recycle stray rain). */
export function undersideRadius(y: number): number {
  return y > -0.8 ? ISLAND_RADIUS : Math.max(0.3, ISLAND_RADIUS * (1 + (y + 0.8) / 6.4));
}

export { TAU };
