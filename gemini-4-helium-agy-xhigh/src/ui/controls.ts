import {
  describeTimePhase,
  formatTimeHours,
  type WorldStateController,
  type WorldTargetState,
} from '../state/worldState';

export interface ControlsUI {
  dispose: () => void;
}

const SUN_ICON = `<svg class="icon" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
  <circle cx="9" cy="9" r="3.4"/>
  <path d="M9 1.8v2M9 14.2v2M1.8 9h2M14.2 9h2M3.9 3.9l1.4 1.4M12.7 12.7l1.4 1.4M14.1 3.9l-1.4 1.4M5.3 12.7l-1.4 1.4"/>
</svg>`;

const RAIN_ICON = `<svg class="icon" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4.8 11.2h8.1a2.6 2.6 0 0 0 .3-5.2 3.8 3.8 0 0 0-7.2-1 2.7 2.7 0 0 0-1.2 6.2Z"/>
  <path d="M6.4 13.4l-.8 2M9.6 13.4l-.8 2M12.8 13.4l-.8 2"/>
</svg>`;

const RESET_ICON = `<svg class="icon" viewBox="0 0 18 18" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3.2 8.8a5.8 5.8 0 1 0 1.7-4.1L2.8 6.8"/>
  <path d="M2.8 3.6v3.2H6"/>
</svg>`;

const CHEVRON_ICON = `<svg class="icon chevron" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4 6l4 4 4-4"/>
</svg>`;

