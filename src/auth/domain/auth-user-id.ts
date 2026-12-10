import { ValidationError } from '../../share/domain/errors';

export class AuthUserId {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('User ID cannot be empty');
    }
  }

  getValue(): string {
    return this.value;
  }
}
