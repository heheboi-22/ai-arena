import * as THREE from 'three';
import { heightAt } from './island';
import { stoneTexture } from './textures';

export interface WindmillHandle {
  group: THREE.Group;
  update(dt: number, wind: number): void;
}

export const WINDMILL_POS = { x: 2.72, z: -1.32, rotation: 0.66 };

export function buildWindmill(): WindmillHandle {
  const group = new THREE.Group();
  group.name = 'windmill';
  group.position.set(WINDMILL_POS.x, heightAt(WINDMILL_POS.x, WINDMILL_POS.z) - 0.05, WINDMILL_POS.z);
  group.rotation.y = WINDMILL_POS.rotation;

  const stone = new THREE.MeshStandardMaterial({
    color: 0xd9cdb7,
    map: stoneTexture(),
    roughness: 0.96,
    flatShading: true,
  });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7b573c, roughness: 0.9, flatShading: true });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x573d2c, roughness: 0.92, flatShading: true });
  const canvas = new THREE.MeshStandardMaterial({
    color: 0xf3e7ce,
    roughness: 0.85,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xa55742, roughness: 0.88, flatShading: true });

  const add = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // --- Tapered stone tower -------------------------------------------------
  const towerH = 2.25;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.66, towerH, 10), stone)).position.y = towerH / 2;
  // Stone plinth
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.74, 0.16, 10), stone)).position.y = 0.08;
  // Timber band at top of stone
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 10), darkWood)).position.y = towerH;

  // Upper wooden lantern room
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.42, 8), wood)).position.y = towerH + 0.24;
  // Conical cap
  const cap = add(new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.58, 10), roofMat));
  cap.position.y = towerH + 0.72;

  // Small door & window on the tower
  const door = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.06), darkWood));
  door.position.set(0, 0.34, 0.62);
  const doorFrame = add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.6, 0.04), wood));
  doorFrame.position.set(0, 0.34, 0.6);
  const win = add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.05), new THREE.MeshStandardMaterial({
    color: 0x304252,
    emissive: 0xffb85c,
    emissiveIntensity: 0,
    roughness: 0.3,
  })));
  win.position.set(0.02, 1.44, 0.53);
  const winFrame = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.04), wood));
  winFrame.position.set(0.02, 1.44, 0.51);

  // --- Rotating sail assembly ----------------------------------------------
  const rotor = new THREE.Group();
  rotor.position.set(0, towerH + 0.18, 0.56);
  group.add(rotor);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 8), darkWood);
  hub.rotation.x = Math.PI / 2;
  hub.castShadow = true;
  rotor.add(hub);

  const bladeLen = 1.68;
  const sailW = 0.42;
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    rotor.add(arm);

    // Main spar
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.07, bladeLen, 0.07), darkWood);
    spar.position.y = bladeLen / 2;
    spar.castShadow = true;
    arm.add(spar);

    // Sail lattice frame, offset to one side of the spar
    const sailStart = 0.34;
    const sailLen = bladeLen - sailStart - 0.06;
    const side = 1;
    const outerBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, sailLen, 0.035), wood);
    outerBar.position.set(side * sailW, sailStart + sailLen / 2, 0.02);
    outerBar.castShadow = true;
    arm.add(outerBar);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(sailW + 0.04, 0.035, 0.035), wood);
    topBar.position.set(side * sailW / 2, sailStart + sailLen, 0.02);
    topBar.castShadow = true;
    arm.add(topBar);

    const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(sailW + 0.04, 0.035, 0.035), wood);
    bottomBar.position.set(side * sailW / 2, sailStart, 0.02);
    bottomBar.castShadow = true;
    arm.add(bottomBar);

    for (let s = 0; s < 6; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(sailW, 0.022, 0.025), wood);
      slat.position.set(side * sailW / 2, sailStart + ((s + 0.5) / 6) * sailLen, 0.02);
      arm.add(slat);
    }

    // Cream canvas stretched over the lattice
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(sailW - 0.04, sailLen - 0.04), canvas);
    cloth.position.set(side * sailW / 2, sailStart + sailLen / 2, 0.005);
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    arm.add(cloth);
  }

  // Small tail pole so the cap reads as a real windmill
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.75), darkWood);
  tail.position.set(0, towerH + 0.7, -0.62);
  tail.rotation.x = -0.25;
  tail.castShadow = true;
  group.add(tail);

  let angle = 0.4;
  return {
    group,
    update(dt, wind) {
      // Wind-driven rotation: zero wind => stationary blades.
      angle += dt * wind * 2.15;
      rotor.rotation.z = -angle;
    },
  };
}
