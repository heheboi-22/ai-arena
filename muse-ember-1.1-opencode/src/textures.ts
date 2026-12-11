import * as THREE from 'three';

/** Deterministic seeded RNG so the diorama is composed the same way every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

function makeCanvas(size: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  return tex;
}

/** Soft green speckle for the grassy top. */
export function grassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rnd = mulberry32(1201);
  ctx.fillStyle = '#77ae58';
  ctx.fillRect(0, 0, 256, 256);
  const shades = ['#6a9f4e', '#83ba63', '#5f9247', '#8fc170', '#a9bd6d'];
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = shades[Math.floor(rnd() * shades.length)];
    ctx.globalAlpha = 0.16 + rnd() * 0.2;
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 8 + rnd() * 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 2600; i++) {
    ctx.strokeStyle = shades[Math.floor(rnd() * shades.length)];
    ctx.globalAlpha = 0.35 + rnd() * 0.45;
    ctx.lineWidth = 1.1;
    const x = rnd() * 256;
    const y = rnd() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return toTexture(canvas);
}

/** Horizontal wood planks with grain. */
export function woodTexture(base = '#96683f', dark = '#6f4a2c'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rnd = mulberry32(77);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const plankH = 36;
  for (let y = 0; y < 256; y += plankH) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,230,190,0.07)' : 'rgba(60,35,15,0.07)';
    ctx.fillRect(0, y, 256, plankH);
    ctx.fillStyle = dark;
    ctx.fillRect(0, y + plankH - 3, 256, 3);
  }
  ctx.strokeStyle = dark;
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.12 + rnd() * 0.16;
    ctx.lineWidth = 1 + rnd();
    const y = rnd() * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 2.5);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return toTexture(canvas);
}

/** Terracotta scalloped shingles for roofs. */
export function roofTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rnd = mulberry32(311);
  ctx.fillStyle = '#b26047';
  ctx.fillRect(0, 0, 256, 256);
  const rowH = 34;
  const w = 42;
  for (let y = 0, row = 0; y < 256 + rowH; y += rowH, row++) {
    for (let x = -w; x < 256 + w; x += w) {
      const ox = x + (row % 2 ? w / 2 : 0);
      const tone = 0.9 + rnd() * 0.22;
      const r = Math.round(178 * tone);
      const g = Math.round(96 * tone);
      const b = Math.round(71 * tone);
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.beginPath();
      ctx.arc(ox + w / 2, y + rowH, w / 2, Math.PI, 0);
      ctx.lineTo(ox + w, y + rowH + 4);
      ctx.lineTo(ox, y + rowH + 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,40,25,0.55)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,210,170,0.16)';
    ctx.fillRect(0, y + 2, 256, 3);
  }
  return toTexture(canvas);
}

/** Rough stone blocks with mortar joints. */
export function stoneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rnd = mulberry32(909);
  ctx.fillStyle = '#847b6e';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#9b9488', '#8f887c', '#a39b8e', '#97907f'];
  const rowH = 42;
  for (let y = 0, row = 0; y < 256; y += rowH, row++) {
    let x = row % 2 ? -30 : 0;
    while (x < 256) {
      const w = 52 + rnd() * 44;
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
      ctx.fillRect(x + 3, y + 3, w - 6, rowH - 6);
      ctx.fillStyle = 'rgba(255,250,235,0.13)';
      ctx.fillRect(x + 3, y + 3, w - 6, 6);
      ctx.fillStyle = 'rgba(40,35,28,0.15)';
      ctx.fillRect(x + 3, y + rowH - 10, w - 6, 7);
      x += w;
    }
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(30,25,20,0.10)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  return toTexture(canvas);
}

/** Warm cream plaster with subtle noise. */
export function plasterTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rnd = mulberry32(515);
  ctx.fillStyle = '#f4e8cf';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,240,0.12)' : 'rgba(190,165,125,0.10)';
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 6 + rnd() * 30, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = 'rgba(150,125,90,0.08)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  return toTexture(canvas);
}

/** Cream canvas weave for the windmill sails. */
export function sailTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const rnd = mulberry32(2027);
  ctx.fillStyle = '#f0e3c0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(160,135,90,0.20)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(140,110,70,0.35)';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, 216, 216);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = 'rgba(170,145,100,0.10)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 3, 2);
  }
  return toTexture(canvas);
}

/** Radial soft disc used for smoke puffs, halos and fireflies. */
export function softCircleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
