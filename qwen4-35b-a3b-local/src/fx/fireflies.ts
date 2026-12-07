import * as THREE from 'three';
import { LAYOUT } from '../scene/layout';
import { dotTexture } from '../scene/textures';
import { rng } from '../lib/mathx';

export interface Fireflies {
  points: THREE.Points;
  update(time: number, opacity: number, motionScale: number): void;
}

/** A few drifting glints around the pond and the garden on clear nights. */
export function createFireflies(count = 24): Fireflies {
  const rand = rng(4242);
  const anchors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const nearPond = i < count * 0.6;
    const a = rand() * Math.PI * 2;
    const r = nearPond ? 0.9 + rand() * 0.9 : rand() * 1.1;
    const cx = nearPond ? LAYOUT.pond.x : LAYOUT.garden.x;
    const cz = nearPond ? LAYOUT.pond.z : LAYOUT.garden.z;
    anchors.set([cx + Math.cos(a) * r, 0.25 + rand() * 0.6, cz + Math.sin(a) * r], i * 3);
    phases[i] = rand() * Math.PI * 2;
  }
  const positions = new Float32Array(anchors);
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(positions, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);

  const material = new THREE.PointsMaterial({
    color: '#ffe58a',
    size: 0.09,
    map: dotTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.visible = false;

  return {
    points,
    update(time, opacity, motionScale) {
      points.visible = opacity > 0.01;
      if (!points.visible) return;
      material.opacity = opacity * (0.75 + 0.25 * Math.sin(time * 2.3));
      for (let i = 0; i < count; i++) {
        const p = phases[i];
        positions[i * 3] = anchors[i * 3] + Math.sin(time * 0.5 + p) * 0.25 * motionScale;
        positions[i * 3 + 1] = anchors[i * 3 + 1] + Math.sin(time * 0.9 + p * 2) * 0.12 * motionScale;
        positions[i * 3 + 2] = anchors[i * 3 + 2] + Math.cos(time * 0.4 + p) * 0.25 * motionScale;
      }
      attr.needsUpdate = true;
    },
  };
}