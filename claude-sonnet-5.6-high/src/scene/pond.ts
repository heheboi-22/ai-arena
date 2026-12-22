/** Water with pooled shader ripples, plus dock, lilies, reeds and a duck. */
import * as THREE from 'three';
import { LEAN_AXIS, WIND_DIR } from '../environment/wind';
import { createRng, TAU } from '../math';
import { Builder } from './kit';
import { heightAt, POND, pondPoint, WATER_LEVEL } from './terrain';
import type { Animated, Frame } from './types';

const RIPPLE_COUNT = 28;
const RIPPLE_LIFE = 1.25;

export interface Pond extends Animated {
  group: THREE.Group;
  /** Starts a ripple at a world position, recycling the oldest slot. */
  addRipple(x: number, z: number, strength?: number): void;
  activeRipples(): number;
}

function createWater(skyTint: THREE.Color) {
  const RINGS = 16;
  const SEG = 72;
  const positions: number[] = [];
  const shore: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= RINGS; r++) {
    for (let s = 0; s < SEG; s++) {
      const d = (r / RINGS) * 1.02;
      const [x, z] = pondPoint((s / SEG) * TAU, d);
      positions.push(x, WATER_LEVEL, z);
      shore.push(d);
    }
  }
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEG; s++) {
      const a = r * SEG + s;
      const b = r * SEG + ((s + 1) % SEG);
      const c = a + SEG;
      const d = b + SEG;
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const ripples = Array.from({ length: RIPPLE_COUNT }, () => new THREE.Vector4(0, 0, 1, 0));
  const uniforms = {
    uRipples: { value: ripples },
    uFlow: { value: new THREE.Vector2() },
    uChop: { value: 0.3 },
    uSky: { value: skyTint },
    uFoam: { value: 1 },
  };

  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.05 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float shore;\nvarying float vShore;\nvarying vec2 vPlane;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvShore = shore;\nvPlane = position.xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vShore;
        varying vec2 vPlane;
        uniform vec4 uRipples[${RIPPLE_COUNT}];
        uniform vec2 uFlow;
        uniform float uChop;
        uniform vec3 uSky;
        uniform float uFoam;
        float rippleLight;
        vec2 rippleSlope;
        void computeRipples() {
          rippleLight = 0.0;
          rippleSlope = vec2(0.0);
          for (int i = 0; i < ${RIPPLE_COUNT}; i++) {
            vec4 r = uRipples[i];
            if (r.z >= 1.0) continue;
            vec2 offset = vPlane - r.xy;
            float dist = length(offset);
            float radius = 0.03 + r.z * 0.36;
            float outer = (dist - radius) / 0.02;
            float inner = (dist - radius * 0.55) / 0.018;
            float fade = (1.0 - r.z) * r.w;
            float ring = exp(-outer * outer) + 0.6 * exp(-inner * inner);
            rippleLight += ring * fade;
            rippleSlope += (offset / max(dist, 0.001)) * (-outer * exp(-outer * outer)) * fade;
          }
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        computeRipples();
        vec3 deep = vec3(0.055, 0.19, 0.27);
        vec3 shallow = vec3(0.21, 0.45, 0.48);
        diffuseColor.rgb = mix(deep, shallow, smoothstep(0.25, 0.92, vShore));
        vec2 flow = vPlane - uFlow;
        float streak = sin(flow.x * 9.0 + sin(flow.y * 7.0) * 1.6) * sin(flow.y * 11.0 + flow.x * 3.0);
        diffuseColor.rgb += smoothstep(0.72, 1.0, streak) * (0.04 + uChop * 0.09);
        float foam = smoothstep(0.83, 0.9, vShore + 0.015 * sin(vPlane.x * 14.0 + vPlane.y * 11.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.78, 0.76), foam * 0.6 * uFoam);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 p = vPlane - uFlow;
        vec2 slope = vec2(cos(p.x * 6.0 + p.y * 3.0) + cos(p.x * 11.0 - p.y * 5.0),
                          cos(p.y * 7.0 - p.x * 2.0) + cos(p.y * 12.0 + p.x * 6.0)) * (0.012 + uChop * 0.05);
        slope += rippleSlope * 0.9;
        normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float fresnel = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += uSky * (0.035 + 0.3 * fresnel);
        totalEmissiveRadiance += (uSky * 0.7 + 0.22) * min(rippleLight, 1.2) * 0.75;`,
      );
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return { mesh, uniforms, ripples };
}

function createShoreDecor(): THREE.Mesh {
  const b = new Builder();
  const rng = createRng(41);

  // Stones round the shore.
  for (const a of [0.15, 0.45, 1.05, 1.9, 2.15, 3.9, 4.2, 5.0, 5.3, 5.75]) {
    const [x, z] = pondPoint(a, 1.02 + rng() * 0.06);
    const r = 0.1 + rng() * 0.11;
    b.blob(r, rng() > 0.5 ? '#c3bbae' : '#a9a299', { pos: [x, heightAt(x, z) + r * 0.25, z], scale: [1.2, 0.7, 1], shade: 0.1 }, 0, 0.35);
  }

  // Little jetty reaching in from the path side.
  const startX = 0.48;
  const endX = 1.32;
  const z = 1.9;
  const deckY = WATER_LEVEL + 0.19;
  for (let x = startX; x <= endX; x += 0.14) {
    b.block(0.12, 0.05, 0.5, '#b88457', { pos: [x, deckY, z + (rng() - 0.5) * 0.02], shade: 0.16 }, 0.012);
  }
  for (const x of [0.95, endX]) {
    for (const side of [-0.22, 0.22]) b.cylinder(0.04, 0.045, 0.5, 6, '#7a5238', { pos: [x, deckY - 0.13, z + side] });
  }
  return b.build();
}

function createLilies(): THREE.Mesh {
  const b = new Builder();
  const pads: [a: number, d: number, size: number, flower: boolean][] = [
    [0.7, 0.58, 0.17, true],
    [0.95, 0.7, 0.11, false],
    [0.35, 0.66, 0.12, false],
    [4.6, 0.6, 0.15, false],
    [4.95, 0.66, 0.1, true],
  ];
  for (const [a, d, size, flower] of pads) {
    const [x, z] = pondPoint(a, d);
    b.add(new THREE.CylinderGeometry(size, size, 0.016, 12, 1, false, 0.5, TAU - 0.6), '#6c9c55', {
      pos: [x, WATER_LEVEL + 0.012, z],
      rot: [0, a * 2, 0],
    });
    if (flower) {
      for (let i = 0; i < 6; i++) {
        const t = (i / 6) * TAU;
        b.add(new THREE.ConeGeometry(0.035, 0.11, 4), '#f6c9cc', {
          pos: [x + Math.cos(t) * 0.04, WATER_LEVEL + 0.06, z + Math.sin(t) * 0.04],
          rot: [Math.sin(t) * 0.8, 0, -Math.cos(t) * 0.8],
        });
      }
      b.blob(0.03, '#f4cb55', { pos: [x, WATER_LEVEL + 0.06, z] });
    }
  }
  return b.build(undefined, { cast: false });
}

function createReeds() {
  const rng = createRng(53);
  const spots: [a: number, d: number][] = [
    [5.55, 0.96],
    [5.72, 1.06],
    [0.05, 0.98],
    [5.35, 1.04],
    [1.55, 1.02],
  ];
  return spots.map(([a, d]) => {
    const [x, z] = pondPoint(a, d);
    const b = new Builder();
    for (let i = 0; i < 5; i++) {
      const ox = (rng() - 0.5) * 0.22;
      const oz = (rng() - 0.5) * 0.22;
      const h = 0.32 + rng() * 0.3;
      b.cylinder(0.008, 0.016, h, 4, '#7d9c4e', { pos: [ox, h / 2, oz], rot: [(rng() - 0.5) * 0.2, 0, (rng() - 0.5) * 0.2] });
      if (i < 2) b.cylinder(0.028, 0.028, 0.13, 6, '#8a5b3b', { pos: [ox, h, oz] });
    }
    const mesh = b.build(undefined, { cast: false });
    mesh.position.set(x, heightAt(x, z) - 0.03, z);
    return { mesh, phase: rng() * TAU };
  });
}

function createDuck(): THREE.Group {
  const b = new Builder();
  b.blob(0.15, '#fbf2dc', { pos: [0, 0.06, -0.02], scale: [1, 0.66, 1.5] }, 1, 0.08);
  b.add(new THREE.ConeGeometry(0.08, 0.2, 5), '#f3e6c9', { pos: [0, 0.13, -0.25], rot: [-0.9, 0, 0] });
  for (const side of [-1, 1]) b.blob(0.08, '#efe2c4', { pos: [side * 0.12, 0.09, -0.02], scale: [0.45, 0.7, 1.4] }, 1, 0.05);
  b.cylinder(0.04, 0.06, 0.14, 7, '#fbf2dc', { pos: [0, 0.15, 0.13], rot: [0.3, 0, 0] });
  b.blob(0.078, '#fbf2dc', { pos: [0, 0.24, 0.165] }, 1, 0.05);
  b.add(new THREE.ConeGeometry(0.045, 0.13, 5), '#ee9b3d', { pos: [0, 0.225, 0.275], rot: [Math.PI / 2, 0, 0], scale: [1.2, 1, 0.7] });
  for (const side of [-1, 1]) b.box(0.018, 0.022, 0.018, '#3a332c', { pos: [side * 0.052, 0.262, 0.215] });
  const duck = new THREE.Group();
  duck.add(b.build());
  duck.scale.setScalar(1.05);
  return duck;
}

export function createPond(skyTint: THREE.Color): Pond {
  const group = new THREE.Group();
  const water = createWater(skyTint);
  const reeds = createReeds();
  const duck = createDuck();
  group.add(water.mesh, createShoreDecor(), createLilies(), duck, ...reeds.map((r) => r.mesh));

  let next = 0;
  let pending = 0;
  let duckPhase = 0.6;
  let duckWake = 0;
  let reedPhase = 0;
  const rng = createRng(97);

  const addRipple = (x: number, z: number, strength = 1) => {
    water.ripples[next].set(x, z, 0, strength);
    next = (next + 1) % RIPPLE_COUNT;
  };

  const placeDuck = () => {
    const at = (t: number) => pondPoint(t, 0.36 + 0.08 * Math.sin(t * 3));
    const [x, z] = at(duckPhase);
    // Keep the duck clear of the jetty on the path side.
    const px = Math.max(x, POND.x - 0.42);
    const [nx, nz] = at(duckPhase + 0.05);
    duck.position.set(px, WATER_LEVEL - 0.015, z);
    duck.rotation.y = Math.atan2(Math.max(nx, POND.x - 0.42) - px, nz - z);
  };

  return {
    group,
    addRipple,
    activeRipples: () => water.ripples.filter((r) => r.z < 1).length,
    update(f: Frame) {
      for (const r of water.ripples) if (r.z < 1) r.z = Math.min(1, r.z + f.dt / RIPPLE_LIFE);

      // Steady rain ripples, on top of those from drops that land in the pond.
      pending = Math.min(pending + f.dt * 14 * f.rain, 3);
      while (pending >= 1) {
        pending -= 1;
        const [x, z] = pondPoint(rng() * TAU, Math.sqrt(rng()) * 0.82);
        addRipple(x, z, 0.55 + rng() * 0.45);
      }

      const flow = water.uniforms.uFlow.value;
      flow.x += WIND_DIR.x * f.wind * f.dt * 0.35;
      flow.y += WIND_DIR.z * f.wind * f.dt * 0.35;
      water.uniforms.uChop.value = f.wind;
      water.uniforms.uFoam.value = 1 - f.night * 0.7;

      // The duck paddles on its own; wind only ruffles the water.
      duckPhase += f.dt * 0.16 * f.motion;
      placeDuck();
      duck.position.y += Math.sin(f.elapsed * 2.1) * 0.008 * f.motion;
      duckWake += f.dt * f.motion;
      if (duckWake > 1.6) {
        duckWake = 0;
        addRipple(duck.position.x, duck.position.z, 0.3);
      }

      reedPhase += f.dt * (1.4 + 3 * f.wind);
      for (const reed of reeds) {
        const lean = f.wind * (0.16 + 0.13 * Math.sin(reedPhase + reed.phase));
        reed.mesh.quaternion.setFromAxisAngle(LEAN_AXIS, lean * (f.motion ? 1 : 0.5));
      }
    },
  };
}
