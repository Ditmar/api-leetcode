import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../../../share/domain/errors';

// One shared ValidationError for the whole API (400). It used to be defined twice here.
export { ValidationError } from '../../../share/domain/errors';

export class UserAlreadyExistsError extends ConflictError {
  constructor(email: string) {
    super(`User with email ${email} already exists`);
  }
}

export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    super('Invalid email or password');
  }
}

export class UserNotFoundError extends NotFoundError {
  constructor(identifier: string) {
    super(`User ${identifier} not found`);
  }
}

export class InvalidTokenError extends UnauthorizedError {
  constructor() {
    super('Invalid or expired token');
  }
}
