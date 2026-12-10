
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { CourseGetByUser } from '../../../src/course/application/course-get-by-user/course-get-by-user';
import { Course } from '../../../src/course/domain/course';

import { InMemoryCourseRepository } from '../helpers/in-memory-course.repository';
import { InMemoryEnrollmentRepository } from '../helpers/in-memory-enrollment.repository';
import { InMemoryLessonRepository } from '../helpers/in-memory-repositories';

describe('CourseGetByUser', () => {
  let courseRepository: InMemoryCourseRepository;
  let enrollmentRepository: InMemoryEnrollmentRepository;
  let lessonRepository: InMemoryLessonRepository;
  let useCase: CourseGetByUser;

  const date = new Date('2026-01-01T12:00:00.000Z');

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(date);

    courseRepository = new InMemoryCourseRepository();
    enrollmentRepository = new InMemoryEnrollmentRepository();
    lessonRepository = new InMemoryLessonRepository([]);

    useCase = new CourseGetByUser(
      enrollmentRepository,
      courseRepository,
      lessonRepository
    );

    courseRepository.addCourse(
      Course.create(
        'course-1',
        'Python',
        'Introduction to Python',
        10
      )
    );

    courseRepository.addCourse(
      Course.create(
        'course-2',
        'JavaScript',
        'Introduction to JavaScript',
        15
      )
    );

    await enrollmentRepository.create(
      'user-1',
      'course-1'
    );

    await enrollmentRepository.create(
      'user-2',
      'course-2'
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('returns the courses enrolled by a user', async () => {
    const result = await useCase.execute('user-1');

    expect(result).toEqual([
      {
        id: 'course-1',
        title: 'Python',
        description: 'Introduction to Python',
        numberOfLessons: 10,
        completedLessons: 0,
        progressPercentage: 0,
        enrolledAt: date.toISOString(),
      },
    ]);
  });

  it('returns an empty list for a user without enrollments', async () => {
    const result = await useCase.execute('user-3');

    expect(result).toEqual([]);
  });

  it('does not return courses enrolled by other users', async () => {
    const result = await useCase.execute('user-1');

    expect(result.map(course => course.id)).not.toContain(
      'course-2'
    );
  });

  it('returns multiple courses enrolled by the same user', async () => {
    await enrollmentRepository.create(
      'user-1',
      'course-2'
    );

    const result = await useCase.execute('user-1');

    expect(result).toHaveLength(2);

    expect(result.map(course => course.id)).toEqual([
      'course-1',
      'course-2',
    ]);
  });

  it('does not query courses when the user has no enrollments', async () => {
    const spy = vi.spyOn(
      courseRepository,
      'getAllByIds'
    );

    await useCase.execute('user-3');

    expect(spy).not.toHaveBeenCalled();
  });
});
