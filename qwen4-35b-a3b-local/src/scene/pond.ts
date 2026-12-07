import * as THREE from 'three';
import { LAYOUT } from './layout';
import { heightAt, islandFraction } from './terrain';
import { PALETTE } from './materials';
import type { Materials } from './materials';
import { mergeStatic } from '../lib/merge';
import { rng, TAU } from '../lib/mathx';

export interface Pond {
  group: THREE.Group;
  /** The water surface material; the atmosphere tints it with the sky. */
  water: THREE.MeshStandardMaterial;
}

/** True when this world XZ point is pond surface (and a raindrop would splash). */
export function isOnWater(x: number, z: number): boolean {
  return islandFraction(x, z) < 1 && heightAt(x, z) < LAYOUT.waterLevel - 0.005;
}

export function createPond(M: Materials): Pond {
  const group = new THREE.Group();
  group.name = 'pond';
  const { x, z, r } = LAYOUT.pond;

  const water = new THREE.MeshStandardMaterial({
    color: PALETTE.water,
    roughness: 0.14,
    metalness: 0.06,
    transparent: true,
    opacity: 0.94,
  });
  const surface = new THREE.Mesh(new THREE.CircleGeometry(r * 0.94, 44), water);
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(x, LAYOUT.waterLevel, z);
  surface.receiveShadow = true;
  surface.name = 'water';
  group.add(surface);

  // Jetty: runs from the shore towards the island centre, out over the water.
  const toCenter = new THREE.Vector2(-x, -z).normalize();
  const jetty = new THREE.Group();
  jetty.position.set(x + toCenter.x * r * 0.45, LAYOUT.waterLevel + 0.1, z + toCenter.y * r * 0.45);
  jetty.rotation.y = Math.atan2(-toCenter.x, -toCenter.y);

  const plankGeo = new THREE.BoxGeometry(0.36, 0.028, 0.13);
  for (let i = 0; i < 5; i++) {
    const plank = new THREE.Mesh(plankGeo, M.woodLight);
    plank.position.set(0, 0, -0.34 + i * 0.17);
    plank.castShadow = true;
    plank.receiveShadow = true;
    jetty.add(plank);
  }
  for (const side of [-1, 1]) {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.92), M.wood);
    stringer.position.set(side * 0.14, -0.028, 0);
    stringer.castShadow = true;
    jetty.add(stringer);
    for (const end of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.56, 7), M.woodDark);
      post.position.set(side * 0.15, -0.28, end * 0.38);
      post.castShadow = true;
      jetty.add(post);
    }
  }
  const mooring = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.3, 7), M.woodDark);
  mooring.position.set(0, 0.12, 0.44);
  mooring.castShadow = true;
  jetty.add(mooring);
  mergeStatic(jetty);
  group.add(jetty);

  // Lily pads, one with a bloom.
  const rand = rng(77);
  const padGeo = new THREE.CylinderGeometry(1, 1, 0.012, 9);
  for (let i = 0; i < 3; i++) {
    const a = rand() * TAU;
    const rr = r * (0.3 + rand() * 0.4);
    const px = x + Math.cos(a) * rr;
    const pz = z + Math.sin(a) * rr;
    const s = 0.07 + rand() * 0.04;
    const pad = new THREE.Mesh(padGeo, M.leafB);
    pad.scale.set(s, 1, s);
    pad.position.set(px, LAYOUT.waterLevel + 0.008, pz);
    pad.rotation.y = rand() * TAU;
    group.add(pad);
    if (i === 0) {
      const bloom = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.026, 0),
        new THREE.MeshStandardMaterial({ color: '#f2a3b3', roughness: 0.8, flatShading: true }),
      );
      bloom.position.set(px, LAYOUT.waterLevel + 0.03, pz);
      group.add(bloom);
    }
  }

  return { group, water };
}