import { CourseRepository } from '../../domain/repository/course-repository';
import { EnrollmentRepository } from '../../domain/repository/enrollment-repository';
import { AlreadyEnrolledError, CourseNotFoundError } from '../../domain/errors';

export class CourseEnroll {
  constructor(
    private courseRepo: CourseRepository,
    private enrollmentRepo: EnrollmentRepository
  ) {}

  async execute(
    userId: string,
    courseId: string
  ): Promise<{ enrollmentId: string }> {
    const course = await this.courseRepo.getById(courseId);

    if (!course || !course.getIsActive()) {
      throw new CourseNotFoundError(courseId);
    }

    const existing = await this.enrollmentRepo.findByUserAndCourse(
      userId,
      courseId
    );

    if (existing) {
      throw new AlreadyEnrolledError(userId, courseId);
    }

    const enrollment = await this.enrollmentRepo.create(userId, courseId);

    return { enrollmentId: enrollment.id.getValue() };
  }
}
