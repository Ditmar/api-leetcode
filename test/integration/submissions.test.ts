import { describe, expect, it } from 'vitest';
import { bearer, createProblem, createUser } from './support/factories';
import { useIntegrationContext } from './support/test-context';

import type { TestUser } from './support/factories';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

describe('/api/submissions and /api/users/:id/submissions', () => {
  const { prisma, api } = useIntegrationContext();

  async function submit(user: TestUser, body: Record<string, unknown> = {}) {
    const problem = await createProblem(prisma);
    const res = await api()
      .post('/api/submissions')
      .set('Authorization', bearer(user))
      .send({
        problemId: problem.id,
        language: 'typescript',
        code: 'return 1;',
        ...body,
      });
    return { problem, res };
  }

  /** The entity is serialized as is, so the id is in `_id` today (see the API-031 test below). */
  const idOf = (body: { id?: string; _id?: string }) =>
    (body.id ?? body._id) as string;

  describe('POST /api/submissions', () => {
    it('stores the submission for the logged-in user (201)', async () => {
      const user = await createUser(prisma);
      const { res, problem } = await submit(user);

      expect(res.status).toBe(201);
      const stored = await prisma.problemSubmission.findUniqueOrThrow({
        where: { id: idOf(res.body) },
      });
      expect(stored).toMatchObject({
        problemId: problem.id,
        userId: user.id,
        language: 'typescript',
      });
    });

    it('answers 400 for a missing field or an unsupported language', async () => {
      const user = await createUser(prisma);
      const empty = await api()
        .post('/api/submissions')
        .set('Authorization', bearer(user))
        .send({});
      expect(empty.status).toBe(400);

      const { res } = await submit(user, { language: 'cobol' });
      expect(res.status).toBe(400);
      expect(await prisma.problemSubmission.count()).toBe(0);
    });

    it('answers 401 without a token', async () => {
      const problem = await createProblem(prisma);
      const res = await api()
        .post('/api/submissions')
        .send({ problemId: problem.id, language: 'typescript', code: 'x' });
      expect(res.status).toBe(401);
    });

    // Today the foreign key error is returned as 400 with the Prisma error text.
    it.fails(
      'KNOWN BUG API-031: an unknown problem answers 404 without database details',
      async () => {
        const user = await createUser(prisma);
        const res = await api()
          .post('/api/submissions')
          .set('Authorization', bearer(user))
          .send({ problemId: MISSING_ID, language: 'typescript', code: 'x' });
        expect(res.status).toBe(404);
        expect(JSON.stringify(res.body)).not.toMatch(/prisma|foreign key/i);
      }
    );

    it.fails(
      'KNOWN BUG API-031: the response uses public field names (id, status)',
      async () => {
        const user = await createUser(prisma);
        const { res } = await submit(user);
        expect(res.body).toMatchObject({
          id: expect.any(String),
          status: expect.any(String),
        });
        expect(Object.keys(res.body).some(key => key.startsWith('_'))).toBe(
          false
        );
      }
    );
  });

  describe('GET /api/submissions/:id', () => {
    it('returns the submission to its owner (200)', async () => {
      const user = await createUser(prisma);
      const { res: created } = await submit(user);

      const res = await api()
        .get(`/api/submissions/${idOf(created.body)}`)
        .set('Authorization', bearer(user));

      expect(res.status).toBe(200);
      expect(idOf(res.body)).toBe(idOf(created.body));
    });

    it("answers 403 for another user's submission", async () => {
      const ana = await createUser(prisma);
      const bob = await createUser(prisma);
      const { res: created } = await submit(ana);

      const res = await api()
        .get(`/api/submissions/${idOf(created.body)}`)
        .set('Authorization', bearer(bob));

      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain('return 1;');
    });

    it('answers 404 for an unknown id and 401 without a token', async () => {
      const user = await createUser(prisma);
      expect(
        (
          await api()
            .get(`/api/submissions/${MISSING_ID}`)
            .set('Authorization', bearer(user))
        ).status
      ).toBe(404);
      expect((await api().get(`/api/submissions/${MISSING_ID}`)).status).toBe(
        401
      );
    });
  });

  describe('GET /api/users/:id/submissions', () => {
    it('lists the submissions of the logged-in user (200)', async () => {
      const user = await createUser(prisma);
      await submit(user);
      await submit(user);

      const res = await api()
        .get(`/api/users/${user.id}/submissions`)
        .set('Authorization', bearer(user));

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
    });

    it("answers 403 for another user's list", async () => {
      const ana = await createUser(prisma);
      const bob = await createUser(prisma);
      await submit(ana);

      const res = await api()
        .get(`/api/users/${ana.id}/submissions`)
        .set('Authorization', bearer(bob));

      expect(res.status).toBe(403);
    });

    it('answers 400 for an invalid page and 401 without a token', async () => {
      const user = await createUser(prisma);
      const bad = await api()
        .get(`/api/users/${user.id}/submissions?page=0`)
        .set('Authorization', bearer(user));
      expect(bad.status).toBe(400);
      expect(
        (await api().get(`/api/users/${user.id}/submissions`)).status
      ).toBe(401);
    });
  });
});
