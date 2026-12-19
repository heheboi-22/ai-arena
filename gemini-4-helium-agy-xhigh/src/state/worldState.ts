export type WeatherMode = 'clear' | 'rain';

export interface WorldTargetState {
  timeHours: number;
  weather: WeatherMode;
  wind: number;
  houseLights: boolean;
}

export interface WorldVisualState {
  timeHours: number;
  rainIntensity: number;
  wind: number;
  houseLightIntensity: number;
  sunElevation: number;
  nightFactor: number;
  sunsetFactor: number;
  dayFactor: number;
  windDirX: number;
  windDirZ: number;
  reducedMotion: boolean;
}

export const DEFAULT_WORLD_STATE: WorldTargetState = {
  timeHours: 16,
  weather: 'clear',
  wind: 0.3,
  houseLights: false,
};

// Shared breeze vector so windmill blades, tree lean, clouds, rain slant, and smoke agree.
const WIND_DIR_RAW_X = 0.82;
const WIND_DIR_RAW_Z = 0.57;
const WIND_DIR_LEN = Math.hypot(WIND_DIR_RAW_X, WIND_DIR_RAW_Z);
export const WIND_DIR_X = WIND_DIR_RAW_X / WIND_DIR_LEN;
export const WIND_DIR_Z = WIND_DIR_RAW_Z / WIND_DIR_LEN;

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function formatTimeHours(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24;
  const totalMinutes = Math.round(wrapped * 60) % 1440;
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function describeTimePhase(hours: number): string {
  const h = ((hours % 24) + 24) % 24;
  if (h < 5 || h >= 21.5) return 'Night';
  if (h < 7.2) return 'Dawn';
  if (h < 11.2) return 'Morning';
  if (h < 15.2) return 'Midday';
  if (h < 17.5) return 'Afternoon';
  if (h < 19.6) return 'Sunset';
  return 'Twilight';
}

export function computeSunElevation(hours: number): number {
  // Sunrise near 06:30, noon at 12:30, golden sunset right around 18:30.
  const angle = ((hours - 6.5) / 24) * Math.PI * 2;
  return Math.sin(angle);
}

export class WorldStateController {
  readonly target: WorldTargetState = { ...DEFAULT_WORLD_STATE };
  readonly visual: WorldVisualState;
  private listeners = new Set<(state: WorldTargetState) => void>();

  constructor(reducedMotion: boolean) {
    const sunElev = computeSunElevation(DEFAULT_WORLD_STATE.timeHours);
    this.visual = {
      timeHours: DEFAULT_WORLD_STATE.timeHours,
      rainIntensity: 0,
      wind: DEFAULT_WORLD_STATE.wind,
      houseLightIntensity: 0,
      sunElevation: sunElev,
      nightFactor: clamp01(1 - smoothstep(-0.22, 0.14, sunElev)),
      sunsetFactor: 0,
      dayFactor: smoothstep(-0.08, 0.35, sunElev),
      windDirX: WIND_DIR_X,
      windDirZ: WIND_DIR_Z,
      reducedMotion,
    };
    this.syncDerivedFactors();
  }

  subscribe(listener: (state: WorldTargetState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot: WorldTargetState = { ...this.target };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  setTimeHours(hours: number): void {
    const clamped = Math.max(0, Math.min(24, hours));
    if (Math.abs(clamped - this.target.timeHours) < 0.0001) return;
    this.target.timeHours = clamped;
    this.emit();
  }

  setWeather(weather: WeatherMode): void {
    if (this.target.weather === weather) return;
    this.target.weather = weather;
    this.emit();
  }

  setWind(wind: number): void {
    const clamped = clamp01(wind);
    if (Math.abs(clamped - this.target.wind) < 0.0001) return;
    this.target.wind = clamped;
    this.emit();
  }

  setHouseLights(on: boolean): void {
    if (this.target.houseLights === on) return;
    this.target.houseLights = on;
    this.emit();
  }

  toggleHouseLights(): boolean {
    this.setHouseLights(!this.target.houseLights);
    return this.target.houseLights;
  }

  setReducedMotion(reduced: boolean): void {
    this.visual.reducedMotion = reduced;
  }

  reset(): void {
    this.target.timeHours = DEFAULT_WORLD_STATE.timeHours;
    this.target.weather = DEFAULT_WORLD_STATE.weather;
    this.target.wind = DEFAULT_WORLD_STATE.wind;
    this.target.houseLights = DEFAULT_WORLD_STATE.houseLights;
    this.emit();
  }

  update(dt: number): void {
    const rateScale = this.visual.reducedMotion ? 1.8 : 1.0;
    this.visual.timeHours = damp(this.visual.timeHours, this.target.timeHours, 7.5 * rateScale, dt);
    this.visual.rainIntensity = damp(
      this.visual.rainIntensity,
      this.target.weather === 'rain' ? 1 : 0,
      2.6 * rateScale,
      dt,
    );
    this.visual.wind = damp(this.visual.wind, this.target.wind, 4.5 * rateScale, dt);
    this.visual.houseLightIntensity = damp(
      this.visual.houseLightIntensity,
      this.target.houseLights ? 1 : 0,
      6.0 * rateScale,
      dt,
    );
    this.syncDerivedFactors();
  }

  private syncDerivedFactors(): void {
    const sunElev = computeSunElevation(this.visual.timeHours);
    this.visual.sunElevation = sunElev;
    this.visual.dayFactor = smoothstep(-0.14, 0.34, sunElev);
    this.visual.nightFactor = clamp01(1 - smoothstep(-0.34, 0.08, sunElev));
    // Peaks smoothly near horizon crossings so 18:30 and 06:30 show warm golden-apricot light.
    this.visual.sunsetFactor = clamp01(1 - Math.abs(sunElev - 0.06) / 0.3);
  }
}
