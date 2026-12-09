import { Lesson } from '../lesson';

export interface LessonRepository {
  getByCourseId(courseId: string): Promise<Lesson[]>;
  findInCourse(courseId: string, lessonId: string): Promise<Lesson | null>;
  getCompletedLessonIds(userId: string, courseId: string): Promise<string[]>;
  markCompleted(userId: string, lessonId: string): Promise<void>;
  countCompletedByCourse(
    userId: string,
    courseIds: string[]
  ): Promise<Map<string, number>>;
}
