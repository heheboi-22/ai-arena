import * as THREE from 'three';

/** The small set of colours the whole miniature is painted with. */
export const PALETTE = {
  grassLight: '#93c268',
  grass: '#74a955',
  grassDeep: '#578d46',
  meadow: '#aec873',
  sand: '#ddcba0',
  soil: '#8f684a',
  soilDark: '#6e4d38',
  rock: '#93877b',
  rockWarm: '#a5937f',
  rockDark: '#615751',
  plaster: '#f5ead4',
  plasterShade: '#e8d9bd',
  wood: '#9d6d45',
  woodDark: '#6d4b34',
  woodLight: '#c79d6f',
  roof: '#bd6a4e',
  roofDark: '#9d543e',
  stone: '#a8a096',
  stoneLight: '#c6bfb4',
  shutter: '#7fa089',
  canvas: '#f0e5cd',
  water: '#5d8ea9',
  leafA: '#71a251',
  leafB: '#5c8d47',
  leafC: '#8ab560',
  pine: '#417054',
  pineLight: '#4f815e',
  bark: '#7d593a',
  windowDark: '#3e4b59',
  windowWarm: '#ffb763',
  brass: '#d5a54f',
} as const;

const std = (color: string, roughness = 0.9, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });

/** Shared materials, created once and reused everywhere. */
export function createMaterials() {
  return {
    plaster: std(PALETTE.plaster, 0.95),
    plasterShade: std(PALETTE.plasterShade, 0.95),
    wood: std(PALETTE.wood, 0.85),
    woodDark: std(PALETTE.woodDark, 0.85),
    woodLight: std(PALETTE.woodLight, 0.8),
    roof: std(PALETTE.roof, 0.8),
    roofDark: std(PALETTE.roofDark, 0.8),
    stone: std(PALETTE.stone, 0.95, { flatShading: true }),
    stoneLight: std(PALETTE.stoneLight, 0.95, { flatShading: true }),
    shutter: std(PALETTE.shutter, 0.8),
    canvas: std(PALETTE.canvas, 0.9, { side: THREE.DoubleSide }),
    brass: std(PALETTE.brass, 0.45, { metalness: 0.4 }),
    leafA: std(PALETTE.leafA, 0.9, { flatShading: true }),
    leafB: std(PALETTE.leafB, 0.9, { flatShading: true }),
    leafC: std(PALETTE.leafC, 0.9, { flatShading: true }),
    pine: std(PALETTE.pine, 0.9, { flatShading: true }),
    pineLight: std(PALETTE.pineLight, 0.9, { flatShading: true }),
    bark: std(PALETTE.bark, 0.95),
    rock: std(PALETTE.rock, 0.95, { flatShading: true }),
    soil: std(PALETTE.soil, 0.95),
    sand: std(PALETTE.sand, 0.95),
    /** Window glass: dark by day, amber glow when the lights are on. */
    window: std(PALETTE.windowDark, 0.35, {
      emissive: new THREE.Color(PALETTE.windowWarm),
      emissiveIntensity: 0,
    }),
    lamp: std('#fff3da', 0.5, {
      emissive: new THREE.Color('#ffc57e'),
      emissiveIntensity: 0,
    }),
  };
}

export type Materials = ReturnType<typeof createMaterials>;