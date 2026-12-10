import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { config } from '@config';
import type { AppDependencies } from '../../src/app';
import type { Controllers } from '../../src/container';
import { ManageCompanies } from '../../src/admin/application/manage-companies';
import { ManageCourses } from '../../src/admin/application/manage-courses';
import { ManageTags } from '../../src/admin/application/manage-tags';
import { AdminController } from '../../src/admin/infrastructure/controllers/admin.controller';
import {
  FakeCompanyRepository,
  FakeCourseRepository,
  FakeTagRepository,
} from './fake-admin-repositories';

// Only the admin controller is called in these tests.
const unused = <T>(): T => ({}) as T;

const token = (role: 'USER' | 'ADMIN') =>
  `Bearer ${jwt.sign(
    { id: 'user-1', email: 'someone@test.dev', role },
    config.JWT.secret,
    { algorithm: 'HS256', expiresIn: 3600 }
  )}`;
const ADMIN = token('ADMIN');
const USER = token('USER');
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let tags: FakeTagRepository;
let companies: FakeCompanyRepository;
let courses: FakeCourseRepository;
let api: () => ReturnType<typeof request>;

beforeEach(async () => {
  tags = new FakeTagRepository();
  companies = new FakeCompanyRepository();
  courses = new FakeCourseRepository();
  const controllers: Controllers = {
    auth: unused<Controllers['auth']>(),
    course: unused<Controllers['course']>(),
    tests: unused<Controllers['tests']>(),
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),
    explore: unused<Controllers['explore']>(),
    admin: new AdminController(
      new ManageTags(tags),
      new ManageCompanies(companies),
      new ManageCourses(courses)
    ),
  };
  const deps: AppDependencies = { controllers, checkDatabase: async () => {} };
  const { createApp } = await import('../../src/app');
  const app = createApp(deps);
  api = () => request(app);
});

describe('admin routes: access (API-034)', () => {
  const routes: [method: 'get' | 'post' | 'patch' | 'delete', path: string][] =
    ['tags', 'companies', 'courses'].flatMap(resource => [
      ['get', `/api/admin/${resource}`] as const,
      ['get', `/api/admin/${resource}/${MISSING_ID}`] as const,
      ['post', `/api/admin/${resource}`] as const,
      ['patch', `/api/admin/${resource}/${MISSING_ID}`] as const,
      ['delete', `/api/admin/${resource}/${MISSING_ID}`] as const,
    ]);

  it.each(routes)('%s %s answers 401 without a token', async (method, path) => {
    const response = await api()[method](path);
    expect(response.status).toBe(401);
  });

  it.each(routes)(
    '%s %s answers 403 for a normal user',
    async (method, path) => {
      const response = await api()[method](path).set('Authorization', USER);
      expect(response.status).toBe(403);
    }
  );

  it('answers 401 for an invalid token', async () => {
    const response = await api()
      .get('/api/admin/tags')
      .set('Authorization', 'Bearer not-a-token');
    expect(response.status).toBe(401);
  });
});

describe('admin routes: tags', () => {
  it('creates, lists, renames and deletes a tag', async () => {
    const created = await api()
      .post('/api/admin/tags')
      .set('Authorization', ADMIN)
      .send({ name: '  Graph  ' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: 'Graph', problemCount: 0 });
    const id = created.body.data.id;

    const list = await api()
      .get('/api/admin/tags?search=gra')
      .set('Authorization', ADMIN);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta).toEqual({
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
    });

    const renamed = await api()
      .patch(`/api/admin/tags/${id}`)
      .set('Authorization', ADMIN)
      .send({ name: 'Graphs' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.name).toBe('Graphs');

    const deleted = await api()
      .delete(`/api/admin/tags/${id}`)
      .set('Authorization', ADMIN);
    expect(deleted.status).toBe(204);
    expect(tags.rows).toHaveLength(0);
  });

  it('answers 409 TAG_NAME_TAKEN for a name that exists in another case', async () => {
    tags.seed('Array');
    const response = await api()
      .post('/api/admin/tags')
      .set('Authorization', ADMIN)
      .send({ name: 'array' });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('TAG_NAME_TAKEN');
  });

  it('answers 409 TAG_IN_USE when problems use the tag', async () => {
    const tag = tags.seed('Array', 3);
    const response = await api()
      .delete(`/api/admin/tags/${tag.id}`)
      .set('Authorization', ADMIN);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      code: 'TAG_IN_USE',
      details: { problemCount: 3 },
    });
    expect(tags.rows).toHaveLength(1);
  });

  it('answers 400 for an empty name or unknown fields', async () => {
    const response = await api()
      .post('/api/admin/tags')
      .set('Authorization', ADMIN)
      .send({ name: ' ', color: 'red' });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(response.body.details)).toEqual(
      expect.arrayContaining(['name'])
    );
  });

  it('answers 404 TAG_NOT_FOUND and 400 for an id that is not a UUID', async () => {
    const missing = await api()
      .get(`/api/admin/tags/${MISSING_ID}`)
      .set('Authorization', ADMIN);
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('TAG_NOT_FOUND');

    const badId = await api()
      .get('/api/admin/tags/123')
      .set('Authorization', ADMIN);
    expect(badId.status).toBe(400);
    expect(badId.body.details).toHaveProperty('id');
  });
});

