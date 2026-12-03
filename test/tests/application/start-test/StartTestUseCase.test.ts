
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { StartTestUseCase } from '../../../../src/tests/application/start-test/StartTestUseCase';

import { InMemoryTestRepository } from '../../helpers/in-memory-test.repository';

import {
  createTest,
  TEST_ID,
  USER_ID,
  FIXED_DATE,
} from '../../helpers/test-fixtures';

describe('StartTestUseCase', () => {
  let repository: InMemoryTestRepository;
  let useCase: StartTestUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_DATE);

    repository = new InMemoryTestRepository();
    useCase = new StartTestUseCase(repository);

    repository.tests.push(createTest());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts an active test successfully', async () => {
    const result = await useCase.execute(TEST_ID, USER_ID);

    expect(result.sessionId).toBe('session-1');
    expect(result.testId).toBe(TEST_ID);
    expect(result.testName).toBe('Programming Fundamentals');
    expect(result.duration).toBe(60);
    expect(repository.sessions).toHaveLength(1);
  });

  it('rejects a test that does not exist', async () => {
    await expect(
      useCase.execute('unknown-test', USER_ID)
    ).rejects.toThrow('Test not found');

    expect(repository.sessions).toHaveLength(0);
  });

  it('rejects an inactive test', async () => {
    repository.tests = [
      createTest({ isActive: false }),
    ];

    await expect(
      useCase.execute(TEST_ID, USER_ID)
    ).rejects.toThrow('Test is not active');

    expect(repository.sessions).toHaveLength(0);
  });

  it('calculates the session expiration correctly', async () => {
    const result = await useCase.execute(TEST_ID, USER_ID);

    expect(result.startedAt).toEqual(FIXED_DATE);

    expect(result.expiresAt).toEqual(
      new Date('2026-01-01T13:00:00.000Z')
    );
  });

  it('calculates the remaining time in seconds', async () => {
    repository.tests = [
      createTest({ duration: 30 }),
    ];

    const result = await useCase.execute(TEST_ID, USER_ID);

    expect(result.remainingTime).toBe(1800);
  });

  it('returns the total number of questions', async () => {
    const result = await useCase.execute(TEST_ID, USER_ID);

    expect(result.totalQuestions).toBe(2);
  });

  it('associates the session with the correct user and test', async () => {
    await useCase.execute(TEST_ID, USER_ID);

    expect(repository.sessions[0]).toMatchObject({
      userId: USER_ID,
      testId: TEST_ID,
      isActive: true,
    });
  });
});
