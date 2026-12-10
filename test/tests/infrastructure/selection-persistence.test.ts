import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { gradeSelection } from '../../../src/tests/domain/grade-selection';
import { TestPrismaRepository } from '../../../src/tests/infraestructure/repository/TestPrismaRepository';

const databaseUrl = process.env.API015_FIXTURE_DATABASE_URL;

describe.skipIf(!databaseUrl)(
  'API-015 migration on a local PostgreSQL fixture',
  () => {
    let prisma: PrismaClient;
    let repository: TestPrismaRepository;

    beforeAll(() => {
      const url = new URL(databaseUrl!);
      if (url.hostname !== '127.0.0.1' || url.pathname !== '/api015_fixture') {
        throw new Error('Expected the isolated API-015 fixture at 127.0.0.1');
      }

      prisma = new PrismaClient({ datasourceUrl: url.toString() });
      repository = new TestPrismaRepository(prisma);
    });

    afterAll(() => prisma?.$disconnect());

    it('preserves historical selections, programming answers and awarded points', async () => {
      const questions = await repository.getQuestionsByTestId('api015-test');
      expect(questions).toHaveLength(3);
      expect(
        Object.fromEntries(questions.map(q => [q.id, q.selectionMode]))
      ).toEqual({
        'api015-single': 'SINGLE',
        'api015-multiple': 'MULTIPLE',
        'api015-programming': null,
      });

      const answers = await prisma.answer.findMany({
        where: { sessionId: 'api015-historical' },
        orderBy: { id: 'asc' },
        select: {
          selectedOptions: true,
          code: true,
          language: true,
          isCorrect: true,
          points: true,
        },
      });
      expect(answers).toEqual([
        {
          selectedOptions: ['A'],
          code: null,
          language: null,
          isCorrect: true,
          points: 1,
        },
        {
          selectedOptions: [],
          code: 'return 1;',
          language: 'js',
          isCorrect: false,
          points: 0,
        },
        {
          selectedOptions: [' a '],
          code: null,
          language: null,
          isCorrect: true,
          points: 1,
        },
      ]);
      const submission = await prisma.submission.findUniqueOrThrow({
        where: { sessionId: 'api015-historical' },
      });
      expect(submission).toMatchObject({
        score: 2,
        maxScore: 3,
        breakdown: [{ correct: 2, incorrect: 1, total: 3 }],
      });
    });

    it('grades a migrated question with distinct Unicode and ASCII IDs', async () => {
      const questions = await repository.getQuestionsByTestId('api015-test');
      const question = questions.find(q => q.id === 'api015-multiple')!;
      expect(gradeSelection(question, ['a', 'C']).isCorrect).toBe(true);
      expect(gradeSelection(question, ['ß', 'SS']).isCorrect).toBe(false);
    });

    it('saves and reads a multiple-option answer through the Prisma adapter', async () => {
      const selection = {
        sessionId: 'api015-new',
        questionId: 'api015-multiple',
      };
      const key = {
        testId: 'api015-test',
        sessionId: selection.sessionId,
        userId: 'api015-user',
      };
      try {
        await repository.withWritableSession(key, async session => {
          await session.saveAnswers([
            { questionId: selection.questionId, selectedOptions: ['C', 'A'] },
          ]);
          expect(await session.getAnswers()).toEqual([
            expect.objectContaining({
              questionId: selection.questionId,
              selectedOptions: ['C', 'A'],
            }),
          ]);
        });
      } finally {
        await prisma.answer.deleteMany({ where: selection });
      }
    });
  }
);
