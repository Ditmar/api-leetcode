
import { describe, it, expect, beforeEach } from 'vitest';
import { CourseEnroll } from '../../../src/course/application/course-enroll/course-enroll';
import { AlreadyEnrolledError } from '../../../src/course/domain/errors';
import { InMemoryEnrollmentRepository } from '../helpers/in-memory-enrollment.repository';

describe('CourseEnroll', () => {
  let repository: InMemoryEnrollmentRepository;
  let useCase: CourseEnroll;

  beforeEach(() => {
    repository = new InMemoryEnrollmentRepository();

    useCase = new CourseEnroll(repository);
  });

  it('enrolls a user in a course successfully', async () => {
    const result = await useCase.execute('user-1', 'course-1');

    expect(result.enrollmentId).toBe('enrollment-1');
    expect(repository.count()).toBe(1);
  });

  it('rejects duplicate enrollment', async () => {
    await useCase.execute('user-1', 'course-1');

    await expect(
      useCase.execute('user-1', 'course-1')
    ).rejects.toBeInstanceOf(AlreadyEnrolledError);

    expect(repository.count()).toBe(1);
  });

  it('allows a user to enroll in different courses', async () => {
    const first = await useCase.execute('user-1', 'course-1');
    const second = await useCase.execute('user-1', 'course-2');

    expect(first.enrollmentId).not.toBe(second.enrollmentId);
    expect(repository.count()).toBe(2);
  });

  it('allows different users to enroll in the same course', async () => {
    await useCase.execute('user-1', 'course-1');
    await useCase.execute('user-2', 'course-1');

    expect(repository.count()).toBe(2);
  });
});
