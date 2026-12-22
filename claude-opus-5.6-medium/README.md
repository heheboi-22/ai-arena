# Pocket World

A tiny floating island for your browser: a cottage, a windmill, a pond, and weather you control. Built with Three.js, TypeScript and Vite. Every model, texture and effect is generated in code; nothing is fetched from another server at runtime.

## Run it

Needs Node.js 22.12 or newer.

```sh
npm install
npm run dev        # development server, http://localhost:5173
npm run build      # type-check, then build into dist/
npm run preview    # serve the production build, http://localhost:4173
```

`npm run typecheck` runs the type check alone.

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Orbit | Drag | Arrow keys, with the scene focused |
| Zoom | Scroll / pinch | `+` and `-` |
| House lights | Tap the house, or use the switch | Space on the switch |
| Time, wind, weather | Panel | Arrow keys on each control |
| Reset | Panel button | Enter |

## How it fits together

```
src/
  core/         WorldState store, eased Climate, maths
  scene/        island, house, windmill, trees, pond, details
  environment/  daylight and sky, clouds, rain, smoke and fireflies
  interaction/  camera rig, house tap detection
  ui/           panel bindings and styles
  world.ts      renderer, frame loop, wiring
```

- `Store` holds what the user chose. `Climate` eases towards it each frame, and every effect reads only `Climate`, so controls can be changed mid-transition.
- `scene/terrain.ts` describes the island as functions. Geometry, placement and rain collision share them.
- Rain and splashes use fixed-size pools. Pond ripples are computed in the water shader.
- Resolution drops automatically on devices that cannot hold about 40 fps.

The interface font, Fredoka (SIL Open Font License), is bundled from npm.
