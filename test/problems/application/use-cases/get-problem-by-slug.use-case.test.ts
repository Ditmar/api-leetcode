
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetProblemBySlugUseCase } from '../../../../src/problems/application/use-cases/get-problem-by-slug.use-case';

import { InMemoryProblemRepository } from '../../helpers/in-memory-problem.repository';

import { createProblem } from '../../helpers/problem-fixtures';

describe('GetProblemBySlugUseCase', () => {
  let repository: InMemoryProblemRepository;
  let useCase: GetProblemBySlugUseCase;

  beforeEach(() => {
    repository = new InMemoryProblemRepository();
    useCase = new GetProblemBySlugUseCase(repository);

    repository.problems.push(createProblem());
  });

  it('returns an existing problem by its slug', async () => {
    const result = await useCase.execute('two-sum');

    expect(result).toMatchObject({
      id: 'problem-1',
      slug: 'two-sum',
      title: 'Two Sum',
    });
  });

  it('rejects an unknown problem slug', async () => {
    await expect(
      useCase.execute('unknown-slug')
    ).rejects.toThrow(
      'Problem with slug "unknown-slug" not found'
    );
  });

  it('forwards the slug to the repository', async () => {
    const spy = vi.spyOn(repository, 'findBySlug');

    await useCase.execute('two-sum');

    expect(spy).toHaveBeenCalledWith('two-sum');
  });
});
