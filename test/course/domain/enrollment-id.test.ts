
import { describe, it, expect } from 'vitest';
import { EnrollmentId } from '../../../src/course/domain/enrollment-id';

describe('EnrollmentId', () => {
  it('accepts a valid enrollment identifier', () => {
    const id = new EnrollmentId('enrollment-1');

    expect(id.getValue()).toBe('enrollment-1');
  });

  it('rejects an empty identifier', () => {
    expect(() => new EnrollmentId('')).toThrow(
      'Enrollment ID cannot be empty'
    );
  });

  it('rejects an identifier containing only spaces', () => {
    expect(() => new EnrollmentId('   ')).toThrow(
      'Enrollment ID cannot be empty'
    );
  });
});
