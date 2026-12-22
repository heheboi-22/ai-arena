# Pocket World

A tiny floating island you can turn over in your hands: a cottage, a pond, a windmill
and a few trees, with a day cycle, rain, one shared wind and lights you can switch on.

Built with Three.js, TypeScript and Vite. Every model and texture is generated in code,
and nothing is fetched at runtime.

## Run it

Requires Node.js 20.19+ or 22.12+, and a browser with WebGL 2.

```bash
npm install          # install dependencies
npm run dev          # development server, prints a local URL (usually http://localhost:5173)
```

## Production build

```bash
npm run build        # type check, then build into dist/
npm run preview      # serve dist/ locally to check it
```

`npm run typecheck` runs the type check on its own. `dist/` is a static site that any
web server can host. Serve it over HTTP; opening `index.html` from disk won't load the
script.

## Controls

| Action | Mouse | Touch | Keyboard |
| --- | --- | --- | --- |
| Orbit | drag | drag | arrow keys (view focused) |
| Zoom | scroll | pinch | `+` / `-` (view focused) |
| House lights | click the house, or the switch | tap | `L` (view focused), or `Space` on the switch |

Time of day, weather, wind and **Reset** are in the panel, which can be collapsed.
Reset returns to the starting view, 16:00, clear, 30% wind, lights off.

## How it fits together

`src/state.ts` holds the only user-changeable state. Each frame, `src/app.ts` eases
towards it and hands every module the same `Frame` (wind, rain, night, lights), so
controls can be changed at any speed without competing animations.

```
src/
  main.ts            start-up and the no-WebGL message
  app.ts             renderer, loop, layout
  state.ts           the store and its defaults
  scene/             terrain maths, island, house, pond, windmill, trees, details
  environment/       daylight keyframes, sky and lights, clouds, rain, wind, ambience
  interaction/       orbit camera and framing, click-versus-drag picking
  ui/                panel bindings and styles
```

Object placement comes from `heightAt()` in `src/scene/terrain.ts`, so move things by
editing their coordinates and they stay on the ground.

## Performance and accessibility

- Static parts are vertex-coloured and merged (about 100 draw calls, 160k triangles).
- Rain, splashes, ripples, smoke and petals are fixed pools.
- Touch and low-core devices get a lower pixel ratio, smaller shadow map and fewer
  raindrops; the pixel ratio also steps down if frames are consistently slow.
- With `prefers-reduced-motion`, bobbing, smoke, petals and other decoration stop.
  Wind-driven motion you control still works.
