import { formatTime } from '../util/math';
import type { WorldState } from '../state';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function phaseName(hour: number): string {
  if (hour < 5) return 'Deep night';
  if (hour < 6.5) return 'First light';
  if (hour < 8) return 'Sunrise';
  if (hour < 11) return 'Morning';
  if (hour < 14) return 'Midday';
  if (hour < 17) return 'Afternoon';
  if (hour < 18.4) return 'Golden hour';
  if (hour < 19.6) return 'Dusk';
  if (hour < 21) return 'Evening';
  return 'Night';
}

function windName(strength: number): string {
  if (strength < 0.02) return 'Still air';
  if (strength < 0.2) return 'Light air';
  if (strength < 0.45) return 'A gentle breeze';
  if (strength < 0.7) return 'A steady breeze';
  if (strength < 0.9) return 'A strong wind';
  return 'A gale';
}

export interface PanelHandlers {
  onReset: () => void;
  /** Called after the panel expands or collapses (mobile layout), so the camera can re-frame. */
  onExpand: (expanded: boolean) => void;
}

/**
 * Binds the DOM controls to the world state. Every control writes to the
 * state, and every control is redrawn from the state, so the 3D click on the
 * house and the switch in the panel can never disagree.
 */
export class Panel {
  private readonly time = byId<HTMLInputElement>('time-slider');
  private readonly timeValue = byId<HTMLOutputElement>('time-value');
  private readonly timeQuick = byId<HTMLOutputElement>('time-quick');
  private readonly phase = byId<HTMLElement>('phase-label');
  private readonly clearBtn = byId<HTMLButtonElement>('weather-clear');
  private readonly rainBtn = byId<HTMLButtonElement>('weather-rain');
  private readonly wind = byId<HTMLInputElement>('wind-slider');
  private readonly windValue = byId<HTMLOutputElement>('wind-value');
  private readonly windNote = byId<HTMLElement>('wind-note');
  private readonly lights = byId<HTMLButtonElement>('lights-toggle');
  private readonly lightsText = byId<HTMLElement>('lights-text');
  private readonly lightsQuick = byId<HTMLButtonElement>('lights-quick');
  private readonly reset = byId<HTMLButtonElement>('reset-button');
  private readonly panel = byId<HTMLElement>('panel');
  private readonly toggle = byId<HTMLButtonElement>('panel-toggle');

  constructor(state: WorldState, handlers: PanelHandlers) {
    this.time.addEventListener('input', () => state.setTime(this.time.valueAsNumber));
    this.wind.addEventListener('input', () => state.setWind(this.wind.valueAsNumber / 100));
    this.clearBtn.addEventListener('click', () => state.setWeather('clear'));
    this.rainBtn.addEventListener('click', () => state.setWeather('rain'));
    this.lights.addEventListener('click', () => state.toggleLights());
    this.lightsQuick.addEventListener('click', () => state.toggleLights());
    this.reset.addEventListener('click', handlers.onReset);
    this.toggle.addEventListener('click', () => this.setExpanded(this.panel.dataset.expanded !== 'true', handlers));

    // arrow keys on the segmented control move between the two options
    const weatherKeys = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const next = state.target.weather === 'clear' ? 'rain' : 'clear';
      state.setWeather(next);
      (next === 'rain' ? this.rainBtn : this.clearBtn).focus();
    };
    this.clearBtn.addEventListener('keydown', weatherKeys);
    this.rainBtn.addEventListener('keydown', weatherKeys);

    state.subscribe(() => this.sync(state));
    this.sync(state);
  }

  setExpanded(expanded: boolean, handlers?: PanelHandlers): void {
    this.panel.dataset.expanded = String(expanded);
    this.toggle.setAttribute('aria-expanded', String(expanded));
    this.toggle.setAttribute('aria-label', expanded ? 'Collapse controls' : 'Expand controls');
    handlers?.onExpand(expanded);
  }

  private sync(state: WorldState): void {
    const t = state.target;
    this.time.value = String(t.time);
    const label = formatTime(t.time);
    this.timeValue.textContent = label;
    this.timeQuick.textContent = label;
    this.time.setAttribute('aria-valuetext', `${label}, ${phaseName(t.time)}`);
    this.phase.textContent = phaseName(t.time);

    this.clearBtn.setAttribute('aria-pressed', String(t.weather === 'clear'));
    this.rainBtn.setAttribute('aria-pressed', String(t.weather === 'rain'));

    this.wind.value = String(Math.round(t.wind * 100));
    this.windValue.textContent = `${Math.round(t.wind * 100)}%`;
    this.windNote.textContent = windName(t.wind);

    this.lights.setAttribute('aria-checked', String(t.lights));
    this.lightsQuick.setAttribute('aria-checked', String(t.lights));
    this.lightsText.textContent = t.lights ? 'On' : 'Off';
  }
}
