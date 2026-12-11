
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { config } from '@config';

import { createApp } from '../../../src/app';
import type { Controllers } from '../../../src/container';
import { TestController } from '../../../src/tests/infraestructure/controller/TestController';

import { GetTestsUseCase } from '../../../src/tests/application/get-tests/GetTestsUseCase';
import { GetTestByIdUseCase } from '../../../src/tests/application/get-test-by-id/GetTestByIdUseCase';
import { StartTestUseCase } from '../../../src/tests/application/start-test/StartTestUseCase';
import { GetQuestionsUseCase } from '../../../src/tests/application/get-questions/GetQuestionsUseCase';
import { SubmitTestUseCase } from '../../../src/tests/application/submit-test/SubmitTestUseCase';
import { GetTestSessionUseCase } from '../../../src/tests/application/get-test-session/GetTestSessionUseCase';
import { SaveTestAnswersUseCase } from '../../../src/tests/application/save-test-answers/SaveTestAnswersUseCase';
import { GetTestResultUseCase } from '../../../src/tests/application/get-test-result/GetTestResultUseCase';
import { GetTestHistoryUseCase } from '../../../src/tests/application/get-test-history/GetTestHistoryUseCase';

import type { Test } from '../../../src/tests/domain/entities/Test';
import type { TestRepository } from '../../../src/tests/domain/repositories/TestRepository';

const ACTIVE_TEST_ID = '11111111-1111-4111-8111-111111111111';
const INACTIVE_TEST_ID = '22222222-2222-4222-8222-222222222222';

const now = new Date();

const activeTest: Test = {
  id: ACTIVE_TEST_ID,
  name: 'Test activo',
  description: 'Test para pruebas de autorización',
  companyId: null,
  difficulty: 'EASY',
  duration: 30,
  isActive: true,
  createdAt: now,
  updatedAt: now,
  company: null,
  questions: [],
};

const inactiveTest: Test = {
  ...activeTest,
  id: INACTIVE_TEST_ID,
  name: 'Test inactivo',
  isActive: false,
};

const tests: Record<string, Test> = {
  [ACTIVE_TEST_ID]: activeTest,
  [INACTIVE_TEST_ID]: inactiveTest,
};

const buildToken = (role: 'USER' | 'ADMIN'): string => {
  return jwt.sign(
    {
      id: `${role.toLowerCase()}-id`,
      email: `${role.toLowerCase()}@example.com`,
      role,
    },
    config.JWT.secret,
    {
      algorithm: 'HS256',
      expiresIn: '1h',
    }
  );
};

const unused = <T>(): T => ({}) as T;

const buildApp = () => {
  const repository = {
    getById: async (id: string): Promise<Test | null> => {
      return tests[id] ?? null;
    },
  } as unknown as TestRepository;

  const testController = new TestController(
    unused<GetTestsUseCase>(),
    new GetTestByIdUseCase(repository),
    unused<StartTestUseCase>(),
    unused<GetQuestionsUseCase>(),
    unused<SubmitTestUseCase>(),
    unused<GetTestSessionUseCase>(),
    unused<SaveTestAnswersUseCase>(),
    unused<GetTestResultUseCase>(),
    unused<GetTestHistoryUseCase>()
  );

  const controllers: Controllers = {
    auth: unused<Controllers['auth']>(),
    tests: testController,
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),
    course: unused<Controllers['course']>(),
    explore: unused<Controllers['explore']>(),
    admin: unused<Controllers['admin']>(),
    refreshTokenRepository: unused<Controllers['refreshTokenRepository']>(),
  };

  return createApp({
    controllers,
    checkDatabase: async () => {},
  });
};

describe('GET /api/tests/:id - Authorization', () => {
  it('permite a un visitante consultar un test activo', async () => {
    const response = await request(buildApp()).get(
      `/api/tests/${ACTIVE_TEST_ID}`
    );

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.isActive).toBe(true);
  });

  it('devuelve 404 a un visitante que consulta un test inactivo', async () => {
    const response = await request(buildApp()).get(
      `/api/tests/${INACTIVE_TEST_ID}`
    );

    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Test not found');
  });

  it('permite a un usuario normal consultar un test activo', async () => {
    const token = buildToken('USER');

    const response = await request(buildApp())
      .get(`/api/tests/${ACTIVE_TEST_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.isActive).toBe(true);
  });

  it('devuelve 404 a un administrador que consulta un test inactivo', async () => {
    const token = buildToken('ADMIN');

    const response = await request(buildApp())
      .get(`/api/tests/${INACTIVE_TEST_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Test not found');
  });

  it('ignora un token inválido al consultar un test público', async () => {
    const response = await request(buildApp())
      .get(`/api/tests/${INACTIVE_TEST_ID}`)
      .set('Authorization', 'Bearer token-invalido');

    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Test not found');
  });
});
