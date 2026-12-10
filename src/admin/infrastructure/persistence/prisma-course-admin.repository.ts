import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  AdminCourse,
  CourseAdminRepository,
  CourseInput,
  Page,
  PageQuery,
} from '../../domain/admin-content';

const withCounts = {
  _count: { select: { lessons: true, enrollments: true } },
} as const;
type CourseRow = Prisma.CourseGetPayload<{ include: typeof withCounts }>;

const toCourse = (row: CourseRow): AdminCourse => ({
  id: row.id,
  title: row.title,
  description: row.description,
  isActive: row.isActive,
  lessonCount: row._count.lessons,
  enrollmentCount: row._count.enrollments,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export class PrismaCourseAdminRepository implements CourseAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list({
    page,
    pageSize,
    search,
  }: PageQuery): Promise<Page<AdminCourse>> {
    const where: Prisma.CourseWhereInput = search
      ? { title: { contains: search, mode: 'insensitive' } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: withCounts,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.course.count({ where }),
    ]);
    return { items: rows.map(toCourse), total };
  }

  async findById(id: string): Promise<AdminCourse | null> {
    const row = await this.prisma.course.findUnique({
      where: { id },
      include: withCounts,
    });
    return row ? toCourse(row) : null;
  }

  async create(input: CourseInput): Promise<AdminCourse> {
    return toCourse(
      await this.prisma.course.create({ data: input, include: withCounts })
    );
  }

  async update(id: string, input: Partial<CourseInput>): Promise<AdminCourse> {
    return toCourse(
      await this.prisma.course.update({
        where: { id },
        data: input,
        include: withCounts,
      })
    );
  }
}
