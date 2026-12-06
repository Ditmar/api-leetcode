import { execFileSync } from 'node:child_process';
import { integrationDatabaseUrl } from './database-url';

/**
 * Applies the real migrations once before all files. A missing or broken migration
 * (like API-004) fails here, before any test runs.
 * Set SKIP_MIGRATE=true when the schema was applied another way.
 */
export default function setup(): void {
  const url = integrationDatabaseUrl();
  if (process.env.SKIP_MIGRATE === 'true') return;

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}
