import * as THREE from 'three';
import { WIND_DIR } from './layout';
import { mergeStatic } from '../lib/merge';
import { rng } from '../lib/mathx';

export interface CloudLook {
  color: THREE.Color;
  stormColor: THREE.Color;
  emissive: THREE.Color;
  rain: number;
}

export interface Clouds {
  group: THREE.Group;
  update(dt: number, time: number, effectiveWind: number, look: CloudLook, motionScale: number): void;
}

interface Cloud {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  along: number;
  across: number;
  baseY: number;
  bobPhase: number;
  baseScale: number;
  storm: boolean;
}

const RANGE = 15;
const PERP = new THREE.Vector3(-WIND_DIR.z, 0, WIND_DIR.x).normalize();

/** Bake a puff cluster (five displaced icosahedra) into a single geometry. */
function cloudGeometry(rand: () => number): THREE.BufferGeometry {
  const blobs: [number, number, number, number][] = [
    [0, 0, 0, 1],
    [0.95, -0.12, 0.15, 0.68],
    [-0.9, -0.06, -0.12, 0.62],
    [0.32, 0.28, -0.22, 0.52],
    [-0.35, 0.22, 0.2, 0.46],
  ];
  const root = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();
  for (const [bx, by, bz, r] of blobs) {
    const g = new THREE.IcosahedronGeometry(r * (0.85 + rand() * 0.3), 1);
    g.scale(1, 0.62, 0.85);
    g.translate(bx + (rand() - 0.5) * 0.15, by + (rand() - 0.5) * 0.1, bz + (rand() - 0.5) * 0.15);
    root.add(new THREE.Mesh(g, mat));
  }
  mergeStatic(root);
  const geometry = (root.children[0] as THREE.Mesh).geometry;
  mat.dispose();
  return geometry;
}

export function createClouds(): Clouds {
  const group = new THREE.Group();
  group.name = 'clouds';
  const rand = rng(555);

  const clouds: Cloud[] = [];
  for (let i = 0; i < 6; i++) {
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      emissive: '#000000',
    });
    const mesh = new THREE.Mesh(cloudGeometry(rand), material);
    const cloudGroup = new THREE.Group();
    cloudGroup.add(mesh);
    group.add(cloudGroup);
    clouds.push({
      group: cloudGroup,
      material,
      along: -RANGE + rand() * RANGE * 2,
      across: (rand() - 0.5) * 16,
      baseY: 4.3 + rand() * 2.3,
      bobPhase: rand() * Math.PI * 2,
      baseScale: 0.5 + rand() * 0.45,
      storm: i >= 4,
    });
  }

  return {
    group,
    update(dt, time, effectiveWind, look, motionScale) {
      for (const cloud of clouds) {
        cloud.along += dt * (0.06 + effectiveWind * 0.32);
        if (cloud.along > RANGE) cloud.along -= RANGE * 2;
        const bob = Math.sin(time * 0.4 + cloud.bobPhase) * 0.09 * motionScale;
        cloud.group.position
          .copy(WIND_DIR)
          .multiplyScalar(cloud.along)
          .addScaledVector(PERP, cloud.across);
        cloud.group.position.y = cloud.baseY + bob;

        cloud.material.color.copy(look.color);
        if (cloud.storm) cloud.material.color.lerp(look.stormColor, look.rain * 0.92);
        cloud.material.emissive.copy(look.emissive);

        const swell = cloud.storm ? 1 + look.rain * 0.28 : 1 + look.rain * 0.06;
        cloud.group.scale.setScalar(cloud.baseScale * swell);
      }
    },
  };
}