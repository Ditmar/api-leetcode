import { describe, it, expect, beforeEach } from 'vitest';
import { CourseGetLessons } from '../../../src/course/application/course-get-lessons/course-get-lessons';
import { CourseCompleteLesson } from '../../../src/course/application/course-complete-lesson/course-complete-lesson';
import { CourseGetByUser } from '../../../src/course/application/course-get-by-user/course-get-by-user';
import { CourseNotFoundError } from '../../../src/course/domain/errors';
import {
  LessonNotFoundError,
  NotEnrolledError,
} from '../../../src/course/domain/errors/lesson-errors';
import {
  COURSE_ID,
  INACTIVE_COURSE_ID,
  LESSON_1,
  LESSON_2,
  LESSON_3,
  LESSON_4,
  OTHER_COURSE_ID,
  OTHER_COURSE_LESSON,
  OTHER_USER_ID,
  USER_ID,
  InMemoryCourseRepository,
  InMemoryEnrollmentRepository,
  InMemoryLessonRepository,
  buildCourse,
  buildLessons,
} from '../helpers/in-memory-repositories';

describe('course lessons', () => {
  let courses: InMemoryCourseRepository;
  let enrollments: InMemoryEnrollmentRepository;
  let lessons: InMemoryLessonRepository;
  let getLessons: CourseGetLessons;
  let completeLesson: CourseCompleteLesson;
  let getByUser: CourseGetByUser;

  beforeEach(() => {
    courses = new InMemoryCourseRepository([
      buildCourse(COURSE_ID, 4),
      buildCourse(OTHER_COURSE_ID, 1),
      buildCourse(INACTIVE_COURSE_ID, 0, false),
    ]);
    enrollments = new InMemoryEnrollmentRepository();
    lessons = new InMemoryLessonRepository(buildLessons());
    getLessons = new CourseGetLessons(courses, enrollments, lessons);
    completeLesson = new CourseCompleteLesson(courses, enrollments, lessons);
    getByUser = new CourseGetByUser(enrollments, courses, lessons);
  });

  describe('CourseGetLessons', () => {
    it('gives an enrolled user every lesson, in order', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      const result = await getLessons.execute(USER_ID, COURSE_ID);

      expect(result.enrolled).toBe(true);
      expect(result.totalLessons).toBe(4);
      expect(result.lessons.map(l => l.id)).toEqual([
        LESSON_1,
        LESSON_2,
        LESSON_3,
        LESSON_4,
      ]);
      expect(result.lessons[0]).toMatchObject({
        title: 'Introduction',
        content: '# Intro',
        order: 1,
        problemId: null,
        completed: false,
      });
    });

    it('gives a user who is not enrolled only the first lesson', async () => {
      const result = await getLessons.execute(USER_ID, COURSE_ID);

      expect(result.enrolled).toBe(false);
      expect(result.totalLessons).toBe(4);
      expect(result.lessons.map(l => l.id)).toEqual([LESSON_1]);
    });

    it('marks the lessons the user already completed', async () => {
      await enrollments.create(USER_ID, COURSE_ID);
      await completeLesson.execute(USER_ID, COURSE_ID, LESSON_2);

      const result = await getLessons.execute(USER_ID, COURSE_ID);

      expect(result.lessons.filter(l => l.completed).map(l => l.id)).toEqual([
        LESSON_2,
      ]);
    });

    it('does not show the progress of another user', async () => {
      await enrollments.create(USER_ID, COURSE_ID);
      await enrollments.create(OTHER_USER_ID, COURSE_ID);
      await completeLesson.execute(OTHER_USER_ID, COURSE_ID, LESSON_1);

      const result = await getLessons.execute(USER_ID, COURSE_ID);

      expect(result.lessons.some(l => l.completed)).toBe(false);
    });

    it('returns an empty list for a course without lessons', async () => {
      await enrollments.create(USER_ID, OTHER_COURSE_ID);
      const emptyLessons = new CourseGetLessons(
        courses,
        enrollments,
        new InMemoryLessonRepository([])
      );

      const result = await emptyLessons.execute(USER_ID, OTHER_COURSE_ID);

      expect(result).toEqual({ enrolled: true, totalLessons: 0, lessons: [] });
    });

    it('throws when the course does not exist or is inactive', async () => {
      await expect(
        getLessons.execute(USER_ID, '99999999-9999-4999-8999-999999999999')
      ).rejects.toBeInstanceOf(CourseNotFoundError);
      await expect(
        getLessons.execute(USER_ID, INACTIVE_COURSE_ID)
      ).rejects.toBeInstanceOf(CourseNotFoundError);
    });
  });

  describe('CourseCompleteLesson', () => {
    it('completes a lesson and returns the new progress', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      const result = await completeLesson.execute(USER_ID, COURSE_ID, LESSON_1);

      expect(result).toEqual({
        lessonId: LESSON_1,
        completed: true,
        progress: { completedLessons: 1, totalLessons: 4, percentage: 25 },
      });
    });

    it('is idempotent: completing the same lesson twice counts it once', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      await completeLesson.execute(USER_ID, COURSE_ID, LESSON_1);
      const second = await completeLesson.execute(USER_ID, COURSE_ID, LESSON_1);

      expect(second.progress).toEqual({
        completedLessons: 1,
        totalLessons: 4,
        percentage: 25,
      });
    });

    it('reaches 100% when all the lessons are completed', async () => {
      await enrollments.create(USER_ID, COURSE_ID);
      for (const lessonId of [LESSON_1, LESSON_2, LESSON_3, LESSON_4]) {
        await completeLesson.execute(USER_ID, COURSE_ID, lessonId);
      }

      const result = await completeLesson.execute(USER_ID, COURSE_ID, LESSON_4);

      expect(result.progress.percentage).toBe(100);
    });

    it('rejects a user who is not enrolled', async () => {
      await expect(
        completeLesson.execute(USER_ID, COURSE_ID, LESSON_1)
      ).rejects.toBeInstanceOf(NotEnrolledError);
    });

    it('rejects a lesson that belongs to another course', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      await expect(
        completeLesson.execute(USER_ID, COURSE_ID, OTHER_COURSE_LESSON)
      ).rejects.toBeInstanceOf(LessonNotFoundError);
    });

    it('rejects a lesson that does not exist', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      await expect(
        completeLesson.execute(
          USER_ID,
          COURSE_ID,
          'c0000099-0000-4000-8000-000000000099'
        )
      ).rejects.toBeInstanceOf(LessonNotFoundError);
    });

    it('throws when the course does not exist or is inactive', async () => {
      await expect(
        completeLesson.execute(USER_ID, INACTIVE_COURSE_ID, LESSON_1)
      ).rejects.toBeInstanceOf(CourseNotFoundError);
    });
  });

  describe('CourseGetByUser (my courses)', () => {
    it('returns 0% for an enrolled course without completed lessons', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      const result = await getByUser.execute(USER_ID);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: COURSE_ID,
        numberOfLessons: 4,
        completedLessons: 0,
        progressPercentage: 0,
      });
    });

    it('returns the progress percentage of each enrolled course', async () => {
      await enrollments.create(USER_ID, COURSE_ID);
      await enrollments.create(USER_ID, OTHER_COURSE_ID);
      await completeLesson.execute(USER_ID, COURSE_ID, LESSON_1);
      await completeLesson.execute(USER_ID, COURSE_ID, LESSON_2);
      await completeLesson.execute(
        USER_ID,
        OTHER_COURSE_ID,
        OTHER_COURSE_LESSON
      );

      const result = await getByUser.execute(USER_ID);
      const byId = new Map(result.map(course => [course.id, course]));

      expect(byId.get(COURSE_ID)).toMatchObject({
        numberOfLessons: 4,
        completedLessons: 2,
        progressPercentage: 50,
      });
      expect(byId.get(OTHER_COURSE_ID)).toMatchObject({
        numberOfLessons: 1,
        completedLessons: 1,
        progressPercentage: 100,
      });
    });

    it('returns 0% for a course that has no lessons', async () => {
      await enrollments.create(USER_ID, INACTIVE_COURSE_ID);

      const result = await getByUser.execute(USER_ID);

      expect(result[0]).toMatchObject({
        numberOfLessons: 0,
        completedLessons: 0,
        progressPercentage: 0,
      });
    });

    it('keeps returning an empty list when the user has no enrollments', async () => {
      expect(await getByUser.execute(USER_ID)).toEqual([]);
    });
  });
});
