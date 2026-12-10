
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { GetStatsUseCase } from '../../../../src/problems/application/use-cases/get-stats.use-case';

import { InMemoryProblemRepository } from '../../helpers/in-memory-problem-repository';

describe('GetStatsUseCase', () => {
  let repository: InMemoryProblemRepository;
  let useCase: GetStatsUseCase;

  beforeEach(() => {
    repository = new InMemoryProblemRepository();
    useCase = new GetStatsUseCase(repository);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns zero statistics for a new user', async () => {
    vi.spyOn(repository, 'countVisible').mockResolvedValue({
      total: 0,
      byDifficulty: {
        EASY: 0,
        MEDIUM: 0,
        HARD: 0,
      },
    });

    vi.spyOn(repository, 'findProgressByUser').mockResolvedValue({
      solved: 0,
      attempted: 0,
    });

    expect(await useCase.execute('user-1')).toEqual({
      total: 0,
      byDifficulty: {
        easy: 0,
        medium: 0,
        hard: 0,
      },
      solved: 0,
      attempted: 0,
      unsolved: 0,
    });
  });

  it('calculates the number of unsolved problems', async () => {
    vi.spyOn(repository, 'countVisible').mockResolvedValue({
      total: 20,
      byDifficulty: {
        EASY: 10,
        MEDIUM: 7,
        HARD: 3,
      },
    });

    vi.spyOn(repository, 'findProgressByUser').mockResolvedValue({
      solved: 7,
      attempted: 3,
    });

    expect(await useCase.execute('user-1')).toEqual({
      total: 20,
      byDifficulty: {
        easy: 10,
        medium: 7,
        hard: 3,
      },
      solved: 7,
      attempted: 3,
      unsolved: 10,
    });
  });

  it('returns zero unsolved problems when all are solved', async () => {
    vi.spyOn(repository, 'countVisible').mockResolvedValue({
      total: 10,
      byDifficulty: {
        EASY: 5,
        MEDIUM: 3,
        HARD: 2,
      },
    });

    vi.spyOn(repository, 'findProgressByUser').mockResolvedValue({
      solved: 10,
      attempted: 0,
    });

    const result = await useCase.execute('user-1');

    expect(result.unsolved).toBe(0);
  });

  it('forwards the user identifier to the repository', async () => {
    const spy = vi.spyOn(
      repository,
      'findProgressByUser'
    );

    await useCase.execute('user-1');

    expect(spy).toHaveBeenCalledWith('user-1');
  });
});
