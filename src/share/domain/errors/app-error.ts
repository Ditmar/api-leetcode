/**
 * Base class for every error the API decides to show to a client.
 *
 * The HTTP status and the machine-readable `code` live in the class, so nobody has to read
 * the text of the message to know what happened. Anything that is not an `AppError` is an
 * unexpected error and must be answered as a generic 500.
 *
 * `code` uses SCREAMING_SNAKE_CASE (ADR-003). A module can pass a more specific code, such as
 * `USER_NOT_FOUND`, and must document it in OpenAPI.
 */
export interface AppErrorOptions {
  /** Overrides the default code of the class with a module-specific one. */
  code?: string;
  /** Extra data for the client, for example the invalid fields. */
  details?: Record<string, unknown>;
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    options: AppErrorOptions = {}
  ) {
    super(message);
    // Keep `name` equal to the class name, also for subclasses.
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = options.code ?? code;
    this.details = options.details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
