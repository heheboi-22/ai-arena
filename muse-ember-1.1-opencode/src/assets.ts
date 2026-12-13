import * as THREE from 'three';
import {
  grassTexture,
  woodTexture,
  roofTexture,
  stoneTexture,
  plasterTexture,
  sailTexture,
} from './textures';

/**
 * Shared geometries and materials. Everything in the diorama reuses these
 * so the scene stays light and visually coherent.
 */
export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 18, 13),
  ico: new THREE.IcosahedronGeometry(1, 1),
  rock: new THREE.DodecahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 10),
};

export interface WorldMaterials {
  grassTop: THREE.MeshStandardMaterial;
  dirt: THREE.MeshStandardMaterial;
  grassPlain: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  cream: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stonePath: THREE.MeshStandardMaterial;
  leafMats: THREE.MeshStandardMaterial[];
  pineMat: THREE.MeshStandardMaterial;
  blossomMats: THREE.MeshStandardMaterial[];
  sand: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  waterDeep: THREE.MeshStandardMaterial;
  rockVertex: THREE.MeshStandardMaterial;
  rockPlain: THREE.MeshStandardMaterial;
  sail: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  window: THREE.MeshStandardMaterial;
  lantern: THREE.MeshStandardMaterial;
  crystal: THREE.MeshStandardMaterial;
  cloud: THREE.MeshStandardMaterial;
  sage: THREE.MeshStandardMaterial;
  apple: THREE.MeshStandardMaterial;
  root: THREE.MeshStandardMaterial;
  flowerMats: THREE.MeshStandardMaterial[];
}

function std(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(params);
}

export function createMaterials(): WorldMaterials {
  const grassTopTex = grassTexture();
  grassTopTex.repeat.set(0.18, 0.18);
  const woodTex = woodTexture();
  const darkWoodTex = woodTexture('#7a5233', '#4e3319');

  const leafMats = [0x6fa856, 0x5f9c4c, 0x82b862, 0x548c42].map((c) =>
    std({ color: c, roughness: 1, flatShading: true }),
  );
  const blossomMats = [0xeaa9c0, 0xf3c9d8, 0xe28fb0].map((c) =>
    std({ color: c, roughness: 1, flatShading: true }),
  );
  const flowerMats = [0xe86a8a, 0xf2c14e, 0xffffff, 0xb48ce0, 0xef8354].map((c) =>
    std({ color: c, roughness: 0.7 }),
  );

  return {
    grassTop: std({ map: grassTopTex, roughness: 1 }),
    dirt: std({ color: 0xa87f5f, roughness: 1 }),
    grassPlain: std({ color: 0x74ab57, roughness: 1 }),
    wood: std({ map: woodTex, roughness: 0.85 }),
    darkWood: std({ map: darkWoodTex, roughness: 0.9 }),
    cream: std({ map: plasterTexture(), roughness: 0.95 }),
    roof: std({ map: roofTexture(), roughness: 0.92 }),
    stone: std({ map: stoneTexture(), roughness: 1 }),
    stonePath: std({ color: 0xc9bb9f, roughness: 1, flatShading: true }),
    leafMats,
    pineMat: std({ color: 0x4d7d4a, roughness: 1, flatShading: true }),
    blossomMats,
    sand: std({ color: 0xe4d2a4, roughness: 1 }),
    water: std({
      color: 0x67adc9,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.94,
    }),
    waterDeep: std({ color: 0x406f86, roughness: 0.6 }),
    rockVertex: std({ vertexColors: true, roughness: 1, flatShading: true }),
    rockPlain: std({ color: 0x8d857b, roughness: 1, flatShading: true }),
    sail: std({
      map: sailTexture(),
      roughness: 0.9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.97,
    }),
    iron: std({ color: 0x3f3d3a, roughness: 0.55, metalness: 0.45 }),
    brass: std({ color: 0xc9973f, roughness: 0.35, metalness: 0.85 }),
    window: std({
      color: 0x3b4a45,
      emissive: 0xffb84d,
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.1,
    }),
    lantern: std({
      color: 0x4a3a26,
      emissive: 0xffc46b,
      emissiveIntensity: 0.15,
      roughness: 0.4,
    }),
    crystal: std({
      color: 0x9fe0d2,
      emissive: 0x53c8ae,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.1,
    }),
    cloud: std({
      color: 0xffffff,
      roughness: 1,
      emissive: 0xffffff,
      emissiveIntensity: 0.14,
    }),
    sage: std({ color: 0x8aa583, roughness: 0.9 }),
    apple: std({ color: 0xc94f42, roughness: 0.45 }),
    root: std({ color: 0x6e5138, roughness: 1 }),
    flowerMats,
  };
}

/** Scaled unit-box mesh (shared geometry), centred at x,y,z. */
export function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(GEO.box, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Scaled ball mesh (icosahedron by default for the faceted miniature look). */
export function ball(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  geo: THREE.BufferGeometry = GEO.ico,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Tapered cylinder mesh. */
export function cyl(
  parent: THREE.Object3D,
  mat: THREE.Material,
  rTop: number,
  rBot: number,
  h: number,
  x: number,
  y: number,
  z: number,
  seg = 10,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Box beam stretched between two points at a given height (fence rails, braces). */
export function beamBetween(
  parent: THREE.Object3D,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  y: number,
  thickness: number,
  mat: THREE.Material,
): THREE.Mesh {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  const m = box(parent, len, thickness, thickness * 0.7, mat, (ax + bx) / 2, y, (az + bz) / 2);
  m.rotation.y = -Math.atan2(dz, dx);
  return m;
}
