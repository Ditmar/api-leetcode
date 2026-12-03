
import { describe, it, expect, beforeEach } from 'vitest';

import { ProblemStatsService } from '../../../../src/problems/domain/services/problem-stats.service';

import { createProblem } from '../../helpers/problem-fixtures';

describe('ProblemStatsService', () => {
  let service: ProblemStatsService;

  beforeEach(() => {
    service = new ProblemStatsService();
  });

  it('increments the submission count', () => {
    const problem = createProblem({
      submissionCount: 10,
    });

    expect(
      service.incrementSubmissionCount(problem)
    ).toEqual({
      submissionCount: 11,
    });
  });

  it('increments the accepted and submission counts', () => {
    const problem = createProblem({
      acceptedCount: 7,
      submissionCount: 10,
    });

    expect(
      service.incrementAcceptedCount(problem)
    ).toEqual({
      acceptedCount: 8,
      submissionCount: 11,
    });
  });

  it('does not mutate the original problem', () => {
    const problem = createProblem();

    service.incrementSubmissionCount(problem);
    service.incrementAcceptedCount(problem);

    expect(problem.acceptedCount).toBe(7);
    expect(problem.submissionCount).toBe(10);
  });

  it.each([
    [0, 0, 0],
    [0, 10, 0],
    [5, 10, 50],
    [7, 10, 70],
    [10, 10, 100],
    [1, 3, 100 / 3],
  ])(
    'calculates the acceptance rate for %i accepted and %i submissions',
    (accepted, submissions, expected) => {
      expect(
        service.calculateAcceptanceRate(
          accepted,
          submissions
        )
      ).toBeCloseTo(expected);
    }
  );
});
