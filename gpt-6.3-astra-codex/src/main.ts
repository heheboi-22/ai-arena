import "./style.css";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { scene, house } from "./world";
import { state, defaults, animate, resetWeather } from "./weather";
const root = document.querySelector("main")!;
const el = (id: string) => document.getElementById(id)!;
function sync() {
  const { time, wind, rain, light } = state;
  el("clock").textContent = [Math.floor(time / 60), time % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  el("speed").textContent = wind + "%";
  for (const [id, on] of Object.entries({ clear: !rain, rain, light }))
    el(id).setAttribute("aria-pressed", String(on));
  for (const key of ["time", "wind"] as const)
    (el(key) as HTMLInputElement).value = String(state[key]);
}
function start() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  root.append(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const cam = new T.PerspectiveCamera(35, 1, 0.1, 100);
  cam.position.set(6, 7.8, 17);
  const controls = new OrbitControls(cam, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = 1.46;
  controls.minPolarAngle = 0.25;
  controls.minDistance = 11;
  controls.maxDistance = 34;
  controls.saveState();
  function resize() {
    const w = root.clientWidth,
      h = root.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 600 ? 1.35 : 1.8));
    renderer.setSize(w, h);
    cam.aspect = w / h;
    cam.fov =
      (2 * Math.atan(Math.max(0.302, 0.333 / cam.aspect)) * 180) / Math.PI;
    cam.updateProjectionMatrix();
  }
  resize();
  window.onresize = resize;
  for (const key of ["time", "wind"] as const)
    el(key).oninput = () => {
      state[key] = +(el(key) as HTMLInputElement).value;
      sync();
    };
  for (const key of ["clear", "rain"])
    el(key).onclick = () => {
      state.rain = key === "rain";
      sync();
    };
  const toggle = () => {
    state.light = !state.light;
    sync();
  };
  el("light").onclick = toggle;
  el("reset").onclick = () => {
    Object.assign(state, defaults);
    resetWeather();
    controls.enableDamping = false;
    controls.update();
    controls.reset();
    controls.enableDamping = true;
    sync();
  };
  let down: PointerEvent | null = null;
  canvas.onpointerdown = (e) =>
    (down = e.isPrimary && e.button === 0 ? e : null);
  canvas.onpointermove = (e) => {
    if (
      down &&
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 5
    )
      down = null;
  };
  canvas.onpointercancel = () => (down = null);
  canvas.onpointerup = (e) => {
    if (down?.pointerId !== e.pointerId) return;
    down = null;
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        (e.offsetX / canvas.clientWidth) * 2 - 1,
        1 - (e.offsetY / canvas.clientHeight) * 2,
      ),
      cam,
    );
    const hit = ray.intersectObjects(
      scene.children.filter((o) => !("isLine" in o)),
    )[0];
    hit?.object.traverseAncestors((o) => {
      if (o === house) toggle();
    });
  };
  sync();
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    animate(Math.min(0.05, Math.max(0, (now - last) / 1000)));
    last = now;
    controls.update();
    renderer.render(scene, cam);
  });
}
try {
  start();
} catch (error) {
  root.textContent =
    "Pocket World needs WebGL 2. Enable hardware acceleration and reload.";
  console.error(error);
}
