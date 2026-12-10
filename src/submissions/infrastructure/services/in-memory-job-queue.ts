import type { JobQueue, SubmissionJob } from '../../domain/services/job-queue';

/** Test fake only. Do not register this as the production queue. */
export class InMemoryJobQueue implements JobQueue {
  private readonly jobs = new Map<string, SubmissionJob>();

  async publish(job: SubmissionJob): Promise<void> {
    if (this.jobs.has(job.jobId)) return;
    this.jobs.set(job.jobId, { ...job });
  }

  snapshot(): SubmissionJob[] {
    return Array.from(this.jobs.values(), job => ({ ...job }));
  }
}
