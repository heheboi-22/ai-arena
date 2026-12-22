import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, SphereGeometry,
  TorusGeometry,
} from 'three';
import type { Climate } from '../core/climate';
import { seeded } from '../core/math';
import { PALETTE, type Materials } from './materials';
import { lump, Sculpt, vary } from './sculpt';
import { groundHeight, POND, pondRadius } from './terrain';

const RIPPLE_GLSL = /* glsl */ `
uniform float uTime, uRain, uWind, uPhase;
uniform vec3 uSky;
varying vec2 vPond;
varying float vShore;

vec3 hash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q) * 43758.5453);
}

// Expanding rings, one per grid cell; each cell re-rolls its centre every cycle.
// xy = surface slope, z = ring brightness.
vec3 rainRings(vec2 p, float t) {
  vec3 sum = vec3(0.0);
  vec2 cell = floor(p);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = cell + vec2(float(i), float(j));
    float cycle = t + hash3(id).x;
    float age = fract(cycle);
    vec3 roll = hash3(id + floor(cycle) * 17.0);
    vec2 d = p - id - 0.2 - roll.xy * 0.6;
    float dist = length(d);
    float ring = exp(-pow((dist - age * 0.85) * 15.0, 2.0)) * (1.0 - age) * smoothstep(0.0, 0.08, age);
    ring *= step(roll.z, uRain * 0.92);
    sum += vec3(d / max(dist, 0.001) * ring, ring);
  }
  return sum;
}
`;

export class Pond {
  readonly group = new Group();
  private boat: Mesh;
  private uniforms = {
    uTime: { value: 0 }, uRain: { value: 0 }, uWind: { value: 0 }, uPhase: { value: 0 }, uSky: { value: new Color() },
  };

  constructor(materials: Materials) {
    this.group.position.set(POND.x, POND.level, POND.z);
    this.group.add(this.buildWater(), this.buildShore(materials), this.buildDock(materials));
    this.boat = this.buildBoat(materials);
    this.group.add(this.boat);
  }

  private buildWater(): Mesh {
    const rings = 14, segments = 72;
    const positions: number[] = [], shore: number[] = [], index: number[] = [];
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s < segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        const d = pondRadius(a) * 1.1 * (r / rings);
        positions.push(Math.cos(a) * d, 0, Math.sin(a) * d);
        shore.push((r / rings) * 1.1);
        if (r < rings) {
          const i = r * segments + s, j = r * segments + ((s + 1) % segments);
          index.push(i, j, i + segments, j, j + segments, i + segments);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('aShore', new BufferAttribute(new Float32Array(shore), 1));
    geometry.setIndex(index);
    geometry.computeVertexNormals();

    const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, transparent: true, opacity: 0.93 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aShore;\nvarying vec2 vPond;\nvarying float vShore;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPond = position.xz;\nvShore = aShore;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${RIPPLE_GLSL}`)
        .replace('#include <color_fragment>', /* glsl */ `
          vec3 rings = vec3(0.0);
          if (uRain > 0.01) rings = rainRings(vPond * 2.6, uTime * 0.95) + rainRings(vPond * 3.7 + 9.0, uTime * 1.25) * 0.7;
          float wobble = 0.018 * sin(vPond.x * 9.0 + uPhase * 1.2) + 0.014 * sin(vPond.y * 13.0 - uPhase);
          float edge = vShore + wobble;
          vec3 water = mix(vec3(0.075, 0.21, 0.27), vec3(0.17, 0.39, 0.42), smoothstep(0.25, 0.9, edge));
          water = mix(water, vec3(0.42, 0.62, 0.58), smoothstep(0.82, 1.02, edge));
          float glint = sin(vPond.x * 5.0 + vPond.y * 11.0 + uPhase * 1.4) * sin(vPond.y * 17.0 - vPond.x * 3.0 + uPhase * 0.8);
          water += 0.10 * smoothstep(0.55, 0.95, glint) * (0.25 + uWind);
          water = mix(water, vec3(0.8, 0.86, 0.82), 0.55 * smoothstep(0.035, 0.0, abs(edge - 0.97)));
          water += rings.z * 0.36;
          diffuseColor.rgb = water;`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          vec2 slope = rings.xy * 0.5 + uWind * 0.07 * vec2(
            cos(vPond.x * 7.0 + vPond.y * 3.0 - uPhase * 1.7),
            cos(vPond.y * 9.0 - vPond.x * 2.0 - uPhase * 1.3));
          normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          // Cheap sky reflection: stronger at grazing angles.
          float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          totalEmissiveRadiance += uSky * (0.05 + 0.5 * pow(1.0 - facing, 3.0));`);
    };
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildShore(materials: Materials): Mesh {
    const s = new Sculpt(), random = seeded(8);
    const ground = (x: number, z: number) => groundHeight(x + POND.x, z + POND.z) - POND.level;
    const count = 46;
    for (let i = 0; i < count; i++) {
      const a = ((i + random() * 0.7) / count) * Math.PI * 2;
      // Leave the shore open where the dock lands.
      if (Math.abs(Math.PI - a) < 0.3) continue;
      const size = 0.055 + random() ** 2 * 0.13;
      const d = pondRadius(a) * (1.06 + random() * 0.08);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      s.add(lump(size, 1, 0.35, i), vary(random() > 0.45 ? PALETTE.stone : PALETTE.rockLight, random, 0.07), {
        at: [x, ground(x, z) + size * 0.2, z], rotate: [0, random() * 6, 0], scale: [1.25, 0.72, 1],
      });
    }
    // Reeds on the far shore.
    for (const [angle, blades] of [[-0.5, 9], [-0.85, 7], [2.45, 6]] as const) {
      const d = pondRadius(angle) * 0.97;
      for (let i = 0; i < blades; i++) {
        const x = Math.cos(angle) * d + (random() - 0.5) * 0.32, z = Math.sin(angle) * d + (random() - 0.5) * 0.22;
        const h = 0.3 + random() * 0.32;
        const tilt: [number, number, number] = [(random() - 0.5) * 0.3, 0, (random() - 0.5) * 0.3];
        s.add(new CylinderGeometry(0.006, 0.018, h, 4), PALETTE.pineLight, { at: [x, h / 2 - 0.06, z], rotate: tilt });
        if (i % 2) s.add(new CylinderGeometry(0.024, 0.024, 0.11, 6), PALETTE.woodDark, { at: [x - Math.sin(tilt[2]) * h * 0.4, h * 0.88 - 0.04, z + Math.sin(tilt[0]) * h * 0.4], rotate: tilt });
      }
    }
    // Lily pads with a wedge cut out.
    const pad = new Shape();
    pad.moveTo(0, 0);
    pad.absarc(0, 0, 1, 0.3, Math.PI * 2 - 0.3, false);
    pad.lineTo(0, 0);
    const pads: [number, number, number][] = [[0.75, 0.42, 0.15], [0.98, 0.24, 0.11], [0.52, 0.62, 0.1], [-0.35, -0.62, 0.12]];
    pads.forEach(([x, z, r], i) => {
      s.add(new ShapeGeometry(pad, 10), i % 2 ? PALETTE.leaf : PALETTE.pineLight, { at: [x, 0.014, z], rotate: [-Math.PI / 2, 0, i * 1.8], scale: r });
      if (i % 3 === 0) s.add(lump(0.05, 1, 0.3, i), PALETTE.flowerPink, { at: [x, 0.04, z], scale: [1, 0.8, 1] });
    });
    return s.mesh(materials.matte);
  }

