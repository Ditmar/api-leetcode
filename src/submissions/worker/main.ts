import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { workerSettingsSchema } from './worker-settings';
import { createStoredSolutionGrader } from '../../code-harness/infrastructure/create-stored-solution-grader';
import { PistonCodeRunner } from '../../infrastructure/code-runner/piston-code-runner';
import { PrismaSubmissionJobs } from './prisma-submission-jobs';
import { ProcessSubmissionJob } from './process-submission-job';
import { RabbitSubmissionBroker } from './rabbit-submission-broker';

/** Separate opt-in process; restart/reconnect reloads durable work from the DB. */
async function main() {
  const parsed = workerSettingsSchema.safeParse(process.env);
  if (!parsed.success)
    throw new Error('Worker disabled or missing valid broker configuration');
  const prisma = new PrismaClient();
  const runner = new PistonCodeRunner({ maxRetries: 0 });
  const jobs = new PrismaSubmissionJobs(prisma);
  const processor = new ProcessSubmissionJob(
    jobs,
    createStoredSolutionGrader(prisma, runner)
  );
  let stop = false;
  let broker: RabbitSubmissionBroker | undefined;
  const shutdown = () => {
    stop = true;
    processor.stop();
    void broker?.close();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  try {
    while (!stop) {
      try {
        await runner.validateRuntimes();
        broker = await RabbitSubmissionBroker.connect(
          parsed.data.RABBITMQ_URL,
          parsed.data.SUBMISSION_QUEUE_NAME,
          parsed.data.SUBMISSION_WORKER_CONCURRENCY
        );
        await broker.consume(processor);
        process.stdout.write('Submission worker connected\n');
        while (!stop && broker.healthy()) {
          // One short transaction per publish; never hold a DB lock during execution.
          try {
            const published = await jobs.relayOne(id => broker!.publish(id));
            if (!published)
              await new Promise(resolve => setTimeout(resolve, 1000));
          } catch {
            // Preserve the broker connection across database outages; pending
            // unacked deliveries must not churn through quorum delivery limits.
            if (!stop)
              process.stderr.write(
                'Submission relay waiting for storage or broker\n'
              );
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }
      } catch {
        if (!stop)
          process.stderr.write('Submission worker unavailable; reconnecting\n');
      }
      await broker?.close();
      if (!stop) await new Promise(resolve => setTimeout(resolve, 2000));
    }
  } finally {
    processor.stop();
    await broker?.close();
    await processor.drain();
    await prisma.$disconnect();
  }
}
if (require.main === module)
  void main().catch(() => {
    process.stderr.write('Submission worker configuration invalid\n');
    process.exitCode = 1;
  });
