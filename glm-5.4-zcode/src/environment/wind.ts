import { Vector3 } from 'three';

/**
 * The one wind state every moving thing reads: windmill, trees, clouds, smoke
 * and rain. `strength` already includes gusting and is exactly zero when the
 * slider is at zero, so wind-driven motion stops with it.
 */
export class WindField {
  /** Direction the air moves toward, in the ground plane (y is always 0). */
  readonly direction = new Vector3(-0.94, 0, -0.34).normalize();
  /** Gust-averaged strength in 0..1. */
  strength = 0;
  /** Phase that only advances while the wind blows, so sway oscillators stop with the wind. */
  phase = 0;

  private elapsed = 0;

  update(dt: number, target: number, reducedMotion: boolean): void {
    this.elapsed += dt;
    // Two slow sines layered: a long swell with a shorter flutter on top, in 0..1.
    const gust = reducedMotion
      ? 0.5
      : 0.5 + 0.5 * (0.65 * Math.sin(this.elapsed * 0.8) + 0.35 * Math.sin(this.elapsed * 2.1 + 1.9));
    this.strength = target * (0.7 + 0.3 * gust);
    this.phase += dt * this.strength * 1.6;
  }
}
