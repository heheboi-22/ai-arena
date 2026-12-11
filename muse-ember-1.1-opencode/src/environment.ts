import * as THREE from 'three';
import { clamp01, smoothstep } from './state';
import { softCircleTexture } from './textures';

/**
 * Sky, sun/moon lighting and the 24-hour palette.
 *
 * applyEnvironment() derives everything (sky gradient, sun direction and
 * colour, hemisphere fill, fog, stars, moon) from the current hour and the
 * smoothed rain amount, blending between hand-picked keyframes. Night is
 * lit by a cool moon directional so the island stays readable.
 */

interface Keyframe {
  hour: number;
  top: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  sunI: number;
  hemiI: number;
}

const kf = (
  hour: number,
  top: string,
  horizon: string,
  sun: string,
  sunI: number,
  hemiI: number,
): Keyframe => ({
  hour,
  top: new THREE.Color(top),
  horizon: new THREE.Color(horizon),
  sun: new THREE.Color(sun),
  sunI,
  hemiI,
});

const STOPS: Keyframe[] = [
  kf(0, '#0b1026', '#1c2947', '#8fa5d8', 0.1, 0.32),
  kf(4.5, '#0b1026', '#1c2947', '#8fa5d8', 0.1, 0.32),
  kf(6, '#35507a', '#e09a68', '#ffab63', 0.45, 0.45),
  kf(7.5, '#5f9fd6', '#bfe3ef', '#ffd9a0', 1.5, 0.75),
  kf(12, '#4fa8e8', '#cfeef8', '#fff2d8', 2.6, 0.95),
  kf(16, '#56a3dc', '#c6e7de', '#ffe3b3', 2.2, 0.85),
  kf(17.8, '#4a6fb0', '#f7b267', '#ffb36b', 1.5, 0.62),
  kf(19, '#2b3a66', '#d1735e', '#ff8a5c', 0.45, 0.42),
  kf(20, '#0d1430', '#232f4d', '#8fa5d8', 0.12, 0.34),
  kf(24, '#0b1026', '#1c2947', '#8fa5d8', 0.1, 0.32),
];

const RAIN_TOP = new THREE.Color('#5d6b7a');
const RAIN_HORIZON = new THREE.Color('#93a3ad');
const RAIN_SUN = new THREE.Color('#b9c4cc');
const MOON_COLOR = new THREE.Color('#92aede');

export interface EnvironmentRefs {
  sunLight: THREE.DirectionalLight;
  bounce: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  skyUniforms: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    sunDirection: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    sunGlow: { value: number };
  };
  starsMat: THREE.PointsMaterial;
  sunMesh: THREE.Mesh;
  sunHalo: THREE.Sprite;
  moonMesh: THREE.Mesh;
  moonHalo: THREE.Sprite;
}

export interface EnvironmentState {
  nightFactor: number;
  dayFactor: number;
}

interface Palette {
  top: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  sunI: number;
  hemiI: number;
}

