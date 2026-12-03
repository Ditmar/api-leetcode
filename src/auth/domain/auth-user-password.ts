import { ValidationError } from '../../share/domain/errors';

export class AuthUserPassword {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Password cannot be empty');
    }
    if (value.length < 6) {
      throw new ValidationError('Password must be at least 6 characters long');
    }
  }

  getValue(): string {
    return this.value;
  }
}
