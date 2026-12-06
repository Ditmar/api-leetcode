import { EnrollmentRepository } from '../../domain/repository/enrollment-repository';
import { EnrollmentNotFoundError } from '../../domain/errors';

export class CourseUnenroll {
  constructor(private enrollmentRepo: EnrollmentRepository) {}

  async execute(userId: string, courseId: string): Promise<void> {
    const deleted = await this.enrollmentRepo.delete(userId, courseId);

    if (!deleted) {
      throw new EnrollmentNotFoundError(userId, courseId);
    }
  }
}
