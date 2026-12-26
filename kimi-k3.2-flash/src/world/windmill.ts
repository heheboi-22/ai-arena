import * as THREE from 'three';
import { getWindmillPadY, WINDMILL_POS } from '../layout';
import { createPlasterTexture, createShingleTextures, createWoodTexture } from './textures';

export interface WindmillHandle {
  group: THREE.Group;
  update: (dt: number, wind: number) => void;
  getAngle: () => number;
}

const UP = new THREE.Vector3(0, 1, 0);

function beamBetween(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  w: number,
  d: number,
  mat: THREE.Material,
) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function createWindmill(): WindmillHandle {
  const group = new THREE.Group();
  group.name = 'windmill';
  group.position.set(WINDMILL_POS.x, getWindmillPadY(), WINDMILL_POS.z);
  group.rotation.y = WINDMILL_POS.rotY;

  const plasterMat = new THREE.MeshStandardMaterial({
    map: createPlasterTexture(),
    color: '#f7eedc',
    roughness: 0.9,
  });
  const woodTex = createWoodTexture();
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#b98c62', roughness: 0.86 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#5c3f29', roughness: 0.86 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#9c9589', roughness: 0.94, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({
    color: '#5c7280',
    roughness: 0.72,
    flatShading: true,
  });
  const shingle = createShingleTextures();
  void shingle;

  // Stone footing.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.5, 0.46, 8), stoneMat);
  base.rotation.y = Math.PI / 8;
  base.position.y = 0.19;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Tapered octagonal tower (flat faces toward +z / -z / ±x).
  const towerBottom = 0.3;
  const towerH = 3.75;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 1.36, towerH, 8), plasterMat);
  tower.rotation.y = Math.PI / 8;
  tower.position.y = towerBottom + towerH / 2;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  // Dark timber bands.
  for (const y of [0.52, 2.75, 4.02]) {
    const t = (y - towerBottom) / towerH;
    const r = 1.36 + (0.94 - 1.36) * t;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.035, r + 0.04, 0.13, 8), darkWood);
    band.rotation.y = Math.PI / 8;
    band.position.y = y;
    band.castShadow = true;
    group.add(band);
  }

  // Conical slate cap with overhang.
  const capBaseY = 4.06;
  const capH = 1.3;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.26, capH, 8), capMat);
  cap.rotation.y = Math.PI / 8;
  cap.position.y = capBaseY + capH / 2 - 0.05;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  // Cap roof ribs along the 8 ridges.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    beamBetween(
      group,
      new THREE.Vector3(Math.sin(a) * 1.24, capBaseY - 0.02, Math.cos(a) * 1.24),
      new THREE.Vector3(0, capBaseY + capH - 0.05, 0),
      0.045,
      0.045,
      darkWood,
    );
  }
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#d6a84e', metalness: 0.6, roughness: 0.35 }),
  );
  finial.position.y = capBaseY + capH + 0.02;
  group.add(finial);

  // Balcony gallery ring with brackets and railing.
  const galleryY = 1.62;
  const galleryR = 1.72;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(galleryR, galleryR, 0.11, 8), woodMat);
  deck.rotation.y = Math.PI / 8;
  deck.position.y = galleryY;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const railVerts: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    railVerts.push(new THREE.Vector3(Math.sin(a) * (galleryR - 0.04), galleryY + 0.42, Math.cos(a) * (galleryR - 0.04)));
    // Mid-posts (2 per side) -> 16 posts total below.
  }
  for (let i = 0; i < 8; i++) {
    const a0 = railVerts[i];
    const a1 = railVerts[(i + 1) % 8];
    beamBetween(group, a0, a1, 0.055, 0.055, darkWood);
    for (const f of [0, 0.33, 0.67]) {
      const px = a0.x + (a1.x - a0.x) * f;
      const pz = a0.z + (a1.z - a0.z) * f;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.055), darkWood);
      post.position.set(px, galleryY + 0.22, pz);
      post.castShadow = true;
      group.add(post);
    }
    // Diagonal support bracket to tower wall.
    const midX = (a0.x + a1.x) * 0.5 * 0.92;
    const midZ = (a0.z + a1.z) * 0.5 * 0.92;
    beamBetween(group, new THREE.Vector3(midX * 0.62, galleryY - 0.52, midZ * 0.62), new THREE.Vector3(midX, galleryY - 0.06, midZ), 0.065, 0.065, darkWood);
  }

  // Ground door below the gallery + little stoop.
  const doorZ = 1.18;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.14, 0.1), darkWood);
  doorFrame.position.set(0, 0.95, doorZ - 0.03);
  group.add(doorFrame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.02, 0.08), woodMat);
  door.position.set(0, 0.92, doorZ + 0.01);
  door.castShadow = true;
  group.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), capMat);
  knob.position.set(0.19, 0.92, doorZ + 0.07);
  group.add(knob);
  for (let s = 0; s < 2; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.9 - s * 0.14, 0.11, 0.3), stoneMat);
    step.position.set(0, 0.32 - s * 0.1, doorZ + 0.22 + s * 0.22);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }

  // Tower windows above gallery.
  const glassMat = new THREE.MeshStandardMaterial({ color: '#4f6273', roughness: 0.2, metalness: 0.2 });
  for (const a of [0, Math.PI * 0.5, Math.PI]) {
    const wy = 2.9;
    const t = (wy - towerBottom) / towerH;
    const r = 1.36 + (0.94 - 1.36) * t;
    const wGroup = new THREE.Group();
    wGroup.position.set(Math.sin(a) * (r + 0.01), wy, Math.cos(a) * (r + 0.01));
    wGroup.rotation.y = a;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.07), darkWood);
    wGroup.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.08), glassMat);
    wGroup.add(glass);
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.02), woodMat);
    mull.position.z = 0.045;
    wGroup.add(mull);
    group.add(wGroup);
  }

  // Windshaft projecting from the cap so the sails clear the balcony with margin.
  const hubPos = new THREE.Vector3(0, 4.58, 2.38);
  beamBetween(group, new THREE.Vector3(0, 4.22, 0.7), new THREE.Vector3(0, 4.56, 2.36), 0.27, 0.27, darkWood);
  beamBetween(group, new THREE.Vector3(0, 3.4, 1.12), new THREE.Vector3(0, 4.34, 2.06), 0.1, 0.1, darkWood);

  // Rotor with 4 lattice-and-canvas sails.
  const rotorMount = new THREE.Group();
  rotorMount.position.copy(hubPos);
  rotorMount.rotation.x = 0.12; // classic upward tilt of windshaft
  group.add(rotorMount);

  const spinGroup = new THREE.Group();
  rotorMount.add(spinGroup);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10), darkWood);
  hub.rotation.x = Math.PI / 2;
  hub.castShadow = true;
  spinGroup.add(hub);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.24, 10), woodMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.33;
  spinGroup.add(nose);

  // Billowed canvas geometry shared by all four sails.
  const clothGeo = new THREE.PlaneGeometry(0.62, 1.92, 6, 10);
  const cpos = clothGeo.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    const x = cpos.getX(i);
    const u = x / 0.62 + 0.5;
    cpos.setZ(i, Math.sin(u * Math.PI) * 0.07);
  }
  clothGeo.computeVertexNormals();
  const clothMat = new THREE.MeshStandardMaterial({
    color: '#faf1dc',
    roughness: 0.88,
    side: THREE.DoubleSide,
  });

  const armLen = 2.82;
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    // Main stock.
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, armLen, 0.11), darkWood);
    stock.position.set(0, armLen / 2 - 0.12, 0);
    stock.castShadow = true;
    arm.add(stock);
    // Lattice side rails.
    for (const lx of [0.12, 0.76]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 2.16, 0.034), woodMat);
      rail.position.set(lx, 1.6, 0);
      rail.castShadow = true;
      arm.add(rail);
    }
    // Lattice crossbars.
    for (let r = 0; r < 9; r++) {
      const ry = 0.58 + r * 0.25;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.03, 0.03), woodMat);
      bar.position.set(0.42, ry, 0);
      bar.castShadow = true;
      arm.add(bar);
    }
    // Cream canvas cloth billowing slightly forward.
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.44, 1.6, 0.042);
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    arm.add(cloth);
    spinGroup.add(arm);
  }

  let angle = 0.4;
  spinGroup.rotation.z = angle;

  return {
    group,
    update(dt, wind) {
      // Pure function of the shared wind state: 0 wind -> stationary sails.
      const omega = (wind < 0.002 ? 0 : wind) * 2.35;
      angle = (angle + omega * dt) % (Math.PI * 2);
      spinGroup.rotation.z = angle;
    },
    getAngle() {
      return angle;
    },
  };
}
