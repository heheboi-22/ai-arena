/** The user-facing state of the world. Everything on screen derives from this. */
export type Weather = 'clear' | 'rain';

export interface WorldState {
  /** Minutes since midnight, 0–1440. */
  minutes: number;
  weather: Weather;
  /** Wind strength, 0–1. */
  wind: number;
  lights: boolean;
}

export const DEFAULT_STATE: Readonly<WorldState> = Object.freeze({
  minutes: 16 * 60,
  weather: 'clear',
  wind: 0.3,
  lights: false,
});

type Listener = (state: Readonly<WorldState>) => void;

export class Store {
  private state: WorldState = { ...DEFAULT_STATE };
  private listeners = new Set<Listener>();

  get(): Readonly<WorldState> {
    return this.state;
  }

  set(patch: Partial<WorldState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }

  toggleLights(): void {
    this.set({ lights: !this.state.lights });
  }

  reset(): void {
    this.set({ ...DEFAULT_STATE });
  }

  /** Calls the listener immediately, then on every change. */
  subscribe(listener: Listener): void {
    this.listeners.add(listener);
    listener(this.state);
  }
}
