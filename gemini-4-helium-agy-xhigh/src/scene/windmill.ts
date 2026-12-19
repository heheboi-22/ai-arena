import * as THREE from 'three';
import { WINDMILL_POS, getTerrainHeight } from './terrain';
import type { ProceduralTextureSet } from './textures';
import type { WorldVisualState } from '../state/worldState';

export interface WindmillBuild {
  group: THREE.Group;
  update: (dt: number, visual: WorldVisualState) => void;
}

export function createWindmill(textures: ProceduralTextureSet): WindmillBuild {
  const group = new THREE.Group();
  group.name = 'windmill';
  const groundY = getTerrainHeight(WINDMILL_POS.x, WINDMILL_POS.z);
  group.position.set(WINDMILL_POS.x, groundY, WINDMILL_POS.z);
  group.rotation.y = WINDMILL_POS.rotY;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#eae4d8',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.04,
    roughness: 0.92,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: '#fcf7ee',
    map: textures.stuccoMap,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.02,
    roughness: 0.88,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#ecdcc9',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.022,
    roughness: 0.84,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#9c7858',
    map: textures.woodMap,
    roughness: 0.86,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: '#cfc0b3',
    map: textures.roofMap,
    bumpMap: textures.roofBump,
    bumpScale: 0.03,
    roughness: 0.82,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    color: '#fdfaf3',
    map: textures.sailMap,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#464a50',
    roughness: 0.48,
    metalness: 0.65,
  });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: '#4d6175',
    roughness: 0.25,
    metalness: 0.2,
  });

  // Stone foundation buried into the knoll top so no edge floats.
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 0.72, 12), stoneMat);
  plinth.position.y = -0.14;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Lower stone tower skirt.
  const baseTower = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.9, 0.96, 12), stoneMat);
  baseTower.position.y = 0.66;
  baseTower.castShadow = true;
  baseTower.receiveShadow = true;
  group.add(baseTower);

  // Decorative timber collar ring separating masonry and plaster.
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.055, 8, 20), darkWoodMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.15;
  group.add(collar);

  // Upper tapered stucco tower.
  const upperTower = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.75, 1.66, 12), plasterMat);
  upperTower.position.y = 1.97;
  upperTower.castShadow = true;
  upperTower.receiveShadow = true;
  group.add(upperTower);

  // Arched wooden doorway facing toward the path.
  const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), darkWoodMat);
  doorArch.rotation.x = Math.PI / 2;
  doorArch.position.set(0, 0.68, 0.8);
  const doorBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.14), darkWoodMat);
  doorBody.position.set(0, 0.4, 0.8);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.09), woodMat);
  doorPanel.position.set(0, 0.4, 0.84);
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.3), stoneMat);
  step.position.set(0, 0.14, 0.94);
  step.receiveShadow = true;
  group.add(doorArch, doorBody, doorPanel, step);

  // Small recessed tower windows for crafted scale.
  const winAngles = [0.15, 2.25, -2.05];
  for (let i = 0; i < winAngles.length; i++) {
    const a = winAngles[i];
    const wy = i === 0 ? 1.88 : 1.56;
    const rad = 0.75 - ((wy - 1.14) / 1.66) * 0.21;
    const wGroup = new THREE.Group();
    wGroup.position.set(Math.sin(a) * rad, wy, Math.cos(a) * rad);
    wGroup.rotation.y = a;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.08), darkWoodMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.09), windowGlassMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.12), darkWoodMat);
    sill.position.y = -0.17;
    wGroup.add(frame, pane, sill);
    group.add(wGroup);
  }

  // Rotating cap collar & dome roof.
  const capTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.57, 0.12, 12), darkWoodMat);
  capTrim.position.y = 2.8;
  group.add(capTrim);

  const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat);
  capDome.position.y = 2.82;
  capDome.scale.set(1, 1.05, 1.08);
  capDome.castShadow = true;
  group.add(capDome);

  const capFinial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 8), darkWoodMat);
  capFinial.position.y = 3.5;
  group.add(capFinial);

  // Small tail vane on the back of the cap.
  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.65), darkWoodMat);
  tailBoom.position.set(0, 3.04, -0.72);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.34), woodMat);
  tailFin.position.set(0, 3.12, -1.04);
  tailFin.castShadow = true;
  group.add(tailBoom, tailFin);

  // Sail hub & four latticed wooden blades angled to catch the wind.
  const rotorPivot = new THREE.Group();
  rotorPivot.name = 'windmill-rotor';
  rotorPivot.position.set(0, 3.02, 0.68);
  group.add(rotorPivot);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10), darkWoodMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -0.06;
  const hubNose = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 10), ironMat);
  hubNose.rotation.x = Math.PI / 2;
  hubNose.position.z = 0.21;
  const hubRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), darkWoodMat);
  hubRing.rotation.x = Math.PI / 2;
  hubRing.position.z = 0.08;
  rotorPivot.add(shaft, hubNose, hubRing);

  const bladeLen = 1.62;
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2 + 0.36;

    // Slight blade pitch around arm axis makes the miniature silhouette catch specular light.
    const blade = new THREE.Group();
    blade.rotation.y = 0.22;
    blade.position.z = 0.08;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.06, bladeLen, 0.055), darkWoodMat);
    spar.position.y = bladeLen / 2;
    spar.castShadow = true;
    blade.add(spar);

    // Lattice crossbars along outer three-quarters of each arm.
    const sailStart = 0.34;
    const sailLen = bladeLen - sailStart - 0.06;
    const sailW = 0.36;
    for (let r = 0; r <= 4; r++) {
      const ry = sailStart + (r / 4) * sailLen;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sailW + 0.04, 0.025, 0.028), woodMat);
      bar.position.set(sailW / 2, ry, 0);
      blade.add(bar);
    }
    const outerRail = new THREE.Mesh(new THREE.BoxGeometry(0.025, sailLen + 0.04, 0.028), woodMat);
    outerRail.position.set(sailW + 0.01, sailStart + sailLen / 2, 0);
    blade.add(outerRail);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(sailW - 0.02, sailLen), sailMat);
    cloth.position.set(sailW / 2 + 0.005, sailStart + sailLen / 2, 0.016);
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    blade.add(cloth);

    arm.add(blade);
    rotorPivot.add(arm);
  }

  let spinSpeed = 0.35;

  return {
    group,
    update: (dt: number, visual: WorldVisualState) => {
      // At zero wind the windmill comes cleanly to a stop.
      const targetSpeed = visual.wind < 0.008 ? 0 : visual.wind * 2.55;
      spinSpeed += (targetSpeed - spinSpeed) * (1 - Math.exp(-3.6 * dt));
      if (spinSpeed < 0.002 && visual.wind < 0.008) {
        spinSpeed = 0;
      }
      rotorPivot.rotation.z -= spinSpeed * dt;
    },
  };
}
