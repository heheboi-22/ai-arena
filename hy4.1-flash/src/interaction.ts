import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp } from './util/math';
import type { WorldStore } from './state';

export interface InteractionHandle {
  controls: OrbitControls;
  update(dt: number): void;
  resetCamera(): void;
  applyCompositionOffset(width: number, height: number, shiftPx: number): void;
  dispose(): void;
}

const DEFAULT_DIR = new THREE.Vector3(0.66, 0.30, 0.70).normalize();
const DEFAULT_TARGET = new THREE.Vector3(0, 0.05, 0);

function defaultDistance(aspect: number): number {
  const fit = aspect < 1.25 ? clamp(1.25 / Math.max(0.5, aspect), 1, 1.75) : 1;
  return 17.3 * fit;
}

export function setupInteraction(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  store: WorldStore,
  houseTargets: THREE.Object3D[],
): InteractionHandle {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minDistance = 9.5;
  controls.maxDistance = 28;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI * 0.68;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.target.copy(DEFAULT_TARGET);

  const desiredPos = new THREE.Vector3();
  const desiredTarget = DEFAULT_TARGET.clone();
  let currentAspect = 1.6;
  let resetting = false;
  let userHasOrbited = false;
  let initialized = false;

  const setDefaultCamera = (immediate: boolean) => {
    desiredPos.copy(DEFAULT_DIR).multiplyScalar(defaultDistance(currentAspect)).add(DEFAULT_TARGET);
    if (immediate) {
      camera.position.copy(desiredPos);
      controls.target.copy(DEFAULT_TARGET);
      controls.update();
    } else {
      resetting = true;
    }
  };

  controls.addEventListener('start', () => {
    resetting = false;
    userHasOrbited = true;
    domElement.style.cursor = 'grabbing';
  });
  controls.addEventListener('end', () => {
    domElement.style.cursor = 'grab';
  });

  // --- Click vs. orbit gesture on the house --------------------------------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let activePointer: number | null = null;

  const hitHouse = (clientX: number, clientY: number): boolean => {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(houseTargets, true).length > 0;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (activePointer !== null) return;
    activePointer = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    downTime = performance.now();
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    const elapsed = performance.now() - downTime;
    if (moved < 7 && elapsed < 700 && hitHouse(e.clientX, e.clientY)) {
      store.set('lights', !store.get().lights);
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (activePointer !== null || e.pointerType === 'touch') return;
    domElement.style.cursor = hitHouse(e.clientX, e.clientY) ? 'pointer' : 'grab';
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (e.pointerId === activePointer) activePointer = null;
  };

  domElement.style.cursor = 'grab';
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('pointermove', onPointerMove);

  return {
    controls,
    update(dt) {
      if (resetting) {
        const alpha = 1 - Math.exp(-dt / 0.32);
        camera.position.lerp(desiredPos, alpha);
        controls.target.lerp(desiredTarget, alpha);
        if (camera.position.distanceTo(desiredPos) < 0.03) {
          camera.position.copy(desiredPos);
          controls.target.copy(desiredTarget);
          resetting = false;
        }
      }
      controls.update();
    },
    resetCamera() {
      setDefaultCamera(false);
    },
    applyCompositionOffset(width, height, shiftPx) {
      const prevAspect = currentAspect;
      currentAspect = width / Math.max(1, height);
      camera.aspect = currentAspect;
      if (Math.abs(shiftPx) > 1) {
        // Shift the rendered frustum so the island sits to the right of the panel.
        camera.setViewOffset(width + shiftPx * 2, height, 0, 0, width, height);
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
      controls.minDistance = clamp(9.5 * (currentAspect < 0.8 ? 1.2 : 1), 9.5, 15);
      controls.maxDistance = clamp(defaultDistance(currentAspect) * 1.65, 24, 40);
      if (!userHasOrbited) {
        setDefaultCamera(true);
      } else if (initialized && Math.abs(prevAspect - currentAspect) > 0.02) {
        // Keep the whole island framed when the viewport aspect changes.
        const ratio = defaultDistance(currentAspect) / defaultDistance(prevAspect);
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(ratio);
        const dist = clamp(offset.length(), controls.minDistance, controls.maxDistance);
        camera.position.copy(controls.target).add(offset.setLength(dist));
      }
      initialized = true;
    },
    dispose() {
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onPointerCancel);
      domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
    },
  };
}
