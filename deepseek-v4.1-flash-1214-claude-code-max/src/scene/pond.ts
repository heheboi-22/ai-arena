import * as THREE from 'three';
import {
  POND,
  POND_WATER_Y,
  dockLayout,
  pondMeshRadius,
  pondShoreRadius,
  terrainHeight,
} from './terrain';
import { TAU, createRng } from '../utils/math';
import type { EnvSample } from '../environment';

const waterVertex = /* glsl */ `
  uniform float uTime;
  uniform float uWave;
  varying vec3 vWorldPos;
  varying vec2 vLocal;

  void main() {
    vec3 p = position;
    float r = length(p.xz);
    float shoreFade = smoothstep(0.9, 0.42, r);
    float wave =
      sin(p.x * 5.1 + uTime * 1.25) * 0.5 +
      sin(p.z * 6.3 - uTime * 1.02 + p.x * 1.8) * 0.38 +
      sin((p.x + p.z) * 8.4 + uTime * 1.8) * 0.2;
    p.y += wave * uWave * 0.024 * shoreFade;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vLocal = position.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const waterFragment = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uHorizon;
  uniform vec3 uLightDir;
  uniform vec3 uSpecColor;
  uniform float uTime;
  uniform float uSpec;
  varying vec3 vWorldPos;
  varying vec2 vLocal;

  void main() {
    float r = length(vLocal);
    float edge = clamp(r / 0.86, 0.0, 1.0);
    vec3 col = mix(uDeep, uShallow, pow(edge, 2.3));

    vec3 V = normalize(cameraPosition - vWorldPos);
    float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.4);
    col = mix(col, uHorizon, fres * 0.34);

    float w1 = sin(vWorldPos.x * 5.3 + uTime * 1.25 + sin(vWorldPos.z * 3.4 + uTime * 0.6) * 1.35);
    float w2 = sin(vWorldPos.z * 6.5 - uTime * 1.0 + vWorldPos.x * 2.1);
    float w3 = sin((vWorldPos.x - vWorldPos.z) * 8.6 + uTime * 1.65);
    vec3 n = normalize(vec3((w1 * 0.5 + w2 * 0.24 + w3 * 0.1) * 0.12, 1.0, (w2 * 0.52 - w1 * 0.22 + w3 * 0.1) * 0.12));

    vec3 L = normalize(uLightDir);
    vec3 R = reflect(-L, n);
    float rv = max(dot(R, V), 0.0);
    float spec = pow(rv, 110.0) * 1.9 + pow(rv, 16.0) * 0.22;
    col += uSpecColor * spec * uSpec;

    float crest = smoothstep(0.74, 1.0, 0.5 + 0.28 * w1 + 0.2 * w2);
    col += mix(uHorizon, uSpecColor, 0.4) * crest * (0.055 + 0.05 * uSpec);

    gl_FragColor = vec4(min(col, vec3(1.35)), 0.92);
    // Water colours are art-directed in final display space, so they bypass
    // the filmic tone curve and only convert to the output colour space.
    #include <colorspace_fragment>
  }
`;

