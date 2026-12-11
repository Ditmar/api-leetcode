import { describe, expect, it } from 'vitest';
import {
  bearer,
  createProblem,
  createProblemSubmission,
  createUser,
  EXAMPLE_OUTPUT,
  HIDDEN_OUTPUT,
  signAccessToken,
} from './support/factories';
import { useIntegrationContext } from './support/test-context';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

const summaryShape = {
  id: expect.any(String),
  number: expect.any(Number),
  slug: expect.any(String),
  title: expect.any(String),
  difficulty: expect.stringMatching(/^(easy|medium|hard)$/),
  tags: expect.any(Array),
  acceptanceRate: expect.any(Number),
  status: expect.stringMatching(/^(solved|attempted|unsolved)$/),
};

const errorShape = (code: string) => ({ code, message: expect.any(String) });

const newProblem = (slug = 'add-two-numbers') => ({
  slug,
  title: 'Add Two Numbers',
  description: 'Return **a + b**.',
  difficulty: 'medium',
  tags: ['Math', ' math ', 'Simulation'],
  constraints: ['1 <= a, b <= 100'],
  functionName: 'add',
  testCases: [
    { input: [1, 2], expectedOutput: 3, isExample: true, order: 1 },
    { input: [5, 5], expectedOutput: 10, order: 2 },
  ],
  starterCodes: [
    { language: 'typescript', code: 'function add(a: number, b: number) {}' },
    { language: 'python', code: 'def add(a, b):\n    pass' },
  ],
});

/** Response JSON must never carry what only the judge may see (API-016). */
function expectNoSecrets(body: unknown) {
  const json = JSON.stringify(body);
  expect(json).not.toContain('expectedOutput');
  expect(json).not.toContain(HIDDEN_OUTPUT);
  expect(json).not.toContain(EXAMPLE_OUTPUT);
  expect(json).not.toContain('[[3,3],6]');
  expect(json).not.toContain('isHidden');
}

