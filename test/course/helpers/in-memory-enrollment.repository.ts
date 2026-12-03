
import { Enrollment } from '../../../src/course/domain/enrollment';
import type { EnrollmentRepository } from '../../../src/course/domain/repository/enrollment-repository';

export class InMemoryEnrollmentRepository
  implements EnrollmentRepository
{
  private enrollments: Enrollment[] = [];

  async create(
    userId: string,
    courseId: string
  ): Promise<Enrollment> {
    const enrollment = new Enrollment(
      `enrollment-${this.enrollments.length + 1}`,
      userId,
      courseId,
      new Date()
    );

    this.enrollments.push(enrollment);

    return enrollment;
  }

  async findByUserAndCourse(
    userId: string,
    courseId: string
  ): Promise<Enrollment | null> {
    return (
      this.enrollments.find(
        enrollment =>
          enrollment.userId.getValue() === userId &&
          enrollment.courseId.getValue() === courseId
      ) ?? null
    );
  }

  async findByUserId(userId: string): Promise<Enrollment[]> {
    return this.enrollments.filter(
      enrollment => enrollment.userId.getValue() === userId
    );
  }

  count(): number {
    return this.enrollments.length;
  }
}
