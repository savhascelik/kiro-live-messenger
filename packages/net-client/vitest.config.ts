import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'net-client',
    environment: 'node',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
  },
});
