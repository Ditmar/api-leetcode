import { ValidationError } from '../../share/domain/errors';

export class CourseId {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Course ID cannot be empty');
    }
  }

  getValue(): string {
    return this.value;
  }
}
