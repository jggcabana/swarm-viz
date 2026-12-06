import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev server binds to localhost only (package.json "dev" passes --host 127.0.0.1).
// base './': asset URLs are relative, so the same build serves from GitHub Pages' /swarm-viz/ path or a
// local static server. Routing is hash-based, so no SPA 404 fallback is needed.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 5173 },
  test: {
    name: 'showcase',
    environment: 'jsdom',
    include: ['src/**/*.spec.ts', 'src/**/*.spec.tsx'],
  },
});
