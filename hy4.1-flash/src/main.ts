import * as THREE from 'three';
import './styles.css';
import { WorldStore } from './state';
import { Environment, type WorldHandles } from './environment';
import { setupInteraction } from './interaction';
import { setupUI } from './ui';
import { buildIsland } from './world/island';
import { buildHouse } from './world/house';
import { buildWindmill } from './world/windmill';
import { buildNature } from './world/nature';
import { buildPond } from './world/pond';
import { buildClouds } from './world/clouds';

function showFallback(message: string): void {
  const el = document.getElementById('fallback');
  const msg = document.getElementById('fallback-message');
  if (msg) msg.textContent = message;
  if (el) el.hidden = false;
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function bootstrap(): void {
  if (!detectWebGL()) {
    showFallback('WebGL is not available in this browser. Try enabling hardware acceleration or using a modern browser.');
    return;
  }

  const canvas = document.getElementById('world') as HTMLCanvasElement | null;
  if (!canvas) return;

  const compact = window.matchMedia('(max-width: 720px)').matches;
  const lowCore = (navigator.hardwareConcurrency ?? 8) <= 4;
  const lowPower = compact || lowCore;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      powerPreference: 'high-performance',
      alpha: false,
    });
  } catch (err) {
    showFallback(`Could not initialize the 3D renderer: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const store = new WorldStore();

  const island = buildIsland();
  const house = buildHouse();
  const windmill = buildWindmill();
  const nature = buildNature();
  const pond = buildPond();
  const clouds = buildClouds();

  scene.add(island.group);
  scene.add(house.group);
  for (const sprite of house.smokeSprites) scene.add(sprite);
  scene.add(windmill.group);
  scene.add(nature.group);
  scene.add(pond.group);
  scene.add(clouds.group);

  const handles: WorldHandles = { house, windmill, nature, pond, clouds, island };
  const environment = new Environment(scene, renderer, store, handles, lowPower);
  const interaction = setupInteraction(camera, canvas, store, house.hitTargets);
  setupUI(store, () => interaction.resetCamera());

  const resize = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    const panel = document.getElementById('panel');
    const desktop = width > 720;
    const expanded = panel?.dataset.collapsed !== 'true';
    const shift = desktop && expanded ? 100 : 0;
    interaction.applyCompositionOffset(width, height, shift);
  };
  window.addEventListener('resize', resize);
  resize();

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;
  motionQuery.addEventListener('change', (e) => {
    reducedMotion = e.matches;
  });

  let last = performance.now();
  let elapsed = 0;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    // Clamp large deltas (e.g. returning from a background tab).
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
    last = now;
    elapsed += reducedMotion ? dt * 0.25 : dt;
    environment.update(dt, elapsed, reducedMotion);
    interaction.update(dt);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(tick);

  // Expose a small handle for automated inspection / debugging.
  (window as unknown as Record<string, unknown>).__pocketWorld = {
    store,
    environment,
    camera,
    controls: interaction.controls,
    renderer,
    scene,
  };
}

bootstrap();
