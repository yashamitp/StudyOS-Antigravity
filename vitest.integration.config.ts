import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['apps/api/**/*.integration.test.ts'],
    environment: 'node',
    env: {
      STUDYOS_TEST_MODE: 'true',
      STUDYOS_SHOW_ALL_LOGIN_PROVIDERS: 'true',
    },
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
