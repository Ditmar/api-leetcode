import { ValidationError } from '../../../share/domain/errors';

export class ProblemSlug {
  constructor(private readonly value: string) {
    if (!value || value.trim() === '') {
      throw new ValidationError('Slug cannot be empty');
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
      throw new ValidationError(
        'Invalid slug format. Must be lowercase letters, numbers and hyphens only. Example: "two-sum"'
      );
    }
  }

  getValue(): string {
    return this.value;
  }
}
