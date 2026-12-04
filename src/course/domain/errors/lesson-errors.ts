export class LessonNotFoundError extends Error {
  constructor(courseId: string, lessonId: string) {
    super(`Lesson ${lessonId} not found in course ${courseId}`);
    this.name = 'LessonNotFoundError';
  }
}

export class NotEnrolledError extends Error {
  constructor(userId: string, courseId: string) {
    super(`User ${userId} is not enrolled in course ${courseId}`);
    this.name = 'NotEnrolledError';
  }
}
