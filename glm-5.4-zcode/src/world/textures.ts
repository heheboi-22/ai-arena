import {
  CanvasTexture,
  ClampToEdgeWrapping,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { fbm2, mulberry32, smoothstep } from '../util/math';

/**
 * Every texture in the scene is painted here at start-up on a 2D canvas.
 * Colour maps are deliberately light and low-contrast: the material colour
 * (or vertex colour) carries the hue and the map only adds grain.
 */

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  return [canvas, ctx];
}

function finish(canvas: HTMLCanvasElement, srgb: boolean): Texture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Write a grayscale image from a luminance callback receiving UV in [0, 1]. */
function paintGray(size: number, lum: (u: number, v: number) => number, srgb = true): Texture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = Math.round(Math.min(1, Math.max(0, lum(x / size, y / size))) * 255);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = l;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(canvas, srgb);
}

/** Soft fractal grain shared by the terrain, rocks and stone. Tiles seamlessly. */
export function makeGrainTexture(): Texture {
  return paintGray(256, (u, v) => {
    const n =
      0.55 * fbm2(u * 6, v * 6, 3, 6) +
      0.3 * fbm2(u * 24 + 3, v * 24 + 1, 2, 24) +
      0.15 * fbm2(u * 96 + 7, v * 96 + 9, 2, 96);
    return 0.74 + 0.26 * n;
  });
}

/** Fine stucco for the plastered walls. */
export function makePlasterTexture(): Texture {
  return paintGray(256, (u, v) => {
    const n = fbm2(u * 40, v * 40, 3, 40);
    const speck = fbm2(u * 160 + 5, v * 160 + 2, 1, 160);
    return 0.9 + 0.1 * n - (speck > 0.82 ? 0.06 : 0);
  });
}

/** Timber grain running along the U axis. */
export function makeWoodTexture(): Texture {
  return paintGray(256, (u, v) => {
    const warp = fbm2(u * 2, v * 2, 2, 2) * 2.5;
    const ring = 0.5 + 0.5 * Math.sin((v * 14 + warp) * Math.PI * 2);
    const line = smoothstep(0.78, 1.0, ring);
    const n = fbm2(u * 30 + 1, v * 6 + 4, 2, 30);
    return 0.9 + 0.1 * n - 0.14 * line;
  });
}

/** Rows of overlapping shingles for the cottage roof. */
export function makeShingleTexture(): Texture {
  return paintGray(256, (u, v) => {
    const rows = 8;
    const cols = 6;
    const row = Math.floor(v * rows);
    const offset = row % 2 === 0 ? 0 : 0.5 / cols;
    const col = Math.floor((u + offset) * cols);
    const rng = mulberry32(row * 31 + col * 7 + 3);
    const shade = 0.8 + rng() * 0.2;
    const fy = (v * rows) % 1;
    const fx = (u + offset) * cols % 1;
    // dark gap under each row and a slim shadow between shingles
    const gap = smoothstep(0.08, 0.0, fy) * 0.35;
    const side = smoothstep(0.04, 0.0, fx) * 0.12;
    return shade - gap - side;
  });
}

/** Soft radial falloff; used for the light pool on the grass and the smoke puffs. */
export function makeGlowTexture(): Texture {
  const [canvas, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = finish(canvas, false);
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
  return tex;
}

/** Alpha mask for the windmill sails: cream cloth stretched over a lattice. */
export function makeLatticeTexture(): Texture {
  const [canvas, ctx] = makeCanvas(128);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#000000';
  for (let i = 0; i <= 128; i += 16) {
    ctx.fillRect(0, i - 1.5, 128, 3);
  }
  for (let i = 0; i <= 128; i += 64) {
    ctx.fillRect(i - 2.5, 0, 5, 128);
  }
  return finish(canvas, false);
}

export interface Textures {
  grain: Texture;
  plaster: Texture;
  wood: Texture;
  shingle: Texture;
  glow: Texture;
  lattice: Texture;
}

export function createTextures(): Textures {
  return {
    grain: makeGrainTexture(),
    plaster: makePlasterTexture(),
    wood: makeWoodTexture(),
    shingle: makeShingleTexture(),
    glow: makeGlowTexture(),
    lattice: makeLatticeTexture(),
  };
}
