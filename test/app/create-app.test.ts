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

describe('request validation', () => {
  it('accepts a login email that matches the existing domain rule', async () => {
    const { createApp } = await import('../../src/app');
    const dependencies = buildDependencies(new InMemoryCourseRepository([]));
    dependencies.controllers.auth.login = async (req, res) => {
      res.status(200).json({ email: req.body.email });
    };

    const response = await request(createApp(dependencies))
      .post('/api/auth/login')
      .send({ email: 'ana@equipo.c', password: 'secret' });

    expect(response.status).toBe(200);
    expect(response.body.email).toBe('ana@equipo.c');
  });

  it('lets the tests repository handle unrecognized sorting options', async () => {
    const { createApp } = await import('../../src/app');
    const dependencies = buildDependencies(new InMemoryCourseRepository([]));
    dependencies.controllers.tests.getTests = async (req, res) => {
      res.status(200).json(req.query);
    };

    const response = await request(createApp(dependencies)).get(
      '/api/tests?orderBy=legacy'
    );

    expect(response.status).toBe(200);
    expect(response.body.orderBy).toBe('legacy');
  });

  const invalidRequests = [
    ['/api/tests?page=abc', ['query.page']],
    ['/api/courses?orderBy=foo', ['query.orderBy']],
    [
      '/api/tests?page=0&limit=101&difficulty=UNKNOWN',
      ['query.page', 'query.limit', 'query.difficulty'],
    ],
  ] as const;

  it.each(invalidRequests)(
    'rejects %s before calling its controller',
    async (url, fields) => {
      const { createApp } = await import('../../src/app');
      const dependencies = buildDependencies(new InMemoryCourseRepository([]));
      const listCourses = vi.spyOn(
        dependencies.controllers.course,
        'getCourses'
      );
      const listTests = vi.fn();
      dependencies.controllers.tests.getTests = listTests;

      const response = await request(createApp(dependencies)).get(url);

      expect(response.status).toBe(400);
      expect(
        response.body.errors.map((error: { field: string }) => error.field)
      ).toEqual(fields);
      expect(listCourses).not.toHaveBeenCalled();
      expect(listTests).not.toHaveBeenCalled();
    }
  );

  it('passes parsed filters and default pagination to the course repository', async () => {
    const { createApp } = await import('../../src/app');
    const repository = new InMemoryCourseRepository([]);
    const getAll = vi.spyOn(repository, 'getAll');

    const response = await request(
      createApp(buildDependencies(repository))
    ).get('/api/courses?isActive=false&orderBy=title');

    expect(response.status).toBe(200);
    expect(getAll).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      isActive: false,
      orderBy: 'title',
    });
  });

  it('returns a specific validation message and preserves field errors for clients', async () => {
    const { createApp } = await import('../../src/app');
    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'invalid', password: 'secret' });

    const fields = [{ field: 'body.email', message: 'Invalid email format' }];
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Invalid email format',
      details: fields,
      success: false,
      error: 'Validation error',
      errors: fields,
    });
  });

  it('reports nested body errors along with path errors', async () => {
    const { createApp } = await import('../../src/app');
    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app)
      .post('/api/tests/invalid/submit')
      .set('x-user-id', 'test-user')
      .send({
        sessionId: 'invalid',
        answers: [{ questionId: 'invalid', code: 42 }],
      });

    expect(response.status).toBe(400);
    expect(
      response.body.errors.map((error: { field: string }) => error.field)
    ).toEqual([
      'params.id',
      'body.sessionId',
      'body.answers.0.questionId',
      'body.answers.0.code',
    ]);
  });
});
