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
    rollupOptions: {
      output: {
        // 数据每周更新，代码很少变；拆开才能让框架 chunk 长期命中缓存
        manualChunks(id) {
          const path = id.replace(/\\/g, '/');
          if (path.includes('/src/data/pricing.json') || path.includes('/src/data/aa-leaderboard.json')) {
            return 'data';
          }
          if (!path.includes('/node_modules/')) return undefined;
          if (
            path.includes('/@material/web/') ||
            path.includes('/@lit/') ||
            path.includes('/lit/') ||
            path.includes('/lit-html/') ||
            path.includes('/lit-element/')
          ) {
            return 'md3';
          }
          if (path.includes('/@lobehub/icons/')) return 'icons';
          if (path.includes('/react/') || path.includes('/react-dom/') || path.includes('/scheduler/')) {
            return 'react';
          }
          return undefined;
        },
      },
    },
  },
});
