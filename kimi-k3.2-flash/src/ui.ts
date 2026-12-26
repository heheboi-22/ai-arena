import { formatTime, phaseLabel, windLabel } from './palette';
import { Store, WeatherKind } from './state';

const SUN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
const MOON_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`;

function requireEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing UI element #${id}`);
  return el as T;
}

export function createUI(
  store: Store,
  onResetView: () => void,
  onBottomInsetChange?: (bottomInsetPx: number) => void,
) {
  const panel = requireEl<HTMLElement>('control-panel');
  const collapseBtn = requireEl<HTMLButtonElement>('collapse-btn');
  const timeSlider = requireEl<HTMLInputElement>('time-slider');
  const timeOutput = requireEl<HTMLOutputElement>('time-output');
  const phaseLabelEl = requireEl<HTMLElement>('phase-label');
  const timeIcon = requireEl<HTMLElement>('time-icon');
  const windSlider = requireEl<HTMLInputElement>('wind-slider');
  const windOutput = requireEl<HTMLOutputElement>('wind-output');
  const lightsToggle = requireEl<HTMLButtonElement>('lights-toggle');
  const quickLights = requireEl<HTMLButtonElement>('quick-lights');
  const resetBtn = requireEl<HTMLButtonElement>('reset-btn');
  const captionText = requireEl<HTMLElement>('caption-text');
  const captionDot = requireEl<HTMLElement>('caption-dot');
  const segments = Array.from(document.querySelectorAll<HTMLButtonElement>('.segment[data-weather]'));

  let lastTimeText = '';
  let lastWindText = '';
  let lastCaption = '';
  let lastIconIsMoon = false;

  // Collapse on small screens initially so the island gets the stage.
  const reportInset = (collapsed: boolean) => {
    if (!onBottomInsetChange) return;
    onBottomInsetChange(collapsed || window.innerWidth > 680 ? 0 : panel.offsetHeight);
  };
  const setCollapsed = (collapsed: boolean) => {
    panel.classList.toggle('collapsed', collapsed);
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute('aria-label', collapsed ? 'Expand controls' : 'Collapse controls');
    collapseBtn.title = collapsed ? 'Expand controls' : 'Collapse controls';
    reportInset(collapsed);
  };
  setCollapsed(window.innerWidth <= 680);

  collapseBtn.addEventListener('click', () => {
    setCollapsed(!panel.classList.contains('collapsed'));
  });

  window.addEventListener('resize', () => {
    reportInset(panel.classList.contains('collapsed'));
  });

  timeSlider.addEventListener('input', () => {
    store.set({ time: Number(timeSlider.value) });
  });

  windSlider.addEventListener('input', () => {
    store.set({ wind: Number(windSlider.value) / 100 });
  });

  for (const btn of segments) {
    btn.addEventListener('click', () => {
      const w = btn.dataset.weather as WeatherKind;
      store.set({ weather: w });
    });
  }

  // Arrow-key navigation between segmented weather buttons.
  const segmentedGroup = segments[0]?.parentElement;
  segmentedGroup?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const idx = segments.indexOf(document.activeElement as HTMLButtonElement);
    if (idx === -1) return;
    e.preventDefault();
    const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + segments.length) % segments.length;
    segments[next].focus();
    segments[next].click();
  });

  const toggleLights = () => store.toggleLights();
  lightsToggle.addEventListener('click', toggleLights);
  quickLights.addEventListener('click', toggleLights);

  resetBtn.addEventListener('click', () => {
    store.reset();
    onResetView();
  });

  const syncFromState = (state = store.get()) => {
    // Time
    const timeText = formatTime(state.time);
    if (timeText !== lastTimeText) {
      lastTimeText = timeText;
      timeOutput.textContent = timeText;
      timeOutput.value = timeText;
    }
    phaseLabelEl.textContent = phaseLabel(state.time);
    const tVal = String(Math.round(state.time * 20) / 20);
    if (document.activeElement !== timeSlider || timeSlider.value !== tVal) {
      timeSlider.value = tVal;
    }
    const isMoon = state.time < 5.6 || state.time >= 19.6;
    if (isMoon !== lastIconIsMoon) {
      lastIconIsMoon = isMoon;
      timeIcon.innerHTML = isMoon ? MOON_ICON : SUN_ICON;
      timeIcon.style.color = isMoon ? '#5b74b8' : '';
    }

    // Weather
    for (const btn of segments) {
      const active = btn.dataset.weather === state.weather;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    // Wind
    const pct = Math.round(state.wind * 100);
    const windText = `${pct}% · ${windLabel(pct)}`;
    if (windText !== lastWindText) {
      lastWindText = windText;
      windOutput.textContent = windText;
      windOutput.value = windText;
    }
    windSlider.value = String(pct);

    // House lights (UI switch + quick button mirror 3D house clicks via store).
    lightsToggle.setAttribute('aria-checked', String(state.lights));
    quickLights.setAttribute('aria-pressed', String(state.lights));
    lightsToggle.setAttribute('aria-label', state.lights ? 'House lights (on)' : 'House lights (off)');

    // Caption pill
    const weatherText = state.weather === 'rain' ? 'Rain showers' : state.time < 6 || state.time > 20 ? 'Clear night' : 'Clear skies';
    const cap = state.lights
      ? `${timeText} · ${weatherText} · Lights on`
      : `${timeText} · ${weatherText}`;
    if (cap !== lastCaption) {
      lastCaption = cap;
      captionText.textContent = cap;
    }
    captionDot.style.background = state.weather === 'rain' ? '#6fa3c8' : state.lights ? '#e59b3c' : '#f0b24c';
  };

  store.subscribe((state) => syncFromState(state));
  syncFromState();

  return {
    syncFromState,
    setCollapsed,
  };
}
