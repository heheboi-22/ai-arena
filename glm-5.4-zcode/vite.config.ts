import { defineConfig } from 'vite'

// Relative base so the built output works from a sub-path as well as a domain root.
export default defineConfig({
  base: './',
  server: { host: true },
  preview: { host: true },
  build: { target: 'es2022' },
})
