import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AppState,
  damp,
  defaultState,
  stateFromUrl,
  windVector,
  WindVector,
} from './state';
import { buildWorld, WorldRefs } from './world';
import { applyEnvironment, createEnvironment } from './environment';
import { Butterflies, Fireflies, RainSystem, RipplePool, SmokeSystem } from './effects';
import { createUI } from './ui';
import './style.css';

/**
 * Pocket World boot + frame loop.
 *
 * One shared AppState drives the UI and the scene. Each frame the smoothed
 * runtime values (rain, lights, wind, hour) ease toward the state targets,
 * so rapid control changes simply retarget the easing — transitions stay
 * interruptible and consistent.
 */

const container = document.getElementById('scene-container');
const loader = document.getElementById('loader');
const errorBox = document.getElementById('error-box');
const errorMessage = document.getElementById('error-message');

function showError(detail?: string): void {
  if (loader) loader.classList.add('done');
  if (errorBox) errorBox.hidden = false;
  if (errorMessage && detail) {
    errorMessage.textContent =
      'Pocket World needs WebGL to draw its little island, but your browser could not start it. ' +
      'Try a recent Chrome, Firefox, Safari or Edge with hardware acceleration enabled.' +
      (detail ? ' (' + detail + ')' : '');
  }
}

if (!container) {
  showError('scene container missing');
  throw new Error('Missing #scene-container');
}
const containerEl: HTMLElement = container;

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  showError(err instanceof Error ? err.message : 'WebGL unavailable');
  throw err;
}
renderer.domElement.setAttribute('aria-label', 'Interactive 3D floating island. Drag to orbit, scroll to zoom, click the house to toggle its lights.');
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  showError('graphics context lost');
});

const state: AppState = stateFromUrl(defaultState());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 240);

function framing(): { dist: number; targetY: number; targetX: number } {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect < 0.75) return { dist: 29, targetY: -1.4, targetX: 0 };
  if (aspect < 1.1) return { dist: 23, targetY: -0.3, targetX: 0.3 };
  return { dist: 16.8, targetY: 0.5, targetX: 0.75 };
}

function initialCameraPosition(): THREE.Vector3 {
  const dir = new THREE.Vector3(0.62, 0.23, 0.78).normalize();
  const f = framing();
  return dir.multiplyScalar(f.dist).add(new THREE.Vector3(f.targetX, f.targetY, 0));
}

function resetCamera(): void {
  const f = framing();
  camera.position.copy(initialCameraPosition());
  controls.target.set(f.targetX, f.targetY, 0);
  controls.update();
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.75 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
containerEl.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.minDistance = 8.5;
controls.maxDistance = 30;
controls.minPolarAngle = 0.18;
controls.maxPolarAngle = 2.05;
controls.rotateSpeed = 0.62;
controls.zoomSpeed = 0.85;
resetCamera();

const env = createEnvironment(scene);
const world: WorldRefs = buildWorld(scene);

const rain = new RainSystem(window.innerWidth < 700 ? 550 : 850);
scene.add(rain.object);
const ripples = new RipplePool();
world.group.add(ripples.object);
const smoke = new SmokeSystem();
scene.add(smoke.object);
const fireflies = new Fireflies();
scene.add(fireflies.object);
const butterflies = new Butterflies(world.flowerSpots);
world.group.add(butterflies.object);

// --- Shared state wiring ---
const smooth = {
  rain: state.weather === 'rain' ? 1 : 0,
  lights: state.lightsOn ? 1 : 0,
  wind: state.wind,
  hours: state.timeHours,
};

function setLights(on: boolean): void {
  state.lightsOn = on;
  ui.sync();
}

function resetWorld(): void {
  const d = defaultState();
  state.timeHours = d.timeHours;
  state.weather = d.weather;
  state.wind = d.wind;
  state.lightsOn = d.lightsOn;
  resetCamera();
  ui.sync();
}

const ui = createUI(state, {
  onReset: resetWorld,
  onToggleLights: () => setLights(!state.lightsOn),
});

// --- House click vs orbit drag ---
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let downInfo: { x: number; y: number; t: number } | null = null;
let hoverDirty = false;

function setNdc(e: PointerEvent): void {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

function houseHit(): boolean {
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(world.house, true);
  return hits.length > 0;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downInfo) return;
  const dx = e.clientX - downInfo.x;
  const dy = e.clientY - downInfo.y;
  const dist = Math.hypot(dx, dy);
  const dt = performance.now() - downInfo.t;
  downInfo = null;
  if (dist > 7 || dt > 500) return;
  setNdc(e);
  if (houseHit()) setLights(!state.lightsOn);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  setNdc(e);
  hoverDirty = true;
});

// --- Reduced motion ---
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;
motionQuery.addEventListener('change', (e) => {
  reducedMotion = e.matches;
});

// --- Resize ---
function onResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  // Widen the lens in portrait so the whole island still fits the frame.
  camera.fov = camera.aspect < 0.75 ? 60 : camera.aspect < 1.1 ? 50 : 42;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 700 ? 1.75 : 2));
}
window.addEventListener('resize', onResize);
onResize();
resetCamera();

