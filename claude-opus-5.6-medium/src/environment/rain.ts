import {
  Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Mesh, MeshBasicMaterial,
  Object3D, BufferAttribute, RingGeometry, ShaderMaterial, Vector3,
} from 'three';
import { WIND_DIRECTION, type Climate } from '../core/climate';
import { lerp } from '../core/math';
import { pondFraction, rimFraction, rimRadius, surfaceHeight } from '../scene/terrain';

const CEILING = 6.4, FLOOR = -5.2, PARKED = -999;
const SPLASHES = 64;

/**
 * A fixed pool of drops. Each one falls until it meets the roof, a tree, the
 * ground, the pond or open air below, then returns to the clouds. When rain
 * eases, landed drops are parked rather than recycled, so it tapers off.
 */
export class Rain {
  readonly group = new Group();
  private offsets: Float32Array;
  private speeds: Float32Array;
  private attribute: InstancedBufferAttribute;
  private drops: Mesh;
  private splashes: InstancedMesh;
  private splashAge = new Float32Array(SPLASHES).fill(1);
  private splashAt = Array.from({ length: SPLASHES }, () => new Vector3());
  private nextSplash = 0;
  private dummy = new Object3D();
  private uniforms = {
    uFall: { value: new Vector3(0, -1, 0) }, uColor: { value: new Color() }, uOpacity: { value: 0.5 },
  };
  private splashMaterial = new MeshBasicMaterial({ color: '#dfeaf0', transparent: true, opacity: 0.45, depthWrite: false });
  private dayColor = new Color('#f1f8fb');
  private nightColor = new Color('#a9c0e6');

  constructor(private readonly count: number) {
    this.offsets = new Float32Array(count * 3).fill(PARKED);
    this.speeds = Float32Array.from({ length: count }, () => 0.85 + Math.random() * 0.3);

    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.attribute = new InstancedBufferAttribute(this.offsets, 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute('aOffset', this.attribute);
    geometry.instanceCount = count;

    this.drops = new Mesh(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 uFall;
        attribute vec3 aOffset;
        varying float vAlong;
        varying float vFade;
        void main() {
          // A streak along the fall direction, always turned to face the camera.
          vec3 head = (modelMatrix * vec4(aOffset, 1.0)).xyz;
          vec3 side = normalize(cross(uFall, cameraPosition - head));
          vec3 world = head - uFall * position.y * 0.44 + side * position.x * 0.0125;
          vAlong = position.y;
          vFade = smoothstep(-5.0, -2.2, aOffset.y) * smoothstep(6.4, 5.6, aOffset.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlong;
        varying float vFade;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity * vFade * (1.0 - vAlong));
          #include <colorspace_fragment>
        }`,
    }));
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 5;

    this.splashes = new InstancedMesh(new RingGeometry(0.72, 1, 14).rotateX(-Math.PI / 2), this.splashMaterial, SPLASHES);
    this.splashes.instanceMatrix.setUsage(DynamicDrawUsage);
    this.splashes.frustumCulled = false;
    this.splashes.renderOrder = 4;
    this.group.add(this.drops, this.splashes);
    this.group.visible = false;
  }

  /** Drops currently in the air; exposed for diagnostics. */
  get airborne(): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) if (this.offsets[i * 3 + 1] !== PARKED) n++;
    return n;
  }

  private spawn(i: number, slantX: number, slantZ: number, anywhere: boolean): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * rimRadius(angle) * 1.04;
    const y = anywhere ? lerp(0.5, CEILING, Math.random()) : CEILING - Math.random() * 0.6;
    // Start upwind, so slanted rain still covers the island evenly.
    this.offsets[i * 3] = Math.cos(angle) * radius - slantX * y;
    this.offsets[i * 3 + 1] = y;
    this.offsets[i * 3 + 2] = Math.sin(angle) * radius - slantZ * y;
  }

  update(climate: Climate, night: number): void {
    const { rain, wind, dt } = climate;
    const slant = wind * 0.75;
    const slantX = WIND_DIRECTION.x * slant, slantZ = WIND_DIRECTION.z * slant;
    const fallSpeed = climate.reducedMotion ? 5 : 8.5;
    const active = Math.round(this.count * rain * (climate.reducedMotion ? 0.5 : 1));
    let airborne = 0;

    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      if (this.offsets[k + 1] === PARKED) {
        // Staggered start: a dormant drop wakes at a random moment.
        if (i >= active || Math.random() > dt * 2.5) continue;
        this.spawn(i, slantX, slantZ, false);
      }
      const fall = fallSpeed * this.speeds[i] * dt;
      const x = (this.offsets[k] += slantX * fall);
      const y = (this.offsets[k + 1] -= fall);
      const z = (this.offsets[k + 2] += slantZ * fall);

      const surface = y < 5 ? surfaceHeight(x, z) : -Infinity;
      const landed = y <= surface;
      if (landed || y < FLOOR) {
        // Only drops arriving from above splash, not ones blown in under the rim.
        if (landed && y > surface - fall - 0.05 && rimFraction(x, z) < 0.94 && pondFraction(x, z) > 1.02) this.splash(x, surface, z);
        if (i < active) this.spawn(i, slantX, slantZ, false);
        else this.offsets[k + 1] = PARKED;
      }
      if (this.offsets[k + 1] !== PARKED) airborne++;
    }
    this.attribute.needsUpdate = true;

    let splashing = false;
    for (let i = 0; i < SPLASHES; i++) {
      const age = (this.splashAge[i] = Math.min(1, this.splashAge[i] + dt * 4));
      if (age < 1) splashing = true;
      this.dummy.position.copy(this.splashAt[i]);
      this.dummy.scale.setScalar(age < 1 ? 0.02 + Math.sin(age * Math.PI) * 0.055 : 0);
      this.dummy.updateMatrix();
      this.splashes.setMatrixAt(i, this.dummy.matrix);
    }
    this.splashes.instanceMatrix.needsUpdate = true;
    this.group.visible = airborne > 0 || splashing;

    this.uniforms.uFall.value.set(slantX, -1, slantZ).normalize();
    this.uniforms.uColor.value.lerpColors(this.dayColor, this.nightColor, night);
    this.uniforms.uOpacity.value = lerp(0.72, 0.6, night);
    this.splashMaterial.color.copy(this.uniforms.uColor.value);
  }

  private splash(x: number, y: number, z: number): void {
    if (this.splashAge[this.nextSplash] < 1) return;
    this.splashAt[this.nextSplash].set(x, y + 0.025, z);
    this.splashAge[this.nextSplash] = 0;
    this.nextSplash = (this.nextSplash + 1) % SPLASHES;
  }
}
