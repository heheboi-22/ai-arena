# Pocket World

A tiny floating-island diorama in the browser — a handmade miniature with a
cottage, windmill, pond, trees, drifting clouds and neighbouring islets.
Built with Three.js, Vite and TypeScript. Everything (geometry, textures,
effects) is generated in code: no downloaded models, no external assets,
no backend, no API keys.

## Run it

Requires Node 18+.

    npm install
    npm run dev        # development server on http://127.0.0.1:5151

## Build & preview

    npm run build      # type-check (tsc --noEmit) + production build into dist/
    npm run preview    # serve the production build on http://127.0.0.1:5151

Port 5151 follows the arena convention (5100 + slot). The Vite config uses a
relative base, so the built site also works when served from a sub-path such
as /muse-ember-1.1-opencode/.

## What to try

- **Time of day** — drag the 24-hour slider: dawn, midday, golden hour and
  night (with moonlight, stars and fireflies) all come from one palette
  system; the island stays readable after dark.
- **Weather** — switch to Rain: streaks fall in 3D and recycle at the grass
  and pond, clouds darken, sunlight softens and ripples spread on the water.
- **Wind** — one shared wind value drives the windmill speed, tree sway,
  cloud drift, rain slant and chimney smoke.
- **House lights** — click the cottage (a drag won't trigger it) or use the
  switch; windows and lanterns glow, brighter at night.
- **Reset world** — restores the opening camera, 16:00, clear skies, 30%
  wind and lights off, in both the scene and the panel.

Deep-link a moment with query params, e.g.
?t=21.5&weather=rain&wind=70&lights=1 — handy for screenshots.

## Layout

- src/main.ts — renderer, camera, frame loop, shared-state smoothing
- src/state.ts — AppState, defaults, wind vector, time formatting
- src/world.ts — island body, pond, paths, props, clouds, mini-islets
- src/builders.ts — cottage, windmill, tree builders
- src/assets.ts — shared geometries, materials, procedural textures wiring
- src/textures.ts — Canvas-generated textures (grass, wood, roof, stone…)
- src/environment.ts — sky shader, sun/moon, 24h palette keyframes, stars
- src/effects.ts — pooled rain, ripples, smoke, fireflies, butterflies
- src/ui.ts / src/style.css — accessible control panel and layout

## Notes

- Reduced-motion preferences calm the island bob, tree sway and butterflies
  while keeping the functional wind effects readable.
- Rain and ripple objects are pooled/reused; pixel ratio and rain count
  scale down on small screens.
