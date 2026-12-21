import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// `vite build` -> dist/ (served by Flask / Render / any static host)
// `vite build --mode artifact` -> dist-artifact/ (unminified, for the hosted live demo)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  resolve: { alias: { '@packs': fileURLToPath(new URL('./src/taskpacks', import.meta.url)) } },
  server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:5000' } },
  build: {
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    minify: mode !== 'artifact',
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
  },
  test: { include: ['test/**/*.test.ts'] },
}));
