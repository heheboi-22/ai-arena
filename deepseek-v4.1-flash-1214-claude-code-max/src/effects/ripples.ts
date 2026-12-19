import * as THREE from 'three';
import { POND_WATER_Y } from '../scene/terrain';

interface RippleItem {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  life: number;
  startRadius: number;
  endRadius: number;
  strength: number;
}

/**
 * Fixed pool of expanding rings on the pond surface. Nothing is allocated
 * while running; expired ripples are recycled by a round-robin cursor.
 */
export class RipplePool {
  readonly group = new THREE.Group();
  private readonly items: RippleItem[] = [];
  private cursor = 0;

  constructor(count = 18) {
    this.group.name = 'pond-ripples';
    const geometry = new THREE.RingGeometry(0.83, 1.0, 28, 1);
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 3;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.items.push({
        mesh,
        material,
        active: false,
        age: 0,
        life: 1.6,
        startRadius: 0.05,
        endRadius: 0.4,
        strength: 1,
      });
    }
  }

  /** Claim a ripple slot and place it at world (x, z) on the pond. */
  spawn(x: number, z: number, endRadius = 0.4, life = 1.7, strength = 1): void {
    const n = this.items.length;
    let chosen = -1;
    for (let k = 0; k < n; k++) {
      const idx = (this.cursor + k) % n;
      if (!this.items[idx].active) {
        chosen = idx;
        break;
      }
    }
    if (chosen < 0) {
      // Pool exhausted: recycle the oldest (next in round-robin).
      chosen = this.cursor % n;
    }
    this.cursor = (chosen + 1) % n;
    const item = this.items[chosen];
    item.active = true;
    item.age = 0;
    item.life = life;
    item.startRadius = 0.045;
    item.endRadius = endRadius;
    item.strength = strength;
    item.mesh.position.set(x, POND_WATER_Y + 0.014, z);
    item.mesh.scale.setScalar(item.startRadius);
    item.mesh.visible = true;
  }

  update(dt: number, tint: THREE.Color, visibility: number): void {
    const v = THREE.MathUtils.clamp(visibility, 0, 1);
    for (const item of this.items) {
      if (!item.active) continue;
      item.age += dt;
      const t = item.age / item.life;
      if (t >= 1) {
        item.active = false;
        item.mesh.visible = false;
        continue;
      }
      const eased = 1 - Math.pow(1 - t, 3);
      const radius = item.startRadius + (item.endRadius - item.startRadius) * eased;
      item.mesh.scale.setScalar(radius);
      const fade = Math.pow(1 - t, 1.6);
      item.material.opacity = fade * item.strength * 0.62 * v;
      item.material.color.copy(tint);
    }
  }

  get activeCount(): number {
    return this.items.reduce((acc, it) => acc + (it.active ? 1 : 0), 0);
  }
}
