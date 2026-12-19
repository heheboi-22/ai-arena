import * as THREE from 'three';
import { HOUSE_POS, getTerrainHeight } from './terrain';
import type { ProceduralTextureSet } from './textures';
import type { WorldVisualState } from '../state/worldState';

interface SmokePuff {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  speedY: number;
  driftScale: number;
  baseScale: number;
  seed: number;
}

export interface HouseBuild {
  group: THREE.Group;
  hitTarget: THREE.Group;
  update: (dt: number, elapsed: number, visual: WorldVisualState) => void;
}

function markInteractive(object: THREE.Object3D): void {
  object.traverse((child) => {
    child.userData.interactive = 'house';
  });
}

function createWindowAssembly(
  width: number,
  height: number,
  glassMat: THREE.MeshStandardMaterial,
  woodMat: THREE.MeshStandardMaterial,
  shutterMat: THREE.MeshStandardMaterial,
  withShutters = true,
  withFlowerBox = false,
): THREE.Group {
  const win = new THREE.Group();

  // Dark backing behind mullions and recessed glow pane.
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.05), glassMat);
  glass.position.z = 0.015;
  win.add(glass);

  // Outer casing frame.
  const frameT = 0.055;
  const frameD = 0.09;
  const top = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 2, frameT, frameD), woodMat);
  top.position.set(0, height / 2 + frameT / 2, 0.03);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 3.2, frameT * 1.15, frameD * 1.55), woodMat);
  sill.position.set(0, -height / 2 - frameT * 0.45, 0.055);
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, height, frameD), woodMat);
  left.position.set(-width / 2 - frameT / 2, 0, 0.03);
  const right = new THREE.Mesh(new THREE.BoxGeometry(frameT, height, frameD), woodMat);
  right.position.set(width / 2 + frameT / 2, 0, 0.03);
  win.add(top, sill, left, right);

  // Cross mullions.
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, height, 0.035), woodMat);
  vBar.position.z = 0.045;
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.03, 0.035), woodMat);
  hBar.position.z = 0.045;
  win.add(vBar, hBar);

  if (withShutters) {
    const sw = width * 0.46;
    const shutterGeo = new THREE.BoxGeometry(sw, height + 0.02, 0.04);
    const lShutter = new THREE.Mesh(shutterGeo, shutterMat);
    lShutter.position.set(-width / 2 - frameT - sw / 2 - 0.015, 0, 0.032);
    lShutter.castShadow = true;
    const rShutter = new THREE.Mesh(shutterGeo, shutterMat);
    rShutter.position.set(width / 2 + frameT + sw / 2 + 0.015, 0, 0.032);
    rShutter.castShadow = true;
    win.add(lShutter, rShutter);
  }

  if (withFlowerBox) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.11, 0.16), woodMat);
    box.position.set(0, -height / 2 - 0.11, 0.11);
    box.castShadow = true;
    win.add(box);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#5c844a', roughness: 0.9 });
    const bloomMatA = new THREE.MeshStandardMaterial({ color: '#d98a6c', roughness: 0.78 });
    const bloomMatB = new THREE.MeshStandardMaterial({ color: '#e8c471', roughness: 0.78 });
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), leafMat);
      tuft.position.set(i * 0.09, -height / 2 - 0.02, 0.12 + (i % 2) * 0.02);
      tuft.scale.set(1.1, 0.85, 0.9);
      win.add(tuft);
      if (Math.abs(i) !== 1) {
        const bloom = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 6, 5),
          i === 0 ? bloomMatB : bloomMatA,
        );
        bloom.position.set(i * 0.095, -height / 2 + 0.03, 0.13);
        win.add(bloom);
      }
    }
  }

  return win;
}

