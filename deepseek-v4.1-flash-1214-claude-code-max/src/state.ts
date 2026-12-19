export type Weather = 'clear' | 'rain';

export interface AppState {
  /** Time of day in hours, 0…24. */
  hour: number;
  weather: Weather;
  /** Wind strength, 0…1. */
  wind: number;
  houseLights: boolean;
}

export const DEFAULT_STATE: Readonly<AppState> = Object.freeze({
  hour: 16,
  weather: 'clear',
  wind: 0.3,
  houseLights: false,
});

export const TIME_MIN = 0;
export const TIME_MAX = 24;
export const TIME_STEP = 0.25;
export const WIND_MIN = 0;
export const WIND_MAX = 100;
export const WIND_STEP = 1;

export type StateListener = (state: Readonly<AppState>, previous: Readonly<AppState>) => void;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function sanitize(state: AppState): AppState {
  const hour = clamp(Number.isFinite(state.hour) ? state.hour : DEFAULT_STATE.hour, TIME_MIN, TIME_MAX);
  const roundedHour = Math.round(hour / TIME_STEP) * TIME_STEP;
  const weather: Weather = state.weather === 'rain' ? 'rain' : 'clear';
  const windRaw = Number.isFinite(state.wind) ? state.wind : DEFAULT_STATE.wind;
  const windPct = clamp(Math.round(windRaw * 100), WIND_MIN, WIND_MAX);
  const wind = windPct / 100;
  return { hour: roundedHour, weather, wind, houseLights: Boolean(state.houseLights) };
}

/**
 * Single source of truth for the environment. UI, 3D picking and reset all
 * mutate the same store, and the scene derives every effect from it.
 */
export class Store {
  private state: AppState = { ...DEFAULT_STATE };
  private readonly listeners = new Set<StateListener>();

  get(): Readonly<AppState> {
    return this.state;
  }

  set(patch: Partial<AppState>): void {
    const previous = this.state;
    const next = sanitize({ ...previous, ...patch });
    if (
      next.hour === previous.hour &&
      next.weather === previous.weather &&
      next.wind === previous.wind &&
      next.houseLights === previous.houseLights
    ) {
      return;
    }
    this.state = next;
    this.emit(next, previous);
  }

  toggleLights(): void {
    this.set({ houseLights: !this.state.houseLights });
  }

  reset(): void {
    const previous = this.state;
    this.state = { ...DEFAULT_STATE };
    this.emit(this.state, previous);
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(state: AppState, previous: AppState): void {
    for (const listener of this.listeners) listener(state, previous);
  }
}

export type TimePhase = 'night' | 'predawn' | 'dawn' | 'morning' | 'noon' | 'afternoon' | 'golden' | 'sunset' | 'dusk';

/** A short human label for the current time, used by the UI and aria value text. */
export function describeTime(hour: number): { phase: TimePhase; label: string } {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 4.75 && h < 6) return { phase: 'predawn', label: 'First light' };
  if (h >= 6 && h < 7.5) return { phase: 'dawn', label: 'Dawn' };
  if (h >= 7.5 && h < 11) return { phase: 'morning', label: 'Morning' };
  if (h >= 11 && h < 14) return { phase: 'noon', label: 'Midday' };
  if (h >= 14 && h < 15.5) return { phase: 'afternoon', label: 'Afternoon' };
  if (h >= 15.5 && h < 17.25) return { phase: 'golden', label: 'Golden hour' };
  if (h >= 17.25 && h < 18.6) return { phase: 'sunset', label: 'Sunset' };
  if (h >= 18.6 && h < 20.2) return { phase: 'dusk', label: 'Dusk' };
  return { phase: 'night', label: 'Night' };
}

export function formatTime(hour: number): string {
  const totalMinutes = Math.round(hour * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
