import { Course } from '../../../src/course/domain/course';
import { Enrollment } from '../../../src/course/domain/enrollment';
import { Lesson } from '../../../src/course/domain/lesson';
import type {
  CourseRepository,
  GetCoursesParams,
  GetCoursesResult,
} from '../../../src/course/domain/repository/course-repository';
import type { EnrollmentRepository } from '../../../src/course/domain/repository/enrollment-repository';
import type { LessonRepository } from '../../../src/course/domain/repository/lesson-repository';

export const COURSE_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_COURSE_ID = '22222222-2222-4222-8222-222222222222';
export const INACTIVE_COURSE_ID = '33333333-3333-4333-8333-333333333333';
export const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const OTHER_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const LESSON_1 = 'c0000001-0000-4000-8000-000000000001';
export const LESSON_2 = 'c0000002-0000-4000-8000-000000000002';
export const LESSON_3 = 'c0000003-0000-4000-8000-000000000003';
export const LESSON_4 = 'c0000004-0000-4000-8000-000000000004';
export const OTHER_COURSE_LESSON = 'c0000005-0000-4000-8000-000000000005';

export class InMemoryCourseRepository implements CourseRepository {
  constructor(private readonly courses: Course[]) {}

  async getAll(params: GetCoursesParams): Promise<GetCoursesResult> {
    return {
      data: this.courses,
      total: this.courses.length,
      page: params.page,
      limit: params.limit,
      totalPages: 1,
    };
  }

  async getById(id: string): Promise<Course | null> {
    return this.courses.find(course => course.getIdValue() === id) ?? null;
  }

  async getAllByIds(ids: string[]): Promise<Course[]> {
    return this.courses.filter(course => ids.includes(course.getIdValue()));
  }

  async create(course: Course): Promise<Course> {
    this.courses.push(course);
    return course;
  }
}

export class InMemoryEnrollmentRepository implements EnrollmentRepository {
  private readonly enrollments: Enrollment[] = [];

  async create(userId: string, courseId: string): Promise<Enrollment> {
    const enrollment = new Enrollment(
      `enr-${this.enrollments.length + 1}`,
      userId,
      courseId,
      new Date('2026-12-01T10:00:00.000Z')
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
        e =>
          e.userId.getValue() === userId && e.courseId.getValue() === courseId
      ) ?? null
    );
  }

  async findByUserId(userId: string): Promise<Enrollment[]> {
    return this.enrollments.filter(e => e.userId.getValue() === userId);
  }
}

export class InMemoryLessonRepository implements LessonRepository {
  private readonly completions: { userId: string; lessonId: string }[] = [];

  constructor(private readonly lessons: Lesson[]) {}

  async getByCourseId(courseId: string): Promise<Lesson[]> {
    return this.lessons
      .filter(lesson => lesson.courseId === courseId)
      .sort((a, b) => a.order - b.order);
  }

  async findInCourse(
    courseId: string,
    lessonId: string
  ): Promise<Lesson | null> {
    return (
      this.lessons.find(
        lesson => lesson.id === lessonId && lesson.courseId === courseId
      ) ?? null
    );
  }

  async getCompletedLessonIds(
    userId: string,
    courseId: string
  ): Promise<string[]> {
    const courseLessonIds = new Set(
      this.lessons.filter(l => l.courseId === courseId).map(l => l.id)
    );
    return this.completions
      .filter(c => c.userId === userId && courseLessonIds.has(c.lessonId))
      .map(c => c.lessonId);
  }

  async markCompleted(userId: string, lessonId: string): Promise<void> {
    const exists = this.completions.some(
      c => c.userId === userId && c.lessonId === lessonId
    );
    if (!exists) this.completions.push({ userId, lessonId });
  }

  async countCompletedByCourse(
    userId: string,
    courseIds: string[]
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const courseId of courseIds) {
      const completed = await this.getCompletedLessonIds(userId, courseId);
      if (completed.length > 0) counts.set(courseId, completed.length);
    }
    return counts;
  }
}

export const buildCourse = (
  id: string,
  numberOfLessons: number,
  isActive = true
): Course =>
  Course.create(
    id,
    `Course ${id.slice(0, 4)}`,
    'A course used in tests',
    numberOfLessons,
    isActive
  );

export const buildLessons = (): Lesson[] => [
  Lesson.create(LESSON_2, COURSE_ID, 'Types', '# Types', 2),
  Lesson.create(LESSON_1, COURSE_ID, 'Introduction', '# Intro', 1),
  Lesson.create(LESSON_4, COURSE_ID, 'Generics', '# Generics', 4),
  Lesson.create(LESSON_3, COURSE_ID, 'Functions', '# Functions', 3),
  Lesson.create(
    OTHER_COURSE_LESSON,
    OTHER_COURSE_ID,
    'Other course',
    '# Other',
    1
  ),
];
