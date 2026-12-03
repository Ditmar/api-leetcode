import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { AuthLogout } from '../../../src/auth/application/auth-logout/auth-logout';
import { AuthUserId } from '../../../src/auth/domain/auth-user-id';
import { RefreshToken } from '../../../src/auth/domain/refresh-token';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('AuthLogout', () => {
  it('is idempotent for an unknown refresh token', async () => {
    const logout = new AuthLogout(new InMemoryRefreshTokenRepository());
    await expect(logout.execute('unknown-token')).resolves.toBeUndefined();
  });

  it('revokes every token for logout-all', async () => {
    const repository = new InMemoryRefreshTokenRepository();
    const userId = 'user-1';
    await repository.create(
      new RefreshToken(
        randomUUID(),
        'token-one',
        userId,
        new Date(Date.now() + 60_000)
      )
    );
    await repository.create(
      new RefreshToken(
        randomUUID(),
        'token-two',
        userId,
        new Date(Date.now() + 60_000)
      )
    );

    await new AuthLogout(repository).executeAll(userId);

    expect(repository.tokens.every(token => token.isRevoked.getValue())).toBe(
      true
    );
    expect(await repository.findByUserId(new AuthUserId(userId))).toHaveLength(
      2
    );
  });
});