function buildWaterGeometry(): THREE.BufferGeometry {
  const rings = 18;
  const segs = 60;
  const positions: number[] = [0, 0, 0];
  const indices: number[] = [];
  for (let i = 1; i <= rings; i++) {
    const t = i / rings;
    for (let j = 0; j < segs; j++) {
      const angle = (j / segs) * TAU;
      const R = pondMeshRadius(angle);
      positions.push(Math.cos(angle) * R * t, 0, Math.sin(angle) * R * t);
    }
  }
  const ringIndex = (i: number, j: number) => 1 + (i - 1) * segs + ((j + segs) % segs);
  for (let j = 0; j < segs; j++) indices.push(0, ringIndex(1, j + 1), ringIndex(1, j));
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = ringIndex(i, j);
      const b = ringIndex(i + 1, j + 1);
      const c = ringIndex(i + 1, j);
      const d = ringIndex(i, j + 1);
      indices.push(a, b, c, a, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildLilies(): THREE.Group {
  const group = new THREE.Group();
  const padMat = new THREE.MeshStandardMaterial({
    color: '#5f9557',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const padMat2 = new THREE.MeshStandardMaterial({
    color: '#74a55f',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const pads: Array<{ dx: number; dz: number; r: number; rot: number; notch: number; alt: boolean }> = [
    { dx: 0.26, dz: -0.3, r: 0.14, rot: 0.4, notch: 0.62, alt: false },
    { dx: -0.34, dz: -0.2, r: 0.115, rot: 2.9, notch: 0.55, alt: true },
    { dx: 0.1, dz: 0.34, r: 0.125, rot: 4.4, notch: 0.7, alt: false },
    { dx: 0.42, dz: 0.08, r: 0.095, rot: 5.3, notch: 0.62, alt: true },
    { dx: -0.08, dz: 0.02, r: 0.085, rot: 1.4, notch: 0.7, alt: true },
  ];
  pads.forEach((p) => {
    const geo = new THREE.CircleGeometry(p.r, 22, p.notch * 0.5, TAU - p.notch);
    const mesh = new THREE.Mesh(geo, p.alt ? padMat2 : padMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = p.rot;
    mesh.position.set(POND.x + p.dx, POND_WATER_Y + 0.022, POND.z + p.dz);
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // A little water lily on the largest pad.
  const flower = new THREE.Group();
  const petalGeo = new THREE.SphereGeometry(0.036, 8, 6);
  petalGeo.scale(1, 0.45, 1.6);
  const petalMat = new THREE.MeshStandardMaterial({ color: '#f8d7d8', roughness: 0.75 });
  const petalMat2 = new THREE.MeshStandardMaterial({ color: '#f5b7c0', roughness: 0.75 });
  for (let i = 0; i < 7; i++) {
    const petal = new THREE.Mesh(petalGeo, i % 2 ? petalMat2 : petalMat);
    const a = (i / 7) * TAU + 0.3;
    petal.position.set(Math.cos(a) * 0.04, 0.022 + (i % 2) * 0.012, Math.sin(a) * 0.04);
    petal.rotation.y = -a + Math.PI / 2;
    petal.rotation.x = -0.5;
    flower.add(petal);
  }
  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#f3c453', roughness: 0.7 }),
  );
  heart.position.y = 0.04;
  flower.add(heart);
  flower.position.set(POND.x + 0.26, POND_WATER_Y + 0.03, POND.z - 0.3);
  group.add(flower);
  return group;
}

function buildReeds(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'reeds';
  const rng = createRng(515);
  const clusters = [
    { angle: 2.12, scale: 0.92, count: 5 },
    { angle: 3.45, scale: 0.95, count: 5 },
    { angle: 1.22, scale: 0.7, count: 4 },
  ];

  const stemMat = new THREE.MeshStandardMaterial({ color: '#6f9150', roughness: 0.9 });
  const stemMat2 = new THREE.MeshStandardMaterial({ color: '#86a25c', roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#6b4a33', roughness: 0.92 });
  const stemGeo = new THREE.CylinderGeometry(0.011, 0.017, 1, 5);
  stemGeo.translate(0, 0.5, 0);
  const headGeo = new THREE.CapsuleGeometry(0.03, 0.1, 3, 6);

  for (const cluster of clusters) {
    const shoreR = pondShoreRadius(cluster.angle);
    for (let i = 0; i < cluster.count; i++) {
      const a = cluster.angle + (rng() - 0.5) * 0.36;
      const r = shoreR * (0.9 + rng() * 0.17);
      const x = POND.x + Math.cos(a) * r;
      const z = POND.z + Math.sin(a) * r;
      const ground = Math.max(terrainHeight(x, z), POND_WATER_Y - 0.12);
      const h = (0.34 + rng() * 0.3) * cluster.scale * (0.82 + (r - shoreR * 0.9) * 0.6);
      const tiltX = (rng() - 0.5) * 0.22;
      const tiltZ = (rng() - 0.5) * 0.22;
      const stem = new THREE.Mesh(stemGeo, i % 2 ? stemMat : stemMat2);
      stem.position.set(x, ground, z);
      stem.scale.set(1, h, 1);
      stem.rotation.set(tiltX, rng() * TAU, tiltZ);
      stem.castShadow = true;
      group.add(stem);

      if (i % 2 === 0 || rng() > 0.62) {
        const head = new THREE.Mesh(headGeo, headMat);
        // Follow the stem's tilt to sit the cattail near the tip.
        const up = new THREE.Vector3(0, 1, 0).applyEuler(stem.rotation);
        head.position.copy(stem.position).addScaledVector(up, h * 0.86);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
        head.castShadow = true;
        group.add(head);
      }
    }
  }
  return group;
}

function buildDock(): THREE.Group {
  const layout = dockLayout();
  const group = new THREE.Group();
  group.name = 'dock';
  group.position.set(layout.cx, 0, layout.cz);
  group.rotation.y = layout.yaw;

  const deckY = POND_WATER_Y + 0.155;
  const len = layout.length - 0.06;
  const width = 0.34;
  const woodA = new THREE.MeshStandardMaterial({ color: '#b08a63', roughness: 0.88 });
  const woodB = new THREE.MeshStandardMaterial({ color: '#9c7755', roughness: 0.9 });
  const postMat = new THREE.MeshStandardMaterial({ color: '#7a5a41', roughness: 0.9 });

  const rng = createRng(73);
  const plankCount = 6;
  const plankLen = 0.115;
  const step = (len - 0.03) / (plankCount - 1);
  for (let i = 0; i < plankCount; i++) {
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(width + (i % 2) * 0.022, 0.03, plankLen),
      i % 2 ? woodA : woodB,
    );
    plank.position.set((rng() - 0.5) * 0.018, deckY + (rng() - 0.5) * 0.012, -len / 2 + 0.03 + i * step);
    plank.rotation.y = (rng() - 0.5) * 0.07;
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }

  for (const sx of [-1, 1]) {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, len + 0.03), postMat);
    stringer.position.set(sx * 0.11, deckY - 0.04, 0);
    stringer.castShadow = true;
    group.add(stringer);
  }

  const postGeo = new THREE.CylinderGeometry(0.033, 0.036, 1, 7);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const topY = deckY + 0.105 + (sz > 0 ? 0.02 : 0);
      const bottomY = POND_WATER_Y - 0.34;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sx * 0.138, (topY + bottomY) / 2, sz * (len / 2 - 0.05));
      post.scale.y = topY - bottomY;
      post.castShadow = true;
      group.add(post);
    }
  }
  return group;
}

export interface PondBuild {
  group: THREE.Group;
  waterMaterial: THREE.ShaderMaterial;
  update(env: EnvSample, time: number, wind: number, rain: number): void;
}

export function buildPond(): PondBuild {
  const group = new THREE.Group();
  group.name = 'pond';

  const waterMaterial = new THREE.ShaderMaterial({
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    uniforms: {
      uDeep: { value: new THREE.Color('#3f7896') },
      uShallow: { value: new THREE.Color('#96c3bc') },
      uHorizon: { value: new THREE.Color('#f5d7ae') },
      uLightDir: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uSpecColor: { value: new THREE.Color('#ffd096') },
      uTime: { value: 0 },
      uWave: { value: 0.6 },
      uSpec: { value: 0.8 },
    },
    transparent: true,
    depthWrite: false,
  });

  const water = new THREE.Mesh(buildWaterGeometry(), waterMaterial);
  water.name = 'pond-water';
  water.position.set(POND.x, POND_WATER_Y, POND.z);
  water.renderOrder = 2;
  water.frustumCulled = false;
  group.add(water);

  group.add(buildLilies());
  group.add(buildReeds());
  group.add(buildDock());

  const update = (env: EnvSample, time: number, wind: number, rain: number): void => {
    const u = waterMaterial.uniforms;
    u.uDeep.value.copy(env.waterDeep);
    u.uShallow.value.copy(env.waterShallow);
    u.uHorizon.value.copy(env.skyHorizon);
    u.uLightDir.value.copy(env.keyDir);
    u.uSpecColor.value.copy(env.keyColor);
    u.uTime.value = time;
    u.uWave.value = 0.45 + wind * 0.95 + rain * 0.85;
    u.uSpec.value = env.waterSpec * (0.75 + wind * 0.35 + rain * 0.35);
  };

  return { group, waterMaterial, update };
}
