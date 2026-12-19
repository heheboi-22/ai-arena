export const TAU = Math.PI * 2;

export const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Smooth 0→1 ramp between edges. */
export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent exponential approach. */
export const damp = (
  current: number,
  target: number,
  lambda: number,
  dt: number,
  snapEpsilon = 0.0005,
): number => {
  const next = current + (target - current) * (1 - Math.exp(-lambda * dt));
  return Math.abs(next - target) < snapEpsilon ? target : next;
};

/** Shortest signed angular difference from a to b, in (-π, π]. */
export const shortestAngleDelta = (from: number, to: number): number => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export const wrap = (v: number, min: number, max: number): number => {
  const span = max - min;
  return ((((v - min) % span) + span) % span) + min;
};

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** Deterministic pseudo-random generator (mulberry32). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Cheap deterministic 2D value noise (used for hand-made wobble). */
export function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
