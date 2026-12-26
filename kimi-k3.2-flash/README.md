# Pocket World — Kimi K3.2 Flash

A handcrafted, interactive 3D diorama of a tiny floating island built with Three.js, TypeScript, and Vite. Every mesh, texture, cloud, raindrop, and soundless detail is generated procedurally in code — no downloaded models, image textures, HDRIs, or external services.

## Requirements

- Node.js 20+ and npm

## Install

```bash
npm install
```

## Development server

```bash
npm run dev
```

By default Vite serves on `http://localhost:5173`. To use this world's arena port:

```bash
npm run dev -- --port 5158 --host
```

## Type check and production build

```bash
npm run typecheck
npm run build
```

`npm run build` runs `tsc --noEmit` followed by `vite build` and writes static files to `dist/`. Asset paths are relative (`base: './'`), so the build works both at a root URL and under `/kimi-k3.2-flash/` behind Caddy.

## Preview the production build

```bash
npm run preview
# or serve dist/ directly on the model's arena port:
npx serve -s -l 5158 dist
```

## Controls

- **Orbit / zoom:** drag with mouse or touch, scroll wheel or pinch to zoom. Panning is disabled so the island cannot be lost.
- **Time of day:** 24-hour slider (00:00–24:00) with live clock and phase label; sun path, shadows, sky gradient, stars, fog, and exposure all follow smoothly.
- **Weather:** Clear / Rain segmented buttons smoothly crossfade rain streaks, darker lower clouds, softened sunlight, mist, and pond ripples.
- **Wind:** one shared wind state drives the windmill sails, tree lean and sway, grass and flower bending, cloud drift, chimney smoke, and rain slant.
- **House lights:** click or tap the cottage in 3D (distinguished from an orbit drag), or use the **House lights** switch. Both stay synchronized.
- **Reset:** restores camera view, time 16:00, Clear weather, 30% wind, and house lights off.
- **Accessibility & motion:** keyboard-operable native controls with visible focus states, ARIA labels and switch states, collapsible mobile-friendly panel, and reduced-motion support via `prefers-reduced-motion`.
