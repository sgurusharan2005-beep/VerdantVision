import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => (id.includes('gsap') ? 'gsap' : id.includes('node_modules') ? 'vendor' : undefined),
      },
    },
  },
  server: {
    port: 5183,
    strictPort: true,
    host: true,
    open: false,
    proxy: {
      '/v1': {
        target: 'http://127.0.0.1:4001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:4001',
        changeOrigin: true,
      },
      '/files': {
        target: 'http://127.0.0.1:4001',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:4001',
        changeOrigin: true,
      },
    },
  },
});
