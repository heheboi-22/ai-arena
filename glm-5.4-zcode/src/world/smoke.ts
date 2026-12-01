import { Color, Group, Sprite, SpriteMaterial, Vector3, type Texture } from 'three';
import type { WindField } from '../environment/wind';
import { mulberry32 } from '../util/math';
import { PALETTE } from './palette';

interface Puff {
  sprite: Sprite;
  age: number;
  life: number;
  phase: number;
}

const SMOKE = new Color(PALETTE.smoke);
const NIGHT_SMOKE = new Color('#4a5364');

/**
 * Chimney smoke: a handful of sprites cycling through one rise-and-fade.
 * The trail bends with the wind, so the breeze is readable even indoors.
 */
export class Smoke {
  readonly group = new Group();
  private readonly puffs: Puff[] = [];
  private readonly origin = new Vector3();
  private readonly tint = new Color();

  constructor(glow: Texture, count: number, seed: number) {
    const rng = mulberry32(seed);
    this.group.name = 'smoke';
    for (let i = 0; i < count; i++) {
      const material = new SpriteMaterial({
        map: glow,
        color: PALETTE.smoke,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      this.group.add(sprite);
      this.puffs.push({ sprite, age: i / count, life: 4.5 + rng() * 1.5, phase: rng() * Math.PI * 2 });
    }
  }

  setOrigin(origin: Vector3): void {
    this.origin.copy(origin);
  }

  update(dt: number, wind: WindField, daylight: number, reducedMotion: boolean): void {
    const motion = reducedMotion ? 0.4 : 1;
    this.tint.copy(SMOKE).lerp(NIGHT_SMOKE, 1 - daylight);
    const dx = wind.direction.x;
    const dz = wind.direction.z;
    for (const puff of this.puffs) {
      puff.age += (dt * motion) / puff.life;
      if (puff.age >= 1) puff.age -= 1;
      const a = puff.age;
      const rise = a * 2.2;
      const drift = a * a * wind.strength * 3.4 * motion;
      const wobble = Math.sin(a * 7 + puff.phase) * 0.1 * a;
      puff.sprite.position.set(this.origin.x + dx * drift - dz * wobble, this.origin.y + rise, this.origin.z + dz * drift + dx * wobble);
      const size = 0.2 + a * 0.8;
      puff.sprite.scale.set(size, size, 1);
      (puff.sprite.material as SpriteMaterial).opacity = Math.sin(a * Math.PI) * 0.6;
      (puff.sprite.material as SpriteMaterial).color.copy(this.tint);
    }
  }
}
