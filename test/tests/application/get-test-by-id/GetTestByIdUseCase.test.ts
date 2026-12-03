
import { describe, it, expect, beforeEach } from 'vitest';

import { GetTestByIdUseCase } from '../../../../src/tests/application/get-test-by-id/GetTestByIdUseCase';

import { InMemoryTestRepository } from '../../helpers/in-memory-test.repository';

import {
  createTest,
  TEST_ID,
  FIXED_DATE,
} from '../../helpers/test-fixtures';

describe('GetTestByIdUseCase', () => {
  let repository: InMemoryTestRepository;
  let useCase: GetTestByIdUseCase;

  beforeEach(() => {
    repository = new InMemoryTestRepository();
    useCase = new GetTestByIdUseCase(repository);

    repository.tests.push(createTest());
  });

  it('returns the details of an existing test', async () => {
    const result = await useCase.execute(TEST_ID);

    expect(result).toEqual({
      id: TEST_ID,
      name: 'Programming Fundamentals',
      description: 'Programming knowledge assessment',
      company: null,
      difficulty: 'EASY',
      duration: 60,
      isActive: true,
      totalQuestions: 2,
      questionsByType: {
        MCQ: 2,
        PROGRAMMING: 0,
      },
      questionsByDifficulty: {
        EASY: 2,
        MEDIUM: 0,
        HARD: 0,
      },
      maxScore: 10,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });

  it('rejects a test that does not exist', async () => {
    await expect(
      useCase.execute('unknown-test')
    ).rejects.toThrow('Test not found');
  });

  it('returns the associated company', async () => {
    const company = {
      id: 'company-1',
      name: 'Example Company',
      logo: null,
    };

    repository.tests = [
      createTest({ company }),
    ];

    const result = await useCase.execute(TEST_ID);

    expect(result.company).toEqual(company);
  });

  it('counts questions by type and difficulty', async () => {
    repository.tests = [
      createTest({
        questions: [
          {
            id: 'question-1',
            type: 'MCQ',
            difficulty: 'EASY',
            points: 2,
          },
          {
            id: 'question-2',
            type: 'PROGRAMMING',
            difficulty: 'MEDIUM',
            points: 3,
          },
          {
            id: 'question-3',
            type: 'PROGRAMMING',
            difficulty: 'HARD',
            points: 5,
          },
        ],
      }),
    ];

    const result = await useCase.execute(TEST_ID);

    expect(result.totalQuestions).toBe(3);

    expect(result.questionsByType).toEqual({
      MCQ: 1,
      PROGRAMMING: 2,
    });

    expect(result.questionsByDifficulty).toEqual({
      EASY: 1,
      MEDIUM: 1,
      HARD: 1,
    });

    expect(result.maxScore).toBe(10);
  });

  it('handles tests without loaded questions', async () => {
    repository.tests = [
      createTest({ questions: undefined }),
    ];

    const result = await useCase.execute(TEST_ID);

    expect(result.totalQuestions).toBe(0);
    expect(result.maxScore).toBe(0);

    expect(result.questionsByType).toEqual({
      MCQ: 0,
      PROGRAMMING: 0,
    });

    expect(result.questionsByDifficulty).toEqual({
      EASY: 0,
      MEDIUM: 0,
      HARD: 0,
    });
  });

  it('assigns zero points when question points are missing', async () => {
    repository.tests = [
      createTest({
        questions: [
          {
            id: 'question-1',
            type: 'MCQ',
            difficulty: 'EASY',
          },
        ],
      }),
    ];

    const result = await useCase.execute(TEST_ID);

    expect(result.totalQuestions).toBe(1);
    expect(result.maxScore).toBe(0);
  });

  it('preserves the inactive status of a test', async () => {
    repository.tests = [
      createTest({ isActive: false }),
    ];

    const result = await useCase.execute(TEST_ID);

    expect(result.isActive).toBe(false);
  });
});
