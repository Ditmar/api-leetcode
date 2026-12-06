import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseEnroll } from '../../../src/course/application/course-enroll/course-enroll';
import { Course } from '../../../src/course/domain/course';
import { Enrollment } from '../../../src/course/domain/enrollment';
import {
  AlreadyEnrolledError,
  CourseNotFoundError,
} from '../../../src/course/domain/errors';
import type { CourseRepository } from '../../../src/course/domain/repository/course-repository';
import type { EnrollmentRepository } from '../../../src/course/domain/repository/enrollment-repository';

describe('CourseEnroll', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const courseId = '22222222-2222-4222-8222-222222222222';

  let courseRepository: CourseRepository;
  let enrollmentRepository: EnrollmentRepository;
  let enroll: CourseEnroll;

  const activeCourse = Course.create(
    courseId,
    'Programación',
    'Curso de programación',
    10,
    true
  );

  beforeEach(() => {
    courseRepository = {
      getAll: vi.fn(),
      getById: vi.fn(),
      getAllByIds: vi.fn(),
      create: vi.fn(),
    };

    enrollmentRepository = {
      create: vi.fn(),
      findByUserAndCourse: vi.fn(),
      findByUserId: vi.fn(),
      delete: vi.fn(),
    };

    enroll = new CourseEnroll(courseRepository, enrollmentRepository);
  });

  it('permite inscribirse en un curso activo', async () => {
    vi.mocked(courseRepository.getById).mockResolvedValue(activeCourse);
    vi.mocked(enrollmentRepository.findByUserAndCourse).mockResolvedValue(null);
    vi.mocked(enrollmentRepository.create).mockResolvedValue(
      new Enrollment('33333333-3333-4333-8333-333333333333', userId, courseId, new Date())
    );

    const result = await enroll.execute(userId, courseId);

    expect(result.enrollmentId).toBe(
      '33333333-3333-4333-8333-333333333333'
    );
    expect(courseRepository.getById).toHaveBeenCalledWith(courseId);
    expect(enrollmentRepository.create).toHaveBeenCalledWith(userId, courseId);
  });

  it('rechaza la inscripción cuando el curso no existe', async () => {
    vi.mocked(courseRepository.getById).mockResolvedValue(null);

    await expect(enroll.execute(userId, courseId)).rejects.toBeInstanceOf(
      CourseNotFoundError
    );

    expect(enrollmentRepository.create).not.toHaveBeenCalled();
  });

  it('rechaza la inscripción cuando el curso está inactivo', async () => {
    const inactiveCourse = Course.create(
      courseId,
      'Programación',
      'Curso inactivo',
      10,
      false
    );

    vi.mocked(courseRepository.getById).mockResolvedValue(inactiveCourse);

    await expect(enroll.execute(userId, courseId)).rejects.toBeInstanceOf(
      CourseNotFoundError
    );

    expect(enrollmentRepository.create).not.toHaveBeenCalled();
  });

  it('rechaza una inscripción duplicada', async () => {
    vi.mocked(courseRepository.getById).mockResolvedValue(activeCourse);
    vi.mocked(enrollmentRepository.findByUserAndCourse).mockResolvedValue(
      new Enrollment(
        '33333333-3333-4333-8333-333333333333',
        userId,
        courseId,
        new Date()
      )
    );

    await expect(enroll.execute(userId, courseId)).rejects.toBeInstanceOf(
      AlreadyEnrolledError
    );

    expect(enrollmentRepository.create).not.toHaveBeenCalled();
  });
});
