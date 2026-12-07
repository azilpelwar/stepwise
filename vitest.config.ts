import { defineConfig } from 'vitest/config';
import { testDatabaseUrl } from './test/helpers/test-db-url.js';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/setup.ts'],
    // One database: test files run one after another so their resets never collide.
    fileParallelism: false,
    env: {
      DATABASE_URL: testDatabaseUrl,
      LOG_LEVEL: 'silent',
      NODE_ENV: 'test',
    },
  },
});
