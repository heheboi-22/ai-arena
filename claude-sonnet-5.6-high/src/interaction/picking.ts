/**
 * Tells a tap or click apart from an orbit or pinch gesture, and ray-casts to
 * see whether it landed on the house.
 */
import * as THREE from 'three';

const MOUSE_SLOP = 5;
const TOUCH_SLOP = 11;
const MAX_PRESS_MS = 650;

export interface PickingOptions {
  element: HTMLElement;
  camera: THREE.Camera;
  /** Everything solid enough to block a click, including the target. */
  solids: THREE.Object3D[];
  target: THREE.Object3D;
  onActivate(): void;
  onHover(hovering: boolean, x: number, y: number): void;
}

export function createPicking({ element, camera, solids, target, onActivate, onHover }: PickingOptions) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointers = new Set<number>();
  let press: { id: number; x: number; y: number; time: number; slop: number } | null = null;
  let hover: { x: number; y: number } | null = null;

  const isShown = (object: THREE.Object3D): boolean => {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) {
      if (!o.visible || o.userData.noPick) return false;
    }
    return true;
  };

  const belongsToTarget = (object: THREE.Object3D): boolean => {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === target) return true;
    return false;
  };

  const hits = (clientX: number, clientY: number): boolean => {
    const rect = element.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const first = raycaster.intersectObjects(solids, true).find((hit) => isShown(hit.object));
    return !!first && belongsToTarget(first.object);
  };

  element.addEventListener('pointerdown', (e) => {
    pointers.add(e.pointerId);
    hover = null;
    onHover(false, 0, 0);
    // A second finger turns the gesture into a pinch: never a tap.
    if (pointers.size > 1 || e.button !== 0) {
      press = null;
      return;
    }
    press = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      slop: e.pointerType === 'mouse' ? MOUSE_SLOP : TOUCH_SLOP,
    };
  });

  const track = (e: PointerEvent) => {
    // Once it has moved too far it stays a drag, even if it returns to the start.
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > press.slop) {
      press = null;
    }
  };

  element.addEventListener('pointermove', (e) => {
    track(e);
    if (e.pointerType === 'mouse' && e.buttons === 0) hover = { x: e.clientX, y: e.clientY };
  });

  element.addEventListener('pointerup', (e) => {
    track(e);
    pointers.delete(e.pointerId);
    const p = press;
    if (!p || e.pointerId !== p.id) return;
    press = null;
    if (performance.now() - p.time <= MAX_PRESS_MS && hits(e.clientX, e.clientY)) {
      onActivate();
      if (e.pointerType === 'mouse') hover = { x: e.clientX, y: e.clientY };
    }
  });

  const abandon = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (press?.id === e.pointerId) press = null;
  };
  element.addEventListener('pointercancel', abandon);
  element.addEventListener('lostpointercapture', abandon);
  const clearHover = () => {
    hover = null;
    onHover(false, 0, 0);
  };
  element.addEventListener('pointerleave', clearHover);
  // Zooming or keyboard orbiting moves the house out from under the cursor.
  element.addEventListener('wheel', clearHover, { passive: true });
  element.addEventListener('keydown', clearHover);

  return {
    /** Runs at most one hover ray-cast per frame. */
    update() {
      if (!hover) return;
      onHover(hits(hover.x, hover.y), hover.x, hover.y);
      hover = null;
    },
  };
}
