import * as THREE from 'three';
import { POND, pondContourPoint, terrainHeight, WATER_Y } from '../layout';
import { mulberry32 } from '../util/math';

export interface PondHandle {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  update: (dt: number, elapsed: number, wind: number, reducedMotion: boolean) => void;
}

function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.3 },
      uRain: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
      uSunColor: { value: new THREE.Color('#ffd393') },
      uSkyColor: { value: new THREE.Color('#8ec2ea') },
      uDeep: { value: new THREE.Color('#287b88') },
      uShallow: { value: new THREE.Color('#75bdad') },
      uSpecStrength: { value: 1 },
      uFogColor: { value: new THREE.Color('#e8d8bc') },
      uFogNear: { value: 48 },
      uFogFar: { value: 130 },
    },
    vertexShader: /* glsl */ `
      attribute float aShore;
      varying vec3 vWorldPos;
      varying float vShore;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vShore = aShore;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      uniform float uRain;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform float uSpecStrength;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vWorldPos;
      varying float vShore;

      float wave(vec2 p, vec2 dir, float freq, float speed) {
        return sin(dot(p, dir) * freq + uTime * speed);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float amp = 0.016 + uWind * 0.022 + uRain * 0.014;
        // Analytic partial derivatives of a small wave field.
        float dx = 0.0;
        float dz = 0.0;
        vec2 d1 = normalize(vec2(1.0, 0.35));
        vec2 d2 = normalize(vec2(-0.4, 1.0));
        vec2 d3 = normalize(vec2(0.75, -0.66));
        vec2 d4 = normalize(vec2(-0.85, -0.5));
        dx += cos(dot(p, d1) * 2.4 + uTime * (1.3 + uWind)) * 2.4 * d1.x * amp;
        dz += cos(dot(p, d1) * 2.4 + uTime * (1.3 + uWind)) * 2.4 * d1.y * amp;
        dx += cos(dot(p, d2) * 3.7 - uTime * 1.8) * 3.7 * d2.x * amp * 0.55;
        dz += cos(dot(p, d2) * 3.7 - uTime * 1.8) * 3.7 * d2.y * amp * 0.55;
        dx += cos(dot(p, d3) * 6.2 + uTime * 2.4) * 6.2 * d3.x * amp * 0.3;
        dz += cos(dot(p, d3) * 6.2 + uTime * 2.4) * 6.2 * d3.y * amp * 0.3;
        dx += cos(dot(p, d4) * 9.1 - uTime * 3.1) * 9.1 * d4.x * amp * 0.16;
        dz += cos(dot(p, d4) * 9.1 - uTime * 3.1) * 9.1 * d4.y * amp * 0.16;

        // Procedural expanding raindrop rings across a cell grid (3x3 neighborhood).
        float rainRingLight = 0.0;
        if (uRain > 0.01) {
          vec2 gp = p * 2.4;
          vec2 cell = floor(gp);
          for (int ix = -1; ix <= 1; ix++) {
            for (int iz = -1; iz <= 1; iz++) {
              vec2 c = cell + vec2(float(ix), float(iz));
              float h1 = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
              float h2 = fract(sin(dot(c, vec2(269.5, 183.3))) * 43758.5453);
              vec2 center = c + 0.15 + 0.7 * vec2(h1, h2);
              float age = fract(uTime * (1.1 + h2 * 0.7) + h1 * 7.0);
              float r = age * 0.44;
              float d = length(gp - center);
              float ring = (1.0 - smoothstep(0.0, 0.045, abs(d - r))) * (1.0 - age);
              rainRingLight += ring;
            }
          }
          rainRingLight *= uRain;
        }

        vec3 N = normalize(vec3(-dx, 1.0, -dz));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fresnel = 0.04 + 0.5 * pow(1.0 - ndv, 3.2);

        vec3 base = mix(uDeep, uShallow, smoothstep(0.22, 0.96, vShore));
        vec3 refl = mix(uSkyColor, uSunColor, 0.12);
        vec3 col = mix(base, refl, clamp(fresnel, 0.0, 0.5));
        col += vec3(0.85, 0.94, 0.96) * rainRingLight * 0.22;

        // Sun / moon specular glints.
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), mix(110.0, 220.0, uRain));
        col += uSunColor * spec * uSpecStrength * 1.35;

        // Restrained lacy shoreline foam.
        float foamBand = smoothstep(0.88, 0.958, vShore);
        float foamWave = 0.55 + 0.45 * sin(vShore * 96.0 - uTime * 2.4 + p.x * 2.0);
        col = mix(col, vec3(0.92, 0.96, 0.93) * (0.45 + 0.55 * uSkyColor.r), foamBand * foamWave * 0.26);

        // Distance fog to match scene.
        float dist = length(cameraPosition - vWorldPos);
        float fogF = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, fogF);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createLilyPad(radius: number): THREE.Mesh {
  const start = 0.24;
  const end = Math.PI * 2 - 0.24;
  const segs = 24;
  const positions: number[] = [0, 0, 0];
  for (let i = 0; i <= segs; i++) {
    const a = start + ((end - start) * i) / segs;
    positions.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
  }
  const indices: number[] = [];
  for (let i = 1; i <= segs; i++) indices.push(0, i + 1, i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo);
}

function createLotus(rng: () => number): THREE.Group {
  const g = new THREE.Group();
  const petalMat = new THREE.MeshStandardMaterial({ color: '#f3b8c6', roughness: 0.7 });
  const innerMat = new THREE.MeshStandardMaterial({ color: '#fbe0e6', roughness: 0.65 });
  const petalGeo = new THREE.SphereGeometry(1, 8, 6);
  petalGeo.scale(0.045, 0.018, 0.095);
  for (let ring = 0; ring < 2; ring++) {
    const count = ring === 0 ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.4;
      const p = new THREE.Mesh(petalGeo, ring === 0 ? petalMat : innerMat);
      const r = ring === 0 ? 0.075 : 0.045;
      p.position.set(Math.cos(a) * r, 0.035 + ring * 0.025, Math.sin(a) * r);
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.x = (ring === 0 ? -0.45 : -0.85) * Math.cos(0);
      p.rotateX(-0.45);
      void rng;
      g.add(p);
    }
  }
  const center = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#f2c84b', roughness: 0.8 }),
  );
  center.position.y = 0.05;
  g.add(center);
  g.scale.setScalar(1.45);
  return g;
}

export function createPond(): PondHandle {
  const group = new THREE.Group();
  group.name = 'pond';
  const rng = mulberry32(2048);

  // Water fan geometry fitted to the exact pond contour.
  const NA = 112;
  const NR = 14;
  const positions: number[] = [POND.x, WATER_Y, POND.z];
  const shore: number[] = [0];
  const indices: number[] = [];
  for (let ri = 1; ri <= NR; ri++) {
    const f = ri / NR;
    for (let ai = 0; ai < NA; ai++) {
      const phi = (ai / NA) * Math.PI * 2;
      const pt = pondContourPoint(phi, f * 0.962);
      positions.push(pt.x, WATER_Y, pt.z);
      shore.push(f * 0.962);
    }
  }
  for (let ai = 0; ai < NA; ai++) {
    indices.push(0, 1 + ((ai + 1) % NA), 1 + ai);
  }
  for (let ri = 1; ri < NR; ri++) {
    const inner = 1 + (ri - 1) * NA;
    const outer = 1 + ri * NA;
    for (let ai = 0; ai < NA; ai++) {
      const next = (ai + 1) % NA;
      indices.push(inner + ai, inner + next, outer + ai);
      indices.push(inner + next, outer + next, outer + ai);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  waterGeo.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  waterGeo.setIndex(indices);
  waterGeo.computeVertexNormals();

  const material = createWaterMaterial();
  const water = new THREE.Mesh(waterGeo, material);
  water.name = 'water-surface';
  water.receiveShadow = true;
  group.add(water);

  // Shoreline pebbles (shared geometry, a few shared materials).
  const pebbleGeo = new THREE.IcosahedronGeometry(1, 1);
  const pebbleMats = ['#a69e90', '#c4bba8', '#8d877d', '#b39f86'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, flatShading: true }),
  );
  for (let i = 0; i < 78; i++) {
    const phi = (i / 78) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    // Leave a gap where the wooden jetty meets the shore.
    if (Math.abs(phi - 5.55) < 0.28 || Math.abs(phi - (-0.73)) < 0.28) continue;
    const scale = 0.985 + rng() * 0.065;
    const pt = pondContourPoint(phi, scale);
    const s = 0.075 + rng() * 0.11;
    const pebble = new THREE.Mesh(pebbleGeo, pebbleMats[i % pebbleMats.length]);
    pebble.scale.set(s * (1.1 + rng() * 0.4), s * 0.62, s * (0.9 + rng() * 0.3));
    pebble.position.set(pt.x, terrainHeight(pt.x, pt.z) + s * 0.18, pt.z);
    pebble.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    pebble.castShadow = true;
    pebble.receiveShadow = true;
    group.add(pebble);
  }

  // Lily pads & lotus blossoms.
  const padMat = new THREE.MeshStandardMaterial({ color: '#4f8f4d', roughness: 0.75, side: THREE.DoubleSide });
  const padMat2 = new THREE.MeshStandardMaterial({ color: '#66a258', roughness: 0.75, side: THREE.DoubleSide });
  const pads: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
  const padAngles = [0.4, 1.15, 2.2, 3.0, 3.8, 4.45];
  padAngles.forEach((phi, idx) => {
    const pt = pondContourPoint(phi, 0.42 + (idx % 3) * 0.11);
    const pad = createLilyPad(0.21 + rng() * 0.1);
    pad.material = idx % 2 === 0 ? padMat : padMat2;
    pad.position.set(pt.x, WATER_Y + 0.014, pt.z);
    pad.rotation.y = rng() * Math.PI * 2;
    pad.receiveShadow = true;
    group.add(pad);
    if (idx === 1 || idx === 4) {
      const lotus = createLotus(rng);
      lotus.position.set(0.02, 0.01, 0);
      pad.add(lotus);
    }
    pads.push({ mesh: pad, baseY: WATER_Y + 0.014, phase: idx * 1.3 });
  });

  // Cattail / reed clusters around back and side banks.
  const reedMat = new THREE.MeshStandardMaterial({ color: '#5d8b45', roughness: 0.85 });
  const cattailMat = new THREE.MeshStandardMaterial({ color: '#6b452a', roughness: 0.9 });
  const reedClusters: { group: THREE.Group; phase: number }[] = [];
  const clusterAngles = [2.35, 2.75, 3.35, 5.85, 0.05];
  for (const phi of clusterAngles) {
    const pt = pondContourPoint(phi, 1.07);
    const cluster = new THREE.Group();
    cluster.position.set(pt.x, terrainHeight(pt.x, pt.z) - 0.05, pt.z);
    const count = 5 + Math.floor(rng() * 3);
    for (let j = 0; j < count; j++) {
      const ox = (rng() - 0.5) * 0.42;
      const oz = (rng() - 0.5) * 0.42;
      const h = 0.65 + rng() * 0.55;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, h, 5), reedMat);
      stem.position.set(ox, h * 0.5, oz);
      stem.rotation.z = (rng() - 0.5) * 0.16;
      cluster.add(stem);
      if (rng() > 0.38) {
        const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.15, 4, 8), cattailMat);
        head.position.set(ox, h - 0.04, oz);
        head.rotation.z = stem.rotation.z;
        cluster.add(head);
      }
    }
    cluster.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    group.add(cluster);
    reedClusters.push({ group: cluster, phase: phi * 2 });
  }

  // Small wooden jetty on the north-east bank of the pond.
  const phiDock = 5.55; // ~ -0.73 rad
  const outer = pondContourPoint(phiDock, 1.16);
  const inner = pondContourPoint(phiDock, 0.56);
  const dockGroup = new THREE.Group();
  const startX = outer.x;
  const startZ = outer.z;
  const endX = inner.x;
  const endZ = inner.z;
  const length = Math.hypot(endX - startX, endZ - startZ);
  const angle = Math.atan2(endX - startX, endZ - startZ);
  const dockCenterX = (startX + endX) * 0.5;
  const dockCenterZ = (startZ + endZ) * 0.5;
  dockGroup.position.set(dockCenterX, 0, dockCenterZ);
  dockGroup.rotation.y = angle;

  const woodMat = new THREE.MeshStandardMaterial({ color: '#9b7049', roughness: 0.86 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#735034', roughness: 0.88 });
  const deckY = 0.17;

  // Two side stringers.
  for (const sx of [-0.36, 0.36]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, length + 0.12), darkWood);
    beam.position.set(sx, deckY - 0.07, 0);
    beam.castShadow = true;
    beam.receiveShadow = true;
    dockGroup.add(beam);
  }
  // Planks.
  const plankCount = Math.floor(length / 0.19);
  for (let i = 0; i < plankCount; i++) {
    const z = -length / 2 + (i + 0.5) * (length / plankCount);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.055, length / plankCount - 0.022), woodMat);
    plank.position.set((rng() - 0.5) * 0.015, deckY + (rng() - 0.5) * 0.006, z);
    plank.rotation.y = (rng() - 0.5) * 0.03;
    plank.castShadow = true;
    plank.receiveShadow = true;
    dockGroup.add(plank);
  }
  // Four mooring posts going down into the pond bed / bank.
  for (const sx of [-0.42, 0.42]) {
    for (const sz of [-length * 0.42, length * 0.44]) {
      const wx = dockCenterX + Math.sin(angle) * sz + Math.cos(angle) * sx;
      const wz = dockCenterZ + Math.cos(angle) * sz - Math.sin(angle) * sx;
      const bottomY = Math.min(terrainHeight(wx, wz) - 0.15, deckY - 0.4);
      const topY = deckY + 0.32 + (rng() * 0.05);
      const postH = topY - bottomY;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, postH, 8), darkWood);
      post.position.set(sx, bottomY + postH * 0.5, sz);
      post.castShadow = true;
      post.receiveShadow = true;
      dockGroup.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), woodMat);
      cap.position.set(sx, topY, sz);
      dockGroup.add(cap);
    }
  }
  group.add(dockGroup);

  return {
    group,
    material,
    update(_dt, elapsed, wind, reducedMotion) {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uWind.value = wind;
      if (reducedMotion) {
        for (const c of reedClusters) c.group.rotation.z = 0;
        return;
      }
      for (const p of pads) {
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 1.2 + p.phase) * 0.004;
      }
      for (const c of reedClusters) {
        c.group.rotation.z = Math.sin(elapsed * 2.0 + c.phase) * wind * 0.09 + wind * 0.05;
      }
    },
  };
}
