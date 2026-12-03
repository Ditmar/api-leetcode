
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetTagsUseCase } from '../../../../src/problems/application/use-cases/get-tags.use-case';

import { InMemoryProblemRepository } from '../../helpers/in-memory-problem.repository';

import { createProblem } from '../../helpers/problem-fixtures';

describe('GetTagsUseCase', () => {
  let repository: InMemoryProblemRepository;
  let useCase: GetTagsUseCase;

  beforeEach(() => {
    repository = new InMemoryProblemRepository();
    useCase = new GetTagsUseCase(repository);
  });

  it('returns an empty list when no tags exist', async () => {
    expect(await useCase.execute()).toEqual([]);
  });

  it('returns the available problem tags', async () => {
    repository.problems.push(
      createProblem({
        tags: ['array', 'hash-table'],
      })
    );

    expect(await useCase.execute()).toEqual([
      'array',
      'hash-table',
    ]);
  });

  it('returns the unique tags provided by the repository', async () => {
    repository.problems.push(
      createProblem({
        tags: ['array', 'hash-table'],
      }),
      createProblem({
        id: 'problem-2',
        tags: ['array', 'sorting'],
      })
    );

    expect(await useCase.execute()).toEqual([
      'array',
      'hash-table',
      'sorting',
    ]);
  });

  it('delegates tag retrieval to the repository', async () => {
    const spy = vi.spyOn(repository, 'findAllTags');

    await useCase.execute();

    expect(spy).toHaveBeenCalledTimes(1);
  });
});
