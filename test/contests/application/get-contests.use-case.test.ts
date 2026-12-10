
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { GetContestsUseCase } from '../../../src/contests/application/use-cases/get-contests.use-case';

import { InMemoryContestRepository } from '../helpers/in-memory-contest.repository';

import { createContest } from '../helpers/contest-fixtures';

describe('GetContestsUseCase', () => {
  let repository: InMemoryContestRepository;
  let useCase: GetContestsUseCase;


  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));

    repository = new InMemoryContestRepository();
    useCase = new GetContestsUseCase(repository);

    repository.contests.push(
      createContest({
        id: 'contest-1',
        status: 'upcoming',
      }),
      createContest({
        id: 'contest-2',
        status: 'active',
        startTime: new Date('2026-01-01T11:00:00.000Z'),
        endTime: new Date('2026-01-01T13:00:00.000Z'),
      }),
      createContest({
        id: 'contest-3',
        status: 'past',
        startTime: new Date('2025-12-31T12:00:00.000Z'),
        endTime: new Date('2025-12-31T14:00:00.000Z'),
      })
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });


  it('returns all available contests', async () => {
    const result = await useCase.execute({});

    expect(result).toHaveLength(3);
  });

  it('applies default pagination parameters', async () => {
    const spy = vi.spyOn(repository, 'getAll');

    await useCase.execute({});

    expect(spy).toHaveBeenCalledWith({
      status: undefined,
      skip: 0,
      take: 10,
    });
  });

  it('forwards custom pagination parameters', async () => {
    const spy = vi.spyOn(repository, 'getAll');

    await useCase.execute({
      skip: 1,
      take: 2,
    });

    expect(spy).toHaveBeenCalledWith({
      status: undefined,
      skip: 1,
      take: 2,
    });
  });

  it('returns a paginated list of contests', async () => {
    const result = await useCase.execute({
      skip: 1,
      take: 1,
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.getId()).toBe('contest-2');
  });

  it.each(['upcoming', 'active', 'past'] as const)(
    'filters contests by status: %s',
    async status => {
      const result = await useCase.execute({ status });

      expect(result).toHaveLength(1);
      expect(
        result[0]?.getStatus().getValue()
      ).toBe(status);
    }
  );

  it('uses the default take when zero is provided', async () => {
    const spy = vi.spyOn(repository, 'getAll');

    await useCase.execute({
      skip: 0,
      take: 0,
    });

    expect(spy).toHaveBeenCalledWith({
      status: undefined,
      skip: 0,
      take: 10,
    });
  });

  it('returns an empty list when no contests exist', async () => {
    repository.contests = [];

    const result = await useCase.execute({});

    expect(result).toEqual([]);
  });
});
