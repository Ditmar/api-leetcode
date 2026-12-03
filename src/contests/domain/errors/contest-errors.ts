export class ContestNotFoundError extends Error {
  constructor(message = 'Contest not found') {
    super(message);
    this.name = 'ContestNotFoundError';
  }
}

/** Register/unregister only allowed while the contest is upcoming (HTTP 409). */
export class ContestRegistrationClosedError extends Error {
  constructor(
    message = 'Registration is only allowed while the contest is upcoming'
  ) {
    super(message);
    this.name = 'ContestRegistrationClosedError';
  }
}

export class NotRegisteredError extends Error {
  constructor(message = 'User is not registered for this contest') {
    super(message);
    this.name = 'NotRegisteredError';
  }
}
