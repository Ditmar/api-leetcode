import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * API-024: integration tests. Real Express app + real PostgreSQL.
 *
 *   DATABASE_URL=postgresql://... npm run test:integration
 *
 * The database must be a throwaway one: every test file empties all tables.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@config': r('./src/config/config.ts'),
      '@logger': r('./src/logger/index.ts'),
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['test/integration/**/*.test.ts'],
    globalSetup: ['test/integration/support/global-setup.ts'],
    // One database for every file: run files one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      CODE_EXECUTION_QUEUE_ENABLED: 'true',
      LOG_LEVEL: 'silent',
      // Many requests come from the same IP; the rate limits are tested elsewhere.
      RATE_LIMIT_MAX: '100000',
      AUTH_RATE_LIMIT_MAX: '100000',
    },
  },
});
