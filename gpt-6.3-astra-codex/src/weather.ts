import * as T from "three";
import {
  scene,
  pond,
  trees,
  rotor,
  clouds,
  panes,
  lamp,
  mist,
  rand,
} from "./world";
const sun = new T.DirectionalLight(0xffecd2, 3),
  sky = new T.HemisphereLight(0xfffafa, 0xffddf2, 1.8);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -7,
  right: 7,
  top: 7,
  bottom: -7,
  near: 0.1,
  far: 40,
});
sun.shadow.mapSize.setScalar(1024);
sun.shadow.normalBias = 0.028;
scene.add(sun, sky);
const drops = new Float32Array(720 * 6),
  buffer = new T.BufferAttribute(drops, 3);
const lines = new T.LineSegments(
  new T.BufferGeometry().setAttribute("position", buffer),
  new T.LineBasicMaterial({
    transparent: true,
    depthWrite: false,
    color: 0xdaf6ff,
  }),
);
lines.frustumCulled = false;
scene.add(lines);
const seeds = Array.from({ length: drops.length / 6 }, () => [
  rand() * 12 - 6,
  rand() * 9,
  rand() * 11 - 5.5,
]);
const ring = new T.RingGeometry(0.92, 1, 28),
  foam = new T.MeshBasicMaterial({ transparent: true, depthWrite: false });
const ripples = seeds.slice(0, 20).map(([x, , z]) => {
  const m = new T.Mesh(ring, foam);
  pond.add(m);
  m.position.set(x * 0.18, 0.18, z * 0.127);
  m.rotation.x = -Math.PI / 2;
  return m;
});
export const defaults = { time: 960, rain: false, wind: 30, light: false },
  state = { ...defaults };
let hour = 16,
  rain = 0,
  air = 0,
  t = 0;
export function resetWeather() {
  hour = 16;
  rain = air = t = 0;
}
const motion = matchMedia("(prefers-reduced-motion: reduce)").matches
  ? 0.25
  : 1;
const mix = T.MathUtils.smoothstep;
export function animate(dt: number) {
  t += dt;
  const wind = state.wind / 100;
  air += wind * dt;
  hour = T.MathUtils.damp(hour, state.time / 60, 9, dt);
  rain = T.MathUtils.damp(rain, +state.rain, 4, dt);
  const a = ((hour - 6) * Math.PI) / 12,
    e = Math.sin(a),
    day = mix(e, -0.18, 0.42),
    dusk = 1 - mix(Math.abs(e), 0, 0.44);
  function shade(n: number, d: number, s: number, r: number) {
    return new T.Color(n)
      .lerp(new T.Color(d), day)
      .lerp(new T.Color(s), dusk * 0.84)
      .lerp(new T.Color(r), rain * (0.16 + 0.74 * day));
  }
  const style = document.body.style;
  style.setProperty(
    "--sky",
    "#" + shade(0x101637, 0x74c4e6, 0xdb8098, 0x526989).getHexString(),
  );
  style.setProperty(
    "--base",
    "#" + shade(0x524977, 0xffefce, 0xffb45e, 0xc5d6de).getHexString(),
  );
  sun.position.set(9 * Math.cos(a), 4 + 10 * Math.max(e, 0), 6);
  sun.color.copy(shade(0xabcaff, 0xffecd2, 0xff8844, 0xcae4ff));
  sun.intensity = (0.64 + 2.32 * day) * (1 - 0.8 * rain);
  sky.color.copy(shade(0x889aff, 0xfffaff, 0xffb6a1, 0xbccbea));
  sky.intensity = 1.04 + day * 0.87;
  mist.color.set(0xffffff).lerp(new T.Color(0x657997), rain);
  panes.emissive.set(0xff991e).multiplyScalar(state.light ? 2.7 - day : 0);
  lamp.intensity = state.light ? 6 - day * 3 : 0;
  rotor.rotation.z = 0.59 - air * 3.5;
  trees.forEach(
    (g, i) =>
      (g.rotation.z = -motion * wind * (0.065 + 0.054 * Math.sin(air * 6 + i))),
  );
  clouds.forEach((g, i) => {
    g.position.x = (([-6, 4, -6, 6][i] + 8 + air * 0.68 * motion) % 16) - 8;
    g.scale.setScalar(
      mix(Math.abs(g.position.x), i < 2 ? 0 : 4, i < 2 ? 3 : 5.9) *
        (1 - mix(Math.abs(g.position.x), 6.5, 8)),
    );
  });
  lines.visible = rain > 0.005;
  lines.material.opacity = rain * 0.59;
  foam.opacity = rain * 0.74;
  if (lines.visible) {
    seeds.forEach(([x, y, z], i) => {
      const h = ((y + 9 - ((t * 7) % 9)) % 9) + 0.18,
        u = x + (4 - h) * wind * 0.41;
      drops.set([u, h, z, u - 0.102 * wind, h + 0.25, z], 6 * i);
    });
    buffer.needsUpdate = true;
  }
  ripples.forEach((m, i) =>
    m.scale.setScalar(0.19 * ((t * 1.45 + i * 0.139) % 1)),
  );
}
