import * as THREE from 'three';
import { createProceduralTextures } from './textures';
import { createFloatingIsland } from './island';
import { createHouse } from './house';
import { createWindmill } from './windmill';
import { createPond } from './pond';
import { createFoliageAndDetails } from './foliage';
import { createClouds } from './clouds';
import { createRainSystem } from './rain';
import { createEnvironment } from './environment';
import { createCameraAndInteraction } from './interaction';
import type { WorldStateController } from '../state/worldState';

export interface PocketWorldInstance {
  resetCamera: () => void;
  dispose: () => void;
}

export interface WorldCallbacks {
  onThemeChange: (theme: 'day' | 'night') => void;
  onWebGLContextLost: () => void;
  onWebGLRestored: () => void;
}

export function createPocketWorld(
  container: HTMLElement,
  stateController: WorldStateController,
  callbacks: WorldCallbacks,
): PocketWorldInstance {
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);
  const isCompact =
    Math.min(window.innerWidth, window.innerHeight) < 760 ||
    (typeof navigator !== 'undefined' && navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: isCompact ? 'low-power' : 'default',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.setAttribute('aria-hidden', 'true');
  container.innerHTML = '';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#ece1c9', 25, 68);

  const camera = new THREE.PerspectiveCamera(34, width / height, 0.2, 120);

  const textures = createProceduralTextures();
  const environment = createEnvironment(isCompact);
  const island = createFloatingIsland(textures);
  const house = createHouse(textures);
  const windmill = createWindmill(textures);
  const pond = createPond(textures);
  const foliage = createFoliageAndDetails(textures);
  const clouds = createClouds();
  const rain = createRainSystem(isCompact);

  scene.add(environment.skyMesh);
  scene.add(environment.stars);
  scene.add(environment.hemiLight);
  scene.add(environment.sunLight);
  scene.add(environment.moonLight);
  scene.add(environment.underLight);

  scene.add(island.group);
  scene.add(house.group);
  scene.add(windmill.group);
  scene.add(pond.group);
  scene.add(foliage.group);
  scene.add(clouds.group);
  scene.add(rain.group);

  const cameraRig = createCameraAndInteraction(
    camera,
    canvas,
    house.hitTarget,
    () => {
      stateController.toggleHouseLights();
    },
  );

  // ResizeObserver keeps the canvas crisp and prevents stretching across rotations and splits.
  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const rw = Math.max(1, Math.floor(entry.contentRect.width));
      const rh = Math.max(1, Math.floor(entry.contentRect.height));
      renderer.setSize(rw, rh, false);
      cameraRig.updateProjection(rw, rh);
    }
  });
  resizeObserver.observe(container);

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    paused = true;
    callbacks.onWebGLContextLost();
  };
  const handleContextRestored = () => {
    paused = false;
    lastTime = performance.now();
    callbacks.onWebGLRestored();
  };
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);

  let currentTheme: 'day' | 'night' = 'day';
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let paused = false;
  let disposed = false;

  const renderStep = (dt: number) => {
    elapsed += dt;
    stateController.update(dt);
    const visual = stateController.visual;

    // Switch panel theme slightly with hysteresis so dusk doesn't flicker.
    const nextTheme: 'day' | 'night' =
      currentTheme === 'day'
        ? visual.nightFactor > 0.56
          ? 'night'
          : 'day'
        : visual.nightFactor < 0.44
          ? 'day'
          : 'night';
    if (nextTheme !== currentTheme) {
      currentTheme = nextTheme;
      callbacks.onThemeChange(currentTheme);
    }

    environment.update(elapsed, visual, scene, renderer);
    island.update(elapsed, visual.reducedMotion);
    house.update(dt, elapsed, visual);
    windmill.update(dt, visual);
    pond.update(dt, elapsed, visual);
    foliage.update(elapsed, visual);
    clouds.update(dt, elapsed, visual);
    rain.update(dt, visual);
    cameraRig.update(dt, visual.reducedMotion);

    renderer.render(scene, camera);
  };

  // Paint initial frame immediately so there is no blank canvas flash.
  renderStep(0.016);

  const animate = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    if (paused) return;
    // Clamp frame delta so returning from a background tab never jumps animations.
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    renderStep(dt);
  };

  rafId = requestAnimationFrame(animate);

  return {
    resetCamera: () => {
      cameraRig.resetView(stateController.visual.reducedMotion);
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      cameraRig.dispose();

      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
          if (obj.geometry) geometries.add(obj.geometry);
          const mat = obj.material;
          if (Array.isArray(mat)) {
            for (const m of mat) materials.add(m);
          } else if (mat) {
            materials.add(mat);
          }
        }
      });
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      textures.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    },
  };
}
