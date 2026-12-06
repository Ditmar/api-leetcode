import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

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
    include: [
      'test/**/*.test.ts',
      'src/**/*.spec.ts',
      'src/**/*.test.ts',
      'worker/**/*.spec.ts',
    ],
    // Integration tests need PostgreSQL: `npm run test:integration` (API-024).
    exclude: ['test/integration/**', 'node_modules/**'],
    env: { NODE_ENV: 'test' },
    coverage: {
      provider: 'v8',
      include: ['src/auth/**/*.ts'],
    },
  },
});
