import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { SubmissionJob } from '../domain/services/job-queue';

const payloadSchema = z
  .object({
    problemId: z.string().uuid(),
    language: z.enum(['javascript', 'python', 'java', 'cpp']),
    code: z
      .string()
      .min(1)
      .max(20000)
      .refine(
        value =>
          value.trim().length > 0 && Buffer.byteLength(value, 'utf8') <= 20000
      ),
  })
  .strict();

export class SubmissionRequestError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export interface PendingCodeSubmission {
  id: string;
  userId: string;
  problemId: string;
  language: string;
  code: string;
  mode: 'run' | 'submit';
  status: 'pending';
  createdAt: string;
}

/**
 * The persistence adapter must lock per user, check the pending count and the
 * per-minute rate, then atomically insert the submission AND an outbox job.
 * API-043 relays committed jobs to RabbitMQ. Publishing after a bare insert can
 * lose work on a crash; this port deliberately does not permit that sequence.
 */
export interface SubmissionIntakeStore {
  accept(input: {
    submission: PendingCodeSubmission;
    job: SubmissionJob;
    maximumPending: number;
    maximumPerMinute: number;
  }): Promise<
    | 'accepted'
    | 'pending_limit'
    | 'rate_limit'
    | 'problem_not_found'
    | 'unsupported_language'
    | 'unavailable'
  >;
}

export class QueueSubmission {
  constructor(
    private readonly store: SubmissionIntakeStore,
    private readonly now: () => Date = () => new Date()
  ) {}

  async execute(
    userId: string | undefined,
    mode: 'run' | 'submit',
    body: unknown
  ): Promise<{ submissionId: string; status: 'pending' }> {
    if (!userId?.trim())
      throw new SubmissionRequestError(
        401,
        'UNAUTHORIZED',
        'Authentication required'
      );
    if (mode !== 'run' && mode !== 'submit')
      throw new SubmissionRequestError(400, 'VALIDATION_ERROR', 'Invalid mode');
    const parsed = payloadSchema.safeParse(body);
    if (!parsed.success)
      throw new SubmissionRequestError(
        400,
        'VALIDATION_ERROR',
        'Invalid submission payload'
      );
    const createdAt = this.now().toISOString();
    const submission: PendingCodeSubmission = {
      ...parsed.data,
      id: randomUUID(),
      userId,
      mode,
      status: 'pending',
      createdAt,
    };
    const job: SubmissionJob = {
      jobId: randomUUID(),
      submissionId: submission.id,
      mode,
      attempt: 0,
      requestedAt: createdAt,
    };
    let outcome: Awaited<ReturnType<SubmissionIntakeStore['accept']>>;
    try {
      outcome = await this.store.accept({
        submission,
        job,
        maximumPending: 3,
        maximumPerMinute: 10,
      });
    } catch {
      throw new SubmissionRequestError(
        503,
        'SERVICE_UNAVAILABLE',
        'Submission queue unavailable'
      );
    }
    if (outcome === 'problem_not_found')
      throw new SubmissionRequestError(404, 'NOT_FOUND', 'Problem not found');
    if (outcome === 'unsupported_language')
      throw new SubmissionRequestError(
        400,
        'UNSUPPORTED_LANGUAGE',
        'This language is not available for function submissions'
      );
    if (outcome === 'pending_limit' || outcome === 'rate_limit')
      throw new SubmissionRequestError(
        429,
        'RATE_LIMITED',
        'Submission limit reached'
      );
    if (outcome !== 'accepted')
      throw new SubmissionRequestError(
        503,
        'SERVICE_UNAVAILABLE',
        'Submission queue unavailable'
      );
    return { submissionId: submission.id, status: 'pending' };
  }
}
