import net from 'node:net';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { config } from '@config';

import type { AppDependencies } from '../../src/app';
import type { Controllers } from '../../src/container';

import { Course } from '../../src/course/domain/course';
import { Enrollment } from '../../src/course/domain/enrollment';
import { AlreadyEnrolledError } from '../../src/course/domain/errors';

import type {
  CourseRepository,
  GetCoursesParams,
  GetCoursesResult,
} from '../../src/course/domain/repository/course-repository';

import type { EnrollmentRepository } from '../../src/course/domain/repository/enrollment-repository';

import { CourseEnroll } from '../../src/course/application/course-enroll/course-enroll';
import { CourseGetAll } from '../../src/course/application/course-get-all/course-get-all';
import { CourseGetById } from '../../src/course/application/course-get-by-id/course-get-by-id';
import { CourseGetByUser } from '../../src/course/application/course-get-by-user/course-get-by-user';
import { CourseUnenroll } from '../../src/course/application/course-unenroll/course-unenroll';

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

class InMemoryEnrollmentRepository implements EnrollmentRepository {
  constructor(private readonly enrollments: Enrollment[] = []) {}

  async create(userId: string, courseId: string): Promise<Enrollment> {
    const existing = this.enrollments.find(
      enrollment =>
        enrollment.userId.getValue() === userId &&
        enrollment.courseId.getValue() === courseId
    );

    if (existing) {
      throw new AlreadyEnrolledError(userId, courseId);
    }

    const enrollment = new Enrollment(
      randomUUID(),
      userId,
      courseId,
      new Date()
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
        enrollment =>
          enrollment.userId.getValue() === userId &&
          enrollment.courseId.getValue() === courseId
      ) ?? null
    );
  }

  async findByUserId(userId: string): Promise<Enrollment[]> {
    return this.enrollments.filter(
      enrollment => enrollment.userId.getValue() === userId
    );
  }

  async delete(userId: string, courseId: string): Promise<boolean> {
    const index = this.enrollments.findIndex(
      enrollment =>
        enrollment.userId.getValue() === userId &&
        enrollment.courseId.getValue() === courseId
    );

    if (index === -1) {
      return false;
    }

    this.enrollments.splice(index, 1);
    return true;
  }
}

const unused = <T>(): T => ({}) as T;

const buildDependencies = (
  courseRepository: CourseRepository,
  checkDatabase: () => Promise<void> = async () => {},
  enrollmentRepository: EnrollmentRepository =
    new InMemoryEnrollmentRepository()
): AppDependencies => {
  const controllers: Controllers = {
    auth: unused<Controllers['auth']>(),
    tests: unused<Controllers['tests']>(),
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),

    course: new ExpressCourseController(
      new CourseGetAll(courseRepository),
      new CourseGetById(courseRepository),
      new CourseEnroll(courseRepository, enrollmentRepository),
      new CourseGetByUser(enrollmentRepository, courseRepository),
      new CourseUnenroll(enrollmentRepository)
    ),
  };

  return { controllers, checkDatabase };
};

const userId = '22222222-2222-4222-8222-222222222222';
const courseId = '11111111-1111-4111-8111-111111111111';

const createToken = (id: string = userId): string =>
  jwt.sign(
    { id, email: 'test@example.com' },
    config.JWT.secret,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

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

  it('GET /api/users/me/courses rechaza solicitudes sin token', async () => {
    const { createApp } = await import('../../src/app');

    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app).get('/api/users/me/courses');

    expect(response.status).toBe(401);
  });

  it('GET /api/users/me/courses devuelve los cursos inscritos del usuario', async () => {
    const { createApp } = await import('../../src/app');

    const course = Course.create(
      courseId,
      'Introduccion a TypeScript',
      'Curso de prueba',
      5
    );

    const enrollmentRepository = new InMemoryEnrollmentRepository([
      new Enrollment(
        randomUUID(),
        userId,
        courseId,
        new Date('2026-12-01T10:00:00.000Z')
      ),
    ]);

    const app = createApp(
      buildDependencies(
        new InMemoryCourseRepository([course]),
        async () => {},
        enrollmentRepository
      )
    );

    const response = await request(app)
      .get('/api/users/me/courses')
      .set('Authorization', `Bearer ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      id: courseId,
      title: 'Introduccion a TypeScript',
    });
  });

  it('DELETE /api/courses/:id/enroll rechaza solicitudes sin token', async () => {
    const { createApp } = await import('../../src/app');

    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app).delete(
      `/api/courses/${courseId}/enroll`
    );

    expect(response.status).toBe(401);
  });

  it('DELETE /api/courses/:id/enroll elimina una inscripcion existente', async () => {
    const { createApp } = await import('../../src/app');

    const course = Course.create(
      courseId,
      'Introduccion a TypeScript',
      'Curso de prueba',
      5
    );

    const enrollmentRepository = new InMemoryEnrollmentRepository([
      new Enrollment(randomUUID(), userId, courseId, new Date()),
    ]);

    const app = createApp(
      buildDependencies(
        new InMemoryCourseRepository([course]),
        async () => {},
        enrollmentRepository
      )
    );

    const response = await request(app)
      .delete(`/api/courses/${courseId}/enroll`)
      .set('Authorization', `Bearer ${createToken()}`);

    expect(response.status).toBe(200);

    const remaining = await enrollmentRepository.findByUserAndCourse(
      userId,
      courseId
    );

    expect(remaining).toBeNull();
  });

  it('DELETE /api/courses/:id/enroll devuelve 404 si no existe la inscripcion', async () => {
    const { createApp } = await import('../../src/app');

    const app = createApp(buildDependencies(new InMemoryCourseRepository([])));

    const response = await request(app)
      .delete(`/api/courses/${courseId}/enroll`)
      .set('Authorization', `Bearer ${createToken()}`);

    expect(response.status).toBe(404);
  });

  it('maneja dos solicitudes simultaneas de inscripcion: una 201 y otra 409', async () => {
    const { createApp } = await import('../../src/app');

    const course = Course.create(
      courseId,
      'Introduccion a TypeScript',
      'Curso de prueba',
      5
    );

    const enrollmentRepository = new InMemoryEnrollmentRepository();

    const app = createApp(
      buildDependencies(
        new InMemoryCourseRepository([course]),
        async () => {},
        enrollmentRepository
      )
    );

    const sendEnrollmentRequest = () =>
      request(app)
        .post(`/api/courses/${courseId}/enroll`)
        .set('Authorization', `Bearer ${createToken()}`);

    const responses = await Promise.all([
      sendEnrollmentRequest(),
      sendEnrollmentRequest(),
    ]);

    expect(responses.map(response => response.status).sort()).toEqual([
      201,
      409,
    ]);

    const enrollment = await enrollmentRepository.findByUserAndCourse(
      userId,
      courseId
    );

    expect(enrollment).not.toBeNull();
  });
});
