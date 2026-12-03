
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { SubmitTestUseCase } from '../../../../src/tests/application/submit-test/SubmitTestUseCase';

import { InMemoryTestRepository } from '../../helpers/in-memory-test.repository';

import {
  createTest,
  createSession,
  createQuestion,
  TEST_ID,
  USER_ID,
  SESSION_ID,
  FIXED_DATE,
} from '../../helpers/test-fixtures';

describe('SubmitTestUseCase', () => {
  let repository: InMemoryTestRepository;
  let useCase: SubmitTestUseCase;

  const correctAnswers = [
    {
      questionId: 'question-1',
      selectedOption: 'B',
    },
    {
      questionId: 'question-2',
      selectedOption: 'A',
    },
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_DATE);

    repository = new InMemoryTestRepository();
    useCase = new SubmitTestUseCase(repository);

    repository.tests.push(createTest());
    repository.sessions.push(createSession());

    repository.questions.push(
      createQuestion(),
      createQuestion({
        id: 'question-2',
        points: 3,
        order: 2,
        correctAnswer: ['A'],
      })
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects a session that does not exist', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        'unknown-session',
        correctAnswers,
        USER_ID
      )
    ).rejects.toThrow('Session not found');

    expect(repository.submissions).toHaveLength(0);
  });

  it('rejects a session owned by another user', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        correctAnswers,
        'another-user'
      )
    ).rejects.toThrow(
      'Unauthorized: Session does not belong to this user'
    );

    expect(repository.submissions).toHaveLength(0);
  });

  it('rejects an expired session', async () => {
    repository.sessions = [
      createSession({
        expiresAt: new Date(
          FIXED_DATE.getTime() - 1000
        ),
      }),
    ];

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        correctAnswers,
        USER_ID
      )
    ).rejects.toThrow('Session has expired');

    expect(repository.submissions).toHaveLength(0);
  });

  it('rejects an inactive session', async () => {
    repository.sessions = [
      createSession({ isActive: false }),
    ];

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        correctAnswers,
        USER_ID
      )
    ).rejects.toThrow('Session is not active');

    expect(repository.submissions).toHaveLength(0);
  });

  it('rejects a session associated with another test', async () => {
    await expect(
      useCase.execute(
        'another-test',
        SESSION_ID,
        correctAnswers,
        USER_ID
      )
    ).rejects.toThrow(
      'Session does not belong to this test'
    );

    expect(repository.submissions).toHaveLength(0);
  });

  it('rejects a test without questions', async () => {
    repository.questions = [];

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [],
        USER_ID
      )
    ).rejects.toThrow('Test has no questions');

    expect(repository.submissions).toHaveLength(0);
  });

  it('awards full points for correct answers', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      correctAnswers,
      USER_ID
    );

    expect(result.score).toBe(10);
    expect(result.maxScore).toBe(10);
    expect(result.percentage).toBe(100);
    expect(result.passed).toBe(true);

    expect(result.breakdown).toEqual({
      correct: 2,
      incorrect: 0,
      total: 2,
    });
  });

  it('awards zero points for incorrect answers', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          selectedOption: 'A',
        },
        {
          questionId: 'question-2',
          selectedOption: 'B',
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.percentage).toBe(0);
    expect(result.passed).toBe(false);

    expect(result.breakdown).toEqual({
      correct: 0,
      incorrect: 2,
      total: 2,
    });
  });

  it('assigns zero points to unanswered questions', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          selectedOption: 'B',
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(7);
    expect(result.maxScore).toBe(10);
    expect(result.percentage).toBeCloseTo(70);

    expect(result.breakdown).toEqual({
      correct: 1,
      incorrect: 1,
      total: 2,
    });
  });

  it('passes a test at the 70 percent threshold', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          selectedOption: 'B',
        },
        {
          questionId: 'question-2',
          selectedOption: 'B',
        },
      ],
      USER_ID
    );

    expect(result.percentage).toBeCloseTo(70);
    expect(result.passed).toBe(true);
  });

  it('fails a test below the passing threshold', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          selectedOption: 'A',
        },
        {
          questionId: 'question-2',
          selectedOption: 'A',
        },
      ],
      USER_ID
    );

    expect(result.percentage).toBeCloseTo(30);
    expect(result.passed).toBe(false);
  });

  it('persists the submitted answers and result', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      correctAnswers,
      USER_ID
    );

    expect(repository.answers).toHaveLength(2);
    expect(repository.submissions).toHaveLength(1);

    expect(repository.submissions[0]).toMatchObject({
      id: result.submissionId,
      testId: TEST_ID,
      sessionId: SESSION_ID,
      userId: USER_ID,
      score: 10,
      maxScore: 10,
    });

    expect(result.submittedAt).toEqual(FIXED_DATE);
  });

  it('does not persist answers for an invalid session', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        correctAnswers,
        'another-user'
      )
    ).rejects.toThrow();

    expect(repository.answers).toHaveLength(0);
    expect(repository.submissions).toHaveLength(0);
  });

  it.todo(
    'rejects duplicate submissions before persisting answers (API-014)'
  );

  it.todo(
    'requires an exact match for multiple-choice answers (API-015)'
  );
});
