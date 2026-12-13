/**
 * Shared application state for Pocket World.
 *
 * The UI and the 3D scene both read from one AppState object. Per-frame
 * smoothed values (rain amount, light amount, effective wind, effective
 * hour) live in main.ts and are derived from this state every frame, which
 * makes every transition naturally interruptible.
 */

export type Weather = 'clear' | 'rain';

export interface AppState {
  /** Hour of day, 0..24. */
  timeHours: number;
  weather: Weather;
  /** Wind strength, normalised 0..1. */
  wind: number;
  lightsOn: boolean;
}

export const DEFAULT_STATE: Readonly<AppState> = {
  timeHours: 16,
  weather: 'clear',
  wind: 0.3,
  lightsOn: false,
};

export function defaultState(): AppState {
  return { ...DEFAULT_STATE };
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent exponential smoothing toward a target. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** 16 -> "16:00", 6.5 -> "06:30". */
export function formatTime(hours: number): string {
  const totalMinutes = Math.round(hours * 60) % (24 * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return hh + ':' + mm;
}

export function phaseName(hours: number): string {
  if (hours < 5) return 'Night';
  if (hours < 7) return 'Dawn';
  if (hours < 11) return 'Morning';
  if (hours < 14) return 'Midday';
  if (hours < 17.5) return 'Afternoon';
  if (hours < 19) return 'Golden hour';
  if (hours < 20.5) return 'Dusk';
  return 'Night';
}

export interface WindVector {
  x: number;
  z: number;
}

/**
 * The one shared wind direction for the whole world. Every wind-driven
 * effect (windmill, trees, clouds, rain slant, chimney smoke) derives its
 * motion from this vector so they all agree with each other.
 */
export function windVector(wind: number, out: WindVector): WindVector {
  out.x = wind * 7;
  out.z = wind * -1.6;
  return out;
}

/** Parse optional URL params (?t=21&weather=rain&wind=70&lights=1) into state. */
export function stateFromUrl(base: AppState): AppState {
  const params = new URLSearchParams(window.location.search);
  const state = { ...base };
  const t = params.get('t');
  if (t !== null) {
    const v = Number.parseFloat(t);
    if (Number.isFinite(v)) state.timeHours = Math.min(24, Math.max(0, v));
  }
  const w = params.get('weather');
  if (w === 'rain' || w === 'clear') state.weather = w;
  const wind = params.get('wind');
  if (wind !== null) {
    const v = Number.parseFloat(wind);
    if (Number.isFinite(v)) state.wind = clamp01(v / 100);
  }
  const lights = params.get('lights');
  if (lights === '1' || lights === '0') state.lightsOn = lights === '1';
  return state;
}
