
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

  it('rejects a submission when no answers are submitted', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [],
        USER_ID
      )
    ).rejects.toThrow('At least one answer is required');

    expect(repository.answers).toHaveLength(0);
    expect(repository.submissions).toHaveLength(0);
  });

  it('assigns zero points when no option is selected', async () => {
    const result = await useCase.execute(
      TEST_ID,
      SESSION_ID,
      [
        {
          questionId: 'question-1',
          selectedOptions: [],
        },
      ],
      USER_ID
    );

    expect(result.score).toBe(0);
    expect(result.passed).toBe(false);
    expect(result.breakdown.incorrect).toBe(1);
  });

  it('rejects an empty option identifier', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          {
            questionId: 'question-1',
            selectedOptions: [''],
          },
        ],
        USER_ID
      )
    ).rejects.toThrow('Option identifiers cannot be blank');
  });

  it('rejects a multiple-choice question without a correct answer', async () => {
    repository.questions = [
      createQuestion({
        correctAnswer: null,
        points: 10,
      }),
    ];

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          {
            questionId: 'question-1',
            selectedOptions: ['B'],
          },
        ],
        USER_ID
      )
    ).rejects.toThrow(
      'Invalid multiple-choice question configuration'
    );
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
          selectedOptions: [],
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

  it('rejects an unknown question identifier', async () => {
    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          {
            questionId: 'unknown-question',
            selectedOptions: ['B'],
          },
        ],
        USER_ID
      )
    ).rejects.toThrow(
      'Answers must reference distinct questions from this test'
    );

    expect(repository.answers).toHaveLength(0);
  });

  it('rejects a submission when its session has already been closed', async () => {
    repository.sessions = [
      createSession({
        isActive: false,
      }),
    ];

    await expect(
      useCase.execute(
        TEST_ID,
        SESSION_ID,
        [
          {
            questionId: 'question-1',
            selectedOptions: ['B'],
          },
        ],
        USER_ID
      )
    ).rejects.toThrow('Session is already closed');

    expect(repository.answers).toHaveLength(0);
    expect(repository.submissions).toHaveLength(0);
  });
});
