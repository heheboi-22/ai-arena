import * as THREE from 'three';
import { clamp01, smoothstep, type WorldVisualState } from '../state/worldState';
import { mulberry32 } from './noise';

export interface EnvironmentBuild {
  skyMesh: THREE.Mesh;
  stars: THREE.Points;
  sunLight: THREE.DirectionalLight;
  moonLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  underLight: THREE.DirectionalLight;
  update: (elapsed: number, visual: WorldVisualState, scene: THREE.Scene, renderer: THREE.WebGLRenderer) => void;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uMoonDir;
  uniform float uMoonIntensity;
  uniform float uOvercast;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    vec3 col;
    if (y >= 0.0) {
      float t = pow(clamp(y, 0.0, 1.0), 0.56);
      col = mix(uHorizonColor, uTopColor, t);
    } else {
      float t = pow(clamp(-y, 0.0, 1.0), 0.62);
      col = mix(uHorizonColor, uBottomColor, t);
    }

    // Soft atmospheric sun glow and crisp miniature sun disc.
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunGlow = pow(sunDot, 12.0) * 0.28 + pow(sunDot, 96.0) * 0.42;
    float sunDisc = smoothstep(0.9965, 0.9988, sunDot);
    float sunMask = (1.0 - uOvercast * 0.85) * uSunIntensity;
    col += uSunColor * (sunGlow + sunDisc * 0.95) * sunMask;

