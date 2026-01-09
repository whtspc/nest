import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Use jsdom for browser API mocking (localStorage, fetch, etc.)
    environment: 'jsdom',

    // Global test utilities (describe, it, expect, vi)
    globals: true,

    // Test file patterns
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],

    // Setup file for global test utilities
    setupFiles: ['./tests/setup.ts'],

    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/main.ts'],
    },
  },
});
