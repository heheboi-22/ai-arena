# Pocket World

An interactive 3D floating island diorama built with Three.js, Vite, and TypeScript. Every mesh, material, sky shader, and canvas texture is generated procedurally in the browser with no external assets, backend, or API keys.

## Features

- Orbit and zoom around the sculpted floating island using mouse or touch controls with damping, angle bounds, and distance limits (panning is disabled to keep the island framed).
- Adjust the 24-hour time slider to transition sun angle, sky gradient, lighting color, fog, clouds, moon/stars, and window glow smoothly across daylight, sunset, and night.
- Switch between Clear and Rain weather to smoothly introduce 3D wind-slanted rain streaks, overcast darkening, softened sunlight, and pooled ripples on the pond surface.
- Adjust Wind Strength to drive windmill blade speed, tree and reed sway, cloud drift, smoke direction, and rain angle from one shared wind vector.
- Click or tap the cottage (or use the House lights toggle in the panel) to toggle warm amber windows and porch light; orbit drags across the cottage do not trigger the toggle.
- Reset restores the initial camera angle, 16:00, Clear weather, 30% wind, and lights off.
- Respects `prefers-reduced-motion` and shows a readable message if WebGL is unavailable or context is lost.

## Commands

Install dependencies:

```bash
npm install
```

Start the local development server:

```bash
npm run dev
```

Typecheck and build the production bundle:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

Run typechecking only:

```bash
npm run typecheck
```
