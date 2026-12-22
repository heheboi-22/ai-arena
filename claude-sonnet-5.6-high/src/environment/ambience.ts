/** Small pooled extras: chimney smoke, drifting petals and night fireflies. */
import * as THREE from 'three';
import { createRng, smoothstep, TAU } from '../math';
import { glowTexture } from '../scene/kit';
import { heightAt } from '../scene/terrain';
import type { Animated, Frame } from '../scene/types';
import { WIND_DIR } from './wind';

/** Little faceted puffs that swell out of the chimney and drift off downwind. */
function createSmoke(origin: THREE.Vector3) {
  const PUFFS = 9;
  const LIFE = 4.2;
  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, transparent: true, opacity: 0.82 });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 0), material, PUFFS);
  mesh.frustumCulled = false;
  mesh.userData.noPick = true;
  const puffs = Array.from({ length: PUFFS }, (_, i) => ({ age: (i / PUFFS) * LIFE, drift: new THREE.Vector3() }));
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const day = new THREE.Color('#f6f1e8');
  const night = new THREE.Color('#8e9ac0');
  return {
    object: mesh,
    update(f: Frame) {
      mesh.visible = f.motion > 0;
      material.color.copy(day).lerp(night, f.night);
      material.emissive.copy(material.color).multiplyScalar(0.18);
      for (const [i, p] of puffs.entries()) {
        p.age += f.dt;
        if (p.age >= LIFE) {
          p.age -= LIFE;
          p.drift.set(0, 0, 0);
        }
        const t = p.age / LIFE;
        // Young puffs rise; the wind carries them more as they cool.
        p.drift.addScaledVector(WIND_DIR, f.wind * 1.5 * f.dt * (0.35 + t));
        position.copy(origin).add(p.drift);
        position.y += t * (1.8 - f.wind * 0.6);
        position.x += Math.sin(i * 2.3 + p.age * 1.6) * 0.07 * t;
        const size = smoothstep(0, 0.2, t) * smoothstep(1, 0.6, t) * (0.45 + t * 0.8) * (1 - f.rain * 0.35);
        rotation.setFromEuler(euler.set(i + t * 1.5, i * 2 + t, 0));
        mesh.setMatrixAt(i, matrix.compose(position, rotation, scale.setScalar(size)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function createPetals(source: THREE.Vector3) {
  const COUNT = 34;
  const rng = createRng(61);
  const geometry = new THREE.PlaneGeometry(0.085, 0.06);
  const material = new THREE.MeshStandardMaterial({ color: '#f7c4c0', side: THREE.DoubleSide, roughness: 1 });
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  mesh.frustumCulled = false;
  mesh.userData.noPick = true;
  const petals = Array.from({ length: COUNT }, () => ({ p: new THREE.Vector3(), age: rng() * 5, seed: rng() * TAU, fall: 0.22 + rng() * 0.25, live: false }));
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const release = (p: (typeof petals)[number]) => {
    p.p.set(source.x + (rng() - 0.5) * 1.1, source.y + (rng() - 0.3) * 0.7, source.z + (rng() - 0.5) * 1.1);
    p.age = 0;
    p.live = true;
  };
  return {
    object: mesh,
    update(f: Frame) {
      const strength = smoothstep(0.08, 0.85, f.wind) * f.motion * (1 - f.rain * 0.6);
      const wanted = Math.round(COUNT * strength);
      mesh.visible = f.motion > 0;
      for (const [i, p] of petals.entries()) {
        p.age += f.dt;
        if (!p.live && i < wanted && p.age > (i % 7) * 0.7) release(p);
        if (p.live) {
          const gust = f.wind * (2.1 + Math.sin(p.seed + p.age * 2) * 0.5);
          p.p.addScaledVector(WIND_DIR, gust * f.dt);
          p.p.y -= p.fall * f.dt * (1.3 - f.wind);
          p.p.y += Math.sin(p.age * 3 + p.seed) * 0.3 * f.wind * f.dt;
          if (p.age > 5.5 || p.p.y < -1 || (p.p.y < heightAt(p.p.x, p.p.z) && Math.hypot(p.p.x, p.p.z) < 5.3)) {
            p.live = false;
            p.age = 0;
          }
        }
        const size = p.live ? smoothstep(0, 0.3, p.age) * smoothstep(5.5, 4.4, p.age) : 0;
        e.set(p.age * 2.3 + p.seed, p.age * 1.7, p.seed);
        mesh.setMatrixAt(i, matrix.compose(p.p, q.setFromEuler(e), s.setScalar(size)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function createFireflies() {
  const COUNT = 26;
  const rng = createRng(77);
  const homes = Array.from({ length: COUNT }, (_, i) => {
    const hubs: [number, number][] = [
      [3.3, 3.0],
      [-3.1, 0.7],
      [-2.0, 3.0],
      [-2.6, -2.4],
    ];
    const [hx, hz] = hubs[i % hubs.length];
    const x = hx + (rng() - 0.5) * 1.8;
    const z = hz + (rng() - 0.5) * 1.4;
    return { x, y: heightAt(x, z) + 0.25 + rng() * 0.8, z, seed: rng() * TAU };
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
  const material = new THREE.PointsMaterial({
    size: 0.19,
    map: glowTexture(0.18),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.userData.noPick = true;
  let time = 0;
  return {
    object: points,
    update(f: Frame) {
      const amount = smoothstep(0.6, 1, f.night) * (1 - f.rain);
      points.visible = amount > 0.01;
      if (!points.visible) return;
      time += f.dt * f.motion;
      const pos = geometry.attributes.position as THREE.BufferAttribute;
      const col = geometry.attributes.color as THREE.BufferAttribute;
      homes.forEach((h, i) => {
        pos.setXYZ(
          i,
          h.x + Math.sin(time * 0.5 + h.seed) * 0.3,
          h.y + Math.sin(time * 0.8 + h.seed * 2) * 0.15,
          h.z + Math.cos(time * 0.4 + h.seed * 3) * 0.3,
        );
        const blink = (0.35 + 0.65 * Math.max(0, Math.sin(time * 1.4 + h.seed * 5))) * amount;
        col.setXYZ(i, blink, blink * 0.85, blink * 0.35);
      });
      pos.needsUpdate = col.needsUpdate = true;
    },
  };
}

export function createAmbience(chimney: THREE.Vector3, blossom: THREE.Vector3): Animated & { group: THREE.Group } {
  const group = new THREE.Group();
  const smoke = createSmoke(chimney);
  const petals = createPetals(blossom);
  const fireflies = createFireflies();
  group.add(smoke.object, petals.object, fireflies.object);
  return {
    group,
    update(f) {
      smoke.update(f);
      petals.update(f);
      fireflies.update(f);
    },
  };
}
