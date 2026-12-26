import * as THREE from 'three';
import { createStore } from './state';
import { createIsland } from './world/island';
import { createPond } from './world/pond';
import { createHouse } from './world/house';
import { createWindmill } from './world/windmill';
import { createNature } from './world/nature';
import { createClouds } from './world/clouds';
import { createSky } from './fx/sky';
import { createRain } from './fx/rain';
import { createFireflies } from './fx/fireflies';
import { createEnvironment } from './environment';
import { createInteraction } from './interaction';
import { createUI } from './ui';

function showWebGLError(detail?: string) {
  const card = document.getElementById('webgl-error');
  const panel = document.getElementById('control-panel');
  const caption = document.getElementById('scene-caption');
  if (card) {
    card.hidden = false;
    if (detail) {
      const p = document.getElementById('webgl-error-detail');
      if (p) p.textContent = detail;
    }
  }
  if (panel) panel.style.display = 'none';
  if (caption) caption.style.display = 'none';
}

function bootstrap() {
  const canvas = document.getElementById('world-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!renderer.getContext()) throw new Error('WebGL context unavailable');
  } catch (err) {
    showWebGLError(
      `This browser could not create a WebGL context (${err instanceof Error ? err.message : 'unknown error'}). Enable hardware acceleration or open in a modern browser.`,
    );
    return;
  }

  const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) < 680;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmallScreen ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f2d6ad');

  const camera = new THREE.PerspectiveCamera(
    36,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    950,
  );

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;
  motionQuery.addEventListener('change', (e) => {
    reducedMotion = e.matches;
  });

  const store = createStore();

  // Build the miniature world.
  const island = createIsland();
  const pond = createPond();
  const house = createHouse();
  const windmill = createWindmill();
  const nature = createNature();
  const clouds = createClouds();
  const sky = createSky();
  const rain = createRain(isSmallScreen ? 680 : 1100);
  const fireflies = createFireflies();

  scene.add(
    sky.mesh,
    island.group,
    pond.group,
    house.group,
    house.smokeGroup,
    windmill.group,
    nature.group,
    clouds.group,
    rain.group,
    fireflies.points,
  );

  const environment = createEnvironment(
    scene,
    renderer,
    { island, pond, house, windmill, nature, clouds, sky, rain, fireflies },
    { shadowMapSize: isSmallScreen ? 1024 : 2048 },
    reducedMotion,
  );

  const interaction = createInteraction(camera, canvas, house.group, store, reducedMotion);
  createUI(
    store,
    () => interaction.resetView(),
    (bottomInsetPx) => interaction.setBottomInset(bottomInsetPx),
  );

  const onResize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(w, h) < 680 ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    interaction.handleResize(w, h);
    renderer.render(scene, camera);
  };
  window.addEventListener('resize', onResize);
  onResize();

  // Seed first frame at exact defaults before starting animation loop.
  environment.update(0.016, 0, store.get());
  interaction.update(0.016);
  renderer.render(scene, camera);

  let lastTime = performance.now();
  let elapsed = 0;
  let running = true;

  function frame(now: number) {
    if (!running) return;
    requestAnimationFrame(frame);
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    // Clamp large frame deltas so returning from a background tab never jumps.
    const dt = Math.min(0.05, Math.max(0.0005, rawDt));
    elapsed += dt;

    environment.update(dt, elapsed, store.get());
    interaction.update(dt);

    // Scale fog gently with camera distance so zooming or portrait framing never fogs out the island.
    const camDist = camera.position.distanceTo(interaction.controls.target);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.near = Math.max(scene.fog.near, camDist * 1.85);
      scene.fog.far = Math.max(scene.fog.far, camDist * 4.2);
      pond.material.uniforms.uFogNear.value = scene.fog.near;
      pond.material.uniforms.uFogFar.value = scene.fog.far;
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  // Lightweight inspection hook for automated verification.
  (window as unknown as Record<string, unknown>).__pocketWorld = {
    getState: () => store.get(),
    getDerived: () => ({
      ...environment.getDerived(),
      treeSwayZ: nature.getSampleSwayZ(),
      houseLightsSwitch: document.getElementById('lights-toggle')?.getAttribute('aria-checked'),
    }),
    getHouseScreenPosition: () => interaction.getHouseScreenPosition(),
    setTime: (t: number) => store.set({ time: t }),
    setWeather: (w: 'clear' | 'rain') => store.set({ weather: w }),
    setWind: (w: number) => store.set({ wind: w }),
    setLights: (on: boolean) => store.set({ lights: on }),
    reset: () => {
      store.reset();
      interaction.resetView(true);
    },
    advanceSimulation: (seconds: number) => {
      const step = 1 / 60;
      const steps = Math.max(1, Math.round(seconds / step));
      for (let i = 0; i < steps; i++) {
        elapsed += step;
        environment.update(step, elapsed, store.get());
        interaction.update(step);
      }
      renderer.render(scene, camera);
    },
    stopLoop: () => {
      running = false;
    },
  };
}

try {
  bootstrap();
} catch (err) {
  showWebGLError(err instanceof Error ? err.message : 'Unexpected initialization failure.');
  console.error(err);
}
