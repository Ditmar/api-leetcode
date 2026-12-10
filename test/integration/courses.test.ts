import { describe, expect, it } from 'vitest';
import { bearer, createCourse, createUser } from './support/factories';
import { useIntegrationContext } from './support/test-context';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

const courseShape = {
  id: expect.any(String),
  title: expect.any(String),
  description: expect.any(String),
  numberOfLessons: expect.any(Number),
  isActive: expect.any(Boolean),
  createdAt: expect.any(String),
};

describe('/api/courses', () => {
  const { prisma, api } = useIntegrationContext();

  describe('GET /', () => {
    it('lists courses with pagination (200)', async () => {
      await createCourse(prisma, { title: 'Algorithms 101' });
      await createCourse(prisma, { title: 'Graphs' });

      const res = await api().get('/api/courses');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: expect.arrayContaining([courseShape]),
        meta: { total: 2, page: 1, pageSize: 10, totalPages: 1 },
        pagination: { total: 2, page: 1, limit: 10, totalPages: 1 },
      });
    });

    it('filters by search and never lists inactive courses', async () => {
      await createCourse(prisma, { title: 'Algorithms 101' });
      await createCourse(prisma, {
        title: 'Graphs',
        description: 'Trees and paths.',
      });
      await createCourse(prisma, { title: 'Old course', isActive: false });

      // search looks in the title and the description, case insensitive
      const search = await api().get('/api/courses?search=GRAPH');
      expect(search.body.data.map((c: { title: string }) => c.title)).toEqual([
        'Graphs',
      ]);

      const all = await api().get('/api/courses?isActive=false');
      expect(
        all.body.data.map((c: { title: string }) => c.title)
      ).not.toContain('Old course');
    });

    it('sorts by title with orderBy=title', async () => {
      await createCourse(prisma, { title: 'B course' });
      await createCourse(prisma, { title: 'A course' });
      const res = await api().get('/api/courses?orderBy=title');
      expect(res.body.data.map((c: { title: string }) => c.title)).toEqual([
        'A course',
        'B course',
      ]);
    });

    it('paginates with page and limit', async () => {
      for (let i = 0; i < 3; i += 1)
        await createCourse(prisma, { title: `Course ${i}` });
      const res = await api().get('/api/courses?page=2&limit=2');
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.pagination).toEqual({
        total: 3,
        page: 2,
        limit: 2,
        totalPages: 2,
      });
    });

    it('answers 400 when isActive is not "true" or "false"', async () => {
      const res = await api().get('/api/courses?isActive=yes');
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /:id', () => {
    it('returns the course (200)', async () => {
      const course = await createCourse(prisma);
      const res = await api().get(`/api/courses/${course.id}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: { ...courseShape, id: course.id, updatedAt: expect.any(String) },
      });
    });

    it('answers 404 for an unknown id', async () => {
      const res = await api().get(`/api/courses/${MISSING_ID}`);
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('answers 400 for an id that is not a UUID', async () => {
      const res = await api().get('/api/courses/abc');
      expect(res.status).toBe(400);
    });
  });

  describe('POST /:id/enroll', () => {
    it('enrolls the logged-in user (201)', async () => {
      const user = await createUser(prisma);
      const course = await createCourse(prisma);

      const res = await api()
        .post(`/api/courses/${course.id}/enroll`)
        .set('Authorization', bearer(user));

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        success: true,
        data: { enrollmentId: expect.any(String) },
      });
      expect(
        await prisma.enrollment.count({
          where: { userId: user.id, courseId: course.id },
        })
      ).toBe(1);
    });

    it('answers 409 when the user enrolls twice, and keeps one enrollment', async () => {
      const user = await createUser(prisma);
      const course = await createCourse(prisma);
      await api()
        .post(`/api/courses/${course.id}/enroll`)
        .set('Authorization', bearer(user));

      const res = await api()
        .post(`/api/courses/${course.id}/enroll`)
        .set('Authorization', bearer(user));

      expect(res.status).toBe(409);
      expect(
        await prisma.enrollment.count({ where: { userId: user.id } })
      ).toBe(1);
    });

    it('answers 401 without a token', async () => {
      const course = await createCourse(prisma);
      const res = await api().post(`/api/courses/${course.id}/enroll`);
      expect(res.status).toBe(401);
    });

    it('answers 400 for an id that is not a UUID', async () => {
      const user = await createUser(prisma);
      const res = await api()
        .post('/api/courses/abc/enroll')
        .set('Authorization', bearer(user));
      expect(res.status).toBe(400);
    });

    // Today the use case does not check the course and the foreign key error becomes a 500.
    it.fails(
      'KNOWN BUG API-013: enrolling in an unknown course answers 404',
      async () => {
        const user = await createUser(prisma);
        const res = await api()
          .post(`/api/courses/${MISSING_ID}/enroll`)
          .set('Authorization', bearer(user));
        expect(res.status).toBe(404);
      }
    );
  });

  describe('GET /me/courses', () => {
    it('lists only the courses of the logged-in user (200)', async () => {
      const ana = await createUser(prisma);
      const bob = await createUser(prisma);
      const course = await createCourse(prisma);
      await api()
        .post(`/api/courses/${course.id}/enroll`)
        .set('Authorization', bearer(ana));

      const mine = await api()
        .get('/api/courses/me/courses')
        .set('Authorization', bearer(ana));
      const theirs = await api()
        .get('/api/courses/me/courses')
        .set('Authorization', bearer(bob));

      expect(mine.status).toBe(200);
      expect(mine.body.data).toEqual([
        expect.objectContaining({
          id: course.id,
          enrolledAt: expect.any(String),
        }),
      ]);
      expect(theirs.body.data).toEqual([]);
    });

    it('answers 401 without a token', async () => {
      const res = await api().get('/api/courses/me/courses');
      expect(res.status).toBe(401);
    });
  });
});
