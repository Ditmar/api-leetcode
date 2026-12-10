import 'reflect-metadata';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../../src/config/config';
import type { PrismaClient } from '@prisma/client';
import { createContainer } from '../../../src/container';
import { createTestRoutes } from '../../../src/tests/infraestructure/routes/test-routes';

const db = {
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
  test: { findUnique: vi.fn() },
  testSession: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  question: { findMany: vi.fn() },
  answer: { findMany: vi.fn(), upsert: vi.fn() },
  submission: {
    findUnique: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
};

const testId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const questionId = '33333333-3333-4333-8333-333333333333';
const secondQuestion = '44444444-4444-4444-8444-444444444444';
const submissionId = '55555555-5555-4555-8555-555555555555';
const unrelatedQuestion = '66666666-6666-4666-8666-666666666666';
const userId = 'owner';
const startedAt = new Date();
const test = { id: testId, name: 'Backend', isActive: true, duration: 10 };
const questions = [questionId, secondQuestion].map(id => ({
  id,
  testId,
  type: 'MCQ',
  text: 'Choose B',
  points: 5,
  selectionMode: 'SINGLE',
  correctAnswer: ['B'],
  options: [
    { id: 'A', text: 'A' },
    { id: 'B', text: 'B' },
  ],
}));
const path = `/api/tests/${testId}`;
const bearer = (id = userId) =>
  `Bearer ${jwt.sign({ id }, config.JWT.secret, { expiresIn: 60 })}`;
const batch = (selectedOption = 'B') => ({
  sessionId,
  answers: [{ questionId, selectedOptions: [selectedOption] }],
});

interface SessionRow {
  id: string;
  testId: string;
  userId: string;
  startedAt: Date;
  expiresAt: Date;
  isActive: boolean;
}

interface AnswerRow {
  questionId: string;
  selectedOptions: string[];
  code: string | null;
  language: string | null;
  isCorrect: boolean | null;
  points: number | null;
}

interface SubmissionRow {
  id: string;
  userId: string;
  score: number;
  maxScore: number;
  submittedAt: Date;
}

let session: SessionRow | undefined;
let submission: SubmissionRow | undefined;
let answers: Map<string, AnswerRow>;

const app = express();
app.use(express.json());
app.use(
  '/api/tests',
  createTestRoutes(createContainer(db as unknown as PrismaClient).tests)
);

beforeEach(() => {
  vi.resetAllMocks();
  session = undefined;
  submission = undefined;
  answers = new Map();

  db.test.findUnique.mockResolvedValue({ ...test, questions });
  db.question.findMany.mockResolvedValue(questions);
  db.testSession.create.mockImplementation(async ({ data }) => {
    session = { ...data, id: sessionId, startedAt };
    return session;
  });
  db.testSession.findFirst.mockImplementation(async ({ where }) => {
    if (
      session?.testId === where.testId &&
      session?.userId === where.userId &&
      session?.isActive &&
      session.expiresAt > where.expiresAt.gt &&
      !submission
    ) {
      return { ...session, answers: [...answers.values()] };
    }
    return null;
  });
  db.testSession.findUnique.mockImplementation(async ({ where }) =>
    session?.id === where.id ? { ...session, test, submission } : null
  );
  db.testSession.update.mockImplementation(async ({ data }) => {
    if (session) session = { ...session, ...data };
    return session;
  });
  db.$queryRaw.mockImplementation(async (_sql, id, exam, user) =>
    session?.id === id && session?.testId === exam && session?.userId === user
      ? [session]
      : []
  );
  db.answer.findMany.mockImplementation(async () => [...answers.values()]);
  db.answer.upsert.mockImplementation(async ({ where, create, update }) => {
    const { questionId: id } = where.sessionId_questionId;
    const previous = answers.get(id);
    const answer = previous ? { ...previous, ...update } : create;
    answers.set(id, answer);
    return answer;
  });
  db.submission.findUnique.mockImplementation(async ({ where }) => {
    if (!submission) return null;
    if (where.sessionId === sessionId) return { id: submission.id };
    if (
      where.id !== submission.id ||
      where.userId !== submission.userId ||
      where.session.userId !== session?.userId
    )
      return null;
    return {
      ...submission,
      test: { ...test, questions },
      session: { answers: [...answers.values()] },
    };
  });
  db.submission.create.mockImplementation(async ({ data }) => {
    submission = { ...data, id: submissionId, submittedAt: new Date() };
    return submission;
  });
  db.submission.findMany.mockImplementation(async ({ where }) =>
    submission?.userId === where.userId &&
    session?.userId === where.session.userId
      ? [{ ...submission, test }]
      : []
  );
  db.submission.count.mockImplementation(async ({ where }) =>
    submission?.userId === where.userId &&
    session?.userId === where.session.userId
      ? 1
      : 0
  );
  db.$transaction.mockImplementation(async operation => {
    if (Array.isArray(operation)) return Promise.all(operation);
    const snapshot = { session, submission, answers: new Map(answers) };
    try {
      return await operation(db);
    } catch (error) {
      ({ session, submission, answers } = snapshot);
      throw error;
    }
  });
});

const start = () =>
  request(app).post(`${path}/start`).set('Authorization', bearer()).expect(201);
const recover = (owner = userId) =>
  request(app).get(`${path}/session`).set('Authorization', bearer(owner));
const save = (payload = batch(), owner = userId) =>
  request(app)
    .put(`${path}/answers`)
    .set('Authorization', bearer(owner))
    .send(payload);
const submit = (payload = batch(), owner = userId) =>
  request(app)
    .post(`${path}/submit`)
    .set('Authorization', bearer(owner))
    .send(payload);

describe('Company test session flow', () => {
  it('starts, saves, recovers, updates, submits drafts, and reads the result and history', async () => {
    await recover().expect(404);
    const started = await start();
    expect(started.body.data.sessionId).toBe(sessionId);
    await save(batch('A')).expect(200);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'ReadCommitted',
    });
    const liveQuestions = await request(app)
      .get(`${path}/questions`)
      .query({ sessionId })
      .set('Authorization', bearer())
      .expect(200);
    expect(liveQuestions.text).not.toMatch(/correctAnswer|isCorrect/);

    const recovered = await recover().expect(200);
    expect(recovered.body.data).toMatchObject({
      sessionId,
      startedAt: startedAt.toISOString(),
      expiresAt: started.body.data.expiresAt,
      answers: [{ questionId, selectedOptions: ['A'] }],
    });
    expect(recovered.body.data.remainingTime).toBeGreaterThan(0);
    expect(recovered.body.data.remainingTime).toBeLessThanOrEqual(600);
    expect(recovered.text).not.toMatch(/correctAnswer|isCorrect|points/);

    await save().expect(200);
    const updated = await recover().expect(200);
    expect(updated.body.data.answers).toEqual([
      { questionId, selectedOptions: ['B'] },
    ]);

    const submitted = await submit({ sessionId, answers: [] }).expect(201);
    expect(submitted.body.data).toMatchObject({
      submissionId,
      score: 5,
      maxScore: 10,
    });
    await recover().expect(404);
    await save().expect(409);
    await submit().expect(409);
    await request(app)
      .get(`${path}/questions`)
      .query({ sessionId })
      .set('Authorization', bearer())
      .expect(409);

    const result = await request(app)
      .get(`/api/tests/results/${submissionId}`)
      .set('Authorization', bearer())
      .expect(200);
    expect(result.body.data.questions[0]).toMatchObject({
      correctAnswer: ['B'],
      answer: { selectedOptions: ['B'], isCorrect: true, points: 5 },
    });
    const history = await request(app)
      .get('/api/tests/me/history')
      .set('Authorization', bearer())
      .expect(200);
    expect(history.body.data).toMatchObject([
      { submissionId, score: 5, maxScore: 10 },
    ]);
  });

  it('recovers and grades multiple selections without awarding partial points', async () => {
    db.question.findMany.mockResolvedValue(
      questions.map(q => ({
        ...q,
        selectionMode: 'MULTIPLE',
        correctAnswer: ['A', 'B'],
      }))
    );
    await start();
    await save(batch('A')).expect(200);
    const recovered = await recover().expect(200);
    expect(recovered.body.data.answers).toEqual([
      { questionId, selectedOptions: ['A'] },
    ]);
    const submitted = await submit({
      sessionId,
      answers: [{ questionId: secondQuestion, selectedOptions: ['B', 'A'] }],
    }).expect(201);
    expect(submitted.body.data.score).toBe(5);
    expect(answers.get(questionId)).toMatchObject({ points: 0 });
    expect(answers.get(secondQuestion)).toMatchObject({ points: 5 });
  });

  it('rejects foreign users and header-only requests, including delivery', async () => {
    await start();
    await recover('intruder').expect(404);
    await save(batch(), 'intruder').expect(404);
    await submit(batch(), 'intruder').expect(404);
    await request(app)
      .put(`${path}/answers`)
      .set('x-user-id', userId)
      .send(batch())
      .expect(401);
    await request(app)
      .post(`${path}/submit`)
      .set('x-user-id', userId)
      .send(batch())
      .expect(401);
    expect(db.answer.upsert).not.toHaveBeenCalled();
  });

  it('hides expired sessions and rejects writes at expiration', async () => {
    await start();
    if (session) session.expiresAt = new Date();
    await recover().expect(404);
    await save().expect(403);
    await submit().expect(403);
    expect(db.answer.upsert).not.toHaveBeenCalled();
  });

  it('rejects a batch if the session expires during question validation', async () => {
    await start();
    if (!session) throw new Error('Missing session fixture');
    const deadline = session.expiresAt.getTime();
    db.question.findMany.mockImplementationOnce(async () => {
      vi.spyOn(Date, 'now').mockReturnValue(deadline);
      return questions;
    });

    try {
      await save().expect(403);
    } finally {
      vi.restoreAllMocks();
    }
    expect(db.answer.upsert).not.toHaveBeenCalled();
  });

  it('hides a legacy submission linked to a session owned by a different user', async () => {
    await start();
    await submit().expect(201);
    if (!session) throw new Error('Missing session fixture');
    session.userId = 'other-user';

    await request(app)
      .get(`/api/tests/results/${submissionId}`)
      .set('Authorization', bearer())
      .expect(404);
    const history = await request(app)
      .get('/api/tests/me/history')
      .set('Authorization', bearer())
      .expect(200);
    expect(history.body.data).toEqual([]);
    expect(history.body.pagination.total).toBe(0);
  });

  it('validates the whole batch before any write', async () => {
    await start();
    for (const id of [questionId, unrelatedQuestion]) {
      await save({
        sessionId,
        answers: [
          { questionId, selectedOptions: ['A'] },
          { questionId: id, selectedOptions: ['B'] },
        ],
      }).expect(400);
    }
    expect(db.answer.upsert).not.toHaveBeenCalled();
  });

  it('keeps prior drafts after a batch failure and uses final answers when submitted', async () => {
    await start();
    await save().expect(200);
    const upsert = db.answer.upsert.getMockImplementation();
    if (!upsert) throw new Error('Missing upsert fixture');
    db.answer.upsert
      .mockImplementationOnce(upsert)
      .mockRejectedValueOnce(new Error('Second write failed'));
    await save({
      sessionId,
      answers: [
        { questionId, selectedOptions: ['A'] },
        { questionId: secondQuestion, selectedOptions: ['A'] },
      ],
    }).expect(500);
    const recovered = await recover().expect(200);
    expect(recovered.body.data.answers).toEqual([
      { questionId, selectedOptions: ['B'] },
    ]);
    const submitted = await submit(batch('A')).expect(201);
    expect(submitted.body.data.score).toBe(0);
  });

  it('rolls back grading and submission when closing the session fails', async () => {
    await start();
    await save().expect(200);
    db.testSession.update.mockRejectedValueOnce(new Error('Closing failed'));
    await submit(batch('A')).expect(500);
    const recovered = await recover().expect(200);
    expect(recovered.body.data.answers).toEqual([
      { questionId, selectedOptions: ['B'] },
    ]);
    expect(submission).toBeUndefined();
    await submit({ sessionId, answers: [] }).expect(201);
  });
});
