import { AppError, type AppErrorOptions } from './app-error';

/** 400: the request or a value is not valid. */
export class ValidationError extends AppError {
  constructor(message = 'Validation error', options?: AppErrorOptions) {
    super(message, 400, 'VALIDATION_ERROR', options);
  }
}

/** 401: there is no valid identity (missing, invalid or expired credentials). */
export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized', options?: AppErrorOptions) {
    super(message, 401, 'UNAUTHORIZED', options);
  }
}

/** 403: the identity is valid but is not allowed to do this. */
export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', options?: AppErrorOptions) {
    super(message, 403, 'FORBIDDEN', options);
  }
}

/** 404: the thing the client asked for does not exist. */
export class NotFoundError extends AppError {
  constructor(message = 'Not found', options?: AppErrorOptions) {
    super(message, 404, 'NOT_FOUND', options);
  }
}

/** 409: the request conflicts with the current state (duplicate, wrong state). */
export class ConflictError extends AppError {
  constructor(message = 'Conflict', options?: AppErrorOptions) {
    super(message, 409, 'CONFLICT', options);
  }
}

/** 429: too many requests. Used by the rate limit (API-010). */
export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests', options?: AppErrorOptions) {
    super(message, 429, 'TOO_MANY_REQUESTS', options);
  }
}
