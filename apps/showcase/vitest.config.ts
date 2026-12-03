import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'showcase',
    environment: 'happy-dom',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
  },
});
