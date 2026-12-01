import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import { PALETTE } from './palette';
import type { Textures } from './textures';

/**
 * Materials shared by every object in the world. Reusing one material per
 * surface keeps draw-state changes down and guarantees a consistent look;
 * the house lights, for instance, change a single `glass` material.
 */
export interface Materials {
  wood: MeshStandardMaterial;
  woodDark: MeshStandardMaterial;
  bark: MeshStandardMaterial;
  birch: MeshStandardMaterial;
  plaster: MeshStandardMaterial;
  trim: MeshStandardMaterial;
  roof: MeshStandardMaterial;
  roofDark: MeshStandardMaterial;
  stone: MeshStandardMaterial;
  capBlue: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  brass: MeshStandardMaterial;
  /** Window panes; emissive when the house lights are on. */
  glass: MeshStandardMaterial;
  /** The windmill's little window stays dark. */
  glassDark: MeshStandardMaterial;
  /** Lantern glass beside the door; lights with the house. */
  lantern: MeshStandardMaterial;
  cloth: MeshStandardMaterial;
  foliage: MeshStandardMaterial;
  flower: MeshStandardMaterial;
  tuft: MeshStandardMaterial;
  cloud: MeshStandardMaterial;
  smoke: MeshStandardMaterial;
}

const standard = (color: string, extra: Partial<MeshStandardMaterial> = {}) =>
  new MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

export function createMaterials(tex: Textures): Materials {
  tex.wood.repeat.set(1, 1);
  tex.plaster.repeat.set(2, 1.5);
  tex.shingle.repeat.set(1.6, 1.25);

  return {
    wood: standard(PALETTE.wood, { map: tex.wood }),
    woodDark: standard(PALETTE.woodDark, { map: tex.wood }),
    bark: standard(PALETTE.bark, { map: tex.wood, roughness: 0.95 }),
    birch: standard(PALETTE.birch, { map: tex.wood, roughness: 0.9 }),
    plaster: standard(PALETTE.wall, { map: tex.plaster, roughness: 0.95 }),
    trim: standard(PALETTE.trim, { roughness: 0.7 }),
    roof: standard(PALETTE.roof, { map: tex.shingle, roughness: 0.9 }),
    roofDark: standard(PALETTE.roofDark, { roughness: 0.9 }),
    stone: standard(PALETTE.stone, { map: tex.grain, roughness: 0.95 }),
    capBlue: standard(PALETTE.capBlue, { map: tex.wood, roughness: 0.7 }),
    metal: standard(PALETTE.metal, { roughness: 0.45, metalness: 0.6 }),
    brass: standard(PALETTE.brass, { roughness: 0.35, metalness: 0.8 }),
    glass: standard(PALETTE.glass, {
      roughness: 0.2,
      metalness: 0.25,
      emissive: new Color(PALETTE.amber),
      emissiveIntensity: 0,
    }),
    glassDark: standard(PALETTE.glass, { roughness: 0.2, metalness: 0.25 }),
    lantern: standard(PALETTE.amberHot, { emissive: new Color(PALETTE.amber), emissiveIntensity: 0.2, roughness: 0.5 }),
    cloth: standard(PALETTE.cloth, {
      alphaMap: tex.lattice,
      alphaTest: 0.5,
      side: DoubleSide,
      roughness: 0.95,
    }),
    foliage: standard('#ffffff', { vertexColors: true, roughness: 0.9 }),
    flower: standard('#ffffff', { roughness: 0.8 }),
    tuft: standard(PALETTE.grassLight, { roughness: 0.95 }),
    cloud: standard(PALETTE.cloud, { roughness: 1, emissive: new Color('#ffffff'), emissiveIntensity: 0.06 }),
    smoke: standard(PALETTE.smoke, { roughness: 1 }),
  };
}
