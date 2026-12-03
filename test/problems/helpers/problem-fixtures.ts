
import {
  Problem,
  TestCase,
  StarterCode,
} from '../../../src/problems/domain/entities/problem.entity';

export const PROBLEM_ID = 'problem-1';

interface ProblemFixtureOptions {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  tags: string[];
  constraints: string[];
  isActive: boolean;
  acceptedCount: number;
  submissionCount: number;
  testCases: TestCase[];
  starterCodes: StarterCode[];
}

export function createProblem(
  overrides: Partial<ProblemFixtureOptions> = {}
): Problem {
  const data: ProblemFixtureOptions = {
    id: PROBLEM_ID,
    slug: 'two-sum',
    title: 'Two Sum',
    description: 'Find two numbers with a target sum',
    difficulty: 'EASY',
    tags: ['array', 'hash-table'],
    constraints: ['At least two numbers'],
    isActive: true,
    acceptedCount: 7,
    submissionCount: 10,
    testCases: [
      new TestCase(
        'test-case-1',
        PROBLEM_ID,
        '[2,7,11,15], 9',
        '[0,1]',
        'The first two numbers add up to 9',
        true,
        1
      ),
    ],
    starterCodes: [
      new StarterCode(
        'starter-code-1',
        PROBLEM_ID,
        'javascript',
        'function twoSum(nums, target) {}'
      ),
    ],
    ...overrides,
  };

  return new Problem(
    data.id,
    data.slug,
    data.title,
    data.description,
    data.difficulty,
    data.tags,
    data.constraints,
    data.isActive,
    data.acceptedCount,
    data.submissionCount,
    data.testCases,
    data.starterCodes
  );
}
