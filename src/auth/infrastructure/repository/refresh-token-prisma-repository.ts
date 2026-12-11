import { Prisma, PrismaClient } from '@prisma/client';
import { RefreshTokenRepository } from '../../domain/repository/refresh-token-repository';
import { RefreshToken } from '../../domain/refresh-token';
import { RefreshTokenToken } from '../../domain/refresh-token-token';
import { AuthUserId } from '../../domain/auth-user-id';
import { hashRefreshToken } from '../../domain/refresh-token-hash';

export class RefreshTokenPrismaRepository implements RefreshTokenRepository {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Serializes every refresh-token mutation for the same user.
   * The lock is held until the surrounding transaction commits.
   */
  private async lockUser(
    tx: Prisma.TransactionClient,
    userId: string
  ): Promise<void> {
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${userId} FOR UPDATE
    `;
  }

  async create(refreshToken: RefreshToken): Promise<RefreshToken> {
    await this.prisma.$transaction(async tx => {
      await this.lockUser(tx, refreshToken.userId.getValue());

      await tx.refreshToken.create({
        data: {
          id: refreshToken.id.getValue(),
          token: hashRefreshToken(refreshToken.token.getValue()),
          userId: refreshToken.userId.getValue(),
          expiresAt: refreshToken.expiresAt.getValue(),
          createdAt: refreshToken.createdAt.getValue(),
          isRevoked: refreshToken.isRevoked.getValue(),
        },
      });
    });

    return refreshToken;
  }

  async findByToken(token: RefreshTokenToken): Promise<RefreshToken | null> {
    const refreshToken = await this.prisma.refreshToken.findUnique({
      where: {
        token: hashRefreshToken(token.getValue()),
      },
    });

    if (!refreshToken) {
      return null;
    }

    return new RefreshToken(
      refreshToken.id,
      refreshToken.token,
      refreshToken.userId,
      refreshToken.expiresAt,
      refreshToken.createdAt,
      refreshToken.isRevoked
    );
  }

  async findByUserId(userId: AuthUserId): Promise<RefreshToken[]> {
    const tokens = await this.prisma.refreshToken.findMany({
      where: {
        userId: userId.getValue(),
        isRevoked: false,
      },
    });

    return tokens.map(
      token =>
        new RefreshToken(
          token.id,
          token.token,
          token.userId,
          token.expiresAt,
          token.createdAt,
          token.isRevoked
        )
    );
  }

  async revoke(token: RefreshTokenToken): Promise<void> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: {
        token: hashRefreshToken(token.getValue()),
      },
      select: {
        userId: true,
      },
    });

    if (!existing) {
      throw new Error('Refresh token not found');
    }

    await this.prisma.$transaction(async tx => {
      await this.lockUser(tx, existing.userId);

      await tx.refreshToken.update({
        where: {
          token: hashRefreshToken(token.getValue()),
        },
        data: {
          isRevoked: true,
        },
      });
    });
  }

  async revokeIfActive(token: RefreshTokenToken): Promise<boolean> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: {
        token: hashRefreshToken(token.getValue()),
      },
      select: {
        userId: true,
      },
    });

    if (!existing) {
      return false;
    }

    return this.prisma.$transaction(async tx => {
      await this.lockUser(tx, existing.userId);

      const result = await tx.refreshToken.updateMany({
        where: {
          token: hashRefreshToken(token.getValue()),
          isRevoked: false,
        },
        data: {
          isRevoked: true,
        },
      });

      return result.count === 1;
    });
  }

  async rotate(
    oldToken: RefreshTokenToken,
    newRefreshToken: RefreshToken
  ): Promise<boolean> {
    const maxRetries = 3;
    const userId = newRefreshToken.userId.getValue();

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await this.prisma.$transaction(
          async tx => {
            await this.lockUser(tx, userId);

            const result = await tx.refreshToken.updateMany({
              where: {
                token: hashRefreshToken(oldToken.getValue()),
                userId,
                isRevoked: false,
              },
              data: {
                isRevoked: true,
              },
            });

            if (result.count !== 1) {
              await tx.refreshToken.updateMany({
                where: {
                  userId,
                  isRevoked: false,
                },
                data: {
                  isRevoked: true,
                },
              });

              return false;
            }

            await tx.refreshToken.create({
              data: {
                id: newRefreshToken.id.getValue(),
                token: hashRefreshToken(newRefreshToken.token.getValue()),
                userId,
                expiresAt: newRefreshToken.expiresAt.getValue(),
                createdAt: newRefreshToken.createdAt.getValue(),
                isRevoked: newRefreshToken.isRevoked.getValue(),
              },
            });

            return true;
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          }
        );
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034' &&
          attempt < maxRetries - 1
        ) {
          continue;
        }

        throw error;
      }
    }

    throw new Error('Refresh token rotation failed after retries');
  }

  async revokeAllByUserId(userId: AuthUserId): Promise<void> {
    await this.prisma.$transaction(async tx => {
      await this.lockUser(tx, userId.getValue());

      await tx.refreshToken.updateMany({
        where: {
          userId: userId.getValue(),
          isRevoked: false,
        },
        data: {
          isRevoked: true,
        },
      });
    });
  }

  async deleteExpired(): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }
}
