import { Vector3 } from 'three';
import type { WorldState } from './state';
import { damp } from './math';

/** Unit vector the wind blows towards. */
export const WIND_DIRECTION = new Vector3(0.95, 0, 0.31).normalize();

/**
 * The eased, "physical" counterpart of WorldState.
 *
 * Every value chases its target with exponential damping, so there are no
 * tweens to cancel: changing a control mid-transition only moves the target.
 */
export class Climate {
  /** Hour of day, 0–24 (wraps). */
  hour: number;
  /** 0 = clear, 1 = raining. */
  rain: number;
  /** 0–1, shared by the windmill, trees, clouds, rain, smoke and water. */
  wind: number;
  /** 0 = off, 1 = on. */
  lights: number;
  /** Seconds of animated time. */
  time = 0;
  /** Accumulated sway phase; advances faster in strong wind. */
  gustPhase = 0;
  dt = 0;
  reducedMotion = false;

  constructor(state: Readonly<WorldState>) {
    this.hour = (state.minutes / 60) % 24;
    this.rain = state.weather === 'rain' ? 1 : 0;
    this.wind = state.wind;
    this.lights = state.lights ? 1 : 0;
  }

  /** Scale for decorative, continuous motion. */
  get motion(): number {
    return this.reducedMotion ? 0.3 : 1;
  }

  update(dt: number, target: Readonly<WorldState>): void {
    this.dt = dt;
    this.time += dt;

    // Travel around the clock by the shorter way, so 23:50 → 00:10 is a small step.
    const goal = target.minutes / 60;
    let delta = (((goal - this.hour) % 24) + 24) % 24;
    if (delta > 12) delta -= 24;
    this.hour = (this.hour + damp(0, delta, 4.5, dt) + 24) % 24;

    this.rain = damp(this.rain, target.weather === 'rain' ? 1 : 0, 1.7, dt);
    this.wind = damp(this.wind, target.wind, 2.2, dt);
    this.lights = damp(this.lights, target.lights ? 1 : 0, 9, dt);
    this.gustPhase += dt * (0.9 + this.wind * 2.6) * this.motion;
  }
}