export function createControlsUI(
  root: HTMLElement,
  controller: WorldStateController,
  onReset: () => void,
): ControlsUI {
  const isNarrowInitial = window.matchMedia('(max-width: 720px)').matches;

  const panel = document.createElement('section');
  panel.className = 'control-panel';
  panel.setAttribute('aria-label', 'Pocket World controls');
  panel.dataset.collapsed = isNarrowInitial ? 'true' : 'false';

  panel.innerHTML = `
    <header class="panel-header">
      <div class="panel-title-group">
        <h1 class="panel-title">Pocket World</h1>
        <p class="panel-summary" id="pw-summary" aria-live="polite">16:00, Clear</p>
      </div>
      <button
        type="button"
        class="collapse-toggle"
        id="pw-collapse"
        aria-expanded="${!isNarrowInitial}"
        aria-controls="pw-panel-body"
      >
        <span class="collapse-label">${isNarrowInitial ? 'Controls' : 'Hide'}</span>
        ${CHEVRON_ICON}
      </button>
    </header>

    <div class="panel-body" id="pw-panel-body">
      <div class="control-group">
        <div class="control-label-row">
          <label for="pw-time">Time of day</label>
          <span class="control-value" id="pw-time-value">16:00 <span class="phase-tag" id="pw-time-phase">Afternoon</span></span>
        </div>
        <input
          id="pw-time"
          class="slider"
          type="range"
          min="0"
          max="24"
          step="0.25"
          value="16"
          aria-describedby="pw-time-phase"
        />
      </div>

      <div class="control-group">
        <span class="control-label" id="pw-weather-label">Weather</span>
        <div class="segmented" role="group" aria-labelledby="pw-weather-label">
          <button type="button" class="seg-btn" id="pw-weather-clear" data-weather="clear" aria-pressed="true">
            ${SUN_ICON}
            <span>Clear</span>
          </button>
          <button type="button" class="seg-btn" id="pw-weather-rain" data-weather="rain" aria-pressed="false">
            ${RAIN_ICON}
            <span>Rain</span>
          </button>
        </div>
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <label for="pw-wind">Wind strength</label>
          <span class="control-value" id="pw-wind-value">30%</span>
        </div>
        <input
          id="pw-wind"
          class="slider"
          type="range"
          min="0"
          max="100"
          step="1"
          value="30"
        />
      </div>

      <div class="control-row">
        <label class="toggle-label" for="pw-lights">House lights</label>
        <button
          type="button"
          id="pw-lights"
          class="light-toggle"
          aria-pressed="false"
        >
          <span class="light-indicator" aria-hidden="true"></span>
          <span class="light-state-text" id="pw-lights-text">Off</span>
        </button>
      </div>

      <div class="panel-footer">
        <button type="button" id="pw-reset" class="reset-btn">
          ${RESET_ICON}
          <span>Reset world</span>
        </button>
        <p class="guidance">Drag to orbit, pinch or scroll to zoom, click or tap the cottage for lights.</p>
      </div>
    </div>
  `;

  root.innerHTML = '';
  root.appendChild(panel);

  const collapseBtn = panel.querySelector<HTMLButtonElement>('#pw-collapse')!;
  const collapseLabel = panel.querySelector<HTMLSpanElement>('.collapse-label')!;
  const summaryEl = panel.querySelector<HTMLParagraphElement>('#pw-summary')!;
  const timeInput = panel.querySelector<HTMLInputElement>('#pw-time')!;
  const timeValue = panel.querySelector<HTMLSpanElement>('#pw-time-value')!;
  const timePhase = panel.querySelector<HTMLSpanElement>('#pw-time-phase')!;
  const clearBtn = panel.querySelector<HTMLButtonElement>('#pw-weather-clear')!;
  const rainBtn = panel.querySelector<HTMLButtonElement>('#pw-weather-rain')!;
  const windInput = panel.querySelector<HTMLInputElement>('#pw-wind')!;
  const windValue = panel.querySelector<HTMLSpanElement>('#pw-wind-value')!;
  const lightsBtn = panel.querySelector<HTMLButtonElement>('#pw-lights')!;
  const lightsText = panel.querySelector<HTMLSpanElement>('#pw-lights-text')!;
  const resetBtn = panel.querySelector<HTMLButtonElement>('#pw-reset')!;

  const setCollapsed = (collapsed: boolean) => {
    panel.dataset.collapsed = collapsed ? 'true' : 'false';
    collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    collapseLabel.textContent = collapsed ? 'Controls' : 'Hide';
  };

  const syncFromState = (state: WorldTargetState) => {
    const formatted = formatTimeHours(state.timeHours);
    const phase = describeTimePhase(state.timeHours);
    timeInput.value = String(state.timeHours);
    timeValue.firstChild!.textContent = `${formatted} `;
    timePhase.textContent = phase;
    timeInput.setAttribute('aria-valuetext', `${formatted}, ${phase}`);

    const isRain = state.weather === 'rain';
    clearBtn.setAttribute('aria-pressed', isRain ? 'false' : 'true');
    rainBtn.setAttribute('aria-pressed', isRain ? 'true' : 'false');

    const windPct = Math.round(state.wind * 100);
    windInput.value = String(windPct);
    windValue.textContent = `${windPct}%`;
    windInput.setAttribute('aria-valuetext', `${windPct} percent wind`);

    lightsBtn.setAttribute('aria-pressed', state.houseLights ? 'true' : 'false');
    lightsText.textContent = state.houseLights ? 'On' : 'Off';

    summaryEl.textContent = `${formatted}, ${isRain ? 'Rain' : 'Clear'}`;
  };

  syncFromState(controller.target);
  const unsubscribe = controller.subscribe(syncFromState);

  const onCollapseClick = () => {
    const next = panel.dataset.collapsed !== 'true';
    setCollapsed(next);
  };
  const onTimeInput = () => {
    controller.setTimeHours(parseFloat(timeInput.value));
  };
  const onClearClick = () => controller.setWeather('clear');
  const onRainClick = () => controller.setWeather('rain');
  const onWindInput = () => {
    controller.setWind(parseFloat(windInput.value) / 100);
  };
  const onLightsClick = () => {
    controller.toggleHouseLights();
  };
  const onResetClick = () => {
    onReset();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && panel.dataset.collapsed !== 'true' && window.matchMedia('(max-width: 720px)').matches) {
      setCollapsed(true);
      collapseBtn.focus();
    }
  };

  const mediaQuery = window.matchMedia('(max-width: 720px)');
  const onMediaChange = (e: MediaQueryListEvent) => {
    // Keep narrow phones unobstructed by collapsing automatically when crossing downward.
    if (e.matches) {
      setCollapsed(true);
    } else {
      setCollapsed(false);
    }
  };

  collapseBtn.addEventListener('click', onCollapseClick);
  timeInput.addEventListener('input', onTimeInput);
  clearBtn.addEventListener('click', onClearClick);
  rainBtn.addEventListener('click', onRainClick);
  windInput.addEventListener('input', onWindInput);
  lightsBtn.addEventListener('click', onLightsClick);
  resetBtn.addEventListener('click', onResetClick);
  window.addEventListener('keydown', onKeyDown);
  mediaQuery.addEventListener('change', onMediaChange);

  return {
    dispose: () => {
      unsubscribe();
      collapseBtn.removeEventListener('click', onCollapseClick);
      timeInput.removeEventListener('input', onTimeInput);
      clearBtn.removeEventListener('click', onClearClick);
      rainBtn.removeEventListener('click', onRainClick);
      windInput.removeEventListener('input', onWindInput);
      lightsBtn.removeEventListener('click', onLightsClick);
      resetBtn.removeEventListener('click', onResetClick);
      window.removeEventListener('keydown', onKeyDown);
      mediaQuery.removeEventListener('change', onMediaChange);
    },
  };
}
