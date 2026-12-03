import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

export interface SeedTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  explanation: string | null;
  isExample: boolean;
  order: number;
}

export interface SeedStarterCode {
  id: string;
  language: string;
  code: string;
}

interface SeedProblem {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  tags: string[];
  constraints: string[];
  testCases: SeedTestCase[];
  starterCodes: SeedStarterCode[];
}

type SeedProblemData = Omit<
  SeedProblem,
  'id' | 'testCases' | 'starterCodes'
> & { isActive: boolean };

export interface SeedTransaction {
  problem: {
    upsert(args: {
      where: { id: string };
      update: SeedProblemData;
      create: SeedProblemData & { id: string };
    }): Promise<unknown>;
  };
  testCase: {
    deleteMany(args: { where: { problemId: string } }): Promise<unknown>;
    createMany(args: {
      data: (SeedTestCase & { problemId: string })[];
    }): Promise<unknown>;
  };
  starterCode: {
    deleteMany(args: { where: { problemId: string } }): Promise<unknown>;
    createMany(args: {
      data: (SeedStarterCode & { problemId: string })[];
    }): Promise<unknown>;
  };
}

export interface SeedPrisma {
  $transaction<T>(
    callback: (transaction: SeedTransaction) => Promise<T>
  ): Promise<T>;
}

export const E2E_PROBLEMS: SeedProblem[] = [
  {
    id: '00000000-0000-4000-8000-000000000501',
    slug: 'sum-two-integers',
    title: 'Sum Two Integers',
    description:
      'Read two integers from standard input and print their sum.\n\n' +
      '### Example\n\nInput: `2 3`  \nOutput: `5`',
    difficulty: 'EASY',
    tags: ['Math', 'Input/Output'],
    constraints: ['-1,000,000 <= a, b <= 1,000,000'],
    testCases: [
      {
        id: '00000000-0000-4000-8000-000000000601',
        input: '2 3',
        expectedOutput: '5',
        explanation: '2 + 3 = 5.',
        isExample: true,
        order: 1,
      },
      {
        id: '00000000-0000-4000-8000-000000000602',
        input: '-9 4',
        expectedOutput: '-5',
        explanation: null,
        isExample: false,
        order: 2,
      },
    ],
    starterCodes: [
      {
        id: '00000000-0000-4000-8000-000000000701',
        language: 'python',
        code: 'a, b = map(int, input().split())\nprint(a + b)\n',
      },
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000502',
    slug: 'maximum-of-three-integers',
    title: 'Maximum of Three Integers',
    description:
      'Read three integers from standard input and print the largest.\n\n' +
      '### Example\n\nInput: `3 1 4`  \nOutput: `4`',
    difficulty: 'EASY',
    tags: ['Math', 'Arrays'],
    constraints: ['-1,000,000 <= a, b, c <= 1,000,000'],
    testCases: [
      {
        id: '00000000-0000-4000-8000-000000000611',
        input: '3 1 4',
        expectedOutput: '4',
        explanation: '4 is the largest of the three values.',
        isExample: true,
        order: 1,
      },
      {
        id: '00000000-0000-4000-8000-000000000612',
        input: '-8 -3 -12',
        expectedOutput: '-3',
        explanation: null,
        isExample: false,
        order: 2,
      },
    ],
    starterCodes: [
      {
        id: '00000000-0000-4000-8000-000000000711',
        language: 'python',
        code: 'values = list(map(int, input().split()))\nprint(max(values))\n',
      },
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000503',
    slug: 'palindrome-check',
    title: 'Palindrome Check',
    description:
      'Read one word and print `true` if it reads the same forward and backward; otherwise print `false`.\n\n' +
      '### Example\n\nInput: `level`  \nOutput: `true`',
    difficulty: 'EASY',
    tags: ['Strings'],
    constraints: ['1 <= word length <= 1000'],
    testCases: [
      {
        id: '00000000-0000-4000-8000-000000000621',
        input: 'level',
        expectedOutput: 'true',
        explanation: 'The word reads the same in both directions.',
        isExample: true,
        order: 1,
      },
      {
        id: '00000000-0000-4000-8000-000000000622',
        input: 'copilot',
        expectedOutput: 'false',
        explanation: null,
        isExample: false,
        order: 2,
      },
    ],
    starterCodes: [
      {
        id: '00000000-0000-4000-8000-000000000721',
        language: 'python',
        code: 'word = input().strip()\nprint(str(word == word[::-1]).lower())\n',
      },
    ],
  },
];

export const seedProblems = async (prisma: SeedPrisma): Promise<void> => {
  for (const problem of E2E_PROBLEMS) {
    const { id, testCases, starterCodes, ...problemData } = problem;

    await prisma.$transaction(async transaction => {
      await transaction.problem.upsert({
        where: { id },
        update: { ...problemData, isActive: true },
        create: { id, ...problemData, isActive: true },
      });

      await transaction.testCase.deleteMany({ where: { problemId: id } });
      await transaction.starterCode.deleteMany({ where: { problemId: id } });

      await transaction.testCase.createMany({
        data: testCases.map(testCase => ({ ...testCase, problemId: id })),
      });
      await transaction.starterCode.createMany({
        data: starterCodes.map(starterCode => ({
          ...starterCode,
          problemId: id,
        })),
      });
    });
  }
};

const main = async (): Promise<void> => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Problem E2E fixtures cannot be seeded in production.');
  }

  const prisma = new PrismaClient();
  try {
    await seedProblems(prisma);
    console.log(`Seeded ${E2E_PROBLEMS.length} deterministic E2E problems.`);
  } finally {
    await prisma.$disconnect();
  }
};

if (require.main === module) {
  main().catch(error => {
    console.error('Failed to seed problem E2E fixtures:', error);
    process.exitCode = 1;
  });
}
