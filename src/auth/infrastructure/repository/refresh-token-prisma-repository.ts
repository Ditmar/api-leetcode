import { Prisma, PrismaClient } from '@prisma/client';
import {
  RefreshTokenRepository,
  RotationResult,
} from '../../domain/repository/refresh-token-repository';
import { RefreshToken } from '../../domain/refresh-token';
import { RefreshTokenToken } from '../../domain/refresh-token-token';
import { AuthUserId } from '../../domain/auth-user-id';

export class RefreshTokenPrismaRepository implements RefreshTokenRepository {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(refreshToken: RefreshToken): Promise<RefreshToken> {
    const created = await this.prisma.$transaction(
      async tx => {
        await this.lockUser(tx, refreshToken.userId.getValue());
        return tx.refreshToken.create({ data: this.toData(refreshToken) });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      }
    );

    return new RefreshToken(
      created.id,
      created.token,
      created.userId,
      created.expiresAt,
      created.createdAt,
      created.isRevoked
    );
  }

  private toData(token: RefreshToken) {
    return {
      id: token.id.getValue(),
      token: token.token.getValue(),
      userId: token.userId.getValue(),
      expiresAt: token.expiresAt.getValue(),
      createdAt: token.createdAt.getValue(),
      isRevoked: token.isRevoked.getValue(),
    };
  }

  private async lockUser(
    tx: Prisma.TransactionClient,
    userId: string
  ): Promise<void> {
    // Serialize issuance, rotation and logout-all for this user across API replicas.
    // Tagged SQL parameters are bound by Prisma, never interpolated into SQL.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
  }

  async rotate(
    token: RefreshTokenToken,
    replacement: RefreshToken
  ): Promise<RotationResult> {
    return this.prisma.$transaction(
      async tx => {
        const userId = replacement.userId.getValue();
        await this.lockUser(tx, userId);
        const current = await tx.refreshToken.findUnique({
          where: { token: token.getValue() },
        });
        if (!current || current.userId !== userId) return 'not_found';
        if (current.isRevoked) {
          await tx.refreshToken.updateMany({
            where: { userId, isRevoked: false },
            data: { isRevoked: true },
          });
          // Return instead of throwing: reuse revocation MUST commit.
          return 'revoked';
        }
        if (current.expiresAt <= new Date()) return 'expired';
        await tx.refreshToken.update({
          where: { id: current.id },
          data: { isRevoked: true },
        });
        await tx.refreshToken.create({ data: this.toData(replacement) });
        return 'rotated';
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    );
  }

  async findByToken(token: RefreshTokenToken): Promise<RefreshToken | null> {
    const refreshToken = await this.prisma.refreshToken.findUnique({
      where: {
        token: token.getValue(),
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
      (token: {
        id: string;
        token: string;
        userId: string;
        expiresAt: Date;
        createdAt: Date;
        isRevoked: boolean;
      }) =>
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
    await this.prisma.refreshToken.updateMany({
      where: {
        token: token.getValue(),
      },
      data: {
        isRevoked: true,
      },
    });
  }

  async revokeAllByUserId(userId: AuthUserId): Promise<void> {
    await this.prisma.$transaction(
      async tx => {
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
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    );
  }

  async deleteExpired(): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: {
        expiresAt: {
          lte: new Date(),
        },
      },
    });
  }
}
