import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs so the built diorama can be hosted from any sub-path.
  base: './',
  build: {
    // Three.js accounts for most of the bundle; one chunk keeps loading simple.
    chunkSizeWarningLimit: 900,
  },
});
