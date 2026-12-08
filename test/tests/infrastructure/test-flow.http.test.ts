import request from 'supertest';
import { describe, it, expect, beforeEach } from 'vitest';
import { createApp, type AppDependencies } from '../../../src/app';
import type { Controllers } from '../../../src/container';
import { GetTestsUseCase } from '../../../src/tests/application/get-tests/GetTestsUseCase';
import { GetTestByIdUseCase } from '../../../src/tests/application/get-test-by-id/GetTestByIdUseCase';
import { StartTestUseCase } from '../../../src/tests/application/start-test/StartTestUseCase';
import { GetQuestionsUseCase } from '../../../src/tests/application/get-questions/GetQuestionsUseCase';
import { SubmitTestUseCase } from '../../../src/tests/application/submit-test/SubmitTestUseCase';
import { TestController } from '../../../src/tests/infraestructure/controller/TestController';
import type { Question } from '../../../src/tests/domain/entities/Question';
import type { Test } from '../../../src/tests/domain/entities/Test';
import { InMemoryTestRepository } from '../helpers/in-memory-test-repository';

const TEST_ID = '11111111-1111-4111-8111-111111111111';
const EMPTY_TEST_ID = '11111111-1111-4111-8111-111111111112';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const Q1_ID = '44444444-4444-4444-8444-444444444441';
const Q2_ID = '44444444-4444-4444-8444-444444444442';
const UNKNOWN_Q_ID = '44444444-4444-4444-8444-444444444499';

const unused = <T>(): T => ({}) as T;

const now = new Date();

const buildApp = (repo: InMemoryTestRepository) => {
  const testController = new TestController(
    new GetTestsUseCase(repo),
    new GetTestByIdUseCase(repo),
    new StartTestUseCase(repo),
    new GetQuestionsUseCase(repo),
    new SubmitTestUseCase(repo)
  );

  const deps: AppDependencies = {
    controllers: {
      auth: unused<Controllers['auth']>(),
      course: unused<Controllers['course']>(),
      tests: testController,
      contests: unused<Controllers['contests']>(),
      problems: unused<Controllers['problems']>(),
      submissions: unused<Controllers['submissions']>(),
    },
    checkDatabase: async () => {},
  };

  return createApp(deps);
};

const makeTest = (id: string, name: string): Test => ({
  id,
  name,
  description: 'Integration flow test',
  companyId: null,
  difficulty: 'MEDIUM',
  duration: 30,
  isActive: true,
  createdAt: now,
  updatedAt: now,
});

const makeQuestion = (
  id: string,
  correctAnswer: string[],
  order: number
): Question => ({
  id,
  testId: TEST_ID,
  type: 'MCQ',
  text: `Question ${order}`,
  difficulty: 'EASY',
  points: 10,
  timeLimit: null,
  order,
  options: [
    { id: 'A', text: 'Option A' },
    { id: 'B', text: 'Option B' },
  ] as unknown as Record<string, unknown>,
  correctAnswer,
  createdAt: now,
  updatedAt: now,
});

describe('Tests HTTP flow (API-014)', () => {
  let repo: InMemoryTestRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new InMemoryTestRepository();
    repo.seedTest(makeTest(TEST_ID, 'Full Flow Test'), [
      makeQuestion(Q1_ID, ['A'], 1),
      makeQuestion(Q2_ID, ['B'], 2),
    ]);
    repo.seedTest(makeTest(EMPTY_TEST_ID, 'Empty Test'), []);
    app = buildApp(repo);
  });

  it('reuses active session on start, returns 409 on second submit, and blocks questions after submit', async () => {
    const start1 = await request(app)
      .post(`/api/tests/${TEST_ID}/start`)
      .set('x-user-id', USER_ID);
    expect(start1.status).toBe(201);
    const sessionId = start1.body.data.sessionId as string;

    const start2 = await request(app)
      .post(`/api/tests/${TEST_ID}/start`)
      .set('x-user-id', USER_ID);
    expect(start2.status).toBe(201);
    expect(start2.body.data.sessionId).toBe(sessionId);

    const questionsBefore = await request(app)
      .get(`/api/tests/${TEST_ID}/questions`)
      .query({ sessionId })
      .set('x-user-id', USER_ID);
    expect(questionsBefore.status).toBe(200);
    expect(questionsBefore.body.data.questions).toHaveLength(2);

    const submit1 = await request(app)
      .post(`/api/tests/${TEST_ID}/submit`)
      .set('x-user-id', USER_ID)
      .send({
        sessionId,
        answers: [
          { questionId: Q1_ID, selectedOption: 'A' },
          { questionId: Q2_ID, selectedOption: 'B' },
        ],
      });
    expect(submit1.status).toBe(201);
    expect(submit1.body.data).toMatchObject({
      score: 20,
      maxScore: 20,
      percentage: 100,
      passed: true,
    });

    const submit2 = await request(app)
      .post(`/api/tests/${TEST_ID}/submit`)
      .set('x-user-id', USER_ID)
      .send({
        sessionId,
        answers: [{ questionId: Q1_ID, selectedOption: 'A' }],
      });
    expect(submit2.status).toBe(409);

    const questionsAfter = await request(app)
      .get(`/api/tests/${TEST_ID}/questions`)
      .query({ sessionId })
      .set('x-user-id', USER_ID);
    expect(questionsAfter.status).toBe(400);
    expect(questionsAfter.body.success).toBe(false);
    expect(questionsAfter.body.error).toMatch(/not active/i);
  });

  it('returns 400 when starting a test with no questions', async () => {
    const res = await request(app)
      .post(`/api/tests/${EMPTY_TEST_ID}/start`)
      .set('x-user-id', USER_ID);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no questions/i);
  });

  it('returns 400 on duplicate or unknown questionId values', async () => {
    const start = await request(app)
      .post(`/api/tests/${TEST_ID}/start`)
      .set('x-user-id', USER_ID);
    const sessionId = start.body.data.sessionId as string;

    const dup = await request(app)
      .post(`/api/tests/${TEST_ID}/submit`)
      .set('x-user-id', USER_ID)
      .send({
        sessionId,
        answers: [
          { questionId: Q1_ID, selectedOption: 'A' },
          { questionId: Q1_ID, selectedOption: 'B' },
        ],
      });
    expect(dup.status).toBe(400);

    const unknown = await request(app)
      .post(`/api/tests/${TEST_ID}/submit`)
      .set('x-user-id', USER_ID)
      .send({
        sessionId,
        answers: [{ questionId: UNKNOWN_Q_ID, selectedOption: 'A' }],
      });
    expect(unknown.status).toBe(400);
  });

  it('keeps no partial answers or submission if persistence fails mid-way', async () => {
    const start = await request(app)
      .post(`/api/tests/${TEST_ID}/start`)
      .set('x-user-id', USER_ID);
    const sessionId = start.body.data.sessionId as string;

    repo.failureHooks = { failOnSubmission: true };

    const res = await request(app)
      .post(`/api/tests/${TEST_ID}/submit`)
      .set('x-user-id', USER_ID)
      .send({
        sessionId,
        answers: [
          { questionId: Q1_ID, selectedOption: 'A' },
          { questionId: Q2_ID, selectedOption: 'B' },
        ],
      });

    expect(res.status).toBe(500);
    expect(await repo.getAnswersBySessionId(sessionId)).toHaveLength(0);
    expect(await repo.getSubmissionBySessionId(sessionId)).toBeNull();
    expect((await repo.getSessionById(sessionId))?.isActive).toBe(true);
  });
});
