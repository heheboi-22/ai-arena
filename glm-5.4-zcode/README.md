# Pocket World (glm-5.4-zcode)

An interactive 3D diorama of a tiny floating island, built with Three.js and
TypeScript. Everything on screen is generated in code — geometry, materials,
water and sky shaders, even the smoke texture is a runtime canvas drawing. No
downloaded models, no image assets, no backend.

## Run it

Requires Node 20.19+ or 22.12+ (what Vite 8 asks for).

```bash
npm install        # three + vite + typescript
npm run dev        # dev server at http://localhost:5173
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build into dist/
npm run preview    # vite preview of dist/, at http://localhost:4173
```

The production build is a static site with relative paths (`base: './'`), so
`dist/` deploys anywhere, including behind a subpath. Port 5150 is this world's
slot in the arena port table (`../PORT_RULES.md`).

## The world

- A floating island with a grassy silhouette and a rocky cone hanging below it,
  surrounded by companion mini-rocks.
- A cream cottage with a terracotta gable roof, shutters, a chimney with
  drifting smoke, and windows that glow amber when the lights are on.
- A pond with reeds and lily pads at the water's edge.
- A windmill whose sails spin according to the shared wind strength, plus
  trees, stepping-stone paths, fences and flowers that sway with it.
- Drifting clouds, a full day/night cycle, and rain that fades in as wind-slanted
  streaks with darker clouds and soft ripples on the pond.

## Controls

- **Orbit / zoom**: drag to orbit, scroll or pinch to zoom (damped, with
  distance and angle limits; panning disabled so the island never leaves).
- **Time of day**: 24h slider with a readable clock. Sun path, light colour,
  sky gradient, fog and window glow all follow, eased rather than snapping.
- **Weather**: Clear / Rain, with the transition driven by one shared state.
- **Wind**: one slider drives windmill speed, tree sway, cloud drift and rain
  slant; at 0% every wind-driven motion stops while rain still falls.
- **House lights**: tap the cottage or flip the panel switch — both write the
  same state. Dragging the view with a press that starts on the cottage does
  not toggle them.
- **Reset**: flies the camera home and restores 16:00, clear weather, 30% wind,
  lights off.

Every control works from the keyboard too (arrow keys on the sliders and the
Clear/Rain pair, Space or Enter on the switch), with a visible focus ring.
With `prefers-reduced-motion` set, the camera snaps instead of flying and the
ambient motion (bobbing, smoke, clouds) drops to a fraction of its pace.

The panel docks to the bottom and collapses on small screens and short windows,
the island is framed to fit whatever room is left, and a readable message
replaces the scene if WebGL cannot start.

## Code layout

- `src/main.ts` — builds the scene once and runs the frame loop.
- `src/state.ts` — the single source of truth the scene eases towards.
- `src/world/` — island, house, windmill, pond, vegetation, props, clouds,
  smoke, palette, materials and runtime textures.
- `src/environment/` — sky, lighting, rain and wind.
- `src/interaction/` — orbit camera (which solves the framing from a set of
  landmarks) and the raycast picker for the cottage.
- `src/ui/` — the control panel, bound to the state.
- `src/util/math.ts` — noise, easing and other small helpers.

## Notes and limits

- Phones and narrow windows get a lighter scene: fewer raindrops and clouds
  and a smaller shadow map.
- On a phone held in landscape, opening the panel covers the whole screen;
  collapse it to see the island again.
- The small rock far below the island is allowed to leave the frame on short
  windows.
- Verified in headless Chrome with software rendering, at window sizes from
  360×640 to 1920×1080: framing, rotation, orbit and zoom limits, click versus
  drag, keyboard control, Reset, rain with and without wind, repeated weather
  changes without growth in GPU resources, the WebGL fallback and reduced
  motion. Frame rate on real phone GPUs and pinch gestures on real touch
  screens were not measured.
