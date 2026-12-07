import * as THREE from 'three';

let glowTex: THREE.CanvasTexture | null = null;
let dotTex: THREE.CanvasTexture | null = null;

function radial(size: number, stops: [number, string][]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft halo for the window glow sprites and the lantern. */
export function glowTexture(): THREE.CanvasTexture {
  glowTex ??= radial(128, [
    [0, 'rgba(255,255,255,1)'],
    [0.22, 'rgba(255,255,255,0.5)'],
    [0.55, 'rgba(255,255,255,0.12)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  return glowTex;
}

/** Tiny round dot for stars and fireflies. */
export function dotTexture(): THREE.CanvasTexture {
  dotTex ??= radial(32, [
    [0, 'rgba(255,255,255,1)'],
    [0.35, 'rgba(255,255,255,0.85)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  return dotTex;
}