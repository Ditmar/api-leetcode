import { Prisma, PrismaClient } from '@prisma/client';
import type { Json } from '../domain/types';

export const harnessFixtures: Array<{
  id: string;
  slug: string;
  title: string;
  functionName: string;
  unordered: boolean;
  js: string;
  py: string;
  cases: Array<{ id: string; input: Json[]; expected: Json; visible: boolean }>;
}> = [
  {
    id: '44000000-0000-4000-8000-000000000001',
    slug: 'api044-two-sum',
    title: 'Two Sum',
    functionName: 'twoSum',
    unordered: true,
    js: 'function twoSum(nums, target) {\n  // Return the two indices whose values sum to target.\n  return [];\n}',
    py: 'def twoSum(nums, target):\n    # Return the two indices whose values sum to target.\n    return []',
    cases: [
      {
        id: '44000000-0000-4000-8000-000000000101',
        input: [[2, 7, 11, 15], 9],
        expected: [0, 1],
        visible: true,
      },
      {
        id: '44000000-0000-4000-8000-000000000102',
        input: [[3, 2, 4], 6],
        expected: [1, 2],
        visible: false,
      },
    ],
  },
  {
    id: '44000000-0000-4000-8000-000000000002',
    slug: 'api044-reverse-array',
    title: 'Reverse Array',
    functionName: 'reverseArray',
    unordered: false,
    js: 'function reverseArray(values) {\n  // Return the values in reverse order.\n  return [];\n}',
    py: 'def reverseArray(values):\n    # Return the values in reverse order.\n    return []',
    cases: [
      {
        id: '44000000-0000-4000-8000-000000000201',
        input: [[1, 2, 3]],
        expected: [3, 2, 1],
        visible: true,
      },
      {
        id: '44000000-0000-4000-8000-000000000202',
        input: [[4, 4, -2]],
        expected: [-2, 4, 4],
        visible: false,
      },
    ],
  },
  {
    id: '44000000-0000-4000-8000-000000000003',
    slug: 'api044-palindrome',
    title: 'Palindrome',
    functionName: 'isPalindrome',
    unordered: false,
    js: 'function isPalindrome(text) {\n  // Return whether text reads the same forwards and backwards.\n  return false;\n}',
    py: 'def isPalindrome(text):\n    # Return whether text reads the same forwards and backwards.\n    return False',
    cases: [
      {
        id: '44000000-0000-4000-8000-000000000301',
        input: ['abba'],
        expected: true,
        visible: true,
      },
      {
        id: '44000000-0000-4000-8000-000000000302',
        input: ['abcd'],
        expected: false,
        visible: false,
      },
    ],
  },
];

/** Explicit seed: stable reserved fixture IDs, create-only, no user content reset. */
export async function seedHarnessProblems(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async tx => {
    for (const fixture of harnessFixtures) {
      const problem = await tx.problem.upsert({
        where: { id: fixture.id },
        update: {},
        create: {
          id: fixture.id,
          slug: fixture.slug,
          title: fixture.title,
          description: `Implement ${fixture.functionName} using the supplied function signature.`,
          difficulty: 'EASY',
          tags: {
            create: ['Array', 'Functions'].map(name => ({
              tag: { connectOrCreate: { where: { name }, create: { name } } },
            })),
          },
          constraints: ['Inputs and return values must be JSON-compatible.'],
          functionName: fixture.functionName,
          outputTolerance: 0,
          ignoreOrder: fixture.unordered,
        },
      });
      if (
        problem.slug !== fixture.slug ||
        problem.functionName !== fixture.functionName
      )
        throw new Error('Reserved fixture ID conflicts with existing content');
      for (const [language, code] of [
        ['javascript', fixture.js],
        ['python', fixture.py],
      ]) {
        await tx.starterCode.upsert({
          where: {
            problemId_language: { problemId: fixture.id, language: language! },
          },
          update: {},
          create: { problemId: fixture.id, language: language!, code: code! },
        });
      }
      for (const [order, test] of fixture.cases.entries()) {
        const stored = await tx.testCase.upsert({
          where: { id: test.id },
          update: {},
          create: {
            id: test.id,
            problemId: fixture.id,
            input: test.input,
            expectedOutput:
              test.expected === null ? Prisma.JsonNull : test.expected,
            isExample: test.visible,
            isHidden: !test.visible,
            order,
          },
        });
        if (stored.problemId !== fixture.id)
          throw new Error('Reserved case ID conflicts with existing content');
      }
    }
  });
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedHarnessProblems(prisma)
    .catch(() => {
      console.error(
        'Harness fixture seed failed; existing content was not reset.'
      );
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
