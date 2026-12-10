import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: {
    port: 5183,
    strictPort: true,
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
    },
  },
});
