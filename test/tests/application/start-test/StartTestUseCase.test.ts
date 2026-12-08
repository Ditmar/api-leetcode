import { describe, it, expect, beforeEach } from 'vitest';
import { StartTestUseCase } from '../../../../src/tests/application/start-test/StartTestUseCase';
import {
  TestNotFoundError,
  TestValidationError,
} from '../../../../src/tests/domain/errors/TestErrors';
import type { Question } from '../../../../src/tests/domain/entities/Question';
import type { Test } from '../../../../src/tests/domain/entities/Test';
import { InMemoryTestRepository } from '../../helpers/in-memory-test-repository';

const TEST_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const Q1_ID = '44444444-4444-4444-8444-444444444441';

const now = new Date();

const makeTest = (overrides: Partial<Test> = {}): Test => ({
  id: TEST_ID,
  name: 'Algorithms Test',
  description: 'Timed test',
  companyId: null,
  difficulty: 'EASY',
  duration: 30,
  isActive: true,
  createdAt: now,
  updatedAt: now,
  ...overrides,
});

const makeQuestion = (): Question => ({
  id: Q1_ID,
  testId: TEST_ID,
  type: 'MCQ',
  text: 'What is O(1)?',
  difficulty: 'EASY',
  points: 5,
  timeLimit: null,
  order: 1,
  correctAnswer: ['A'],
  createdAt: now,
  updatedAt: now,
});

describe('StartTestUseCase (API-014)', () => {
  let repo: InMemoryTestRepository;
  let useCase: StartTestUseCase;

  beforeEach(() => {
    repo = new InMemoryTestRepository();
    useCase = new StartTestUseCase(repo);
  });

  it('rejects starting a test with no questions', async () => {
    repo.seedTest(makeTest(), []);

    await expect(useCase.execute(TEST_ID, USER_ID)).rejects.toBeInstanceOf(
      TestValidationError
    );
    expect(repo.sessions.size).toBe(0);
  });

  it('reuses an existing active, non-expired session instead of creating duplicates', async () => {
    repo.seedTest(makeTest(), [makeQuestion()]);

    const first = await useCase.execute(TEST_ID, USER_ID);
    const second = await useCase.execute(TEST_ID, USER_ID);

    expect(second.sessionId).toBe(first.sessionId);
    expect(repo.sessions.size).toBe(1);
    expect(second.remainingTime).toBeLessThanOrEqual(first.remainingTime);
    expect(second.remainingTime).toBeGreaterThan(0);
  });

  it('creates a new session when the previous session is closed or expired', async () => {
    repo.seedTest(makeTest(), [makeQuestion()]);
    repo.seedSession({
      id: '22222222-2222-4222-8222-222222222221',
      testId: TEST_ID,
      userId: USER_ID,
      startedAt: new Date(Date.now() - 60 * 60 * 1000),
      expiresAt: new Date(Date.now() - 30 * 60 * 1000),
      isActive: true,
    });
    repo.seedSession({
      id: '22222222-2222-4222-8222-222222222222',
      testId: TEST_ID,
      userId: USER_ID,
      startedAt: now,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      isActive: false,
    });

    const result = await useCase.execute(TEST_ID, USER_ID);

    expect(result.sessionId).not.toBe('22222222-2222-4222-8222-222222222221');
    expect(result.sessionId).not.toBe('22222222-2222-4222-8222-222222222222');
    expect(repo.sessions.size).toBe(3);
  });

  it('throws TestNotFoundError when test does not exist', async () => {
    await expect(useCase.execute(TEST_ID, USER_ID)).rejects.toBeInstanceOf(
      TestNotFoundError
    );
  });

  it('throws TestValidationError when test is not active', async () => {
    repo.seedTest(makeTest({ isActive: false }), [makeQuestion()]);

    await expect(useCase.execute(TEST_ID, USER_ID)).rejects.toBeInstanceOf(
      TestValidationError
    );
  });
});
