import { describe, expect, it } from 'vitest';
import {
  createCompany,
  createTestWithQuestions,
  createUser,
} from './support/factories';
import { useIntegrationContext } from './support/test-context';

import type { TestUser } from './support/factories';

const MISSING_ID = '00000000-0000-0000-0000-000000000000';

const authAs = (user: TestUser) => ({
  Authorization: `Bearer ${user.token}`,
});

describe('/api/tests', () => {
  const { prisma, api } = useIntegrationContext();

  async function startSession(user: TestUser) {
    const created = await createTestWithQuestions(prisma);
    const res = await api()
      .post(`/api/tests/${created.test.id}/start`)
      .set(authAs(user));
    return {
      ...created,
      sessionId: res.body.data.sessionId as string,
      start: res,
    };
  }

  const correctAnswers = (ids: {
    mcq: { id: string };
    programming: { id: string };
  }) => [
    { questionId: ids.mcq.id, selectedOptions: ['B'] },
    {
      questionId: ids.programming.id,
      selectedOptions: [],
      code: 'return a + b',
      language: 'javascript',
    },
  ];

  describe('GET /', () => {
    it('lists active tests with question counts and pagination (200)', async () => {
      const company = await createCompany(prisma, 'Acme');
      await createTestWithQuestions(prisma, { companyId: company.id });
      await createTestWithQuestions(prisma, {
        name: 'Hidden',
        isActive: false,
      });

      const res = await api().get('/api/tests');

      expect(res.status).toBe(200);
      expect(res.body.pagination).toEqual({
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
      expect(res.body.data).toEqual([
        expect.objectContaining({
          name: 'Frontend interview',
          company: expect.objectContaining({ id: company.id, name: 'Acme' }),
          totalQuestions: 2,
          questionsByType: { mcq: 1, programming: 1 },
        }),
      ]);
    });

    it('filters by difficulty and companyId', async () => {
      const company = await createCompany(prisma);
      await createTestWithQuestions(prisma, {
        name: 'Easy one',
        companyId: company.id,
      });
      await createTestWithQuestions(prisma, {
        name: 'Hard one',
        difficulty: 'HARD',
      });

      const hard = await api().get('/api/tests?difficulty=HARD');
      expect(hard.body.data.map((t: { name: string }) => t.name)).toEqual([
        'Hard one',
      ]);

      const byCompany = await api().get(`/api/tests?companyId=${company.id}`);
      expect(byCompany.body.data.map((t: { name: string }) => t.name)).toEqual([
        'Easy one',
      ]);
    });

    it.each([['difficulty=VERY_HARD'], ['companyId=not-a-uuid']])(
      'answers 400 for %s',
      async query => {
        const res = await api().get(`/api/tests?${query}`);
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }
    );
  });

  describe('GET /:id', () => {
    it('returns the test detail without questions or answers (200)', async () => {
      const { test } = await createTestWithQuestions(prisma);
      const res = await api().get(`/api/tests/${test.id}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: test.id,
        totalQuestions: 2,
        maxScore: 5,
        questionsByType: { MCQ: 1, PROGRAMMING: 1 },
      });
      expect(JSON.stringify(res.body)).not.toContain('correctAnswer');
    });

    it('answers 404 for an unknown id and 400 for an invalid id', async () => {
      expect((await api().get(`/api/tests/${MISSING_ID}`)).status).toBe(404);
      expect((await api().get('/api/tests/abc')).status).toBe(400);
    });
  });

  describe('POST /:id/start', () => {
    it('starts a session for the user (201)', async () => {
      const user = await createUser(prisma);
      const { start, test } = await startSession(user);

      expect(start.status).toBe(201);
      expect(start.body.data).toMatchObject({
        sessionId: expect.any(String),
        testId: test.id,
        duration: 30,
        remainingTime: expect.any(Number),
        totalQuestions: 2,
      });
      const session = await prisma.testSession.findUniqueOrThrow({
        where: { id: start.body.data.sessionId },
      });
      expect(session.userId).toBe(user.id);
    });

    it('answers 401 without a user', async () => {
      const { test } = await createTestWithQuestions(prisma);
      const res = await api().post(`/api/tests/${test.id}/start`);
      expect(res.status).toBe(401);
    });

    it('answers 404 for an unknown test and 400 for an inactive test', async () => {
      const user = await createUser(prisma);
      const { test } = await createTestWithQuestions(prisma, {
        isActive: false,
      });

      expect(
        (await api().post(`/api/tests/${MISSING_ID}/start`).set(authAs(user)))
          .status
      ).toBe(404);
      expect(
        (await api().post(`/api/tests/${test.id}/start`).set(authAs(user)))
          .status
      ).toBe(400);
    });
  });

  describe('GET /:id/questions', () => {
    it('returns the questions of the session without the correct answers (200)', async () => {
      const user = await createUser(prisma);
      const { test, sessionId } = await startSession(user);

      const res = await api()
        .get(`/api/tests/${test.id}/questions?sessionId=${sessionId}`)
        .set(authAs(user));

      expect(res.status).toBe(200);
      expect(res.body.data.questions).toHaveLength(2);
      expect(res.body.data.questions[0]).toMatchObject({
        type: 'MCQ',
        options: [
          { id: 'A', text: '1' },
          { id: 'B', text: '2' },
        ],
      });
      expect(JSON.stringify(res.body)).not.toMatch(
        /correctAnswer|expectedOutput/
      );
    });

    it('answers 400 without sessionId', async () => {
      const user = await createUser(prisma);
      const { test } = await startSession(user);
      const res = await api()
        .get(`/api/tests/${test.id}/questions`)
        .set(authAs(user));
      expect(res.status).toBe(400);
    });

    it("answers 404 for another user's session", async () => {
      const ana = await createUser(prisma);
      const bob = await createUser(prisma);
      const { test, sessionId } = await startSession(ana);

      const res = await api()
        .get(`/api/tests/${test.id}/questions?sessionId=${sessionId}`)
        .set(authAs(bob));

      expect(res.status).toBe(404);
    });

    it('answers 403 for an expired session', async () => {
      const user = await createUser(prisma);
      const { test, sessionId } = await startSession(user);
      await prisma.testSession.update({
        where: { id: sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      const res = await api()
        .get(`/api/tests/${test.id}/questions?sessionId=${sessionId}`)
        .set(authAs(user));

      expect(res.status).toBe(403);
    });
  });

  describe('POST /:id/submit', () => {
    it('grades the answers and stores one submission (201)', async () => {
      const user = await createUser(prisma);
      const started = await startSession(user);

      const res = await api()
        .post(`/api/tests/${started.test.id}/submit`)
        .set(authAs(user))
        .send({
          sessionId: started.sessionId,
          answers: correctAnswers(started),
        });

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        submissionId: expect.any(String),
        maxScore: 5,
        breakdown: { total: 2 },
      });
      // The MCQ answer is right (2 points); programming is not run yet.
      expect(res.body.data.score).toBeGreaterThanOrEqual(2);
      expect(
        await prisma.submission.count({ where: { userId: user.id } })
      ).toBe(1);
    });

    it('answers 400 for a missing sessionId or answers', async () => {
      const user = await createUser(prisma);
      const { test } = await startSession(user);
      const res = await api()
        .post(`/api/tests/${test.id}/submit`)
        .set(authAs(user))
        .send({});
      expect(res.status).toBe(400);
    });

    it("answers 404 for another user's session and stores nothing", async () => {
      const ana = await createUser(prisma);
      const bob = await createUser(prisma);
      const started = await startSession(ana);

      const res = await api()
        .post(`/api/tests/${started.test.id}/submit`)
        .set(authAs(bob))
        .send({
          sessionId: started.sessionId,
          answers: correctAnswers(started),
        });

      expect(res.status).toBe(404);
      expect(await prisma.submission.count()).toBe(0);
    });

    it('answers 403 for an expired session', async () => {
      const user = await createUser(prisma);
      const started = await startSession(user);
      await prisma.testSession.update({
        where: { id: started.sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      const res = await api()
        .post(`/api/tests/${started.test.id}/submit`)
        .set(authAs(user))
        .send({
          sessionId: started.sessionId,
          answers: correctAnswers(started),
        });

      expect(res.status).toBe(403);
    });

    it('serializes concurrent submits and returns 409 without database details', async () => {
      const user = await createUser(prisma);
      const started = await startSession(user);
      const body = {
        sessionId: started.sessionId,
        answers: correctAnswers(started),
      };
      const submit = () =>
        api()
          .post(`/api/tests/${started.test.id}/submit`)
          .set(authAs(user))
          .send(body);

      const responses = await Promise.all([submit(), submit()]);
      expect(responses.map(res => res.status).sort()).toEqual([201, 409]);
      const res = responses.find(response => response.status === 409)!;
      expect(JSON.stringify(res.body)).not.toMatch(/prisma|Unique constraint/i);
      expect(await prisma.submission.count()).toBe(1);
    });

    it('submitting twice never creates a second submission', async () => {
      const user = await createUser(prisma);
      const started = await startSession(user);
      const body = {
        sessionId: started.sessionId,
        answers: correctAnswers(started),
      };
      await api()
        .post(`/api/tests/${started.test.id}/submit`)
        .set(authAs(user))
        .send(body);

      const res = await api()
        .post(`/api/tests/${started.test.id}/submit`)
        .set(authAs(user))
        .send(body);

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(
        await prisma.submission.count({ where: { userId: user.id } })
      ).toBe(1);
    });
  });

  it('recovers a draft and exposes the final result and history only to its owner', async () => {
    const owner = await createUser(prisma);
    const other = await createUser(prisma);
    const started = await startSession(owner);
    const path = `/api/tests/${started.test.id}`;
    const answers = correctAnswers(started);
    await api()
      .put(`${path}/answers`)
      .set(authAs(owner))
      .send({ sessionId: started.sessionId, answers })
      .expect(200);

    const recovered = await api()
      .get(`${path}/session`)
      .set(authAs(owner))
      .expect(200);
    expect(recovered.body.data).toMatchObject({
      sessionId: started.sessionId,
      answers: expect.arrayContaining(answers),
    });
    expect(recovered.body.data.remainingTime).toBeGreaterThan(0);
    expect(recovered.text).not.toMatch(/correctAnswer|isCorrect/);

    const submitted = await api()
      .post(`${path}/submit`)
      .set(authAs(owner))
      .send({ sessionId: started.sessionId, answers: [] })
      .expect(201);
    const { submissionId } = submitted.body.data;
    const resultPath = `/api/tests/results/${submissionId}`;
    const result = await api().get(resultPath).set(authAs(owner)).expect(200);
    expect(result.body.data.questions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ correctAnswer: ['B'] }),
      ])
    );
    await api().get(resultPath).set(authAs(other)).expect(404);
    const historyPath = '/api/tests/me/history';
    const history = await api().get(historyPath).set(authAs(owner)).expect(200);
    expect(history.body.data).toMatchObject([{ submissionId }]);
    const otherHistory = await api()
      .get(historyPath)
      .set(authAs(other))
      .expect(200);
    expect(otherHistory.body.data).toEqual([]);
  });

  // API-001 (#55): JWT authentication rejects requests with only x-user-id.
  it('API-001: the x-user-id header alone is not accepted as a login', async () => {
    const user = await createUser(prisma);
    const { test } = await createTestWithQuestions(prisma);
    const res = await api()
      .post(`/api/tests/${test.id}/start`)
      .set('x-user-id', user.id);
    expect(res.status).toBe(401);
  });
});
