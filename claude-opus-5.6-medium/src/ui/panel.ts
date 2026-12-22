import type { Store, Weather, WorldState } from '../core/state';
import type { Insets } from '../interaction/cameraRig';

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing interface element #${id}`);
  return element as T;
};

export const formatTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const PHASES: [number, string][] = [
  [5, 'Night'], [7.5, 'Dawn'], [11.5, 'Morning'], [14, 'Midday'], [17.25, 'Afternoon'], [19.5, 'Sunset'], [21, 'Dusk'], [25, 'Night'],
];
const phaseOf = (minutes: number): string => PHASES.find(([end]) => minutes / 60 < end)![1];

const WINDS: [number, string][] = [[0.01, 'Still'], [0.25, 'Light air'], [0.5, 'Breeze'], [0.8, 'Windy'], [2, 'Gusty']];
const windName = (wind: number): string => WINDS.find(([end]) => wind < end)![1];

/** Binds the HTML controls to the store. The store is the only source of truth. */
export class Panel {
  private root = find<HTMLElement>('panel');
  private time = find<HTMLInputElement>('time');
  private wind = find<HTMLInputElement>('wind');
  private lights = find<HTMLButtonElement>('lights');
  private collapse = find<HTMLButtonElement>('collapse');
  private weather = [...this.root.querySelectorAll<HTMLInputElement>('input[name="weather"]')];

  constructor(store: Store, onReset: () => void) {
    this.time.addEventListener('input', () => store.set({ minutes: this.time.valueAsNumber }));
    this.wind.addEventListener('input', () => store.set({ wind: this.wind.valueAsNumber / 100 }));
    this.lights.addEventListener('click', () => store.toggleLights());
    for (const radio of this.weather) {
      radio.addEventListener('change', () => { if (radio.checked) store.set({ weather: radio.value as Weather }); });
    }
    find('reset').addEventListener('click', onReset);
    this.collapse.addEventListener('click', () => {
      const collapsed = this.root.classList.toggle('collapsed');
      this.collapse.setAttribute('aria-expanded', String(!collapsed));
      this.collapse.setAttribute('aria-label', collapsed ? 'Show controls' : 'Hide controls');
    });
    store.subscribe(this.render);
  }

  private render = (state: Readonly<WorldState>): void => {
    const { minutes, wind, weather, lights } = state;
    const percent = Math.round(wind * 100);
    this.time.value = String(minutes);
    this.wind.value = String(percent);
    this.wind.style.setProperty('--fill', `${percent}%`);
    this.time.setAttribute('aria-valuetext', `${formatTime(minutes)}, ${phaseOf(minutes)}`);
    this.wind.setAttribute('aria-valuetext', `${percent}%, ${windName(wind)}`);
    find('time-value').textContent = formatTime(minutes);
    find('time-phase').textContent = phaseOf(minutes);
    find('wind-value').textContent = `${percent}%`;
    find('wind-name').textContent = windName(wind);
    for (const radio of this.weather) radio.checked = radio.value === weather;
    this.lights.setAttribute('aria-checked', String(lights));
    document.documentElement.classList.toggle('night', minutes < 5.5 * 60 || minutes >= 19.5 * 60);
  };

  /** Space the panel takes from the scene, given the current layout. */
  insets(): Insets {
    const rect = this.root.getBoundingClientRect();
    const docked = getComputedStyle(this.root).getPropertyValue('--dock').trim();
    if (docked === 'bottom') return { left: 0, bottom: innerHeight - rect.top };
    return { left: this.root.classList.contains('collapsed') ? 0 : rect.right, bottom: 0 };
  }

  onResize(callback: () => void): void {
    new ResizeObserver(callback).observe(this.root);
  }
}
