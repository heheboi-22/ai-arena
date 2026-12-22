import { CustomToneMapping, Group, PCFShadowMap, Scene, ShaderChunk, WebGLRenderer } from 'three';
import { Climate } from './core/climate';
import type { Store } from './core/state';
import { Ambience } from './environment/ambience';
import { Clouds } from './environment/clouds';
import { Daylight } from './environment/daylight';
import { Rain } from './environment/rain';
import { CameraRig, type Insets } from './interaction/cameraRig';
import { HouseTap } from './interaction/houseTap';
import { buildDetails } from './scene/details';
import { House } from './scene/house';
import { Island } from './scene/island';
import { Materials } from './scene/materials';
import { Pond } from './scene/pond';
import { Trees } from './scene/trees';
import { Windmill } from './scene/windmill';

/** Longest simulated step; returning from a hidden tab never causes a jump. */
const MAX_STEP = 1 / 20;

/**
 * Paint-like tone curve: a soft exponential shoulder with a slight easing of
 * saturation. Stock curves either greyed the cream walls or oversaturated dusk.
 */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    color = 1.0 - exp( - color * toneMappingExposure );
    float luma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
    return mix( vec3( luma ), color, 0.88 );
  }`,
);

/** Owns the renderer and the frame loop, and wires state into the scene. */
export class World {
  readonly rig: CameraRig;
  readonly climate: Climate;
  readonly renderer: WebGLRenderer;
  readonly rain: Rain;
  private scene = new Scene();
  private daylight: Daylight;
  private house: House;
  private updaters: (() => void)[];
  private tap: HouseTap;
  private last = 0;
  private pixelRatio: number;
  private slowTime = 0;

  constructor(canvas: HTMLCanvasElement, private readonly store: Store) {
    const compact = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(devicePixelRatio, compact ? 1.75 : 2);
    this.renderer.toneMapping = CustomToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.climate = new Climate(store.get());
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    const applyMotion = () => { this.climate.reducedMotion = motionQuery.matches; };
    motionQuery.addEventListener('change', applyMotion);
    applyMotion();

    const materials = new Materials();
    const island = new Island(materials);
    const windmill = new Windmill(materials);
    const trees = new Trees(materials);
    const pond = new Pond(materials);
    const clouds = new Clouds();
    this.house = new House(materials);
    this.daylight = new Daylight(compact ? 1024 : 2048);
    this.rain = new Rain(compact ? 420 : 720);
    const ambience = new Ambience(this.house.chimneyTop());

    const solids = new Group();
    solids.add(island.group, this.house.group, windmill.group, trees.group, pond.group, buildDetails(materials));
    this.scene.add(this.daylight.dome, this.daylight.group, solids, clouds.group, this.rain.group, ambience.group);

    this.rig = new CameraRig(canvas);
    this.tap = new HouseTap(canvas, this.rig.camera, solids, this.house.group, () => store.toggleLights());

    // Nudge the house whenever its lights change, whichever control did it.
    let lights = store.get().lights;
    store.subscribe((state) => {
      if (state.lights !== lights) this.house.nudge();
      lights = state.lights;
    });

    const { climate, daylight, rig } = this;
    this.updaters = [
      () => daylight.update(climate),
      () => materials.update(climate),
      () => island.update(climate),
      () => windmill.update(climate),
      () => trees.update(climate),
      () => pond.update(climate, daylight.mood.mid),
      () => clouds.update(climate, daylight.mood.cloud, rig.camera.position),
      () => this.rain.update(climate, daylight.night),
      () => this.house.update(climate, daylight.night),
      () => ambience.update(climate, daylight.night, daylight.mood.cloud, rig.pixelsPerUnit * this.pixelRatio),
    ];
  }

  start(): void {
    this.last = performance.now();
    this.renderer.setAnimationLoop(this.frame);
  }

  resize(width: number, height: number, insets: Insets): void {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.rig.layout(width, height, insets);
  }

  private frame = (now: number): void => {
    const elapsed = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const dt = Math.min(elapsed, MAX_STEP);
    this.climate.update(dt, this.store.get());
    this.rig.update(dt);
    this.daylight.dome.position.copy(this.rig.camera.position);
    for (const update of this.updaters) update();
    this.tap.update();
    this.renderer.render(this.scene, this.rig.camera);
    this.adapt(elapsed);
  };

  /** Trade resolution for smoothness on devices that stay below ~40 fps. */
  private adapt(elapsed: number): void {
    if (elapsed > 0.25) return;
    this.slowTime = elapsed > 1 / 40 ? this.slowTime + elapsed : Math.max(0, this.slowTime - elapsed * 2);
    if (this.slowTime < 2 || this.pixelRatio <= 1) return;
    this.slowTime = 0;
    this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
    this.renderer.setPixelRatio(this.pixelRatio);
  }
}
