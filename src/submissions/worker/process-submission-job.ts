import { z } from 'zod';
import type { GradeStoredSolution } from '../../code-harness/application/grade-stored-solution';
import {
  PrismaSubmissionJobs,
  type GradingResult,
} from './prisma-submission-jobs';

export const jobMessage = z.object({ jobId: z.string().uuid() }).strict();
const unavailable: GradingResult = {
  status: 'system_error',
  passed: 0,
  total: 0,
  testCaseResults: [],
};

export class ProcessSubmissionJob {
  private readonly tasks = new Set<Promise<void>>();
  private readonly controllers = new Set<AbortController>();
  private stopping = false;
  constructor(
    private readonly jobs: PrismaSubmissionJobs,
    private readonly grader: Pick<GradeStoredSolution, 'execute'>
  ) {}
  async execute(jobId: string): Promise<void> {
    if (this.stopping) return;
    const task = this.process(jobId);
    this.tasks.add(task);
    try {
      await task;
    } finally {
      this.tasks.delete(task);
    }
  }
  stop() {
    this.stopping = true;
    for (const controller of this.controllers) controller.abort();
  }
  async drain() {
    await Promise.allSettled([...this.tasks]);
  }
  private async process(jobId: string): Promise<void> {
    const job = await this.jobs.claim(jobId);
    if (typeof job === 'string') return;
    const abort = new AbortController();
    this.controllers.add(abort);
    if (this.stopping) abort.abort();
    const deadline = setTimeout(() => abort.abort(), 60000);
    let renewing = false;
    const heartbeat = setInterval(() => {
      if (renewing) return;
      renewing = true;
      void this.jobs
        .renew(job)
        .then(ok => {
          if (!ok) abort.abort();
        })
        .catch(() => abort.abort())
        .finally(() => {
          renewing = false;
        });
    }, 20000);
    try {
      if (
        job.attempt > 3 ||
        (job.language !== 'javascript' && job.language !== 'python')
      ) {
        await this.jobs.finish(job, unavailable, false);
        return;
      }
      let result: GradingResult;
      try {
        result = await this.grader.execute({
          problemId: job.problemId,
          language: job.language,
          code: job.code,
          mode: job.mode,
          signal: abort.signal,
        });
      } catch {
        result = unavailable;
      }
      await this.jobs.finish(job, abort.signal.aborted ? unavailable : result);
    } finally {
      clearTimeout(deadline);
      clearInterval(heartbeat);
      this.controllers.delete(abort);
    }
  }
}
