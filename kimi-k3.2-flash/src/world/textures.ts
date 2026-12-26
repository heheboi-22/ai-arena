import * as THREE from 'three';
import { mulberry32 } from '../util/math';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable for procedural texture');
  return [canvas, ctx];
}

export function createShingleTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const [bumpCanvas, bctx] = makeCanvas(size, size);
  const rng = mulberry32(9182);

  ctx.fillStyle = '#8f3e28';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, size, size);

  const rows = 12;
  const rowH = size / rows;
  const cols = 10;
  const colW = size / cols;

  for (let r = 0; r < rows + 1; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const hueShift = rng();
      const light = 42 + rng() * 14;
      ctx.fillStyle = `hsl(${14 + hueShift * 6}, ${48 + rng() * 14}%, ${light}%)`;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y - 6, colW - 3, rowH + 5, [2, 2, 9, 9]);
      ctx.fill();

      // Soft highlight along top of exposed shingle and shadow at bottom lip.
      const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
      grad.addColorStop(0, 'rgba(255,225,190,0.10)');
      grad.addColorStop(0.8, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(45,12,4,0.32)');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y, colW - 4, rowH - 1);

      bctx.fillStyle = `rgb(${170 + Math.floor(rng() * 50)}, 180, 180)`;
      bctx.beginPath();
      bctx.roundRect(x + 2, y - 5, colW - 4, rowH + 4, [2, 2, 8, 8]);
      bctx.fill();
      bctx.fillStyle = 'rgba(0,0,0,0.55)';
      bctx.fillRect(x + 1, y + rowH - 4, colW - 2, 4);
      bctx.fillRect(x, y, 2, rowH);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.4, 1.3);
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1.4, 1.3);

  return { map, bump };
}

export function createPlasterTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = mulberry32(441);
  ctx.fillStyle = '#f5ecdc';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const a = rng() * 0.045;
    ctx.fillStyle = rng() > 0.5 ? `rgba(120,95,65,${a})` : `rgba(255,255,255,${a * 1.4})`;
    ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWoodTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = mulberry32(772);
  ctx.fillStyle = '#8f5d38';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = rng() * 256;
    ctx.strokeStyle = `rgba(${rng() > 0.5 ? '65,38,18' : '170,118,72'},${0.08 + rng() * 0.14})`;
    ctx.lineWidth = 1 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) {
      ctx.lineTo(x + Math.sin(y * 0.04 + i) * 2.5, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createBrickTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rng = mulberry32(519);
  ctx.fillStyle = '#d9cab5';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 10;
  const rowH = 256 / rows;
  const cols = 5;
  const colW = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + off;
      const y = r * rowH;
      ctx.fillStyle = `hsl(${10 + rng() * 10}, ${44 + rng() * 14}%, ${38 + rng() * 14}%)`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, colW - 4, rowH - 4, 3);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
