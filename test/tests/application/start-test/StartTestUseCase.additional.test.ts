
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

describe('StartTestUseCase additional scenarios', () => {
  let repository: InMemoryTestRepository;
  let useCase: StartTestUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_DATE);

    repository = new InMemoryTestRepository();
    useCase = new StartTestUseCase(repository);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('handles tests without loaded questions', async () => {
    repository.tests.push(
      createTest({ questions: undefined })
    );

    const result = await useCase.execute(
      TEST_ID,
      USER_ID
    );

    expect(result.totalQuestions).toBe(0);
    expect(repository.sessions).toHaveLength(1);
  });

  it('handles tests with an empty question list', async () => {
    repository.tests.push(
      createTest({ questions: [] })
    );

    const result = await useCase.execute(
      TEST_ID,
      USER_ID
    );

    expect(result.totalQuestions).toBe(0);
  });

  it('calculates the expiration for a one-minute test', async () => {
    repository.tests.push(
      createTest({ duration: 1 })
    );

    const result = await useCase.execute(
      TEST_ID,
      USER_ID
    );

    expect(result.remainingTime).toBe(60);

    expect(result.expiresAt).toEqual(
      new Date(FIXED_DATE.getTime() + 60000)
    );
  });

  it('does not create a session for a nonexistent test', async () => {
    const spy = vi.spyOn(
      repository,
      'createSession'
    );

    await expect(
      useCase.execute('unknown-test', USER_ID)
    ).rejects.toThrow('Test not found');

    expect(spy).not.toHaveBeenCalled();
  });

  it('does not create a session for an inactive test', async () => {
    repository.tests.push(
      createTest({ isActive: false })
    );

    const spy = vi.spyOn(
      repository,
      'createSession'
    );

    await expect(
      useCase.execute(TEST_ID, USER_ID)
    ).rejects.toThrow('Test is not active');

    expect(spy).not.toHaveBeenCalled();
  });
});
