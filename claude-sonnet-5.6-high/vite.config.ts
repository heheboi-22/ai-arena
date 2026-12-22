import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the built app also works from a sub-folder.
  base: './',
  build: {
    // Three.js on its own is larger than Vite's default 500 kB warning limit.
    chunkSizeWarningLimit: 900,
  },
});