describe('admin routes: companies', () => {
  it('creates a company with a logo and updates it', async () => {
    const created = await api()
      .post('/api/admin/companies')
      .set('Authorization', ADMIN)
      .send({ name: 'Acme', logo: 'https://cdn.test/acme.png' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'Acme',
      logo: 'https://cdn.test/acme.png',
      testCount: 0,
    });

    const updated = await api()
      .patch(`/api/admin/companies/${created.body.data.id}`)
      .set('Authorization', ADMIN)
      .send({ logo: null });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ name: 'Acme', logo: null });
  });

  it('answers 400 for a logo that is not a URL and for an empty update', async () => {
    const company = companies.seed('Acme');
    const badLogo = await api()
      .post('/api/admin/companies')
      .set('Authorization', ADMIN)
      .send({ name: 'Acme', logo: 'acme.png' });
    expect(badLogo.status).toBe(400);
    expect(badLogo.body.details).toHaveProperty('logo');

    const empty = await api()
      .patch(`/api/admin/companies/${company.id}`)
      .set('Authorization', ADMIN)
      .send({});
    expect(empty.status).toBe(400);
  });

  it('deletes a company without tests and refuses one with tests', async () => {
    const free = companies.seed('Free');
    const used = companies.seed('Used', 2);

    const ok = await api()
      .delete(`/api/admin/companies/${free.id}`)
      .set('Authorization', ADMIN);
    expect(ok.status).toBe(204);

    const refused = await api()
      .delete(`/api/admin/companies/${used.id}`)
      .set('Authorization', ADMIN);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('COMPANY_IN_USE');
    expect(companies.rows.map(c => c.name)).toEqual(['Used']);
  });
});

describe('admin routes: courses', () => {
  it('creates a course and reads it', async () => {
    const created = await api()
      .post('/api/admin/courses')
      .set('Authorization', ADMIN)
      .send({ title: 'Graphs', description: 'BFS and DFS' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      title: 'Graphs',
      description: 'BFS and DFS',
      isActive: true,
    });

    const read = await api()
      .get(`/api/admin/courses/${created.body.data.id}`)
      .set('Authorization', ADMIN);
    expect(read.status).toBe(200);
    expect(read.body.data.title).toBe('Graphs');
  });

  it('soft deletes a course and restores it with PATCH', async () => {
    const course = courses.seed('Graphs', 5);

    const deleted = await api()
      .delete(`/api/admin/courses/${course.id}`)
      .set('Authorization', ADMIN);
    expect(deleted.status).toBe(204);
    expect(courses.rows[0]).toMatchObject({ isActive: false });

    const list = await api()
      .get('/api/admin/courses')
      .set('Authorization', ADMIN);
    expect(list.body.data[0]).toMatchObject({ id: course.id, isActive: false });

    const restored = await api()
      .patch(`/api/admin/courses/${course.id}`)
      .set('Authorization', ADMIN)
      .send({ isActive: true });
    expect(restored.status).toBe(200);
    expect(restored.body.data.isActive).toBe(true);
  });

  it('answers 400 for a short title and 404 for a missing course', async () => {
    const short = await api()
      .post('/api/admin/courses')
      .set('Authorization', ADMIN)
      .send({ title: 'ab', description: 'x' });
    expect(short.status).toBe(400);
    expect(short.body.details).toHaveProperty('title');

    const missing = await api()
      .delete(`/api/admin/courses/${MISSING_ID}`)
      .set('Authorization', ADMIN);
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('COURSE_NOT_FOUND');
  });

  it('answers 400 for invalid pagination', async () => {
    const response = await api()
      .get('/api/admin/courses?pageSize=500')
      .set('Authorization', ADMIN);
    expect(response.status).toBe(400);
    expect(response.body.details).toHaveProperty('pageSize');
  });
});
