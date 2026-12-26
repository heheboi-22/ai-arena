import * as THREE from 'three';
import { makeRng } from '../util/math';

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finish(c: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/** Warm cream plaster with hand-troweled speckles. */
export function plasterTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256);
  const rand = makeRng(31);
  ctx.fillStyle = '#f2e7d1';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.6 + rand() * 2.4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.28)' : 'rgba(190,168,138,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle horizontal trowel strokes
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = 'rgba(198,178,148,0.08)';
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    const y = rand() * 256;
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }
  return finish(c, 2, 2);
}

/** Overlapping terracotta shingles. */
export function shingleTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256);
  const rand = makeRng(97);
  ctx.fillStyle = '#a44f3c';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset;
      const y = r * rh;
      const shade = Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${158 + shade}, ${72 + Math.floor(shade * 0.6)}, ${55 + Math.floor(shade * 0.4)})`;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, cw - 2, rh + 2, [2, 2, 9, 9]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(72,32,26,0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,222,190,0.12)';
      ctx.fillRect(x + 3, y + 3, cw - 6, 2);
    }
  }
  return finish(c, 2, 2);
}

/** Mottled pale limestone for the windmill tower. */
export function stoneTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256);
  const rand = makeRng(211);
  ctx.fillStyle = '#d8cdb8';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 7;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -((r % 2) * 22);
    while (x < 256) {
      const w = 32 + rand() * 26;
      const y = r * rh;
      const v = Math.floor((rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${214 + v}, ${203 + v}, ${181 + v})`;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y + 1.5, w - 3, rh - 3, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(124,110,92,0.32)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      x += w;
    }
  }
  return finish(c, 2, 2);
}

/** Soft radial glow, used for window/lantern light pools. */
export function glowTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,222,158,0.9)');
  g.addColorStop(0.35, 'rgba(255,193,112,0.42)');
  g.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft puff for chimney smoke. */
export function smokeTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(245,243,238,0.24)');
  g.addColorStop(1, 'rgba(245,243,238,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
