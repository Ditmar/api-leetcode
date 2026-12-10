
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import { Contest } from '../../../src/contests/domain/entities/contest.entity';

import {
  createContest,
  CONTEST_ID,
  CREATED_AT,
  START_TIME,
  END_TIME,
} from '../helpers/contest-fixtures';

describe('Contest', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(CREATED_AT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  it('creates a contest with valid information', () => {
    const contest = createContest();

    expect(contest).toBeInstanceOf(Contest);
    expect(contest.getId()).toBe(CONTEST_ID);
    expect(contest.getTitle()).toBe('Programming Contest');
    expect(contest.getDescription()).toBe(
      'A programming competition'
    );
    expect(contest.getDifficulty()).toBe('EASY');
    expect(contest.getStatus().getValue()).toBe('upcoming');
    expect(contest.getStartTime()).toEqual(START_TIME);
    expect(contest.getEndTime()).toEqual(END_TIME);
    expect(contest.getDurationMins()).toBe(120);
    expect(contest.isActiveContest()).toBe(true);
    expect(contest.getPrize()).toBe('Certificate');
    expect(contest.getCreatedAt()).toEqual(CREATED_AT);
    expect(contest.getUpdatedAt()).toEqual(CREATED_AT);
    expect(contest.getProblems()).toEqual([]);
  });

  it('rejects an end time before the start time', () => {
    expect(() =>
      createContest({
        endTime: new Date('2026-01-01T10:00:00.000Z'),
      })
    ).toThrow('End time must be after start time');
  });

  it('rejects equal start and end times', () => {
    expect(() =>
      createContest({ endTime: START_TIME })
    ).toThrow('End time must be after start time');
  });

  it.each([0, -1, 10081])(
    'rejects an invalid duration: %i',
    durationMins => {
      expect(() =>
        createContest({ durationMins })
      ).toThrow(
        'Duration must be between 1 and 10080 minutes'
      );
    }
  );

  it('accepts the minimum duration of one minute', () => {
    const contest = createContest({
      durationMins: 1,
      endTime: new Date(START_TIME.getTime() + 60000),
    });

    expect(contest.getDurationMins()).toBe(1);
  });

  it('accepts the maximum duration of 10080 minutes', () => {
    const contest = createContest({
      durationMins: 10080,
      endTime: new Date(
        START_TIME.getTime() + 10080 * 60000
      ),
    });

    expect(contest.getDurationMins()).toBe(10080);
  });

  it('rejects an invalid contest status', () => {
    expect(() =>
      createContest({ status: 'invalid' })
    ).toThrow('Invalid contest status: invalid');
  });

  it('supports contests without a prize', () => {
    const contest = createContest({ prize: null });

    expect(contest.getPrize()).toBeNull();
  });

  it('preserves an inactive contest state', () => {
    const contest = createContest({ isActive: false });

    expect(contest.isActiveContest()).toBe(false);
  });

  it('preserves the associated contest problems', () => {
    const problems = [
      {
        id: 'contest-problem-1',
        problemId: 'problem-1',
        order: 1,
        points: 100,
        problem: {
          id: 'problem-1',
          title: 'Two Sum',
          description: 'Find two numbers',
          difficulty: 'EASY',
        },
      },
    ];

    const contest = createContest({ problems });

    expect(contest.getProblems()).toEqual(problems);
  });
});
