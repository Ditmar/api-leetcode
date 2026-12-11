import { Prisma, type PrismaClient } from '@prisma/client';
import type {
  AdminTest,
  Difficulty,
  Page,
  PageQuery,
  TestAdminRepository,
  TestInput,
} from '../../domain/admin-content';

const withCounts = {
  _count: {
    select: { questions: true, testSessions: true, submissions: true },
  },
} as const;
type TestRow = Prisma.TestGetPayload<{ include: typeof withCounts }>;

const toTest = (row: TestRow): AdminTest => ({
  id: row.id,
  name: row.name,
  description: row.description,
  companyId: row.companyId,
  difficulty: row.difficulty as Difficulty,
  duration: row.duration,
  isActive: row.isActive,
  questionCount: row._count.questions,
  sessionCount: row._count.testSessions,
  submissionCount: row._count.submissions,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

/** Prisma wants `Prisma.JsonNull` instead of `null` for an empty JSON column. */
const json = (value: Prisma.JsonValue | null) =>
  value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue);

export class PrismaTestAdminRepository implements TestAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list({ page, pageSize, search }: PageQuery): Promise<Page<AdminTest>> {
    const where: Prisma.TestWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.test.findMany({
        where,
        include: withCounts,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.test.count({ where }),
    ]);
    return { items: rows.map(toTest), total };
  }

  async findById(id: string): Promise<AdminTest | null> {
    const row = await this.prisma.test.findUnique({
      where: { id },
      include: withCounts,
    });
    return row ? toTest(row) : null;
  }

  async create(input: TestInput): Promise<AdminTest> {
    return toTest(
      await this.prisma.test.create({ data: input, include: withCounts })
    );
  }

  async update(id: string, input: Partial<TestInput>): Promise<AdminTest> {
    return toTest(
      await this.prisma.test.update({
        where: { id },
        data: input,
        include: withCounts,
      })
    );
  }

  async copy(id: string, name: string): Promise<AdminTest> {
    return this.prisma.$transaction(async tx => {
      const original = await tx.test.findUniqueOrThrow({
        where: { id },
        include: { questions: { orderBy: { order: 'asc' } } },
      });

      const created = await tx.test.create({
        data: {
          name,
          description: original.description,
          companyId: original.companyId,
          difficulty: original.difficulty,
          duration: original.duration,
          isActive: false,
          questions: {
            create: original.questions.map(question => ({
              type: question.type,
              text: question.text,
              difficulty: question.difficulty,
              points: question.points,
              timeLimit: question.timeLimit,
              order: question.order,
              options: json(question.options),
              selectionMode: question.selectionMode,
              correctAnswer: json(question.correctAnswer),
              programmingData: json(question.programmingData),
            })),
          },
        },
        include: withCounts,
      });
      return toTest(created);
    });
  }
}
