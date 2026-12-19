import * as THREE from 'three';
import type { AppState } from '../state';
import {
  createEnvSample,
  sampleEnvironment,
  type EnvSample,
} from '../environment';
import { clamp, createRng, damp, TAU } from '../utils/math';
import { buildIsland } from './island';
import { buildHouse, type HouseBuild } from './house';
import { buildWindmill, type WindmillBuild } from './windmill';
import { buildTrees, updateTrees, type TreeHandle } from './trees';
import { buildPond, type PondBuild } from './pond';
import { buildGroundDetails } from './groundDetails';
import { SkyDome, StarField } from './sky';
import { CloudField } from './clouds';
import { ButterflyField, FireflyField, FloatingRocks, SmokeSystem } from './ambient';
import { RainSystem } from '../effects/rain';
import { RipplePool } from '../effects/ripples';
import { POND, pondWaterlineRadius } from './terrain';

export interface WorldOptions {
  lowPower: boolean;
  reducedMotion: boolean;
}

/**
 * Owns the Three.js scene: constructs every object, keeps the smoothed
 * environment state and advances all animated systems from the single store.
 */
export class World {
  readonly scene = new THREE.Scene();
  private readonly env: EnvSample = createEnvSample();

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly bounceLight: THREE.DirectionalLight;
  private readonly skyDome: SkyDome;
  private readonly starField: StarField;

  private readonly house: HouseBuild;
  private readonly windmill: WindmillBuild;
  private readonly trees: TreeHandle[];
  private readonly pond: PondBuild;
  private readonly clouds = new CloudField();
  private readonly smoke: SmokeSystem;
  private readonly fireflies = new FireflyField();
  private readonly butterflies = new ButterflyField();
  private readonly floatingRocks = new FloatingRocks();
  private readonly rain: RainSystem;
  private readonly ripples = new RipplePool(20);

  private reducedMotion: boolean;
  private readonly rippleRng = createRng(2468);
  private readonly rippleTint = new THREE.Color();
  private readonly rippleTimer = { value: 0.2 };

  // Smoothed drivers (interruptible: they always chase the store targets).
  private envHour = 16;
  private rainAmount = 0;
  private windSmooth = 0.3;
  private lightLevel = 0;
  private time = 0;
  private rotorAngle = 0;

