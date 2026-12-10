import { EnrollmentRepository } from '../../domain/repository/enrollment-repository';
import { CourseRepository } from '../../domain/repository/course-repository';
import { LessonRepository } from '../../domain/repository/lesson-repository';
import { calculateProgress } from '../../domain/course-progress';

export class CourseGetByUser {
  constructor(
    private enrollmentRepo: EnrollmentRepository,
    private courseRepo: CourseRepository,
    private lessonRepo: LessonRepository
  ) {}

  async execute(userId: string) {
    const enrollments = await this.enrollmentRepo.findByUserId(userId);
    const courseIds = enrollments.map(e => e.courseId.getValue());

    if (courseIds.length === 0) {
      return [];
    }

    const courses = await this.courseRepo.getAllByIds(courseIds);
    const completedByCourse = await this.lessonRepo.countCompletedByCourse(
      userId,
      courseIds
    );

    return courses.map(course => {
      const enrollment = enrollments.find(
        e => e.courseId.getValue() === course.getIdValue() // ✅ getIdValue()
      );
      const progress = calculateProgress(
        completedByCourse.get(course.getIdValue()) ?? 0,
        course.getNumberOfLessonsValue()
      );
      return {
        id: course.getIdValue(),
        title: course.getTitleValue(),
        description: course.getDescriptionValue(),
        numberOfLessons: course.getNumberOfLessonsValue(),
        completedLessons: progress.completedLessons,
        progressPercentage: progress.percentage,
        enrolledAt: enrollment ? enrollment.enrolledAt.toISOString() : null,
      };
    });
  }
}
