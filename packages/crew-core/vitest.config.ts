import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'crew-core',
    environment: 'node',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
  },
});
