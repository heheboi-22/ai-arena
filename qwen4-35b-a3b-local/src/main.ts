import * as THREE from 'three';
import { DEFAULT_STATE, Store } from './lib/store';
import { detectProfile, reducedMotionQuery } from './lib/profile';
import { createWorld } from './scene/world';
import { WindField } from './fx/wind';
import { Atmosphere } from './fx/atmosphere';
import { CameraRig } from './controls/cameraRig';
import { HousePicker } from './controls/housePicker';
import { Panel } from './ui/panel';

function showFallback(message?: string): void {
  const fallback = document.getElementById('fallback');
  const text = document.getElementById('fallback-message');
  if (text && message) text.textContent = message;
  fallback?.removeAttribute('hidden');
  document.getElementById('panel')?.setAttribute('hidden', '');
  document.documentElement.classList.remove('booting');
}

function webgl2Available(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

function start(): void {
  const stage = document.getElementById('stage');
  if (!stage) throw new Error('Missing #stage');

  const profile = detectProfile();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.setAttribute(
    'aria-label',
    'Pocket World, a 3D floating island. Drag to look around; the controls panel offers the same actions.',
  );
  stage.appendChild(canvas);

  const store = new Store();
  const scene = new THREE.Scene();
  const wind = new WindField(DEFAULT_STATE.wind);
  const world = createWorld(profile.grassTufts);
  scene.add(world.root);

  const rig = new CameraRig(canvas);
  const atmosphere = new Atmosphere(scene, renderer, world, wind, store.get(), {
    rainDrops: profile.rainDrops,
    shadowMapSize: profile.shadowMapSize,
  });

  const motionQuery = reducedMotionQuery();
  const applyMotionPreference = (): void => {
    atmosphere.decorativeMotion = motionQuery.matches ? 0 : 1;
  };
  applyMotionPreference();
  motionQuery.addEventListener('change', applyMotionPreference);

  const layout = (): void => {
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    rig.setSize(w, h);
    rig.setInsets(panel.getInsets(w, h));
  };

  const panel = new Panel(store, {
    onReset: () => rig.reset(),
    onLayoutChange: () => layout(),
  });

  const picker = new HousePicker({
    dom: canvas,
    camera: rig.camera,
    pickables: world.pickables,
    house: world.cottage.group,
    onToggle: () => store.set({ lights: !store.get().lights }),
    onHover: (hovering) => {
      atmosphere.hoverTarget = hovering ? 1 : 0;
    },
  });

  store.subscribe((state, prev) => {
    panel.render(state);
    if (state.lights !== prev.lights) panel.showToast(state.lights ? 'Lights on' : 'Lights off');
  });

  const w0 = stage.clientWidth || window.innerWidth;
  const h0 = stage.clientHeight || window.innerHeight;
  renderer.setSize(w0, h0, false);
  rig.setSize(w0, h0);
  rig.setInsets(panel.getInsets(w0, h0), true);
  rig.placeAtDefault();
  window.addEventListener('resize', layout);

  // Time-based loop with clamped steps, so a background tab never causes a jump.
  let last = performance.now();
  let slowTime = 0;
  let sampleTime = 0;
  let downgrades = 0;
  renderer.setAnimationLoop((now: number) => {
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(Math.max(raw, 0), 0.1);

    picker.update();
    rig.update(dt);
    atmosphere.update(dt, store.get(), rig.camera);
    panel.setNight(atmosphere.night);
    renderer.render(scene, rig.camera);

    // If frames are consistently slow, trade a little sharpness for smoothness.
    if (raw < 0.25 && downgrades < 2 && pixelRatio > 1) {
      sampleTime += raw;
      if (raw > 1 / 40) slowTime += raw;
      if (sampleTime > 4) {
        if (slowTime / sampleTime > 0.6) {
          pixelRatio = Math.max(1, pixelRatio - 0.35);
          renderer.setPixelRatio(pixelRatio);
          layout();
          downgrades++;
        }
        sampleTime = slowTime = 0;
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    last = performance.now();
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('booting')));

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    showFallback('The graphics context was lost. Reload the page to rebuild the island.');
  });

  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__pocketWorld = {
      store,
      atmosphere,
      rig,
      renderer,
      scene,
      world,
    };
  }
}

if (!webgl2Available()) {
  showFallback();
} else {
  try {
    start();
  } catch (err) {
    console.error(err);
    showFallback('Something went wrong while building the island. Please reload the page or try another browser.');
  }
}