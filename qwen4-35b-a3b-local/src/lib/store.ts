import { clamp, wrap } from './mathx';

export type Weather = 'clear' | 'rain';

/** Everything the user can change. The single source of truth for the whole app. */
export interface WorldState {
  /** Hour of day, 0..24. */
  time: number;
  weather: Weather;
  /** Wind strength, 0..1. */
  wind: number;
  lights: boolean;
}

export const DEFAULT_STATE: Readonly<WorldState> = Object.freeze({
  time: 16,
  weather: 'clear' as Weather,
  wind: 0.3,
  lights: false,
});

type Listener = (next: Readonly<WorldState>, prev: Readonly<WorldState>) => void;

export class Store {
  private state: WorldState = { ...DEFAULT_STATE };
  private listeners = new Set<Listener>();

  get(): Readonly<WorldState> {
    return this.state;
  }

  set(patch: Partial<WorldState>): void {
    const prev = this.state;
    const next: WorldState = { ...prev, ...patch };
    // The slider can rest on 24:00; keep it (same moment as 00:00) so the thumb stays put.
    next.time = next.time === 24 ? 24 : wrap(next.time, 24);
    next.wind = clamp(next.wind, 0, 1);
    if (
      next.time === prev.time &&
      next.weather === prev.weather &&
      next.wind === prev.wind &&
      next.lights === prev.lights
    ) {
      return;
    }
    this.state = next;
    for (const fn of this.listeners) fn(next, prev);
  }

  reset(): void {
    this.set({ ...DEFAULT_STATE });
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}