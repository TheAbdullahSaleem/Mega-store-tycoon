import { defineConfig } from 'vite';

// The import map in index.html only exists so the raw source runs from any static server
// (VS Code Live Server). The production bundle resolves "three" itself, so drop it there.
const stripDevImportMap = {
  name: 'strip-dev-importmap',
  apply: 'build',
  transformIndexHtml(html) {
    return html
      .replace(/\s*<!--[^>]*Live Server[^>]*-->\s*/g, '\n')
      .replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
  },
};

// Relative base so the built game works from any folder / CDN path (required for CrazyGames uploads).
export default defineConfig({
  base: './',
  plugins: [stripDevImportMap],
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    sourcemap: false,
  },
  server: { host: true, port: 5173 },
});
