/** Builds the world and runs the loop that turns state into what you see. */
import * as THREE from 'three';
import { createAmbience } from './environment/ambience';
import { createClouds } from './environment/clouds';
import { createRain } from './environment/rain';
import { createSky } from './environment/sky';
import { CameraRig, type Rect } from './interaction/cameraRig';
import { createPicking } from './interaction/picking';
import { damp } from './math';
import { createDetails } from './scene/details';
import { createHouse } from './scene/house';
import { createIsland } from './scene/island';
import { createPond } from './scene/pond';
import { createTrees } from './scene/trees';
import type { Frame } from './scene/types';
import { createWindmill } from './scene/windmill';
import type { Store } from './state';
import { createPanel } from './ui/panel';

/** Longest step the simulation will take, so a stalled tab never causes a leap. */
const MAX_DT = 1 / 20;

function detectQuality() {
  const modest =
    window.matchMedia('(pointer: coarse)').matches ||
    Math.min(window.screen.width, window.screen.height) < 700 ||
    (navigator.hardwareConcurrency ?? 8) <= 4;
  return modest
    ? { maxPixelRatio: 1.6, shadowMapSize: 1024, raindrops: 500 }
    : { maxPixelRatio: 2, shadowMapSize: 2048, raindrops: 900 };
}

/** Eases a value and lands exactly on the target, so "off" really means off. */
const settle = (current: number, target: number, rate: number, dt: number) => {
  const next = damp(current, target, rate, dt);
  return Math.abs(next - target) < 0.002 ? target : next;
};

