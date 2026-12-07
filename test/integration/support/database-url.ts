/** Integration tests truncate tables: only this disposable database is allowed. */
export function integrationDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value)
    throw new Error('DATABASE_URL is required for integration tests.');
  const url = new URL(value);
  if (
    !['localhost', '127.0.0.1', 'postgres'].includes(url.hostname) ||
    url.pathname !== '/leetcode_test'
  ) {
    throw new Error(
      'Integration tests require the disposable local leetcode_test database.'
    );
  }
  return value;
}
