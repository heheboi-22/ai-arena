import * as THREE from 'three';
import { createRng } from '../utils/math';
import { isOverPondWater, rainLandingHeight } from '../scene/terrain';

export interface RainOptions {
  maxDrops: number;
  onPondHit?: (x: number, z: number, strength: number) => void;
}

interface Drop {
  x: number;
  y: number;
  z: number;
  prevY: number;
  speed: number;
  windFactor: number;
  active: boolean;
}

/** Shared world-space wind direction (x, z): left-to-right across the view. */
export const WIND_DIR = new THREE.Vector2(0.92, -0.392).normalize();

const SPAWN_HALF = 8.6;
const TOP_MIN = 7.4;
const TOP_MAX = 11.6;
const VOID_FLOOR = -5.6;
const MAX_SLANT = 5.4;

const vertexShader = /* glsl */ `
  attribute vec2 aCorner;
  attribute vec3 aHead;
  attribute vec3 aTail;
  uniform float uWidthFactor;
  varying float vT;

  void main() {
    vec4 mvHead = modelViewMatrix * vec4(aHead, 1.0);
    vec4 mvTail = modelViewMatrix * vec4(aTail, 1.0);
    vec3 axis = mvTail.xyz - mvHead.xyz;
    float len = length(axis);
    vec3 dir = len > 1e-5 ? axis / len : vec3(0.0, 1.0, 0.0);
    vec3 viewDir = normalize(-mvHead.xyz);
    vec3 side = cross(dir, viewDir);
    float sideLen = length(side);
    side = sideLen > 1e-4 ? side / sideLen : vec3(1.0, 0.0, 0.0);
    float width = uWidthFactor * max(5.0, -mvHead.z) * mix(1.0, 0.38, aCorner.y);
    vec4 mv = mix(mvHead, mvTail, aCorner.y);
    mv.xyz += side * aCorner.x * width;
    vT = aCorner.y;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vT;

  void main() {
    float alpha = uOpacity * smoothstep(0.0, 0.22, vT) * (1.0 - 0.72 * smoothstep(0.5, 1.0, vT));
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Pooled 3D rain. Every drop is simulated on the CPU so streaks genuinely
 * collide with the island top, terminate on the pond (spawning ripples), or
 * fall past the island and recycle below its rocky keel.
 */
export class RainSystem {
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly drops: Drop[];
  private readonly headArray: Float32Array;
  private readonly tailArray: Float32Array;
  private readonly headAttr: THREE.InstancedBufferAttribute;
  private readonly tailAttr: THREE.InstancedBufferAttribute;
  private readonly rng = createRng(4242);
  private readonly onPondHit?: (x: number, z: number, strength: number) => void;
  private activeCount = 0;

  constructor(options: RainOptions) {
    this.onPondHit = options.onPondHit;
    const n = options.maxDrops;
    this.drops = Array.from({ length: n }, () => ({
      x: 0,
      y: 0,
      z: 0,
      prevY: 0,
      speed: 12,
      windFactor: 1,
      active: false,
    }));
    this.headArray = new Float32Array(n * 3);
    this.tailArray = new Float32Array(n * 3);

    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute(
      'aCorner',
      new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, -0.5, 1, 0.5, 1], 2),
    );
    this.geometry.setIndex([0, 2, 1, 1, 2, 3]);
    this.headAttr = new THREE.InstancedBufferAttribute(this.headArray, 3);
    this.tailAttr = new THREE.InstancedBufferAttribute(this.tailArray, 3);
    this.headAttr.setUsage(THREE.DynamicDrawUsage);
    this.tailAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aHead', this.headAttr);
    this.geometry.setAttribute('aTail', this.tailAttr);
    this.geometry.instanceCount = 0;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#dceaf6') },
        uOpacity: { value: 0 },
        uWidthFactor: { value: 0.0012 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'rain';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  get visibleDropCount(): number {
    return this.activeCount;
  }

  private resetDrop(d: Drop, initialFill: boolean, wind: number): void {
    d.speed = 11.5 + this.rng() * 5.0;
    d.windFactor = 0.82 + this.rng() * 0.36;
    d.active = true;
    const upwindX = -WIND_DIR.x * wind * 3.6 * d.windFactor;
    const upwindZ = -WIND_DIR.y * wind * 3.6 * d.windFactor;
    d.x = (this.rng() * 2 - 1) * SPAWN_HALF + upwindX;
    d.z = (this.rng() * 2 - 1) * SPAWN_HALF + upwindZ;
    const top = TOP_MIN + this.rng() * (TOP_MAX - TOP_MIN);
    if (initialFill) {
      // Seed the whole column so rain fades in evenly instead of in a sheet.
      d.y = -2.0 + this.rng() * (top + 2.0);
    } else {
      d.y = top;
    }
    d.prevY = d.y;
  }

  private landingAt(x: number, z: number): number {
    const h = rainLandingHeight(x, z);
    return h === null ? VOID_FLOOR : h;
  }

  /**
   * @param rainAmount smoothed 0…1 weather amount
   * @param wind smoothed 0…1 wind strength
   * @param dt clamped delta time (seconds)
   * @param tint colour for the streaks (follows time of day / weather)
   */
  update(rainAmount: number, wind: number, dt: number, tint: THREE.Color): void {
    const desired = rainAmount <= 0.004 ? 0 : Math.max(1, Math.round(this.drops.length * rainAmount));
    const maxSlant = MAX_SLANT * Math.max(0, wind);

    for (let i = 0; i < desired; i++) {
      const d = this.drops[i];
      if (!d.active) {
        this.resetDrop(d, true, wind);
      }

      d.prevY = d.y;
      const horiz = maxSlant * d.windFactor;
      d.x += WIND_DIR.x * horiz * dt;
      d.z += WIND_DIR.y * horiz * dt;
      d.y -= d.speed * dt;

      const landing = this.landingAt(d.x, d.z);
      if (d.y <= landing) {
        // Only splash if we actually crossed the surface from above.
        if (d.prevY > landing && landing !== VOID_FLOOR && rainAmount > 0.15) {
          if (isOverPondWater(d.x, d.z, 0.02)) {
            this.onPondHit?.(d.x, d.z, 0.75 + this.rng() * 0.45);
          }
        }
        this.resetDrop(d, false, wind);
        d.prevY = d.y;
      }

      this.writeStreak(i, d, horiz);
    }

    // Park untouched drops for this frame.
    for (let i = desired; i < this.drops.length; i++) {
      const d = this.drops[i];
      d.active = false;
    }

    this.activeCount = desired;
    this.geometry.instanceCount = desired;
    this.mesh.visible = desired > 0;
    if (desired > 0) {
      this.headAttr.needsUpdate = true;
      this.tailAttr.needsUpdate = true;
      this.material.uniforms.uColor.value.copy(tint);
      this.material.uniforms.uOpacity.value = 0.64 * Math.min(1, rainAmount * 1.15);
    }
  }

  private writeStreak(i: number, d: Drop, horiz: number): void {
    const vx = WIND_DIR.x * horiz;
    const vz = WIND_DIR.y * horiz;
    const vy = -d.speed;
    const speed = Math.hypot(horiz, d.speed);
    const len = speed * 0.029;
    const inv = 1 / speed;
    const hx = d.x;
    const hy = d.y;
    const hz = d.z;
    const o = i * 3;
    this.headArray[o] = hx;
    this.headArray[o + 1] = hy;
    this.headArray[o + 2] = hz;
    this.tailArray[o] = hx - vx * inv * len;
    this.tailArray[o + 1] = hy - vy * inv * len;
    this.tailArray[o + 2] = hz - vz * inv * len;
  }
}