  constructor(options: WorldOptions) {
    this.reducedMotion = options.reducedMotion;
    this.scene.background = new THREE.Color('#e9d9c0');

    // ---- Lighting ----------------------------------------------------------
    this.sunLight = new THREE.DirectionalLight('#ffd096', 3);
    this.sunLight.castShadow = true;
    const shadowSize = options.lowPower ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.left = -8.6;
    this.sunLight.shadow.camera.right = 8.6;
    this.sunLight.shadow.camera.top = 8.4;
    this.sunLight.shadow.camera.bottom = -8.4;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 64;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.035;
    this.sunLight.shadow.radius = 2.4;
    this.sunLight.target.position.set(0, -0.2, 0);
    this.scene.add(this.sunLight, this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight('#d9d6e6', '#9e8c6b', 0.95);
    this.scene.add(this.hemiLight);

    // Soft sky-bounce from below keeps the floating rock readable and adds
    // gentle fill to the undersides of roofs, foliage and clouds.
    this.bounceLight = new THREE.DirectionalLight('#a9c4da', 0.55);
    this.bounceLight.position.set(-5, -10, 7);
    this.scene.add(this.bounceLight);

    // ---- Sky ---------------------------------------------------------------
    this.skyDome = new SkyDome();
    this.starField = new StarField();
    this.scene.add(this.skyDome.mesh, this.starField.group);

    // ---- Island & architecture --------------------------------------------
    const island = buildIsland();
    this.scene.add(island.group);

    this.house = buildHouse();
    this.scene.add(this.house.group);
    this.house.group.updateMatrixWorld(true);
    const smokeOrigin = this.house.group.localToWorld(this.house.chimneyTopLocal.clone());

    this.windmill = buildWindmill();
    this.scene.add(this.windmill.group);

    const trees = buildTrees();
    this.trees = trees.handles;
    this.scene.add(trees.group);

    this.pond = buildPond();
    this.scene.add(this.pond.group);

    this.scene.add(buildGroundDetails());

    // ---- Ambient life ------------------------------------------------------
    this.scene.add(this.clouds.group);
    this.smoke = new SmokeSystem(smokeOrigin);
    this.scene.add(this.smoke.group);
    this.scene.add(this.fireflies.points);
    this.scene.add(this.butterflies.group);
    this.scene.add(this.floatingRocks.group);

    // ---- Rain & ripples ----------------------------------------------------
    this.scene.add(this.ripples.group);
    this.rain = new RainSystem({
      maxDrops: options.lowPower ? 300 : 520,
      onPondHit: (x, z, strength) => {
        this.ripples.spawn(x, z, 0.28 + 0.22 * strength, 1.35 + 0.45 * strength, 0.78 + 0.22 * strength);
      },
    });
    this.scene.add(this.rain.mesh);

    // Initial sample so the very first frame already matches the default.
    sampleEnvironment(this.envHour, this.rainAmount, this.env);
    this.applyEnvironment();
  }

  get environment(): Readonly<EnvSample> {
    return this.env;
  }

  get housePickables(): THREE.Object3D[] {
    return this.house.pickables;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  get smoothed(): Readonly<{ hour: number; rain: number; wind: number; light: number }> {
    return { hour: this.envHour, rain: this.rainAmount, wind: this.windSmooth, light: this.lightLevel };
  }

  get rainDropCount(): number {
    return this.rain.visibleDropCount;
  }

  get rippleCount(): number {
    return this.ripples.activeCount;
  }

  /**
   * Advance the world. `dt` must already be clamped by the caller.
   */
  update(dt: number, state: Readonly<AppState>): void {
    const motion = this.reducedMotion ? 0.4 : 1;

    // 1. Chase store targets with frame-rate independent smoothing.
    const rateHour = 6.5;
    const delta = shortestHourDelta(this.envHour, state.hour);
    if (Math.abs(delta) > 0.002) {
      this.envHour = (((this.envHour + delta * (1 - Math.exp(-rateHour * dt))) % 24) + 24) % 24;
    } else {
      this.envHour = state.hour % 24;
    }
    this.rainAmount = damp(this.rainAmount, state.weather === 'rain' ? 1 : 0, 2.1, dt, 0.002);
    this.windSmooth = damp(this.windSmooth, clamp(state.wind, 0, 1), 4.2, dt, 0.0015);
    this.lightLevel = damp(this.lightLevel, state.houseLights ? 1 : 0, 5.2, dt, 0.002);

    this.time += dt;

    // 2. Derive the environment palette.
    sampleEnvironment(this.envHour, this.rainAmount, this.env);
    this.applyEnvironment();

    // 3. Functional wind-driven systems.
    const w = this.windSmooth;
    const omega = 3.1 * Math.pow(w, 0.85);
    this.rotorAngle += omega * dt;
    this.windmill.rotor.rotation.z = this.rotorAngle;

    updateTrees(this.trees, this.time, w);

    // 4. Decorative and reactive systems.
    this.house.update(this.lightLevel, this.env.nightness, this.env.rain);
    this.pond.update(this.env, this.time, w, this.rainAmount);
    this.clouds.update(dt, this.time, w, this.env, motion);
    this.smoke.update(dt, this.time, w, this.env, motion);
    this.fireflies.update(this.time, this.env.nightness, this.rainAmount, motion);
    this.butterflies.update(this.time, this.env.nightness, this.rainAmount, motion);
    this.floatingRocks.update(this.time, dt, motion);
    this.starField.update(this.env.starsAlpha);

    // 5. Rain, its direction and pond ripples.
    this.rain.update(this.rainAmount, w, dt, this.env.rainColor);

    if (this.rainAmount > 0.03) {
      this.rippleTimer.value -= dt;
      if (this.rippleTimer.value <= 0) {
        this.rippleTimer.value = (0.4 - 0.26 * this.rainAmount) * (0.7 + this.rippleRng() * 0.6);
        const angle = this.rippleRng() * TAU;
        const r = pondWaterlineRadius(angle) * (0.25 + 0.55 * Math.sqrt(this.rippleRng()));
        const x = POND.x + Math.cos(angle) * r;
        const z = POND.z + Math.sin(angle) * r;
        const strength = 0.55 + this.rippleRng() * 0.35;
        this.ripples.spawn(x, z, 0.2 + this.rippleRng() * 0.16, 1.3 + this.rippleRng() * 0.7, strength);
      }
    }
    this.rippleTint.copy(this.env.rainColor).lerp(WHITE, 0.32);
    this.ripples.update(dt, this.rippleTint, clamp(this.rainAmount * 1.6, 0, 1));
  }

  private applyEnvironment(): void {
    const env = this.env;
    // Key light.
    this.sunLight.position.copy(env.keyDir).multiplyScalar(34).add(this.sunLight.target.position);
    this.sunLight.color.copy(env.keyColor);
    this.sunLight.intensity = env.keyIntensity * 1.06;
    this.hemiLight.color.copy(env.hemiSky);
    this.hemiLight.groundColor.copy(env.hemiGround);
    this.hemiLight.intensity = env.hemiIntensity;
    this.bounceLight.color.copy(env.skyBottom).lerp(env.skyHorizon, 0.42);
    this.bounceLight.intensity = (0.82 - 0.28 * env.nightness) * (1 - 0.25 * env.rain);

    this.skyDome.update(env);
    this.scene.background = env.skyHorizon;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(env.fogColor);
      this.scene.fog.density = env.fogDensity;
    } else {
      this.scene.fog = new THREE.FogExp2(env.fogColor.getHex(), env.fogDensity);
    }
  }
}

const WHITE = new THREE.Color('#ffffff');

/** Shortest signed distance between two times of day, in hours (-12, 12]. */
function shortestHourDelta(from: number, to: number): number {
  let d = (to - from) % 24;
  if (d > 12) d -= 24;
  if (d < -12) d += 24;
  return d;
}
