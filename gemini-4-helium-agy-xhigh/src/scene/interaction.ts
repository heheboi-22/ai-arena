import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface CameraRig {
  controls: OrbitControls;
  updateProjection: (width: number, height: number) => void;
  resetView: (instant?: boolean) => void;
  update: (dt: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

const DEFAULT_TARGET = new THREE.Vector3(-0.32, 0.05, 0.0);
// Slightly front-biased three-quarter angle separates windmill, cottage, and pond clearly.
const DEFAULT_DIR = new THREE.Vector3(5.0, 7.6, 19.6).normalize();

export function createCameraAndInteraction(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  houseHitTarget: THREE.Object3D,
  onToggleHouseLights: () => void,
): CameraRig {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minPolarAngle = 0.24;
  controls.maxPolarAngle = Math.PI * 0.72;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.target.copy(DEFAULT_TARGET);

  const defaultPos = new THREE.Vector3();
  let defaultDistance = 23.2;
  let resetting = false;

  const setResponsiveFraming = (width: number, height: number, snapCamera: boolean) => {
    const aspect = Math.max(0.35, width / Math.max(1, height));
    camera.aspect = aspect;
    if (aspect < 1) {
      // Gently widen FOV and step back on tall portrait screens so side rims stay framed.
      const portraitT = Math.min(1, (1 - aspect) / 0.56);
      camera.fov = 34 + portraitT * 20;
      defaultDistance = 23.2 + portraitT * 9.0;
      controls.minDistance = 9.5;
      controls.maxDistance = 38;
    } else {
      camera.fov = 34;
      defaultDistance = 23.2;
      controls.minDistance = 8.5;
      controls.maxDistance = 32;
    }
    camera.updateProjectionMatrix();
    defaultPos.copy(DEFAULT_TARGET).addScaledVector(DEFAULT_DIR, defaultDistance);
    if (snapCamera) {
      camera.position.copy(defaultPos);
      controls.target.copy(DEFAULT_TARGET);
      controls.update();
    }
  };

  setResponsiveFraming(domElement.clientWidth || window.innerWidth, domElement.clientHeight || window.innerHeight, true);

  // Any user pointer interaction immediately cancels a camera reset transition.
  const handleControlStart = () => {
    resetting = false;
  };
  controls.addEventListener('start', handleControlStart);

  // Click-versus-drag detection prevents orbit gestures from toggling the house lights.
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const activePointers = new Set<number>();
  let downPointerId: number | null = null;
  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let hadMultiTouch = false;

  const isHouseHit = (clientX: number, clientY: number): boolean => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(houseHitTarget, true);
    return hits.length > 0 && hits[0].object.userData.interactive === 'house';
  };

  const onPointerDown = (e: PointerEvent) => {
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      hadMultiTouch = true;
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    downPointerId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    downTime = performance.now();
    hadMultiTouch = false;
  };

  const onPointerUp = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (e.pointerId !== downPointerId) return;
    downPointerId = null;

    if (hadMultiTouch) return;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    const elapsed = performance.now() - downTime;
    if (dist < 6 && elapsed < 450 && isHouseHit(e.clientX, e.clientY)) {
      onToggleHouseLights();
    }
  };

  const onPointerCancel = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (e.pointerId === downPointerId) {
      downPointerId = null;
    }
  };

  let hoveringHouse = false;
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || activePointers.size > 0) return;
    const hit = isHouseHit(e.clientX, e.clientY);
    if (hit !== hoveringHouse) {
      hoveringHouse = hit;
      domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  };

  const onPointerLeave = () => {
    hoveringHouse = false;
    domElement.style.cursor = '';
  };

  domElement.style.cursor = 'grab';
  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerleave', onPointerLeave);

  return {
    controls,
    updateProjection: (width: number, height: number) => {
      setResponsiveFraming(width, height, false);
    },
    resetView: (instant = false) => {
      if (instant) {
        resetting = false;
        camera.position.copy(defaultPos);
        controls.target.copy(DEFAULT_TARGET);
        controls.update();
      } else {
        resetting = true;
      }
    },
    update: (dt: number, reducedMotion: boolean) => {
      if (resetting) {
        if (reducedMotion) {
          camera.position.copy(defaultPos);
          controls.target.copy(DEFAULT_TARGET);
          resetting = false;
        } else {
          const alpha = 1 - Math.exp(-7.5 * dt);
          camera.position.lerp(defaultPos, alpha);
          controls.target.lerp(DEFAULT_TARGET, alpha);
          if (
            camera.position.distanceTo(defaultPos) < 0.04 &&
            controls.target.distanceTo(DEFAULT_TARGET) < 0.02
          ) {
            camera.position.copy(defaultPos);
            controls.target.copy(DEFAULT_TARGET);
            resetting = false;
          }
        }
      }
      controls.update();
    },
    dispose: () => {
      controls.removeEventListener('start', handleControlStart);
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerleave', onPointerLeave);
      controls.dispose();
    },
  };
}
