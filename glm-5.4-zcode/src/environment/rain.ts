import {
  BufferAttribute,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { islandContains } from '../world/island';
import { mulberry32 } from '../util/math';
import type { WindField } from './wind';

const VERT = /* glsl */ `
  attribute vec3 aHead;
  attribute float aLen;
  attribute float aFade;
  // direction of travel, shared by every drop; streaks billboard around it
  uniform vec3 uVel;
  uniform float uWidth;
  varying float vT;
  varying float vFade;
  varying float vSide;

  void main() {
    vec3 axis = normalize((viewMatrix * vec4(uVel, 0.0)).xyz);
    vec3 side = cross(axis, vec3(0.0, 0.0, 1.0));
    float len = length(side);
    side = len > 0.01 ? side / len : vec3(1.0, 0.0, 0.0);
    vec3 head = (viewMatrix * vec4(aHead, 1.0)).xyz;
    float t = position.y + 0.5; // 0 at the leading end, 1 at the tail
    vec3 p = head - axis * (t * aLen) + side * (position.x * uWidth);
    vT = t;
    vFade = aFade;
    vSide = position.x;
    gl_Position = projectionMatrix * vec4(p, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vT;
  varying float vFade;
  varying float vSide;

  void main() {
    float lead = 1.0 - vT;
    float alpha = (0.12 + 0.88 * lead * lead) * (1.0 - vSide * vSide) * vFade * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Sphere the rain must not fall through: roofs, the mill, tree crowns. */
export interface Blocker {
  x: number;
  y: number;
  z: number;
  r: number;
}

const SPAWN_MIN = 6;
const SPAWN_RANGE = 4;
const KILL_Y = -9.5;
const AREA = 5.5;
const WIND_PUSH = 5.5;

/**
 * A fixed pool of rain streaks. Each drop is one instance of a camera-facing
 * quad stretched along its velocity; the pool is created once and recycled in
 * place, so toggling rain never allocates or leaks anything.
 *
 * Drops that reach the island, a roof or a tree crown are respawned above the
 * cloud, and new drops are aimed upwind so the shower stays over the island
 * no matter how hard the wind blows.
 */
export class Rain {
  readonly mesh: Mesh;
  private readonly count: number;
  private readonly heads: InstancedBufferAttribute;
  private readonly lens: InstancedBufferAttribute;
  // x, y, z, fall speed, streak length, age
  private readonly drops: Float32Array;
  private readonly material: ShaderMaterial;
  private readonly rng = mulberry32(77);
  private readonly vel = new Vector3();
  private blockers: Blocker[] = [];

  constructor(count: number) {
    this.count = count;
    const base = new PlaneGeometry(2, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(base.getIndex());
    geometry.setAttribute('position', base.getAttribute('position') as BufferAttribute);
    this.heads = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.lens = new InstancedBufferAttribute(new Float32Array(count), 1);
    const fades = new InstancedBufferAttribute(new Float32Array(count), 1);
    for (const attr of [this.heads, this.lens]) attr.setUsage(DynamicDrawUsage);
    for (let i = 0; i < count; i++) fades.setX(i, 0.6 + this.rng() * 0.4);
    geometry.setAttribute('aHead', this.heads);
    geometry.setAttribute('aLen', this.lens);
    geometry.setAttribute('aFade', fades);
    geometry.instanceCount = count;

    this.drops = new Float32Array(count * 6);
    // start mid-fall so the first frame of rain is already a full shower
    for (let i = 0; i < count; i++) {
      this.respawn(i, null);
      this.drops[i * 6 + 1] = 1 + this.rng() * 9;
      this.drops[i * 6 + 5] = 1;
      this.write(i);
    }

    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      // a streak is a thin billboard built in view space; either winding may
      // face the camera depending on the fall direction, so cull neither side
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uVel: { value: new Vector3(0, -1, 0) },
        uWidth: { value: 0.022 },
        uColor: { value: new Color('#c7dcf5') },
        uOpacity: { value: 0 },
      },
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = 'rain';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
  }

  setBlockers(blockers: Blocker[]): void {
    this.blockers = blockers;
  }

  /** `intensity` is the smoothed rain blend (0..1). */
  update(dt: number, wind: WindField, intensity: number): void {
    this.mesh.visible = intensity > 0.002;
    if (!this.mesh.visible) return;
    this.material.uniforms.uOpacity.value = intensity * 0.6;

    const vx = wind.direction.x * wind.strength * WIND_PUSH;
    const vz = wind.direction.z * wind.strength * WIND_PUSH;
    this.vel.set(vx, -9.5, vz).normalize();
    (this.material.uniforms.uVel.value as Vector3).copy(this.vel);

    const d = this.drops;
    const step = Math.min(dt, 0.05);
    for (let i = 0; i < this.count; i++) {
      const k = i * 6;
      d[k] += vx * step;
      d[k + 1] -= d[k + 3] * step;
      d[k + 2] += vz * step;
      d[k + 5] += step;
      const y = d[k + 1];
      if (y < KILL_Y || (y < 1.6 && this.hitsSomething(d[k], y, d[k + 2]))) {
        this.respawn(i, wind);
      }
      this.write(i);
    }
    this.heads.needsUpdate = true;
    this.lens.needsUpdate = true;
  }

  private hitsSomething(x: number, y: number, z: number): boolean {
    if (islandContains(x, y, z)) return true;
    for (const b of this.blockers) {
      const dy = y - b.y;
      if (dy > b.r || dy < -b.r) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dy * dy + dz * dz < b.r * b.r) return true;
    }
    return false;
  }

  private respawn(i: number, wind: WindField | null): void {
    const k = i * 6;
    const speed = 8.5 + this.rng() * 4;
    const y = SPAWN_MIN + this.rng() * SPAWN_RANGE;
    // land somewhere over the island: start upwind by the drift the fall will incur
    const strength = wind ? wind.strength : 0;
    const dirX = wind ? wind.direction.x : 0;
    const dirZ = wind ? wind.direction.z : 0;
    const drift = (y / speed) * WIND_PUSH * strength;
    this.drops[k] = (this.rng() - 0.5) * AREA * 2 - dirX * drift;
    this.drops[k + 1] = y;
    this.drops[k + 2] = (this.rng() - 0.5) * AREA * 2 - dirZ * drift;
    this.drops[k + 3] = speed;
    this.drops[k + 4] = 0.3 + this.rng() * 0.25;
    this.drops[k + 5] = 0;
  }

  private write(i: number): void {
    const k = i * 6;
    this.heads.setXYZ(i, this.drops[k], this.drops[k + 1], this.drops[k + 2]);
    // streaks grow in over their first third of a second instead of popping on
    this.lens.setX(i, this.drops[k + 4] * Math.min(1, this.drops[k + 5] / 0.3));
  }
}
