import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['three', 'react', 'react-dom'],
  },
  server: { port: 5180 },
  preview: { port: 4180 },
  build: {
    // The 3D chunk is mostly three.js itself and loads after the first paint.
    chunkSizeWarningLimit: 1200,
  },
});
