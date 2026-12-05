import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
    // Season-length simulations take 1–2 s alone and time out at the 5 s default when the machine is busy.
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
