
import { describe, it, expect } from 'vitest';
import { GetTestsUseCase } from '../../../../src/tests/application/get-tests/GetTestsUseCase';
import type {
  TestRepository,
  GetTestsParams,
  TestListItem,
} from '../../../../src/tests/domain/repositories/TestRepository';

const TEST_ID = '11111111-1111-4111-8111-111111111111';
const now = new Date();

const testData: TestListItem = {
  id: TEST_ID,
  name: 'Test de programación',
  description: 'Prueba de ejemplo',
  companyId: null,
  difficulty: 'MEDIUM',
  duration: 60,
  isActive: true,
  createdAt: now,
  updatedAt: now,
  company: null,
  totalQuestions: 3,
  questionsByType: {
    mcq: 2,
    programming: 1,
  },
};

const buildUseCase = () => {
  const repo = {
    getAll: async (_params: GetTestsParams) => ({
      data: [testData],
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    }),
  } as unknown as TestRepository;

  return new GetTestsUseCase(repo);
};

describe('GetTestsUseCase - API-017', () => {
  it('devuelve el conteo correcto de preguntas por tipo', async () => {
    const result = await buildUseCase().execute({
      page: 1,
      limit: 10,
    });

    expect(result.data[0]?.totalQuestions).toBe(3);
    expect(result.data[0]?.questionsByType).toEqual({
      mcq: 2,
      programming: 1,
    });
  });

  it('devuelve company como null cuando el test no tiene empresa', async () => {
    const result = await buildUseCase().execute({
      page: 1,
      limit: 10,
    });

    expect(result.data[0]?.company).toBeNull();
  });
});