function samplePalette(hours: number, out: Palette): Palette {
  let a = STOPS[0];
  let b = STOPS[STOPS.length - 1];
  for (let i = 0; i < STOPS.length - 1; i++) {
    if (hours >= STOPS[i].hour && hours <= STOPS[i + 1].hour) {
      a = STOPS[i];
      b = STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.hour - a.hour);
  const t = clamp01((hours - a.hour) / span);
  out.top.copy(a.top).lerp(b.top, t);
  out.horizon.copy(a.horizon).lerp(b.horizon, t);
  out.sun.copy(a.sun).lerp(b.sun, t);
  out.sunI = a.sunI + (b.sunI - a.sunI) * t;
  out.hemiI = a.hemiI + (b.hemiI - a.hemiI) * t;
  return out;
}

export function createEnvironment(scene: THREE.Scene): EnvironmentRefs {
  const skyUniforms = {
    topColor: { value: new THREE.Color('#5aa7dd') },
    horizonColor: { value: new THREE.Color('#dcefe9') },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color('#ffe3b3') },
    sunGlow: { value: 1 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 topColor;',
      'uniform vec3 horizonColor;',
      'uniform vec3 sunDirection;',
      'uniform vec3 sunColor;',
      'uniform float sunGlow;',
      'varying vec3 vDir;',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  vec3 col;',
      '  if (d.y >= 0.0) {',
      '    float t = pow(clamp(d.y * 3.2, 0.0, 1.0), 0.38);',
      '    col = mix(horizonColor, topColor, t);',
      '  } else {',
      '    col = mix(horizonColor, horizonColor * 0.7, clamp(-d.y * 1.8, 0.0, 1.0));',
      '  }',
      '  float s = max(dot(d, normalize(sunDirection)), 0.0);',
      '  col += sunColor * (pow(s, 300.0) * 1.1 + pow(s, 10.0) * 0.22) * sunGlow;',
      '  gl_FragColor = vec4(col, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 16), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  scene.fog = new THREE.Fog(0xdcefe9, 34, 95);

  const hemi = new THREE.HemisphereLight(0xbfe3f2, 0x6b7a52, 0.85);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.16);
  scene.add(ambient);

  const sunLight = new THREE.DirectionalLight(0xffe3b3, 2.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -11;
  sunLight.shadow.camera.right = 11;
  sunLight.shadow.camera.top = 11;
  sunLight.shadow.camera.bottom = -11;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 90;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Soft warm bounce from below-front so the rocky underside keeps its
  // facets instead of going flat dark in the sun's shadow side.
  const bounce = new THREE.DirectionalLight(0xffe2bb, 0.3);
  bounce.position.set(-16, -20, 12);
  scene.add(bounce);
  scene.add(bounce.target);

  // Stars on the upper dome.
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  let seed = 1234567;
  const srand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < starCount; i++) {
    const a = srand() * Math.PI * 2;
    const el = Math.asin(srand() * 0.98 + 0.02);
    const r = 62;
    starPos[i * 3] = Math.cos(a) * Math.cos(el) * r;
    starPos[i * 3 + 1] = Math.sin(el) * r;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMat = new THREE.PointsMaterial({
    color: 0xe8efff,
    size: 1.6,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starsMat);
  stars.frustumCulled = false;
  scene.add(stars);

  const softTex = softCircleTexture();
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, fog: false });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), sunMat);
  scene.add(sunMesh);
  const sunHaloMat = new THREE.SpriteMaterial({
    map: softTex,
    color: 0xffd98a,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    fog: false,
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.scale.setScalar(17);
  scene.add(sunHalo);

  const moonMat = new THREE.MeshBasicMaterial({ color: 0xdfe8f5, transparent: true, opacity: 0, fog: false });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), moonMat);
  scene.add(moonMesh);
  const moonHaloMat = new THREE.SpriteMaterial({
    map: softTex,
    color: 0xbdd2f2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.scale.setScalar(9);
  scene.add(moonHalo);

  return { sunLight, bounce, hemi, ambient, skyUniforms, starsMat, sunMesh, sunHalo, moonMesh, moonHalo };
}

const palette: Palette = {
  top: new THREE.Color(),
  horizon: new THREE.Color(),
  sun: new THREE.Color(),
  sunI: 0,
  hemiI: 0,
};
const sunDir = new THREE.Vector3();
const moonDir = new THREE.Vector3();
const tmpColor = new THREE.Color();

export function applyEnvironment(
  env: EnvironmentRefs,
  scene: THREE.Scene,
  hours: number,
  rainAmount: number,
): EnvironmentState {
  samplePalette(hours, palette);
  const rain = clamp01(rainAmount);

  // Rain greys the whole sky and softens the sun.
  palette.top.lerp(RAIN_TOP, rain * 0.55);
  palette.horizon.lerp(RAIN_HORIZON, rain * 0.5);
  palette.sun.lerp(RAIN_SUN, rain * 0.6);

  const theta = ((hours - 6) / 12) * Math.PI;
  const sunElev = Math.sin(theta);
  sunDir.set(Math.cos(theta), sunElev, 0.38).normalize();

  const dayFactor = smoothstep(-0.06, 0.22, sunElev);
  const nightFactor = 1 - dayFactor;

  // Moon rides the opposite arc through the night.
  const nightHours = hours >= 17.5 ? hours - 17.5 : hours + 6.5;
  const phi = (clamp01(nightHours / 13) * Math.PI);
  moonDir.set(Math.cos(phi), Math.sin(phi), -0.32).normalize();

  const sunVisibility = clamp01((sunElev + 0.1) / 0.22);
  const sunI = palette.sunI * sunVisibility * (1 - rain * 0.62);
  const moonI = 0.55 * smoothstep(-0.02, -0.22, sunElev) * (1 - rain * 0.5);

  if (sunI >= moonI) {
    env.sunLight.position.copy(sunDir).multiplyScalar(34);
    env.sunLight.color.copy(palette.sun);
    env.sunLight.intensity = Math.max(sunI, 0.02);
  } else {
    env.sunLight.position.copy(moonDir).multiplyScalar(34);
    env.sunLight.color.copy(MOON_COLOR);
    env.sunLight.intensity = moonI;
  }

  env.bounce.intensity = 0.4 * dayFactor * (1 - rain * 0.35) + 0.05 * nightFactor;
  env.hemi.intensity = palette.hemiI * (1 - rain * 0.28);
  env.hemi.color.copy(tmpColor.copy(palette.top).lerp(new THREE.Color(0xffffff), 0.45));
  env.hemi.groundColor.copy(palette.horizon).lerp(new THREE.Color(0x5d6b4a), 0.55);
  env.ambient.intensity = 0.14 + nightFactor * 0.1;

  env.skyUniforms.topColor.value.copy(palette.top);
  env.skyUniforms.horizonColor.value.copy(palette.horizon);
  env.skyUniforms.sunDirection.value.copy(sunDir);
  env.skyUniforms.sunColor.value.copy(palette.sun);
  env.skyUniforms.sunGlow.value = Math.max(0, sunVisibility) * (1 - rain * 0.75);

  const fog = scene.fog as THREE.Fog | null;
  if (fog) {
    fog.color.copy(palette.horizon);
    fog.near = 34 - rain * 8;
    fog.far = 95 - rain * 38;
  }

  env.starsMat.opacity = nightFactor * (1 - rain * 0.85) * 0.95;

  const sunPos = sunDir.clone().multiplyScalar(52);
  env.sunMesh.position.copy(sunPos);
  env.sunHalo.position.copy(sunPos);
  const sunMat = env.sunMesh.material as THREE.MeshBasicMaterial;
  sunMat.opacity = clamp01((sunElev + 0.14) / 0.18) * (1 - rain * 0.55);
  env.sunMesh.visible = sunMat.opacity > 0.02;
  (env.sunHalo.material as THREE.SpriteMaterial).opacity = 0.5 * sunMat.opacity;

  const moonF = smoothstep(-0.02, -0.18, sunElev);
  const moonPos = moonDir.clone().multiplyScalar(52);
  env.moonMesh.position.copy(moonPos);
  env.moonHalo.position.copy(moonPos);
  (env.moonMesh.material as THREE.MeshBasicMaterial).opacity = moonF * (1 - rain * 0.65);
  env.moonMesh.visible = moonF > 0.03;
  (env.moonHalo.material as THREE.SpriteMaterial).opacity = 0.45 * moonF * (1 - rain * 0.65);
  env.moonHalo.visible = moonF > 0.03;

  return { nightFactor, dayFactor };
}
