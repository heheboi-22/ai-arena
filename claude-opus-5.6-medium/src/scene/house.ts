import {
  AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh,
  MeshStandardMaterial, PointLight, Shape, Sprite, SpriteMaterial, TorusGeometry,
} from 'three';
import type { Climate } from '../core/climate';
import { lerp, seeded } from '../core/math';
import { PALETTE, type Materials } from './materials';
import { lump, Sculpt, vary } from './sculpt';
import { groundHeight, HOUSE } from './terrain';

const W = HOUSE.halfWidth * 2, D = HOUSE.halfDepth * 2, H = HOUSE.wall, RISE = HOUSE.rise;
const PITCH = Math.atan2(RISE, D / 2);

const archShape = (width: number, height: number): Shape => {
  const r = width / 2;
  const shape = new Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, height - r);
  shape.absarc(0, height - r, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);
  return shape;
};

const extrude = (shape: Shape, depth: number, bevel = 0) =>
  new ExtrudeGeometry(shape, {
    depth, curveSegments: 10, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
  });

const glowTexture = (): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.8)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.25)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
};

export class House {
  /** Root of everything clickable. */
  readonly group = new Group();
  private body = new Group();
  private glass = new MeshStandardMaterial({ color: '#7f9ca3', roughness: 0.25, emissive: '#ffb14e', emissiveIntensity: 0 });
  private dayGlass = new Color('#6f8f98');
  private litGlass = new Color('#ffc772');
  private porchLight = new PointLight('#ffb668', 0, 6.5, 1.7);
  private sideLight = new PointLight('#ffb668', 0, 4.5, 1.7);
  private halos: SpriteMaterial;
  private wobble = 0;

  constructor(materials: Materials) {
    this.group.position.set(HOUSE.x, groundHeight(HOUSE.x, HOUSE.z), HOUSE.z);
    this.group.rotation.y = HOUSE.yaw;
    this.group.add(this.body);

    const s = new Sculpt();
    const panes = new Sculpt();
    this.buildShell(s);
    this.buildRoof(s);
    this.buildChimney(s);
    this.buildEntrance(s, panes);
    this.buildWindows(s, panes);
    this.buildSurroundings(s);
    const glassMesh = new Mesh(panes.geometry(), this.glass);
    this.body.add(s.mesh(materials.matte), glassMesh);

    this.halos = new SpriteMaterial({
      map: glowTexture(), color: '#ffab4a', blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
    });
    const halo = (x: number, y: number, z: number, size: number) => {
      const sprite = new Sprite(this.halos);
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(size);
      sprite.raycast = () => {};
      this.body.add(sprite);
    };
    halo(0.62, 0.85, D / 2 + 0.16, 1.25);
    halo(0.13, 1.0, D / 2 + 0.24, 0.7);
    halo(-W / 2 - 0.16, 0.85, 0, 1.2);

    this.porchLight.position.set(0.15, 1.0, D / 2 + 0.75);
    this.sideLight.position.set(-W / 2 - 0.8, 0.95, 0.1);
    this.body.add(this.porchLight, this.sideLight);
  }

