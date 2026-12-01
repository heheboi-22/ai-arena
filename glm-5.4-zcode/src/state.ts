import { clamp, damp, hourDelta, wrap24 } from './util/math';

export type Weather = 'clear' | 'rain';

/** The world always starts (and resets) from these values. */
export const DEFAULTS = {
  time: 16,
  weather: 'clear',
  wind: 0.3,
  lights: false,
} as const;

export interface StateTargets {
  time: number;
  weather: Weather;
  /** 0..1 */
  wind: number;
  lights: boolean;
}

export type StateEvent = 'change' | 'reset';
type Listener = (event: StateEvent) => void;

/**
 * Single source of truth for the world.
 *
 * `target` holds what the user asked for. The eased fields (`time`, `rain`,
 * `wind`, `lights`) approach those targets every frame, and every scene system
 * reads only the eased values. Because there are no queued tweens, rapid input
 * simply retargets the approach: transitions stay smooth and interruptible.
 */
export class WorldState {
  readonly target: StateTargets = { ...DEFAULTS };

  // eased values that drive the scene
  time: number = DEFAULTS.time;
  /** 0 = clear, 1 = raining */
  rain = 0;
  wind: number = DEFAULTS.wind;
  /** 0 = lights off, 1 = fully lit */
  lights = 0;

  private listeners = new Set<Listener>();

  get rainTarget(): number {
    return this.target.weather === 'rain' ? 1 : 0;
  }

  setTime(hours: number): void {
    this.target.time = wrap24(hours);
    this.emit('change');
  }

  setWeather(weather: Weather): void {
    if (this.target.weather === weather) return;
    this.target.weather = weather;
    this.emit('change');
  }

  /** `strength` is clamped to 0..1. */
  setWind(strength: number): void {
    this.target.wind = clamp(strength, 0, 1);
    this.emit('change');
  }

  setLights(on: boolean): void {
    if (this.target.lights === on) return;
    this.target.lights = on;
    this.emit('change');
  }

  toggleLights(): void {
    this.setLights(!this.target.lights);
  }

  /** Restore every default. Listeners get one 'reset' event instead of many 'change' events. */
  reset(): void {
    this.target.time = DEFAULTS.time;
    this.target.weather = DEFAULTS.weather;
    this.target.wind = DEFAULTS.wind;
    this.target.lights = DEFAULTS.lights;
    this.emit('reset');
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Advance the eased values toward their targets. Call once per frame. */
  tick(dt: number): void {
    // Time takes the short way round the clock so 23:50 -> 00:10 is twenty minutes, not a day.
    const remaining = hourDelta(this.time, this.target.time);
    this.time = wrap24(this.time + remaining * (1 - Math.exp(-9 * dt)));
    if (Math.abs(hourDelta(this.time, this.target.time)) < 0.002) this.time = this.target.time;

    // Rain fades at a constant rate (~1.4 s clear -> pouring) so the particles, cloud tint and light all move together.
    this.rain = moveToward(this.rain, this.rainTarget, dt / 1.4);
    this.wind = damp(this.wind, this.target.wind, 5, dt);
    this.lights = damp(this.lights, this.target.lights ? 1 : 0, 6, dt);
    if (Math.abs(this.wind - this.target.wind) < 0.0005) this.wind = this.target.wind;
    if (Math.abs(this.lights - (this.target.lights ? 1 : 0)) < 0.0005) this.lights = this.target.lights ? 1 : 0;
  }

  private emit(event: StateEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}

function moveToward(current: number, target: number, step: number): number {
  if (current < target) return Math.min(target, current + step);
  return Math.max(target, current - step);
}
