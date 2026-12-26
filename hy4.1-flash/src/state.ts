export type WeatherMode = 'clear' | 'rain';

export interface WorldState {
  /** Target time of day in hours [0, 24). */
  time: number;
  weather: WeatherMode;
  /** Target wind strength [0, 1]. */
  wind: number;
  lights: boolean;
}

/** Smoothed values consumed by the renderer each frame. */
export interface RenderState {
  time: number;
  rain: number;
  wind: number;
  lights: number;
}

export const DEFAULTS: Readonly<WorldState> = Object.freeze({
  time: 16,
  weather: 'clear',
  wind: 0.3,
  lights: false,
});

type Listener = (state: WorldState, changed: keyof WorldState | 'reset') => void;

export class WorldStore {
  private state: WorldState = { ...DEFAULTS };
  private listeners = new Set<Listener>();

  get(): Readonly<WorldState> {
    return this.state;
  }

  set<K extends keyof WorldState>(key: K, value: WorldState[K]): void {
    if (this.state[key] === value) return;
    this.state = { ...this.state, [key]: value };
    for (const listener of this.listeners) listener(this.state, key);
  }

  reset(): void {
    this.state = { ...DEFAULTS };
    for (const listener of this.listeners) listener(this.state, 'reset');
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
