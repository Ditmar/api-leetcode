import { ValidationError } from '../../share/domain/errors';

export class AuthUserEmail {
  private readonly value: string;

  constructor(value: string) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new ValidationError('Email cannot be empty');
    }

    const normalizedEmail = value.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      throw new ValidationError('Invalid email format');
    }

    this.value = normalizedEmail;
  }

  getValue(): string {
    return this.value;
  }
}
