import { describe, expect, it } from 'vitest';
import {
  E2E_PROBLEMS,
  seedProblems,
  type SeedPrisma,
  type SeedTestCase,
  type SeedStarterCode,
} from '../../prisma/seed-problems';

describe('problem E2E fixtures', () => {
  it('can be seeded repeatedly without duplicating test cases or starter code', async () => {
    const problems = new Map<string, { id: string; slug: string }>();
    let testCases: (SeedTestCase & { problemId: string })[] = [];
    let starterCodes: (SeedStarterCode & { problemId: string })[] = [];

    const prisma: SeedPrisma = {
      $transaction: async callback =>
        callback({
          problem: {
            upsert: async ({ where, update }) => {
              problems.set(where.id, { id: where.id, slug: update.slug });
            },
          },
          testCase: {
            deleteMany: async ({ where }) => {
              testCases = testCases.filter(
                testCase => testCase.problemId !== where.problemId
              );
            },
            createMany: async ({ data }) => {
              testCases.push(...data);
            },
          },
          starterCode: {
            deleteMany: async ({ where }) => {
              starterCodes = starterCodes.filter(
                starterCode => starterCode.problemId !== where.problemId
              );
            },
            createMany: async ({ data }) => {
              starterCodes.push(...data);
            },
          },
        }),
    };

    await seedProblems(prisma);
    await seedProblems(prisma);

    expect([...problems.values()]).toHaveLength(E2E_PROBLEMS.length);
    expect(testCases).toHaveLength(6);
    expect(starterCodes).toHaveLength(E2E_PROBLEMS.length);
    expect(testCases.filter(testCase => testCase.isExample)).toHaveLength(3);
    expect(testCases.filter(testCase => !testCase.isExample)).toHaveLength(3);
  });
});
