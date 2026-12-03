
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
  SESSION_ID,
  USER_ID,
  FIXED_DATE,
} from '../../helpers/test-fixtures';

describe('SubmitTestUseCase additional scenarios', () => {
  let repository: InMemoryTestRepository;
  let useCase: SubmitTestUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_DATE);

    repository = new InMemoryTestRepository();
    useCase = new SubmitTestUseCase(repository);

    repository.tests.push(createTest());
    repository.sessions.push(createSession());

    repository.questions.push(
      createQuestion({
        points: 10,
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('assigns zero points when no answers are submitted', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.maxScore).toBe(10);
    expect(result.percentage).toBe(0);
    expect(result.passed).toBe(false);

    expect(result.breakdown).toEqual({
      correct: 0,
      incorrect: 1,
      total: 1,
    });

    expect(repository.answers).toHaveLength(0);
  });

  it('assigns zero points when the selected option is missing', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.passed).toBe(false);
    expect(result.breakdown.incorrect).toBe(1);
  });

  it('assigns zero points when the selected option is empty', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          selectedOption: '',
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.breakdown.incorrect).toBe(1);
  });

  it('handles a multiple-choice question without a correct answer', async () => {
    repository.questions = [
      createQuestion({
        correctAnswer: null,
        points: 10,
      }),
    ];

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

    expect(result.score).toBe(0);
    expect(result.breakdown.incorrect).toBe(1);
  });

  it('persists programming answers without awarding unverified points', async () => {
    repository.questions = [
      createQuestion({
        type: 'PROGRAMMING',
        correctAnswer: null,
        points: 10,
      }),
    ];

    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          code: 'return 4;',
          language: 'javascript',
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.maxScore).toBe(10);
    expect(result.passed).toBe(false);

    expect(repository.answers).toHaveLength(1);

    expect(repository.answers[0]).toMatchObject({
      questionId: 'question-1',
      code: 'return 4;',
      language: 'javascript',
    });
  });

  it('does not award points for an unknown question identifier', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'unknown-question',
          selectedOption: 'B',
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.breakdown.incorrect).toBe(1);
    expect(repository.answers).toHaveLength(0);
  });

  it('rejects a submission when its session has already been closed', async () => {
    repository.sessions = [
      createSession({
        isActive: false,
      }),
    ];

    const saveAnswerSpy = vi.spyOn(
      repository,
      'saveAnswer'
    );

    const createSubmissionSpy = vi.spyOn(
      repository,
      'createSubmission'
    );

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          {
            questionId: 'question-1',
            selectedOption: 'B',
          },
        ],
        USER_ID
      )
    ).rejects.toThrow('Session is not active');

    expect(saveAnswerSpy).not.toHaveBeenCalled();

    expect(
      createSubmissionSpy
    ).not.toHaveBeenCalled();
  });
});
