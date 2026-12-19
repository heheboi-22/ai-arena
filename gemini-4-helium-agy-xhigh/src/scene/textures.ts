import * as THREE from 'three';
import { mulberry32 } from './noise';

export interface ProceduralTextureSet {
  meadowMap: THREE.CanvasTexture;
  meadowBump: THREE.CanvasTexture;
  stuccoMap: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  sailMap: THREE.CanvasTexture;
  smokePuffMap: THREE.CanvasTexture;
  waterBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural textures.');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  color: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(): ProceduralTextureSet {
  const rng = mulberry32(42071);

  // Soft painterly meadow stipple.
  const [meadowCanvas, mCtx] = makeCanvas(512, 512);
  const [meadowBumpCanvas, mbCtx] = makeCanvas(512, 512);
  mCtx.fillStyle = '#e8ece2';
  mCtx.fillRect(0, 0, 512, 512);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4800; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.5 + rng() * 6;
    const shade = 212 + Math.floor((rng() - 0.5) * 44);
    mCtx.fillStyle = `rgba(${shade - 6}, ${shade + 4}, ${shade - 12}, 0.22)`;
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();

    const bv = 128 + Math.floor((rng() - 0.5) * 60);
    mbCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.28)`;
    mbCtx.beginPath();
    mbCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    mbCtx.fill();
  }
  const meadowMap = finalizeTexture(meadowCanvas, 3, 3, true);
  const meadowBump = finalizeTexture(meadowBumpCanvas, 3, 3, false);

  // Hand-troweled warm cream stucco plaster.
  const [stuccoCanvas, sCtx] = makeCanvas(256, 256);
  const [stuccoBumpCanvas, sbCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#f2ebdc';
  sCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#828282';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rw = 4 + rng() * 14;
    const rh = 3 + rng() * 8;
    const v = 232 + Math.floor((rng() - 0.5) * 20);
    sCtx.fillStyle = `rgba(${v + 4}, ${v - 2}, ${v - 14}, 0.22)`;
    sCtx.beginPath();
    sCtx.ellipse(x, y, rw, rh, rng() * Math.PI, 0, Math.PI * 2);
    sCtx.fill();

    const bv = 128 + Math.floor((rng() - 0.5) * 52);
    sbCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.25)`;
    sbCtx.beginPath();
    sbCtx.ellipse(x, y, rw * 0.7, rh * 0.7, rng() * Math.PI, 0, Math.PI * 2);
    sbCtx.fill();
  }
  const stuccoMap = finalizeTexture(stuccoCanvas, 1.5, 1.5, true);
  const stuccoBump = finalizeTexture(stuccoBumpCanvas, 1.5, 1.5, false);

  // Warm cedar wood planks with subtle grain.
  const [woodCanvas, wCtx] = makeCanvas(256, 256);
  const [woodBumpCanvas, wbCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#9c6f4b';
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#888888';
  wbCtx.fillRect(0, 0, 256, 256);
  const plankCount = 6;
  const plankW = 256 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const x0 = p * plankW;
    const tint = (rng() - 0.5) * 18;
    wCtx.fillStyle = `rgb(${Math.round(154 + tint)}, ${Math.round(109 + tint * 0.7)}, ${Math.round(72 + tint * 0.5)})`;
    wCtx.fillRect(x0, 0, plankW, 256);
    for (let g = 0; g < 26; g++) {
      const gx = x0 + 2 + rng() * (plankW - 4);
      wCtx.strokeStyle = rng() > 0.5 ? 'rgba(92, 58, 34, 0.22)' : 'rgba(196, 152, 108, 0.16)';
      wCtx.lineWidth = 1 + rng() * 1.4;
      wCtx.beginPath();
      wCtx.moveTo(gx, 0);
      wCtx.bezierCurveTo(
        gx + (rng() - 0.5) * 5,
        85,
        gx + (rng() - 0.5) * 5,
        170,
        gx,
        256,
      );
      wCtx.stroke();

      wbCtx.strokeStyle = 'rgba(105,105,105,0.22)';
      wbCtx.beginPath();
      wbCtx.moveTo(gx, 0);
      wbCtx.lineTo(gx, 256);
      wbCtx.stroke();
    }
    wCtx.fillStyle = 'rgba(62, 38, 22, 0.55)';
    wCtx.fillRect(x0, 0, 2, 256);
    wbCtx.fillStyle = '#383838';
    wbCtx.fillRect(x0, 0, 2.5, 256);
  }
  const woodMap = finalizeTexture(woodCanvas, 1, 1, true);
  const woodBump = finalizeTexture(woodBumpCanvas, 1, 1, false);

  // Overlapping scalloped clay roof tiles.
  const [roofCanvas, rCtx] = makeCanvas(256, 256);
  const [roofBumpCanvas, rbCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#8b4e38';
  rCtx.fillRect(0, 0, 256, 256);
  rbCtx.fillStyle = '#404040';
  rbCtx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let row = -1; row <= rows; row++) {
    const offsetX = row % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offsetX;
      const y = row * rh;
      const tone = (rng() - 0.5) * 28;
      const rr = Math.round(176 + tone);
      const gg = Math.round(100 + tone * 0.65);
      const bb = Math.round(73 + tone * 0.45);
      rCtx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
      rCtx.beginPath();
      rCtx.moveTo(x + 1, y);
      rCtx.lineTo(x + cw - 1, y);
      rCtx.lineTo(x + cw - 1, y + rh * 0.72);
      rCtx.quadraticCurveTo(x + cw * 0.5, y + rh * 1.18, x + 1, y + rh * 0.72);
      rCtx.closePath();
      rCtx.fill();

      rCtx.strokeStyle = 'rgba(72, 34, 24, 0.36)';
      rCtx.lineWidth = 1.6;
      rCtx.stroke();

      rCtx.fillStyle = 'rgba(255, 224, 198, 0.14)';
      rCtx.fillRect(x + 4, y + 3, cw - 8, 5);

      const bGrad = rbCtx.createLinearGradient(x, y, x, y + rh);
      bGrad.addColorStop(0, '#666666');
      bGrad.addColorStop(0.7, '#d8d8d8');
      bGrad.addColorStop(1, '#323232');
      rbCtx.fillStyle = bGrad;
      rbCtx.beginPath();
      rbCtx.moveTo(x + 1, y);
      rbCtx.lineTo(x + cw - 1, y);
      rbCtx.lineTo(x + cw - 1, y + rh * 0.72);
      rbCtx.quadraticCurveTo(x + cw * 0.5, y + rh * 1.16, x + 1, y + rh * 0.72);
      rbCtx.closePath();
      rbCtx.fill();
    }
  }
  const roofMap = finalizeTexture(roofCanvas, 2, 1.5, true);
  const roofBump = finalizeTexture(roofBumpCanvas, 2, 1.5, false);

  // Warm fieldstone masonry courses.
  const [stoneCanvas, stCtx] = makeCanvas(256, 256);
  const [stoneBumpCanvas, stbCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#8b8478';
  stCtx.fillRect(0, 0, 256, 256);
  stbCtx.fillStyle = '#404040';
  stbCtx.fillRect(0, 0, 256, 256);
  const sRows = 6;
  const sRowH = 256 / sRows;
  for (let row = 0; row < sRows; row++) {
    let x = -12 * (row % 2);
    const y = row * sRowH;
    while (x < 264) {
      const w = 36 + rng() * 28;
      const v = 166 + Math.floor((rng() - 0.5) * 34);
      const warm = Math.floor((rng() - 0.5) * 14);
      stCtx.fillStyle = `rgb(${v + warm}, ${v - 2 + Math.round(warm * 0.4)}, ${v - 11})`;
      stCtx.beginPath();
      stCtx.roundRect(x + 2, y + 2, w - 4, sRowH - 4, 5);
      stCtx.fill();

      const bv = 160 + Math.floor((rng() - 0.5) * 44);
      stbCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      stbCtx.beginPath();
      stbCtx.roundRect(x + 3, y + 3, w - 6, sRowH - 6, 5);
      stbCtx.fill();

      x += w;
    }
  }
  const stoneMap = finalizeTexture(stoneCanvas, 1.5, 1, true);
  const stoneBump = finalizeTexture(stoneBumpCanvas, 1.5, 1, false);

  // Woven linen sailcloth for the windmill blades.
  const [sailCanvas, saCtx] = makeCanvas(128, 256);
  saCtx.fillStyle = '#f1e7d2';
  saCtx.fillRect(0, 0, 128, 256);
  saCtx.strokeStyle = 'rgba(155, 122, 86, 0.28)';
  saCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    saCtx.beginPath();
    saCtx.moveTo(0, y);
    saCtx.lineTo(128, y);
    saCtx.stroke();
  }
  for (let x = 0; x < 128; x += 24) {
    saCtx.strokeStyle = 'rgba(170, 144, 114, 0.14)';
    saCtx.beginPath();
    saCtx.moveTo(x, 0);
    saCtx.lineTo(x, 256);
    saCtx.stroke();
  }
  // Subtle warm terracotta stripe along the outer sailcloth margin.
  saCtx.fillStyle = 'rgba(178, 108, 76, 0.34)';
  saCtx.fillRect(0, 12, 128, 12);
  saCtx.fillRect(0, 232, 128, 12);
  const sailMap = finalizeTexture(sailCanvas, 1, 1, true);

  // Soft radial puff for chimney smoke.
  const [smokeCanvas, smCtx] = makeCanvas(128, 128);
  const smGrad = smCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  smGrad.addColorStop(0, 'rgba(248, 244, 236, 0.85)');
  smGrad.addColorStop(0.55, 'rgba(232, 228, 220, 0.42)');
  smGrad.addColorStop(1, 'rgba(232, 228, 220, 0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 128, 128);
  const smokePuffMap = new THREE.CanvasTexture(smokeCanvas);
  smokePuffMap.colorSpace = THREE.SRGBColorSpace;
  smokePuffMap.needsUpdate = true;

  // Soft undulating water bump map.
  const [waterCanvas, waCtx] = makeCanvas(256, 256);
  waCtx.fillStyle = '#808080';
  waCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rx = 10 + rng() * 28;
    const ry = 4 + rng() * 12;
    const v = 128 + Math.floor((rng() - 0.5) * 68);
    waCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.2)`;
    waCtx.beginPath();
    waCtx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    waCtx.fill();
  }
  const waterBumpMap = finalizeTexture(waterCanvas, 2, 2, false);

  const all = [
    meadowMap,
    meadowBump,
    stuccoMap,
    stuccoBump,
    woodMap,
    woodBump,
    roofMap,
    roofBump,
    stoneMap,
    stoneBump,
    sailMap,
    smokePuffMap,
    waterBumpMap,
  ];

  return {
    meadowMap,
    meadowBump,
    stuccoMap,
    stuccoBump,
    woodMap,
    woodBump,
    roofMap,
    roofBump,
    stoneMap,
    stoneBump,
    sailMap,
    smokePuffMap,
    waterBumpMap,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
