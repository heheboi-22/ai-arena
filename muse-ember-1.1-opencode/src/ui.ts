import { AppState, clamp01, formatTime, phaseName } from './state';

/**
 * DOM controls for Pocket World. The UI reads and writes the shared
 * AppState and always re-renders from it (sync), so the 3D house click,
 * the panel switch and Reset can never drift out of agreement.
 */

export interface UIActions {
  onReset: () => void;
  onToggleLights: () => void;
}

export interface UIRefs {
  sync: () => void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing element #' + id);
  return node as T;
}

export function createUI(state: AppState, actions: UIActions): UIRefs {
  const timeSlider = el<HTMLInputElement>('time-slider');
  const timeOutput = el<HTMLOutputElement>('time-output');
  const phaseOutput = el<HTMLSpanElement>('phase-output');
  const windSlider = el<HTMLInputElement>('wind-slider');
  const windOutput = el<HTMLOutputElement>('wind-output');
  const weatherClear = el<HTMLButtonElement>('weather-clear');
  const weatherRain = el<HTMLButtonElement>('weather-rain');
  const lightsSwitch = el<HTMLButtonElement>('lights-switch');
  const resetBtn = el<HTMLButtonElement>('reset-btn');
  const panel = el<HTMLElement>('panel');
  const collapseBtn = el<HTMLButtonElement>('collapse-btn');

  panel.dataset.collapsed = 'false';

  function sync(): void {
    timeSlider.value = String(state.timeHours);
    timeOutput.textContent = formatTime(state.timeHours);
    phaseOutput.textContent = phaseName(state.timeHours);
    windSlider.value = String(Math.round(state.wind * 100));
    windOutput.value = Math.round(state.wind * 100) + '%';
    windOutput.textContent = Math.round(state.wind * 100) + '%';
    weatherClear.setAttribute('aria-pressed', String(state.weather === 'clear'));
    weatherRain.setAttribute('aria-pressed', String(state.weather === 'rain'));
    lightsSwitch.setAttribute('aria-checked', String(state.lightsOn));
  }

  timeSlider.addEventListener('input', () => {
    const v = Number.parseFloat(timeSlider.value);
    if (Number.isFinite(v)) {
      state.timeHours = Math.min(24, Math.max(0, v));
      sync();
    }
  });
  windSlider.addEventListener('input', () => {
    const v = Number.parseFloat(windSlider.value);
    if (Number.isFinite(v)) {
      state.wind = clamp01(v / 100);
      sync();
    }
  });
  weatherClear.addEventListener('click', () => {
    state.weather = 'clear';
    sync();
  });
  weatherRain.addEventListener('click', () => {
    state.weather = 'rain';
    sync();
  });
  lightsSwitch.addEventListener('click', () => {
    actions.onToggleLights();
  });
  resetBtn.addEventListener('click', () => {
    actions.onReset();
  });
  collapseBtn.addEventListener('click', () => {
    const collapsed = panel.dataset.collapsed !== 'true';
    panel.dataset.collapsed = String(collapsed);
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute('aria-label', collapsed ? 'Expand controls' : 'Collapse controls');
  });

  sync();
  return { sync };
}
