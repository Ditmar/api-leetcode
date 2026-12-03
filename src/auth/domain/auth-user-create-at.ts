import { ValidationError } from '../../share/domain/errors';

export class AuthUserCreateAt {
  constructor(private readonly value: Date) {
    if (!(value instanceof Date) || isNaN(value.getTime())) {
      throw new ValidationError('Invalid date');
    }
  }

  getValue(): Date {
    return this.value;
  }
}
