import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { EnrollmentPrismaRepository } from '../../../src/course/infrastructure/repository/enrollment-prisma-repository';
import { AlreadyEnrolledError } from '../../../src/course/domain/errors';

describe('EnrollmentPrismaRepository', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const courseId = '22222222-2222-4222-8222-222222222222';

  const prisma = {
    enrollment: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  let repository: EnrollmentPrismaRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new EnrollmentPrismaRepository(prisma as never);
  });

  it('convierte el error P2002 en AlreadyEnrolledError', async () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: '6.19.0',
        meta: {
          target: ['userId', 'courseId'],
        },
      }
    );

    prisma.enrollment.create.mockRejectedValue(prismaError);

    await expect(
      repository.create(userId, courseId)
    ).rejects.toBeInstanceOf(AlreadyEnrolledError);
  });

  it('propaga otros errores de Prisma sin modificarlos', async () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'Foreign key constraint failed',
      {
        code: 'P2003',
        clientVersion: '6.19.0',
      }
    );

    prisma.enrollment.create.mockRejectedValue(prismaError);

    await expect(
      repository.create(userId, courseId)
    ).rejects.toBe(prismaError);
  });

  it('elimina una inscripciÃ³n existente', async () => {
    prisma.enrollment.deleteMany.mockResolvedValue({ count: 1 });
    const result = await repository.delete(userId, courseId);
    expect(result).toBe(true);
    expect(prisma.enrollment.deleteMany).toHaveBeenCalledWith({
      where: { userId, courseId },
    });
  });

  it('devuelve false cuando no existe la inscripciÃ³n', async () => {
    prisma.enrollment.deleteMany.mockResolvedValue({ count: 0 });
    const result = await repository.delete(userId, courseId);
    expect(result).toBe(false);
  });
});
