import { PrismaClient } from '@prisma/client';
import { integrationDatabaseUrl } from './database-url';

/** Prisma client for the test database (migrations already applied by global setup). */
export function createTestPrisma(): PrismaClient {
  return new PrismaClient({ datasourceUrl: integrationDatabaseUrl() });
}
