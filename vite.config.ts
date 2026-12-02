import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the static build works both at the domain root and under a
// GitHub Pages project path (https://<user>.github.io/<repo>/).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        // Three.js is only needed by the 3D panel; keeping it in its own chunk
        // lets the maps' code stay cached when the library changes.
        manualChunks: { three: ['three'] },
      },
    },
  },
});
