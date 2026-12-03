
import { describe, it, expect } from 'vitest';

import { Problem } from '../../../../src/problems/domain/entities/problem.entity';

import { createProblem } from '../../helpers/problem-fixtures';

describe('Problem', () => {
  it('creates a problem with valid information', () => {
    const problem = createProblem();

    expect(problem).toBeInstanceOf(Problem);
    expect(problem.id).toBe('problem-1');
    expect(problem.slug).toBe('two-sum');
    expect(problem.title).toBe('Two Sum');
    expect(problem.difficulty).toBe('EASY');
    expect(problem.isActive).toBe(true);
    expect(problem.testCases).toHaveLength(1);
    expect(problem.starterCodes).toHaveLength(1);
  });

  it.each([
    [0, 0, 0],
    [0, 10, 0],
    [5, 10, 50],
    [7, 10, 70],
    [10, 10, 100],
  ])(
    'calculates the acceptance rate for %i accepted and %i submissions',
    (acceptedCount, submissionCount, expected) => {
      const problem = createProblem({
        acceptedCount,
        submissionCount,
      });

      expect(problem.acceptanceRate).toBeCloseTo(
        expected
      );
    }
  );
});
