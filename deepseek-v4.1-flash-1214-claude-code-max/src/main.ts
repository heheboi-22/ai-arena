import * as THREE from 'three';
import './style.css';
import { Store, type AppState } from './state';
import { World } from './scene/world';
import { CameraRig } from './interaction/camera';
import { HousePicker } from './interaction/picking';
import { Panel } from './ui/panel';

const MOBILE_QUERY = '(max-width: 760px), (max-height: 520px) and (max-width: 950px)';

function showFallback(title: string, message: string): void {
  const fallback = document.getElementById('fallback');
  const titleEl = document.getElementById('fallback-title');
  const messageEl = document.getElementById('fallback-message');
  const loading = document.getElementById('loading');
  if (titleEl) titleEl.textContent = title;
  if (messageEl) messageEl.textContent = message;
  if (fallback) fallback.hidden = false;
  if (loading) loading.classList.add('is-hidden');
}

function webgl2Available(): boolean {
  try {
    const test = document.createElement('canvas');
    const gl = test.getContext('webgl2');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function hasInitialWebGLSupport(): boolean {
  if (webgl2Available()) return true;
  // Three.js also accepts a "webgl" context string in some builds; give it a
  // chance before declaring the browser unsupported.
  try {
    return Boolean(document.createElement('canvas').getContext('webgl'));
  } catch {
    return false;
  }
}

function boot(): void {
  if (!hasInitialWebGLSupport()) {
    showFallback(
      'The island couldn’t be drawn',
      'Pocket World needs WebGL 2 to render its 3D scene. Please open it in a current version of Chrome, Firefox, Safari or Edge with hardware acceleration turned on.',
    );
    return;
  }

  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  if (!canvas) {
    showFallback('The island couldn’t be drawn', 'The 3D canvas is missing from the page.');
    return;
  }

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const lowPower = coarsePointer || cores <= 4 || window.innerWidth <= 760;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    console.warn('Pocket World: WebGL renderer could not be created.', error);
    showFallback(
      'The island couldn’t be drawn',
      'Your browser reported a graphics error while starting WebGL. Try enabling hardware acceleration or opening the page in another browser.',
    );
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  let width = Math.max(1, window.innerWidth);
  let height = Math.max(1, window.innerHeight);
  renderer.setSize(width, height, false);

  let world: World;
  let rig: CameraRig;
  try {
    world = new World({ lowPower, reducedMotion: reducedMotionQuery.matches });
    rig = new CameraRig(canvas, width, height);
  } catch (error) {
    console.error('Pocket World: scene initialisation failed.', error);
    showFallback(
      'The island couldn’t be drawn',
      'Something went wrong while building the 3D scene. Reloading the page may help; if not, try another browser with WebGL 2 support.',
    );
    return;
  }

  const store = new Store();
  const mobileQuery = window.matchMedia(MOBILE_QUERY);
  const shortLandscapeQuery = window.matchMedia('(max-height: 520px) and (max-width: 950px)');
  let autoCollapsed = false;

  // ---- Panel & store wiring -------------------------------------------------
  const panel = new Panel({
    onTime: (hour) => store.set({ hour }),
    onWeather: (weather) => store.set({ weather }),
    onWind: (wind) => store.set({ wind }),
    onToggleLights: () => store.toggleLights(),
    onReset: () => {
      store.reset();
      rig.resetView();
      panel.pulseReset();
    },
    onCollapseChange: () => {
      refreshViewOffsets(false);
    },
  });

  const picker = new HousePicker({
    canvas,
    camera: rig.camera,
    pickables: world.housePickables,
    hint: document.getElementById('house-hint'),
    isOn: () => store.get().houseLights,
    onToggle: () => store.toggleLights(),
  });

  // ---- Layout: keep the island centred in the area the panel leaves free ---
  function computeOffsets(): { x: number; y: number } {
    const h = window.innerHeight;
    const rect = panel.element.getBoundingClientRect();
    if (mobileQuery.matches) {
      const reservedBottom = Math.max(0, h - rect.top + 8);
      return { x: 0, y: reservedBottom / 2 };
    }
    const reservedLeft = Math.max(0, rect.right + 18);
    return { x: -reservedLeft / 2, y: 0 };
  }

  function refreshViewOffsets(immediate: boolean): void {
    const { x, y } = computeOffsets();
    rig.setViewOffsets(x, y, immediate);
  }

  function handleResize(): void {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
    renderer.setSize(width, height, false);
    rig.resize(width, height);
    refreshViewOffsets(true);
  }

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => window.setTimeout(handleResize, 60));
  mobileQuery.addEventListener('change', () => refreshViewOffsets(true));
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => refreshViewOffsets(false));
    observer.observe(panel.element);
  }

  // Short landscape windows get the minimised card by default so the scene
  // stays visible; rotating back to portrait restores the expanded sheet.
  function applyShortLandscape(): void {
    if (shortLandscapeQuery.matches) {
      if (!panel.isCollapsed) {
        panel.setCollapsed(true);
        autoCollapsed = true;
      }
    } else if (autoCollapsed) {
      autoCollapsed = false;
      if (panel.isCollapsed) panel.setCollapsed(false);
    }
  }

  applyShortLandscape();
  shortLandscapeQuery.addEventListener('change', () => {
    applyShortLandscape();
    refreshViewOffsets(true);
  });

  // First render state.
  panel.render(store.get());
  refreshViewOffsets(true);

  store.subscribe((state: Readonly<AppState>) => {
    panel.render(state);
    picker.refreshHint();
  });

  reducedMotionQuery.addEventListener('change', (event) => {
    world.setReducedMotion(event.matches);
  });

  // ---- Context loss ---------------------------------------------------------
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    cancelAnimationFrame(rafId);
    showFallback(
      'The graphics context was lost',
      'The browser paused WebGL for this tab. Reload the page to bring the island back.',
    );
  });
  canvas.addEventListener('webglcontextrestored', () => {
    window.location.reload();
  });

  // ---- Render loop ----------------------------------------------------------
  let rafId = 0;
  let renderedFirstFrame = false;
  let lastFrameTime = performance.now();

  const renderFrame = (now: number): void => {
    rafId = requestAnimationFrame(renderFrame);
    // Clamp large deltas so returning from a background tab stays graceful.
    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.05);
    lastFrameTime = now;
    const state = store.get();

    rig.update(dt);
    world.update(dt, state);
    renderer.toneMappingExposure = world.environment.exposure;
    renderer.render(world.scene, rig.camera);

    if (!renderedFirstFrame) {
      renderedFirstFrame = true;
      const loading = document.getElementById('loading');
      if (loading) {
        loading.classList.add('is-hidden');
        window.setTimeout(() => loading.remove(), 700);
      }
    }
  };
  rafId = requestAnimationFrame(renderFrame);

  // A tiny read-only-ish handle for debugging and automated verification.
  (window as unknown as { pocketWorld?: unknown }).pocketWorld = {
    version: '1.0.0',
    store,
    world,
    rig,
    panel,
    renderer,
    getState: () => store.get(),
    setState: (patch: Partial<AppState>) => store.set(patch),
    reset: () => {
      store.reset();
      rig.resetView();
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
