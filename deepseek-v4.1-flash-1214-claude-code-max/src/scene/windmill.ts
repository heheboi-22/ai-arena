import * as THREE from 'three';
import { WINDMILL } from './terrain';
import { createGrainTexture, createMasonryTexture } from '../utils/textures';

export interface WindmillBuild {
  group: THREE.Group;
  rotor: THREE.Group;
}

const TOWER_BOTTOM_Y = 0.26;
const TOWER_HEIGHT = 2.2;
const TOWER_BOTTOM_R = 0.64;
const TOWER_TOP_R = 0.42;
const TOWER_TOP_Y = TOWER_BOTTOM_Y + TOWER_HEIGHT;
const HUB_Y = 2.86;

function towerRadiusAt(y: number): number {
  const t = THREE.MathUtils.clamp((y - TOWER_BOTTOM_Y) / TOWER_HEIGHT, 0, 1);
  return THREE.MathUtils.lerp(TOWER_BOTTOM_R, TOWER_TOP_R, t);
}

function archShape(width: number, height: number): THREE.Shape {
  const r = width / 2;
  const straight = height - r;
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, straight);
  s.absarc(0, straight, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  return s;
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  cast = true,
  receive = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

export function buildWindmill(): WindmillBuild {
  const group = new THREE.Group();
  group.name = 'windmill';
  group.position.set(WINDMILL.x, WINDMILL.padY, WINDMILL.z);
  group.rotation.y = WINDMILL.rotY;

  const stucco = createGrainTexture(31, 1.6, 1.4, 0.08);
  const stoneTex = createMasonryTexture(2, 1.1);
  const cream = new THREE.MeshStandardMaterial({ color: '#efdcc0', map: stucco, roughness: 0.94 });
  const wood = new THREE.MeshStandardMaterial({ color: '#6f4b35', roughness: 0.84 });
  const woodDark = new THREE.MeshStandardMaterial({ color: '#56392a', roughness: 0.86 });
  const stone = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.94 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#944838', roughness: 0.84 });
  const capRim = new THREE.MeshStandardMaterial({ color: '#5e4132', roughness: 0.86 });
  const linen = new THREE.MeshStandardMaterial({ color: '#f3e8d2', roughness: 0.92 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: '#55727e', roughness: 0.22, metalness: 0.2 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#7f5a3e', roughness: 0.82 });

  // ---- Stone footing -------------------------------------------------------
  const footing = addMesh(group, new THREE.CylinderGeometry(0.79, 0.86, 0.3, 18), stone);
  footing.position.y = 0.12;
  const step = addMesh(group, new THREE.BoxGeometry(0.54, 0.09, 0.34), stone);
  step.position.set(0, 0.045, 0.88);

  // ---- Tapered tower -------------------------------------------------------
  const tower = addMesh(
    group,
    new THREE.CylinderGeometry(TOWER_TOP_R, TOWER_BOTTOM_R, TOWER_HEIGHT, 20, 1),
    cream,
  );
  tower.position.y = TOWER_BOTTOM_Y + TOWER_HEIGHT / 2;

  // Timber bands hugging the tower.
  const bandAt = (y: number, height: number, pad: number, mat: THREE.Material) => {
    const rTop = towerRadiusAt(y + height) + pad;
    const rBot = towerRadiusAt(y) + pad;
    const band = addMesh(group, new THREE.CylinderGeometry(rTop, rBot, height, 20, 1, false), mat);
    band.position.y = y + height / 2;
    return band;
  };
  bandAt(0.52, 0.08, 0.017, wood);
  bandAt(2.34, 0.11, 0.022, wood);

  // ---- Gallery deck & railing ---------------------------------------------
  const galleryY = 1.12;
  const deck = addMesh(group, new THREE.CylinderGeometry(0.84, 0.8, 0.07, 20), wood);
  deck.position.y = galleryY;
  const railR = 0.8;
  const postGeo = new THREE.BoxGeometry(0.036, 0.27, 0.036);
  const posts = 12;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2 + 0.13;
    const post = addMesh(group, postGeo, woodDark);
    post.position.set(Math.cos(a) * railR, galleryY + 0.17, Math.sin(a) * railR);
  }
  const railTopGeo = new THREE.TorusGeometry(railR, 0.026, 6, 36);
  railTopGeo.rotateX(Math.PI / 2);
  const railTop = addMesh(group, railTopGeo, wood);
  railTop.position.y = galleryY + 0.31;
  const railMid = addMesh(group, railTopGeo, woodDark);
  railMid.position.y = galleryY + 0.17;
  railMid.scale.setScalar(0.985);

  // ---- Door & little window ------------------------------------------------
  const doorGroup = new THREE.Group();
  const doorFrame = addMesh(
    doorGroup,
    new THREE.ExtrudeGeometry(archShape(0.46, 0.72), { depth: 0.05, bevelEnabled: false }),
    woodDark,
  );
  doorGroup.add(doorFrame);
  const doorFace = addMesh(
    doorGroup,
    new THREE.ExtrudeGeometry(archShape(0.36, 0.63), { depth: 0.04, bevelEnabled: false }),
    doorMat,
  );
  doorFace.position.set(0, 0.03, 0.025);
  const knob = addMesh(doorGroup, new THREE.SphereGeometry(0.024, 10, 8), new THREE.MeshStandardMaterial({ color: '#d8a343', metalness: 0.6, roughness: 0.35 }), false, false);
  knob.position.set(0.11, 0.33, 0.075);
  doorGroup.position.set(0, TOWER_BOTTOM_Y, towerRadiusAt(TOWER_BOTTOM_Y) - 0.035);
  group.add(doorGroup);
  // Small wedge so the door doesn't float off the curved wall.
  const doorBacking = addMesh(
    group,
    new THREE.BoxGeometry(0.52, 0.78, 0.12),
    cream,
  );
  doorBacking.position.set(0, TOWER_BOTTOM_Y + 0.38, towerRadiusAt(0.65) - 0.1);

  const winY = 1.66;
  const winZ = towerRadiusAt(winY);
  const roundWindow = addMesh(group, new THREE.CircleGeometry(0.105, 20), darkGlass, false, false);
  roundWindow.position.set(0, winY, winZ + 0.012);
  const roundRing = addMesh(group, new THREE.TorusGeometry(0.108, 0.032, 8, 22), wood);
  roundRing.position.set(0, winY, winZ + 0.028);
  const roundBar = addMesh(group, new THREE.BoxGeometry(0.016, 0.21, 0.03), wood, false, false);
  roundBar.position.set(0, winY, winZ + 0.038);

  // ---- Cap -----------------------------------------------------------------
  const rim = addMesh(group, new THREE.CylinderGeometry(0.51, 0.49, 0.12, 20), capRim);
  rim.position.y = TOWER_TOP_Y + 0.02;
  const capGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.52, 0.0),
      new THREE.Vector2(0.545, 0.1),
      new THREE.Vector2(0.5, 0.3),
      new THREE.Vector2(0.38, 0.5),
      new THREE.Vector2(0.2, 0.64),
      new THREE.Vector2(0.05, 0.71),
      new THREE.Vector2(0.0, 0.72),
    ],
    20,
  );
  const cap = addMesh(group, capGeo, capMat);
  cap.position.y = TOWER_TOP_Y + 0.01;
  const finial = addMesh(group, new THREE.SphereGeometry(0.065, 10, 8), capRim);
  finial.position.y = TOWER_TOP_Y + 0.75;

  // Weathervane — points downwind (world wind direction maps to local +x).
  const vaneRod = addMesh(group, new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6), woodDark);
  vaneRod.position.y = TOWER_TOP_Y + 0.95;
  const vane = new THREE.Group();
  addMesh(vane, new THREE.BoxGeometry(0.34, 0.028, 0.028), woodDark);
  const vaneTip = addMesh(vane, new THREE.ConeGeometry(0.06, 0.14, 6), woodDark);
  vaneTip.rotation.z = -Math.PI / 2;
  vaneTip.position.x = 0.24;
  const vaneTail = addMesh(vane, new THREE.BoxGeometry(0.11, 0.12, 0.022), wood);
  vaneTail.position.x = -0.19;
  vane.position.y = TOWER_TOP_Y + 1.12;
  group.add(vane);

  // ---- Rotor ---------------------------------------------------------------
  const axle = addMesh(group, new THREE.CylinderGeometry(0.07, 0.07, 0.34, 10), woodDark);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, HUB_Y, 0.44);

  const rotor = new THREE.Group();
  rotor.name = 'windmill-rotor';
  rotor.position.set(0, HUB_Y, 0.62);

  const hub = addMesh(rotor, new THREE.CylinderGeometry(0.12, 0.13, 0.2, 12), woodDark);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = -0.04;
  const noseGeo = new THREE.SphereGeometry(0.12, 12, 10);
  noseGeo.scale(1, 1, 0.7);
  const nose = addMesh(rotor, noseGeo, capRim);
  nose.position.z = 0.07;

  const sparGeo = new THREE.BoxGeometry(0.065, 1.3, 0.055);
  const clothGeo = new THREE.BoxGeometry(0.31, 0.88, 0.018);
  const barGeo = new THREE.BoxGeometry(0.35, 0.034, 0.04);
  const outRailGeo = new THREE.BoxGeometry(0.042, 0.88, 0.045);

  for (let k = 0; k < 4; k++) {
    const blade = new THREE.Group();
    blade.rotation.z = (k * Math.PI) / 2;

    const spar = addMesh(blade, sparGeo, wood);
    spar.position.y = 0.66;
    const cloth = addMesh(blade, clothGeo, linen);
    cloth.position.set(0.17, 0.82, -0.008);
    for (const by of [0.41, 0.62, 0.82, 1.02, 1.23]) {
      const bar = addMesh(blade, barGeo, wood);
      bar.position.set(0.155, by, 0.014);
    }
    const rail = addMesh(blade, outRailGeo, wood);
    rail.position.set(0.325, 0.82, 0.014);
    // Little cap where spar meets sail.
    const tip = addMesh(blade, new THREE.BoxGeometry(0.085, 0.07, 0.075), woodDark, false, false);
    tip.position.set(0, 1.315, 0);
    rotor.add(blade);
  }
  group.add(rotor);

  return { group, rotor };
}
