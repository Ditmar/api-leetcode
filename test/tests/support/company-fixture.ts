import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';

export function companyTestDb() {
  const raw = process.env.COMPANY_TEST_DATABASE_URL;
  if (!raw) throw new Error('COMPANY_TEST_DATABASE_URL is required');
  const url = new URL(raw);
  if (
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.pathname !== '/api_spa026_test'
  )
    throw new Error('Refusing non-isolated company test database');
  return new PrismaClient({ datasources: { db: { url: raw } } });
}

export async function createCompanyFixture(
  db: PrismaClient,
  programming = false
) {
  const userId = randomUUID();
  const testId = randomUUID();
  const singleId = randomUUID();
  const multipleId = randomUUID();
  const programId = randomUUID();
  const password = 'Local-fixture-only-984!';
  const email = `spa026-${userId}@example.test`;
  await db.user.create({
    data: {
      id: userId,
      name: 'SPA-026 local fixture',
      email,
      password: await bcrypt.hash(password, 4),
    },
  });
  await db.test.create({
    data: {
      id: testId,
      name: 'SPA-026 integration exam',
      description: 'Isolated local fixture. Not production data.',
      difficulty: 'EASY',
      duration: 10,
      questions: {
        create: [
          {
            id: singleId,
            type: 'MCQ',
            selectionMode: 'SINGLE',
            text: 'Choose Alpha',
            difficulty: 'EASY',
            points: 1,
            order: 1,
            options: [
              { id: 'A', text: 'Alpha' },
              { id: 'B', text: 'Beta' },
            ],
            correctAnswer: ['A'],
          },
          {
            id: multipleId,
            type: 'MCQ',
            selectionMode: 'MULTIPLE',
            text: 'Choose Alpha and Charlie',
            difficulty: 'EASY',
            points: 2,
            order: 2,
            options: [
              { id: 'A', text: 'Alpha' },
              { id: 'B', text: 'Beta' },
              { id: 'C', text: 'Charlie' },
            ],
            correctAnswer: ['A', 'C'],
          },
          ...(programming
            ? [
                {
                  id: programId,
                  type: 'PROGRAMMING',
                  text: 'Read an integer from stdin and print twice its value.',
                  difficulty: 'EASY',
                  points: 3,
                  order: 3,
                  timeLimit: 2,
                  programmingData: {
                    starterCode:
                      "const fs = require('fs');\nconst n = Number(fs.readFileSync(0, 'utf8'));\nconsole.log(n * 2);",
                    testCases: [
                      { input: '2', expectedOutput: '4', isExample: true },
                      { input: '5', expectedOutput: '10', isExample: false },
                    ],
                  },
                },
              ]
            : []),
        ],
      },
    },
  });
  return {
    userId,
    testId,
    singleId,
    multipleId,
    programId,
    email,
    password,
    cleanup: async () => {
      await db.test.deleteMany({ where: { id: testId } });
      await db.user.deleteMany({ where: { id: userId } });
    },
  };
}
