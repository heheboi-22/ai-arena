# Pocket World · v2

A second, from-scratch take on the same brief as the neighbouring `benchmark nadif`
project: an interactive 3D diorama of a tiny floating island — a timber-framed
cottage, a pond with a jetty, a windmill, trees, a fenced flower garden and a
sculpted rocky underside — all generated in code with Three.js. Change the time of
day, call in rain, turn up the wind, and switch the cottage lights on by tapping
the house.

Everything runs in the browser. No downloaded models, image textures, HDRs or remote
services; the only textures are two small radial gradients drawn on a canvas at
startup. This version was written independently (different module layout, different
terrain and object construction, its own palette keyframes) so the two can be
compared side by side.

## Requirements

- Node.js 20.19+ (or 22.12+)
- A browser with WebGL 2 (current Chrome, Edge, Firefox or Safari)

## Commands

```bash
npm install          # install dependencies
npm run dev          # start the dev server at http://localhost:5173
npm run typecheck    # TypeScript check only
npm run build        # type check + production build into dist/
npm run preview      # serve the production build at http://localhost:4173
```

`dist/` is a static site with relative asset paths, so it can be hosted from any folder.

## Using it

| Control | What it does |
| --- | --- |
| Drag / one finger | Orbit the island (angle and distance are limited, panning is off) |
| Scroll / pinch | Zoom |
| Click or tap the house | Toggle the house lights (a drag that starts on the house only orbits) |
| Time of day | 24-hour slider: sun and moon position, light colour, sky, stars, window glow |
| Weather | Clear or Rain: rain particles, darker clouds, softer sun, ripples on the pond |
| Wind | One shared wind value drives the windmill, tree sway, grass, clouds, chimney smoke and rain slant |
| House lights | Same state as clicking the house |
| Reset world | Opening camera view, 16:00, clear weather, 30% wind, lights off |

All controls work with the keyboard (Tab, arrow keys, Space). On screens narrower
than 640px the panel becomes a collapsible bottom sheet, and the camera re-frames
the island in whatever space the panel leaves free.

## How it is organised

```
src/
  main.ts                 bootstrap, render loop, adaptive resolution, WebGL fallback
  style.css               panel, controls, day/night theme, mobile sheet
  lib/
    mathx.ts              clamp/lerp/damp/smoothstep, seeded RNG, value noise + fbm
    store.ts              the single app state (time, weather, wind, lights) and its store
    profile.ts            rendering budget per device (pixel ratio, shadow map, particles)
    merge.ts              static mesh merging to keep draw calls low
  scene/                  scene construction
    layout.ts             where everything sits, shared wind direction, local-frame helpers
    terrain.ts            island top, grass lip, rocky underside, the one heightAt() function
    materials.ts          palette and shared materials
    textures.ts           the two canvas radial-gradient textures
    cottage.ts            timber-framed house, windows, lantern, chimney, roof-height query
    windmill.ts           tower, gallery, cap and a wind-driven rotor
    nature.ts             trees, wind-shader grass, fenced flower garden
    pond.ts               water surface, jetty, lily pads, isOnWater() query
    props.ts              rocks, stepping stones, firewood, barrel, floating islets
    clouds.ts             drifting puff clusters, storm variant
    world.ts              assembles everything and lists the pickable objects
  fx/                     environmental effects derived from the state
    atmosphere.ts         blends state into lights, sky, fog, water, clouds, rain, glow
    daylight.ts           time-of-day palette keyframes and sun/moon paths
    sky.ts                gradient dome shader + stars
    wind.ts               the one shared wind state (strength, gusts, phase)
    rain.ts               fixed pool of line-segment drops that land on terrain/roof/water
    ripples.ts            instanced ripple pool on the pond
    smoke.ts              chimney smoke puffs that bend with the wind
    fireflies.ts          night glints around the pond and garden
  controls/
    cameraRig.ts          OrbitControls, framing around the UI, animated reset
    housePicker.ts        click-vs-drag detection and raycast on the house
  ui/
    panel.ts              DOM controls bound to the store
```

The store is the only source of truth. The UI writes to it, and the scene reads it
every frame. Each visual quantity (shown time, rain amount, light level, wind
strength) eases toward the state with a time-based exponential approach, so
interrupting a transition simply redirects it. Frame deltas are clamped, so returning
from a background tab never causes a jump.

Rain is a fixed pool of line segments: drops land on the grass, roof or windmill cap,
fall past the island edge and fade out, or splash on the pond. Each splash reuses a
slot in an instanced ripple pool. When rain stops, drops finish their fall and are
parked rather than respawned. Static parts of each object are merged into one mesh
per material to keep draw calls low, and the grass sways in a vertex shader driven by
the shared wind uniforms.

## Accessibility and motion

- Visible labels, native range/radio/checkbox inputs, a `role="switch"` for the
  lights, and visible focus rings.
- `prefers-reduced-motion` turns off decorative motion (cloud bobbing, floating
  islets, smoke, firefly drift, grass idle) and softens wind sway. Transitions get
  shorter. The windmill and trees still respond to the wind control.
- If WebGL 2 is unavailable, or the graphics context is lost, a readable message
  replaces the scene.

## Differences from the first version

Same contract, independent implementation: a different module tree (`lib/scene/fx/
controls/ui`), its own island outline and height function, hand-tuned palette
keyframes of its own, a wind-shader grass field, instanced flower and ripple pools,
and a few extra props (stepping stones, firewood, barrel, floating islets). The two
projects are meant to be run and compared directly.