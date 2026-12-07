export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential approach of `value` toward `target`. */
export function damp(value: number, target: number, lambda: number, dt: number): number {
  const next = lerp(value, target, 1 - Math.exp(-lambda * dt));
  return Math.abs(next - target) < 1e-4 ? target : next;
}

/** Shortest signed distance from a to b around a circle of `period`. */
export function wrapDelta(a: number, b: number, period: number): number {
  let d = (b - a) % period;
  if (d > period / 2) d -= period;
  if (d < -period / 2) d += period;
  return d;
}

export function wrap(v: number, period: number): number {
  return ((v % period) + period) % period;
}

/** Deterministic PRNG (mulberry32): the island must look identical on every load. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967295;
}

const quintic = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Smooth 2D value noise, range [-1, 1]. */
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = quintic(x - xi);
  const v = quintic(y - yi);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}

/** Fractal sum of noise2, roughly in [-1, 1]. */
export function fbm2(x: number, y: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/** Smooth 3D value noise via two 2D slices, range [-1, 1]. Used for the rocky underside. */
export function noise3(x: number, y: number, z: number): number {
  return (noise2(x + y * 31.7, z - y * 17.3) + noise2(x - y * 11.1, z + y * 43.9)) * 0.5;
}