
import { describe, it, expect, beforeEach } from 'vitest';
import { CourseGetAll } from '../../../src/course/application/course-get-all/course-get-all';
import type { GetCoursesParams } from '../../../src/course/domain/repository/course-repository';
import { Course } from '../../../src/course/domain/course';
import { InMemoryCourseRepository } from '../helpers/in-memory-course.repository';

describe('CourseGetAll', () => {
  let repository: InMemoryCourseRepository;
  let useCase: CourseGetAll;

  beforeEach(() => {
    repository = new InMemoryCourseRepository();
    useCase = new CourseGetAll(repository);
  });

  function params(
    overrides: Partial<GetCoursesParams> = {}
  ): GetCoursesParams {
    return {
      page: 1,
      limit: 10,
      ...overrides,
    };
  }

  it('preserves valid pagination parameters', async () => {
    await useCase.execute(params({ page: 2, limit: 20 }));

    expect(repository.lastParams?.page).toBe(2);
    expect(repository.lastParams?.limit).toBe(20);
  });

  it.each([0, -1, -10])(
    'uses page 1 when page is %i',
    async page => {
      await useCase.execute(params({ page }));

      expect(repository.lastParams?.page).toBe(1);
    }
  );

  it.each([0, -1, -10])(
    'uses limit 10 when limit is %i',
    async limit => {
      await useCase.execute(params({ limit }));

      expect(repository.lastParams?.limit).toBe(10);
    }
  );

  it('accepts a limit of exactly 100', async () => {
    await useCase.execute(params({ limit: 100 }));

    expect(repository.lastParams?.limit).toBe(100);
  });

  it('caps the limit at 100', async () => {
    await useCase.execute(params({ limit: 150 }));

    expect(repository.lastParams?.limit).toBe(100);
  });

  it('preserves the search and active filters', async () => {
    await useCase.execute(
      params({
        search: 'Python',
        isActive: true,
      })
    );

    expect(repository.lastParams?.search).toBe('Python');
    expect(repository.lastParams?.isActive).toBe(true);
  });

  it('preserves a false active filter', async () => {
    await useCase.execute(params({ isActive: false }));

    expect(repository.lastParams?.isActive).toBe(false);
  });

  it('returns an empty list with pagination', async () => {
    const result = await useCase.execute(params());

    expect(result.data).toEqual([]);

    expect(result.pagination).toEqual({
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    });
  });

  it('maps course entities to response objects', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');

    const course = Course.create(
      'course-1',
      'Python',
      'Introduction to Python',
      10,
      true,
      createdAt,
      createdAt
    );

    repository.addCourse(course);

    const result = await useCase.execute(params());

    expect(result.data).toEqual([
      {
        id: 'course-1',
        title: 'Python',
        description: 'Introduction to Python',
        numberOfLessons: 10,
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    expect(result.pagination.total).toBe(1);
    expect(result.pagination.totalPages).toBe(1);
  });

  it('preserves the requested ordering', async () => {
    await useCase.execute(
      params({ orderBy: 'numberOfLessons' })
    );

    expect(repository.lastParams?.orderBy).toBe(
      'numberOfLessons'
    );
  });
});
