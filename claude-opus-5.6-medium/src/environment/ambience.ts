import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, MeshStandardMaterial, Object3D, Points, ShaderMaterial,
} from 'three';
import { WIND_DIRECTION, type Climate } from '../core/climate';
import { seeded, smoothstep } from '../core/math';
import { lump } from '../scene/sculpt';
import { groundHeight } from '../scene/terrain';

const PUFFS = 14, FIREFLIES = 16;

/** Small rewards: chimney smoke while someone is home, fireflies on dry nights. */
export class Ambience {
  readonly group = new Group();
  private smoke: InstancedMesh;
  private smokeMaterial = new MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.6, depthWrite: false });
  private cycle = 0;
  private dummy = new Object3D();
  private flies: Points;
  private uniforms = { uTime: { value: 0 }, uGlow: { value: 0 }, uScale: { value: 1 } };

  constructor(private readonly chimney: [number, number, number]) {
    this.smoke = new InstancedMesh(lump(0.2, 3, 0.15, 4, true), this.smokeMaterial, PUFFS);
    this.smoke.frustumCulled = false;
    this.smoke.raycast = () => {};

    const random = seeded(66);
    const homes: [number, number][] = [[4.0, 2.7], [1.0, 3.3], [-3.6, 0.3], [-2.0, 2.0], [1.4, -0.4], [4.4, 0.4]];
    const positions = new Float32Array(FIREFLIES * 3), seeds = new Float32Array(FIREFLIES);
    for (let i = 0; i < FIREFLIES; i++) {
      const [hx, hz] = homes[i % homes.length];
      const x = hx + (random() - 0.5) * 1.1, z = hz + (random() - 0.5) * 0.9;
      positions.set([x, groundHeight(x, z) + 0.35 + random() * 0.5, z], i * 3);
      seeds[i] = random() * 50;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    this.flies = new Points(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime, uScale;
        attribute float aSeed;
        varying float vPulse;
        void main() {
          vec3 p = position + 0.22 * vec3(sin(uTime * 0.5 + aSeed), 0.6 * sin(uTime * 0.8 + aSeed * 2.0), cos(uTime * 0.43 + aSeed * 1.3));
          vPulse = smoothstep(-0.3, 0.9, sin(uTime * 1.1 + aSeed * 3.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * 0.26 / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGlow;
        varying float vPulse;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 2.5) + smoothstep(0.3, 0.15, d);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.45), a * uGlow * (0.15 + 0.85 * vPulse));
          #include <colorspace_fragment>
        }`,
    }));
    this.flies.raycast = () => {};
    this.group.add(this.smoke, this.flies);
  }

  update(climate: Climate, night: number, cloud: Color, pixelsPerUnit: number): void {
    const { wind, lights } = climate;
    this.smoke.visible = lights > 0.02;
    if (this.smoke.visible) {
      this.cycle += climate.dt * 0.2 * climate.motion;
      this.smokeMaterial.color.copy(cloud);
      this.smokeMaterial.emissive.copy(cloud).multiplyScalar(0.25);
      const [x, y, z] = this.chimney;
      for (let i = 0; i < PUFFS; i++) {
        const age = (this.cycle + i / PUFFS) % 1;
        const drift = age * age * wind * 3.4;
        const curl = Math.sin(age * 9 + i) * 0.05 * age;
        this.dummy.position.set(x + WIND_DIRECTION.x * drift + curl, y + age * (1.7 - wind * 0.8), z + WIND_DIRECTION.z * drift + curl);
        this.dummy.scale.setScalar(Math.max(0.001, lights * (0.4 + age * 1.3) * smoothstep(0, 0.12, age) * smoothstep(1, 0.6, age)));
        this.dummy.updateMatrix();
        this.smoke.setMatrixAt(i, this.dummy.matrix);
      }
      this.smoke.instanceMatrix.needsUpdate = true;
    }

    const glow = smoothstep(0.6, 1, night) * smoothstep(0.35, 0, climate.rain);
    this.flies.visible = glow > 0.01;
    this.uniforms.uGlow.value = glow;
    this.uniforms.uScale.value = pixelsPerUnit;
    this.uniforms.uTime.value = climate.reducedMotion ? 2 : climate.time;
  }
}
