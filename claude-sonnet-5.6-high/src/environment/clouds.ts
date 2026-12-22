/** Puffy clouds that drift downwind, plus a few storm clouds that roll in with rain. */
import * as THREE from 'three';
import { createRng, lerp, smoothstep, TAU } from '../math';
import { Builder } from '../scene/kit';
import type { Animated, Frame } from '../scene/types';
import { WIND_DIR } from './wind';

/** Clouds wrap around after travelling this far either side of the island. */
const SPAN = 18;
export const CLOUD_SPEED = 1.35;

/** Perpendicular to the wind, pointing towards the default camera. */
const ACROSS = new THREE.Vector3(-WIND_DIR.z, 0, WIND_DIR.x);

type Lane = [along: number, across: number, y: number, size: number];

const FAIR: Lane[] = [
  [-7.8, -4.0, 3.1, 1.05],
  [6.8, -7.5, 1.4, 1.25],
  [-9.4, 0.5, -2.4, 0.85],
  [8.6, 0.8, -3.3, 0.95],
  [-2.5, -9.0, -3.0, 1.35],
  [3.2, 6.5, -6.3, 0.9],
  [1.5, -8.0, 4.7, 0.8],
];

const STORM: Lane[] = [
  [-4.6, -4.5, 5.0, 1.45],
  [3.6, -5.5, 5.2, 1.65],
  [-0.6, -7.0, 4.0, 1.9],
  [9.0, -3.0, 4.4, 1.2],
  [-10.5, -3.0, 4.2, 1.3],
];

function cloudGeometry(seed: number, material: THREE.Material): THREE.Mesh {
  const rng = createRng(seed);
  const b = new Builder();
  const puffs: [number, number, number, number][] = [
    [0, 0.12, 0, 0.72],
    [0.72, -0.02, 0.05, 0.5],
    [-0.7, -0.04, -0.04, 0.54],
    [0.32, 0.34, -0.1, 0.46],
    [-0.3, 0.2, 0.24, 0.42],
    [1.22, -0.14, 0, 0.3],
    [-1.2, -0.15, 0.06, 0.32],
  ];
  for (const [x, y, z, r] of puffs) {
    const g = new THREE.IcosahedronGeometry(r * (0.85 + rng() * 0.3), 3);
    // Flatten the undersides.
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(pos.getY(i), -0.24 - y));
    g.computeVertexNormals();
    b.add(g, '#ffffff', { pos: [x, y, z + (rng() - 0.5) * 0.2], rot: [0, rng() * TAU, 0] });
  }
  return b.build(material, { cast: false, receive: false });
}

export function createClouds(): Animated & { group: THREE.Group; offset(): number; setTint(night: number, rain: number): void } {
  const group = new THREE.Group();
  const cloudMaterial = () =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: true });
  const fairMaterial = cloudMaterial();
  const stormMaterial = cloudMaterial();

  const make = (lanes: Lane[], material: THREE.Material, seed: number) =>
    lanes.map(([along, across, y, size], i) => {
      const mesh = cloudGeometry(seed + i, material);
      group.add(mesh);
      return { mesh, along, across, y, size, phase: i * 1.9, pace: 0.8 + ((i * 7) % 5) * 0.1 };
    });

  const clouds = [...make(FAIR, fairMaterial, 100).map((c) => ({ ...c, storm: false })), ...make(STORM, stormMaterial, 200).map((c) => ({ ...c, storm: true }))];

  let travel = 0;
  const day = new THREE.Color('#fffaf0');
  const dusk = new THREE.Color('#7b84a9');
  const slate = new THREE.Color('#7d8797');
  const storm = new THREE.Color('#5d6779');

  const setTint = (night: number, rain: number) => {
    fairMaterial.color.copy(day).lerp(dusk, night).lerp(slate, rain * 0.9);
    fairMaterial.emissive.copy(fairMaterial.color).multiplyScalar(lerp(0.16, 0.06, night));
    stormMaterial.color.copy(storm).lerp(dusk, night * 0.45);
    stormMaterial.emissive.copy(stormMaterial.color).multiplyScalar(0.08);
    fairMaterial.opacity = 0.96;
    stormMaterial.opacity = 0.94 * rain;
  };

  return {
    group,
    offset: () => travel,
    setTint,
    update(f: Frame) {
      travel += f.wind * CLOUD_SPEED * f.dt;
      setTint(f.night, f.rain);
      for (const c of clouds) {
        const along = ((((c.along + travel * c.pace + SPAN) % (SPAN * 2)) + SPAN * 2) % (SPAN * 2)) - SPAN;
        // Shrink away at the ends of the lane so wrapping is invisible.
        const edge = smoothstep(SPAN, SPAN - 3, Math.abs(along));
        const presence = c.storm ? smoothstep(0, 1, f.rain) : 1;
        c.mesh.visible = edge * presence > 0.01;
        c.mesh.scale.setScalar(c.size * edge * (c.storm ? lerp(0.6, 1, presence) : 1));
        c.mesh.position.copy(WIND_DIR).multiplyScalar(along).addScaledVector(ACROSS, c.across);
        c.mesh.position.y = c.y + Math.sin(f.elapsed * 0.3 + c.phase) * 0.12 * f.motion;
        c.mesh.rotation.y = -Math.atan2(WIND_DIR.z, WIND_DIR.x);
      }
    },
  };
}
