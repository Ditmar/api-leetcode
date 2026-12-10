
import { describe, it, expect } from 'vitest';
import { CourseTitle } from '../../../src/course/domain/course-title';

describe('CourseTitle', () => {
  it('accepts a valid course title', () => {
    const title = new CourseTitle('Introduction to Programming');

    expect(title.getValue()).toBe('Introduction to Programming');
  });

  it('accepts a title with one character', () => {
    const title = new CourseTitle('A');

    expect(title.getValue()).toBe('A');
  });

  it('accepts a title with exactly 100 characters', () => {
    const value = 'A'.repeat(100);
    const title = new CourseTitle(value);

    expect(title.getValue()).toBe(value);
  });

  it('rejects an empty course title', () => {
    expect(() => new CourseTitle('')).toThrow(
      'Course title cannot be empty'
    );
  });

  it('rejects a title containing only spaces', () => {
    expect(() => new CourseTitle('   ')).toThrow(
      'Course title cannot be empty'
    );
  });

  it('rejects a title exceeding 100 characters', () => {
    expect(() => new CourseTitle('A'.repeat(101))).toThrow(
      'Course title cannot exceed 100 characters'
    );
  });
});
