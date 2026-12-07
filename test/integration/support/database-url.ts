/**
 * The integration tests empty every table, so they refuse to run against a database
 * that does not look like a test database.
 */
export function integrationDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is required for integration tests (npm run test:integration).'
    );
  }

  const name = new URL(url).pathname.replace(/^\//, '');
  if (!/test/i.test(name) && process.env.ALLOW_INTEGRATION_DB !== 'true') {
    throw new Error(
      `Refusing to run integration tests on database "${name}": its name must contain "test" ` +
        '(or set ALLOW_INTEGRATION_DB=true).'
    );
  }

  return url;
}
