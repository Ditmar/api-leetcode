import { ValidationError } from '../../share/domain/errors';

export class AuthUserName {
  constructor(private readonly value: string) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new ValidationError('User name cannot be empty');
    }

    if (value.length < 3) {
      throw new ValidationError('User name must be at least 3 characters long');
    }
  }

  getValue(): string {
    return this.value;
  }
}
