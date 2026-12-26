import * as THREE from 'three';

export interface SkyHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (elapsed: number, sunDir: THREE.Vector3, moonDir: THREE.Vector3, starIntensity: number, sunDisc: number, night: number) => void;
}

export function createSky(): SkyHandle {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#538dc4') },
      uHorizon: { value: new THREE.Color('#f2d6ad') },
      uGround: { value: new THREE.Color('#999670') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.6).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.4, 0.7, -0.5).normalize() },
      uSunColor: { value: new THREE.Color('#ffd08f') },
      uSunGlow: { value: 1 },
      uStarIntensity: { value: 0 },
      uNight: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      uniform float uStarIntensity;
      uniform float uNight;
      uniform float uTime;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        // Floating-island sky bands tuned for an elevated three-quarter view:
        // lower frame fades into airy mist, warm horizon glow above it, blue zenith at top.
        vec3 sky = mix(uGround, uHorizon, smoothstep(-0.56, -0.22, h));
        sky = mix(sky, uZenith, smoothstep(-0.22, -0.01, h));

        // Warm sunset/golden-hour glow concentrated near the sun azimuth.
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float horizonBand = exp(-abs(h - 0.06) * 4.5);
        sky += uSunColor * pow(sunDot, 5.0) * 0.3 * uSunGlow * horizonBand;
        sky += uSunColor * pow(sunDot, 28.0) * 0.38 * uSunGlow;

        // Crisp warm sun disc with soft limb.
        float sunDisc = smoothstep(0.99915, 0.99955, sunDot);
        sky = mix(sky, uSunColor * 2.1, sunDisc * uSunGlow);

        // Moon disc + cool halo at night.
        float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
        float moonDisc = smoothstep(0.99932, 0.99956, moonDot);
        float moonHalo = pow(moonDot, 110.0) * 0.42;
        vec3 moonCol = vec3(0.92, 0.95, 1.0);
        sky += moonHalo * vec3(0.5, 0.64, 0.9) * uNight;
        sky = mix(sky, moonCol * 1.45, moonDisc * uNight);

        // Star field surrounding the floating island.
        if (uStarIntensity > 0.01) {
          vec2 uv = vec2(atan(dir.z, dir.x) * 52.0, asin(clamp(h, -1.0, 1.0)) * 62.0);
          vec2 cell = floor(uv);
          vec2 f = fract(uv) - 0.5;
          float rnd = hash21(cell);
          vec2 jitter = vec2(hash21(cell + 17.3), hash21(cell + 31.7)) - 0.5;
          float dist = length(f - jitter * 0.65);
          float star = (1.0 - smoothstep(0.015, 0.13, dist)) * step(0.89, rnd);
          float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + rnd * 120.0);
          float horizonFade = 0.45 + 0.55 * smoothstep(0.0, 0.25, abs(h));
          sky += vec3(0.9, 0.94, 1.0) * star * twinkle * horizonFade * uStarIntensity * 1.35;
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(280, 48, 32), material);
  mesh.name = 'sky-dome';
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    update(elapsed, sunDir, moonDir, starIntensity, sunDisc, night) {
      const u = material.uniforms;
      u.uTime.value = elapsed;
      u.uSunDir.value.copy(sunDir);
      u.uMoonDir.value.copy(moonDir);
      u.uStarIntensity.value = starIntensity;
      u.uSunGlow.value = sunDisc;
      u.uNight.value = night;
    },
  };
}
