
import { describe, it, expect } from 'vitest';
import { CourseDescription } from '../../../src/course/domain/course-description';

describe('CourseDescription', () => {
  it('accepts a valid description', () => {
    const value = 'Introduction to programming';
    const description = new CourseDescription(value);

    expect(description.getValue()).toBe(value);
  });

  it('accepts a description with exactly 1000 characters', () => {
    const value = 'A'.repeat(1000);
    const description = new CourseDescription(value);

    expect(description.getValue()).toBe(value);
  });

  it('rejects an empty description', () => {
    expect(() => new CourseDescription('')).toThrow(
      'Course description cannot be empty'
    );
  });

  it('rejects a description containing only spaces', () => {
    expect(() => new CourseDescription('   ')).toThrow(
      'Course description cannot be empty'
    );
  });

  it('rejects a description exceeding 1000 characters', () => {
    expect(
      () => new CourseDescription('A'.repeat(1001))
    ).toThrow(
      'Course description cannot exceed 1000 characters'
    );
  });
});
