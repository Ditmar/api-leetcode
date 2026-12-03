
import { describe, it, expect, beforeEach } from 'vitest';

import { CourseGetById } from '../../../src/course/application/course-get-by-id/course-get-by-id';
import { Course } from '../../../src/course/domain/course';
import { CourseNotFoundError } from '../../../src/course/domain/errors';

import { InMemoryCourseRepository } from '../helpers/in-memory-course.repository';

describe('CourseGetById', () => {
  let repository: InMemoryCourseRepository;
  let useCase: CourseGetById;

  const date = new Date('2026-01-01T12:00:00.000Z');

  beforeEach(() => {
    repository = new InMemoryCourseRepository();
    useCase = new CourseGetById(repository);

    repository.addCourse(
      Course.create(
        'course-1',
        'Python',
        'Introduction to Python',
        10,
        true,
        date,
        date
      )
    );
  });

  it('returns an existing course by its identifier', async () => {
    const result = await useCase.execute('course-1');

    expect(result).toEqual({
      id: 'course-1',
      title: 'Python',
      description: 'Introduction to Python',
      numberOfLessons: 10,
      isActive: true,
      createdAt: date.toISOString(),
      updatedAt: date.toISOString(),
    });
  });

  it('rejects a course that does not exist', async () => {
    await expect(
      useCase.execute('unknown-course')
    ).rejects.toBeInstanceOf(CourseNotFoundError);
  });
});
