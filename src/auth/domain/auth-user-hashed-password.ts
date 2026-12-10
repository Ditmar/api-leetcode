import { ValidationError } from '../../share/domain/errors';

export class AuthUserHashedPassword {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Hashed password cannot be empty');
    }
    // Bcrypt hashes are always 60 characters
    if (value.length < 50) {
      throw new ValidationError('Invalid hashed password format');
    }
  }

  getValue(): string {
    return this.value;
  }
}
