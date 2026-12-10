/**
 * Problems module errors. The controller maps each `code` to an HTTP status and
 * answers `{ code, message, details? }` (ADR-003).
 */
export abstract class ProblemError extends Error {
  abstract readonly code: string;

  constructor(
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ProblemNotFoundError extends ProblemError {
  readonly code = 'PROBLEM_NOT_FOUND';

  constructor(reference: string) {
    super(`Problem ${reference} not found`);
  }
}

export class ProblemSlugTakenError extends ProblemError {
  readonly code = 'PROBLEM_SLUG_TAKEN';

  constructor(slug: string) {
    super(`A problem with slug "${slug}" already exists`, { slug });
  }
}

export class ProblemValidationError extends ProblemError {
  readonly code = 'VALIDATION_ERROR';
}
