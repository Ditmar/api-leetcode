import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import {
  Problem,
  StarterCode,
  TestCase,
  type JsonValue,
} from '../../domain/entities/problem.entity';
import { ProblemSlugTakenError } from '../../domain/errors/problem-errors';
import {
  ProblemRepository,
  type ProblemChanges,
  type ProblemCounts,
  type ProblemFilters,
  type UserProblemProgress,
} from '../../domain/repositories/problem.repository';
import type { DifficultyValue } from '../../domain/value-objects/difficulty.vo';
import type { ProblemStatus } from '../../domain/value-objects/problem-status.vo';

const ACCEPTED = 'accepted';
const FINAL_VERDICTS = [
  'accepted',
  'wrong_answer',
  'runtime_error',
  'compile_error',
  'time_limit_exceeded',
];

/** Students only see active, published problems. */
const VISIBLE: Prisma.ProblemWhereInput = { isActive: true, isPublished: true };

const withRelations = {
  tags: { include: { tag: true } },
  testCases: { orderBy: { order: 'asc' } },
  starterCodes: { orderBy: { language: 'asc' } },
} satisfies Prisma.ProblemInclude;

type ProblemRecord = Prisma.ProblemGetPayload<{
  include: typeof withRelations;
}>;
type ProblemListRecord = Prisma.ProblemGetPayload<{
  include: { tags: { include: { tag: true } } };
}>;

export class PrismaProblemRepository extends ProblemRepository {
  constructor(private readonly prisma: PrismaClient) {
    super();
  }

