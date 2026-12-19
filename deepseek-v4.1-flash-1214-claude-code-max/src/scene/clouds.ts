import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WIND_DIR } from '../effects/rain';
import { smoothstep } from '../utils/math';
import type { EnvSample } from '../environment';

interface CloudDef {
  s: number;
  perp: number;
  y: number;
  scale: number;
  speed: number;
  bob: number;
  phase: number;
  flip: number;
  wide: number;
  flat: number;
}

interface CloudItem {
  def: CloudDef;
  mesh: THREE.Mesh;
  s: number;
}

const S_MAX = 11.5;
const PERP_X = 0.392;
const PERP_Z = 0.92;

const CLOUD_DEFS: CloudDef[] = [
  { s: -5.6, perp: -4.6, y: 3.7, scale: 1.32, speed: 0.78, bob: 0.1, phase: 0.3, flip: 0, wide: 1.14, flat: 0.92 },
  { s: 5.4, perp: -3.9, y: 2.9, scale: 1.0, speed: 0.95, bob: 0.12, phase: 1.8, flip: 1, wide: 1.0, flat: 0.95 },
  { s: -6.4, perp: -2.6, y: 1.15, scale: 1.06, speed: 0.7, bob: 0.09, phase: 3.1, flip: 0.7, wide: 1.1, flat: 0.9 },
  { s: 5.4, perp: 4.2, y: -2.85, scale: 1.08, speed: 1.05, bob: 0.14, phase: 4.4, flip: 1.3, wide: 0.96, flat: 1.0 },
  { s: -5.3, perp: 3.6, y: -2.55, scale: 0.9, speed: 0.9, bob: 0.11, phase: 5.2, flip: 0.4, wide: 1.08, flat: 0.9 },
  { s: 3.9, perp: -5.7, y: 4.65, scale: 0.8, speed: 0.85, bob: 0.1, phase: 2.5, flip: 1.0, wide: 1.18, flat: 0.85 },
];

function buildCloudGeometry(): THREE.BufferGeometry {
  const blobs: Array<[number, number, number, number, number, number]> = [
    // x, y, z, radius, scaleX, scaleY
    [0, 0, 0, 0.72, 1.25, 0.78],
    [-0.8, -0.08, 0.06, 0.55, 1.1, 0.74],
    [0.82, -0.1, -0.04, 0.6, 1.1, 0.72],
    [-0.3, 0.3, 0.02, 0.5, 1.05, 0.9],
    [0.38, 0.28, -0.06, 0.46, 1.0, 0.86],
    [1.32, -0.2, 0.02, 0.38, 1.05, 0.7],
    [-1.32, -0.22, -0.02, 0.36, 1.0, 0.7],
  ];
  const parts = blobs.map(([x, y, z, r, sx, sy]) => {
    const geo = new THREE.SphereGeometry(r, 14, 10);
    geo.scale(sx, sy, 0.9);
    geo.translate(x, y, z);
    return geo;
  });
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged ?? parts[0];
}

/**
 * A ring of chunky clouds that drifts on the shared wind vector. At zero wind
 * the drift stops completely; the wrap-around edge fades clouds by scaling.
 */
export class CloudField {
  readonly group = new THREE.Group();
  private readonly items: CloudItem[] = [];
  private readonly material: THREE.MeshStandardMaterial;

  constructor() {
    this.group.name = 'clouds';
    this.material = new THREE.MeshStandardMaterial({
      color: '#fff3df',
      roughness: 1,
      metalness: 0,
      emissive: new THREE.Color('#fff3df'),
      emissiveIntensity: 0.16,
    });
    const geo = buildCloudGeometry();
    CLOUD_DEFS.forEach((def) => {
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.rotation.y = def.flip;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.items.push({ def, mesh, s: def.s });
    });
  }

  reset(): void {
    for (const item of this.items) item.s = item.def.s;
  }

  update(dt: number, time: number, wind: number, env: EnvSample, motionScale: number): void {
    const w = Math.max(0, wind);
    this.material.color.copy(env.cloudColor);
    this.material.emissive.copy(env.cloudColor);
    this.material.emissiveIntensity = 0.14 + 0.05 * env.nightness;

    for (const item of this.items) {
      const d = item.def;
      item.s += w * d.speed * 1.35 * dt;
      if (item.s > S_MAX) item.s -= S_MAX * 2;
      if (item.s < -S_MAX) item.s += S_MAX * 2;

      const wx = item.s * WIND_DIR.x + d.perp * PERP_X;
      const wz = item.s * WIND_DIR.y + d.perp * PERP_Z;
      const edge = smoothstep(S_MAX, S_MAX - 2.6, Math.abs(item.s));
      const y = d.y + Math.sin(time * 0.33 * d.speed + d.phase) * d.bob * motionScale;
      item.mesh.position.set(wx, y, wz);
      const scale = d.scale * (0.22 + 0.78 * edge) * (1 + 0.05 * env.rain);
      item.mesh.scale.set(scale * d.wide, scale * d.flat, scale);
    }
  }
}
