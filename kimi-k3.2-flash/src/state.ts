export type WeatherKind = 'clear' | 'rain';

export interface AppState {
  /** Hours in [0, 24). Default 16. */
  time: number;
  weather: WeatherKind;
  /** Wind strength normalized to [0, 1]. Default 0.3. */
  wind: number;
  /** House lights on/off. Default false. */
  lights: boolean;
}

export type ChangeKey = keyof AppState | 'reset';

export type StateListener = (state: AppState, changed: ChangeKey) => void;

export const DEFAULT_STATE: Readonly<AppState> = Object.freeze({
  time: 16,
  weather: 'clear',
  wind: 0.3,
  lights: false,
});

export function normalizeTime(hours: number): number {
  return ((hours % 24) + 24) % 24;
}

export function createStore() {
  let state: AppState = { ...DEFAULT_STATE };
  const listeners = new Set<StateListener>();

  const emit = (changed: ChangeKey) => {
    for (const listener of listeners) listener({ ...state }, changed);
  };

  return {
    get(): AppState {
      return { ...state };
    },
    set(patch: Partial<AppState>) {
      let changedKey: ChangeKey | null = null;
      const next = { ...state };
      if (patch.time !== undefined) {
        const t = normalizeTime(patch.time);
        if (t !== next.time) {
          next.time = t;
          changedKey = 'time';
        }
      }
      if (patch.weather !== undefined && patch.weather !== next.weather) {
        next.weather = patch.weather;
        changedKey = 'weather';
      }
      if (patch.wind !== undefined) {
        const w = Math.min(1, Math.max(0, patch.wind));
        if (w !== next.wind) {
          next.wind = w;
          changedKey = 'wind';
        }
      }
      if (patch.lights !== undefined && patch.lights !== next.lights) {
        next.lights = patch.lights;
        changedKey = 'lights';
      }
      if (changedKey) {
        state = next;
        emit(changedKey);
      }
    },
    toggleLights() {
      this.set({ lights: !state.lights });
    },
    reset() {
      state = { ...DEFAULT_STATE };
      emit('reset');
    },
    subscribe(listener: StateListener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
