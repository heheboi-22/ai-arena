import * as THREE from 'three';
import { LAYOUT } from '../scene/layout';

const LIFETIME = 1.1;

export interface Ripples {
  mesh: THREE.InstancedMesh;
  /** Start a ripple at a point on the pond, reusing the oldest slot if all are busy. */
  spawn(x: number, z: number): void;
  update(dt: number, opacity: number, color: THREE.Color): void;
}

const vertexShader = /* glsl */ `
attribute float aAge;
varying float vAge;
void main() {
  vAge = aAge;
  float scale = mix(0.04, 0.3, sqrt(clamp(aAge, 0.0, 1.0)));
  vec3 p = vec3(position.x * scale, position.y, position.z * scale);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAge;
void main() {
  if (vAge >= 1.0) discard;
  float a = pow(1.0 - vAge, 1.6) * uOpacity;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}
`;

/** Pooled, instanced rings on the pond: one draw call, no per-frame allocation. */
export function createRipples(capacity: number): Ripples {
  const geometry = new THREE.RingGeometry(0.86, 1, 28, 1);
  geometry.rotateX(-Math.PI / 2);
  const ages = new Float32Array(capacity).fill(1);
  const ageAttr = new THREE.InstancedBufferAttribute(ages, 1);
  ageAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aAge', ageAttr);

  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#e6f0f6') }, uOpacity: { value: 0 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.name = 'ripples';

  const m = new THREE.Matrix4();
  for (let i = 0; i < capacity; i++) mesh.setMatrixAt(i, m.makeTranslation(0, -100, 0));
  let cursor = 0;
  let live = 0;

  return {
    mesh,
    spawn(x, z) {
      // Prefer a finished slot; otherwise recycle round-robin.
      let slot = -1;
      for (let k = 0; k < capacity; k++) {
        const i = (cursor + k) % capacity;
        if (ages[i] >= 1) {
          slot = i;
          break;
        }
      }
      if (slot < 0) slot = cursor;
      cursor = (slot + 1) % capacity;
      ages[slot] = 0;
      const s = 0.8 + Math.random() * 0.5;
      m.makeScale(s, 1, s).setPosition(x, LAYOUT.waterLevel + 0.005, z);
      mesh.setMatrixAt(slot, m);
      mesh.instanceMatrix.needsUpdate = true;
    },
    update(dt, opacity, color) {
      live = 0;
      for (let i = 0; i < capacity; i++) {
        if (ages[i] < 1) {
          ages[i] = Math.min(1, ages[i] + dt / LIFETIME);
          live++;
        }
      }
      ageAttr.needsUpdate = true;
      material.uniforms.uOpacity.value = opacity;
      (material.uniforms.uColor.value as THREE.Color).copy(color);
      mesh.visible = live > 0;
    },
  };
}