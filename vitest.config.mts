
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

    exclude: ['test/integration/**', 'node_modules/**'],
    env: { NODE_ENV: 'test' },
    coverage: {
      provider: 'v8',
      include: [
        'src/**/application/**/*.ts',
        'src/**/domain/**/*.ts',
      ],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
});
