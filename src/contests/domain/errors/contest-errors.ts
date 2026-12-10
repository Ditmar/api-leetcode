import { ConflictError, NotFoundError } from '../../../share/domain/errors';

// API-007: domain errors extend the shared AppError classes, so the HTTP
// status comes from the class (404 / 409) and not from the message text.

export class ContestNotFoundError extends NotFoundError {
  constructor(message = 'Contest not found') {
    super(message);
    this.name = 'ContestNotFoundError';
  }
}

/** Register/unregister only allowed while the contest is upcoming (HTTP 409). */
export class ContestRegistrationClosedError extends ConflictError {
  constructor(
    message = 'Registration is only allowed while the contest is upcoming'
  ) {
    super(message);
    this.name = 'ContestRegistrationClosedError';
  }
}

export class NotRegisteredError extends NotFoundError {
  constructor(message = 'User is not registered for this contest') {
    super(message);
    this.name = 'NotRegisteredError';
  }
}
