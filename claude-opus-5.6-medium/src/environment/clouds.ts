import { Color, Group, Mesh, MeshStandardMaterial, type Vector3 } from 'three';
import { WIND_DIRECTION, type Climate } from '../core/climate';
import { lerp, seeded, smoothstep } from '../core/math';
import { lump, Sculpt } from '../scene/sculpt';

interface Drifter { mesh: Mesh; travel: number; lane: number; y: number; size: number; storm: boolean }

const REACH = 11.5;

/** Clouds ride the wind along parallel lanes and shrink away at the ends. */
export class Clouds {
  readonly group = new Group();
  private drifters: Drifter[] = [];
  private fair = new MeshStandardMaterial({ roughness: 1 });
  private heavy = new MeshStandardMaterial({ roughness: 1, transparent: true });

  constructor() {
    const shapes = [3, 8, 15].map((seed) => this.shape(seed));
    // travel, lane (across the wind), height, size
    const fair: [number, number, number, number][] = [
      [-6.6, -4.6, 4.3, 0.95], [2.2, -6.8, 4.5, 0.7], [8.0, -5.0, 1.6, 0.8], [-6.4, 1.8, -3.4, 0.72], [6.8, -1.2, -3.0, 0.6],
    ];
    const storm: [number, number, number, number][] = [
      [-3.6, -0.6, 6.5, 1.35], [0.6, -1.4, 6.9, 1.5], [4.2, 0.4, 6.45, 1.3], [-0.6, 1.7, 6.7, 1.1],
    ];
    const add = (list: typeof fair, isStorm: boolean) => list.forEach(([travel, lane, y, size], i) => {
      const mesh = new Mesh(shapes[i % shapes.length], isStorm ? this.heavy : this.fair);
      mesh.rotation.y = i * 2.1;
      this.group.add(mesh);
      this.drifters.push({ mesh, travel, lane, y, size, storm: isStorm });
    });
    add(fair, false);
    add(storm, true);
  }

  private shape(seed: number) {
    const s = new Sculpt(), random = seeded(seed);
    // One big heart, shoulders either side, then small billows around them.
    const puffs: [number, number, number, number][] = [
      [0, 0.52, 0, 0.82], [-0.85, 0.36, 0.1, 0.58], [0.9, 0.4, -0.06, 0.62], [-1.5, 0.2, -0.05, 0.36], [1.55, 0.2, 0.08, 0.38],
      [0.42, 0.28, 0.5, 0.46], [-0.4, 0.25, 0.52, 0.42], [0.3, 0.3, -0.5, 0.48], [-0.5, 0.86, -0.1, 0.42],
    ];
    puffs.forEach(([x, y, z, r], i) => {
      const jitter = () => (random() - 0.5) * 0.22;
      s.add(lump(r * (0.9 + random() * 0.2), 4, 0.1, seed + i, true), '#fff', { at: [x + jitter(), y + jitter() * 0.5, z + jitter()] });
    });
    const geometry = s.geometry();
    // Flatten the belly.
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 0.3);
    return geometry;
  }

  update(climate: Climate, color: Color, camera: Vector3): void {
    for (const material of [this.fair, this.heavy]) {
      material.color.copy(color);
      material.emissive.copy(color).multiplyScalar(0.3);
    }
    // Thin the overhead clouds when the viewer looks down through them.
    const elevation = Math.asin(camera.y / camera.length());
    this.heavy.opacity = lerp(1, 0.16, smoothstep(0.42, 0.75, elevation));

    const step = climate.wind * 1.25 * climate.motion * climate.dt;
    for (const d of this.drifters) {
      const reach = d.storm ? 6.6 : REACH;
      d.travel += step;
      if (d.travel > reach) d.travel -= reach * 2;
      const fade = smoothstep(reach, reach - 2, Math.abs(d.travel));
      const scale = d.size * fade * (d.storm ? smoothstep(0.05, 0.95, climate.rain) : lerp(1, 1.2, climate.rain));
      d.mesh.visible = scale > 0.01;
      if (!d.mesh.visible) continue;
      d.mesh.scale.setScalar(scale);
      d.mesh.position.set(
        WIND_DIRECTION.x * d.travel - WIND_DIRECTION.z * d.lane,
        d.y,
        WIND_DIRECTION.z * d.travel + WIND_DIRECTION.x * d.lane,
      );
    }
  }
}