    // Gentle moon glow when night falls.
    float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonHalo = pow(moonDot, 18.0) * 0.14;
    float moonDisc = smoothstep(0.9978, 0.999, moonDot);
    float moonMask = (1.0 - uOvercast * 0.78) * uMoonIntensity;
    col += vec3(0.78, 0.85, 0.96) * (moonHalo + moonDisc * 0.75) * moonMask;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createEnvironment(isCompact: boolean): EnvironmentBuild {
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#5a92c4') },
    uHorizonColor: { value: new THREE.Color('#ede2cc') },
    uBottomColor: { value: new THREE.Color('#92b2cc') },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.5, 0.5) },
    uSunColor: { value: new THREE.Color('#ffe0ab') },
    uSunIntensity: { value: 1.0 },
    uMoonDir: { value: new THREE.Vector3(0.5, 0.6, -0.5) },
    uMoonIntensity: { value: 0.0 },
    uOvercast: { value: 0.0 },
  };

  const skyGeo = new THREE.SphereGeometry(62, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'sky-dome';

  // Subtle starfield visible at twilight and night, muted by rain overcast.
  const rng = mulberry32(77312);
  const starCount = 240;
  const starPositions = new Float32Array(starCount * 3);
  const starPhases = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.14 + v * 0.86);
    const r = 48;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starPhases[i] = rng() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#e8eef8',
    size: 0.36,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'stars';

  // Primary directional sun key light casting soft shadows across the miniature.
  const sunLight = new THREE.DirectionalLight('#ffe4ba', 2.45);
  sunLight.castShadow = true;
  const shadowSize = isCompact ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 38;
  const frustum = 8.4;
  sunLight.shadow.camera.left = -frustum;
  sunLight.shadow.camera.right = frustum;
  sunLight.shadow.camera.top = frustum;
  sunLight.shadow.camera.bottom = -frustum;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.032;

  // Soft cool moon directional light keeps night silhouette sculptural and readable.
  const moonLight = new THREE.DirectionalLight('#9ab6e0', 0);
  moonLight.position.set(10, 12, -8);

  // Hemisphere bounce light prevents harsh crushed shadows on roofs and trees.
  const hemiLight = new THREE.HemisphereLight('#c8e1f5', '#6f7c58', 0.92);

  // Gentle upward fill so the sculpted rocky underside always reads clearly.
  const underLight = new THREE.DirectionalLight('#c4d4e3', 0.42);
  underLight.position.set(4, -10, 8);

  // Keyframe palette tables blended smoothly across time and rain.
  const topDay = new THREE.Color('#4c8ac8');
  const topSunset = new THREE.Color('#4e6494');
  const topNight = new THREE.Color('#24365c');
  const topRainDay = new THREE.Color('#6f7e8e');
  const topRainNight = new THREE.Color('#2c3a54');

  const horDay = new THREE.Color('#ddebf5');
  const horSunset = new THREE.Color('#f19b68');
  const horNight = new THREE.Color('#415880');
  const horRainDay = new THREE.Color('#a4b0ba');
  const horRainNight = new THREE.Color('#3c4b66');

  const botDay = new THREE.Color('#a4c6e0');
  const botSunset = new THREE.Color('#8a7284');
  const botNight = new THREE.Color('#22314d');
  const botRainDay = new THREE.Color('#7c8b99');
  const botRainNight = new THREE.Color('#263246');

  const sunDayCol = new THREE.Color('#fff0d2');
  const sunSunsetCol = new THREE.Color('#ff9d56');
  const hemiSkyDay = new THREE.Color('#d2e6f7');
  const hemiSkySunset = new THREE.Color('#eab091');
  const hemiSkyNight = new THREE.Color('#86a2cc');
  const hemiGndDay = new THREE.Color('#7a8a5e');
  const hemiGndNight = new THREE.Color('#3a485c');
  const fogTmp = new THREE.Color();
  const rainTopTmp = new THREE.Color();
  const rainHorTmp = new THREE.Color();
  const rainBotTmp = new THREE.Color();
  const sunPos = new THREE.Vector3();
  const moonPos = new THREE.Vector3();

  return {
    skyMesh,
    stars,
    sunLight,
    moonLight,
    hemiLight,
    underLight,
    update: (
      elapsed: number,
      visual: WorldVisualState,
      scene: THREE.Scene,
      renderer: THREE.WebGLRenderer,
    ) => {
      const h = visual.timeHours;
      // Orbit sun east->south->west across the sky dome so 16:00 lands at a flattering front-left-high angle.
      const orbitAngle = ((h - 6.5) / 24) * Math.PI * 2;
      const sx = -Math.cos(orbitAngle) * 14.5;
      const sy = Math.sin(orbitAngle) * 15.5;
      const sz = 8.4 + Math.cos(orbitAngle) * 2.2;
      sunPos.set(sx, sy, sz);
      sunLight.position.copy(sunPos);

      // Moon counter-orbits opposite the sun.
      moonPos.set(-sx * 0.9, Math.max(2.5, -sy * 0.85), -sz * 0.75);
      moonLight.position.copy(moonPos);

      skyUniforms.uSunDir.value.copy(sunPos).normalize();
      skyUniforms.uMoonDir.value.copy(moonPos).normalize();

      const rain = visual.rainIntensity;
      const night = visual.nightFactor;
      const sunset = visual.sunsetFactor;

      // Sky gradient blend.
      skyUniforms.uTopColor.value
        .copy(topDay)
        .lerp(topSunset, sunset * 0.8)
        .lerp(topNight, night);
      rainTopTmp.copy(topRainDay).lerp(topRainNight, night * 0.95);
      skyUniforms.uTopColor.value.lerp(rainTopTmp, rain * 0.85);

      skyUniforms.uHorizonColor.value
        .copy(horDay)
        .lerp(horSunset, sunset * 0.92)
        .lerp(horNight, night);
      rainHorTmp.copy(horRainDay).lerp(horRainNight, night * 0.95);
      skyUniforms.uHorizonColor.value.lerp(rainHorTmp, rain * 0.84);

      skyUniforms.uBottomColor.value
        .copy(botDay)
        .lerp(botSunset, sunset * 0.78)
        .lerp(botNight, night);
      rainBotTmp.copy(botRainDay).lerp(botRainNight, night * 0.95);
      skyUniforms.uBottomColor.value.lerp(rainBotTmp, rain * 0.84);

      // Soften sun disc & highlight as rain deepens.
      skyUniforms.uOvercast.value = rain;
      const sunAbove = smoothstep(-0.12, 0.22, visual.sunElevation);
      skyUniforms.uSunIntensity.value = sunAbove;
      skyUniforms.uSunColor.value.copy(sunDayCol).lerp(sunSunsetCol, sunset * 0.92);
      skyUniforms.uMoonIntensity.value = smoothstep(0.32, 0.85, night);

      // Subtle twinkling stars at twilight/night.
      const starVis = smoothstep(0.45, 0.92, night) * (1 - rain * 0.92);
      const twinkle = visual.reducedMotion ? 1.0 : 0.9 + 0.1 * Math.sin(elapsed * 1.4 + starPhases[0]);
      starMat.opacity = starVis * 0.85 * twinkle;
      stars.visible = starVis > 0.02;

      // Key light color and softened intensity during overcast rain.
      sunLight.color.copy(sunDayCol).lerp(sunSunsetCol, sunset * 0.9);
      const sunVisibility = smoothstep(-0.22, 0.16, visual.sunElevation);
      const clearSunInt = 2.45 * sunVisibility;
      sunLight.intensity = clearSunInt * (1 - rain * 0.62);
      sunLight.visible = sunLight.intensity > 0.03;

      // Readable moonlit fill at night so silhouettes and underside crags stay sculptural.
      moonLight.intensity = (1.25 * night + 0.18 * (1 - sunAbove)) * (1 - rain * 0.24);

      // Hemisphere sky/ground bounce stays balanced so shadows never go dead black.
      hemiLight.color.copy(hemiSkyDay).lerp(hemiSkySunset, sunset * 0.72).lerp(hemiSkyNight, night);
      hemiLight.groundColor.copy(hemiGndDay).lerp(hemiGndNight, night);
      hemiLight.intensity =
        clamp01(0.95 - night * 0.22 - rain * 0.1) * 0.96 + night * 0.56;

      // Underside rocky bounce keeps the floating island underside legible at every hour.
      underLight.intensity = 0.66 - night * 0.2 - rain * 0.1;
      underLight.color.copy(night > 0.5 ? hemiSkyNight : hemiSkyDay).lerp(new THREE.Color('#e8eff5'), 0.35);

      // Gentle atmospheric distance fog matching the sky horizon tone.
      fogTmp.copy(skyUniforms.uHorizonColor.value);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(fogTmp);
        scene.fog.near = 27 - rain * 5;
        scene.fog.far = 72 - rain * 16;
      }

      // Nudge exposure softly at night so the miniature stays atmospheric and readable.
      renderer.toneMappingExposure = 1.04 + night * 0.3 + sunset * 0.1;
    },
  };
}
