import * as THREE from 'three';
import { createRng } from './math';

function finishTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Soft, near-white grain map. It is multiplied with a material colour so it
 * adds a felt/paper tactility without fighting the palette.
 */
export function createGrainTexture(
  seed = 1,
  repeatX = 1,
  repeatY = 1,
  strength = 0.085,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(seed);
  const img = ctx.createImageData(size, size);
  const base = 246;
  for (let i = 0; i < size * size; i++) {
    const n = (rng() - 0.5) * 2 * strength * base + (rng() > 0.97 ? -22 : 0) + (rng() > 0.985 ? 9 : 0);
    const v = Math.max(0, Math.min(255, Math.round(base + n)));
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = Math.round(v * 0.995);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return finishTexture(canvas, repeatX, repeatY);
}

/**
 * Hand-laid terracotta roof tiles. Rows run along U (down the slope) and
 * individual rounded tiles are stacked along V (the ridge direction).
 */
export function createRoofTexture(repeatX = 1.6, repeatY = 1.8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(41);
  ctx.fillStyle = '#8d3d2c';
  ctx.fillRect(0, 0, size, size);

  const rows = 5;
  const cols = 6;
  const rw = size / rows;
  const th = size / cols;

  const tilePath = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  };

  for (let i = 0; i < rows; i++) {
    const x0 = i * rw;
    const offset = (i % 2) * th * 0.5;
    for (let k = -1; k <= cols; k++) {
      const y0 = k * th + offset;
      const hue = 12 + (rng() - 0.5) * 9;
      const sat = 44 + rng() * 12;
      const light = 46 + (rng() - 0.5) * 11;
      const grad = ctx.createLinearGradient(x0, 0, x0 + rw, 0);
      grad.addColorStop(0, `hsl(${hue} ${sat}% ${light - 9}%)`);
      grad.addColorStop(0.28, `hsl(${hue} ${sat}% ${light + 3}%)`);
      grad.addColorStop(0.8, `hsl(${hue} ${sat}% ${light}%)`);
      grad.addColorStop(1, `hsl(${hue} ${sat}% ${light - 10}%)`);
      tilePath(x0 - 1.5, y0 + 1.3, rw + 4.2, th - 2.6, 10);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 214, 178, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // Soft shadow where this tile tucks under the previous course.
      const shadow = ctx.createLinearGradient(x0, 0, x0 + 7, 0);
      shadow.addColorStop(0, 'rgba(52, 20, 14, 0.42)');
      shadow.addColorStop(1, 'rgba(52, 20, 14, 0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(x0, y0 + 2, 7, th - 4);
    }
  }

  // Aged speckle so the tiles feel like painted clay rather than plastic.
  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const light = rng() > 0.5;
    ctx.fillStyle = light ? `rgba(255, 205, 160, ${0.03 + rng() * 0.06})` : `rgba(60, 25, 18, ${0.03 + rng() * 0.07})`;
    ctx.fillRect(x, y, 1 + rng() * 2.2, 1 + rng() * 1.4);
  }

  return finishTexture(canvas, repeatX, repeatY);
}

/** Rounded field stones set in warm mortar for plinths, chimneys and tower bases. */
export function createMasonryTexture(repeatX = 2, repeatY = 1): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(97);
  ctx.fillStyle = '#71675b';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const count = 3 + Math.floor(rng() * 2);
    const weights = Array.from({ length: count }, () => 0.7 + rng() * 0.6);
    const sum = weights.reduce((a, b) => a + b, 0);
    let x = r === 1 ? -18 : 0;
    const widths = weights.map((w) => (w / sum) * size);
    // Draw one extra stone on alternating rows so joints never line up.
    if (r % 2 === 1) widths.unshift(24);
    for (let c = 0; c < widths.length; c++) {
      const w = widths[c];
      const gap = 4;
      const x0 = x + gap / 2;
      const y0 = r * rh + gap / 2 + (rng() - 0.5) * 1.4;
      const h = rh - gap;
      const grad = ctx.createLinearGradient(x0, y0, x0 + w * 0.4, y0 + h);
      const hue = 28 + (rng() - 0.5) * 16;
      const sat = 9 + rng() * 8;
      const l = 60 + (rng() - 0.5) * 11;
      grad.addColorStop(0, `hsl(${hue} ${sat}% ${l + 6}%)`);
      grad.addColorStop(1, `hsl(${hue} ${sat}% ${l - 5}%)`);
      ctx.beginPath();
      ctx.roundRect(x0, y0, Math.max(8, w - gap), h, 9);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(43, 36, 30, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 246, 228, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x0 + 2.5, y0 + 2.5, Math.max(4, w - gap - 5), h - 5, 7);
      ctx.stroke();
      x += w;
    }
  }

  for (let i = 0; i < 700; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255, 245, 230, ${0.03 + rng() * 0.05})` : `rgba(35, 28, 22, ${0.03 + rng() * 0.06})`;
    ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }

  return finishTexture(canvas, repeatX, repeatY);
}

/** Soft radial falloff used for smoke wisps and firefly glows. */
export function createSoftCircleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