  private buildShell(s: Sculpt): void {
    s.block([W + 0.16, 0.34, D + 0.16], PALETTE.stone, { at: [0, 0.02, 0] }, 0.05);

    const profile = new Shape();
    profile.moveTo(-D / 2, 0.1);
    profile.lineTo(D / 2, 0.1);
    profile.lineTo(D / 2, H);
    profile.lineTo(0, H + RISE);
    profile.lineTo(-D / 2, H);
    const cream = new Color(PALETTE.cream), shade = new Color(PALETTE.creamShade);
    s.add(extrude(profile, W).translate(0, 0, -W / 2), (_x, y, _z, out) => {
      out.lerpColors(shade, cream, Math.min(1, y / 0.9));
    }, { rotate: [0, Math.PI / 2, 0] });

    // Exposed timber frame.
    const post = 0.11;
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        s.block([post, H - 0.05, post], PALETTE.wood, { at: [x * (W / 2 - 0.02), H / 2 + 0.08, z * (D / 2 - 0.02)] });
      }
      s.block([0.07, 0.1, D], PALETTE.wood, { at: [x * (W / 2 + 0.01), H - 0.02, 0] });
      for (const z of [-1, 1]) {
        s.block([0.06, 0.5, 0.07], PALETTE.wood, {
          at: [x * (W / 2 + 0.01), H + 0.17, z * 0.45], rotate: [z * -0.62, 0, 0],
        });
      }
    }
    for (const z of [-1, 1]) s.block([W, 0.1, 0.07], PALETTE.wood, { at: [0, H - 0.05, z * (D / 2 + 0.01)] });
  }

  private buildRoof(s: Sculpt): void {
    const random = seeded(21);
    const span = W + 0.42;
    const slope = Math.hypot(D / 2, RISE) + HOUSE.overhang / Math.cos(PITCH);
    const rows = 8, columns = 12;
    const rowLength = slope / rows, tileWidth = span / columns;
    const cos = Math.cos(PITCH), sin = Math.sin(PITCH);

    for (const side of [-1, 1]) {
      // `d` runs down the slope from the ridge, `lift` is perpendicular to it.
      const onSlope = (d: number, lift: number, x: number): [number, number, number] =>
        [x, H + RISE - d * sin + lift * cos, side * (d * cos + lift * sin)];
      s.box([span - 0.04, 0.06, slope], PALETTE.woodDark, { at: onSlope(slope / 2, 0.02, 0), rotate: [side * PITCH, 0, 0] });
      for (let row = 0; row < rows; row++) {
        const offset = (row % 2) * 0.5;
        for (let col = 0; col <= columns; col++) {
          const left = Math.max(0, col - offset), right = Math.min(columns, col + 1 - offset);
          if (right - left < 0.1) continue;
          const width = (right - left) * tileWidth;
          s.box([width - 0.014, 0.05, rowLength * 1.18],
            vary(random() > 0.8 ? PALETTE.roofDark : PALETTE.roof, random, 0.045), {
              at: onSlope((row + 0.55) * rowLength + (random() - 0.5) * 0.02, 0.075, -span / 2 + ((left + right) / 2) * tileWidth),
              rotate: [side * (PITCH - 0.1), 0, 0],
            });
        }
      }
      for (const x of [-1, 1]) {
        s.block([0.07, 0.13, slope + 0.02], PALETTE.woodLight, {
          at: onSlope(slope / 2, 0.03, x * (span / 2 + 0.01)), rotate: [side * PITCH, 0, 0],
        });
      }
    }
    for (let i = 0; i < 9; i++) {
      s.block([span / 9 + 0.02, 0.1, 0.2], vary(PALETTE.roofDark, random), {
        at: [-span / 2 + (i + 0.5) * (span / 9), H + RISE + 0.12, 0], rotate: [0, 0, (i % 2 ? 1 : -1) * 0.03],
      }, 0.03);
    }
  }

  private buildChimney(s: Sculpt): void {
    const random = seeded(9);
    const x = 0.62, z = -0.36, bottom = H + 0.3, layers = 9;
    for (let i = 0; i < layers; i++) {
      s.block([0.36 + random() * 0.03, 0.135, 0.34 + random() * 0.03], vary(i % 3 ? PALETTE.stone : PALETTE.stoneDark, random), {
        at: [x, bottom + i * 0.13, z], rotate: [0, (random() - 0.5) * 0.08, 0],
      }, 0.03);
    }
    const top = bottom + layers * 0.13;
    s.block([0.46, 0.08, 0.44], PALETTE.stoneDark, { at: [x, top - 0.02, z] });
    s.add(new CylinderGeometry(0.085, 0.11, 0.2, 10), PALETTE.roof, { at: [x, top + 0.1, z] });
  }

  /** Top of the chimney in world coordinates, where smoke starts. */
  chimneyTop(): [number, number, number] {
    const x = 0.62, z = -0.36;
    const c = Math.cos(HOUSE.yaw), n = Math.sin(HOUSE.yaw);
    return [HOUSE.x + x * c + z * n, this.group.position.y + H + 0.3 + 9 * 0.13 + 0.22, HOUSE.z - x * n + z * c];
  }

  private buildEntrance(s: Sculpt, panes: Sculpt): void {
    const x = -0.22, z = D / 2;
    s.add(extrude(archShape(0.6, 1.02), 0.06), PALETTE.woodDark, { at: [x, 0.16, z] });
    s.add(extrude(archShape(0.47, 0.93), 0.05, 0.01), PALETTE.teal, { at: [x, 0.18, z + 0.03] });
    for (const dx of [-0.08, 0.08]) s.box([0.014, 0.6, 0.02], '#4a7473', { at: [x + dx, 0.48, z + 0.09] });
    panes.add(new CircleGeometry(0.075, 14), '#fff', { at: [x, 0.84, z + 0.098] });
    s.add(new TorusGeometry(0.08, 0.016, 5, 14), PALETTE.woodLight, { at: [x, 0.84, z + 0.095] });
    s.add(lump(0.026, 1, 0, 1), PALETTE.flowerGold, { at: [x + 0.16, 0.56, z + 0.12] });

    // Steps, and a small gabled porch hood on brackets.
    s.block([0.74, 0.12, 0.34], PALETTE.stoneDark, { at: [x, 0.1, z + 0.2] }, 0.03);
    s.block([0.86, 0.1, 0.3], PALETTE.stone, { at: [x, 0.02, z + 0.42] }, 0.03);
    for (const side of [-1, 1]) {
      s.block([0.5, 0.055, 0.42], PALETTE.roof, { at: [x + side * 0.2, 1.3, z + 0.19], rotate: [0, 0, -side * 0.62] });
      s.block([0.045, 0.34, 0.045], PALETTE.woodLight, { at: [x + side * 0.33, 1.05, z + 0.12], rotate: [0.75, 0, 0] });
    }
    s.block([0.07, 0.07, 0.45], PALETTE.woodDark, { at: [x, 1.46, z + 0.19] });

    // Wall lantern beside the door.
    s.box([0.03, 0.03, 0.12], PALETTE.woodDark, { at: [0.13, 1.12, z + 0.06] });
    s.add(new CylinderGeometry(0.02, 0.07, 0.06, 6), PALETTE.woodDark, { at: [0.13, 1.08, z + 0.12] });
    panes.add(new CylinderGeometry(0.045, 0.035, 0.1, 6), '#fff', { at: [0.13, 1.0, z + 0.12] });
    s.add(new CylinderGeometry(0.045, 0.045, 0.02, 6), PALETTE.woodDark, { at: [0.13, 0.945, z + 0.12] });
  }

  private buildWindows(s: Sculpt, panes: Sculpt): void {
    const random = seeded(77);
    /** `out` pushes away from the wall; `yaw` turns the window to face outward. */
    const window = (cx: number, cz: number, y: number, yaw: number, w: number, h: number, dressed: boolean) => {
      const c = Math.cos(yaw), n = Math.sin(yaw);
      const at = (u: number, v: number, out: number): [number, number, number] =>
        [cx + u * c + out * n, y + v, cz - u * n + out * c];
      const rotate: [number, number, number] = [0, yaw, 0];
      panes.add(new BoxGeometry(w, h, 0.03), '#fff', { at: at(0, 0, 0.012), rotate });
      for (const u of [-1, 1]) s.block([0.055, h + 0.1, 0.07], PALETTE.flowerWhite, { at: at(u * (w / 2 + 0.01), 0, 0.03), rotate });
      s.block([w + 0.1, 0.055, 0.07], PALETTE.flowerWhite, { at: at(0, h / 2 + 0.02, 0.03), rotate });
      s.box([0.025, h, 0.03], PALETTE.flowerWhite, { at: at(0, 0, 0.03), rotate });
      s.box([w, 0.025, 0.03], PALETTE.flowerWhite, { at: at(0, 0.03, 0.03), rotate });
      s.block([w + 0.16, 0.05, 0.13], PALETTE.woodLight, { at: at(0, -h / 2 - 0.03, 0.05), rotate });
      if (!dressed) return;
      for (const u of [-1, 1]) {
        s.block([0.15, h + 0.08, 0.035], PALETTE.teal, { at: at(u * (w / 2 + 0.115), 0, 0.03), rotate });
        for (let i = -2; i <= 2; i++) s.box([0.1, 0.018, 0.015], '#4a7473', { at: at(u * (w / 2 + 0.115), i * h * 0.18, 0.052), rotate });
      }
      s.block([w + 0.06, 0.1, 0.13], PALETTE.wood, { at: at(0, -h / 2 - 0.1, 0.09), rotate });
      for (let i = 0; i < 7; i++) {
        const u = ((i + 0.5) / 7 - 0.5) * w;
        s.add(lump(0.045, 1, 0.3, i), PALETTE.leaf, { at: at(u, -h / 2 - 0.035, 0.1), rotate });
        s.add(lump(0.03, 0, 0.1, i), random() > 0.5 ? PALETTE.flowerPink : PALETTE.flowerWhite, { at: at(u, -h / 2 + 0.012, 0.115), rotate });
      }
    };
    const quarter = Math.PI / 2;
    window(0.62, D / 2, 0.84, 0, 0.42, 0.5, true);
    window(-0.83, D / 2, 0.86, 0, 0.27, 0.42, false);
    window(-W / 2, 0, 0.84, -quarter, 0.46, 0.52, true);
    window(W / 2, 0, 0.84, quarter, 0.46, 0.52, true);
    window(0, -D / 2, 0.84, Math.PI, 0.5, 0.5, true);

    // Round attic windows in both gables.
    for (const side of [-1, 1]) {
      const rotate: [number, number, number] = [0, side * quarter, 0];
      const x = side * (W / 2 + 0.012);
      panes.add(new CircleGeometry(0.135, 18), '#fff', { at: [x, 1.74, 0], rotate });
      s.add(new TorusGeometry(0.145, 0.03, 6, 18), PALETTE.woodLight, { at: [x, 1.74, 0], rotate });
      s.box([0.02, 0.27, 0.02], PALETTE.woodLight, { at: [x, 1.74, 0] });
      s.box([0.02, 0.02, 0.27], PALETTE.woodLight, { at: [x, 1.74, 0] });
    }
  }

  private buildSurroundings(s: Sculpt): void {
    const random = seeded(3);
    // Firewood under the eaves.
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 5 - row; i++) {
        const at: [number, number, number] = [W / 2 + 0.3, 0.09 + row * 0.13, -0.42 + (i + row * 0.5) * 0.155];
        s.add(new CylinderGeometry(0.072, 0.072, 0.36, 7), vary(PALETTE.wood, random), { at, rotate: [0, 0, Math.PI / 2] });
        s.add(new CylinderGeometry(0.056, 0.056, 0.375, 7), PALETTE.woodLight, { at, rotate: [0, 0, Math.PI / 2] });
      }
    }
    // Clipped shrubs soften the corners where wall meets lawn.
    const shrubs: [number, number, number][] = [
      [0.42, D / 2 + 0.24, 0.17], [0.78, D / 2 + 0.26, 0.21], [1.1, D / 2 + 0.16, 0.16],
      [-0.98, D / 2 + 0.22, 0.2], [-W / 2 - 0.22, 0.62, 0.2], [-W / 2 - 0.24, -0.55, 0.24],
    ];
    shrubs.forEach(([x, z, r], i) => {
      const dark = new Color(PALETTE.pine), light = new Color(PALETTE.leaf);
      s.add(lump(r, 2, 0.25, i + 30), (_x, y, _z, out) => { out.lerpColors(dark, light, Math.min(1, y / (r * 1.6))); }, { at: [x, r * 0.62, z] });
    });
  }

  /** A little squash-and-stretch in answer to a tap. */
  nudge(): void {
    this.wobble = 1;
  }

  update(climate: Climate, night: number): void {
    const on = climate.lights;
    this.glass.color.lerpColors(this.dayGlass, this.litGlass, on);
    this.glass.emissiveIntensity = on * lerp(0.75, 1.5, night);
    this.porchLight.intensity = on * lerp(0.6, 9, night);
    this.sideLight.intensity = on * lerp(0.3, 4.5, night);
    this.halos.opacity = on * lerp(0.12, 0.5, night);

    this.wobble = Math.max(0, this.wobble - climate.dt * 1.9);
    const k = climate.reducedMotion ? 0 : Math.sin((1 - this.wobble) * 16) * this.wobble * this.wobble * 0.045;
    this.body.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6);
  }
}
