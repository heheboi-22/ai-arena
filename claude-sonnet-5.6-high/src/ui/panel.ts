/** Binds the control panel to the store. The DOM only ever mirrors the state. */
import { describeHour, formatHour } from '../environment/daylight';
import type { Store, Weather } from '../state';

const get = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element #${id}`);
  return element as T;
};

const describeWind = (percent: number): string =>
  percent === 0 ? 'Calm' : percent < 20 ? 'Light air' : percent < 45 ? 'Breeze' : percent < 75 ? 'Windy' : 'Blustery';

export function createPanel(store: Store, onReset: () => void) {
  const panel = get('panel');
  const time = get<HTMLInputElement>('time');
  const timeValue = get('time-value');
  const timePhase = get('time-phase');
  const wind = get<HTMLInputElement>('wind');
  const windValue = get('wind-value');
  const windWord = get('wind-word');
  const lights = get<HTMLButtonElement>('lights');
  const lightsWord = get('lights-word');
  const reset = get<HTMLButtonElement>('reset');
  const collapse = get<HTMLButtonElement>('collapse');
  const weather = [...panel.querySelectorAll<HTMLInputElement>('input[name="weather"]')];
  const announcer = get('announcer');

  time.addEventListener('input', () => store.set({ time: Number(time.value) % 24 }));
  wind.addEventListener('input', () => store.set({ wind: Number(wind.value) / 100 }));
  for (const radio of weather) {
    radio.addEventListener('change', () => {
      if (radio.checked) store.set({ weather: radio.value as Weather });
    });
  }
  lights.addEventListener('click', () => store.toggleLights());
  reset.addEventListener('click', () => {
    store.reset();
    onReset();
    announcer.textContent = 'World reset.';
  });
  collapse.addEventListener('click', () => {
    const collapsed = panel.classList.toggle('is-collapsed');
    collapse.setAttribute('aria-expanded', String(!collapsed));
    collapse.setAttribute('aria-label', collapsed ? 'Show controls' : 'Hide controls');
  });

  let lightsBefore = store.get().lights;
  store.subscribe((state) => {
    // A slider resting at 24:00 already means 00:00; don't snap it back to the start.
    if (Number(time.value) % 24 !== state.time) time.value = String(state.time);
    const clock = formatHour(state.time);
    const phase = describeHour(state.time);
    timeValue.textContent = clock;
    timePhase.textContent = phase;
    time.setAttribute('aria-valuetext', `${clock}, ${phase}`);

    const percent = Math.round(state.wind * 100);
    if (Math.round(Number(wind.value)) !== percent) wind.value = String(percent);
    windValue.textContent = `${percent}%`;
    windWord.textContent = describeWind(percent);
    wind.setAttribute('aria-valuetext', `${percent} percent, ${describeWind(percent)}`);
    wind.style.setProperty('--fill', `${percent}%`);

    for (const radio of weather) radio.checked = radio.value === state.weather;

    lights.setAttribute('aria-checked', String(state.lights));
    lightsWord.textContent = state.lights ? 'On' : 'Off';
    if (state.lights !== lightsBefore) announcer.textContent = `House lights ${state.lights ? 'on' : 'off'}.`;
    lightsBefore = state.lights;
  });

  return { element: panel };
}
