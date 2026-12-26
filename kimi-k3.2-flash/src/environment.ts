import * as THREE from 'three';
import { createTimeSample, sampleTimeOfDay } from './palette';
import { AppState } from './state';
import { damp, dampHours, smoothstep } from './util/math';
import { IslandHandle } from './world/island';
import { PondHandle } from './world/pond';
import { HouseHandle } from './world/house';
import { WindmillHandle } from './world/windmill';
import { NatureHandle } from './world/nature';
import { CloudsHandle } from './world/clouds';
import { SkyHandle } from './fx/sky';
import { RainHandle } from './fx/rain';
import { FirefliesHandle } from './fx/fireflies';

export interface DerivedEnvState {
  currentHour: number;
  rainBlend: number;
  wind: number;
  lightsBlend: number;
  night: number;
  rotorAngle: number;
  activeRainDrops: number;
  activeRipples: number;
  rainSlantDx: number;
  cloudSampleX: number;
}

export interface EnvironmentHandle {
  update: (dt: number, elapsed: number, state: AppState) => void;
  getDerived: () => DerivedEnvState;
}

const MOON_DIR = new THREE.Vector3(-0.283, -0.0576, -0.9574).normalize();
const MOON_LIGHT_DIR = new THREE.Vector3(-0.48, 0.76, 0.44).normalize();
const MOON_BOUNCE = new THREE.Color('#9cb6e6');

