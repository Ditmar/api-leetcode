import { ValidationError } from '../../share/domain/errors';

export class CourseDescription {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Course description cannot be empty');
    }
    if (value.length > 1000) {
      throw new ValidationError(
        'Course description cannot exceed 1000 characters'
      );
    }
  }
  getValue(): string {
    return this.value;
  }
}
