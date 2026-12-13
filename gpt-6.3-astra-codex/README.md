# Pocket World · Pine Hollow

Use Node.js 22.12+ and npm. From this directory run

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5153 with WebGL 2 enabled. Drag to orbit, pinch or scroll to zoom and tap the cottage to toggle its lights.

`npm run typecheck` checks TypeScript. `npm run build` checks types and emits static files into `dist/`. Stop the dev server before running `npm run preview -- --port 5153` or starting the arena on that port.
