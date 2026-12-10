import { PrismaClient } from '@prisma/client';
import { SubmitTestUseCase } from '../../../src/tests/application/submit-test/SubmitTestUseCase';
import { SaveTestAnswersUseCase } from '../../../src/tests/application/save-test-answers/SaveTestAnswersUseCase';
import { TestPrismaRepository } from '../../../src/tests/infraestructure/repository/TestPrismaRepository';
import { randomUUID } from 'node:crypto';
import 'reflect-metadata';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { config } from '../../../src/config/config';
import {
  createContainer,
  createTestSubmissionUseCase,
} from '../../../src/container';
import { finalizeExpiredTests } from '../../../src/tests/application/finalize-expired/FinalizeExpiredTests';
import { createTestRoutes } from '../../../src/tests/infraestructure/routes/test-routes';
import {
  companyTestDb,
  createCompanyFixture,
} from '../support/company-fixture';
import { DockerCodeRunner } from '../support/docker-code-runner';

const enabled = !!process.env.COMPANY_TEST_DATABASE_URL;
describe.skipIf(!enabled)('company exam real PostgreSQL', () => {
  const db = enabled ? companyTestDb() : null!;
  afterAll(async () => db.$disconnect());
  const app = express();
  app.use(express.json());
  if (enabled)
    app.use('/api/tests', createTestRoutes(createContainer(db).tests));
  const token = (userId: string) =>
    `Bearer ${jwt.sign({ id: userId }, config.JWT.secret, { expiresIn: 600 })}`;

  it('returns complete company choices independently of catalog pages and filters', async () => {
    const ids: string[] = Array.from({ length: 4 }, () => randomUUID());
    const prefix = 'catalog-' + randomUUID();
    try {
      await db.company.createMany({
        data: ids.map((id, index) => ({ id, name: prefix + ' ' + index })),
      });
      await db.test.createMany({
        data: [
          {
            name: prefix + ' A',
            description: 'Catalog fixture',
            companyId: ids[0]!,
            difficulty: 'EASY',
            duration: 10,
          },
          {
            name: prefix + ' B',
            description: 'Catalog fixture',
            companyId: ids[0]!,
            difficulty: 'EASY',
            duration: 10,
          },
          {
            name: prefix + ' Z',
            description: 'Catalog fixture',
            companyId: ids[1]!,
            difficulty: 'HARD',
            duration: 10,
          },
          {
            name: prefix + ' hidden',
            description: 'Catalog fixture',
            companyId: ids[2]!,
            difficulty: 'EASY',
            duration: 10,
            isActive: false,
          },
        ],
      });
      const first = await request(app)
        .get('/api/tests')
        .query({ search: prefix, limit: 1, page: 1, orderBy: 'name' })
        .expect(200);
      expect(first.body.data).toHaveLength(1);
      expect(first.body.data[0].company.id).toBe(ids[0]);
      const choices = first.body.companies.filter((company: { id: string }) =>
        ids.includes(company.id)
      );
      expect(choices).toEqual([
        { id: ids[0], name: prefix + ' 0' },
        { id: ids[1], name: prefix + ' 1' },
      ]);
      const filtered = await request(app)
        .get('/api/tests')
        .query({ companyId: ids[1], difficulty: 'HARD', limit: 1 })
        .expect(200);
      expect(filtered.body.data[0].company.id).toBe(ids[1]);
      expect(
        filtered.body.companies.filter((company: { id: string }) =>
          ids.includes(company.id)
        )
      ).toEqual(choices);
      const empty = await request(app)
        .get('/api/tests')
        .query({ search: prefix + ' no match' })
        .expect(200);
      expect(empty.body.data).toEqual([]);
      expect(
        empty.body.companies.filter((company: { id: string }) =>
          ids.includes(company.id)
        )
      ).toEqual(choices);
    } finally {
      await db.test.deleteMany({ where: { companyId: { in: ids } } });
      await db.company.deleteMany({ where: { id: { in: ids } } });
    }
  });

  it('releases the only pooled connection during grading and refuses stale autosave results', async () => {
    const f = await createCompanyFixture(db, true);
    const url = new URL(process.env.COMPANY_TEST_DATABASE_URL!);
    url.searchParams.set('connection_limit', '1');
    url.searchParams.set('pool_timeout', '2');
    const single = new PrismaClient({ datasources: { db: { url: url.href } } });
    const repository = new TestPrismaRepository(single);
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>(resolve => {
      entered = resolve;
    });
    const waiting = new Promise<boolean>(resolve => {
      release = () => resolve(true);
    });
    let pending: Promise<unknown> | undefined;
    try {
      const session = await db.testSession.create({
        data: {
          testId: f.testId,
          userId: f.userId,
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      const answer = {
        questionId: f.programId,
        selectedOptions: [],
        code: 'old code',
        language: 'javascript',
      };
      pending = new SubmitTestUseCase(repository, {
        grade: async () => {
          entered();
          return waiting;
        },
      }).execute(f.testId, session.id, [answer], f.userId);
      const outcome = pending.catch(error => error);
      await started;
      // With the former transaction-held grader both queries wait for its connection.
      await single.$queryRaw`SELECT 1`;
      await new SaveTestAnswersUseCase(repository).execute(
        f.testId,
        session.id,
        f.userId,
        [{ ...answer, code: 'new saved code' }]
      );
      release();
      expect(await outcome).toMatchObject({ code: 'UNAVAILABLE' });
      expect(
        await db.submission.count({ where: { sessionId: session.id } })
      ).toBe(0);
      expect(
        (
          await db.answer.findFirstOrThrow({
            where: { sessionId: session.id, questionId: f.programId },
          })
        ).code
      ).toBe('new saved code');
      expect(
        (await db.testSession.findUniqueOrThrow({ where: { id: session.id } }))
          .isActive
      ).toBe(true);
    } finally {
      release();
      await pending?.catch(() => undefined);
      await single.$disconnect();
      await f.cleanup();
    }
  }, 15000);

  it('starts once across concurrent requests, saves/restores arrays and submits idempotently with ownership checks', async () => {
    const f = await createCompanyFixture(db);
    try {
      const auth = token(f.userId);
      const base = `/api/tests/${f.testId}`;
      const starts = await Promise.all(
        Array.from({ length: 12 }, () =>
          request(app).post(`${base}/start`).set('Authorization', auth)
        )
      );
      expect(starts.every(response => response.status === 201)).toBe(true);
      const ids = new Set(starts.map(response => response.body.data.sessionId));
      expect(ids.size).toBe(1);
      const sessionId = starts[0]!.body.data.sessionId as string;
      const answers = [
        { questionId: f.singleId, selectedOptions: ['A'] },
        { questionId: f.multipleId, selectedOptions: ['C', 'A'] },
      ];
      await request(app)
        .put(`${base}/answers`)
        .set('Authorization', auth)
        .send({ sessionId, answers })
        .expect(200);
      const resumed = await request(app)
        .get(`${base}/session`)
        .set('Authorization', auth)
        .expect(200);
      expect(
        resumed.body.data.answers.find(
          (a: { questionId: string }) => a.questionId === f.multipleId
        ).selectedOptions
      ).toEqual(['C', 'A']);
      const questions = await request(app)
        .get(`${base}/questions`)
        .query({ sessionId })
        .set('Authorization', auth)
        .expect(200);
      expect(questions.text).not.toMatch(
        /correctAnswer|testCases|expectedOutput/
      );
      const submissions = await Promise.all(
        Array.from({ length: 3 }, () =>
          request(app)
            .post(`${base}/submit`)
            .set('Authorization', auth)
            .send({ sessionId, answers: [] })
        )
      );
      expect(submissions.every(response => response.status === 201)).toBe(true);
      expect(
        new Set(submissions.map(response => response.body.data.submissionId))
          .size
      ).toBe(1);
      expect(submissions[0]!.body.data.score).toBe(3);
      expect(await db.submission.count({ where: { sessionId } })).toBe(1);
      const resultId = submissions[0]!.body.data.submissionId;
      await request(app)
        .get(`/api/tests/results/${resultId}`)
        .set('Authorization', token('foreign-user'))
        .expect(404);
      const result = await request(app)
        .get(`/api/tests/results/${resultId}`)
        .set('Authorization', auth)
        .expect(200);
      expect(
        result.body.data.questions.find(
          (q: { id: string }) => q.id === f.multipleId
        ).answer.selectedOptions
      ).toEqual(['C', 'A']);
    } finally {
      await f.cleanup();
    }
  });

  it('finalizes expired saved answers, discards late edits, and completes a zero-answer test', async () => {
    const f = await createCompanyFixture(db);
    try {
      const auth = token(f.userId);
      const base = `/api/tests/${f.testId}`;
      const started = await request(app)
        .post(`${base}/start`)
        .set('Authorization', auth)
        .expect(201);
      const sessionId = started.body.data.sessionId;
      await request(app)
        .put(`${base}/answers`)
        .set('Authorization', auth)
        .send({
          sessionId,
          answers: [{ questionId: f.multipleId, selectedOptions: ['A', 'C'] }],
        })
        .expect(200);
      await db.testSession.update({
        where: { id: sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const recovered = await request(app)
        .get(`${base}/session`)
        .set('Authorization', auth)
        .expect(200);
      expect(recovered.body.data.remainingTime).toBe(0);
      await request(app)
        .put(`${base}/answers`)
        .set('Authorization', auth)
        .send({
          sessionId,
          answers: [{ questionId: f.singleId, selectedOptions: ['A'] }],
        })
        .expect(403);
      const finished = await request(app)
        .post(`${base}/submit`)
        .set('Authorization', auth)
        .send({
          sessionId,
          answers: [{ questionId: f.singleId, selectedOptions: ['A'] }],
        })
        .expect(201);
      expect(finished.body.data.score).toBe(2);
      const second = await request(app)
        .post(`${base}/start`)
        .set('Authorization', auth)
        .expect(201);
      const empty = await request(app)
        .post(`${base}/submit`)
        .set('Authorization', auth)
        .send({ sessionId: second.body.data.sessionId, answers: [] })
        .expect(201);
      expect(empty.body.data.score).toBe(0);
      expect(empty.body.data.breakdown.incorrect).toBe(2);
    } finally {
      await f.cleanup();
    }
  });

  it.skipIf(process.env.RUN_COMPANY_DOCKER_TESTS !== '1')(
    'grades actual JavaScript and Python code in networkless unprivileged containers',
    async () => {
      const f = await createCompanyFixture(db, true);
      const realApp = express();
      realApp.use(express.json());
      realApp.use(
        '/api/tests',
        createTestRoutes(
          createContainer(db, { testRunner: new DockerCodeRunner() }).tests
        )
      );
      try {
        for (const [language, code] of [
          [
            'javascript',
            "console.log(Number(require('fs').readFileSync(0,'utf8'))*2)",
          ],
          ['python', 'print(int(input())*2)'],
        ]) {
          const auth = token(f.userId);
          const base = `/api/tests/${f.testId}`;
          const started = await request(realApp)
            .post(`${base}/start`)
            .set('Authorization', auth)
            .expect(201);
          const completed = await request(realApp)
            .post(`${base}/submit`)
            .set('Authorization', auth)
            .send({
              sessionId: started.body.data.sessionId,
              answers: [
                { questionId: f.singleId, selectedOptions: ['A'] },
                { questionId: f.multipleId, selectedOptions: ['A', 'C'] },
                {
                  questionId: f.programId,
                  selectedOptions: [],
                  code,
                  language,
                },
              ],
            })
            .expect(201);
          expect(completed.body.data.score).toBe(6);
          expect(completed.body.data.passed).toBe(true);
        }
      } finally {
        await f.cleanup();
      }
    },
    60000
  );

  it('automatically finalizes a closed-browser expired attempt from its durable saved answers', async () => {
    const f = await createCompanyFixture(db);
    try {
      const auth = token(f.userId);
      const base = `/api/tests/${f.testId}`;
      const started = await request(app)
        .post(`${base}/start`)
        .set('Authorization', auth)
        .expect(201);
      const sessionId = started.body.data.sessionId;
      await request(app)
        .put(`${base}/answers`)
        .set('Authorization', auth)
        .send({
          sessionId,
          answers: [{ questionId: f.multipleId, selectedOptions: ['A', 'C'] }],
        })
        .expect(200);
      await db.testSession.update({
        where: { id: sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      expect(
        await finalizeExpiredTests(db, createTestSubmissionUseCase(db))
      ).toBe(1);
      expect(
        await finalizeExpiredTests(db, createTestSubmissionUseCase(db))
      ).toBe(0);
      const completed = await db.submission.findUniqueOrThrow({
        where: { sessionId },
      });
      expect(completed.score).toBe(2);
      const restored = await request(app)
        .get(`${base}/session`)
        .query({ sessionId })
        .set('Authorization', auth)
        .expect(200);
      expect(restored.body.data.completedSubmissionId).toBe(completed.id);
      await request(app)
        .get(`${base}/session`)
        .query({ sessionId })
        .set('Authorization', token('foreign-user'))
        .expect(404);
      expect(
        (await db.testSession.findUniqueOrThrow({ where: { id: sessionId } }))
          .isActive
      ).toBe(false);
    } finally {
      await f.cleanup();
    }
  });
  it('backs off unavailable grading without losing saved answers, then recovers', async () => {
    const f = await createCompanyFixture(db);
    try {
      const auth = token(f.userId);
      const base = `/api/tests/${f.testId}`;
      const started = await request(app)
        .post(`${base}/start`)
        .set('Authorization', auth)
        .expect(201);
      const sessionId = started.body.data.sessionId as string;
      await request(app)
        .put(`${base}/answers`)
        .set('Authorization', auth)
        .send({
          sessionId,
          answers: [{ questionId: f.singleId, selectedOptions: ['A'] }],
        })
        .expect(200);
      await db.testSession.update({
        where: { id: sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const submit = createTestSubmissionUseCase(db);
      const failing = vi
        .spyOn(submit, 'execute')
        .mockRejectedValueOnce(new Error('Runner unavailable'));
      expect(await finalizeExpiredTests(db, submit)).toBe(0);
      const pending = await db.testSession.findUniqueOrThrow({
        where: { id: sessionId },
        include: { answers: true },
      });
      expect(pending.isActive).toBe(true);
      expect(pending.gradingRetryAt!.getTime()).toBeGreaterThan(Date.now());
      expect(pending.answers[0]!.selectedOptions).toEqual(['A']);
      expect(await finalizeExpiredTests(db, submit)).toBe(0);
      expect(failing).toHaveBeenCalledTimes(1);
      failing.mockRestore();
      await db.testSession.update({
        where: { id: sessionId },
        data: { gradingRetryAt: new Date(0) },
      });
      expect(await finalizeExpiredTests(db, submit)).toBe(1);
      expect(
        (await db.submission.findUniqueOrThrow({ where: { sessionId } })).score
      ).toBe(1);
    } finally {
      await f.cleanup();
    }
  });
});
