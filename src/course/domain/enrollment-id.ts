import { ValidationError } from '../../share/domain/errors';

export class EnrollmentId {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Enrollment ID cannot be empty');
    }
  }

  getValue(): string {
    return this.value;
  }
}
