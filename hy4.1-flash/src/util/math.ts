export const TAU = Math.PI * 2;

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential approach toward `target`. */
export function damp(current: number, target: number, tau: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-dt / Math.max(0.001, tau)));
}

/** Shortest signed angular difference on a 24-hour clock. */
export function clockDelta(from: number, to: number): number {
  return ((to - from + 36) % 24) - 12;
}

export function wrapHours(h: number): number {
  return ((h % 24) + 24) % 24;
}

/** Deterministic PRNG so the world is identical on every load. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatTime(hours: number): string {
  const totalMinutes = Math.round(wrapHours(hours) * 60) % (24 * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
