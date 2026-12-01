import { pondDistance, rimRadius } from './island';
import type { TreeSpec } from './vegetation';

/**
 * The site plan. Everything is placed from this one table so buildings, trees,
 * the path and the fence never overlap, and so scattering knows where not to put things.
 * Angles are yaw in radians; the cottage is turned a little so the default
 * camera sees its front and one side.
 */
export const LAYOUT = {
  house: { x: -1.75, z: 0.35, rotation: 0.2 },
  windmill: { x: 2.45, z: -1.85 },
  lantern: { x: -0.5, z: 1.3 },
  dock: { x: 1.05, z: 3.05 },

  /** Quadratic Bezier (start, control, end) from the doorstep to the dock. */
  path: [
    { x: -1.75, z: 2.1 },
    { x: -1.0, z: 3.2 },
    { x: 0.75, z: 3.55 },
  ],

  /** Fence posts along the front-left rim. */
  fence: [
    { x: -4.15, z: 0.5 },
    { x: -3.75, z: 1.65 },
    { x: -2.95, z: 2.6 },
    { x: -1.95, z: 3.3 },
  ],

  trees: [
    { x: -3.3, z: -1.7, kind: 'pine', scale: 1.15 },
    { x: -2.1, z: -3.1, kind: 'pine', scale: 0.95 },
    { x: -0.6, z: -3.9, kind: 'pine', scale: 1.0 },
    { x: 0.6, z: -2.6, kind: 'round', scale: 1.1 },
    { x: 3.6, z: 0.7, kind: 'round', scale: 0.9 },
    { x: 1.0, z: -0.9, kind: 'birch', scale: 0.95 },
    { x: -4.0, z: 0.1, kind: 'round', scale: 0.7 },
    { x: -1.1, z: 3.75, kind: 'birch', scale: 0.75 },
    { x: 1.6, z: 0.3, kind: 'birch', scale: 0.7 },
    { x: 4.0, z: -1.4, kind: 'bush', scale: 1.0 },
    { x: -0.45, z: -0.6, kind: 'bush', scale: 0.9 },
  ] as TreeSpec[],

  flowerSpots: [
    { x: -2.3, z: 2.1 },
    { x: 0.3, z: 0.35 },
    { x: 3.85, z: 1.6 },
    { x: -3.6, z: 0.6 },
    { x: 1.3, z: -0.6 },
    { x: 4.0, z: 0.2 },
    { x: 2.0, z: -3.2 },
  ],

  rocks: [
    { x: -4.25, z: -1.3, r: 0.34 },
    { x: -2.6, z: -3.7, r: 0.3 },
    { x: 3.7, z: 2.5, r: 0.28 },
    { x: 0.05, z: 0.6, r: 0.2 },
    { x: -2.5, z: 1.9, r: 0.22 },
    { x: 4.1, z: -0.5, r: 0.26 },
    { x: 2.1, z: 0.55, r: 0.16 },
  ],

  /** Small chunks of rock that drift below the island. */
  floaters: [
    { x: -2.2, y: -3.0, z: 2.9, r: 0.5 },
    { x: 3.9, y: -4.0, z: -2.4, r: 0.65 },
    { x: 0.8, y: -7.5, z: 0.5, r: 0.4 },
    { x: -5.8, y: -3.5, z: 0.7, r: 0.45 },
  ],
} as const;

/** Points along the path, for the stepping stones and the scattering check. */
export function pathPoints(count: number): Array<{ x: number; z: number }> {
  const [p0, p1, p2] = LAYOUT.path;
  const points: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const mt = 1 - t;
    points.push({
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      z: mt * mt * p0.z + 2 * mt * t * p1.z + t * t * p2.z,
    });
  }
  return points;
}

function distanceToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/** True when nothing is built or growing at (x, z). Used to scatter tufts and blossoms. */
export function isClear(x: number, z: number): boolean {
  // keep off the rim and, with it, off the rocky underside
  if (Math.hypot(x, z) > rimRadius(Math.atan2(z, x)) * 0.94) return false;
  if (pondDistance(x, z) < 1.45) return false;

  // cottage footprint, including the roof overhang, in the house's own frame
  const h = LAYOUT.house;
  const dx = x - h.x;
  const dz = z - h.z;
  const c = Math.cos(h.rotation);
  const s = Math.sin(h.rotation);
  const lx = c * dx - s * dz;
  const lz = s * dx + c * dz;
  if (Math.abs(lx) < 1.4 && Math.abs(lz) < 1.25) return false;

  const wm = LAYOUT.windmill;
  if (Math.hypot(x - wm.x, z - wm.z) < 1.35) return false;
  if (Math.hypot(x - LAYOUT.lantern.x, z - LAYOUT.lantern.z) < 0.22) return false;

  for (const p of pathPoints(12)) {
    if (Math.hypot(x - p.x, z - p.z) < 0.28) return false;
  }
  const fence = LAYOUT.fence;
  for (let i = 0; i < fence.length - 1; i++) {
    const a = fence[i];
    const b = fence[i + 1];
    if (distanceToSegment(x, z, a.x, a.z, b.x, b.z) < 0.14) return false;
  }
  for (const rock of LAYOUT.rocks) {
    if (Math.hypot(x - rock.x, z - rock.z) < rock.r + 0.08) return false;
  }
  return true;
}
