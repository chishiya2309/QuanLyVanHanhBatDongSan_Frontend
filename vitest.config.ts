import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const core = ['services', 'hooks', 'schemas', 'utils', 'components']
  .map(group => `src/${group}/**/*.{ts,tsx}`);

export default defineConfig({
  plugins: [react()],
  test: {
    maxWorkers: 2,
    testTimeout: 15000,
    retry: process.env.CI || process.env.JENKINS_URL ? 1 : 0,
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: core,
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportOnFailure: true,
      thresholds: Object.fromEntries(core.map(pattern => [pattern, { lines: 70 }])),
    },
  },
});
