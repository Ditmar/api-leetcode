
import { describe, it, expect, beforeEach } from 'vitest';

import { AuthLogout } from '../../../src/auth/application/auth-logout/auth-logout';
import { RefreshToken } from '../../../src/auth/domain/refresh-token';
import { RefreshTokenNotFoundError } from '../../../src/auth/domain/errors/refresh-token-errors';

import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('AuthLogout', () => {
  let repository: InMemoryRefreshTokenRepository;
  let useCase: AuthLogout;

  beforeEach(async () => {
    repository = new InMemoryRefreshTokenRepository();
    useCase = new AuthLogout(repository);

    const expiresAt = new Date('2099-01-01T12:00:00.000Z');

    await repository.create(
      new RefreshToken(
        '11111111-1111-4111-8111-111111111111',
        'token-1',
        'user-1',
        expiresAt
      )
    );

    await repository.create(
      new RefreshToken(
        '22222222-2222-4222-8222-222222222222',
        'token-2',
        'user-1',
        expiresAt
      )
    );

    await repository.create(
      new RefreshToken(
        '33333333-3333-4333-8333-333333333333',
        'token-3',
        'user-2',
        expiresAt
      )
    );
  });

  it('revokes the requested refresh token', async () => {
    await useCase.execute('token-1');

    expect(
      repository.tokens[0]?.isRevoked.getValue()
    ).toBe(true);
  });

  it('does not revoke unrelated refresh tokens', async () => {
    await useCase.execute('token-1');

    expect(
      repository.tokens[1]?.isRevoked.getValue()
    ).toBe(false);

    expect(
      repository.tokens[2]?.isRevoked.getValue()
    ).toBe(false);
  });

  it('rejects an unknown refresh token', async () => {
    await expect(
      useCase.execute('unknown-token')
    ).rejects.toBeInstanceOf(RefreshTokenNotFoundError);
  });

  it('rejects an empty refresh token', async () => {
    await expect(
      useCase.execute('')
    ).rejects.toThrow('Refresh token cannot be empty');
  });

  it('revokes all refresh tokens belonging to a user', async () => {
    await useCase.executeAll('user-1');

    expect(
      repository.tokens[0]?.isRevoked.getValue()
    ).toBe(true);

    expect(
      repository.tokens[1]?.isRevoked.getValue()
    ).toBe(true);
  });

  it('preserves refresh tokens belonging to other users', async () => {
    await useCase.executeAll('user-1');

    expect(
      repository.tokens[2]?.isRevoked.getValue()
    ).toBe(false);
  });

  it('rejects an empty user identifier', async () => {
    await expect(
      useCase.executeAll('')
    ).rejects.toThrow('User ID cannot be empty');
  });
});
