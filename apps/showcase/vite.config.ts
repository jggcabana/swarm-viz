import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev server binds to localhost only (package.json "dev" passes --host 127.0.0.1).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 5173 },
  test: {
    name: 'showcase',
    environment: 'jsdom',
    include: ['src/**/*.spec.tsx'],
  },
});
