
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import { validate as uuidValidate } from 'uuid';

import { CreateContestUseCase } from '../../../src/contests/application/use-cases/create-contest.use-case';

import type { CreateContestDTO } from '../../../src/contests/application/dtos/create-contest.dto';

import { InMemoryContestRepository } from '../helpers/in-memory-contest.repository';

import {
  START_TIME,
  END_TIME,
} from '../helpers/contest-fixtures';

describe('CreateContestUseCase', () => {
  let repository: InMemoryContestRepository;
  let useCase: CreateContestUseCase;
  let dto: CreateContestDTO;


  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));

    repository = new InMemoryContestRepository();
    useCase = new CreateContestUseCase(repository);

    dto = {
      title: 'Programming Contest',
      description: 'A programming competition',
      difficulty: 'EASY',
      startTime: START_TIME.toISOString(),
      endTime: END_TIME.toISOString(),
      durationMins: 120,
      prize: 'Certificate',
      problemIds: [
        '11111111-1111-4111-8111-111111111111',
      ],
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });


  it('creates a contest successfully', async () => {
    const contest = await useCase.execute(dto);

    expect(uuidValidate(contest.getId())).toBe(true);

    expect(contest.getTitle()).toBe(dto.title);
    expect(contest.getDescription()).toBe(dto.description);
    expect(contest.getDifficulty()).toBe(dto.difficulty);
    expect(contest.getStartTime()).toEqual(START_TIME);
    expect(contest.getEndTime()).toEqual(END_TIME);
    expect(contest.getDurationMins()).toBe(120);
    expect(contest.getPrize()).toBe('Certificate');

    expect(repository.contests).toHaveLength(1);
    expect(repository.contests[0]).toBe(contest);
  });

  it('creates contests with an upcoming status', async () => {
    const contest = await useCase.execute(dto);

    expect(contest.getStatus().isUpcoming()).toBe(true);
    expect(contest.isActiveContest()).toBe(true);
  });

  it('rejects an end time before the start time', async () => {
    dto.endTime = '2026-01-01T10:00:00.000Z';

    await expect(
      useCase.execute(dto)
    ).rejects.toThrow(
      'End time must be after start time'
    );

    expect(repository.contests).toHaveLength(0);
  });

  it('rejects equal start and end times', async () => {
    dto.endTime = dto.startTime;

    await expect(
      useCase.execute(dto)
    ).rejects.toThrow(
      'End time must be after start time'
    );
  });

  it.each([0, -1, 10081])(
    'rejects an invalid duration: %i',
    async durationMins => {
      dto.durationMins = durationMins;

      await expect(
        useCase.execute(dto)
      ).rejects.toThrow(
        'Duration must be between 1 and 10080 minutes'
      );

      expect(repository.contests).toHaveLength(0);
    }
  );

  it('accepts the minimum duration of one minute', async () => {
    dto.durationMins = 1;
    dto.endTime = new Date(
      START_TIME.getTime() + 60000
    ).toISOString();

    const contest = await useCase.execute(dto);

    expect(contest.getDurationMins()).toBe(1);
  });

  it('accepts the maximum contest duration', async () => {
    dto.durationMins = 10080;
    dto.endTime = new Date(
      START_TIME.getTime() + 10080 * 60000
    ).toISOString();

    const contest = await useCase.execute(dto);

    expect(contest.getDurationMins()).toBe(10080);
  });

  it('supports contests without a prize value', async () => {
    dto.prize = '';

    const contest = await useCase.execute(dto);

    expect(contest.getPrize()).toBeNull();
  });

  it('forwards problem identifiers to the repository', async () => {
    await useCase.execute(dto);

    expect(repository.lastCreatedProblemIds).toEqual(
      dto.problemIds
    );
  });

  it('generates different identifiers for new contests', async () => {
    const first = await useCase.execute(dto);
    const second = await useCase.execute(dto);

    expect(first.getId()).not.toBe(second.getId());
    expect(repository.contests).toHaveLength(2);
  });
});
