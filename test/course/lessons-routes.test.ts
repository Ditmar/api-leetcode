import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { config } from '@config';
import { createApp } from '../../src/app';
import type { Controllers } from '../../src/container';
import { CourseCompleteLesson } from '../../src/course/application/course-complete-lesson/course-complete-lesson';
import { CourseEnroll } from '../../src/course/application/course-enroll/course-enroll';
import { CourseGetAll } from '../../src/course/application/course-get-all/course-get-all';
import { CourseGetById } from '../../src/course/application/course-get-by-id/course-get-by-id';
import { CourseGetByUser } from '../../src/course/application/course-get-by-user/course-get-by-user';
import { CourseGetLessons } from '../../src/course/application/course-get-lessons/course-get-lessons';
import { ExpressCourseController } from '../../src/course/infrastructure/controller/express-course-controller';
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
} from './helpers/in-memory-repositories';

const tokenFor = (userId: string) =>
  jwt.sign({ id: userId, email: `${userId}@mail.com` }, config.JWT.secret, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });

describe('course lessons routes', () => {
  let enrollments: InMemoryEnrollmentRepository;
  let app: ReturnType<typeof createApp>;

  const get = (path: string, userId = USER_ID) =>
    request(app)
      .get(path)
      .set('Authorization', `Bearer ${tokenFor(userId)}`);
  const post = (path: string, userId = USER_ID) =>
    request(app)
      .post(path)
      .set('Authorization', `Bearer ${tokenFor(userId)}`);

  beforeEach(() => {
    const courses = new InMemoryCourseRepository([
      buildCourse(COURSE_ID, 4),
      buildCourse(OTHER_COURSE_ID, 1),
      buildCourse(INACTIVE_COURSE_ID, 0, false),
    ]);
    enrollments = new InMemoryEnrollmentRepository();
    const lessons = new InMemoryLessonRepository(buildLessons());

    const controllers = {
      course: new ExpressCourseController(
        new CourseGetAll(courses),
        new CourseGetById(courses),
        new CourseEnroll(enrollments),
        new CourseGetByUser(enrollments, courses, lessons),
        new CourseGetLessons(courses, enrollments, lessons),
        new CourseCompleteLesson(courses, enrollments, lessons)
      ),
    } as unknown as Controllers;

    app = createApp({ controllers, checkDatabase: async () => {} });
  });

  describe('GET /api/courses/:id/lessons', () => {
    it('requires a token', async () => {
      const res = await request(app).get(`/api/courses/${COURSE_ID}/lessons`);

      expect(res.status).toBe(401);
    });

    it('returns 400 for an invalid course ID', async () => {
      const res = await get('/api/courses/not-a-uuid/lessons');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(
        res.body.errors.map((error: { field: string }) => error.field)
      ).toEqual(['params.id']);
    });

    it('returns 404 for a course that does not exist or is inactive', async () => {
      const missing = await get(
        '/api/courses/99999999-9999-4999-8999-999999999999/lessons'
      );
      const inactive = await get(`/api/courses/${INACTIVE_COURSE_ID}/lessons`);

      expect(missing.status).toBe(404);
      expect(inactive.status).toBe(404);
    });

    it('shows only the first lesson to a user who is not enrolled', async () => {
      const res = await get(`/api/courses/${COURSE_ID}/lessons`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.map((l: { id: string }) => l.id)).toEqual([
        LESSON_1,
      ]);
      expect(res.body.meta).toEqual({ enrolled: false, totalLessons: 4 });
    });

    it('shows every lesson, in order, to an enrolled user', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      const res = await get(`/api/courses/${COURSE_ID}/lessons`);

      expect(res.status).toBe(200);
      expect(res.body.data.map((l: { id: string }) => l.id)).toEqual([
        LESSON_1,
        LESSON_2,
        LESSON_3,
        LESSON_4,
      ]);
      expect(res.body.meta).toEqual({ enrolled: true, totalLessons: 4 });
    });
  });

  describe('POST /api/courses/:id/lessons/:lessonId/complete', () => {
    it('requires a token', async () => {
      const res = await request(app).post(
        `/api/courses/${COURSE_ID}/lessons/${LESSON_1}/complete`
      );

      expect(res.status).toBe(401);
    });

    it('reports both invalid IDs in the same response', async () => {
      const res = await post('/api/courses/invalid/lessons/abc/complete');

      expect(res.status).toBe(400);
      expect(
        res.body.errors.map((error: { field: string }) => error.field)
      ).toEqual(['params.id', 'params.lessonId']);
    });

    it('returns 403 when the user is not enrolled', async () => {
      const res = await post(
        `/api/courses/${COURSE_ID}/lessons/${LESSON_1}/complete`
      );

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('returns 404 for a lesson of another course', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      const res = await post(
        `/api/courses/${COURSE_ID}/lessons/${OTHER_COURSE_LESSON}/complete`
      );

      expect(res.status).toBe(404);
    });

    it('returns 404 for a course that does not exist', async () => {
      const res = await post(
        `/api/courses/99999999-9999-4999-8999-999999999999/lessons/${LESSON_1}/complete`
      );

      expect(res.status).toBe(404);
    });

    it('completes a lesson, returns the progress and shows it in the lessons list', async () => {
      await enrollments.create(USER_ID, COURSE_ID);

      const completed = await post(
        `/api/courses/${COURSE_ID}/lessons/${LESSON_1}/complete`
      );
      const again = await post(
        `/api/courses/${COURSE_ID}/lessons/${LESSON_1}/complete`
      );
      const list = await get(`/api/courses/${COURSE_ID}/lessons`);

      expect(completed.status).toBe(200);
      expect(completed.body.data).toEqual({
        lessonId: LESSON_1,
        completed: true,
        progress: { completedLessons: 1, totalLessons: 4, percentage: 25 },
      });
      expect(again.status).toBe(200);
      expect(again.body.data.progress.completedLessons).toBe(1);
      expect(
        list.body.data
          .filter((l: { completed: boolean }) => l.completed)
          .map((l: { id: string }) => l.id)
      ).toEqual([LESSON_1]);
    });
  });

  describe('GET /api/courses/me/courses', () => {
    it('returns the progress percentage and the real number of lessons', async () => {
      await enrollments.create(USER_ID, COURSE_ID);
      await post(`/api/courses/${COURSE_ID}/lessons/${LESSON_1}/complete`);
      await post(`/api/courses/${COURSE_ID}/lessons/${LESSON_2}/complete`);

      const res = await get('/api/courses/me/courses');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        id: COURSE_ID,
        numberOfLessons: 4,
        completedLessons: 2,
        progressPercentage: 50,
      });
    });

    it('does not mix the progress of two users', async () => {
      await enrollments.create(USER_ID, COURSE_ID);
      await enrollments.create(OTHER_USER_ID, COURSE_ID);
      await post(
        `/api/courses/${COURSE_ID}/lessons/${LESSON_1}/complete`,
        OTHER_USER_ID
      );

      const res = await get('/api/courses/me/courses');

      expect(res.body.data[0].progressPercentage).toBe(0);
    });
  });
});
