import { ValidationError } from '../../share/domain/errors';

export class AuthUserEmail {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Email cannot be empty');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) {
      throw new ValidationError('Invalid email format');
    }
  }

  getValue(): string {
    return this.value;
  }
}
