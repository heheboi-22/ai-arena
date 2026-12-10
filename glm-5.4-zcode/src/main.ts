import './style.css';
import {
  ACESFilmicToneMapping,
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  PCFShadowMap,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { Lighting, createEnvState, sampleEnvironment } from './environment/lighting';
import { Rain, type Blocker } from './environment/rain';
import { SkyDome } from './environment/sky';
import { WindField } from './environment/wind';
import { CameraRig } from './interaction/camera';
import { Picker } from './interaction/picker';
import { WorldState } from './state';
import { Panel } from './ui/panel';
import { Clouds } from './world/clouds';
import { createHouse } from './world/house';
import { createIsland, groundHeight } from './world/island';
import { LAYOUT, isClear } from './world/layout';
import { createMaterials } from './world/materials';
import { Pond } from './world/pond';
import { createProps } from './world/props';
import { Smoke } from './world/smoke';
import { createTextures } from './world/textures';
import { createVegetation } from './world/vegetation';
import { createWindmill } from './world/windmill';

/** Largest frame step we will ever animate, so a background tab never causes a jump. */
const MAX_DT = 0.05;
/**
 * Windows where the control panel docks along the bottom instead of floating
 * on the left: phones either way round, tablets held in portrait, and any
 * window too short for the floating panel. Kept identical to the breakpoint
 * in style.css.
 */
const DOCKED_QUERY = '(max-width: 720px), (max-width: 1024px) and (orientation: portrait), (max-height: 560px)';

declare global {
  interface Window {
    /** Small hook for automated checks; harmless in normal use. */
    __pw?: { state: WorldState; renderer: WebGLRenderer; rig: CameraRig; scene: Scene };
  }
}

function showFallback(message: string): void {
  document.getElementById('panel')?.setAttribute('hidden', '');
  document.getElementById('loading')?.classList.add('done');
  const fallback = document.getElementById('fallback');
  if (!fallback) return;
  fallback.hidden = false;
  const text = fallback.querySelector('p');
  if (text) text.textContent = message;
}

/** Spheres the rain must respect: cottage, mill, rotor and tree crowns. */
function buildBlockers(island: Group, house: ReturnType<typeof createHouse>, windmill: ReturnType<typeof createWindmill>): Blocker[] {
  island.updateMatrixWorld(true);
  const list: Blocker[] = [];
  const v = new Vector3();
  const push = (group: Group, x: number, y: number, z: number, r: number) => {
    v.set(x, y, z);
    group.localToWorld(v);
    list.push({ x: v.x, y: v.y, z: v.z, r });
  };
  push(house.group, -0.6, 0.9, 0, 1.45);
  push(house.group, 0.6, 0.9, 0, 1.45);
  push(windmill.group, 0, 1.7, 0, 1.25);
  push(windmill.group, 0, 3.45, 1.25, 0.95);
  for (const tree of LAYOUT.trees) {
    if (tree.kind === 'bush') continue;
    const pine = tree.kind === 'pine';
    list.push({
      x: tree.x,
      y: groundHeight(tree.x, tree.z) + (pine ? 1.5 : 1.7) * tree.scale,
      z: tree.z,
      r: (pine ? 0.7 : 0.85) * tree.scale,
    });
  }
  return list;
}

/**
 * World-space points the camera must keep on screen in its home view: the
 * outline of the island itself plus the bounding corners of everything
 * standing on it, the nearby drifting rocks included. The one rock far below,
 * smoke and clouds are left out on purpose; they may pass the edge of the
 * frame.
 */
function collectLandmarks(root: Group): Vector3[] {
  root.updateMatrixWorld(true);
  const points: Vector3[] = [];
  const matrix = new Matrix4();
  const spin = new Matrix4();
  const point = new Vector3();

  // the eight corners of a box, each pushed through a matrix
  const corners = (bounds: Box3, toWorld: Matrix4) => {
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          points.push(point.set(x, y, z).applyMatrix4(toWorld).clone());
        }
      }
    }
  };

  const visit = (o: Object3D, rotor: Group | null) => {
    // the lone rock far below is scenery for tall windows; it may leave the frame
    if (o.name === 'floater' && o.position.y < -5) return;
    if (o.name === 'rotor') rotor = o as Group;
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.geometry) {
      for (const child of o.children) visit(child, rotor);
      return;
    }
    if (o.name === 'island') {
      // the island is round; its bounding box corners would overshoot, so walk the real surface,
      // densely enough that the rim ring is hit within a fraction of a degree
      const position = mesh.geometry.getAttribute('position');
      const stride = Math.max(1, Math.floor(position.count / 600));
      for (let i = 0; i < position.count; i += stride) {
        points.push(point.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).clone());
      }
    } else {
      if (mesh.geometry.boundingBox === null) mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox as Box3;
      const instanced = o as InstancedMesh;
      if (instanced.isInstancedMesh) {
        // grass and flowers scatter over the whole island: one box around them
        // would stick out past the rim at its corners
        for (let i = 0; i < instanced.count; i++) {
          instanced.getMatrixAt(i, spin);
          corners(bounds, matrix.multiplyMatrices(o.matrixWorld, spin));
        }
      } else if (rotor) {
        // the sails sweep a disc as they turn, so take their box again at each
        // step of a quarter turn (in the rotor's own frame, which spins about z)
        matrix.copy(rotor.matrixWorld).invert().multiply(o.matrixWorld);
        for (let step = 0; step < 6; step++) {
          spin.makeRotationZ((step * Math.PI) / 12).multiply(matrix);
          corners(bounds, spin.premultiply(rotor.matrixWorld));
        }
      } else {
        corners(bounds, o.matrixWorld);
      }
    }
    for (const child of o.children) visit(child, rotor);
  };
  visit(root, null);
  return points;
}

