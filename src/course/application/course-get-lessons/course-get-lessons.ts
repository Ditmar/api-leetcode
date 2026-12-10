import { CourseRepository } from '../../domain/repository/course-repository';
import { EnrollmentRepository } from '../../domain/repository/enrollment-repository';
import { LessonRepository } from '../../domain/repository/lesson-repository';
import { CourseNotFoundError } from '../../domain/errors';

export interface LessonView {
  id: string;
  title: string;
  content: string;
  order: number;
  problemId: string | null;
  completed: boolean;
}

export interface CourseLessonsResult {
  enrolled: boolean;
  totalLessons: number;
  lessons: LessonView[];
}

export class CourseGetLessons {
  constructor(
    private readonly courseRepo: CourseRepository,
    private readonly enrollmentRepo: EnrollmentRepository,
    private readonly lessonRepo: LessonRepository
  ) {}

  async execute(
    userId: string,
    courseId: string
  ): Promise<CourseLessonsResult> {
    const course = await this.courseRepo.getById(courseId);
    if (!course || !course.getIsActive()) {
      throw new CourseNotFoundError(courseId);
    }

    const lessons = await this.lessonRepo.getByCourseId(courseId);
    const enrollment = await this.enrollmentRepo.findByUserAndCourse(
      userId,
      courseId
    );
    const enrolled = enrollment !== null;
    const visibleLessons = enrolled ? lessons : lessons.slice(0, 1);
    const completedIds = new Set(
      await this.lessonRepo.getCompletedLessonIds(userId, courseId)
    );

    return {
      enrolled,
      totalLessons: lessons.length,
      lessons: visibleLessons.map(lesson => ({
        id: lesson.id,
        title: lesson.title,
        content: lesson.content,
        order: lesson.order,
        problemId: lesson.problemId,
        completed: completedIds.has(lesson.id),
      })),
    };
  }
}
