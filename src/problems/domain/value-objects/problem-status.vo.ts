/**
 * Per-user status of a problem, from the user's submissions:
 * - solved: at least one accepted submission
 * - attempted: submissions, none accepted
 * - unsolved: no submissions (always, for anonymous users)
 */
export const PROBLEM_STATUSES = ['solved', 'attempted', 'unsolved'] as const;

export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];

export const isProblemStatus = (value: unknown): value is ProblemStatus =>
  typeof value === 'string' &&
  (PROBLEM_STATUSES as readonly string[]).includes(value);
