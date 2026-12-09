import { CourseRepository } from '../../domain/repository/course-repository';
import { EnrollmentRepository } from '../../domain/repository/enrollment-repository';
import { LessonRepository } from '../../domain/repository/lesson-repository';
import { CourseNotFoundError } from '../../domain/errors';
import {
  LessonNotFoundError,
  NotEnrolledError,
} from '../../domain/errors/lesson-errors';
import {
  CourseProgress,
  calculateProgress,
} from '../../domain/course-progress';

export interface CompleteLessonResult {
  lessonId: string;
  completed: true;
  progress: CourseProgress;
}

export class CourseCompleteLesson {
  constructor(
    private readonly courseRepo: CourseRepository,
    private readonly enrollmentRepo: EnrollmentRepository,
    private readonly lessonRepo: LessonRepository
  ) {}

  async execute(
    userId: string,
    courseId: string,
    lessonId: string
  ): Promise<CompleteLessonResult> {
    const course = await this.courseRepo.getById(courseId);
    if (!course || !course.getIsActive()) {
      throw new CourseNotFoundError(courseId);
    }

    const lesson = await this.lessonRepo.findInCourse(courseId, lessonId);
    if (!lesson) {
      throw new LessonNotFoundError(courseId, lessonId);
    }

    const enrollment = await this.enrollmentRepo.findByUserAndCourse(
      userId,
      courseId
    );
    if (!enrollment) {
      throw new NotEnrolledError(userId, courseId);
    }

    await this.lessonRepo.markCompleted(userId, lessonId);

    const lessons = await this.lessonRepo.getByCourseId(courseId);
    const completedIds = await this.lessonRepo.getCompletedLessonIds(
      userId,
      courseId
    );

    return {
      lessonId,
      completed: true,
      progress: calculateProgress(completedIds.length, lessons.length),
    };
  }
}
