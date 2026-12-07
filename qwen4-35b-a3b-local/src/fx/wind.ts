import { WIND_DIR } from '../scene/layout';
import { damp } from '../lib/mathx';

/**
 * One shared wind state. The windmill, trees, grass, clouds, smoke and rain all read
 * from this, so moving a single slider moves the whole world consistently.
 */
export class WindField {
  /** Smoothed strength, 0..1. */
  strength: number;
  /** Slow multiplier around 1 that gives the wind a gusty rhythm. */
  gust = 1;
  /** Phase clock for sway; runs faster when the wind is stronger. */
  phase = 0;
  readonly direction = WIND_DIR.clone();

  private clock = 0;

  constructor(initial: number) {
    this.strength = initial;
  }

  update(dt: number, target: number): void {
    this.strength = damp(this.strength, target, 2.2, dt);
    this.clock += dt;
    this.gust = 1 + 0.15 * Math.sin(this.clock * 0.57 + 0.4) * Math.sin(this.clock * 1.31);
    this.phase += dt * (0.7 + this.strength * 1.6);
  }

  /** Effective strength including the gust rhythm. */
  get effective(): number {
    return this.strength * this.gust;
  }
}