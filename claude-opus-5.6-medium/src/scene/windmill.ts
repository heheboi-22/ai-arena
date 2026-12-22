import { Color, ConeGeometry, CylinderGeometry, Group, SphereGeometry, TorusGeometry } from 'three';
import type { Climate } from '../core/climate';
import { seeded } from '../core/math';
import { PALETTE, type Materials } from './materials';
import { Sculpt, vary } from './sculpt';
import { colliders, groundHeight, WINDMILL } from './terrain';

const HUB_Y = 2.78;

export class Windmill {
  readonly group = new Group();
  private rotor = new Group();

  constructor(materials: Materials) {
    const y = groundHeight(WINDMILL.x, WINDMILL.z) - 0.05;
    this.group.position.set(WINDMILL.x, y, WINDMILL.z);
    this.group.rotation.y = WINDMILL.yaw;
    colliders.push({ x: WINDMILL.x, z: WINDMILL.z, radius: 0.72, top: y + 3.1 });

    const s = new Sculpt(), random = seeded(14);

    // Fieldstone footing.
    for (let row = 0; row < 3; row++) {
      const count = 14, r = 0.83 - row * 0.03;
      for (let i = 0; i < count; i++) {
        const a = ((i + (row % 2) * 0.5) / count) * Math.PI * 2;
        s.block([0.36, 0.19, 0.2], vary(random() > 0.3 ? PALETTE.stone : PALETTE.stoneDark, random, 0.06), {
          at: [Math.sin(a) * r, 0.08 + row * 0.18, Math.cos(a) * r], rotate: [0, a, 0],
        }, 0.045);
      }
    }
    // Tapered eight-sided plaster tower with timber battens.
    const cream = new Color(PALETTE.cream), shade = new Color(PALETTE.creamShade);
    s.add(new CylinderGeometry(0.5, 0.8, 2.2, 8, 1), (_x, py, _z, out) => { out.lerpColors(shade, cream, Math.min(1, py / 1.6)); }, {
      at: [0, 1.4, 0], rotate: [0, Math.PI / 8, 0],
    });
    const lean = Math.atan2(0.3, 2.2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const batten = new Sculpt().block([0.055, 2.2, 0.055], PALETTE.wood, { rotate: [-lean, 0, 0] }).geometry();
      s.add(batten, PALETTE.wood, { at: [Math.sin(a) * 0.65, 1.4, Math.cos(a) * 0.65], rotate: [0, a, 0] });
    }
    // Gallery.
    s.add(new CylinderGeometry(0.92, 0.84, 0.08, 16), PALETTE.woodLight, { at: [0, 1.32, 0] });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      s.box([0.035, 0.27, 0.035], PALETTE.wood, { at: [Math.sin(a) * 0.87, 1.48, Math.cos(a) * 0.87], rotate: [0, a, 0] });
    }
    s.add(new TorusGeometry(0.87, 0.022, 5, 24), PALETTE.woodLight, { at: [0, 1.62, 0], rotate: [Math.PI / 2, 0, 0] });

    // Door and windows sit just proud of the sloped wall.
    s.block([0.42, 0.72, 0.1], PALETTE.woodDark, { at: [0, 0.78, 0.76], rotate: [-lean, 0, 0] });
    s.block([0.32, 0.64, 0.1], PALETTE.teal, { at: [0, 0.75, 0.785], rotate: [-lean, 0, 0] });
    for (const [py, pz] of [[1.98, 0.6]] as const) {
      s.block([0.26, 0.32, 0.08], PALETTE.woodLight, { at: [0, py, pz], rotate: [-lean, 0, 0] });
      s.box([0.18, 0.24, 0.05], '#6f8f98', { at: [0, py, pz + 0.03], rotate: [-lean, 0, 0] });
      s.box([0.02, 0.24, 0.02], PALETTE.woodLight, { at: [0, py, pz + 0.06], rotate: [-lean, 0, 0] });
    }
    for (let i = 0; i < 3; i++) s.block([0.5, 0.09, 0.18], PALETTE.stone, { at: [0, 0.32 - i * 0.12, 0.98 + i * 0.14] }, 0.03);

    // Shingled cap.
    s.add(new CylinderGeometry(0.62, 0.62, 0.09, 12), PALETTE.woodDark, { at: [0, 2.5, 0] });
    [[0.66, 0.5, 0.3, 2.68], [0.54, 0.34, 0.28, 2.92], [0.38, 0.12, 0.26, 3.14]].forEach(([bottom, top, h, py], i) => {
      s.add(new CylinderGeometry(top, bottom, h, 12), i % 2 ? PALETTE.roofDark : PALETTE.roof, { at: [0, py, 0] });
    });
    s.add(new ConeGeometry(0.05, 0.3, 6), PALETTE.woodLight, { at: [0, 3.4, 0] });
    s.add(new SphereGeometry(0.05, 8, 6), PALETTE.flowerGold, { at: [0, 3.34, 0] });
    s.add(new CylinderGeometry(0.07, 0.09, 0.62, 8), PALETTE.woodDark, { at: [0, HUB_Y, 0.66], rotate: [Math.PI / 2, 0, 0] });

    this.group.add(s.mesh(materials.matte), this.rotor);
    this.rotor.position.set(0, HUB_Y, 1.02);
    this.rotor.rotation.z = 0.42;
    this.rotor.add(this.buildSails().mesh(materials.matte));
  }

  private buildSails(): Sculpt {
    const rotor = new Sculpt();
    const blade = () => {
      const b = new Sculpt();
      b.block([0.075, 1.72, 0.06], PALETTE.wood, { at: [0, 0.86, 0] });
      for (let i = 0; i < 8; i++) b.box([0.4, 0.028, 0.028], PALETTE.woodLight, { at: [0.17, 0.42 + i * 0.175, 0.012] });
      b.box([0.03, 1.27, 0.03], PALETTE.woodLight, { at: [0.36, 1.03, 0.012] });
      // Canvas: slightly inset so the lattice frames it.
      b.box([0.29, 1.2, 0.016], PALETTE.flowerWhite, { at: [0.195, 1.03, -0.012] });
      b.box([0.29, 0.2, 0.02], PALETTE.roof, { at: [0.195, 1.53, -0.012] });
      return b.geometry();
    };
    for (let i = 0; i < 4; i++) {
      const pitched = blade();
      const colors = pitched.getAttribute('color');
      pitched.rotateY(-0.2);
      // Sculpt repaints parts, so feed the original colours back in order.
      let v = 0;
      rotor.add(pitched, (_x, _y, _z, out) => { out.fromBufferAttribute(colors, v++); }, { rotate: [0, 0, (i * Math.PI) / 2] });
    }
    rotor.add(new CylinderGeometry(0.15, 0.17, 0.16, 10), PALETTE.woodDark, { rotate: [Math.PI / 2, 0, 0] });
    rotor.add(new SphereGeometry(0.1, 10, 8), PALETTE.flowerGold, { at: [0, 0, 0.09] });
    return rotor;
  }

  update(climate: Climate): void {
    this.rotor.rotation.z -= climate.wind * 3.1 * climate.motion * climate.dt;
  }
}
