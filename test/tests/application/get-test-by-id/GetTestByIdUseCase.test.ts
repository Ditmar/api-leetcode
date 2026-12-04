
import { describe, it, expect } from 'vitest';
import { GetTestByIdUseCase } from '../../../../src/tests/application/get-test-by-id/GetTestByIdUseCase';
import type {
  TestRepository,
} from '../../../../src/tests/domain/repositories/TestRepository';
import type { Test } from '../../../../src/tests/domain/entities/Test';

const TEST_ID = '11111111-1111-4111-8111-111111111111';
const now = new Date();

const testData: Test = {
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
  questions: [
    {
      id: 'q-1',
      type: 'MCQ',
      difficulty: 'EASY',
      points: 2,
    },
    {
      id: 'q-2',
      type: 'PROGRAMMING',
      difficulty: 'MEDIUM',
      points: 3,
    },
    {
      id: 'q-3',
      type: 'MCQ',
      difficulty: 'HARD',
      points: 5,
    },
  ],
};

const buildUseCase = (test: Test | null) => {
  const repo = {
    getById: async (_id: string) => test,
  } as unknown as TestRepository;

  return new GetTestByIdUseCase(repo);
};

describe('GetTestByIdUseCase - API-017', () => {
  it('devuelve los datos de un test activo', async () => {
    const result = await buildUseCase(testData).execute(TEST_ID);

    expect(result.id).toBe(TEST_ID);
    expect(result.company).toBeNull();
    expect(result.isActive).toBe(true);
    expect(result.totalQuestions).toBe(3);

    expect(result.questionsByType).toEqual({
      mcq: 2,
      programming: 1,
    });

    expect(result.questionsByDifficulty).toEqual({
      EASY: 1,
      MEDIUM: 1,
      HARD: 1,
    });

    expect(result.maxScore).toBe(10);
  });

  it('rechaza un test inactivo para usuarios normales', async () => {
    const inactiveTest: Test = {
      ...testData,
      isActive: false,
    };

    await expect(
      buildUseCase(inactiveTest).execute(TEST_ID)
    ).rejects.toThrow('Test not found');
  });

  it('permite a un administrador consultar un test inactivo', async () => {
    const inactiveTest: Test = {
      ...testData,
      isActive: false,
    };

    const result = await buildUseCase(inactiveTest).execute(
      TEST_ID,
      true
    );

    expect(result.id).toBe(TEST_ID);
    expect(result.isActive).toBe(false);
    expect(result.company).toBeNull();
  });

  it('rechaza un test inexistente incluso para administradores', async () => {
    await expect(
      buildUseCase(null).execute(TEST_ID, true)
    ).rejects.toThrow('Test not found');
  });
});
