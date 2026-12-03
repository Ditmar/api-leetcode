
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetContestsUseCase } from '../../../src/contests/application/use-cases/get-contests.use-case';

import { InMemoryContestRepository } from '../helpers/in-memory-contest.repository';

import { createContest } from '../helpers/contest-fixtures';

describe('GetContestsUseCase', () => {
  let repository: InMemoryContestRepository;
  let useCase: GetContestsUseCase;

  beforeEach(() => {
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
      }),
      createContest({
        id: 'contest-3',
        status: 'past',
      })
    );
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
