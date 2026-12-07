import * as THREE from 'three';
import type { WorldState } from '../lib/store';
import type { World } from '../scene/world';
import { PALETTE } from '../scene/materials';
import { WindField } from './wind';
import { createSky, type Sky } from './sky';
import { computeDayLook, createDayLook } from './daylight';
import { createRain, type Rain } from './rain';
import { createRipples, type Ripples } from './ripples';
import { createSmoke, type Smoke } from './smoke';
import { createFireflies, type Fireflies } from './fireflies';
import type { CloudLook } from '../scene/clouds';
import { damp, lerp, smoothstep, wrap, wrapDelta } from '../lib/mathx';

const c = (hex: string) => new THREE.Color(hex);

const STORM = {
  topDay: c('#5e6a79'),
  topNight: c('#191f2b'),
  horizonDay: c('#98a2ac'),
  horizonNight: c('#2c3442'),
  bottomDay: c('#737d89'),
  bottomNight: c('#191e29'),
  hemiDay: c('#b8c0c9'),
  hemiNight: c('#4b556b'),
};

const COLORS = {
  water: c(PALETTE.water),
  waterRain: c('#6a7b87'),
  cloud: c('#fffaf2'),
  cloudNight: c('#99a5c7'),
  cloudRain: c('#a5adb7'),
  storm: c('#7f8995'),
  stormNight: c('#3b4353'),
  rainDay: c('#d5dfec'),
  rainNight: c('#8c9cbb'),
  rippleDay: c('#edf5fb'),
  rippleNight: c('#a6b5cf'),
  smokeDay: c('#ebe5db'),
  smokeNight: c('#616983'),
  fillDay: c('#e5d5bf'),
  fillNight: c('#7f93cb'),
};

export interface AtmosphereOptions {
  rainDrops: number;
  shadowMapSize: number;
}

/**
 * Turns the discrete app state (time, weather, wind, lights) into a continuously
 * blended scene. Every visual quantity is derived from smoothed "shown" values that
 * chase the state, so interrupting a transition simply redirects it.
 */
export class Atmosphere {
  readonly wind: WindField;
  readonly hemi: THREE.HemisphereLight;
  readonly key: THREE.DirectionalLight;
  readonly fill: THREE.DirectionalLight;
  readonly sky: Sky;
  readonly rain: Rain;
  readonly ripples: Ripples;
  readonly smoke: Smoke;
  readonly fireflies: Fireflies;

  /** Smoothed values actually shown on screen. */
  shownTime: number;
  shownRain: number;
  shownLights: number;
  hover = 0;
  hoverTarget = 0;
  /** 1 for full decorative motion, 0 when the user prefers reduced motion. */
  decorativeMotion = 1;

  private look = createDayLook();
  private elapsed = 0;
  private cloudLook: CloudLook = {
    color: new THREE.Color(),
    stormColor: new THREE.Color(),
    emissive: new THREE.Color(),
    rain: 0,
  };
  private tmp = new THREE.Color();
  private tmp2 = new THREE.Color();
  private rippleColor = new THREE.Color();

  constructor(
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    private world: World,
    wind: WindField,
    initial: Readonly<WorldState>,
    options: AtmosphereOptions,
  ) {
    this.wind = wind;
    this.shownTime = initial.time;
    this.shownRain = initial.weather === 'rain' ? 1 : 0;
    this.shownLights = initial.lights ? 1 : 0;

    this.sky = createSky();
    scene.add(this.sky.group);
    scene.fog = new THREE.Fog('#ffffff', 34, 100);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1);
    scene.add(this.hemi);

    // A soft bounce from below so the rocky underside never sinks into the backdrop.
    this.fill = new THREE.DirectionalLight('#ffffff', 0.3);
    this.fill.position.set(6, -7, 8);
    scene.add(this.fill);

    this.key = new THREE.DirectionalLight('#ffffff', 2);
    this.key.castShadow = true;
    const shadow = this.key.shadow;
    shadow.mapSize.set(options.shadowMapSize, options.shadowMapSize);
    const cam = shadow.camera;
    cam.left = -7.5;
    cam.right = 7.5;
    cam.top = 7.5;
    cam.bottom = -7.5;
    cam.near = 2;
    cam.far = 48;
    shadow.bias = -0.0004;
    shadow.normalBias = 0.025;
    shadow.radius = 2.5;
    scene.add(this.key, this.key.target);