  async findMany(
    filters: ProblemFilters
  ): Promise<{ problems: Problem[]; total: number }> {
    const where: Prisma.ProblemWhereInput = { AND: [VISIBLE] };
    const and = where.AND as Prisma.ProblemWhereInput[];

    if (filters.search) {
      and.push({ title: { contains: filters.search, mode: 'insensitive' } });
    }
    if (filters.difficulty) {
      and.push({ difficulty: filters.difficulty });
    }
    if (filters.tag) {
      and.push({
        tags: {
          some: { tag: { name: { equals: filters.tag, mode: 'insensitive' } } },
        },
      });
    }
    if (filters.status && filters.viewerId) {
      and.push(statusWhere(filters.status, filters.viewerId));
    }

    const [records, total] = await this.prisma.$transaction([
      this.prisma.problem.findMany({
        where,
        include: { tags: { include: { tag: true } } },
        orderBy: { number: 'asc' },
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
      this.prisma.problem.count({ where }),
    ]);

    return { problems: records.map(r => toDomain(r)), total };
  }

  async findById(id: string): Promise<Problem | null> {
    const record = await this.prisma.problem.findUnique({
      where: { id },
      include: withRelations,
    });
    return record ? toDomain(record) : null;
  }

  async findBySlug(slug: string): Promise<Problem | null> {
    const record = await this.prisma.problem.findUnique({
      where: { slug },
      include: withRelations,
    });
    return record ? toDomain(record) : null;
  }

  async findAllTags(): Promise<string[]> {
    const tags = await this.prisma.tag.findMany({
      where: { problems: { some: { problem: VISIBLE } } },
      select: { name: true },
      orderBy: { name: 'asc' },
    });
    return tags.map(t => t.name);
  }

  async countVisible(): Promise<ProblemCounts> {
    const groups = await this.prisma.problem.groupBy({
      by: ['difficulty'],
      where: VISIBLE,
      _count: { _all: true },
    });
    const byDifficulty: Record<DifficultyValue, number> = {
      EASY: 0,
      MEDIUM: 0,
      HARD: 0,
    };
    for (const group of groups) {
      if (group.difficulty in byDifficulty) {
        byDifficulty[group.difficulty as DifficultyValue] = group._count._all;
      }
    }
    return {
      total: byDifficulty.EASY + byDifficulty.MEDIUM + byDifficulty.HARD,
      byDifficulty,
    };
  }

  /** Counts problems (not submissions): many submissions to one problem count once. */
  async findProgressByUser(userId: string): Promise<UserProblemProgress> {
    const [solved, attempted] = await this.prisma.$transaction([
      this.prisma.problem.count({
        where: { AND: [VISIBLE, statusWhere('solved', userId)] },
      }),
      this.prisma.problem.count({
        where: { AND: [VISIBLE, statusWhere('attempted', userId)] },
      }),
    ]);
    return { solved, attempted };
  }

  async findStatusesByUser(
    userId: string,
    problemIds: string[]
  ): Promise<Map<string, ProblemStatus>> {
    const statuses = new Map<string, ProblemStatus>(
      problemIds.map(id => [id, 'unsolved'])
    );
    if (problemIds.length === 0) return statuses;

    const submissions = await this.prisma.problemSubmission.groupBy({
      by: ['problemId', 'status'],
      where: {
        userId,
        mode: 'submit',
        status: { in: FINAL_VERDICTS },
        problemId: { in: problemIds },
      },
    });
    for (const { problemId, status } of submissions) {
      if (status === ACCEPTED) {
        statuses.set(problemId, 'solved');
      } else if (statuses.get(problemId) !== 'solved') {
        statuses.set(problemId, 'attempted');
      }
    }
    return statuses;
  }

  async save(problem: Problem): Promise<Problem> {
    try {
      const record = await this.prisma.problem.create({
        data: {
          id: problem.id,
          slug: problem.slug,
          title: problem.title,
          description: problem.description,
          difficulty: problem.difficulty,
          constraints: problem.constraints,
          functionName: problem.judge.functionName,
          outputTolerance: problem.judge.outputTolerance,
          ignoreOrder: problem.judge.ignoreOrder,
          isPublished: problem.isPublished,
          isActive: problem.isActive,
          acceptedCount: problem.acceptedCount,
          submissionCount: problem.submissionCount,
          tags: { create: tagLinks(problem.tags) },
          testCases: {
            create: problem.testCases.map(tc => ({
              id: tc.id,
              input: tc.input as Prisma.InputJsonValue,
              expectedOutput: toJsonInput(tc.expectedOutput),
              explanation: tc.explanation,
              isExample: tc.isExample,
              isHidden: tc.isHidden,
              order: tc.order,
            })),
          },
          starterCodes: {
            create: problem.starterCodes.map(sc => ({
              id: sc.id,
              language: sc.language,
              code: sc.code,
            })),
          },
        },
        include: withRelations,
      });
      return toDomain(record);
    } catch (error) {
      if (isUniqueViolation(error) && (await this.slugExists(problem.slug))) {
        throw new ProblemSlugTakenError(problem.slug);
      }
      throw error;
    }
  }

  private async slugExists(slug: string): Promise<boolean> {
    return (await this.prisma.problem.count({ where: { slug } })) > 0;
  }

  async update(id: string, changes: ProblemChanges): Promise<Problem> {
    const record = await this.prisma.$transaction(async tx => {
      if (changes.tags) {
        await tx.problemTag.deleteMany({ where: { problemId: id } });
      }
      return tx.problem.update({
        where: { id },
        data: {
          title: changes.title,
          description: changes.description,
          difficulty: changes.difficulty,
          constraints: changes.constraints,
          isPublished: changes.isPublished,
          functionName: changes.functionName,
          outputTolerance: changes.outputTolerance,
          ignoreOrder: changes.ignoreOrder,
          ...(changes.tags && { tags: { create: tagLinks(changes.tags) } }),
        },
        include: withRelations,
      });
    });
    return toDomain(record);
  }

  async softDelete(id: string): Promise<void> {
    await this.prisma.problem.update({
      where: { id },
      data: { isActive: false },
    });
  }
}

/** Creates the tag the first time it is used, then links it. */
function tagLinks(
  tags: string[]
): Prisma.ProblemTagCreateWithoutProblemInput[] {
  return tags.map(name => ({
    tag: { connectOrCreate: { where: { name }, create: { name } } },
  }));
}

function statusWhere(
  status: ProblemStatus,
  userId: string
): Prisma.ProblemWhereInput {
  const judged = { userId, mode: 'submit', status: { in: FINAL_VERDICTS } };
  const accepted = { userId, mode: 'submit', status: ACCEPTED };
  switch (status) {
    case 'solved':
      return { problemSubmissions: { some: accepted } };
    case 'attempted':
      return {
        problemSubmissions: { some: judged, none: accepted },
      };
    case 'unsolved':
      return { problemSubmissions: { none: judged } };
  }
}

/** `null` must be stored as JSON null, not as SQL NULL. */
function toJsonInput(
  value: JsonValue
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function toDomain(record: ProblemRecord | ProblemListRecord): Problem {
  const full = record as Partial<ProblemRecord>;
  return new Problem(
    record.id,
    record.slug,
    record.title,
    record.description,
    record.difficulty as DifficultyValue,
    record.tags.map(t => t.tag.name).sort((a, b) => a.localeCompare(b)),
    record.constraints,
    record.isActive,
    record.acceptedCount,
    record.submissionCount,
    (full.testCases ?? []).map(
      tc =>
        new TestCase(
          tc.id,
          tc.problemId,
          tc.input as JsonValue,
          tc.expectedOutput as JsonValue,
          tc.explanation,
          tc.isExample,
          tc.order,
          tc.isHidden
        )
    ),
    (full.starterCodes ?? []).map(
      sc => new StarterCode(sc.id, sc.problemId, sc.language, sc.code)
    ),
    record.number,
    record.isPublished,
    {
      functionName: record.functionName,
      outputTolerance: record.outputTolerance,
      ignoreOrder: record.ignoreOrder,
    }
  );
}
