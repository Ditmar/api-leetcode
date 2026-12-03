
import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';

import { GetContestByIdUseCase } from '../../../src/contests/application/use-cases/get-contest-by-id.use-case';

import { InMemoryContestRepository } from '../helpers/in-memory-contest.repository';

import {
  createContest,
  CONTEST_ID,
  SECOND_CONTEST_ID,
} from '../helpers/contest-fixtures';

describe('GetContestByIdUseCase', () => {
  let repository: InMemoryContestRepository;
  let useCase: GetContestByIdUseCase;

  beforeEach(() => {
    repository = new InMemoryContestRepository();
    useCase = new GetContestByIdUseCase(repository);

    repository.contests.push(createContest());
  });

  it('returns an existing contest', async () => {
    const contest = await useCase.execute(CONTEST_ID);

    expect(contest).toBe(repository.contests[0]);
    expect(contest?.getId()).toBe(CONTEST_ID);
  });

  it('returns null for a valid but unknown identifier', async () => {
    const result = await useCase.execute(
      SECOND_CONTEST_ID
    );

    expect(result).toBeNull();
  });

  it.each(['', 'invalid-id', '123'])(
    'rejects an invalid UUID: %s',
    async id => {
      const spy = vi.spyOn(repository, 'getById');

      await expect(
        useCase.execute(id)
      ).rejects.toThrow(
        'Invalid contest ID format'
      );

      expect(spy).not.toHaveBeenCalled();
    }
  );

  it('forwards the identifier to the repository', async () => {
    const spy = vi.spyOn(repository, 'getById');

    await useCase.execute(CONTEST_ID);

    expect(spy).toHaveBeenCalledWith(CONTEST_ID);
  });
});
