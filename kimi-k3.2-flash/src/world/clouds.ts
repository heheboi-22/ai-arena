import * as THREE from 'three';
import { mulberry32 } from '../util/math';

export interface CloudsHandle {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  update: (dt: number, elapsed: number, wind: number, rain: number, reducedMotion: boolean) => void;
  getSampleX: () => number;
}

interface CloudItem {
  group: THREE.Group;
  baseAngle: number;
  radius: number;
  baseY: number;
  phase: number;
  scale: number;
}

export function createClouds(): CloudsHandle {
  const group = new THREE.Group();
  group.name = 'clouds';
  const rng = mulberry32(9201);

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.12,
  });

  const sphereGeo = new THREE.SphereGeometry(1, 20, 14);
  const clouds: CloudItem[] = [];

  // Curated to frame the sky around the island from the home view (none clipped at the
  // top edge, none between camera and island). Bounded wind-driven drift keeps them in frame.
  const specs = [
    { angle: -2.54, radius: 36, y: 4.25, scale: 1.08 },
    { angle: -2.15, radius: 40.5, y: 5.75, scale: 1.15 },
    { angle: -1.445, radius: 40.5, y: 1.75, scale: 1.25 },
    { angle: -1.355, radius: 36, y: -8, scale: 1.05 },
    { angle: -2.705, radius: 34.5, y: -5.25, scale: 0.98 },
  ];

  for (const spec of specs) {
    const cg = new THREE.Group();
    const puffs = 7 + Math.floor(rng() * 3);
    for (let i = 0; i < puffs; i++) {
      const m = new THREE.Mesh(sphereGeo, material);
      const fx = (i / (puffs - 1) - 0.5) * 4.2;
      const centerBoost = Math.exp(-fx * fx * 0.32);
      const r = (0.72 + centerBoost * 0.65 + rng() * 0.2);
      m.position.set(fx + (rng() - 0.5) * 0.3, centerBoost * 0.85 + (rng() - 0.4) * 0.25, (rng() - 0.5) * 1.35);
      m.scale.set(r * 1.15, r * 0.86, r);
      m.castShadow = false;
      cg.add(m);
    }
    cg.scale.setScalar(spec.scale);
    const x = Math.cos(spec.angle) * spec.radius;
    const z = Math.sin(spec.angle) * spec.radius;
    cg.position.set(x, spec.y, z);
    cg.rotation.y = -spec.angle + Math.PI / 2;
    group.add(cg);
    clouds.push({
      group: cg,
      baseAngle: spec.angle,
      radius: spec.radius,
      baseY: spec.y,
      phase: rng() * Math.PI * 2,
      scale: spec.scale,
    });
  }

  let driftPhase = 0;

  return {
    group,
    material,
    update(dt, elapsed, wind, rain, reducedMotion) {
      // Bounded drift driven by shared wind: clouds travel downwind and gently settle back
      // instead of orbiting 360 degrees through the camera. Zero wind holds angle still.
      driftPhase += wind * 0.14 * dt;
      for (const c of clouds) {
        const effAngle = c.baseAngle + Math.sin(driftPhase) * 0.16;
        const x = Math.cos(effAngle) * c.radius;
        const z = Math.sin(effAngle) * c.radius;
        const bob = reducedMotion ? 0 : Math.sin(elapsed * 0.32 + c.phase) * 0.22;
        c.group.position.set(x, c.baseY - rain * 1.1 + bob, z);
        c.group.rotation.y = -effAngle + Math.PI / 2;
        const s = c.scale * (1 + rain * 0.24);
        c.group.scale.set(s, s * (1 - rain * 0.08), s);
      }
      material.emissive.copy(material.color).multiplyScalar(1);
      material.emissiveIntensity = 0.12;
    },
    getSampleX() {
      return clouds[0].group.position.x;
    },
  };
}
