import * as THREE from 'three';
import { sampleAtmosphere, type Atmosphere } from './palette';
import { clamp, clockDelta, damp, wrapHours } from './util/math';
import type { RenderState, WorldStore } from './state';
import { buildSky, type SkyHandle } from './fx/sky';
import { buildRain, type RainHandle } from './fx/rain';
import { buildFireflies, type FirefliesHandle } from './fx/fireflies';
import type { HouseHandle } from './world/house';
import type { WindmillHandle } from './world/windmill';
import type { NatureHandle } from './world/nature';
import type { PondHandle } from './world/pond';
import type { CloudsHandle } from './world/clouds';
import type { IslandHandleParts } from './world/island';

export interface WorldHandles {
  house: HouseHandle;
  windmill: WindmillHandle;
  nature: NatureHandle;
  pond: PondHandle;
  clouds: CloudsHandle;
  island: IslandHandleParts;
}

export class Environment {
  readonly current: RenderState;
  readonly atmosphere: Atmosphere;
  readonly sky: SkyHandle;
  readonly rain: RainHandle;
  readonly fireflies: FirefliesHandle;

  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly fog: THREE.FogExp2;
  private readonly store: WorldStore;
  private readonly handles: WorldHandles;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly moonColor = new THREE.Color(0x9ab6de);
  private readonly moonDir = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    store: WorldStore,
    handles: WorldHandles,
    lowPower: boolean,
  ) {
    this.store = store;
    this.handles = handles;
    this.renderer = renderer;
    const target = store.get();
    this.current = { time: target.time, rain: target.weather === 'rain' ? 1 : 0, wind: target.wind, lights: target.lights ? 1 : 0 };
    this.atmosphere = sampleAtmosphere(this.current.time, this.current.rain);

    this.fog = new THREE.FogExp2(this.atmosphere.fog.getHex(), 0.012);
    scene.fog = this.fog;

    this.sky = buildSky();
    scene.add(this.sky.mesh);

    this.hemi = new THREE.HemisphereLight(0xc4d8ea, 0x8e8060, 0.84);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.18);
    scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xffd7a0, 1.6);
    this.sun.castShadow = true;
    const shadowSize = lowPower ? 1024 : 2048;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.camera.left = -8;
    this.sun.shadow.camera.right = 8;
    this.sun.shadow.camera.top = 8;
    this.sun.shadow.camera.bottom = -8;
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 38;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.022;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.rain = buildRain(lowPower ? 340 : 700);
    scene.add(this.rain.group);

    this.fireflies = buildFireflies(lowPower ? 14 : 22);
    scene.add(this.fireflies.group);
  }

  update(dt: number, elapsed: number, reducedMotion: boolean): void {
    const target = this.store.get();
    const c = this.current;

    // Smooth, interruptible convergence toward the single source of truth.
    c.time = wrapHours(c.time + clockDelta(c.time, target.time) * (1 - Math.exp(-dt / 0.22)));
    c.rain = damp(c.rain, target.weather === 'rain' ? 1 : 0, 0.45, dt);
    c.wind = damp(c.wind, target.wind, 0.28, dt);
    c.lights = damp(c.lights, target.lights ? 1 : 0, 0.24, dt);

    const atm = sampleAtmosphere(c.time, c.rain, this.atmosphere);

    // Sun below the horizon becomes moonlight so the island stays readable.
    const elev = atm.sunElevation;
    const az = atm.sunAzimuth;
    const sx = Math.cos(elev) * Math.cos(az);
    const sy = Math.sin(elev);
    const sz = Math.cos(elev) * Math.sin(az);
    this.moonDir.set(-sx, Math.max(0.28, -sy), -sz).normalize();
    const sunAbove = sy > -0.05;
    const dir = sunAbove ? new THREE.Vector3(sx, sy, sz).normalize() : this.moonDir;
    this.sun.position.copy(dir).multiplyScalar(16);
    this.sun.target.position.set(0, 0, 0);
    this.sun.color.copy(sunAbove ? atm.sunColor : this.moonColor);
    this.sun.intensity = clamp(atm.sunIntensity, 0.24, 2.0);

    this.hemi.color.copy(atm.hemiSky);
    this.hemi.groundColor.copy(atm.hemiGround);
    this.hemi.intensity = atm.hemiIntensity;
    this.ambient.intensity = atm.ambientIntensity;

    this.fog.color.copy(atm.fog);
    this.fog.density = 0.010 + 0.009 * c.rain;
    this.renderer.toneMappingExposure = 1.02 + 0.16 * atm.darkness;

    this.sky.update(atm, elapsed, c.rain);
    this.handles.pond.material.color.copy(atm.water);
    this.handles.house.setLighting(c.lights, atm.darkness);
    this.handles.windmill.update(dt, c.wind);
    this.handles.nature.update(elapsed, c.wind, reducedMotion);
    this.handles.clouds.update(dt, elapsed, c.wind, c.rain, reducedMotion);
    this.rain.update(dt, c.rain, c.wind);
    this.handles.pond.update(dt, elapsed, c.rain, c.wind);
    this.fireflies.update(elapsed, atm.darkness, c.rain, reducedMotion);
    this.handles.house.update(dt, elapsed, c.wind, reducedMotion);

    // Gently bob the floating stone fragments under the island.
    const shards = this.handles.island.shards;
    if (shards && !reducedMotion) {
      for (const s of shards) {
        s.mesh.position.y = s.baseY + Math.sin(elapsed * 0.8 + s.phase) * 0.07;
        s.mesh.rotation.y += dt * 0.06;
      }
    }
  }
}
