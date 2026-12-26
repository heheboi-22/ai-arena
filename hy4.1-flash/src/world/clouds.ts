import * as THREE from 'three';
import { makeRng, TAU } from '../util/math';

export interface CloudsHandle {
  group: THREE.Group;
  update(dt: number, elapsed: number, wind: number, rain: number, reducedMotion: boolean): void;
}

interface CloudItem {
  group: THREE.Group;
  angle: number;
  radius: number;
  y: number;
  phase: number;
}

export function buildClouds(): CloudsHandle {
  const group = new THREE.Group();
  group.name = 'clouds';
  const rand = makeRng(3307);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xfaf5ea,
    roughness: 1,
    flatShading: true,
    transparent: true,
    opacity: 0.95,
  });
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  const items: CloudItem[] = [];

  const specs = [
    { angle: -2.55, radius: 8.6, y: 5.0, scale: 0.85 },
    { angle: -1.25, radius: 9.4, y: 5.8, scale: 0.7 },
    { angle: 1.85, radius: 8.8, y: 4.9, scale: 0.9 },
    { angle: 2.95, radius: 9.6, y: 5.7, scale: 0.68 },
    { angle: 4.15, radius: 8.7, y: 4.6, scale: 0.76 },
    { angle: -0.15, radius: 10.8, y: 6.6, scale: 0.52 },
  ];

  for (const spec of specs) {
    const cloud = new THREE.Group();
    const count = 4 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i++) {
      const blob = new THREE.Mesh(blobGeo, mat);
      const t = i / (count - 1) - 0.5;
      blob.position.set(
        t * 1.5 * spec.scale + (rand() - 0.5) * 0.2,
        (0.15 * Math.cos(t * Math.PI) + (rand() - 0.5) * 0.22) * spec.scale,
        (rand() - 0.5) * 0.5 * spec.scale,
      );
      blob.scale.set(
        (0.52 + rand() * 0.32) * spec.scale,
        (0.34 + rand() * 0.2) * spec.scale,
        (0.42 + rand() * 0.24) * spec.scale,
      );
      blob.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      cloud.add(blob);
    }
    group.add(cloud);
    items.push({ group: cloud, angle: spec.angle, radius: spec.radius, y: spec.y, phase: rand() * TAU });
  }

  const clearColor = new THREE.Color(0xfaf5ea);
  const rainColor = new THREE.Color(0x8a97a2);
  const nightColor = new THREE.Color(0x5d6b82);

  return {
    group,
    update(dt, elapsed, wind, rain, reducedMotion) {
      const factor = reducedMotion ? 0.3 : 1;
      const angularSpeed = wind * 0.16 * factor;
      for (const item of items) {
        item.angle += dt * angularSpeed;
        const bob = Math.sin(elapsed * 0.5 + item.phase) * 0.12 * factor;
        item.group.position.set(
          Math.cos(item.angle) * item.radius,
          item.y + bob,
          Math.sin(item.angle) * item.radius,
        );
        item.group.rotation.y = -item.angle + Math.PI / 2;
      }
      mat.color.copy(clearColor).lerp(rainColor, rain * 0.85);
      // Darken clouds gently at night too.
      if (rain > 0) mat.color.lerp(nightColor, 0.1 * rain);
    },
  };
}
