import { smoothstep } from '../utils/math';

/**
 * Layout constants shared by the mesh builders, prop placement and the rain
 * system (which needs to know where the ground and pond surface are).
 * World units: the island top is roughly y = 0 with a radius near 5.
 */
export const HOUSE = {
  x: 1.78,
  z: 0.62,
  rotY: 0.14,
  padY: 0.15,
  padInner: 1.05,
  padOuter: 1.55,
};

export const WINDMILL = {
  x: -1.86,
  z: -0.96,
  rotY: 0.4,
  padY: 0.46,
  padInner: 0.95,
  padOuter: 1.62,
  hillHeight: 0.4,
  hillRadius: 0.92,
};

export const POND = {
  x: -0.08,
  z: 2.72,
  rimY: 0.11,
  depth: 0.66,
  waterDrop: 0.18,
  padInner: 1.35,
  padOuter: 1.78,
  shoreBase: 1.28,
  waveAmplitude: 0.5,
};

export const POND_WATER_Y = POND.rimY - POND.waterDrop;

export const DOCK = {
  // Angle of the jetty's shore end measured from the pond centre (+x toward +z).
  angle: 0.25,
  shoreOffset: 1.09,
  tipOffset: 0.3,
  width: 0.38,
};

/** Irregular, slightly lobed coastline of the island. */
export function edgeRadius(theta: number): number {
  return (
    4.95 +
    0.34 * Math.sin(3 * theta + 0.6) +
    0.22 * Math.cos(5 * theta + 1.1) +
    0.12 * Math.sin(7 * theta + 2.2) +
    0.1 * Math.cos(2 * theta + 0.3)
  );
}

/** Outline of the pond's grassy rim, in "pond polar" coordinates. */
export function pondShoreRadius(angle: number): number {
  return POND.shoreBase + 0.075 * Math.sin(3 * angle + 0.8) + 0.04 * Math.cos(2 * angle - 0.4);
}

function invertSmoothstep(s: number): number {
  let u = 0.6;
  for (let i = 0; i < 14; i++) {
    const f = 3 * u * u - 2 * u * u * u - s;
    const df = 6 * u - 6 * u * u;
    u -= f / df;
  }
  return u;
}

/** Where the depression crosses the water plane, as a fraction of shore radius. */
const WATERLINE_FACTOR = invertSmoothstep(1 - POND.waterDrop / POND.depth);

/** Radius of the actual waterline (where banks meet water) at a pond angle. */
export function pondWaterlineRadius(angle: number): number {
  return WATERLINE_FACTOR * pondShoreRadius(angle);
}

/** Radius of the water mesh; slightly larger so its rim tucks under the banks. */
export function pondMeshRadius(angle: number): number {
  return pondWaterlineRadius(angle) * 1.06;
}

export interface PondLocal {
  dx: number;
  dz: number;
  r: number;
  angle: number;
}

export function pondLocal(x: number, z: number): PondLocal {
  const dx = x - POND.x;
  const dz = z - POND.z;
  return { dx, dz, r: Math.hypot(dx, dz), angle: Math.atan2(dz, dx) };
}

/** True when (x, z) lies over open pond water (used for ripples and placement). */
export function isOverPondWater(x: number, z: number, inset = 0.02): boolean {
  const p = pondLocal(x, z);
  return p.r < pondWaterlineRadius(p.angle) - inset;
}

/** True when (x, z) is within the dry pond bowl (water + sandy shore). */
export function isInPondBowl(x: number, z: number, margin = 0): boolean {
  const p = pondLocal(x, z);
  return p.r < pondShoreRadius(p.angle) + margin;
}

/** Top-surface elevation of the island at world (x, z). */
export function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const R = edgeRadius(theta);
  const rho = Math.min(1, r / R);
  const taper = Math.max(0, 1 - rho * rho);

  // Gentle dome with soft rolling bumps.
  let h =
    (0.17 +
      0.045 * Math.sin(x * 1.5 + 0.7) * Math.cos(z * 1.25 - 0.3) +
      0.028 * Math.sin(x * 2.7 - z * 2.2 + 1.1) +
      0.02 * Math.cos(z * 3.1 + x * 1.9)) *
    taper;

  // The knoll that carries the windmill.
  const dwx = x - WINDMILL.x;
  const dwz = z - WINDMILL.z;
  const dw = Math.hypot(dwx, dwz);
  h += WINDMILL.hillHeight * Math.exp(-(dw * dw) / (2 * WINDMILL.hillRadius * WINDMILL.hillRadius));

  // Flattened pads: windmill knoll, cottage plot and the pond rim.
  const wWind = 1 - smoothstep(WINDMILL.padInner, WINDMILL.padOuter, dw);
  h = h + (WINDMILL.padY - h) * wWind;

  const dh = Math.hypot(x - HOUSE.x, z - HOUSE.z);
  const wHouse = 1 - smoothstep(HOUSE.padInner, HOUSE.padOuter, dh);
  h = h + (HOUSE.padY - h) * wHouse;

  const p = pondLocal(x, z);
  const wPond = 1 - smoothstep(POND.padInner, POND.padOuter, p.r);
  h = h + (POND.rimY - h) * wPond;

  // Carve the pond bowl.
  const shoreR = pondShoreRadius(p.angle);
  const rhoP = p.r / shoreR;
  const depression = 1 - smoothstep(0.32, 1.0, rhoP);
  h -= POND.depth * depression;

  return h;
}

/** Simple shore-distance helper for keeping objects on dry land. */
export function edgeMargin(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return edgeRadius(Math.atan2(z, x)) - r;
}

export function isOnGrass(x: number, z: number, edgeClearance = 0.35): boolean {
  if (edgeMargin(x, z) < edgeClearance) return false;
  if (isInPondBowl(x, z, 0.06)) return false;
  return true;
}

/** Height the rain should land at, or null if (x, z) is beside the island. */
export function rainLandingHeight(x: number, z: number): number | null {
  const r = Math.hypot(x, z);
  const R = edgeRadius(Math.atan2(z, x));
  if (r > R - 0.06) return null;
  if (isOverPondWater(x, z, 0)) return POND_WATER_Y;
  return terrainHeight(x, z);
}

/** Chart a dock in top view: centre point, length and yaw (radians). */
export function dockLayout(): { cx: number; cz: number; yaw: number; length: number; shore: [number, number]; tip: [number, number] } {
  const dirX = Math.cos(DOCK.angle);
  const dirZ = Math.sin(DOCK.angle);
  const shore: [number, number] = [POND.x + dirX * DOCK.shoreOffset, POND.z + dirZ * DOCK.shoreOffset];
  const tip: [number, number] = [POND.x + dirX * DOCK.tipOffset, POND.z + dirZ * DOCK.tipOffset];
  return {
    cx: (shore[0] + tip[0]) / 2,
    cz: (shore[1] + tip[1]) / 2,
    yaw: Math.atan2(dirX, dirZ),
    length: DOCK.shoreOffset - DOCK.tipOffset,
    shore,
    tip,
  };
}
