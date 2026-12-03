
import { describe, it, expect } from 'vitest';
import { CourseNumberOfLessons } from '../../../src/course/domain/course-number-of-lessons';

describe('CourseNumberOfLessons', () => {
  it('accepts a positive integer', () => {
    const lessons = new CourseNumberOfLessons(10);

    expect(lessons.getValue()).toBe(10);
  });

  it('accepts the minimum value of one lesson', () => {
    const lessons = new CourseNumberOfLessons(1);

    expect(lessons.getValue()).toBe(1);
  });

  it.each([0, -1, 2.5, NaN, Infinity])(
    'rejects an invalid number of lessons: %s',
    value => {
      expect(
        () => new CourseNumberOfLessons(value)
      ).toThrow(
        'Number of lessons must be a positive integer'
      );
    }
  );
});
