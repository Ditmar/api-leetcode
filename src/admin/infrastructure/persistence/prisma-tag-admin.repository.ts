import { Prisma, type PrismaClient } from '@prisma/client';
import type {
  AdminTag,
  Page,
  PageQuery,
  TagAdminRepository,
} from '../../domain/admin-content';
import { TagNameTakenError } from '../../domain/admin-errors';

const withCount = { _count: { select: { problems: true } } } as const;
type TagRow = Prisma.TagGetPayload<{ include: typeof withCount }>;

const toTag = (row: TagRow): AdminTag => ({
  id: row.id,
  name: row.name,
  problemCount: row._count.problems,
  createdAt: row.createdAt,
});

export class PrismaTagAdminRepository implements TagAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list({ page, pageSize, search }: PageQuery): Promise<Page<AdminTag>> {
    const where: Prisma.TagWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.tag.findMany({
        where,
        include: withCount,
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.tag.count({ where }),
    ]);
    return { items: rows.map(toTag), total };
  }

  async findById(id: string): Promise<AdminTag | null> {
    const row = await this.prisma.tag.findUnique({
      where: { id },
      include: withCount,
    });
    return row ? toTag(row) : null;
  }

  async findByName(name: string): Promise<AdminTag | null> {
    const row = await this.prisma.tag.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      include: withCount,
    });
    return row ? toTag(row) : null;
  }

  async create(input: { name: string }): Promise<AdminTag> {
    return toTag(
      await this.uniqueName(input.name, () =>
        this.prisma.tag.create({ data: input, include: withCount })
      )
    );
  }

  async update(id: string, input: { name: string }): Promise<AdminTag> {
    return toTag(
      await this.uniqueName(input.name, () =>
        this.prisma.tag.update({
          where: { id },
          data: input,
          include: withCount,
        })
      )
    );
  }

  async delete(id: string): Promise<void> {
    await this.prisma.tag.delete({ where: { id } });
  }

  /** Two admins saving the same name at once: the unique index decides (409). */
  private async uniqueName<T>(name: string, write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new TagNameTakenError(name);
      }
      throw error;
    }
  }
}
