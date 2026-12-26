import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getHousePadY, HOUSE_POS } from './layout';
import { Store } from './state';

export interface InteractionHandle {
  controls: OrbitControls;
  update: (dt: number) => void;
  resetView: (instant?: boolean) => void;
  handleResize: (width: number, height: number) => void;
  setBottomInset: (px: number) => void;
  getHouseScreenPosition: () => { x: number; y: number } | null;
  dispose: () => void;
}

export function createInteraction(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  houseGroup: THREE.Object3D,
  store: Store,
  reducedMotion: boolean,
): InteractionHandle {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.85;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = 1.68;
  controls.minDistance = 13;

  let homePos = new THREE.Vector3();
  let homeTarget = new THREE.Vector3();
  let bottomInset = 0;
  let viewW = window.innerWidth;
  let viewH = Math.max(1, window.innerHeight);

  const applyViewOffset = () => {
    const aspect = viewW / viewH;
    if (bottomInset > 0 && aspect < 1.05) {
      // Positive offsetY shifts the scene upward so the island centers in the clear
      // area above an expanded bottom-docked mobile panel.
      camera.setViewOffset(viewW, viewH, 0, Math.round(bottomInset * 0.46), viewW, viewH);
    } else {
      camera.clearViewOffset();
    }
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
  };

  const computeHome = (aspect: number) => {
    const fovRad = (camera.fov * Math.PI) / 180;
    const baseTarget = new THREE.Vector3(0, -0.6, 0);
    const baseOffset = new THREE.Vector3(19.5, 11.4, 28.0);
    const baseDist = baseOffset.length();
    const spanH = 2 * baseDist * Math.tan(fovRad / 2) * aspect;
    const desiredSpanH = aspect < 1.05 ? 21.8 : 25.2;
    const scale = Math.min(3.6, Math.max(1, desiredSpanH / Math.max(0.1, spanH)));
    homeTarget.copy(baseTarget);
    if (aspect < 1.05) homeTarget.y = -2.6;
    homePos.copy(baseTarget).addScaledVector(baseOffset, scale);
  };

  const initialAspect = window.innerWidth / Math.max(1, window.innerHeight);
  computeHome(initialAspect);
  camera.position.copy(homePos);
  controls.target.copy(homeTarget);
  controls.maxDistance = Math.max(78, homePos.distanceTo(homeTarget) * 1.45);
  controls.update();

  // Click vs drag / orbit detection for the cottage.
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const activePointers = new Set<number>();
  let downId = -1;
  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let gestureInvalid = false;

  const houseSphere = new THREE.Sphere(
    new THREE.Vector3(HOUSE_POS.x, getHousePadY() + 2.2, HOUSE_POS.z),
    3.3,
  );

  const hitHouse = (clientX: number, clientY: number): boolean => {
    const rect = domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectsSphere(houseSphere)) return false;
    const hits = raycaster.intersectObject(houseGroup, true);
    return hits.length > 0;
  };

  // Camera reset tween (cancelled immediately on user input).
  let resetting = false;
  let resetT = 0;
  const resetDuration = reducedMotion ? 0.25 : 0.95;
  const resetFromPos = new THREE.Vector3();
  const resetFromTarget = new THREE.Vector3();

  const cancelReset = () => {
    resetting = false;
  };

  const onPointerDown = (e: PointerEvent) => {
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) gestureInvalid = true;
    if (activePointers.size === 1) {
      downId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      gestureInvalid = false;
    }
    cancelReset();
  };

  const onPointerUp = (e: PointerEvent) => {
    const wasMulti = gestureInvalid || activePointers.size > 1;
    activePointers.delete(e.pointerId);
    if (e.pointerId !== downId) return;
    downId = -1;
    if (wasMulti) return;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    const elapsed = performance.now() - downTime;
    if (dist <= 6 && elapsed < 600) {
      if (hitHouse(e.clientX, e.clientY)) {
        store.toggleLights();
      }
    }
  };

  const onPointerCancel = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (e.pointerId === downId) downId = -1;
  };

  let lastHoverCheck = 0;
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons !== 0) return;
    const now = performance.now();
    if (now - lastHoverCheck < 70) return;
    lastHoverCheck = now;
    domElement.classList.toggle('is-hovering-house', hitHouse(e.clientX, e.clientY));
  };

  const onPointerLeave = () => {
    domElement.classList.remove('is-hovering-house');
  };

  const onWheel = () => cancelReset();

  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerleave', onPointerLeave);
  domElement.addEventListener('wheel', onWheel, { passive: true });

  return {
    controls,
    update(dt) {
      if (resetting) {
        resetT = Math.min(1, resetT + dt / resetDuration);
        const k = 1 - Math.pow(1 - resetT, 3);
        camera.position.lerpVectors(resetFromPos, homePos, k);
        camera.position.y += Math.sin(k * Math.PI) * 0.9;
        controls.target.lerpVectors(resetFromTarget, homeTarget, k);
        if (resetT >= 1) resetting = false;
      }
      controls.update();
    },
    resetView(instant = false) {
      if (instant || reducedMotion) {
        resetting = false;
        camera.position.copy(homePos);
        controls.target.copy(homeTarget);
        controls.update();
        return;
      }
      resetFromPos.copy(camera.position);
      resetFromTarget.copy(controls.target);
      resetT = 0;
      resetting = true;
    },
    handleResize(width, height) {
      viewW = width;
      viewH = Math.max(1, height);
      const aspect = viewW / viewH;
      computeHome(aspect);
      controls.maxDistance = Math.max(78, homePos.distanceTo(homeTarget) * 1.45);
      applyViewOffset();
    },
    setBottomInset(px) {
      bottomInset = Math.max(0, px);
      applyViewOffset();
    },
    getHouseScreenPosition() {
      const rect = domElement.getBoundingClientRect();
      const p = new THREE.Vector3(HOUSE_POS.x, getHousePadY() + 1.5, HOUSE_POS.z);
      // Project toward front wall slightly so click lands on facade rather than roof.
      p.project(camera);
      if (p.z > 1) return null;
      return {
        x: rect.left + ((p.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - p.y) / 2) * rect.height,
      };
    },
    dispose() {
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerleave', onPointerLeave);
      domElement.removeEventListener('wheel', onWheel);
      controls.dispose();
    },
  };
}
