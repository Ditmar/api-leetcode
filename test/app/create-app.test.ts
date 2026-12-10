import net from 'node:net';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AppDependencies } from '../../src/app';
import type { Controllers } from '../../src/container';
import { Course } from '../../src/course/domain/course';
import type {
  CourseRepository,
  GetCoursesParams,
  GetCoursesResult,
} from '../../src/course/domain/repository/course-repository';
import type { EnrollmentRepository } from '../../src/course/domain/repository/enrollment-repository';
import type { LessonRepository } from '../../src/course/domain/repository/lesson-repository';
import { CourseCompleteLesson } from '../../src/course/application/course-complete-lesson/course-complete-lesson';
import { CourseGetLessons } from '../../src/course/application/course-get-lessons/course-get-lessons';
import { CourseEnroll } from '../../src/course/application/course-enroll/course-enroll';
import { CourseGetAll } from '../../src/course/application/course-get-all/course-get-all';
import { CourseGetById } from '../../src/course/application/course-get-by-id/course-get-by-id';
import { CourseGetByUser } from '../../src/course/application/course-get-by-user/course-get-by-user';
import { ExpressCourseController } from '../../src/course/infrastructure/controller/express-course-controller';

class InMemoryCourseRepository implements CourseRepository {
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

// Controllers that a test does not call are never touched, so an empty
// object is enough to satisfy the type.
const unused = <T>(): T => ({}) as T;

const buildDependencies = (
  courseRepository: CourseRepository,
  checkDatabase: () => Promise<void> = async () => {}
): AppDependencies => {
  const enrollmentRepository = unused<EnrollmentRepository>();
  const lessonRepository = unused<LessonRepository>();

  const controllers: Controllers = {
    auth: unused<Controllers['auth']>(),
    tests: unused<Controllers['tests']>(),
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),
    course: new ExpressCourseController(
      new CourseGetAll(courseRepository),
      new CourseGetById(courseRepository),
      new CourseEnroll(enrollmentRepository),
      new CourseGetByUser(
        enrollmentRepository,
        courseRepository,
        lessonRepository
      ),
      new CourseGetLessons(
        courseRepository,
        enrollmentRepository,
        lessonRepository
      ),
      new CourseCompleteLesson(
        courseRepository,
        enrollmentRepository,
        lessonRepository
      )
    ),
  };

  return { controllers, checkDatabase };
};

describe('createApp', () => {
  it('importar createApp y crear la app no abre ningun puerto', async () => {
    const listen = vi.spyOn(net.Server.prototype, 'listen');

    try {
      const { createApp } = await import('../../src/app');
      createApp(buildDependencies(new InMemoryCourseRepository([])));

      expect(listen).not.toHaveBeenCalled();
    } finally {
      listen.mockRestore();
    }
  });

  it('usa el repositorio falso que recibe, sin base de datos', async () => {
    const { createApp } = await import('../../src/app');
    const repository = new InMemoryCourseRepository([
      Course.create('course-1', 'Intro a TypeScript', 'Tipos basicos', 5),
    ]);

    const response = await request(
      createApp(buildDependencies(repository))
    ).get('/api/courses');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      id: 'course-1',
      title: 'Intro a TypeScript',
    });
    expect(response.body.pagination.total).toBe(1);
  });

  it('/health/ready responde 200 cuando la base de datos responde', async () => {
    const { createApp } = await import('../../src/app');
    const app = createApp(
      buildDependencies(new InMemoryCourseRepository([]), async () => {})
    );

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready', database: 'connected' });
  });

  it("retorna { code: 'NOT_FOUND', message: 'Route not found' } sin propiedad path en un 404", async () => {
    const { createApp } = await import('../../src/app');    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app).get('/non-existent-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: 'NOT_FOUND',
      message: 'Route not found',
    });
    expect(response.body).not.toHaveProperty('path');
  });

  it('no filtra Secret12 en Pino cuando se envía {"password":Secret12} mal formado a express.json()', async () => {
    const { createApp } = await import('../../src/app');
    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app)
      .post('/api/courses')
      .set('Content-Type', 'application/json')
      .send('{"password":Secret12}');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: 'INVALID_JSON_PAYLOAD',
      message: 'Invalid JSON payload',
    });
  });


  it('/health/ready responde 503 cuando la base de datos no responde', async () => {
    const { createApp } = await import('../../src/app');
    const app = createApp(
      buildDependencies(new InMemoryCourseRepository([]), async () => {
        throw new Error('connection refused');
      })
    );

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'unavailable',
      database: 'disconnected',
    });
  });
});
