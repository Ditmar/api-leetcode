import { describe, it, expect } from 'vitest';
import { Prisma, type PrismaClient } from '@prisma/client';
import { TestPrismaRepository } from '../../../src/tests/infraestructure/repository/TestPrismaRepository';
import { TestConflictError } from '../../../src/tests/domain/errors/TestErrors';
import type { SubmitTestAttemptData } from '../../../src/tests/domain/repositories/TestRepository';

interface FakeDbState {
  sessions: Map<string, { id: string; isActive: boolean }>;
  answers: Array<Record<string, unknown>>;
  submissions: Map<string, Record<string, unknown>>;
}

const createTransactionalFakePrisma = (
  initialState: FakeDbState,
  options: {
    failOnAnswerNumber?: number;
    failOnSubmission?: Error;
  } = {}
) => {
  let state: FakeDbState = {
    sessions: new Map(initialState.sessions),
    answers: [...initialState.answers],
    submissions: new Map(initialState.submissions),
  };

  let txCalls = 0;

  const prisma = {
    $transaction: async <T>(callback: (tx: unknown) => Promise<T>) => {
      txCalls++;
      const working: FakeDbState = {
        sessions: new Map(
          Array.from(state.sessions.entries()).map(([k, v]) => [k, { ...v }])
        ),
        answers: [...state.answers],
        submissions: new Map(state.submissions),
      };

      let answerInsertCount = 0;

      const tx = {
        submission: {
          findUnique: async ({ where }: { where: { sessionId: string } }) =>
            working.submissions.get(where.sessionId) ?? null,
          create: async ({ data }: { data: Record<string, unknown> }) => {
            if (options.failOnSubmission) {
              throw options.failOnSubmission;
            }
            const sessionId = String(data.sessionId);
            if (working.submissions.has(sessionId)) {
              throw new Prisma.PrismaClientKnownRequestError(
                'Unique constraint failed',
                { code: 'P2002', clientVersion: '6.19.0' }
              );
            }
            const created = {
              id: 'sub-1',
              submittedAt: new Date('2026-12-08T00:00:00Z'),
              ...data,
            };
            working.submissions.set(sessionId, created);
            return created;
          },
        },
        testSession: {
          updateMany: async ({
            where,
            data,
          }: {
            where: { id: string; isActive: boolean };
            data: { isActive: boolean };
          }) => {
            const session = working.sessions.get(where.id);
            if (!session || session.isActive !== where.isActive) {
              return { count: 0 };
            }
            session.isActive = data.isActive;
            return { count: 1 };
          },
        },
        answer: {
          create: async ({ data }: { data: Record<string, unknown> }) => {
            answerInsertCount++;
            if (options.failOnAnswerNumber === answerInsertCount) {
              throw new Error('DB write error on answer');
            }
            working.answers.push(data);
            return { id: `ans-${answerInsertCount}`, ...data };
          },
        },
      };

      const result = await callback(tx);
      state = working;
      return result;
    },
  } as unknown as PrismaClient;

  return {
    prisma,
    getState: () => state,
    getTxCalls: () => txCalls,
  };
};

const samplePayload: SubmitTestAttemptData = {
  answers: [
    {
      sessionId: 'sess-1',
      questionId: 'q-1',
      selectedOption: 'A',
      isCorrect: true,
      points: 10,
    },
    {
      sessionId: 'sess-1',
      questionId: 'q-2',
      selectedOption: 'B',
      isCorrect: false,
      points: 0,
    },
  ],
  submission: {
    testId: 'test-1',
    sessionId: 'sess-1',
    userId: 'user-1',
    score: 10,
    maxScore: 20,
    breakdown: {
      correct: 1,
      incorrect: 1,
      total: 2,
      details: [
        { questionId: 'q-1', correct: true, points: 10, maxPoints: 10 },
        { questionId: 'q-2', correct: false, points: 0, maxPoints: 10 },
      ],
    },
  },
};

describe('TestPrismaRepository.submitTestAttempt (API-014)', () => {
  it('saves answers with isCorrect/points, creates submission, and closes session inside $transaction', async () => {
    const fake = createTransactionalFakePrisma({
      sessions: new Map([['sess-1', { id: 'sess-1', isActive: true }]]),
      answers: [],
      submissions: new Map(),
    });
    const repo = new TestPrismaRepository(fake.prisma);

    const submission = await repo.submitTestAttempt(samplePayload);

    expect(fake.getTxCalls()).toBe(1);
    expect(submission.id).toBe('sub-1');
    expect(fake.getState().sessions.get('sess-1')?.isActive).toBe(false);
    expect(fake.getState().answers).toHaveLength(2);
    expect(fake.getState().answers[0]).toMatchObject({
      questionId: 'q-1',
      isCorrect: true,
      points: 10,
    });
    expect(fake.getState().answers[1]).toMatchObject({
      questionId: 'q-2',
      isCorrect: false,
      points: 0,
    });
    expect(fake.getState().submissions.size).toBe(1);
  });

  it('rolls back everything when saving the second answer fails mid-transaction', async () => {
    const fake = createTransactionalFakePrisma(
      {
        sessions: new Map([['sess-1', { id: 'sess-1', isActive: true }]]),
        answers: [],
        submissions: new Map(),
      },
      { failOnAnswerNumber: 2 }
    );
    const repo = new TestPrismaRepository(fake.prisma);

    await expect(repo.submitTestAttempt(samplePayload)).rejects.toThrow(
      'DB write error on answer'
    );

    expect(fake.getState().answers).toHaveLength(0);
    expect(fake.getState().submissions.size).toBe(0);
    expect(fake.getState().sessions.get('sess-1')?.isActive).toBe(true);
  });

  it('maps Prisma P2002 unique errors inside the transaction to TestConflictError (409)', async () => {
    const fake = createTransactionalFakePrisma(
      {
        sessions: new Map([['sess-1', { id: 'sess-1', isActive: true }]]),
        answers: [],
        submissions: new Map(),
      },
      {
        failOnSubmission: new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed on the fields: (`session_id`)',
          { code: 'P2002', clientVersion: '6.19.0' }
        ),
      }
    );
    const repo = new TestPrismaRepository(fake.prisma);

    await expect(repo.submitTestAttempt(samplePayload)).rejects.toBeInstanceOf(
      TestConflictError
    );

    expect(fake.getState().answers).toHaveLength(0);
    expect(fake.getState().submissions.size).toBe(0);
  });
});
