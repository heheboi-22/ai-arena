import { Color, MeshStandardMaterial } from 'three';
import type { Climate } from '../core/climate';
import { lerp } from '../core/math';

/** The hand-picked paint box for the whole miniature. */
export const PALETTE = {
  grass: '#8fb36a', grassLight: '#b0c97c', grassDark: '#6f9a5c',
  soil: '#8a6549', rock: '#a58f7c', rockLight: '#c4ae95', rockDark: '#7d6c66',
  sand: '#dcc598', path: '#cfb283', stone: '#b9b0a2', stoneDark: '#958d84',
  wood: '#9a6a45', woodLight: '#c09463', woodDark: '#6d4a35',
  cream: '#f3e5c8', creamShade: '#e3d0ab', roof: '#b9654a', roofDark: '#9a503d',
  teal: '#5d8d8c', pine: '#4f7f62', pineLight: '#7da674', leaf: '#86ab5c', leafLight: '#b4c873',
  autumn: '#d9a05b', autumnLight: '#edc27c', flowerPink: '#e79a93', flowerWhite: '#fbf3e2', flowerGold: '#efc15c',
} as const;

export class Materials {
  /** Faceted, painted surface used by nearly every built object. */
  readonly matte = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 });
  /** Smooth surface for the lawn. */
  readonly lawn = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  /** Small plants: bends with the shared wind in the vertex shader. */
  readonly flora = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });

  private bend = { value: 0 };
  private flutter = { value: 0 };
  private dry = new Color('#ffffff');
  private wet = new Color('#cdd3d2');

  constructor() {
    this.flora.onBeforeCompile = (shader) => {
      shader.uniforms.uBend = this.bend;
      shader.uniforms.uFlutter = this.flutter;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uBend;\nuniform float uFlutter;')
        .replace(
          '#include <project_vertex>',
          `vec4 rooted = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            rooted = instanceMatrix * rooted;
            float phase = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.1;
          #else
            float phase = 0.0;
          #endif
          float lift = position.y * position.y * 6.0;
          rooted.xz += vec2(0.95, 0.31) * lift * uBend * (0.6 + 0.5 * sin(uFlutter * 1.6 - phase));
          vec4 mvPosition = modelViewMatrix * rooted;
          gl_Position = projectionMatrix * mvPosition;`,
        );
    };
  }

  update(climate: Climate): void {
    this.bend.value = climate.wind;
    this.flutter.value = climate.gustPhase;
    // Rain leaves everything a touch darker and glossier.
    for (const material of [this.matte, this.lawn]) material.color.lerpColors(this.dry, this.wet, climate.rain);
    this.matte.roughness = lerp(0.88, 0.62, climate.rain);
    this.lawn.roughness = lerp(0.95, 0.78, climate.rain);
  }
}
