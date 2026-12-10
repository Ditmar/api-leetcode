
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { GetContestStatsUseCase } from '../../../src/contests/application/use-cases/get-contest-stats.use-case';

import { InMemoryContestRepository } from '../helpers/in-memory-contest.repository';

import { createContest } from '../helpers/contest-fixtures';

describe('GetContestStatsUseCase', () => {
  let repository: InMemoryContestRepository;
  let useCase: GetContestStatsUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));

    repository = new InMemoryContestRepository();
    useCase = new GetContestStatsUseCase(repository);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns zero statistics when no contests exist', async () => {
    expect(await useCase.execute()).toEqual({
      live: 0,
      upcoming: 0,
      past: 0,
      totalRegistrations: 0,
    });
  });

  it('returns contest statistics from the repository', async () => {
    repository.contests.push(
      createContest({
        id: 'contest-1',
        status: 'active',
        startTime: new Date('2026-01-01T11:00:00.000Z'),
        endTime: new Date('2026-01-01T13:00:00.000Z'),
      }),
      createContest({
        id: 'contest-2',
        status: 'upcoming',
      }),
      createContest({
        id: 'contest-3',
        status: 'past',
        startTime: new Date('2025-12-31T12:00:00.000Z'),
        endTime: new Date('2025-12-31T14:00:00.000Z'),
      }),
      createContest({
        id: 'contest-4',
        status: 'upcoming',
      })
    );

    repository.totalRegistrations = 12;

    expect(await useCase.execute()).toEqual({
      live: 1,
      upcoming: 2,
      past: 1,
      totalRegistrations: 12,
    });
  });

  it('delegates statistics retrieval to the repository', async () => {
    const spy = vi.spyOn(repository, 'getStats');

    await useCase.execute();

    expect(spy).toHaveBeenCalledTimes(1);
  });
});
