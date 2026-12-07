import { Prisma, PrismaClient } from '@prisma/client';
import type { SubmissionIntakeStore } from '../../application/queue-submission';
import type {
  SubmissionFilters,
  SubmissionReadStore,
  SubmissionView,
} from '../../application/submission-queries';
import { submissionStatuses } from '../../application/submission-queries';

type Row = Prisma.ProblemSubmissionGetPayload<{
  include: {
    executionResult: true;
    problem: {
      select: {
        testCases: { select: { id: true; isExample: true; isHidden: true } };
      };
    };
  };
}>;
const include = {
  executionResult: true,
  problem: {
    select: {
      testCases: { select: { id: true, isExample: true, isHidden: true } },
    },
  },
} as const;

export class PrismaQueuedSubmissionStore
  implements SubmissionIntakeStore, SubmissionReadStore
{
  constructor(
    private readonly prisma: PrismaClient,
    private readonly enabled = false
  ) {}

  async accept(
    input: Parameters<SubmissionIntakeStore['accept']>[0]
  ): ReturnType<SubmissionIntakeStore['accept']> {
    if (!this.enabled) return 'unavailable';
    if (!['javascript', 'python'].includes(input.submission.language))
      return 'unsupported_language';
    return this.prisma.$transaction(
      async tx => {
        // READ COMMITTED sees commits from transactions we waited for at this lock.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.submission.userId}, 0))`;
        const [clock] = await tx.$queryRaw<
          Array<{ now: Date }>
        >`SELECT clock_timestamp() AS now`;
        if (!clock) throw new Error('Database clock unavailable');
        const problem = await tx.problem.findFirst({
          where: {
            id: input.submission.problemId,
            isActive: true,
            isPublished: true,
          },
          select: { id: true },
        });
        if (!problem) return 'problem_not_found';
        const pending = await tx.problemSubmission.count({
          where: {
            userId: input.submission.userId,
            status: { in: ['pending', 'running'] },
          },
        });
        if (pending >= input.maximumPending) return 'pending_limit';
        const recent = await tx.problemSubmission.count({
          where: {
            userId: input.submission.userId,
            createdAt: { gte: new Date(clock.now.getTime() - 60000) },
          },
        });
        if (recent >= input.maximumPerMinute) return 'rate_limit';
        await tx.problemSubmission.create({
          data: {
            id: input.submission.id,
            userId: input.submission.userId,
            problemId: input.submission.problemId,
            language: input.submission.language,
            code: input.submission.code,
            mode: input.submission.mode,
            status: 'pending',
            createdAt: clock.now,
          },
        });
        await tx.submissionOutbox.create({
          data: {
            jobId: input.job.jobId,
            submissionId: input.submission.id,
            mode: input.submission.mode,
            attempt: 0,
            requestedAt: clock.now,
          },
        });
        return 'accepted';
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10000,
        timeout: 10000,
      }
    );
  }

  async getOwned(id: string, userId: string): Promise<SubmissionView | null> {
    const row = await this.prisma.problemSubmission.findFirst({
      where: { id, userId },
      include,
    });
    return row ? this.toView(row) : null;
  }

  async listOwned(
    userId: string,
    filters: SubmissionFilters
  ): Promise<{ items: SubmissionView[]; total: number }> {
    const where: Prisma.ProblemSubmissionWhereInput = {
      userId,
      mode: 'submit',
      ...(filters.problemId ? { problemId: filters.problemId } : {}),
      ...(filters.language ? { language: filters.language } : {}),
      ...(filters.status ? { status: filters.status } : {}),
    };
    return this.prisma.$transaction(
      async tx => {
        const total = await tx.problemSubmission.count({ where });
        const rows = await tx.problemSubmission.findMany({
          where,
          include,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (filters.page - 1) * filters.limit,
          take: filters.limit,
        });
        return { items: rows.map(row => this.toView(row)), total };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
    );
  }

  private toView(row: Row): SubmissionView {
    const visible = new Set(
      row.problem.testCases
        .filter(test => test.isExample && !test.isHidden)
        .map(test => test.id)
    );
    const raw = row.executionResult?.testCaseResults;
    const results: SubmissionView['testResults'] = [];
    if (Array.isArray(raw))
      for (const candidate of raw) {
        if (
          !candidate ||
          typeof candidate !== 'object' ||
          Array.isArray(candidate)
        )
          continue;
        const passed = candidate.passed === true;
        // Visibility comes from stored problem cases, never worker JSON flags.
        if (
          typeof candidate.testCaseId !== 'string' ||
          !visible.has(candidate.testCaseId)
        ) {
          results.push({ passed });
          continue;
        }
        const text = (value: Prisma.JsonValue | undefined): string =>
          typeof value === 'string' ? value.slice(0, 65536) : '';
        results.push({
          passed,
          input: text(candidate.input),
          expectedOutput: text(candidate.expectedOutput),
          actualOutput: text(candidate.actualOutput),
          ...(typeof candidate.stdout === 'string'
            ? { stdout: candidate.stdout.slice(0, 4096) }
            : {}),
          ...(typeof candidate.runtimeMs === 'number' &&
          Number.isFinite(candidate.runtimeMs) &&
          candidate.runtimeMs >= 0
            ? { runtime: candidate.runtimeMs }
            : {}),
        });
      }
    const status =
      submissionStatuses.find(value => value === row.status) ?? 'system_error';
    return {
      id: row.id,
      problemId: row.problemId,
      language: row.language,
      code: row.code,
      status,
      submittedAt: row.createdAt.toISOString(),
      ...(row.runtimeMs === null ? {} : { runtime: row.runtimeMs }),
      ...(row.memoryMb === null ? {} : { memory: row.memoryMb }),
      totalTests: results.length,
      passedTests: results.filter(result => result.passed).length,
      testResults: results,
    };
  }
}