function bootstrap(): void {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  if (!canvas) return;

  const media = (query: string) => window.matchMedia(query).matches;
  const reducedMotion = media('(prefers-reduced-motion: reduce)');
  // phones and tablets get a lighter scene: smaller shadow map, fewer drops and clouds
  const lowPower = window.innerWidth < 820 || media('(pointer: coarse)');

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    showFallback(
      'This little island is drawn in real time, but WebGL could not start here. Please use a browser with WebGL enabled and hardware acceleration on.',
    );
    return;
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFallback('The 3D context was lost. Reload the page to grow the island again.');
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const state = new WorldState();
  const wind = new WindField();
  const env = createEnvState();
  const lighting = new Lighting(scene, lowPower ? 1024 : 2048);
  const sky = new SkyDome();
  scene.add(sky.mesh);
  const rig = new CameraRig(canvas, reducedMotion);

  // --- the world, built once from code
  const textures = createTextures();
  const mats = createMaterials(textures);
  const island = new Group();
  island.name = 'island-root';
  scene.add(island);
  island.add(createIsland(textures.grain));

  const house = createHouse(mats, textures.glow);
  house.group.position.set(LAYOUT.house.x, groundHeight(LAYOUT.house.x, LAYOUT.house.z) - 0.12, LAYOUT.house.z);
  house.group.rotation.y = LAYOUT.house.rotation;
  island.add(house.group);

  // the mill looks into the wind; the rotor's +z is its face
  const windmill = createWindmill(mats, Math.atan2(-wind.direction.x, -wind.direction.z));
  windmill.group.position.set(LAYOUT.windmill.x, groundHeight(LAYOUT.windmill.x, LAYOUT.windmill.z) - 0.1, LAYOUT.windmill.z);
  island.add(windmill.group);

  const vegetation = createVegetation(mats, LAYOUT.trees, LAYOUT.flowerSpots, isClear, 42);
  island.add(vegetation.group);
  const props = createProps(mats, 7);
  island.add(props.group);

  // the pond's amber glints follow the house light; the uniform shares this vector
  const lightWorld = new Vector3();
  const pond = new Pond(lightWorld);
  island.add(pond.mesh);

  const smoke = new Smoke(textures.glow, lowPower ? 5 : 7, 5);
  smoke.setOrigin(house.group.localToWorld(house.chimneyTop.clone()));
  island.add(smoke.group);

  const clouds = new Clouds(mats, lowPower ? 4 : 6, 11);
  scene.add(clouds.group);

  const rain = new Rain(lowPower ? 500 : 1100);
  rain.setBlockers(buildBlockers(island, house, windmill));
  scene.add(rain.mesh);

  // --- interaction and interface share one state
  new Picker(
    canvas,
    rig.camera,
    [house.group],
    () => {
      state.toggleLights();
      house.press();
    },
    (hovering) => {
      canvas.classList.toggle('hover', hovering);
      // a drag keeps the "grabbing" cursor OrbitControls sets while the button is held
      canvas.style.cursor = hovering ? 'pointer' : 'grab';
    },
  );

  const panelElement = document.getElementById('panel') as HTMLElement;
  const panel = new Panel(state, {
    onReset: () => {
      state.reset();
      rig.flyHome();
    },
    onExpand: () => resize(),
  });

  function resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    // keep the island clear of the panel: docked at the bottom on small screens, floating left on desktop
    if (media(DOCKED_QUERY)) {
      rig.resize(width, height, panelElement.offsetHeight + 20, 0);
    } else {
      rig.resize(width, height, 0, panelElement.offsetWidth + 20);
    }
  }
  window.addEventListener('resize', resize);
  if (media(DOCKED_QUERY)) panel.setExpanded(false);
  rig.setFramePoints(collectLandmarks(island));
  resize();

  window.__pw = { state, renderer, rig, scene };

  // --- frame loop: everything reads the eased state, so all effects move together
  const loading = document.getElementById('loading');
  let last = performance.now();
  let elapsed = 0;
  let frames = 0;

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
    last = now;
    elapsed += dt;

    state.tick(dt);
    wind.update(dt, state.wind, reducedMotion);
    sampleEnvironment(state.time, state.rain, env);
    // the haze is tuned for the opening distance; keep it relative when the camera is farther out
    const reach = rig.fogScale;
    lighting.apply(env, reach);
    sky.update(rig.camera, env, state.rain, elapsed);
    renderer.toneMappingExposure = env.exposure;

    // the whole island breathes a little; reduced motion all but stills it
    const motion = reducedMotion ? 0.15 : 1;
    island.position.y = Math.sin(elapsed * 0.5) * 0.07 * motion;
    island.rotation.z = Math.sin(elapsed * 0.37) * 0.004 * motion;

    house.update(dt, state.lights, env.night);
    windmill.update(dt, wind);
    vegetation.update(wind);
    props.update(elapsed, dt, state.lights, env.night, reducedMotion);
    clouds.update(dt, elapsed, wind, state.rain, reducedMotion);
    smoke.update(dt, wind, env.daylight, reducedMotion);
    house.light.getWorldPosition(lightWorld);
    pond.update(elapsed, state, wind, env, env.fogNear * reach, env.fogFar * reach, house.light.intensity);
    rain.update(dt, wind, state.rain);

    rig.update(dt);
    renderer.render(scene, rig.camera);

    if (frames++ === 0) loading?.classList.add('done');
  });
}

bootstrap();
