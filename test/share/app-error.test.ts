import { TestSessionError } from '../../src/tests/domain/entities/TestSessionError';
import { describe, it, expect } from 'vitest';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
  ValidationError,
  isAppError,
} from '../../src/share/domain/errors';
import { GetQuestionsUseCase } from '../../src/tests/application/get-questions/GetQuestionsUseCase';
import { Contest } from '../../src/contests/domain/entities/contest.entity';
import {
  InvalidCredentialsError,
  UserAlreadyExistsError,
  UserNotFoundError,
} from '../../src/auth/domain/errors/auth-errors';
import { AuthUserEmail } from '../../src/auth/domain/auth-user-email';

describe('HTTP error classes', () => {
  it.each([
    [new ValidationError(), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError(), 401, 'UNAUTHORIZED'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
    [new NotFoundError(), 404, 'NOT_FOUND'],
    [new ConflictError(), 409, 'CONFLICT'],
    [new TooManyRequestsError(), 429, 'TOO_MANY_REQUESTS'],
  ])('%o maps to status %i and code %s', (error, status, code) => {
    expect(error.statusCode).toBe(status);
    expect(error.code).toBe(code);
    expect(isAppError(error)).toBe(true);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
  });

  it('allows module-specific codes and details', () => {
    const error = new ConflictError('dup', {
      code: 'USER_ALREADY_EXISTS',
      details: { field: 'email' },
    });
    expect(error.code).toBe('USER_ALREADY_EXISTS');
    expect(error.details).toEqual({ field: 'email' });
  });

  it('does not treat plain errors as AppError', () => {
    expect(isAppError(new Error('not found'))).toBe(false);
  });
});

describe('domain errors extend the shared hierarchy', () => {
  it('maps auth and contest errors to the right status', () => {
    expect(new UserAlreadyExistsError('a@b.c').statusCode).toBe(409);
    expect(new InvalidCredentialsError().statusCode).toBe(401);
    expect(new UserNotFoundError('x').statusCode).toBe(404);
    const now = new Date();
    expect(() =>
      Contest.create(
        '1',
        't',
        'd',
        'EASY',
        'UPCOMING',
        now,
        now,
        60,
        true,
        null,
        now,
        now
      )
    ).toThrow(ValidationError);
  });

  it('value objects throw ValidationError', () => {
    expect(() => new AuthUserEmail('nope')).toThrow(ValidationError);
  });
});

describe('status no longer depends on message text or case', () => {
  it('closed exam sessions retain their typed 409 contract', async () => {
    const useCase = new GetQuestionsUseCase({
      getSessionById: async () => ({
        userId: 'u',
        testId: 't',
        isActive: false,
        expiresAt: new Date(Date.now() + 60000),
      }),
    } as never);
    await expect(useCase.execute('t', 's', 'u')).rejects.toMatchObject({
      statusCode: 409,
      code: 'CLOSED',
    });
  });

  it('expired sessions remain readable for recovery with zero time', async () => {
    const useCase = new GetQuestionsUseCase({
      getSessionById: async () => ({
        userId: 'u',
        testId: 't',
        isActive: true,
        expiresAt: new Date(Date.now() - 1000),
      }),
      getQuestionsByTestId: async () => [],
    } as never);
    await expect(useCase.execute('t', 's', 'u')).resolves.toMatchObject({
      remainingTime: 0,
      questions: [],
    });
  });
});

describe('company exam errors share API-007 status handling', () => {
  it.each([
    ['NOT_FOUND', 404],
    ['EXPIRED', 403],
    ['CLOSED', 409],
    ['UNAVAILABLE', 503],
    ['INVALID_ANSWERS', 400],
  ] as const)(
    '%s keeps status %i independently of the message',
    (code, status) => {
      const error = new TestSessionError(
        code,
        'TEXT THAT DOES NOT NAME THE ERROR'
      );
      expect(isAppError(error)).toBe(true);
      expect(error.statusCode).toBe(status);
      expect(error.code).toBe(code);
    }
  );
});