describe('/api/problems (API-029)', () => {
  const { prisma, api } = useIntegrationContext();
  const titles = (body: { data: { title: string }[] }) =>
    body.data.map(p => p.title);

  describe('GET /', () => {
    it('lists visible problems ordered by number, with meta (200)', async () => {
      await createProblem(prisma, { title: 'Two Sum' });
      await createProblem(prisma, {
        title: 'Valid Parentheses',
        difficulty: 'HARD',
      });
      await createProblem(prisma, { title: 'Draft', isPublished: false });
      await createProblem(prisma, { title: 'Deleted', isActive: false });

      const res = await api().get('/api/problems');

      expect(res.status).toBe(200);
      expect(titles(res.body)).toEqual(['Two Sum', 'Valid Parentheses']);
      expect(res.body.data[0]).toEqual(summaryShape);
      expect(res.body.data[0].number).toBeLessThan(res.body.data[1].number);
      expect(res.body.data[1].difficulty).toBe('hard');
      expect(res.body.meta).toEqual({
        page: 1,
        pageSize: 20,
        total: 2,
        totalPages: 1,
      });
      expectNoSecrets(res.body);
    });

    it('filters by difficulty (any case), tag and search', async () => {
      await createProblem(prisma, { title: 'Two Sum' });
      await createProblem(prisma, {
        title: 'Valid Parentheses',
        difficulty: 'HARD',
        tags: ['Stack'],
      });

      expect(
        titles((await api().get('/api/problems?difficulty=hard')).body)
      ).toEqual(['Valid Parentheses']);
      expect(
        titles((await api().get('/api/problems?difficulty=HARD')).body)
      ).toEqual(['Valid Parentheses']);
      expect(titles((await api().get('/api/problems?tag=stack')).body)).toEqual(
        ['Valid Parentheses']
      );
      expect(
        titles((await api().get('/api/problems?search=TWO')).body)
      ).toEqual(['Two Sum']);
    });

    it('paginates with page and pageSize', async () => {
      for (let i = 0; i < 3; i += 1)
        await createProblem(prisma, { title: `P${i}` });
      const res = await api().get('/api/problems?page=2&pageSize=2');
      expect(res.status).toBe(200);
      expect(titles(res.body)).toEqual(['P2']);
      expect(res.body.meta).toEqual({
        page: 2,
        pageSize: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it.each([
      ['difficulty=IMPOSSIBLE', 'difficulty'],
      ['status=done', 'status'],
      ['page=0', 'page'],
      ['pageSize=101', 'pageSize'],
      ['pageSize=abc', 'pageSize'],
    ])('answers 400 VALIDATION_ERROR for %s', async (query, field) => {
      const res = await api().get(`/api/problems?${query}`);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        ...errorShape('VALIDATION_ERROR'),
        details: { [field]: expect.any(String) },
      });
    });

    it("adds the logged-in user's status and filters by it", async () => {
      const user = await createUser(prisma);
      const solved = await createProblem(prisma, { title: 'Solved' });
      const attempted = await createProblem(prisma, { title: 'Attempted' });
      await createProblem(prisma, { title: 'Untouched' });
      await createProblemSubmission(prisma, user.id, solved.id, 'wrong_answer');
      await createProblemSubmission(prisma, user.id, solved.id, 'accepted');
      await createProblemSubmission(
        prisma,
        user.id,
        attempted.id,
        'wrong_answer'
      );

      const all = await api()
        .get('/api/problems')
        .set('Authorization', bearer(user));
      expect(
        all.body.data.map((p: { title: string; status: string }) => [
          p.title,
          p.status,
        ])
      ).toEqual([
        ['Solved', 'solved'],
        ['Attempted', 'attempted'],
        ['Untouched', 'unsolved'],
      ]);

      for (const [status, expected] of [
        ['solved', ['Solved']],
        ['attempted', ['Attempted']],
        ['unsolved', ['Untouched']],
      ] as const) {
        const res = await api()
          .get(`/api/problems?status=${status}`)
          .set('Authorization', bearer(user));
        expect(titles(res.body)).toEqual(expected);
        expect(res.body.meta.total).toBe(expected.length);
      }
    });

    it("never shows another user's progress", async () => {
      const ana = await createUser(prisma);
      const bob = await createUser(prisma);
      const problem = await createProblem(prisma);
      await createProblemSubmission(prisma, ana.id, problem.id, 'accepted');

      const res = await api()
        .get('/api/problems')
        .set('Authorization', bearer(bob));

      expect(res.body.data[0].status).toBe('unsolved');
    });

    it('anonymous users see every problem as unsolved', async () => {
      await createProblem(prisma, { title: 'Two Sum' });

      const list = await api().get('/api/problems');
      expect(list.body.data[0].status).toBe('unsolved');
      expect((await api().get('/api/problems?status=solved')).body).toEqual({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });
      expect(
        titles((await api().get('/api/problems?status=unsolved')).body)
      ).toEqual(['Two Sum']);
    });

    it('answers 401 when a token is sent but expired (the BFF can refresh)', async () => {
      const user = await createUser(prisma);
      const expired = signAccessToken(user.id, user.email, { expiresIn: -10 });
      const res = await api()
        .get('/api/problems')
        .set('Authorization', `Bearer ${expired}`);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /tags', () => {
    it('returns the tags of visible problems once, sorted (200)', async () => {
      await createProblem(prisma, { tags: ['Hash Table', 'Array'] });
      await createProblem(prisma, { tags: ['Array', 'Stack'] });
      await createProblem(prisma, {
        tags: ['Secret Draft Tag'],
        isPublished: false,
      });

      const res = await api().get('/api/problems/tags');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: ['Array', 'Hash Table', 'Stack'] });
    });
  });

  describe('GET /stats', () => {
    it('is public: totals by difficulty without user progress (200)', async () => {
      await createProblem(prisma);
      await createProblem(prisma, { difficulty: 'HARD' });
      await createProblem(prisma, { isPublished: false });

      const res = await api().get('/api/problems/stats');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: { total: 2, byDifficulty: { easy: 1, medium: 0, hard: 1 } },
      });
    });

    it('adds solved, attempted and unsolved for the logged-in user, counting problems once', async () => {
      const user = await createUser(prisma);
      const a = await createProblem(prisma);
      const b = await createProblem(prisma);
      await createProblem(prisma);
      await createProblemSubmission(prisma, user.id, a.id, 'accepted');
      await createProblemSubmission(prisma, user.id, a.id, 'accepted');
      await createProblemSubmission(prisma, user.id, b.id, 'wrong_answer');
      await createProblemSubmission(prisma, user.id, b.id, 'wrong_answer');

      const res = await api()
        .get('/api/problems/stats')
        .set('Authorization', bearer(user));

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        total: 3,
        byDifficulty: { easy: 3, medium: 0, hard: 0 },
        solved: 1,
        attempted: 1,
        unsolved: 1,
      });
    });
  });

  describe('GET /:id and /slug/:slug', () => {
    it('returns the detail with examples and starter code, never hidden data (200)', async () => {
      const problem = await createProblem(prisma);

      for (const path of [
        `/api/problems/${problem.id}`,
        `/api/problems/slug/${problem.slug}`,
      ]) {
        const res = await api().get(path);
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({
          ...summaryShape,
          id: problem.id,
          tags: ['Array', 'Hash Table'],
          description: expect.any(String),
          constraints: ['2 <= nums.length <= 10^4'],
          functionName: 'twoSum',
          examples: [
            {
              id: expect.any(String),
              input: [[2, 7, 11, 15], 9],
              explanation: 'nums[0] + nums[1] == 9',
              order: 1,
            },
          ],
          starterCodes: [
            { language: 'typescript', code: 'function twoSum() {}' },
          ],
        });
        expectNoSecrets(res.body);
      }
    });

    it('shows the status of the logged-in user', async () => {
      const user = await createUser(prisma);
      const problem = await createProblem(prisma);
      await createProblemSubmission(prisma, user.id, problem.id, 'accepted');

      const res = await api()
        .get(`/api/problems/${problem.id}`)
        .set('Authorization', bearer(user));

      expect(res.body.data.status).toBe('solved');
    });

    it('answers 404 PROBLEM_NOT_FOUND for unknown, draft and deleted problems', async () => {
      const draft = await createProblem(prisma, { isPublished: false });
      const deleted = await createProblem(prisma, { isActive: false });

      for (const path of [
        `/api/problems/${MISSING_ID}`,
        '/api/problems/not-a-uuid',
        '/api/problems/slug/does-not-exist',
        `/api/problems/${draft.id}`,
        `/api/problems/slug/${deleted.slug}`,
      ]) {
        const res = await api().get(path);
        expect(res.status).toBe(404);
        expect(res.body).toEqual(errorShape('PROBLEM_NOT_FOUND'));
      }
    });
  });

  it('keeps runs, pending jobs and infrastructure failures out of progress and problem status', async () => {
    const user = await createUser(prisma);
    const problem = await createProblem(prisma);
    await prisma.problemSubmission.createMany({
      data: [
        {
          userId: user.id,
          problemId: problem.id,
          language: 'javascript',
          code: 'x',
          mode: 'run',
          status: 'accepted',
        },
        {
          userId: user.id,
          problemId: problem.id,
          language: 'javascript',
          code: 'x',
          mode: 'submit',
          status: 'pending',
        },
        {
          userId: user.id,
          problemId: problem.id,
          language: 'javascript',
          code: 'x',
          mode: 'submit',
          status: 'system_error',
        },
      ],
    });
    const stats = await api()
      .get('/api/problems/stats')
      .set('Authorization', bearer(user));
    expect(stats.body.data).toMatchObject({ solved: 0, attempted: 0 });
    const detail = await api()
      .get('/api/problems/' + problem.id)
      .set('Authorization', bearer(user));
    expect(detail.body.data.status).toBe('unsolved');
    await createProblemSubmission(prisma, user.id, problem.id, 'wrong_answer');
    expect(
      (
        await api()
          .get('/api/problems/' + problem.id)
          .set('Authorization', bearer(user))
      ).body.data.status
    ).toBe('attempted');
    await createProblemSubmission(prisma, user.id, problem.id, 'accepted');
    expect(
      (
        await api()
          .get('/api/problems/' + problem.id)
          .set('Authorization', bearer(user))
      ).body.data.status
    ).toBe('solved');
  });

  describe('POST / (create)', () => {
    it('creates the problem with tags, judge settings, test cases and starter code (201)', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });

      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send(newProblem());

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        slug: 'add-two-numbers',
        difficulty: 'medium',
        tags: ['Math', 'Simulation'],
        functionName: 'add',
        isPublished: true,
        examples: [{ input: [1, 2], order: 1 }],
      });
      expectNoSecrets(res.body);

      const stored = await prisma.problem.findUniqueOrThrow({
        where: { slug: 'add-two-numbers' },
        include: {
          testCases: { orderBy: { order: 'asc' } },
          starterCodes: true,
        },
      });
      expect(stored.number).toBeGreaterThan(0);
      expect(
        stored.testCases.map(tc => [tc.expectedOutput, tc.isHidden])
      ).toEqual([
        [3, false],
        [10, true],
      ]);
      expect(stored.starterCodes).toHaveLength(2);
    });

    it('stores canonical JSON null and the worker reads API-029 cases directly', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send({
          ...newProblem(),
          functionName: 'add',
          outputTolerance: 0.01,
          ignoreOrder: true,
          testCases: [
            { input: [null], expectedOutput: null, isExample: true, order: 1 },
            { input: [2], expectedOutput: [2], order: 2 },
          ],
        });
      expect(res.status).toBe(201);
      const { PrismaHarnessProblemSource } = await import(
        '../../src/code-harness/infrastructure/prisma-harness-problem.source'
      );
      const source = new PrismaHarnessProblemSource(prisma);
      const run = await source.load(res.body.data.id, 'run');
      expect(run?.cases).toHaveLength(1);
      expect(run?.cases[0]).toMatchObject({
        input: [null],
        expectedOutput: null,
        hidden: false,
      });
      expect(run?.rules).toEqual({ numberTolerance: 0.01, unordered: true });
      expect(
        (await source.load(res.body.data.id, 'submit'))?.cases
      ).toHaveLength(2);
      expectNoSecrets(
        (await api().get('/api/problems/' + res.body.data.id)).body
      );
    });

    it('a draft (isPublished: false) is not shown to students', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send({ ...newProblem(), isPublished: false });

      expect(res.status).toBe(201);
      expect(
        (await api().get(`/api/problems/${res.body.data.id}`)).status
      ).toBe(404);
      expect((await api().get('/api/problems')).body.data).toEqual([]);
    });

    it('answers 409 PROBLEM_SLUG_TAKEN for a slug that exists', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      await createProblem(prisma, { slug: 'add-two-numbers' });

      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send(newProblem());

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject(errorShape('PROBLEM_SLUG_TAKEN'));
    });

    it.each([
      ['an empty body', {}, ['slug', 'title', 'functionName', 'testCases']],
      [
        'a test case input that is not a list',
        { testCases: [{ input: '1 2', expectedOutput: 3, order: 1 }] },
        ['testCases.0.input'],
      ],
      [
        'an unknown language',
        { starterCodes: [{ language: 'cobol', code: 'x' }] },
        ['starterCodes.0.language'],
      ],
      ['an invalid function name', { functionName: '2add' }, ['functionName']],
    ])(
      'answers 400 VALIDATION_ERROR with details for %s',
      async (_label, patch, fields) => {
        const user = await createUser(prisma, { role: 'ADMIN' });
        const body = Object.keys(patch).length
          ? { ...newProblem(), ...patch }
          : {};

        const res = await api()
          .post('/api/problems')
          .set('Authorization', bearer(user))
          .send(body);

        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(Object.keys(res.body.details)).toEqual(
          expect.arrayContaining(fields)
        );
        expect(await prisma.problem.count()).toBe(0);
      }
    );

    it.each([
      ['a bad slug', { slug: 'Add Two' }],
      [
        'no visible example',
        { testCases: [{ input: [1, 2], expectedOutput: 3, order: 1 }] },
      ],
      [
        'a hidden example',
        {
          testCases: [
            {
              input: [1, 2],
              expectedOutput: 3,
              isExample: true,
              isHidden: true,
              order: 1,
            },
          ],
        },
      ],
      [
        'two starter codes for one language',
        {
          starterCodes: [
            { language: 'python', code: 'a' },
            { language: 'python', code: 'b' },
          ],
        },
      ],
    ])('answers 400 VALIDATION_ERROR for %s', async (_label, patch) => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const res = await api()
        .post('/api/problems')
        .set('Authorization', bearer(user))
        .send({ ...newProblem(), ...patch });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('answers 401 without a token', async () => {
      const res = await api().post('/api/problems').send(newProblem());
      expect(res.status).toBe(401);
      expect(await prisma.problem.count()).toBe(0);
    });
  });

  describe('PATCH /:id', () => {
    it('updates fields and replaces the tags (200)', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const problem = await createProblem(prisma, { tags: ['Array'] });

      const res = await api()
        .patch(`/api/problems/${problem.id}`)
        .set('Authorization', bearer(user))
        .send({
          title: 'Two Sum II',
          difficulty: 'Medium',
          tags: ['Two Pointers'],
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        title: 'Two Sum II',
        difficulty: 'medium',
        tags: ['Two Pointers'],
      });
      expect((await api().get('/api/problems/tags')).body.data).toEqual([
        'Two Pointers',
      ]);
    });

    it('answers 400 for invalid fields, 404 for unknown or deleted, 401 without a token', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const problem = await createProblem(prisma);
      const deleted = await createProblem(prisma, { isActive: false });
      const auth = { Authorization: bearer(user) };

      const invalid = await api()
        .patch(`/api/problems/${problem.id}`)
        .set(auth)
        .send({ difficulty: 'x' });
      expect(invalid.status).toBe(400);
      expect(invalid.body.details).toHaveProperty('difficulty');

      for (const id of [MISSING_ID, deleted.id]) {
        const res = await api()
          .patch(`/api/problems/${id}`)
          .set(auth)
          .send({ title: 'x' });
        expect(res.status).toBe(404);
        expect(res.body.code).toBe('PROBLEM_NOT_FOUND');
      }

      expect(
        (await api().patch(`/api/problems/${problem.id}`).send({ title: 'x' }))
          .status
      ).toBe(401);
    });
  });

  describe('DELETE /:id', () => {
    it('soft-deletes (204): hidden from list and detail, kept in the database', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const problem = await createProblem(prisma);

      const res = await api()
        .delete(`/api/problems/${problem.id}`)
        .set('Authorization', bearer(user));

      expect(res.status).toBe(204);
      expect(
        (await prisma.problem.findUniqueOrThrow({ where: { id: problem.id } }))
          .isActive
      ).toBe(false);
      expect((await api().get('/api/problems')).body.data).toEqual([]);
      expect((await api().get(`/api/problems/${problem.id}`)).status).toBe(404);
    });

    it('answers 404 for an unknown or already deleted problem and 401 without a token', async () => {
      const user = await createUser(prisma, { role: 'ADMIN' });
      const problem = await createProblem(prisma);
      const auth = { Authorization: bearer(user) };

      expect(
        (await api().delete(`/api/problems/${MISSING_ID}`).set(auth)).status
      ).toBe(404);
      expect((await api().delete(`/api/problems/${problem.id}`)).status).toBe(
        401
      );
      await api().delete(`/api/problems/${problem.id}`).set(auth);
      expect(
        (await api().delete(`/api/problems/${problem.id}`).set(auth)).status
      ).toBe(404);
    });
  });

  it('answers 403 when a normal user tries to create a problem', async () => {
    const user = await createUser(prisma);
    const res = await api()
      .post('/api/problems')
      .set('Authorization', bearer(user))
      .send(newProblem());

    expect(res.status).toBe(403);
    expect(await prisma.problem.count()).toBe(0);
  });
});
