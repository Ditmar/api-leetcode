
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { GetTestsUseCase } from '../../../../src/tests/application/get-tests/GetTestsUseCase';

import { InMemoryTestRepository } from '../../helpers/in-memory-test.repository';

import {
  createTest,
  TEST_ID,
  FIXED_DATE,
} from '../../helpers/test-fixtures';

describe('GetTestsUseCase', () => {
  let repository: InMemoryTestRepository;
  let useCase: GetTestsUseCase;

  beforeEach(() => {
    repository = new InMemoryTestRepository();
    useCase = new GetTestsUseCase(repository);

    repository.tests.push(createTest());
  });

  it('returns tests with pagination', async () => {
    const result = await useCase.execute({
      page: 1,
      limit: 10,
    });

    expect(result.data).toHaveLength(1);

    expect(result.pagination).toEqual({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
  });

  it.each([0, -1])(
    'normalizes an invalid page: %i',
    async page => {
      const result = await useCase.execute({
        page,
        limit: 10,
      });

      expect(result.pagination.page).toBe(1);
    }
  );

  it.each([0, -1])(
    'normalizes an invalid limit: %i',
    async limit => {
      const result = await useCase.execute({
        page: 1,
        limit,
      });

      expect(result.pagination.limit).toBe(10);
    }
  );

  it('accepts the maximum limit of 100', async () => {
    const result = await useCase.execute({
      page: 1,
      limit: 100,
    });

    expect(result.pagination.limit).toBe(100);
  });

  it('caps the limit at 100', async () => {
    const result = await useCase.execute({
      page: 1,
      limit: 150,
    });

    expect(result.pagination.limit).toBe(100);
  });

  it('preserves search and filter parameters', async () => {
    const spy = vi.spyOn(repository, 'getAll');

    const params = {
      page: 1,
      limit: 10,
      search: 'Programming',
      companyId: 'company-1',
      difficulty: 'EASY' as const,
      orderBy: 'name',
    };

    await useCase.execute(params);

    expect(spy).toHaveBeenCalledWith(params);
  });

  it('maps test information to response objects', async () => {
    const result = await useCase.execute({
      page: 1,
      limit: 10,
    });

    expect(result.data[0]).toEqual({
      id: TEST_ID,
      name: 'Programming Fundamentals',
      description: 'Programming knowledge assessment',
      company: {
        id: '',
        name: 'Unknown',
        logo: null,
      },
      difficulty: 'EASY',
      duration: 60,
      totalQuestions: 2,
      questionsByType: {
        mcq: 2,
        programming: 0,
      },
      createdAt: FIXED_DATE,
    });
  });

  it('returns the associated company information', async () => {
    const company = {
      id: 'company-1',
      name: 'Example Company',
      logo: null,
    };

    repository.tests = [
      createTest({ company }),
    ];

    const result = await useCase.execute({
      page: 1,
      limit: 10,
    });

    expect(result.data[0]?.company).toEqual(company);
  });

  it('counts questions by type', async () => {
    repository.tests = [
      createTest({
        questions: [
          {
            id: 'question-1',
            type: 'MCQ',
            difficulty: 'EASY',
            points: 5,
          },
          {
            id: 'question-2',
            type: 'PROGRAMMING',
            difficulty: 'MEDIUM',
            points: 5,
          },
        ],
      }),
    ];

    const result = await useCase.execute({
      page: 1,
      limit: 10,
    });

    expect(result.data[0]?.totalQuestions).toBe(2);

    expect(result.data[0]?.questionsByType).toEqual({
      mcq: 1,
      programming: 1,
    });
  });

  it('handles tests without loaded questions', async () => {
    repository.tests = [
      createTest({ questions: undefined }),
    ];

    const result = await useCase.execute({
      page: 1,
      limit: 10,
    });

    expect(result.data[0]?.totalQuestions).toBe(0);

    expect(result.data[0]?.questionsByType).toEqual({
      mcq: 0,
      programming: 0,
    });
  });

  it('returns an empty list when no tests exist', async () => {
    repository.tests = [];

    const result = await useCase.execute({
      page: 1,
      limit: 10,
    });

    expect(result.data).toEqual([]);

    expect(result.pagination).toEqual({
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    });
  });
});
