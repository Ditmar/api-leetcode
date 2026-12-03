
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetProblemsUseCase } from '../../../../src/problems/application/use-cases/get-problems.use-case';

import { InMemoryProblemRepository } from '../../helpers/in-memory-problem.repository';

import { createProblem } from '../../helpers/problem-fixtures';

describe('GetProblemsUseCase', () => {
  let repository: InMemoryProblemRepository;
  let useCase: GetProblemsUseCase;

  beforeEach(() => {
    repository = new InMemoryProblemRepository();
    useCase = new GetProblemsUseCase(repository);

    repository.problems.push(
      createProblem(),
      createProblem({
        id: 'problem-2',
        slug: 'binary-search',
        title: 'Binary Search',
        difficulty: 'MEDIUM',
        tags: ['binary-search'],
      })
    );
  });

  it('returns problems with default pagination', async () => {
    const result = await useCase.execute({});

    expect(result.data).toHaveLength(2);

    expect(result.meta).toEqual({
      page: 1,
      pageSize: 20,
      total: 2,
      totalPages: 1,
    });
  });

  it.each([0, -1, 1.5])(
    'normalizes an invalid page: %s',
    async page => {
      const result = await useCase.execute({
        page,
        pageSize: 10,
      });

      expect(result.meta.page).toBe(1);
    }
  );

  it.each([0, -1, 2.5])(
    'normalizes an invalid page size: %s',
    async pageSize => {
      const result = await useCase.execute({
        page: 1,
        pageSize,
      });

      expect(result.meta.pageSize).toBe(20);
    }
  );

  it('accepts a page size of 100', async () => {
    const result = await useCase.execute({
      page: 1,
      pageSize: 100,
    });

    expect(result.meta.pageSize).toBe(100);
  });

  it('caps the page size at 100', async () => {
    const result = await useCase.execute({
      page: 1,
      pageSize: 200,
    });

    expect(result.meta.pageSize).toBe(100);
  });

  it('returns the requested page', async () => {
    const result = await useCase.execute({
      page: 2,
      pageSize: 1,
    });

    expect(result.data).toHaveLength(1);

    expect(result.data[0]).toMatchObject({
      id: 'problem-2',
      title: 'Binary Search',
    });

    expect(result.meta).toEqual({
      page: 2,
      pageSize: 1,
      total: 2,
      totalPages: 2,
    });
  });

  it('forwards search and filter parameters', async () => {
    const spy = vi.spyOn(repository, 'findMany');

    await useCase.execute({
      search: 'Binary',
      difficulty: 'MEDIUM',
      tag: 'binary-search',
      page: 1,
      pageSize: 10,
    });

    expect(spy).toHaveBeenCalledWith({
      search: 'Binary',
      difficulty: 'MEDIUM',
      tag: 'binary-search',
      page: 1,
      pageSize: 10,
    });
  });

  it('returns matching problems using search', async () => {
    const result = await useCase.execute({
      search: 'Two Sum',
    });

    expect(result.data).toHaveLength(1);

    expect(result.data[0]?.id).toBe('problem-1');
  });

  it('returns matching problems by difficulty', async () => {
    const result = await useCase.execute({
      difficulty: 'MEDIUM',
    });

    expect(result.data).toHaveLength(1);

    expect(result.data[0]?.id).toBe('problem-2');
  });

  it('returns matching problems by tag', async () => {
    const result = await useCase.execute({
      tag: 'array',
    });

    expect(result.data).toHaveLength(1);

    expect(result.data[0]?.id).toBe('problem-1');
  });

  it('returns an empty result when no problems match', async () => {
    const result = await useCase.execute({
      search: 'unknown',
    });

    expect(result.data).toEqual([]);
    expect(result.meta.total).toBe(0);
    expect(result.meta.totalPages).toBe(0);
  });
});
