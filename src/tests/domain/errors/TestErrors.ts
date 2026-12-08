import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../share/domain/errors';

export class TestNotFoundError extends NotFoundError {
  constructor(message: string) {
    super(message);
    this.name = 'TestNotFoundError';
  }
}

export class TestValidationError extends ValidationError {
  constructor(message: string) {
    super(message);
    this.name = 'TestValidationError';
  }
}

export class TestForbiddenError extends ForbiddenError {
  constructor(message: string) {
    super(message);
    this.name = 'TestForbiddenError';
  }
}

export class TestConflictError extends ConflictError {
  constructor(message: string) {
    super(message);
    this.name = 'TestConflictError';
  }
}
