/** Per-frame values every animated object derives its look and motion from. */
export interface Frame {
  dt: number;
  elapsed: number;
  /** Eased wind strength, 0..1. The one wind value everything shares. */
  wind: number;
  /** Eased rain amount, 0..1. */
  rain: number;
  /** 0 = full daylight, 1 = deep night. */
  night: number;
  /** Eased house-light amount, 0..1. */
  lights: number;
  /** 1 normally, 0 when the user prefers reduced motion. */
  motion: number;
}

export interface Animated {
  update(frame: Frame): void;
}
