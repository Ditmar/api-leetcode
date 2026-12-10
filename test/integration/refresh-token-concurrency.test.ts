import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { RefreshToken } from '../../src/auth/domain/refresh-token';
import { RefreshTokenToken } from '../../src/auth/domain/refresh-token-token';
import { AuthUserId } from '../../src/auth/domain/auth-user-id';
import { RefreshTokenPrismaRepository } from '../../src/auth/infrastructure/repository/refresh-token-prisma-repository';
import { createUser } from './support/factories';
import { useIntegrationContext } from './support/test-context';

describe('Refresh token concurrency', () => {
  const { prisma } = useIntegrationContext();

  it('revokes the replacement token when replay revocation races with rotation', async () => {
    const user = await createUser(prisma);
    const repository = new RefreshTokenPrismaRepository(prisma);
    const expiresAt = new Date(Date.now() + 60_000);

    const oldToken = new RefreshTokenToken('active-token');
    const replacementToken = new RefreshToken(
      randomUUID(),
      'replacement-token',
      user.id,
      expiresAt
    );

    await repository.create(
      new RefreshToken(randomUUID(), 'active-token', user.id, expiresAt)
    );

    await Promise.all([
      repository.revokeAllByUserId(new AuthUserId(user.id)),
      repository.rotate(oldToken, replacementToken),
    ]);

    const activeTokens = await prisma.refreshToken.findMany({
      where: {
        userId: user.id,
        isRevoked: false,
      },
    });

    const revokedOldToken = await repository.findByToken(oldToken);
    const replacement = await repository.findByToken(
      new RefreshTokenToken('replacement-token')
    );

    expect(activeTokens).toHaveLength(0);
    expect(revokedOldToken?.isRevoked.getValue()).toBe(true);

    if (replacement) {
      expect(replacement.isRevoked.getValue()).toBe(true);
    }
  });
});
