
import { describe, it, expect, beforeEach } from 'vitest';

import { AuthGetMe } from '../../../src/auth/application/auth-get-me/auth-get-me';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { AuthUser } from '../../../src/auth/domain/auth-user';
import { UserNotFoundError } from '../../../src/auth/domain/errors/auth-errors';

describe('AuthGetMe', () => {
  let repository: AuthMockRepository;
  let useCase: AuthGetMe;

  const createdAt = new Date('2026-01-01T12:00:00.000Z');

  beforeEach(async () => {
    repository = new AuthMockRepository();
    useCase = new AuthGetMe(repository);

    const user = new AuthUser(
      'user-1',
      'Ana',
      'ana@mail.com',
      'a'.repeat(60),
      createdAt
    );

    await repository.create(user);
  });

  it('returns the authenticated user information', async () => {
    const result = await useCase.execute('user-1');

    expect(result).toEqual({
      id: 'user-1',
      name: 'Ana',
      email: 'ana@mail.com',
      createdAt: createdAt.toISOString(),
    });
  });

  it('rejects a user that does not exist', async () => {
    await expect(
      useCase.execute('unknown-user')
    ).rejects.toBeInstanceOf(UserNotFoundError);
  });

  it('rejects an empty user identifier', async () => {
    await expect(
      useCase.execute('')
    ).rejects.toThrow('User ID cannot be empty');
  });

  it('does not expose the hashed password', async () => {
    const result = await useCase.execute('user-1');

    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('hashedPassword');
  });
});
