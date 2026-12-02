import { defineConfig } from 'vite';

// Relative base so the built game works from any folder / CDN path (required for CrazyGames uploads).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
  server: { host: true, port: 5173 },
});