    this.rain = createRain(options.rainDrops);
    this.ripples = createRipples(44);
    this.smoke = createSmoke(world.cottage.chimneyTop);
    this.fireflies = createFireflies();
    scene.add(this.rain.object, this.ripples.mesh, this.smoke.group, this.fireflies.points);
  }

  update(dt: number, state: Readonly<WorldState>, camera: THREE.Camera): void {
    this.elapsed += dt;
    const reduced = this.decorativeMotion < 0.5;

    // --- Chase the target state ------------------------------------------------
    const targetTime = wrap(state.time, 24);
    const dTime = wrapDelta(this.shownTime, targetTime, 24);
    this.shownTime =
      Math.abs(dTime) < 1e-3
        ? targetTime
        : wrap(this.shownTime + dTime * (1 - Math.exp(-(reduced ? 14 : 5) * dt)), 24);
    this.shownRain = damp(this.shownRain, state.weather === 'rain' ? 1 : 0, reduced ? 2.4 : 0.9, dt);
    this.shownLights = damp(this.shownLights, state.lights ? 1 : 0, 7, dt);
    this.hover = damp(this.hover, this.hoverTarget, 10, dt);
    this.wind.update(dt, state.wind);

    const look = computeDayLook(this.shownTime, this.look);
    const rain = this.shownRain;
    const night = look.night;
    const lights = this.shownLights;

    // --- Sky, fog and exposure ---------------------------------------------------
    const storm = rain * 0.78;
    const u = this.sky.uniforms;
    u.uTop.value.copy(look.skyTop).lerp(this.tmp.copy(STORM.topDay).lerp(STORM.topNight, night), storm);
    u.uHorizon.value
      .copy(look.skyHorizon)
      .lerp(this.tmp.copy(STORM.horizonDay).lerp(STORM.horizonNight, night), storm);
    u.uBottom.value
      .copy(look.skyBottom)
      .lerp(this.tmp.copy(STORM.bottomDay).lerp(STORM.bottomNight, night), storm);
    u.uSunDir.value.copy(look.sunDir);
    u.uSunColor.value.copy(look.sunColor);
    u.uSunGlow.value = (1 - night) * (1 - rain * 0.85);
    u.uMoonDir.value.copy(look.moonDir);
    u.uMoonGlow.value = smoothstep(0.3, 0.8, night) * (1 - rain * 0.9);
    this.sky.stars.opacity = smoothstep(0.4, 0.92, night) * (1 - rain * 0.95);

    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(u.uHorizon.value).lerp(u.uBottom.value, 0.55);
    // Fog starts just beyond the island wherever the camera is, so only distant
    // clouds soften — never the island itself.
    const camDistance = camera.position.length();
    fog.near = camDistance + lerp(12, 5, rain);
    fog.far = camDistance + lerp(80, 48, rain);
    this.renderer.toneMappingExposure = look.exposure;

    // --- Lights -------------------------------------------------------------------
    this.hemi.color
      .copy(look.hemiSky)
      .lerp(this.tmp.copy(STORM.hemiDay).lerp(STORM.hemiNight, night), rain * 0.55);
    this.hemi.groundColor.copy(look.hemiGround);
    this.hemi.intensity = look.hemiIntensity * (1 - 0.1 * rain);
    this.key.color.copy(look.keyColor);
    this.key.intensity = look.keyIntensity * (1 - 0.62 * rain);
    this.key.position.copy(look.keyDir).multiplyScalar(24);
    this.key.target.position.set(0, 0, 0);
    this.fill.color.copy(COLORS.fillDay).lerp(COLORS.fillNight, night);
    this.fill.intensity = (0.28 + 0.34 * night) * (1 - 0.25 * rain);

    // --- House lights ---------------------------------------------------------------
    const { cottage, materials: M, pond } = this.world;
    M.window.emissiveIntensity = lights * (1.0 + 2.6 * night);
    M.lamp.emissiveIntensity = lights * (1.4 + 3.2 * night);
    cottage.glow.opacity = lights * (0.1 + 0.6 * night);
    cottage.light.intensity = lights * (1.6 + 5.5 * night);
    cottage.wallMaterial.emissiveIntensity = this.hover * 0.09;

    // --- Water ------------------------------------------------------------------------
    // The pond borrows a little of the sky, so it warms at sunset and deepens at night.
    pond.water.color
      .copy(COLORS.water)
      .lerp(u.uTop.value, 0.22)
      .lerp(u.uHorizon.value, 0.2)
      .lerp(COLORS.waterRain, rain * 0.5);
    pond.water.roughness = lerp(0.12, 0.4, rain);

    // --- Clouds -------------------------------------------------------------------------
    const cl = this.cloudLook;
    cl.color
      .copy(COLORS.cloud)
      .lerp(this.tmp.copy(look.sunColor), look.golden * 0.4)
      .lerp(COLORS.cloudNight, night * 0.5)
      .lerp(COLORS.cloudRain, rain * 0.85);
    cl.stormColor.copy(COLORS.storm).lerp(COLORS.stormNight, night);
    // Clouds glow softly from within so their shaded undersides stay airy, not muddy.
    cl.emissive
      .copy(cl.color)
      .multiplyScalar(0.42 - 0.24 * night)
      .lerp(u.uHorizon.value, 0.12 + 0.2 * night);
    cl.color.multiplyScalar(0.8);
    cl.rain = rain;
    this.world.clouds.update(dt, this.elapsed, this.wind.effective, cl, this.decorativeMotion);

    // --- Rain and ripples -----------------------------------------------------------------
    this.rain.material.color.copy(COLORS.rainDay).lerp(COLORS.rainNight, night);
    this.rain.material.opacity = (0.62 - 0.14 * night) * Math.min(1, rain * 2.5);
    this.rain.update(dt, rain, this.wind, (x, z) => {
      if (Math.random() < 0.85) this.ripples.spawn(x, z);
    });
    this.rippleColor.copy(COLORS.rippleDay).lerp(COLORS.rippleNight, night);
    this.ripples.update(dt, 0.75, this.rippleColor);

    // --- Wind-driven motion ------------------------------------------------------------------
    const windMotion = reduced ? 0.55 : 1;
    this.world.windmill.update(dt, this.wind.effective, windMotion);
    this.world.nature.update(this.elapsed, this.wind.effective, windMotion);
    this.world.props.update(this.elapsed, this.decorativeMotion);

    // --- Ambient details ------------------------------------------------------------------------
    this.smoke.update(
      dt,
      this.wind,
      this.decorativeMotion * (1 - 0.5 * rain),
      this.tmp2.copy(COLORS.smokeDay).lerp(COLORS.smokeNight, night),
    );
    this.fireflies.update(this.elapsed, smoothstep(0.55, 0.95, night) * (1 - rain), this.decorativeMotion);
  }

  /** Night factor of what is currently shown; the UI theme follows it. */
  get night(): number {
    return this.look.night;
  }
}