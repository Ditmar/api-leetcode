/**
 * Errors of the explore module. `code` follows ADR-003
 * (SCREAMING_SNAKE_CASE, `<RESOURCE>_<CONDITION>`).
 */
export class ExploreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = 'ExploreError';
  }
}

export const topicNotFound = (id: string): ExploreError =>
  new ExploreError(404, 'TOPIC_NOT_FOUND', `Topic ${id} not found`);

export const topicProblemNotFound = (
  topicId: string,
  problemId: string
): ExploreError =>
  new ExploreError(
    404,
    'TOPIC_PROBLEM_NOT_FOUND',
    `Problem ${problemId} is not part of topic ${topicId}`
  );

export const validationError = (
  message: string,
  details?: unknown
): ExploreError => new ExploreError(400, 'VALIDATION_ERROR', message, details);
