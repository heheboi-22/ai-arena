/** The garden path as polylines: painted into the grass and paved with stones. */
export const PATHS: readonly (readonly [number, number])[][] = [
  [
    [-0.66, 0.75],
    [-0.45, 1.5],
    [-0.62, 2.45],
    [-0.28, 3.45],
    [-0.36, 4.35],
    [-0.25, 5.1],
  ],
  [
    [-0.45, 1.5],
    [-0.02, 1.82],
    [0.42, 1.9],
  ],
];

export function distanceToPath(x: number, z: number): number {
  let best = Infinity;
  for (const line of PATHS) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const vx = bx - ax;
      const vz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
  }
  return best;
}
