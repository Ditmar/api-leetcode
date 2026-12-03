
import { describe, it, expect } from 'vitest';
import { CourseId } from '../../../src/course/domain/course-id';

describe('CourseId', () => {
  it('accepts a valid course identifier', () => {
    const id = new CourseId('course-1');

    expect(id.getValue()).toBe('course-1');
  });

  it('rejects an empty identifier', () => {
    expect(() => new CourseId('')).toThrow(
      'Course ID cannot be empty'
    );
  });

  it('rejects an identifier containing only spaces', () => {
    expect(() => new CourseId('   ')).toThrow(
      'Course ID cannot be empty'
    );
  });
});
