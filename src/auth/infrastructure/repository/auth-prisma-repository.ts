import { Prisma, PrismaClient } from '@prisma/client';
import { AuthRepository } from '../../domain/repository/auth-repository';
import { AuthUser } from '../../domain/auth-user';
import { AuthUserEmail } from '../../domain/auth-user-email';
import { AuthUserId } from '../../domain/auth-user-id';
import { UserAlreadyExistsError } from '../../domain/errors/auth-errors';

export class AuthPrismaRepository implements AuthRepository {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async create(user: AuthUser): Promise<AuthUser> {
    try {
      const createdUser = await this.prisma.user.create({
        data: {
          id: user.id.getValue(),
          name: user.name.getValue(),
          email: user.email.getValue(),
          password: user.password.getValue(),
          createdAt: user.createdAt.getValue(),
        },
      });

      return new AuthUser(
        createdUser.id,
        createdUser.name,
        createdUser.email,
        createdUser.password,
        createdUser.createdAt
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const target = error.meta?.target;

        if (Array.isArray(target) && target.includes('email')) {
          throw new UserAlreadyExistsError(user.email.getValue());
        }
      }

      throw error;
    }
  }

  async findByEmail(email: AuthUserEmail): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: {
        email: email.getValue(),
      },
    });

    if (!user) {
      return null;
    }

    return new AuthUser(
      user.id,
      user.name,
      user.email,
      user.password,
      user.createdAt
    );
  }

  async findById(id: AuthUserId): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: {
        id: id.getValue(),
      },
    });

    if (!user) {
      return null;
    }

    return new AuthUser(
      user.id,
      user.name,
      user.email,
      user.password,
      user.createdAt
    );
  }
}
