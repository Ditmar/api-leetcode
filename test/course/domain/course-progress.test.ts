import { describe, it, expect } from 'vitest';
import { calculateProgress } from '../../../src/course/domain/course-progress';
import { CourseNumberOfLessons } from '../../../src/course/domain/course-number-of-lessons';
import { Lesson } from '../../../src/course/domain/lesson';

describe('calculateProgress', () => {
  it('is 0% when the course has no lessons, without dividing by zero', () => {
    expect(calculateProgress(0, 0)).toEqual({
      completedLessons: 0,
      totalLessons: 0,
      percentage: 0,
    });
  });

  it('rounds the percentage to the nearest integer', () => {
    expect(calculateProgress(1, 3).percentage).toBe(33);
    expect(calculateProgress(2, 3).percentage).toBe(67);
    expect(calculateProgress(1, 4).percentage).toBe(25);
  });

  it('is 100% when every lesson is completed', () => {
    expect(calculateProgress(4, 4).percentage).toBe(100);
  });

  it('never goes above the total or below zero', () => {
    expect(calculateProgress(9, 4)).toEqual({
      completedLessons: 4,
      totalLessons: 4,
      percentage: 100,
    });
    expect(calculateProgress(-2, 4).percentage).toBe(0);
  });
});

describe('CourseNumberOfLessons', () => {
  it('accepts a course with no lessons yet', () => {
    expect(new CourseNumberOfLessons(0).getValue()).toBe(0);
  });

  it('rejects negative or fractional numbers', () => {
    expect(() => new CourseNumberOfLessons(-1)).toThrow();
    expect(() => new CourseNumberOfLessons(1.5)).toThrow();
  });
});

describe('Lesson', () => {
  it('trims the title and keeps the optional problem link', () => {
    const lesson = Lesson.create(
      'id',
      'course',
      '  Intro  ',
      '# Intro',
      1,
      'p1'
    );

    expect(lesson.title).toBe('Intro');
    expect(lesson.problemId).toBe('p1');
  });

  it('rejects an empty title and an invalid order', () => {
    expect(() => Lesson.create('id', 'course', '   ', 'x', 1)).toThrow();
    expect(() => Lesson.create('id', 'course', 'Title', 'x', 0)).toThrow();
    expect(() => Lesson.create('id', 'course', 'Title', 'x', 1.5)).toThrow();
  });
});
