import * as THREE from 'three';
import { makeRng, TAU } from '../util/math';
import { glowTexture } from '../world/textures';
import { heightAt, isInsideIsland } from '../world/island';

export interface FirefliesHandle {
  group: THREE.Group;
  update(elapsed: number, darkness: number, rain: number, reducedMotion: boolean): void;
}

interface Fly {
  sprite: THREE.Sprite;
  x: number;
  z: number;
  y: number;
  phase: number;
  speed: number;
}

export function buildFireflies(count = 22): FirefliesHandle {
  const group = new THREE.Group();
  group.name = 'fireflies';
  const rand = makeRng(8181);
  const tex = glowTexture();
  const flies: Fly[] = [];
  for (let i = 0; i < count; i++) {
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < 20; tries++) {
      const a = rand() * TAU;
      const r = 1.2 + rand() * 3.1;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      if (isInsideIsland(x, z, 0.5)) break;
    }
    const y = heightAt(x, z) + 0.35 + rand() * 0.85;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xffd98a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    const s = 0.12 + rand() * 0.1;
    sprite.scale.set(s, s, 1);
    group.add(sprite);
    flies.push({ sprite, x, z, y, phase: rand() * TAU, speed: 0.4 + rand() * 0.5 });
  }

  return {
    group,
    update(elapsed, darkness, rain, reducedMotion) {
      const visibility = Math.max(0, (darkness - 0.35) / 0.65) * (1 - rain * 0.85);
      const motion = reducedMotion ? 0 : 1;
      for (const f of flies) {
        const t = elapsed * f.speed * motion + f.phase;
        f.sprite.position.set(
          f.x + Math.sin(t) * 0.28 * motion,
          f.y + Math.sin(t * 1.4 + 1.2) * 0.16 * motion,
          f.z + Math.cos(t * 0.85) * 0.28 * motion,
        );
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2 + f.phase * 2);
        (f.sprite.material as THREE.SpriteMaterial).opacity = visibility * (0.35 + 0.65 * pulse) * 0.65;
      }
    },
  };
}
