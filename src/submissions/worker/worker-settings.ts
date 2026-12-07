import { z } from 'zod';

/** The worker never connects by default, even when the HTTP intake flag is set. */
export const workerSettingsSchema = z.object({
  CODE_EXECUTION_WORKER_ENABLED: z.literal('true'),
  RABBITMQ_URL: z
    .string()
    .url()
    .refine(value => /^amqps?:\/\//.test(value)),
  SUBMISSION_QUEUE_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9._-]{1,100}$/)
    .default('leetcode.submissions.v1'),
  SUBMISSION_WORKER_CONCURRENCY: z.coerce
    .number()
    .int()
    .min(1)
    .max(10)
    .default(2),
});
