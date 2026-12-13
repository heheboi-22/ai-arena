import { AmbientLight, Color, DirectionalLight, Fog, HemisphereLight, Scene, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../util/math';

/**
 * Everything the scene needs to know about the light and air at a given
 * moment, derived from the time of day and the rain blend.
 */
export interface EnvState {
  /** Unit vector toward the sun. */
  sunDir: Vector3;
  /** Unit vector toward the moon (opposite the sun). */
  moonDir: Vector3;
  /** Direction of the shadow-casting key light: the sun by day, the moon by night. */
  lightDir: Vector3;
  lightColor: Color;
  lightIntensity: number;
  hemiSky: Color;
  hemiGround: Color;
  hemiIntensity: number;
  ambient: number;
  zenith: Color;
  horizon: Color;
  /** Haze below the horizon, where the island floats. */
  below: Color;
  fogColor: Color;
  fogNear: number;
  fogFar: number;
  /** 1 in full day, 0 at night. */
  daylight: number;
  night: number;
  /** Peaks when the sun crosses the horizon. */
  twilight: number;
  sunGlow: number;
  exposure: number;
}

export function createEnvState(): EnvState {
  return {
    sunDir: new Vector3(),
    moonDir: new Vector3(),
    lightDir: new Vector3(),
    lightColor: new Color(),
    lightIntensity: 0,
    hemiSky: new Color(),
    hemiGround: new Color(),
    hemiIntensity: 1,
    ambient: 0.2,
    zenith: new Color(),
    horizon: new Color(),
    below: new Color(),
    fogColor: new Color(),
    fogNear: 22,
    fogFar: 70,
    daylight: 1,
    night: 0,
    twilight: 0,
    sunGlow: 1,
    exposure: 1,
  };
}

const SUN_HIGH = new Color('#fff4e0');
const SUN_LOW = new Color('#ff8b45');
const MOON = new Color('#a7bdff');
const ZENITH_DAY = new Color('#4f8fd0');
const ZENITH_NIGHT = new Color('#0b1330');
const HORIZON_DAY = new Color('#bfd9ec');
const HORIZON_NIGHT = new Color('#17243f');
const DUSK = new Color('#f0a469');
const HEMI_SKY_DAY = new Color('#bcd7ee');
const HEMI_SKY_NIGHT = new Color('#2a3a5e');
const HEMI_GROUND_DAY = new Color('#a08c6a');
const HEMI_GROUND_NIGHT = new Color('#1d2432');
const RAIN_SKY = new Color('#55606c');
const RAIN_HORIZON = new Color('#8a929a');
/** Full-strength sun; the pond and other consumers scale from this. */
export const SUN_STRENGTH = 2.8;

/**
 * Fill `env` for the given hour and rain blend. Colours are blended from a
 * handful of key frames (night, dawn/dusk, day) so every minute of the day is
 * a little different and nothing snaps.
 */
export function sampleEnvironment(time: number, rain: number, env: EnvState): void {
  // The sun climbs from the east at 06:00 to overhead at noon and sets at 18:00.
  // The arc is swung a little west of the default camera so the 16:00 key light
  // rakes in from the side and throws visible shadows across the grass.
  const elev = Math.sin(((time - 6) / 12) * Math.PI);
  const az = Math.PI * (1 - (time - 6) / 12) - 0.2;
  const el = Math.asin(clamp(elev, -1, 1));
  env.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  env.moonDir.copy(env.sunDir).multiplyScalar(-1);

  const daylight = smoothstep(-0.14, 0.22, elev);
  const twilight = Math.exp(-((elev / 0.16) ** 2));
  const warmth = smoothstep(0.06, 0.5, elev);
  env.daylight = daylight;
  env.night = 1 - daylight;
  env.twilight = twilight;

  // Key light: the sun until it has just set, then the moon once it has risen.
  // Both are near zero at the hand-over, so the swap is never visible. The sun
  // stays well above the fill light so shadows keep their contrast.
  const sunIntensity = SUN_STRENGTH * smoothstep(-0.03, 0.35, elev) * (1 - 0.72 * rain);
  const moonIntensity = 0.7 * smoothstep(0.08, 0.45, -elev) * (1 - 0.5 * rain);
  if (elev > -0.03) {
    env.lightDir.copy(env.sunDir);
    env.lightColor.copy(SUN_LOW).lerp(SUN_HIGH, warmth);
    env.lightIntensity = sunIntensity;
  } else {
    env.lightDir.copy(env.moonDir);
    env.lightColor.copy(MOON);
    env.lightIntensity = moonIntensity;
  }

  env.zenith.copy(ZENITH_NIGHT).lerp(ZENITH_DAY, daylight).lerp(RAIN_SKY, rain * 0.75);
  env.horizon.copy(HORIZON_NIGHT).lerp(HORIZON_DAY, daylight).lerp(DUSK, twilight * 0.6).lerp(RAIN_HORIZON, rain * 0.8);
  env.below.copy(env.horizon).lerp(env.zenith, 0.5).multiplyScalar(0.86);
  env.fogColor.copy(env.horizon);

  env.hemiSky.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAY, daylight).lerp(DUSK, twilight * 0.35).lerp(RAIN_HORIZON, rain * 0.6);
  env.hemiGround.copy(HEMI_GROUND_NIGHT).lerp(HEMI_GROUND_DAY, daylight).lerp(RAIN_HORIZON, rain * 0.5);
  // a warm lift while the sun crosses the horizon keeps dusk readable
  env.hemiIntensity = 0.5 + 0.5 * daylight * (1 - 0.2 * rain) + 0.35 * twilight;
  env.ambient = 0.06 + 0.08 * daylight;

  env.fogNear = lerp(22, 16, rain);
  env.fogFar = lerp(70, 48, rain);
  env.sunGlow = smoothstep(-0.1, 0.05, elev) * (1 - 0.85 * rain);
  env.exposure = 1.0 + 0.1 * env.night;
}

/** Owns the lights and fog and pushes an EnvState into them. */
export class Lighting {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  readonly ambient: AmbientLight;
  readonly fog: Fog;

  constructor(scene: Scene, shadowSize: number) {
    this.sun = new DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -8.5;
    cam.right = cam.top = 8.5;
    cam.near = 2;
    cam.far = 70;
    cam.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2.5;
    this.hemi = new HemisphereLight('#bcd7ee', '#a08c6a', 1);
    this.ambient = new AmbientLight('#ffffff', 0.2);
    this.fog = new Fog('#d3e5ef', 22, 70);
    scene.add(this.sun, this.sun.target, this.hemi, this.ambient);
    scene.fog = this.fog;
  }

  /** `reach` stretches the haze when the camera sits farther away than usual (see `CameraRig.fogScale`). */
  apply(env: EnvState, reach = 1): void {
    this.sun.color.copy(env.lightColor);
    this.sun.intensity = env.lightIntensity;
    this.sun.position.copy(env.lightDir).multiplyScalar(30);
    this.sun.target.position.set(0, -0.5, 0);
    this.hemi.color.copy(env.hemiSky);
    this.hemi.groundColor.copy(env.hemiGround);
    this.hemi.intensity = env.hemiIntensity;
    this.ambient.intensity = env.ambient;
    this.fog.color.copy(env.fogColor);
    this.fog.near = env.fogNear * reach;
    this.fog.far = env.fogFar * reach;
  }
}
