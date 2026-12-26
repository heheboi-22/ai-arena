import { describeTime, describeWind } from './palette';
import type { WorldStore } from './state';
import { formatTime, wrapHours } from './util/math';

export function setupUI(store: WorldStore, onReset: () => void): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const panel = $('panel');
  const collapseBtn = $<HTMLButtonElement>('collapse-btn');
  const timeRange = $<HTMLInputElement>('time-range');
  const timeValue = $<HTMLOutputElement>('time-value');
  const timeDesc = $('time-desc');
  const timeBadge = $('time-badge');
  const weatherClear = $<HTMLButtonElement>('weather-clear');
  const weatherRain = $<HTMLButtonElement>('weather-rain');
  const weatherDesc = $('weather-desc');
  const windRange = $<HTMLInputElement>('wind-range');
  const windValue = $<HTMLOutputElement>('wind-value');
  const windDesc = $('wind-desc');
  const lightsToggle = $<HTMLButtonElement>('lights-toggle');
  const lightsText = $('lights-text');
  const resetBtn = $<HTMLButtonElement>('reset-btn');

  const isCompact = () => window.matchMedia('(max-width: 720px)').matches;
  let userToggledPanel = false;
  const setCollapsed = (collapsed: boolean) => {
    panel.dataset.collapsed = String(collapsed);
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute('aria-label', collapsed ? 'Expand controls' : 'Collapse controls');
  };
  setCollapsed(isCompact());
  window.addEventListener('resize', () => {
    if (!userToggledPanel) setCollapsed(isCompact());
  });
  collapseBtn.addEventListener('click', () => {
    userToggledPanel = true;
    setCollapsed(panel.dataset.collapsed !== 'true');
  });

  const sync = () => {
    const s = store.get();
    const hour = wrapHours(s.time);

    timeRange.value = String(hour);
    timeRange.style.setProperty('--pct', `${(hour / 24) * 100}%`);
    timeValue.value = formatTime(hour);
    timeValue.textContent = formatTime(hour);
    timeDesc.textContent = describeTime(hour);
    timeBadge.classList.toggle('night', hour < 6 || hour > 19.5);

    const raining = s.weather === 'rain';
    weatherClear.classList.toggle('active', !raining);
    weatherRain.classList.toggle('active', raining);
    weatherClear.setAttribute('aria-pressed', String(!raining));
    weatherRain.setAttribute('aria-pressed', String(raining));
    weatherDesc.textContent = raining ? 'Soft rainfall' : 'Clear skies';

    const windPct = Math.round(s.wind * 100);
    windRange.value = String(windPct);
    windRange.style.setProperty('--pct', `${windPct}%`);
    windValue.value = `${windPct}%`;
    windValue.textContent = `${windPct}%`;
    windDesc.textContent = describeWind(s.wind);

    lightsToggle.setAttribute('aria-checked', String(s.lights));
    lightsText.textContent = s.lights ? 'On' : 'Off';
  };

  timeRange.addEventListener('input', () => store.set('time', Number(timeRange.value)));
  windRange.addEventListener('input', () => store.set('wind', Number(windRange.value) / 100));
  weatherClear.addEventListener('click', () => store.set('weather', 'clear'));
  weatherRain.addEventListener('click', () => store.set('weather', 'rain'));
  lightsToggle.addEventListener('click', () => store.set('lights', !store.get().lights));
  resetBtn.addEventListener('click', () => {
    store.reset();
    onReset();
  });

  store.subscribe(sync);
  sync();
}
