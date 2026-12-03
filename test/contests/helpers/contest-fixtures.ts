
import {
  Contest,
  type ContestProblem,
} from '../../../src/contests/domain/entities/contest.entity';

export const CONTEST_ID =
  '11111111-1111-4111-8111-111111111111';

export const SECOND_CONTEST_ID =
  '22222222-2222-4222-8222-222222222222';

export const CREATED_AT = new Date(
  '2026-01-01T12:00:00.000Z'
);

export const START_TIME = new Date(
  '2026-01-02T12:00:00.000Z'
);

export const END_TIME = new Date(
  '2026-01-02T14:00:00.000Z'
);

interface ContestFixtureOptions {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  status: string;
  startTime: Date;
  endTime: Date;
  durationMins: number;
  isActive: boolean;
  prize: string | null;
  createdAt: Date;
  updatedAt: Date;
  problems?: ContestProblem[];
}

export function createContest(
  overrides: Partial<ContestFixtureOptions> = {}
): Contest {
  const data: ContestFixtureOptions = {
    id: CONTEST_ID,
    title: 'Programming Contest',
    description: 'A programming competition',
    difficulty: 'EASY',
    status: 'upcoming',
    startTime: START_TIME,
    endTime: END_TIME,
    durationMins: 120,
    isActive: true,
    prize: 'Certificate',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };

  return Contest.create(
    data.id,
    data.title,
    data.description,
    data.difficulty,
    data.status,
    data.startTime,
    data.endTime,
    data.durationMins,
    data.isActive,
    data.prize,
    data.createdAt,
    data.updatedAt,
    data.problems
  );
}
