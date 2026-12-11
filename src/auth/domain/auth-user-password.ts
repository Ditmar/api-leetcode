import { Buffer } from 'node:buffer';
import { ValidationError } from '../../share/domain/errors';

export class AuthUserPassword {
  constructor(private readonly value: string) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new ValidationError('Password cannot be empty');
    }

    if (value.length < 8) {
      throw new ValidationError('Password must be at least 8 characters long');
    }

    if (value.length > 72 || Buffer.byteLength(value, 'utf8') > 72) {
      throw new ValidationError('Password must not exceed 72 bytes');
    }
  }

  getValue(): string {
    return this.value;
  }
}
