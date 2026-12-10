import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import type { GradeStoredSolution } from '../../code-harness/application/grade-stored-solution';

export type GradingResult = Awaited<ReturnType<GradeStoredSolution['execute']>>;
export type ClaimedSubmission = {
  jobId: string;
  token: string;
  attempt: number;
  submissionId: string;
  problemId: string;
  language: string;
  code: string;
  mode: 'run' | 'submit';
};

/** Database leases fence stale workers; no lock is held during code execution. */
export class PrismaSubmissionJobs {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly leaseMs = 90000
  ) {}

  async claim(jobId: string): Promise<ClaimedSubmission | 'done' | 'busy'> {
    return this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<
        Array<{ job_id: string }>
      >`SELECT job_id FROM submission_outbox WHERE job_id=${jobId} FOR UPDATE`;
      if (!rows.length) return 'done';
      const job = await tx.submissionOutbox.findUniqueOrThrow({
        where: { jobId },
        include: { submission: true },
      });
      const [clock] = await tx.$queryRaw<
        Array<{ now: Date }>
      >`SELECT clock_timestamp() AS now`;
      if (job.completedAt) return 'done';
      if (
        (job.leaseUntil && job.leaseUntil > clock!.now) ||
        job.nextAttemptAt > clock!.now
      )
        return 'busy';
      const token = randomUUID();
      await tx.submissionOutbox.update({
        where: { jobId },
        data: {
          claimToken: token,
          leaseUntil: new Date(clock!.now.getTime() + this.leaseMs),
          attempt: { increment: 1 },
        },
      });
      await tx.problemSubmission.update({
        where: { id: job.submissionId },
        data: { status: 'running' },
      });
      const s = job.submission;
      return {
        jobId,
        token,
        attempt: job.attempt + 1,
        submissionId: s.id,
        problemId: s.problemId,
        language: s.language,
        code: s.code,
        mode: s.mode as 'run' | 'submit',
      };
    });
  }

  async renew(job: ClaimedSubmission): Promise<boolean> {
    const count = await this.prisma
      .$executeRaw`UPDATE submission_outbox SET lease_until=clock_timestamp()+(${this.leaseMs} * INTERVAL '1 millisecond') WHERE job_id=${job.jobId} AND claim_token=${job.token} AND completed_at IS NULL AND lease_until > clock_timestamp()`;
    return count === 1;
  }

  async finish(
    job: ClaimedSubmission,
    result: GradingResult,
    retryable = result.status === 'system_error'
  ): Promise<boolean> {
    return this.prisma.$transaction(async tx => {
      const owned = await tx.$queryRaw<
        Array<{ job_id: string }>
      >`SELECT job_id FROM submission_outbox WHERE job_id=${job.jobId} AND claim_token=${job.token} AND completed_at IS NULL AND lease_until > clock_timestamp() FOR UPDATE`;
      if (!owned.length) return false;
      if (retryable && job.attempt < 3) {
        await tx.$executeRaw`UPDATE submission_outbox SET claim_token=NULL, lease_until=NULL, published_at=NULL, next_attempt_at=clock_timestamp()+(${Math.min(60000, 1000 * 2 ** (job.attempt - 1))} * INTERVAL '1 millisecond') WHERE job_id=${job.jobId}`;
        await tx.problemSubmission.update({
          where: { id: job.submissionId },
          data: { status: 'pending' },
        });
        return true;
      }
      const status = retryable ? 'system_error' : result.status;
      // Infrastructure failures never persist partial answers or invented success.
      const cases = status === 'system_error' ? [] : result.testCaseResults;
      await tx.executionResult.upsert({
        where: { problemSubmissionId: job.submissionId },
        create: {
          problemSubmissionId: job.submissionId,
          testCaseResults: cases as Prisma.InputJsonValue,
        },
        update: {
          testCaseResults: cases as Prisma.InputJsonValue,
          compileError: null,
        },
      });
      await tx.problemSubmission.update({
        where: { id: job.submissionId },
        data: {
          status,
          score:
            status === 'system_error'
              ? null
              : result.total > 0
                ? (result.passed / result.total) * 100
                : 0,
        },
      });
      if (job.mode === 'submit' && status !== 'system_error') {
        await tx.problem.update({
          where: { id: job.problemId },
          data: {
            submissionCount: { increment: 1 },
            ...(status === 'accepted'
              ? { acceptedCount: { increment: 1 } }
              : {}),
          },
        });
      }
      await tx.$executeRaw`UPDATE submission_outbox SET completed_at=clock_timestamp(), claim_token=NULL, lease_until=NULL WHERE job_id=${job.jobId}`;
      return true;
    });
  }

  async relayOne(publish: (jobId: string) => Promise<void>): Promise<boolean> {
    return this.prisma.$transaction(
      async tx => {
        const [job] = await tx.$queryRaw<
          Array<{ job_id: string }>
        >`SELECT job_id FROM submission_outbox WHERE completed_at IS NULL AND next_attempt_at<=clock_timestamp() AND (lease_until IS NULL OR lease_until<=clock_timestamp()) AND (published_at IS NULL OR (lease_until IS NOT NULL AND lease_until<=clock_timestamp())) ORDER BY requested_at,job_id FOR UPDATE SKIP LOCKED LIMIT 1`;
        if (!job) return false;
        // Broker confirmation must precede marking. A crash may duplicate a job,
        // but cannot lose it; claim tokens and finalization handle redelivery.
        await publish(job.job_id);
        await tx.$executeRaw`UPDATE submission_outbox SET published_at=clock_timestamp(), lease_until=NULL, claim_token=NULL WHERE job_id=${job.job_id}`;
        return true;
      },
      { timeout: 15000 }
    );
  }
}
