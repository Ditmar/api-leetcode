import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { integrationDatabaseUrl } from './database-url';

/**
 * Applies the real migrations once before all files. A missing or broken migration
 * (like API-004) fails here, before any test runs.
 * Set SKIP_MIGRATE=true when the schema was applied another way.
 */
export default function setup(): void {
  const url = integrationDatabaseUrl();
  if (process.env.SKIP_MIGRATE === 'true') return;

  execFileSync(
    process.execPath,
    [
      createRequire(resolve(process.cwd(), 'package.json')).resolve(
        'prisma/build/index.js'
      ),
      'migrate',
      'deploy',
    ],
    {
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: url },
    }
  );
}
