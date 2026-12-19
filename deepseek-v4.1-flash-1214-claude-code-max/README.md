# Pocket World

An interactive 3D diorama of a tiny floating island — a windmill, a cream-and-terracotta cottage, a small pond with a jetty, trees, clouds, and a whole day's worth of weather. Built with Three.js, Vite, and TypeScript; every mesh, material, and texture is generated in code at runtime.

## Run it

Requires **Node.js 20.19+ or 22.12+** (developed on Node 24) and a current browser with **WebGL 2**.

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (http://localhost:5173)
npm run dev

# 3. Type-check and create a production build in dist/
npm run build

# 4. Preview the production build locally
npm run preview

# Optional: type-check only
npm run typecheck
```

The production build in `dist/` is fully static and uses relative asset paths, so it can be served from any folder or sub-path. There is no backend, no API key, and no runtime network request beyond the app's own files.

## Controls

| Control | What it does |
| --- | --- |
| **Drag** (mouse or one-finger touch) | Orbit the camera around the island. Panning is disabled and polar angle / zoom are clamped, so the island can't be lost. |
| **Scroll wheel / pinch** | Zoom in and out with smooth damping. |
| **Click / tap the cottage** | Toggles the house lights. A short, still press counts as a click; dragging that starts on the house orbits instead. Desktop users also get a hover tooltip and pointer cursor. |
| **Time of day slider** | Full 24-hour day (`00:00`–`24:00`, 15-minute steps). Drives the sun & moon, light colours, sky gradient, stars, exposure, fog, water palette, and how strongly the windows read. |
| **Weather: Clear / Rain** | Smoothly blends into and out of an overcast, rainy state: pooled 3D rain streaks, darker clouds and sky, softened sunlight, pond ripples, and hidden butterflies / fireflies. |
| **Wind slider** | One shared wind value drives windmill speed, tree sway, cloud drift, smoke drift, rain slant, and pond chop. At `0%` wind-driven motion stops, but rain still falls straight down. |
| **House lights switch** | The same state as clicking the cottage; windows, porch lantern, and a warm point light come on. |
| **Reset world** | Returns time to `16:00`, weather to Clear, wind to `30%`, house lights to Off, and smoothly flies the camera back to its opening three-quarter view. |
| **Chevron button** | Collapses / expands the control panel. On short landscape windows the panel starts collapsed so the island stays in view. |

Everything is keyboard-operable: sliders use native arrow-key behaviour, the weather buttons and switches use standard button semantics, and all controls show a visible focus ring. The cottage lights are also announced through a screen-reader status region.

### URL-free debugging handle

For automated inspection, the app exposes `window.pocketWorld` (`store`, `world`, `rig`, `panel`, `renderer`, `getState()`, `setState(patch)`, `reset()`). This is optional and not required for normal use.

## What's in the scene

- **Floating island** — irregular lobed coastline, painted heightfield top with a flattened cottage plot, a windmill knoll and a carved pond bowl; a chiselled, faceted rock underside with a soil cliff, mossy shelf, stratified stone colours, embedded boulders, hanging rock spires, dangling roots, and drifting satellite rocks.
- **Cottage** — cream plaster walls with stucco grain, half-timber corner posts and plates, a terracotta shingled gable roof (procedural canvas tiles), ridge roll, barge boards, masonry plinth and chimney with pot, arched teal door with porthole, shingled porch canopy, three windows (two shuttered + round attic window) with mullions, a flower box, and a porch lantern.
- **Windmill** — tapering plaster tower on a masonry footing, timber bands, a railed gallery, door and round window, onion-ish cap, weathervane aligned with the wind, and a lattice four-sail rotor that spins with the shared wind.
- **Pond & jetty** — waterline-shaped animated water shader (depth gradient, fresnel, sun/moon glints, wind-driven waves), lilies with a small water lily, cattails/reeds, and a small weathered-plank dock built from individually placed boards and posts.
- **Trees & planting** — seven hand-varied trees (oaks, pines, a marked birch, and a golden maple) made from merged, noise-deformed flat-shaded foliage with baked vertex colours; bushes, instanced grass tufts, seven flower patches with instanced stems and blossoms, and mossy boulders.
- **Human touches** — a winding stepping-stone path with a branch to the jetty, a six-post rustic fence, chimney smoke wisps, three butterflies on clear days, and fourteen fireflies on clear nights.
- **Sky & weather** — a gradient sky dome with a painted sun, crescent moon, halos and a "sea of clouds" horizon, a pooled instanced-quad rain system, pooled expanding pond ripples, and chunky clouds that drift and wrap around the island.

## How it is put together

```
index.html                 Markup, inline SVG icon sprite, accessible control panel
src/
  main.ts                  Bootstrap, WebGL/fallback handling, layout offsets, render loop
  state.ts                 AppState, defaults, Store (single source of truth), time formatting
  environment.ts           Art-directed keyframes, sun/moon paths, rain overlay, EnvSample
  style.css                Panel, sliders, switches, tooltip, responsive & reduced-motion rules
  scene/
    terrain.ts             Layout constants + analytic terrainHeight() shared by everything
    world.ts               Owns the scene; smooths state and updates every subsystem
    island.ts              Painted ground mesh + faceted underside + roots
    house.ts               Parametric cottage builder and light update
    windmill.ts            Tower, gallery, cap, weathervane, rotor
    trees.ts               Deformed-blob foliage trees + shared-wind sway
    pond.ts                Water shader, lilies, reeds, jetty
    groundDetails.ts       Path, fence, rocks, spires, bushes, grass, flowers
    rocks.ts               Flat-shaded vertex-coloured boulder geometry
    sky.ts                 Sky dome shader + shader-free point starfield
    clouds.ts              Cloud geometry, drift/wrap, colour adaptation
    ambient.ts             Smoke, fireflies, butterflies, floating rocks
  effects/
    rain.ts                CPU-simulated pooled rain streaks (InstancedBufferGeometry shader)
    ripples.ts             Fixed pool of expanding pond rings
  interaction/
    camera.ts              OrbitControls wrapper: framing, limits, reset tween, view offset
    picking.ts             Raycast click/tap detection with hover hint and drag rejection
  ui/
    panel.ts               DOM binding for the control panel
  utils/
    math.ts, textures.ts   Deterministic RNG, damping, easing, procedural canvas textures
```

### Design notes

- **One coherent state.** `Store` holds `{ hour, weather, wind, houseLights }`. The panel, 3D picking, reset button, and debug handle all write to the same store. `World` derives visual drivers from it through frame-rate-independent exponential damping (`envHour`, `rainAmount`, `windSmooth`, `lightLevel`), so transitions are smooth, always chase the latest target, and can't leave half-finished competing animations.
- **Time-based animation with clamped deltas.** The render loop clamps `dt` to 50 ms, so a background tab returning to the foreground doesn't cause jumps or make the windmill spin wildly.
- **Shared wind.** Windmill angular speed, tree sway amplitude/frequency, cloud drift, smoke travel, water chop, and rain horizontal velocity all read the same smoothed wind value. At zero wind the rotation and drift rates become exactly zero while rain keeps falling vertically.
- **Rain belongs to the world.** Each drop is simulated on the CPU, checks the actual island height function / pond surface, splashes into a pond ripple when it lands on water, and recycles above the clouds or below the island's keel — it never keeps falling through the island. Drops, ripples, smoke sprites, and fireflies all reuse fixed pools allocated at start-up.
- **Art-directed lighting.** The shadow-casting sun has its own path tuned for readable shadows from the opening view, while a separate painted-sun direction keeps the low sunset glow in frame behind the island. A subtle sky-bounce light from below keeps the floating rock legible.
- **No loaded assets.** Roof tiles, masonry, stucco grain, and soft-circle sprites are drawn on `<canvas>`; geometry is built from primitives, lathes, extrusions, and deformed polyhedra. Three.js is the only runtime dependency.
- **Responsive composition.** The camera fits the whole island for the current aspect ratio and uses an off-axis projection offset so the island is centred in the area the panel leaves free — to the right of the side card on desktop, above the bottom sheet on phones. Resizing rescales the orbit radius instead of stretching the scene. Short landscape windows auto-collapse the panel.
- **Reduced motion & lower-power devices.** `prefers-reduced-motion` shortens CSS transitions, removes decorative spins, and tones down ambient bobbing/smoke/firefly motion while keeping functional controls (windmill, wind, weather) responsive. Coarse-pointer / low-core devices get a lower pixel-ratio cap, a 1024 px shadow map, and 300 rain drops instead of 520.
- **Failure handling.** If WebGL 2 can't start, a readable card appears instead of a blank canvas; WebGL context loss also surfaces a recoverable message.

## Verification

The following checks were actually run during development:

- `npm run typecheck` (`tsc --noEmit`) — passes.
- `npm run build` (`tsc --noEmit && vite build`) — passes; production output is `dist/`.
- **Automated headless Chrome run (Puppeteer driving both the dev server and the production preview build, 59 assertions, all passing)** covering:
  - initial store / UI defaults, ARIA value texts and keyboard control of sliders & switch;
  - mouse orbit, wheel zoom, pan lock, zoom-distance and polar-angle clamps;
  - noon / sunset / night palette, light and star differences, plus smooth, non-jumping time transitions;
  - rain fade-in/out, softened sunlight, cloud/sky darkening, drop + ripple counts, repeated rapid toggling back to a clean zero-particle state;
  - wind at 0% (rotor, trees, clouds stop; rain falls straight) vs 100% (rotor ≈3.1 rad/s, cloud drift, tree sway range, downwind rain slant);
  - lights via the UI switch, via real 3D clicks on the cottage, via keyboard, and confirming a drag that starts on the cottage orbits without toggling;
  - reset restoring store, every UI control, camera pose, and smoothed world;
  - panel collapse/expand and camera recentring;
  - 390×844 phone layout (bottom sheet, touch taps, touch orbit, two-finger pinch zoom, no horizontal overflow) and 844×390 landscape auto-collapse;
  - `prefers-reduced-motion`, WebGL-unavailable fallback, zero console errors/warnings, and runtime requests staying on the app origin (document + one script + one stylesheet in the production build).
- **Screenshots inspected** for the default view, midday, sunset, clear night, rainy day, rainy night with lights on, mobile portrait with rain + lights, mobile landscape, and the WebGL fallback. Several visual issues found this way (banding sky, mis-indexed underside, washed-out water, clipped landscape framing, non-collapsing panel) were fixed.
- Frame statistics at 1280×800 in the test run: roughly 630 draw calls including the shadow pass, ~63k triangles, 11 textures.

## Known limitations

- WebGL 2 is required (Three.js r187 does not fall back to WebGL 1).
- Rain is a lightweight visual approximation (pooled streaks, no collisions with roofs or tree canopies) and pond ripples are expanding ring meshes rather than a fluid simulation.
- Frame-rate smoothing means low-FPS devices take proportionally longer in wall-clock time to complete transitions, because large frame deltas are clamped deliberately.
- Performance was verified in headless Chrome with software WebGL (correctness and budgets), not benchmarked across physical mobile GPUs; the low-power tier exists specifically to keep phones comfortable.
- There is no audio, persistence, or multiplayer — the experience is intentionally a single self-contained toy.