// --- Animation loop ---
let lastNow = performance.now();
const windVec: WindVector = { x: 0, z: 0 };
const chimneyWorld = new THREE.Vector3();
const dayWater = new THREE.Color(0x67adc9);
const nightWater = new THREE.Color(0x2e5a78);
const rainWater = new THREE.Color(0x4d7d94);
const cloudWhite = new THREE.Color(0xffffff);
const cloudGrey = new THREE.Color(0x707b88);
let elapsed = 0;
let firstFrame = true;

function animate(): void {
  requestAnimationFrame(animate);
  const now = performance.now();
  const rawDt = (now - lastNow) / 1000;
  lastNow = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  elapsed += dt;
  const t = elapsed;

  // Smooth toward the shared state targets (interruptible by construction).
  smooth.rain = damp(smooth.rain, state.weather === 'rain' ? 1 : 0, 2.4, dt);
  smooth.lights = damp(smooth.lights, state.lightsOn ? 1 : 0, 6, dt);
  smooth.wind = damp(smooth.wind, state.wind, 3.5, dt);
  smooth.hours = damp(smooth.hours, state.timeHours, 7, dt);
  windVector(smooth.wind, windVec);

  const envState = applyEnvironment(env, scene, smooth.hours, smooth.rain);
  const night = envState.nightFactor;

  // Island bob (calmed under reduced-motion).
  const bobAmp = reducedMotion ? 0.018 : 0.07;
  world.group.position.y = Math.sin(t * 0.45) * bobAmp;
  world.group.rotation.y = reducedMotion ? 0 : Math.sin(t * 0.11) * 0.012;
  const bobY = world.group.position.y;

  // Windmill: speed straight from the shared wind value.
  const millSpeed = smooth.wind * 2.9 * (reducedMotion ? 0.6 : 1);
  world.blades.rotation.z -= millSpeed * dt;

  // Trees sway with gusting (two overlapping sines), plus a constant lean.
  const swayScale = (reducedMotion ? 0.3 : 1) * smooth.wind;
  for (const tree of world.swayTrees) {
    const gust =
      Math.sin(t * 1.35 + tree.phase) * 0.62 +
      Math.sin(t * 2.3 + tree.phase * 1.7) * 0.38;
    tree.pivot.rotation.z = gust * 0.055 * swayScale - smooth.wind * 0.03;
    tree.pivot.rotation.x = Math.sin(t * 1.05 + tree.phase * 2.1) * 0.033 * swayScale;
  }

  // Clouds ride the wind vector and wrap around the dome.
  const cloudRate = reducedMotion ? 0.35 : 1;
  for (const cloud of world.clouds) {
    cloud.group.position.x += (windVec.x * 0.45 + (reducedMotion ? 0 : 0.06)) * cloud.speed * cloudRate * dt;
    cloud.group.position.z += windVec.z * 0.45 * cloud.speed * cloudRate * dt;
    if (cloud.group.position.x > 26) cloud.group.position.x = -26;
    if (cloud.group.position.x < -26) cloud.group.position.x = 26;
    if (cloud.group.position.z > 26) cloud.group.position.z = -26;
    if (cloud.group.position.z < -26) cloud.group.position.z = 26;
  }
  world.cloudMat.color.copy(cloudWhite).lerp(cloudGrey, smooth.rain);
  world.cloudMat.emissive.copy(world.cloudMat.color);
  world.cloudMat.emissiveIntensity = 0.14 * (1 - smooth.rain * 0.45) * (1 - night * 0.45);

  // Pond water tint follows time of day and rain.
  world.waterMat.color.copy(dayWater).lerp(nightWater, night).lerp(rainWater, smooth.rain * 0.45);
  world.waterMat.roughness = 0.28 - smooth.rain * 0.1;
  world.waterMesh.position.y = 0.055 + Math.sin(t * 0.8) * 0.004;

  // House lights: emissive windows/lanterns + porch point light.
  const lampLevel = smooth.lights;
  world.windowMat.emissiveIntensity = lampLevel * (1.1 + night * 2.4);
  world.lanternMat.emissiveIntensity = 0.15 + lampLevel * (2.2 + night * 1.6);
  world.lanternLight.intensity = lampLevel * (4 + night * 7);
  world.crystalMat.emissiveIntensity = 0.35 + night * 1.5;

  // Effects.
  rain.update(dt, windVec, smooth.rain, bobY);
  ripples.update(dt, smooth.rain);
  world.chimneyTip.getWorldPosition(chimneyWorld);
  smoke.update(dt, windVec, chimneyWorld, reducedMotion);
  fireflies.update(t, night, bobY);
  butterflies.update(t, envState.dayFactor > 0.45 && smooth.rain < 0.25 && !reducedMotion);

  // Mini-islets drift on their own gentle bob.
  for (const islet of world.miniIslets) {
    islet.group.position.y = islet.baseY + Math.sin(t * 0.5 + islet.phase) * 0.18 * (reducedMotion ? 0.3 : 1);
  }

  // Hover cursor over the house (throttled to when the pointer moved).
  if (hoverDirty) {
    hoverDirty = false;
    containerEl.style.cursor = houseHit() ? 'pointer' : '';
  }

  controls.update();
  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    if (loader) {
      loader.classList.add('done');
      window.setTimeout(() => {
        loader.style.display = 'none';
      }, 650);
    }
  }
}

ui.sync();
animate();

