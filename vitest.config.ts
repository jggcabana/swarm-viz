import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'apps/showcase',
      {
        test: {
          name: 'core',
          root: 'packages/core',
          environment: 'jsdom',
          include: ['src/**/*.spec.ts'],
        },
      },
      {
        test: {
          name: 'elements',
          root: 'packages/elements',
          environment: 'jsdom',
          include: ['src/**/*.spec.ts'],
        },
      },
      {
        test: {
          name: 'react',
          root: 'packages/react',
          environment: 'jsdom',
          include: ['src/**/*.spec.ts'],
        },
      },
      {
        test: {
          name: 'relay',
          root: 'packages/relay',
          environment: 'node',
          include: ['src/**/*.spec.ts'],
        },
      },
      {
        test: {
          name: 'scripts',
          root: 'scripts',
          environment: 'node',
          include: ['**/*.spec.ts'],
        },
      },
    ],
  },
});
