import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the production build works when served from a sub-path
  // (e.g. the arena router at /muse-ember-1.1-opencode/).
  base: './',
  server: { port: 5151, host: '127.0.0.1' },
  preview: { port: 5151, host: '127.0.0.1' },
});
