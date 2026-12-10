export interface ProgressResult {
  completedProblems: number;
  totalProblems: number;
  /** Percentage from 0 to 100, rounded to an integer. */
  progress: number;
}

/**
 * Counts how many of the topic problems are completed. Completed ids that are
 * no longer in the topic (removed or inactive problems) are ignored.
 */
export function calculateProgress(
  problemIds: string[],
  completedIds: ReadonlySet<string> = new Set()
): ProgressResult {
  const totalProblems = problemIds.length;
  const completedProblems = problemIds.filter(id =>
    completedIds.has(id)
  ).length;
  const progress =
    totalProblems === 0
      ? 0
      : Math.round((completedProblems / totalProblems) * 100);

  return { completedProblems, totalProblems, progress };
}
