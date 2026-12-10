import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Standalone admin project — runs and deploys on its own, separate from the customer app.
export default defineConfig({
  plugins: [react()],
  base: './', // relative asset paths: the build works at any domain or sub-path
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: { manualChunks: id => (id.includes('recharts') || id.includes('d3-') ? 'charts' : id.includes('node_modules') ? 'vendor' : undefined) }
    }
  },
  server: {
    port: 5184,
    strictPort: true,
    strictPort: true,
    open: false,
    proxy: {
      '/v1': 'http://127.0.0.1:4001',
      '/files': 'http://127.0.0.1:4001',
      '/health': 'http://127.0.0.1:4001'
    }
  },
  preview: { port: 5184 }
});
