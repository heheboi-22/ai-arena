import type { Store, Weather, WorldState } from '../lib/store';
import type { Insets } from '../controls/cameraRig';
import { formatTime, phaseName } from '../fx/daylight';

const MOBILE_QUERY = '(max-width: 640px)';

function windWord(pct: number): string {
  if (pct === 0) return 'Calm';
  if (pct <= 20) return 'Light air';
  if (pct <= 45) return 'Breeze';
  if (pct <= 70) return 'Windy';
  if (pct <= 90) return 'Gusty';
  return 'Gale';
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

export interface PanelCallbacks {
  onReset(): void;
  /** The panel changed size or layout; the camera should re-frame. */
  onLayoutChange(): void;
}

/** Binds the DOM controls to the store. The store stays the only source of truth. */
export class Panel {
  private panel = byId<HTMLElement>('panel');
  private toggle = byId<HTMLButtonElement>('panel-toggle');
  private toggleLabel = this.toggle.querySelector<HTMLElement>('.panel__toggle-label')!;
  private time = byId<HTMLInputElement>('time');
  private timeClock = byId<HTMLElement>('time-clock');
  private timePhase = byId<HTMLElement>('time-phase');
  private wind = byId<HTMLInputElement>('wind');
  private windPct = byId<HTMLElement>('wind-pct');
  private windWordEl = byId<HTMLElement>('wind-word');
  private lights = byId<HTMLInputElement>('lights');
  private reset = byId<HTMLButtonElement>('reset');
  private weather = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="weather"]'));
  private toast = byId<HTMLElement>('toast');
  private toastTimer = 0;
  private mobile = window.matchMedia(MOBILE_QUERY);
  private theme: 'day' | 'night' = 'day';

  constructor(
    store: Store,
    private callbacks: PanelCallbacks,
  ) {
    this.time.addEventListener('input', () => store.set({ time: Number(this.time.value) }));
    this.wind.addEventListener('input', () => store.set({ wind: Number(this.wind.value) / 100 }));
    this.lights.addEventListener('change', () => store.set({ lights: this.lights.checked }));
    for (const radio of this.weather) {
      radio.addEventListener('change', () => {
        if (radio.checked) store.set({ weather: radio.value as Weather });
      });
    }
    this.reset.addEventListener('click', () => {
      store.reset();
      callbacks.onReset();
      this.showToast('World reset');
    });
    this.toggle.addEventListener('click', () => this.setExpanded(this.panel.dataset.expanded !== 'true'));

    // Start collapsed on phones so the island gets the first impression.
    this.setExpanded(!this.mobile.matches, false);
    this.mobile.addEventListener('change', () => this.setExpanded(!this.mobile.matches));

    new ResizeObserver(() => callbacks.onLayoutChange()).observe(this.panel);
    this.render(store.get());
  }

  private setExpanded(expanded: boolean, notify = true): void {
    this.panel.dataset.expanded = String(expanded);
    this.toggle.setAttribute('aria-expanded', String(expanded));
    this.toggle.setAttribute('aria-label', expanded ? 'Hide controls' : 'Show controls');
    this.toggleLabel.textContent = expanded ? 'Hide' : this.mobile.matches ? 'Controls' : 'Show';
    if (notify) this.callbacks.onLayoutChange();
  }

  /** Reflect the state in every control without fighting an in-progress drag. */
  render(state: Readonly<WorldState>): void {
    if (Number(this.time.value) !== state.time) this.time.value = String(state.time);
    const clock = formatTime(state.time);
    const phase = phaseName(state.time);
    this.timeClock.textContent = clock;
    this.timePhase.textContent = phase;
    this.time.setAttribute('aria-valuetext', `${clock}, ${phase.toLowerCase()}`);

    const pct = Math.round(state.wind * 100);
    if (Number(this.wind.value) !== pct) this.wind.value = String(pct);
    const word = windWord(pct);
    this.windPct.textContent = `${pct}%`;
    this.windWordEl.textContent = word;
    this.wind.setAttribute('aria-valuetext', `${pct} percent, ${word.toLowerCase()}`);
    this.wind.style.setProperty('--fill', `${pct}%`);

    for (const radio of this.weather) radio.checked = radio.value === state.weather;

    this.lights.checked = state.lights;
    this.lights.setAttribute('aria-checked', String(state.lights));
  }

  showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('is-visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-visible'), 1500);
  }

  /** Follow the scene: a dusky panel at night, a cream one by day (with hysteresis). */
  setNight(night: number): void {
    const next = this.theme === 'day' ? (night > 0.62 ? 'night' : 'day') : night < 0.45 ? 'day' : 'night';
    if (next === this.theme) return;
    this.theme = next;
    document.body.dataset.theme = next;
  }

  /** Screen area covered by the panel, so the camera can frame the island beside it. */
  getInsets(viewportWidth: number, viewportHeight: number): Insets {
    const rect = this.panel.getBoundingClientRect();
    if (this.mobile.matches) {
      return { left: 0, bottom: Math.max(0, viewportHeight - rect.top + 6) };
    }
    if (this.panel.dataset.expanded !== 'true') return { left: 0, bottom: 0 };
    // Only reserve space when the panel would actually crowd the island.
    return { left: viewportWidth > 760 ? rect.right + 8 : 0, bottom: 0 };
  }
}