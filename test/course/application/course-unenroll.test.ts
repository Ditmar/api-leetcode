
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseUnenroll } from '../../../src/course/application/course-unenroll/course-unenroll';
import { EnrollmentNotFoundError } from '../../../src/course/domain/errors';
import type { EnrollmentRepository } from '../../../src/course/domain/repository/enrollment-repository';

describe('CourseUnenroll', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const courseId = '22222222-2222-4222-8222-222222222222';

  let enrollmentRepository: EnrollmentRepository;
  let useCase: CourseUnenroll;

  beforeEach(() => {
    enrollmentRepository = {
      create: vi.fn(),
      findByUserAndCourse: vi.fn(),
      findByUserId: vi.fn(),
      delete: vi.fn(),
    };

    useCase = new CourseUnenroll(enrollmentRepository);
  });

  it('elimina la inscripción del usuario', async () => {
    vi.mocked(enrollmentRepository.delete).mockResolvedValue(true);

    await expect(
      useCase.execute(userId, courseId)
    ).resolves.toBeUndefined();

    expect(enrollmentRepository.delete).toHaveBeenCalledWith(
      userId,
      courseId
    );
  });

  it('lanza EnrollmentNotFoundError si no existe la inscripción', async () => {
    vi.mocked(enrollmentRepository.delete).mockResolvedValue(false);

    await expect(
      useCase.execute(userId, courseId)
    ).rejects.toBeInstanceOf(EnrollmentNotFoundError);

    expect(enrollmentRepository.delete).toHaveBeenCalledWith(
      userId,
      courseId
    );
  });
});
