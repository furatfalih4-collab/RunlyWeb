import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // On Windows a formatter can truncate a module before the replacement is written.
    watch: {
      awaitWriteFinish:
        process.platform === 'win32' ? { stabilityThreshold: 120, pollInterval: 30 } : false,
    },
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  build: { outDir: 'dist/client' },
});