  private buildDock(materials: Materials): Mesh {
    const s = new Sculpt(), random = seeded(31);
    for (let i = 0; i < 8; i++) {
      s.block([0.125, 0.045, 0.5 + random() * 0.05], vary(PALETTE.woodLight, random, 0.06), {
        at: [-1.82 + i * 0.137, 0.16, 0.02 + (random() - 0.5) * 0.02], rotate: [0, (random() - 0.5) * 0.05, 0],
      }, 0.012);
    }
    for (const z of [-0.2, 0.24]) {
      s.box([1.05, 0.05, 0.05], PALETTE.wood, { at: [-1.34, 0.115, z] });
      for (const x of [-1.35, -0.86]) s.add(new CylinderGeometry(0.035, 0.042, 0.62, 7), PALETTE.woodDark, { at: [x, 0.02, z * 1.16] });
    }
    return s.mesh(materials.matte);
  }

  private buildBoat(materials: Materials): Mesh {
    const s = new Sculpt();
    // Hull: the lower half of an ellipsoid, a sunken floor and a painted rim.
    s.add(new SphereGeometry(1, 16, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), PALETTE.roof, { at: [0, 0.075, 0], scale: [0.36, 0.12, 0.155] });
    s.add(new CircleGeometry(1, 16), PALETTE.wood, { at: [0, 0.055, 0], rotate: [-Math.PI / 2, 0, 0], scale: [0.35, 0.15, 1] });
    s.add(new TorusGeometry(1, 0.1, 5, 20), PALETTE.flowerWhite, { at: [0, 0.08, 0], rotate: [-Math.PI / 2, 0, 0], scale: [0.35, 0.15, 0.2] });
    for (const x of [-0.12, 0.1]) s.box([0.07, 0.02, 0.27], PALETTE.woodLight, { at: [x, 0.075, 0] });
    s.box([0.5, 0.018, 0.022], PALETTE.wood, { at: [0, 0.1, 0.07], rotate: [0, 0.3, 0.05] });
    const boat = s.mesh(materials.matte);
    boat.position.set(-0.32, 0, 0.42);
    return boat;
  }

  update(climate: Climate, sky: Color): void {
    const u = this.uniforms;
    u.uTime.value = climate.time % 3600;
    u.uRain.value = climate.rain;
    u.uWind.value = climate.wind;
    u.uPhase.value = climate.gustPhase % (Math.PI * 200);
    u.uSky.value.copy(sky);
    const rock = (climate.wind + climate.rain * 0.3) * climate.motion;
    this.boat.position.y = 0.02 + Math.sin(climate.gustPhase * 1.1) * 0.012 * rock;
    this.boat.rotation.set(Math.sin(climate.gustPhase * 1.3) * 0.07 * rock, 0.5, Math.sin(climate.gustPhase) * 0.04 * rock);
  }
}
