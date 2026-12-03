import { describe, expect, it } from 'vitest';
import { bearer, createProblem, createUser } from './support/factories';
import { useIntegrationContext } from './support/test-context';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

const summaryShape = {
  id: expect.any(String),
  slug: expect.any(String),
  title: expect.any(String),
  difficulty: expect.stringMatching(/^(EASY|MEDIUM|HARD)$/),
  tags: expect.any(Array),
  acceptanceRate: expect.any(Number),
  isActive: expect.any(Boolean),
};

const newProblem = (slug = 'add-two-numbers') => ({
  slug,
  title: 'Add Two Numbers',
  description: 'Add two numbers.',
  difficulty: 'MEDIUM',
  tags: ['Math'],
  constraints: ['1 <= a, b <= 100'],
  testCases: [
    { input: '1 2', expectedOutput: '3', isExample: true, order: 1 },
    { input: '5 5', expectedOutput: '10', isExample: false, order: 2 },
  ],
  starterCodes: [{ language: 'typescript', code: 'function add(a, b) {}' }],
});

describe('/api/problems', () => {
  const { prisma, api } = useIntegrationContext();

  describe('GET /', () => {
    it('lists problems with pagination meta (200)', async () => {
      await createProblem(prisma, { title: 'Two Sum' });
      await createProblem(prisma, {
        title: 'Valid Parentheses',
        difficulty: 'HARD',
        tags: ['Stack'],
      });

      const res = await api().get('/api/problems');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data[0]).toMatchObject(summaryShape);
      expect(res.body.meta).toEqual({
        page: 1,
        pageSize: 20,
        total: 2,
        totalPages: 1,
      });
    });

    it('filters by difficulty, tag and search', async () => {
      await createProblem(prisma, { title: 'Two Sum' });
      await createProblem(prisma, {
        title: 'Valid Parentheses',
        difficulty: 'HARD',
        tags: ['Stack'],
      });
      const titles = (body: { data: { title: string }[] }) =>
        body.data.map(p => p.title);

      expect(
        titles((await api().get('/api/problems?difficulty=HARD')).body)
      ).toEqual(['Valid Parentheses']);
      // The query parameter is `tag` (the Swagger doc still says `tags`).
      expect(titles((await api().get('/api/problems?tag=Stack')).body)).toEqual(
        ['Valid Parentheses']
      );
      expect(
        titles((await api().get('/api/problems?search=two')).body)
      ).toEqual(['Two Sum']);
    });

    it('paginates with page and pageSize', async () => {
      for (let i = 0; i < 3; i += 1) await createProblem(prisma);
      const res = await api().get('/api/problems?page=2&pageSize=2');
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.meta).toEqual({
        page: 2,
        pageSize: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it('answers 400 for an unknown difficulty', async () => {
      const res = await api().get('/api/problems?difficulty=IMPOSSIBLE');
      expect(res.status).toBe(400);
    });
  });

  describe('GET /tags', () => {
    it('returns every tag once (200)', async () => {
      await createProblem(prisma, { tags: ['Array', 'Hash Table'] });
      await createProblem(prisma, { tags: ['Array', 'Stack'] });

      const res = await api().get('/api/problems/tags');

      expect(res.status).toBe(200);
      expect([...res.body].sort()).toEqual(['Array', 'Hash Table', 'Stack']);
    });
  });

  describe('GET /stats', () => {
    it('returns totals for the logged-in user (200)', async () => {
      const user = await createUser(prisma);
      await createProblem(prisma);

      const res = await api()
        .get('/api/problems/stats')
        .set('Authorization', bearer(user));

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        total: 1,
        solved: 0,
        attempted: 0,
        unsolved: 1,
      });
    });

    it('answers 401 without a token', async () => {
      expect((await api().get('/api/problems/stats')).status).toBe(401);
    });
  });

  describe('GET /:id and /slug/:slug', () => {
    it('returns the detail with only the example test cases (200)', async () => {
      const problem = await createProblem(prisma);

      for (const path of [
        `/api/problems/${problem.id}`,
        `/api/problems/slug/${problem.slug}`,
      ]) {
        const res = await api().get(path);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
          ...summaryShape,
          id: problem.id,
          description: expect.any(String),
        });
        // API-016: hidden test cases never leave the API.
        expect(res.body.testCases).toHaveLength(1);
        expect(JSON.stringify(res.body)).not.toContain('[3,3]');
      }
    });

    it('answers 404 for an unknown id or slug', async () => {
      expect((await api().get(`/api/problems/${MISSING_ID}`)).status).toBe(404);
      expect(
        (await api().get('/api/problems/slug/does-not-exist')).status
      ).toBe(404);
    });
  });

  describe('POST / (create)', () => {
    it('creates the problem with its test cases and starter code (201)', async () => {
      const user = await createUser(prisma);

      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send(newProblem());

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        slug: 'add-two-numbers',
        difficulty: 'MEDIUM',
      });
      const stored = await prisma.problem.findUniqueOrThrow({
        where: { slug: 'add-two-numbers' },
        include: { testCases: true, starterCodes: true },
      });
      expect(stored.testCases).toHaveLength(2);
      expect(stored.starterCodes).toHaveLength(1);
    });

    it('answers 400 with the invalid fields', async () => {
      const user = await createUser(prisma);
      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send({ title: '' });
      expect(res.status).toBe(400);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toEqual(
        expect.arrayContaining(['slug', 'title', 'testCases'])
      );
    });

    it('answers 401 without a token', async () => {
      const res = await api().post('/api/problems').send(newProblem());
      expect(res.status).toBe(401);
      expect(await prisma.problem.count()).toBe(0);
    });
  });

  describe('PATCH /:id', () => {
    it('updates the problem (200)', async () => {
      const user = await createUser(prisma);
      const problem = await createProblem(prisma);

      const res = await api()
        .patch(`/api/problems/${problem.id}`)
        .set('Authorization', bearer(user))
        .send({ title: 'Two Sum II' });

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Two Sum II');
    });

    it('answers 404 for an unknown id and 401 without a token', async () => {
      const user = await createUser(prisma);
      const missing = await api()
        .patch(`/api/problems/${MISSING_ID}`)
        .set('Authorization', bearer(user))
        .send({ title: 'x' });
      expect(missing.status).toBe(404);

      const problem = await createProblem(prisma);
      expect(
        (await api().patch(`/api/problems/${problem.id}`).send({ title: 'x' }))
          .status
      ).toBe(401);
    });
  });

  describe('DELETE /:id', () => {
    it('soft-deletes the problem (204) and hides it from the list', async () => {
      const user = await createUser(prisma);
      const problem = await createProblem(prisma);

      const res = await api()
        .delete(`/api/problems/${problem.id}`)
        .set('Authorization', bearer(user));

      expect(res.status).toBe(204);
      expect(
        (await prisma.problem.findUniqueOrThrow({ where: { id: problem.id } }))
          .isActive
      ).toBe(false);
      const list = await api().get('/api/problems');
      expect(list.body.data.map((p: { id: string }) => p.id)).not.toContain(
        problem.id
      );
    });

    it('answers 401 without a token', async () => {
      const problem = await createProblem(prisma);
      expect((await api().delete(`/api/problems/${problem.id}`)).status).toBe(
        401
      );
    });
  });

  // API-026 (#80) adds roles. Today any logged-in user can create, change or delete
  // problems. Remove `.fails` when the write routes require ADMIN.
  it.fails(
    'KNOWN BUG API-026: a normal user cannot create problems',
    async () => {
      const user = await createUser(prisma);
      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send(newProblem());
      expect(res.status).toBe(403);
    }
  );
});
