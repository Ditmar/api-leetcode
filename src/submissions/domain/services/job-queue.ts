export interface SubmissionJob {
  jobId: string;
  submissionId: string;
  mode: 'run' | 'submit';
  attempt: number;
  requestedAt: string;
}

/** API-043 implements the durable RabbitMQ adapter. Never send code or cases. */
export interface JobQueue {
  publish(job: SubmissionJob): Promise<void>;
}
