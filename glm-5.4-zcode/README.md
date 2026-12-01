# Pocket World (glm-5.4-zcode)

An interactive 3D diorama of a tiny floating island, built with Three.js and
TypeScript. Everything on screen is generated in code — geometry, materials,
water and sky shaders, even the smoke texture is a runtime canvas drawing. No
downloaded models, no image assets, no backend.

## Run it

Requires Node 18+.

```bash
npm install        # three + vite + typescript
npm run dev        # dev server at http://127.0.0.1:5173
npm run build      # typecheck (tsc --noEmit) + production build into dist/
npm run preview    # vite preview of dist/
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
  same state.
- **Reset**: flies the camera home and restores 16:00, clear weather, 30% wind,
  lights off.

The panel docks to the bottom and collapses on small screens, and a readable
message replaces the scene if WebGL cannot start.

## Code layout

- `src/world/` — island, house, windmill, pond, vegetation, props, clouds,
  smoke, palette, materials and runtime textures.
- `src/environment/` — sky, lighting, rain and wind.
- `src/interaction/` — orbit camera and the raycast picker for the cottage.
- `src/ui/` — the control panel; `src/state.ts` is the single source of truth
  the scene eases towards.
