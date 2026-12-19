import { WIND_MAX, WIND_MIN, WIND_STEP, TIME_MAX, TIME_MIN, TIME_STEP, describeTime, formatTime, type AppState, type Weather } from '../state';
import { describeWind } from '../environment';

export interface PanelCallbacks {
  onTime(hour: number): void;
  onWeather(weather: Weather): void;
  onWind(wind: number): void;
  onToggleLights(): void;
  onReset(): void;
  onCollapseChange(collapsed: boolean): void;
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

/**
 * DOM binding for the control panel. It only renders the store into native
 * inputs/buttons and forwards user intent through callbacks — no scene logic.
 */
export class Panel {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  private readonly collapseBtn: HTMLButtonElement;
  private readonly timeSlider: HTMLInputElement;
  private readonly timeOutput: HTMLOutputElement;
  private readonly phaseLabel: HTMLElement;
  private readonly windSlider: HTMLInputElement;
  private readonly windOutput: HTMLOutputElement;
  private readonly weatherButtons: HTMLButtonElement[];
  private readonly lightsToggle: HTMLButtonElement;
  private readonly lightsState: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly srStatus: HTMLElement;

  private collapsed = false;
  private hasRendered = false;
  private lastLights = false;
  private lastWeather: Weather = 'clear';

  constructor(private readonly callbacks: PanelCallbacks) {
    this.element = byId<HTMLElement>('panel');
    this.body = byId<HTMLElement>('panel-body');
    this.collapseBtn = byId<HTMLButtonElement>('collapse-btn');
    this.timeSlider = byId<HTMLInputElement>('time-slider');
    this.timeOutput = byId<HTMLOutputElement>('time-output');
    this.phaseLabel = byId<HTMLElement>('phase-label');
    this.windSlider = byId<HTMLInputElement>('wind-slider');
    this.windOutput = byId<HTMLOutputElement>('wind-output');
    this.lightsToggle = byId<HTMLButtonElement>('lights-toggle');
    this.lightsState = byId<HTMLElement>('lights-state');
    this.resetBtn = byId<HTMLButtonElement>('reset-btn');
    this.srStatus = byId<HTMLElement>('sr-status');
    this.weatherButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-weather]'));

    this.timeSlider.min = String(TIME_MIN);
    this.timeSlider.max = String(TIME_MAX);
    this.timeSlider.step = String(TIME_STEP);
    this.windSlider.min = String(WIND_MIN);
    this.windSlider.max = String(WIND_MAX);
    this.windSlider.step = String(WIND_STEP);

    this.timeSlider.addEventListener('input', () => {
      const hour = Number(this.timeSlider.value);
      this.callbacks.onTime(hour);
    });
    this.windSlider.addEventListener('input', () => {
      const pct = Number(this.windSlider.value);
      this.callbacks.onWind(pct / 100);
    });
    for (const btn of this.weatherButtons) {
      btn.addEventListener('click', () => {
        const weather = btn.dataset.weather === 'rain' ? 'rain' : 'clear';
        if (this.weatherButtons.find((b) => b.dataset.weather === weather)?.getAttribute('aria-pressed') !== 'true') {
          this.callbacks.onWeather(weather);
        }
      });
    }
    this.lightsToggle.addEventListener('click', () => {
      this.callbacks.onToggleLights();
    });
    this.resetBtn.addEventListener('click', () => {
      this.callbacks.onReset();
      this.srStatus.textContent = 'World reset to defaults: 16:00, clear, wind 30 percent, house lights off.';
    });
    this.collapseBtn.addEventListener('click', () => {
      this.setCollapsed(!this.collapsed);
    });

    this.adaptGuidanceToPointer();
  }

  private adaptGuidanceToPointer(): void {
    const coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    if (!coarse) return;
    const orbit = document.getElementById('guide-orbit');
    const lights = document.getElementById('guide-lights');
    if (orbit) {
      orbit.innerHTML =
        '<span class="chip">Drag</span> to orbit <span class="sep">·</span> <span class="chip">Pinch</span> to zoom';
    }
    if (lights) {
      lights.innerHTML =
        '<span class="chip chip--warm">Cottage</span> tap the house to toggle its lights';
    }
  }

  render(state: Readonly<AppState>): void {
    const hourText = formatTime(state.hour);
    const { label: phase } = describeTime(state.hour);
    if (document.activeElement !== this.timeSlider || Number(this.timeSlider.value) !== state.hour) {
      this.timeSlider.value = String(state.hour);
    }
    this.timeSlider.setAttribute('aria-valuetext', `${hourText}, ${phase}`);
    this.timeOutput.textContent = hourText;
    this.phaseLabel.textContent = phase;
    this.element.dataset.phase = describeTime(state.hour).phase;

    const pct = Math.round(state.wind * 100);
    if (document.activeElement !== this.windSlider || Number(this.windSlider.value) !== pct) {
      this.windSlider.value = String(pct);
    }
    this.windOutput.textContent = `${pct}%`;
    this.windSlider.setAttribute('aria-valuetext', `${pct} percent, ${describeWind(state.wind)}`);
    this.windSlider.style.setProperty('--wind-fill', `${pct}%`);

    for (const btn of this.weatherButtons) {
      const isActive = btn.dataset.weather === state.weather;
      btn.setAttribute('aria-pressed', String(isActive));
    }

    this.lightsToggle.setAttribute('aria-checked', String(state.houseLights));
    this.lightsState.textContent = state.houseLights ? 'On · windows glowing' : 'Off';
    this.lightsToggle.classList.toggle('is-on', state.houseLights);

    if (this.hasRendered) {
      if (state.houseLights !== this.lastLights) {
        this.srStatus.textContent = state.houseLights ? 'House lights on.' : 'House lights off.';
      }
      if (state.weather !== this.lastWeather) {
        this.srStatus.textContent = state.weather === 'rain' ? 'Weather: rain.' : 'Weather: clear.';
      }
    }
    this.lastLights = state.houseLights;
    this.lastWeather = state.weather;
    this.hasRendered = true;
  }

  get isCollapsed(): boolean {
    return this.collapsed;
  }

  setCollapsed(collapsed: boolean): void {
    if (this.collapsed === collapsed) return;
    this.collapsed = collapsed;
    this.element.classList.toggle('is-collapsed', collapsed);
    this.body.hidden = collapsed;
    this.collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    this.collapseBtn.setAttribute('aria-label', collapsed ? 'Expand controls' : 'Collapse controls');
    this.collapseBtn.title = collapsed ? 'Expand controls' : 'Collapse controls';
    this.callbacks.onCollapseChange(collapsed);
  }

  /** Reset button icon flourish, disabled under reduced motion via CSS. */
  pulseReset(): void {
    this.resetBtn.classList.remove('is-spinning');
    // Force reflow so the animation can be retriggered on repeated clicks.
    void this.resetBtn.offsetWidth;
    this.resetBtn.classList.add('is-spinning');
  }
}
