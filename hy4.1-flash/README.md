# Pocket World (hy4.1-flash)

An interactive 3D diorama of a tiny floating island, built entirely in code with
Three.js, Vite and TypeScript. No downloaded models, image textures, HDRIs, or
runtime network requests — every mesh and texture is generated procedurally.

## Run it

```bash
npm ci
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173/`).

Production build and local preview:

```bash
npm run build
npm run preview
```

Typecheck only:

```bash
npm run typecheck
```

Requires Node.js 18+ and a browser with WebGL. If WebGL is unavailable, the page
shows a readable fallback message instead of a blank canvas.

## What's inside

- **Island**: an irregular radial grassy top with a recessed pond basin, a cut
  turf lip, a faceted rocky underside, hanging roots, protruding boulders and
  slowly bobbing floating stone fragments.
- **Cottage**: cream stucco and timber framing, shingled gable roof, porch with
  lantern, chimney with wind-drifted smoke, flower boxes, and emissive windows.
- **Windmill**: tapered stone tower with a four-sail lattice rotor.
- **Pond**: shoreline contour, sandy bank, pebbles, lily pads, reeds, a tiny
  jetty, animated water and pooled rain ripples.
- **Landscape**: three tree silhouettes with wind sway, stepping-stone paths,
  picket fence, bushes, instanced grass and wildflowers.
- **Atmosphere**: procedural gradient sky dome with sun/moon and stars,
  time-of-day light and fog palette, drifting clouds, 3D pooled rain that stops
  at the island surface, and fireflies at night.

## Controls

| Control | Effect |
| --- | --- |
| Drag / touch | Orbit the camera (damped, bounded) |
| Scroll / pinch | Zoom |
| Time of day (00:00–24:00) | Sun/moon direction, sky, light color, brightness, window glow |
| Clear / Rain | Smoothly fades in 3D rain, darker clouds, softened light and pond ripples |
| Wind (0–100%) | Shared state driving windmill, tree sway, cloud drift, smoke and rain slant |
| House lights | Toggle via the switch or by clicking/tapping the cottage (drag-safe) |
| Reset the world | Restores camera, 16:00, Clear, 30% wind, lights off |

On narrow screens the panel collapses to a bottom bar by default; tap the
chevron to expand it. `prefers-reduced-motion` reduces decorative motion while
keeping all controls functional.

## Code layout

```
src/
  main.ts            bootstrap, renderer, animation loop, resize, WebGL fallback
  state.ts           single application state store + defaults
  palette.ts         time-of-day keyframes and weather color grading
  environment.ts     smoothed render state + lights, fog, sky, FX dispatch
  interaction.ts     OrbitControls, click-vs-drag raycasting, camera reset
  ui.ts              DOM controls bound to the store
  styles.css         panel styling and responsive layout
  world/             island, house, windmill, pond, nature, clouds, textures
  fx/                sky shader, pooled rain, fireflies
  util/math.ts       deterministic RNG and math helpers
```
