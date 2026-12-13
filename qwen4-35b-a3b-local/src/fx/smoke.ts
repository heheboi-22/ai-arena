import * as THREE from 'three';
import type { WindField } from './wind';

const PUFFS = 8;
const PUFF_LIFE = 3.4;

export interface Smoke {
  group: THREE.Group;
  update(dt: number, wind: WindField, opacity: number, tint: THREE.Color): void;
}

/** A thin wisp of chimney smoke: a small pool of puffs that bend with the wind. */
export function createSmoke(origin: THREE.Vector3): Smoke {
  const group = new THREE.Group();
  group.name = 'smoke';
  const geo = new THREE.IcosahedronGeometry(0.1, 1);
  const puffs = Array.from({ length: PUFFS }, (_, i) => {
    const material = new THREE.MeshStandardMaterial({
      color: '#e9e4dc',
      roughness: 1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.visible = false;
    group.add(mesh);
    return { mesh, material, age: (i / PUFFS) * PUFF_LIFE, drift: Math.random() };
  });

  return {
    group,
    update(dt, wind, opacity, tint) {
      for (const p of puffs) {
        p.age += dt;
        if (p.age > PUFF_LIFE) {
          p.age -= PUFF_LIFE;
          p.drift = Math.random();
        }
        const t = p.age / PUFF_LIFE;
        const push = wind.effective * (0.6 + p.drift * 0.4);
        p.mesh.position.set(
          origin.x + wind.direction.x * push * t * t * 2.4 + Math.sin(t * 5 + p.drift * 6) * 0.05,
          origin.y + t * (1.45 - push * 0.65),
          origin.z + wind.direction.z * push * t * t * 2.4,
        );
        p.mesh.scale.setScalar(0.55 + t * 2.2);
        const fade = Math.min(1, t * 6) * (1 - t);
        p.material.opacity = fade * 0.5 * opacity;
        p.material.color.copy(tint);
        p.mesh.visible = p.material.opacity > 0.005;
      }
    },
  };
}