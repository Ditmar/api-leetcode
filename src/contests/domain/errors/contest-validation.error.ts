import { ValidationError } from '../../../share/domain/errors';

export class ContestValidationError extends ValidationError {
  constructor(message: string) {
    super(message);
    this.name = 'ContestValidationError';
  }
}
