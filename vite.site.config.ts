import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The migration builds independently of the legacy workspace application.
const project = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('./site', import.meta.url));
export default defineConfig({
  root,
  envDir: project,
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/v1': 'http://127.0.0.1:8080' },
    watch: {
      awaitWriteFinish:
        process.platform === 'win32' ? { stabilityThreshold: 120, pollInterval: 30 } : false,
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    proxy: { '/v1': 'http://127.0.0.1:8080' },
  },
  build: { outDir: fileURLToPath(new URL('./dist/site', import.meta.url)), emptyOutDir: true },
});
