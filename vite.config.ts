import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  cacheDir: 'node_modules/.vite-price-radar',
  optimizeDeps: {
    exclude: ['@lobehub/icons'],
  },
  server: {
    port: 5183,
    host: '127.0.0.1',
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
  },
});
