import express, { Application } from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestController } from '../../src/tests/infraestructure/controller/TestController';
import { createTestRoutes } from '../../src/tests/infraestructure/routes/test-routes';

const { JWT_SECRET } = vi.hoisted(() => ({
  JWT_SECRET: 'api-001-test-only-secret',
}));

vi.mock('@config', () => ({
  config: {
    JWT: {
      secret: JWT_SECRET,
    },
  },
}));

vi.mock('@logger', () => ({
  default: {
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const TEST_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const QUESTION_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_USER_ID = '55555555-5555-4555-8555-555555555555';

const answers = [
  {
    questionId: QUESTION_ID,
    selectedOption: 'A',
  },
];

type UseCases = ConstructorParameters<typeof TestController>;
type Route = 'start' | 'questions' | 'submit';

describe('API-001 JWT authentication', () => {
  let app: Application;

  const startTest = vi.fn().mockResolvedValue({});
  const getQuestions = vi.fn().mockResolvedValue({});
  const submitTest = vi.fn().mockResolvedValue({});

  beforeEach(() => {
    vi.clearAllMocks();

    const controller = new TestController(
      { execute: vi.fn() } as unknown as UseCases[0],
      { execute: vi.fn() } as unknown as UseCases[1],
      { execute: startTest } as unknown as UseCases[2],
      { execute: getQuestions } as unknown as UseCases[3],
      { execute: submitTest } as unknown as UseCases[4],
      { execute: vi.fn() } as unknown as UseCases[5],
      { execute: vi.fn() } as unknown as UseCases[6],
      { execute: vi.fn() } as unknown as UseCases[7],
      { execute: vi.fn() } as unknown as UseCases[8]
    );

    app = express();
    app.use(express.json());
    app.use('/api/tests', createTestRoutes(controller));
  });

  const callRoute = (route: Route) => {
    const url = `/api/tests/${TEST_ID}`;

    switch (route) {
      case 'start':
        return request(app).post(`${url}/start`);

      case 'questions':
        return request(app)
          .get(`${url}/questions`)
          .query({ sessionId: SESSION_ID });

      case 'submit':
        return request(app)
          .post(`${url}/submit`)
          .send({ sessionId: SESSION_ID, answers });
    }
  };

  const createToken = () =>
    jwt.sign({ id: USER_ID, email: 'test@example.com' }, JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });

  const expectNoUseCaseCalls = () => {
    expect(startTest).not.toHaveBeenCalled();
    expect(getQuestions).not.toHaveBeenCalled();
    expect(submitTest).not.toHaveBeenCalled();
  };

  const routes: Route[] = ['start', 'questions', 'submit'];

  it.each(routes)('rejects %s when only x-user-id is provided', async route => {
    const response = await callRoute(route).set('x-user-id', USER_ID);

    expect(response.status).toBe(401);
    expectNoUseCaseCalls();
  });

  it.each(routes)('rejects %s without authentication', async route => {
    const response = await callRoute(route);

    expect(response.status).toBe(401);
    expectNoUseCaseCalls();
  });

  it.each(routes)('rejects %s with an invalid JWT', async route => {
    const response = await callRoute(route).set(
      'Authorization',
      'Bearer invalid-token'
    );

    expect(response.status).toBe(401);
    expectNoUseCaseCalls();
  });

  it('starts a test using the authenticated JWT user', async () => {
    const response = await callRoute('start')
      .set('Authorization', `Bearer ${createToken()}`)
      .set('x-user-id', OTHER_USER_ID);

    expect(response.status).toBe(201);
    expect(startTest).toHaveBeenCalledWith(TEST_ID, USER_ID);
  });

  it('gets questions using the authenticated JWT user', async () => {
    const response = await callRoute('questions')
      .set('Authorization', `Bearer ${createToken()}`)
      .set('x-user-id', OTHER_USER_ID);

    expect(response.status).toBe(200);
    expect(getQuestions).toHaveBeenCalledWith(TEST_ID, SESSION_ID, USER_ID);
  });

  it('submits answers using the authenticated JWT user', async () => {
    const response = await callRoute('submit')
      .set('Authorization', `Bearer ${createToken()}`)
      .set('x-user-id', OTHER_USER_ID);

    expect(response.status).toBe(201);
    expect(submitTest).toHaveBeenCalledWith(
      TEST_ID,
      SESSION_ID,
      [{ questionId: QUESTION_ID, selectedOptions: ['A'] }],
      USER_ID
    );
  });
});