export function createApp(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, store: Store) {
  const quality = detectQuality();
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let pixelRatioCap = quality.maxPixelRatio;

  const scene = new THREE.Scene();
  const rig = new CameraRig(canvas);
  const { camera } = rig;

  const sky = createSky(quality.shadowMapSize);
  const island = createIsland();
  const house = createHouse(sky.tint);
  const windmill = createWindmill();
  const trees = createTrees();
  const pond = createPond(sky.tint);
  const details = createDetails();
  const clouds = createClouds();
  const ambience = createAmbience(house.chimney, trees.blossom);
  const rain = createRain(quality.raindrops, {
    coverAt(x, z) {
      let top = Math.max(house.roofAt(x, z), windmill.topAt(x, z));
      for (const c of trees.canopies) {
        const d = Math.hypot(x - c.x, z - c.z);
        if (d < c.radius) top = Math.max(top, c.top - (d / c.radius) ** 2 * 0.7);
      }
      return top;
    },
    onWaterHit: (x, z) => pond.addRipple(x, z, 0.85),
  });

  // Everything attached to the island bobs together.
  const world = new THREE.Group();
  world.add(island.group, house.group, windmill.group, trees.group, pond.group, details, rain.group, ambience.group);
  scene.add(sky.group, world, island.satellites, clouds.group);

  const panel = createPanel(store, () => rig.reset());

  const tooltip = document.getElementById('tooltip')!;
  const picking = createPicking({
    element: canvas,
    camera,
    solids: [island.group, house.group, windmill.group, trees.group, pond.group, details, clouds.group],
    target: house.group,
    onActivate: () => store.toggleLights(),
    onHover(hovering, x, y) {
      canvas.classList.toggle('is-hovering', hovering);
      tooltip.classList.toggle('is-visible', hovering);
      if (hovering) {
        tooltip.textContent = store.get().lights ? 'Turn the lights off' : 'Turn the lights on';
        tooltip.style.transform = `translate(${x + 14}px, ${y + 14}px)`;
      }
    },
  });

  canvas.addEventListener('keydown', (e) => {
    const step = 0.14;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => rig.nudge(-step, 0),
      ArrowRight: () => rig.nudge(step, 0),
      ArrowUp: () => rig.nudge(0, -step),
      ArrowDown: () => rig.nudge(0, step),
      '+': () => rig.nudge(0, 0, 0.9),
      '=': () => rig.nudge(0, 0, 0.9),
      '-': () => rig.nudge(0, 0, 1.11),
      l: () => store.toggleLights(),
      L: () => store.toggleLights(),
    };
    const action = actions[e.key];
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    action();
  });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Layout ----------

  /** The largest part of the window that the panel leaves uncovered. */
  const freeArea = (width: number, height: number): Rect => {
    const box = panel.element.getBoundingClientRect();
    const isSheet = box.width > width * 0.7;
    if (isSheet) return { x: 0, y: 0, width, height: Math.max(height * 0.3, box.top) };
    // A collapsed side panel is just a corner tab: centre on the whole window.
    if (panel.element.classList.contains('is-collapsed')) return { x: 0, y: 0, width, height };
    const left = Math.min(box.right, width * 0.45);
    return { x: left, y: 0, width: width - left, height };
  };

  const layout = (immediate: boolean) => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, pixelRatioCap);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    rig.frame(width, height, freeArea(width, height), immediate);
  };

  let needsLayout = true;
  let immediateLayout = true;
  const relayoutNow = () => {
    needsLayout = immediateLayout = true;
  };
  window.addEventListener('resize', relayoutNow);
  // Moving to a screen with another pixel density doesn't always fire `resize`.
  const watchPixelRatio = () => {
    window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        relayoutNow();
        watchPixelRatio();
      },
      { once: true },
    );
  };
  watchPixelRatio();
  // Collapsing the panel frees space: glide the island into it.
  new ResizeObserver(() => (needsLayout = true)).observe(panel.element);

  // ---------- Loop ----------

  const initial = store.get();
  const eased = {
    time: initial.time,
    wind: initial.wind,
    rain: initial.weather === 'rain' ? 1 : 0,
    lights: initial.lights ? 1 : 0,
  };
  const frame: Frame = { dt: 0, elapsed: 0, wind: eased.wind, rain: 0, night: 0, lights: 0, motion: 1 };
  const timer = new THREE.Timer();
  timer.connect(document);
  let slowFrames = 0;
  let isNight = false;

  const tick = (timestamp: number) => {
    timer.update(timestamp);
    const raw = timer.getDelta();
    const dt = Math.min(raw, MAX_DT);
    const target = store.get();
    const reduce = reducedMotion.matches;

    // Time eases the short way round the clock.
    const gap = ((((target.time - eased.time + 12) % 24) + 24) % 24) - 12;
    eased.time = Math.abs(gap) < 0.005 ? target.time : (eased.time + gap * (1 - Math.exp(-(reduce ? 12 : 4) * dt)) + 24) % 24;
    eased.wind = settle(eased.wind, target.wind, 2.4, dt);
    eased.rain = settle(eased.rain, target.weather === 'rain' ? 1 : 0, reduce ? 6 : 1.7, dt);
    eased.lights = settle(eased.lights, target.lights ? 1 : 0, 9, dt);

    frame.dt = dt;
    frame.elapsed += dt;
    frame.wind = eased.wind;
    frame.rain = eased.rain;
    frame.lights = eased.lights;
    frame.motion = reduce ? 0 : 1;

    if (needsLayout) {
      layout(immediateLayout);
      needsLayout = immediateLayout = false;
    }
    rig.update(dt, reduce);
    const centre = rig.centre;
    sky.setViewport(centre.x, centre.y, camera.aspect, renderer.getPixelRatio());
    sky.update(frame, eased.time, camera);
    frame.night = sky.daylight.night;

    world.position.y = Math.sin(frame.elapsed * 0.5) * 0.07 * frame.motion;
    island.update(frame);
    house.update(frame);
    windmill.update(frame);
    trees.update(frame);
    pond.update(frame);
    clouds.update(frame);
    ambience.update(frame);
    rain.update(frame);
    picking.update();

    const night = frame.night > 0.45;
    if (night !== isNight) {
      isNight = night;
      document.documentElement.classList.toggle('is-night', night);
    }

    renderer.render(scene, camera);

    // If the device can't keep up, trade resolution for smoothness.
    slowFrames = raw > 1 / 36 && raw < 0.2 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (slowFrames > 90 && pixelRatioCap > 1) {
      pixelRatioCap = Math.max(1, renderer.getPixelRatio() - 0.5);
      slowFrames = 0;
      needsLayout = true;
    }
  };

  let started = false;
  const start = () => {
    renderer.setAnimationLoop((time) => {
      tick(time);
      if (!started) {
        started = true;
        canvas.classList.add('is-ready');
      }
    });
  };

  /** Read-only introspection for development and testing. */
  const inspect = () => {
    const screen = (object: THREE.Object3D, up: number) => {
      const p = object.localToWorld(new THREE.Vector3(0, up, 0)).project(camera);
      return { x: ((p.x + 1) / 2) * canvas.clientWidth, y: ((1 - p.y) / 2) * canvas.clientHeight };
    };
    return {
      state: store.get(),
      eased: { ...eased },
      night: frame.night,
      camera: rig.describe(),
      house: screen(house.group, 0.7),
      rain: rain.stats(),
      ripples: pond.activeRipples(),
      rotor: windmill.rotor.rotation.z,
      treeLean: trees.group.children.map((t) => 2 * Math.acos(Math.min(1, Math.abs(t.quaternion.w)))),
      cloudTravel: clouds.offset(),
      render: {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        pixelRatio: renderer.getPixelRatio(),
      },
    };
  };

  return { start, inspect, stop: () => renderer.setAnimationLoop(null) };
}
