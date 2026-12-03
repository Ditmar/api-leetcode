import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeEach } from 'vitest';
import { createApp } from '../../../src/app';
import { createContainer } from '../../../src/container';
import { createTestPrisma } from './prisma';

import type { PrismaClient } from '@prisma/client';
import type { Application } from 'express';

/**
 * One real app per test file, wired exactly like `src/index.ts` but with the test
 * database. Every test starts with empty tables.
 */
export function useIntegrationContext() {
  const prisma: PrismaClient = createTestPrisma();
  const app: Application = createApp({
    controllers: createContainer(prisma),
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  return {
    prisma,
    app,
    api: () => request(app),
  };
}

async function truncateAll(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename::text AS tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map(t => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`
  );
}
