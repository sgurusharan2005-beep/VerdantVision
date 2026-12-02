import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: {
    port: 5173, // admin portal uses 5174
    strictPort: true,
    host: true,
    open: false,
    proxy: {
      '/v1': 'http://localhost:4000',
      '/files': 'http://localhost:4000',
      '/health': 'http://localhost:4000'
    }
  }
});
