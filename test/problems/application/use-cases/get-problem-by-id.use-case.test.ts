
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetProblemByIdUseCase } from '../../../../src/problems/application/use-cases/get-problem-by-id.use-case';

import { InMemoryProblemRepository } from '../../helpers/in-memory-problem.repository';

import {
  createProblem,
  PROBLEM_ID,
} from '../../helpers/problem-fixtures';

describe('GetProblemByIdUseCase', () => {
  let repository: InMemoryProblemRepository;
  let useCase: GetProblemByIdUseCase;

  beforeEach(() => {
    repository = new InMemoryProblemRepository();
    useCase = new GetProblemByIdUseCase(repository);

    repository.problems.push(createProblem());
  });

  it('returns an existing problem by its identifier', async () => {
    const result = await useCase.execute(PROBLEM_ID);

    expect(result).toMatchObject({
      id: PROBLEM_ID,
      slug: 'two-sum',
      title: 'Two Sum',
      difficulty: 'EASY',
    });
  });

  it('rejects a problem that does not exist', async () => {
    await expect(
      useCase.execute('unknown-problem')
    ).rejects.toThrow(
      'Problem with id unknown-problem not found'
    );
  });

  it('forwards the identifier to the repository', async () => {
    const spy = vi.spyOn(repository, 'findById');

    await useCase.execute(PROBLEM_ID);

    expect(spy).toHaveBeenCalledWith(PROBLEM_ID);
  });
});