export function createHouse(textures: ProceduralTextureSet): HouseBuild {
  const group = new THREE.Group();
  group.name = 'cottage';
  const groundY = getTerrainHeight(HOUSE_POS.x, HOUSE_POS.z);
  group.position.set(HOUSE_POS.x, groundY, HOUSE_POS.z);
  group.rotation.y = HOUSE_POS.rotY;

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#fdf9f2',
    map: textures.stuccoMap,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.018,
    roughness: 0.88,
    metalness: 0.01,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#f2e4d3',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.024,
    roughness: 0.84,
    metalness: 0.02,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#9c7858',
    map: textures.woodMap,
    roughness: 0.86,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#f8ece3',
    map: textures.roofMap,
    bumpMap: textures.roofBump,
    bumpScale: 0.045,
    roughness: 0.8,
    metalness: 0.03,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#ebe6db',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.035,
    roughness: 0.92,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    color: '#5a7a72',
    roughness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c9a156',
    roughness: 0.35,
    metalness: 0.75,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#3f4348',
    roughness: 0.55,
    metalness: 0.65,
  });

  // Shared controllable material for glowing window panes and porch lantern.
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#46586b',
    emissive: '#ffad44',
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0.15,
  });
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: '#c7c2b0',
    emissive: '#ffbb56',
    emissiveIntensity: 0,
    roughness: 0.3,
  });

  // Stone plinth extends below terrain so zero gap shows on sloped ground.
  const plinthH = 0.64;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.06, plinthH, 1.56), stoneMat);
  plinth.position.set(0, -plinthH / 2 + 0.18, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main stucco house body.
  const bodyW = 1.92;
  const bodyH = 1.18;
  const bodyD = 1.42;
  const bodyY = 0.18 + bodyH / 2;
  const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), wallMat);
  body.position.set(0, bodyY, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Triangular stucco gable ends under the roof pitch.
  const roofRise = 1.05;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-bodyD / 2, 0);
  gableShape.lineTo(bodyD / 2, 0);
  gableShape.lineTo(0, roofRise);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: bodyW,
    bevelEnabled: false,
  });
  gableGeo.center();
  gableGeo.rotateY(Math.PI / 2);
  const gables = new THREE.Mesh(gableGeo, wallMat);
  gables.position.set(0, 0.18 + bodyH + roofRise / 2, 0);
  gables.castShadow = true;
  gables.receiveShadow = true;
  group.add(gables);

  // Timber corner posts for crafted cottage silhouette.
  const cornerGeo = new THREE.BoxGeometry(0.11, bodyH + 0.04, 0.11);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(cornerGeo, darkWoodMat);
      post.position.set(sx * (bodyW / 2 - 0.02), bodyY, sz * (bodyD / 2 - 0.02));
      post.castShadow = true;
      group.add(post);
    }
  }
  // Horizontal timber stringcourse along top of walls.
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.08, 0.08, 0.08), darkWoodMat);
  frontBeam.position.set(0, 0.18 + bodyH - 0.04, bodyD / 2 + 0.01);
  const backBeam = frontBeam.clone();
  backBeam.position.z = -bodyD / 2 - 0.01;
  group.add(frontBeam, backBeam);

  // Two pitched roof planes with generous cozy overhang.
  const eaveOverhangX = 0.22;
  const eaveOverhangZ = 0.28;
  const halfSpan = bodyD / 2 + eaveOverhangZ;
  const slopeAngle = Math.atan2(roofRise, bodyD / 2);
  const slopeLen = halfSpan / Math.cos(slopeAngle) + 0.08;
  const roofThick = 0.11;
  const roofLen = bodyW + eaveOverhangX * 2;

  const roofSlopeGeo = new THREE.BoxGeometry(roofLen, roofThick, slopeLen);
  const midZ = (Math.cos(slopeAngle) * slopeLen) / 2 - 0.03;
  const midY = 0.18 + bodyH + roofRise - (Math.sin(slopeAngle) * slopeLen) / 2 + 0.06;

  const frontRoof = new THREE.Mesh(roofSlopeGeo, roofMat);
  frontRoof.position.set(0, midY, midZ);
  frontRoof.rotation.x = slopeAngle;
  frontRoof.castShadow = true;
  frontRoof.receiveShadow = true;

  const backRoof = new THREE.Mesh(roofSlopeGeo, roofMat);
  backRoof.position.set(0, midY, -midZ);
  backRoof.rotation.x = -slopeAngle;
  backRoof.castShadow = true;
  backRoof.receiveShadow = true;
  group.add(frontRoof, backRoof);

  // Ridge cap timber beam running across roof peak.
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofLen + 0.08, 0.12, 0.14), darkWoodMat);
  ridge.position.set(0, 0.18 + bodyH + roofRise + 0.08, 0);
  ridge.castShadow = true;
  group.add(ridge);

  // Subtle carved fascia trim boards along gable rakes.
  const rakeGeo = new THREE.BoxGeometry(0.07, 0.1, slopeLen + 0.04);
  for (const sx of [-1, 1]) {
    const fRake = new THREE.Mesh(rakeGeo, darkWoodMat);
    fRake.position.set(sx * (roofLen / 2 - 0.02), midY - 0.02, midZ);
    fRake.rotation.x = slopeAngle;
    const bRake = new THREE.Mesh(rakeGeo, darkWoodMat);
    bRake.position.set(sx * (roofLen / 2 - 0.02), midY - 0.02, -midZ);
    bRake.rotation.x = -slopeAngle;
    group.add(fRake, bRake);
  }

  // Front roof dormer with cozy attic window.
  const dormer = new THREE.Group();
  dormer.position.set(0.32, 0.18 + bodyH + 0.44, 0.36);
  const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.56), wallMat);
  dBody.castShadow = true;
  dBody.receiveShadow = true;
  dormer.add(dBody);
  const dRoofSlopeGeo = new THREE.BoxGeometry(0.38, 0.07, 0.66);
  const dRoofL = new THREE.Mesh(dRoofSlopeGeo, roofMat);
  dRoofL.position.set(-0.15, 0.3, 0.02);
  dRoofL.rotation.z = 0.58;
  dRoofL.castShadow = true;
  const dRoofR = new THREE.Mesh(dRoofSlopeGeo, roofMat);
  dRoofR.position.set(0.15, 0.3, 0.02);
  dRoofR.rotation.z = -0.58;
  dRoofR.castShadow = true;
  const dRidge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.68), darkWoodMat);
  dRidge.position.set(0, 0.41, 0.02);
  const dWin = createWindowAssembly(0.28, 0.28, glassMat, darkWoodMat, shutterMat, false, false);
  dWin.position.set(0, -0.02, 0.28);
  dormer.add(dRoofL, dRoofR, dRidge, dWin);
  group.add(dormer);

  // Fieldstone chimney piercing the left-rear roof slope cleanly.
  const chimneyBaseY = 0.18 + bodyH + 0.1;
  const chimneyH = 1.38;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.34, chimneyH, 0.34), stoneMat);
  chimney.position.set(-0.58, chimneyBaseY + chimneyH / 2 - 0.1, -0.26);
  chimney.castShadow = true;
  chimney.receiveShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.44), stoneMat);
  chimneyCap.position.set(-0.58, chimneyBaseY + chimneyH - 0.06, -0.26);
  chimneyCap.castShadow = true;
  const potMat = new THREE.MeshStandardMaterial({ color: '#9c5a42', roughness: 0.78 });
  const chimneyPot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.18, 10), potMat);
  chimneyPot.position.set(-0.58, chimneyBaseY + chimneyH + 0.07, -0.26);
  chimneyPot.castShadow = true;
  group.add(chimney, chimneyCap, chimneyPot);

  // Front stoop, recessed timber door, canopy hood, and hanging lantern.
  const frontZ = bodyD / 2;
  const stoop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.48), stoneMat);
  stoop.position.set(-0.28, 0.08, frontZ + 0.22);
  stoop.castShadow = true;
  stoop.receiveShadow = true;
  group.add(stoop);

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.78, 0.08), darkWoodMat);
  doorFrame.position.set(-0.28, 0.18 + 0.39, frontZ + 0.02);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.7, 0.07), woodMat);
  door.position.set(-0.28, 0.18 + 0.36, frontZ + 0.04);
  door.castShadow = true;
  const doorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), brassMat);
  doorKnob.position.set(-0.14, 0.18 + 0.34, frontZ + 0.09);
  const doorWindow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.03), glassMat);
  doorWindow.position.set(-0.28, 0.18 + 0.52, frontZ + 0.075);
  group.add(doorFrame, door, doorKnob, doorWindow);

  // Small porch canopy supported by angled timber brackets.
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.07, 0.44), roofMat);
  hood.position.set(-0.28, 0.18 + 0.87, frontZ + 0.21);
  hood.rotation.x = 0.28;
  hood.castShadow = true;
  group.add(hood);
  for (const bx of [-0.56, 0.0]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.055), darkWoodMat);
    brace.position.set(bx, 0.18 + 0.74, frontZ + 0.16);
    brace.rotation.x = -0.65;
    group.add(brace);
  }

  // Hanging lantern beside the front door.
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.18), ironMat);
  bracket.position.set(0.08, 0.18 + 0.72, frontZ + 0.09);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.07, 6), ironMat);
  lanternCap.position.set(0.08, 0.18 + 0.65, frontZ + 0.16);
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.1, 6), lanternBulbMat);
  lanternGlass.position.set(0.08, 0.18 + 0.58, frontZ + 0.16);
  group.add(bracket, lanternCap, lanternGlass);

  // Windows on all facades so every orbit angle feels detailed.
  const frontWin = createWindowAssembly(0.4, 0.42, glassMat, darkWoodMat, shutterMat, true, true);
  frontWin.position.set(0.46, bodyY - 0.02, frontZ);
  group.add(frontWin);

  const rightWin = createWindowAssembly(0.44, 0.42, glassMat, darkWoodMat, shutterMat, true, true);
  rightWin.rotation.y = Math.PI / 2;
  rightWin.position.set(bodyW / 2, bodyY, 0.02);
  group.add(rightWin);

  const leftWin = createWindowAssembly(0.38, 0.4, glassMat, darkWoodMat, shutterMat, true, false);
  leftWin.rotation.y = -Math.PI / 2;
  leftWin.position.set(-bodyW / 2, bodyY + 0.02, 0.08);
  group.add(leftWin);

  const backWinA = createWindowAssembly(0.38, 0.38, glassMat, darkWoodMat, shutterMat, true, false);
  backWinA.rotation.y = Math.PI;
  backWinA.position.set(0.4, bodyY + 0.02, -frontZ);
  group.add(backWinA);

  const backWinB = createWindowAssembly(0.34, 0.34, glassMat, darkWoodMat, shutterMat, false, false);
  backWinB.rotation.y = Math.PI;
  backWinB.position.set(-0.46, bodyY + 0.06, -frontZ);
  group.add(backWinB);

  const gableWinR = createWindowAssembly(0.28, 0.28, glassMat, darkWoodMat, shutterMat, false, false);
  gableWinR.rotation.y = Math.PI / 2;
  gableWinR.position.set(bodyW / 2, 0.18 + bodyH + 0.38, 0);
  group.add(gableWinR);

  // Subtle amber spill lights around the cottage when lights turn on.
  const porchLight = new THREE.PointLight('#ffaa46', 0, 7.5, 1.85);
  porchLight.position.set(0.18, 0.92, frontZ + 0.72);
  group.add(porchLight);

  const sideLight = new THREE.PointLight('#ffa244', 0, 5.2, 2.0);
  sideLight.position.set(bodyW / 2 + 0.55, 0.95, 0.05);
  group.add(sideLight);

  // Soft warm ground halo card under porch only visible when lights are active.
  const haloMat = new THREE.SpriteMaterial({
    map: textures.smokePuffMap,
    color: '#ffba5a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lanternHalo = new THREE.Sprite(haloMat);
  lanternHalo.position.set(0.08, 0.18 + 0.58, frontZ + 0.19);
  lanternHalo.scale.set(0.65, 0.65, 1);
  group.add(lanternHalo);

  // Chimney smoke puff pool drifting along shared wind vector.
  const smokeOrigin = new THREE.Vector3(-0.58, chimneyBaseY + chimneyH + 0.24, -0.26);
  const smokePuffs: SmokePuff[] = [];
  const puffCount = 7;
  for (let i = 0; i < puffCount; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.smokePuffMap,
      color: '#ece6da',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(smokeOrigin);
    group.add(sprite);
    smokePuffs.push({
      sprite,
      age: (i / puffCount) * 4.5,
      life: 4.2 + (i % 3) * 0.45,
      speedY: 0.48 + (i % 2) * 0.1,
      driftScale: 0.85 + (i % 3) * 0.15,
      baseScale: 0.22 + (i % 2) * 0.04,
      seed: i * 1.9,
    });
  }

  markInteractive(group);

  // Reuse world-to-local direction conversion once per update without allocating.
  const invCos = Math.cos(-HOUSE_POS.rotY);
  const invSin = Math.sin(-HOUSE_POS.rotY);

  return {
    group,
    hitTarget: group,
    update: (dt: number, elapsed: number, visual: WorldVisualState) => {
      const lit = visual.houseLightIntensity;
      const twilightBoost = 0.72 + visual.nightFactor * 0.65 + visual.sunsetFactor * 0.25;
      const rainBoost = 1 + visual.rainIntensity * 0.22;

      // Windows visibly warm in daylight when toggled on, and glow vividly at dusk/night.
      glassMat.color.setHex(lit > 0.05 ? 0xffd79b : 0x46586b).lerp(
        new THREE.Color('#46586b'),
        1 - Math.min(1, lit * 1.15),
      );
      glassMat.emissiveIntensity = lit * 1.95 * twilightBoost * rainBoost;
      lanternBulbMat.emissiveIntensity = lit * 2.4 * twilightBoost;

      const lightStrength = lit * (2.6 + visual.nightFactor * 5.2 + visual.rainIntensity * 1.2);
      porchLight.intensity = lightStrength;
      sideLight.intensity = lightStrength * 0.48;
      haloMat.opacity = lit * (0.28 + visual.nightFactor * 0.34);

      // Cozy smoke rises subtly by day and gets slightly fuller when lights are on.
      const smokeVis = (0.16 + lit * 0.24) * (1 - visual.rainIntensity * 0.45);
      const localWindX = visual.windDirX * invCos - visual.windDirZ * invSin;
      const localWindZ = visual.windDirX * invSin + visual.windDirZ * invCos;
      const windSpeed = visual.wind * 1.35;

      for (const puff of smokePuffs) {
        if (visual.reducedMotion) {
          puff.sprite.visible = lit > 0.1;
          const staticT = 0.28 + (puff.seed % 0.6);
          puff.sprite.position.set(
            smokeOrigin.x + localWindX * windSpeed * staticT * 0.35,
            smokeOrigin.y + staticT * 1.1,
            smokeOrigin.z + localWindZ * windSpeed * staticT * 0.35,
          );
          const s = puff.baseScale + staticT * 0.32;
          puff.sprite.scale.set(s, s, 1);
          puff.sprite.material.opacity = smokeVis * 0.45;
          continue;
        }
        puff.sprite.visible = true;
        puff.age += dt;
        if (puff.age >= puff.life) {
          puff.age -= puff.life;
        }
        const t = puff.age / puff.life;
        const rise = t * 1.95 * (puff.speedY / 0.5);
        const driftDist = Math.pow(t, 1.3) * (0.25 + windSpeed * 1.65) * puff.driftScale;
        const curl = Math.sin(elapsed * 0.9 + puff.seed + t * 4) * 0.08 * t;
        puff.sprite.position.set(
          smokeOrigin.x + localWindX * driftDist + curl,
          smokeOrigin.y + rise,
          smokeOrigin.z + localWindZ * driftDist - curl * 0.6,
        );
        const s = puff.baseScale + t * 0.62;
        puff.sprite.scale.set(s, s, 1);
        const fade = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t);
        puff.sprite.material.opacity = fade * smokeVis;
      }
    },
  };
}
