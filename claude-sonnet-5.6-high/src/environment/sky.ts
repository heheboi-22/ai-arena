/** Lights, gradient backdrop, stars and moon, all driven by time and rain. */
import * as THREE from 'three';
import { createRng, smoothstep, TAU } from '../math';
import { glowTexture } from '../scene/kit';
import type { Frame } from '../scene/types';
import { createDaylight, sampleDaylight, type Daylight } from './daylight';

function createBackdrop() {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uBottom: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uCentre: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: 1 },
    uGlowStrength: { value: 0.6 },
  };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop, uBottom, uGlow;
      uniform vec2 uCentre;
      uniform float uAspect, uGlowStrength;
      varying vec2 vUv;
      void main() {
        vec3 color = mix(uBottom, uTop, smoothstep(0.02, 0.98, vUv.y));
        vec2 d = (vUv - uCentre) * vec2(uAspect, 1.0);
        color = mix(color, uGlow, exp(-dot(d, d) * 4.2) * uGlowStrength);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Dither, so the soft gradient never bands.
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      }`,
  });
  // The backdrop shows the authored colours directly.
  material.toneMapped = false;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

function createStars() {
  const rng = createRng(5);
  const count = 1100;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // All around, including below: the island hangs in open sky.
    const y = rng() * 1.6 - 0.95;
    const a = rng() * TAU;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    positions.set([Math.cos(a) * r * 90, y * 90, Math.sin(a) * r * 90], i * 3);
    seeds[i] = rng();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const uniforms = { uOpacity: { value: 0 }, uTime: { value: 0 }, uPixelRatio: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float seed;
      uniform float uTime, uPixelRatio;
      varying float vAlpha;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (1.2 + seed * seed * 2.6) * uPixelRatio;
        vAlpha = 0.55 + 0.45 * sin(uTime * (0.6 + seed * 1.7) + seed * 40.0);
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(1.0, 0.96, 0.88, smoothstep(0.5, 0.15, d) * vAlpha * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, uniforms };
}

function createMoon() {
  const group = new THREE.Group();
  const disc = new THREE.MeshBasicMaterial({ color: '#fdf3d8', transparent: true, opacity: 0, depthWrite: false });
  const crater = new THREE.MeshBasicMaterial({ color: '#e6d9bd', transparent: true, opacity: 0, depthWrite: false });
  const halo = new THREE.SpriteMaterial({ map: glowTexture(0.12), color: '#aebfff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  group.add(new THREE.Mesh(new THREE.CircleGeometry(1, 32), disc));
  for (const [x, y, r] of [
    [-0.34, 0.26, 0.22],
    [0.3, -0.18, 0.3],
    [-0.14, -0.46, 0.14],
  ]) {
    const spot = new THREE.Mesh(new THREE.CircleGeometry(r, 16), crater);
    spot.position.set(x, y, 0.01);
    group.add(spot);
  }
  const sprite = new THREE.Sprite(halo);
  sprite.scale.setScalar(7);
  group.add(sprite);
  group.scale.setScalar(1.05);
  return { group, disc, crater, halo };
}

export interface Sky {
  group: THREE.Group;
  /** The current daylight sample after weather has been applied. */
  daylight: Daylight;
  /** Sky colour for reflections on water and glass. */
  tint: THREE.Color;
  setViewport(centreX: number, centreY: number, aspect: number, pixelRatio: number): void;
  update(frame: Frame, hour: number, camera: THREE.Camera): void;
}

export function createSky(shadowMapSize: number): Sky {
  const group = new THREE.Group();
  const daylight = createDaylight();
  const tint = new THREE.Color();

  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  Object.assign(sun.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 4, far: 40 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2.5;

  const backdrop = createBackdrop();
  const stars = createStars();
  const moon = createMoon();
  group.add(hemi, sun, sun.target, backdrop.mesh, stars.points, moon.group);

  const grey = new THREE.Color();
  const rainTop = new THREE.Color();
  const rainBottom = new THREE.Color();
  const rainSun = new THREE.Color('#b9c8da');
  const moonDirection = new THREE.Vector3();
  const offset = new THREE.Vector3();

  /** Pulls a colour towards an overcast slate of similar brightness. */
  const overcast = (color: THREE.Color, amount: number, shade: number) => {
    const luma = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
    grey.setRGB(luma * 0.82, luma * 0.93, luma * 1.08).multiplyScalar(shade);
    return color.lerp(grey, amount);
  };

  return {
    group,
    daylight,
    tint,
    setViewport(x, y, aspect, pixelRatio) {
      backdrop.uniforms.uCentre.value.set(x, y);
      backdrop.uniforms.uAspect.value = aspect;
      stars.uniforms.uPixelRatio.value = pixelRatio;
    },
    update(f, hour, camera) {
      const d = sampleDaylight(hour, daylight);
      const rain = f.rain;

      overcast(rainTop.copy(d.skyTop), 0.85, 0.72);
      overcast(rainBottom.copy(d.skyBottom), 0.8, 0.72);
      d.skyTop.lerp(rainTop, rain);
      d.skyBottom.lerp(rainBottom, rain);
      overcast(d.glow, rain * 0.85, 0.9);
      d.sun.lerp(rainSun, rain * 0.75);
      // Overcast dims the sun hard, but the moon only gently: night stays readable.
      d.sunIntensity *= 1 - rain * (0.62 - d.night * 0.34);
      overcast(d.hemiSky, rain * 0.5, 1);

      backdrop.uniforms.uTop.value.copy(d.skyTop);
      backdrop.uniforms.uBottom.value.copy(d.skyBottom);
      backdrop.uniforms.uGlow.value.copy(d.glow);
      backdrop.uniforms.uGlowStrength.value = 0.62 - d.night * 0.22 - rain * 0.25;
      tint.copy(d.skyTop).lerp(d.skyBottom, 0.5);

      sun.color.copy(d.sun);
      sun.intensity = d.sunIntensity;
      sun.position.copy(d.direction).multiplyScalar(18);
      sun.shadow.intensity = 0.82 - rain * 0.45 - d.night * 0.15;
      hemi.color.copy(d.hemiSky);
      hemi.groundColor.copy(d.hemiGround);
      hemi.intensity = d.hemiIntensity * (1 + rain * (0.12 + d.night * 0.38));

      const starlight = smoothstep(0.45, 1, d.night) * (1 - rain);
      stars.uniforms.uOpacity.value = starlight;
      stars.uniforms.uTime.value = f.elapsed * f.motion;
      stars.points.visible = starlight > 0.01;

      // The moon keeps a place in the sky behind the default view, and rises as night falls.
      const moonlight = smoothstep(0.35, 0.95, d.night) * (1 - rain);
      const rise = smoothstep(0.35, 1, d.night);
      moonDirection.set(-0.74, -0.27 + rise * 0.1, -0.64).normalize();
      moon.group.position.copy(offset.copy(moonDirection).multiplyScalar(52));
      moon.group.quaternion.copy(camera.quaternion);
      moon.disc.opacity = moonlight;
      moon.crater.opacity = moonlight * 0.8;
      moon.halo.opacity = moonlight * 0.5;
      moon.group.visible = moonlight > 0.01;
    },
  };
}