export function createEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  parts: {
    island: IslandHandle;
    pond: PondHandle;
    house: HouseHandle;
    windmill: WindmillHandle;
    nature: NatureHandle;
    clouds: CloudsHandle;
    sky: SkyHandle;
    rain: RainHandle;
    fireflies: FirefliesHandle;
  },
  quality: { shadowMapSize: number },
  reducedMotion: boolean,
): EnvironmentHandle {
  const sample = createTimeSample();
  const fog = new THREE.Fog('#f2d6ad', 52, 128);
  scene.fog = fog;
  renderer.toneMappingExposure = 1.06;

  const hemi = new THREE.HemisphereLight('#c8daed', '#8a7c57', 1.0);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight('#ffffff', 0.14);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight('#ffd08f', 2.95);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 16;
  keyLight.shadow.camera.bottom = -16;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 95;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.035;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Gentle fill from the opposite side so shaded walls stay readable at all hours.
  const fillLight = new THREE.DirectionalLight('#dce8ff', 0.35);
  fillLight.position.set(-14, 12, -10);
  scene.add(fillLight);

  // Soft sky-bounce light aimed upward at the rocky underside so crag facets read clearly.
  const underBounce = new THREE.DirectionalLight('#f0d8b8', 0.9);
  underBounce.position.set(7, -16, 14);
  underBounce.target.position.set(0, -3, 0);
  scene.add(underBounce);
  scene.add(underBounce.target);

  let rainBlend = 0;
  let windSmooth = 0.3;
  let lightsBlend = 0;
  let currentHour = 16;

  const sunDir = new THREE.Vector3();
  const keyDir = new THREE.Vector3();
  const smokeTint = new THREE.Color('#f3f0ea');
  const skyRefl = new THREE.Color();

  function applyEnvironment(dt: number, elapsed: number, state: AppState) {
    rainBlend = damp(rainBlend, state.weather === 'rain' ? 1 : 0, 1.85, dt);
    windSmooth = damp(windSmooth, state.wind, 3.2, dt);
    lightsBlend = damp(lightsBlend, state.lights ? 1 : 0, 5.5, dt);
    currentHour = dampHours(currentHour, state.time, 8.0, dt);

    sampleTimeOfDay(currentHour, rainBlend, sample);

    // Solar trajectory: east (+x) at 6h, high at 12h, west (-x) at 18h, biased toward +z.
    const a = ((currentHour - 6) / 12) * Math.PI;
    const rawX = Math.cos(a);
    const rawY = Math.sin(a) * 0.95;
    const rawZ = 0.62;
    sunDir.set(rawX, rawY, rawZ).normalize();

    // Hand over cleanly to moonlight when the sun dips below the horizon.
    const dayLightFactor = smoothstep(-0.08, 0.14, rawY);
    keyDir.copy(sunDir).lerp(MOON_LIGHT_DIR, 1 - dayLightFactor).normalize();

    keyLight.position.copy(keyDir).multiplyScalar(42);
    keyLight.color.copy(sample.sunColor);
    keyLight.intensity = sample.sunIntensity;
    hemi.color.copy(sample.hemiSky);
    hemi.groundColor.copy(sample.hemiGround);
    hemi.intensity = sample.hemiIntensity;
    ambient.intensity = 0.13 + sample.night * 0.22;
    fillLight.intensity = 0.32 + rainBlend * 0.12 - sample.night * 0.14;
    underBounce.color.copy(sample.hemiSky).lerp(sample.sunColor, 0.28).lerp(MOON_BOUNCE, sample.night * 0.6);
    underBounce.intensity = (0.42 + (1 - sample.night) * 0.16) * (1 - rainBlend * 0.2);

    renderer.toneMappingExposure = sample.exposure;

    fog.color.copy(sample.fog);
    fog.near = 54 - rainBlend * 17;
    fog.far = 132 - rainBlend * 26;

    // Sky dome uniforms.
    const u = parts.sky.material.uniforms;
    u.uZenith.value.copy(sample.zenith);
    u.uHorizon.value.copy(sample.horizon);
    u.uGround.value.copy(sample.groundSky);
    u.uSunColor.value.copy(sample.sunColor);
    parts.sky.update(elapsed, sunDir, MOON_DIR, sample.starIntensity, sample.sunDiscStrength, sample.night * (1 - rainBlend * 0.94));

    // Clouds darken with weather and warm/cool with time of day.
    parts.clouds.material.color.copy(sample.cloudColor);
    if (rainBlend > 0.01) {
      parts.clouds.material.color.multiplyScalar(1 - rainBlend * 0.12);
    }

    // Pond water uniforms follow sky, sun/moon and rain.
    const wu = parts.pond.material.uniforms;
    skyRefl.copy(sample.zenith).lerp(sample.horizon, 0.45);
    wu.uSkyColor.value.copy(skyRefl);
    wu.uDeep.value.copy(sample.waterDeep);
    wu.uShallow.value.copy(sample.waterShallow);
    wu.uSunColor.value.copy(sample.sunColor);
    wu.uSunDir.value.copy(keyDir);
    wu.uSpecStrength.value = 0.95 * (1 - rainBlend * 0.55) + sample.night * 0.25;
    wu.uRain.value = rainBlend;
    wu.uFogColor.value.copy(fog.color);
    wu.uFogNear.value = fog.near;
    wu.uFogFar.value = fog.far;

    // Sub-object updates all driven by the same smoothed state.
    parts.island.update(dt, elapsed, windSmooth, reducedMotion);
    parts.pond.update(dt, elapsed, windSmooth, reducedMotion);
    smokeTint.set('#f5f2ec').lerp(sample.hemiSky, 0.14 + sample.night * 0.22).lerp(sample.fog, rainBlend * 0.25);
    parts.house.update(dt, elapsed, lightsBlend, sample.night, windSmooth, reducedMotion, smokeTint);
    parts.windmill.update(dt, windSmooth);
    parts.nature.update(dt, elapsed, windSmooth, reducedMotion);
    parts.clouds.update(dt, elapsed, windSmooth, rainBlend, reducedMotion);
    parts.rain.update(dt, rainBlend, windSmooth);
    parts.rain.setNightTint(sample.night);
    parts.fireflies.update(elapsed, sample.night, rainBlend, reducedMotion);
  }

  return {
    update: applyEnvironment,
    getDerived() {
      return {
        currentHour,
        rainBlend,
        wind: windSmooth,
        lightsBlend,
        night: sample.night,
        rotorAngle: parts.windmill.getAngle(),
        activeRainDrops: parts.rain.getActiveDrops(),
        activeRipples: parts.rain.getActiveRipples(),
        rainSlantDx: parts.rain.getSlantDx(),
        cloudSampleX: parts.clouds.getSampleX(),
      };
    },
  };
}
