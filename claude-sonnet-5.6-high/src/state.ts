/**
 * The single source of truth for everything the user can change.
 *
 * These are *targets*. The render loop eases towards them (see `app.ts`), so any
 * control can be changed at any moment without queuing or competing animations.
 */
export type Weather = 'clear' | 'rain';

export interface WorldState {
  /** Hour of day in [0, 24). */
  time: number;
  weather: Weather;
  /** 0..1 */
  wind: number;
  lights: boolean;
}

export const DEFAULT_STATE: Readonly<WorldState> = Object.freeze({
  time: 16,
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
    const next = { ...this.state, ...patch };
    const changed = (Object.keys(next) as (keyof WorldState)[]).some((k) => next[k] !== this.state[k]);
    if (!changed) return;
    this.state = next;
    for (const listener of this.listeners) listener(this.state);
  }

  toggleLights(): void {
    this.set({ lights: !this.state.lights });
  }

  reset(): void {
    this.set({ ...DEFAULT_STATE });
  }

  /** Calls the listener immediately and on every later change. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }
}
