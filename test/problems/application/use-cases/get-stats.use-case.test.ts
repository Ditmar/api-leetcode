
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetStatsUseCase } from '../../../../src/problems/application/use-cases/get-stats.use-case';

import { InMemoryProblemRepository } from '../../helpers/in-memory-problem.repository';

describe('GetStatsUseCase', () => {
  let repository: InMemoryProblemRepository;
  let useCase: GetStatsUseCase;

  beforeEach(() => {
    repository = new InMemoryProblemRepository();
    useCase = new GetStatsUseCase(repository);
  });

  it('returns zero statistics for a new user', async () => {
    expect(await useCase.execute('user-1')).toEqual({
      total: 0,
      solved: 0,
      attempted: 0,
      unsolved: 0,
    });
  });

  it('calculates the number of unsolved problems', async () => {
    repository.stats = {
      total: 20,
      solved: 7,
      attempted: 3,
    };

    expect(await useCase.execute('user-1')).toEqual({
      total: 20,
      solved: 7,
      attempted: 3,
      unsolved: 10,
    });
  });

  it('returns zero unsolved problems when all are solved', async () => {
    repository.stats = {
      total: 10,
      solved: 10,
      attempted: 0,
    };

    const result = await useCase.execute('user-1');

    expect(result.unsolved).toBe(0);
  });

  it('forwards the user identifier to the repository', async () => {
    const spy = vi.spyOn(
      repository,
      'findStatsByUser'
    );

    await useCase.execute('user-1');

    expect(spy).toHaveBeenCalledWith('user-1');
  });
});
