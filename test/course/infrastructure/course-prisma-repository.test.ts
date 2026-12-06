import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CoursePrismaRepository } from '../../../src/course/infrastructure/repository/course-prisma-repository';

describe('CoursePrismaRepository', () => {
  const prisma = {
    course: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  let repository: CoursePrismaRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.course.findMany.mockResolvedValue([]);
    prisma.course.count.mockResolvedValue(0);
    repository = new CoursePrismaRepository(prisma as never);
  });

  const params = {
    page: 1,
    limit: 10,
  };

  it('consulta cursos activos cuando isActive es true', async () => {
    await repository.getAll({ ...params, isActive: true });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
      })
    );
  });

  it('consulta cursos inactivos cuando isActive es false', async () => {
    await repository.getAll({ ...params, isActive: false });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: false },
      })
    );
  });

  it('consulta solamente cursos activos cuando no se especifica isActive', async () => {
    await repository.getAll(params);

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
      })
    );
  });

  it('ordena por título ascendente', async () => {
    await repository.getAll({ ...params, orderBy: 'title' });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { title: 'asc' },
      })
    );
  });

  it('ordena por número de lecciones ascendente', async () => {
    await repository.getAll({ ...params, orderBy: 'numberOfLessons' });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { numberOfLessons: 'asc' },
      })
    );
  });

  it('ordena por fecha de creación descendente por defecto', async () => {
    await repository.getAll(params);

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { createdAt: 'desc' },
      })
    );
  });

  it('ordena por fecha de creación descendente cuando se especifica createdAt', async () => {
    await repository.getAll({ ...params, orderBy: 'createdAt' });

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { createdAt: 'desc' },
      })
    );
  });
});
