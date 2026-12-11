import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  AdminCompany,
  CompanyAdminRepository,
  CompanyInput,
  Page,
  PageQuery,
} from '../../domain/admin-content';

const withCount = { _count: { select: { tests: true } } } as const;
type CompanyRow = Prisma.CompanyGetPayload<{ include: typeof withCount }>;

const toCompany = (row: CompanyRow): AdminCompany => ({
  id: row.id,
  name: row.name,
  logo: row.logo,
  testCount: row._count.tests,
  createdAt: row.createdAt,
});

export class PrismaCompanyAdminRepository implements CompanyAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list({
    page,
    pageSize,
    search,
  }: PageQuery): Promise<Page<AdminCompany>> {
    const where: Prisma.CompanyWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.company.findMany({
        where,
        include: withCount,
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.company.count({ where }),
    ]);
    return { items: rows.map(toCompany), total };
  }

  async findById(id: string): Promise<AdminCompany | null> {
    const row = await this.prisma.company.findUnique({
      where: { id },
      include: withCount,
    });
    return row ? toCompany(row) : null;
  }

  async create(input: CompanyInput): Promise<AdminCompany> {
    return toCompany(
      await this.prisma.company.create({ data: input, include: withCount })
    );
  }

  async update(
    id: string,
    input: Partial<CompanyInput>
  ): Promise<AdminCompany> {
    return toCompany(
      await this.prisma.company.update({
        where: { id },
        data: input,
        include: withCount,
      })
    );
  }

  async delete(id: string): Promise<void> {
    await this.prisma.company.delete({ where: { id } });
  }
}
