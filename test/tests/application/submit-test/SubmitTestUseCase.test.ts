import { describe, it, expect, beforeEach } from 'vitest';
import { SubmitTestUseCase } from '../../../../src/tests/application/submit-test/SubmitTestUseCase';
import {
  TestConflictError,
  TestForbiddenError,
  TestValidationError,
} from '../../../../src/tests/domain/errors/TestErrors';
import type { Question } from '../../../../src/tests/domain/entities/Question';
import type { Test } from '../../../../src/tests/domain/entities/Test';
import { InMemoryTestRepository } from '../../helpers/in-memory-test-repository';

const TEST_ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const Q1_ID = '44444444-4444-4444-8444-444444444441';
const Q2_ID = '44444444-4444-4444-8444-444444444442';
const UNKNOWN_Q_ID = '44444444-4444-4444-8444-444444444499';

const now = new Date();

const makeTest = (): Test => ({
  id: TEST_ID,
  name: 'Backend Assessment',
  description: 'Core concepts',
  companyId: null,
  difficulty: 'MEDIUM',
  duration: 30,
  isActive: true,
  createdAt: now,
  updatedAt: now,
});

const makeQuestion = (
  id: string,
  points: number,
  correctAnswer: string[] = ['A'],
  order = 1
): Question => ({
  id,
  testId: TEST_ID,
  type: 'MCQ',
  text: `Question ${order}`,
  difficulty: 'EASY',
  points,
  timeLimit: null,
  order,
  correctAnswer,
  createdAt: now,
  updatedAt: now,
});

describe('SubmitTestUseCase (API-014)', () => {
  let repo: InMemoryTestRepository;
  let useCase: SubmitTestUseCase;

  beforeEach(() => {
    repo = new InMemoryTestRepository();
    repo.seedTest(makeTest(), [
      makeQuestion(Q1_ID, 10, ['A'], 1),
      makeQuestion(Q2_ID, 10, ['B'], 2),
    ]);
    repo.seedSession({
      id: SESSION_ID,
      testId: TEST_ID,
      userId: USER_ID,
      startedAt: now,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      isActive: true,
    });
    useCase = new SubmitTestUseCase(repo);
  });

  it('saves answers with isCorrect/points, stores breakdown as an object, and closes the session', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        { questionId: Q1_ID, selectedOption: 'A' },
        { questionId: Q2_ID, selectedOption: 'C' },
      ],
      USER_ID
    );

    expect(result.score).toBe(10);
    expect(result.maxScore).toBe(20);
    expect(result.percentage).toBe(50);
    expect(result.passed).toBe(false);
    expect(result.breakdown).toEqual({ correct: 1, incorrect: 1, total: 2 });

    const savedAnswers = await repo.getAnswersBySessionId(SESSION_ID);
    expect(savedAnswers).toHaveLength(2);
    expect(savedAnswers[0]).toMatchObject({
      questionId: Q1_ID,
      isCorrect: true,
      points: 10,
    });
    expect(savedAnswers[1]).toMatchObject({
      questionId: Q2_ID,
      isCorrect: false,
      points: 0,
    });

    const submission = await repo.getSubmissionBySessionId(SESSION_ID);
    expect(submission).not.toBeNull();
    expect(Array.isArray(submission?.breakdown)).toBe(false);
    expect(submission?.breakdown).toEqual({
      correct: 1,
      incorrect: 1,
      total: 2,
      details: [
        { questionId: Q1_ID, correct: true, points: 10, maxPoints: 10 },
        { questionId: Q2_ID, correct: false, points: 0, maxPoints: 10 },
      ],
    });

    const session = await repo.getSessionById(SESSION_ID);
    expect(session?.isActive).toBe(false);
  });

  it('throws TestConflictError (409) on a second submit even after the session is closed', async () => {
    await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [{ questionId: Q1_ID, selectedOption: 'A' }],
      USER_ID
    );

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [{ questionId: Q1_ID, selectedOption: 'A' }],
        USER_ID
      )
    ).rejects.toBeInstanceOf(TestConflictError);
  });

  it('rolls back answers, submission, and session state if saving fails in the middle', async () => {
    repo.failureHooks = { failOnAnswerIndex: 1 };

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          { questionId: Q1_ID, selectedOption: 'A' },
          { questionId: Q2_ID, selectedOption: 'B' },
        ],
        USER_ID
      )
    ).rejects.toThrow('Simulated DB failure');

    expect(await repo.getAnswersBySessionId(SESSION_ID)).toHaveLength(0);
    expect(await repo.getSubmissionBySessionId(SESSION_ID)).toBeNull();
    expect((await repo.getSessionById(SESSION_ID))?.isActive).toBe(true);
  });

  it('rejects duplicate questionId values with TestValidationError (400)', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          { questionId: Q1_ID, selectedOption: 'A' },
          { questionId: Q1_ID, selectedOption: 'B' },
        ],
        USER_ID
      )
    ).rejects.toBeInstanceOf(TestValidationError);

    expect(await repo.getAnswersBySessionId(SESSION_ID)).toHaveLength(0);
    expect(await repo.getSubmissionBySessionId(SESSION_ID)).toBeNull();
  });

  it('rejects unknown questionId values with TestValidationError (400)', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [{ questionId: UNKNOWN_Q_ID, selectedOption: 'A' }],
        USER_ID
      )
    ).rejects.toBeInstanceOf(TestValidationError);

    expect(await repo.getAnswersBySessionId(SESSION_ID)).toHaveLength(0);
    expect(await repo.getSubmissionBySessionId(SESSION_ID)).toBeNull();
  });

  it('avoids division by zero when maxScore is 0', async () => {
    repo.seedTest(makeTest(), [makeQuestion(Q1_ID, 0, ['A'], 1)]);

    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [{ questionId: Q1_ID, selectedOption: 'A' }],
      USER_ID
    );

    expect(Number.isNaN(result.percentage)).toBe(false);
    expect(result.percentage).toBe(0);
    expect(result.passed).toBe(false);
  });

  it('uses the configured passMark instead of a hard-coded threshold', async () => {
    const strictUseCase = new SubmitTestUseCase(repo, 0.5);

    const result = await strictUseCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        { questionId: Q1_ID, selectedOption: 'A' },
        { questionId: Q2_ID, selectedOption: 'WRONG' },
      ],
      USER_ID
    );

    expect(result.percentage).toBe(50);
    expect(result.passed).toBe(true);
  });

  it('throws TestForbiddenError when session belongs to another user', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [{ questionId: Q1_ID, selectedOption: 'A' }],
        'other-user'
      )
    ).rejects.toBeInstanceOf(TestForbiddenError);
  });
});
