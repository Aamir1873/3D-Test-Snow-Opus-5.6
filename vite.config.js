import { defineConfig } from 'vite';
// Relative paths, so dist/ can be hosted from any folder.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
