import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import amqp from 'amqplib';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { config } from '../../src/config/config';
import { QueueSubmission } from '../../src/submissions/application/queue-submission';
import { PrismaQueuedSubmissionStore } from '../../src/submissions/infrastructure/persistence/prisma-queued-submission.store';
import { QueuedSubmissionsController } from '../../src/submissions/infrastructure/controllers/queued-submissions.controller';
import { createSubmissionsRouter } from '../../src/submissions/infrastructure/submissions.router';
import {
  PrismaSubmissionJobs,
  type GradingResult,
} from '../../src/submissions/worker/prisma-submission-jobs';
import { ProcessSubmissionJob } from '../../src/submissions/worker/process-submission-job';
import { RabbitSubmissionBroker } from '../../src/submissions/worker/rabbit-submission-broker';
import { createStoredSolutionGrader } from '../../src/code-harness/infrastructure/create-stored-solution-grader';
import { DockerCodeRunner } from '../code-harness/support/docker-code-runner';
import { PrismaProblemRepository } from '../../src/problems/infrastructure/persistence/prisma-problem.repository';

const url = process.env.SUBMISSION_WORKER_TEST_DATABASE_URL;
if (url) {
  const parsed = new URL(url);
  if (
    !['localhost', '127.0.0.1'].includes(parsed.hostname) ||
    parsed.pathname !== '/api031_worker_test'
  )
    throw new Error('Worker tests require local api031_worker_test');
}
const rabbit = process.env.RABBIT_TEST_URL;
if (rabbit && !['localhost', '127.0.0.1'].includes(new URL(rabbit).hostname))
  throw new Error('Worker tests require a local broker');
const accepted: GradingResult = {
  status: 'accepted',
  passed: 1,
  total: 1,
  testCaseResults: [],
};

describe.skipIf(!url)('durable submission worker on real PostgreSQL', () => {
  const db = new PrismaClient({
    datasources: {
      db: {
        url: url ?? 'postgresql://test:test@127.0.0.1:55431/api031_worker_test',
      },
    },
  });
  const jobs = new PrismaSubmissionJobs(db);
  const store = new PrismaQueuedSubmissionStore(db, true);
  const problemId = randomUUID();
  const users: string[] = [];
  const fixtureUser = async () => {
    const id = randomUUID();
    users.push(id);
    await db.user.create({
      data: {
        id,
        email: `${id}@example.test`,
        name: 'Worker fixture',
        password: 'unused',
      },
    });
    return id;
  };
  const enqueue = async (
    userId: string,
    mode: 'run' | 'submit' = 'submit',
    code = 'function double(x) { console.log("debug"); return x*2; }'
  ) => {
    const response = await new QueueSubmission(store).execute(userId, mode, {
      problemId,
      language: 'javascript',
      code,
    });
    return db.submissionOutbox.findUniqueOrThrow({
      where: { submissionId: response.submissionId },
    });
  };
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createSubmissionsRouter(
      new QueuedSubmissionsController(new QueueSubmission(store), store)
    )
  );
  const auth = (id: string) =>
    `Bearer ${jwt.sign({ id }, config.JWT.secret, { expiresIn: 600 })}`;
  beforeAll(async () => {
    await db.problem.create({
      data: {
        id: problemId,
        slug: `worker-${problemId}`,
        title: 'Double',
        description: 'Fixture',
        difficulty: 'EASY',
        constraints: [],
        functionName: 'double',
        testCases: {
          create: [
            {
              input: [2],
              expectedOutput: 4,
              functionInput: [2],
              functionExpected: 4,
              isExample: true,
              isHidden: false,
              order: 0,
            },
            {
              input: [3],
              expectedOutput: 6,
              functionInput: [3],
              functionExpected: 6,
              isExample: false,
              order: 1,
            },
          ],
        },
      },
    });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.problem.deleteMany({ where: { id: problemId } });
    await db.$disconnect();
  });

  it('preserves outbox deadlines across session time zones', async () => {
    const job = await enqueue(await fixtureUser());
    try {
      for (const zone of ['UTC', 'America/La_Paz', 'Asia/Tokyo']) {
        await db.$transaction(async tx => {
          await tx.$queryRaw`SELECT set_config('TimeZone', ${zone}, true)`;
          await tx.$executeRaw`UPDATE submission_outbox SET next_attempt_at=clock_timestamp()+INTERVAL '30 seconds' WHERE job_id=${job.jobId}`;
          const row = await tx.submissionOutbox.findUniqueOrThrow({
            where: { jobId: job.jobId },
          });
          const [clock] = await tx.$queryRaw<
            Array<{ now: Date }>
          >`SELECT clock_timestamp() AS now`;
          const remaining = row.nextAttemptAt.getTime() - clock!.now.getTime();
          expect(remaining).toBeGreaterThan(25000);
          expect(remaining).toBeLessThanOrEqual(30000);
        });
      }
    } finally {
      await db.submissionOutbox.update({
        where: { jobId: job.jobId },
        data: { completedAt: new Date() },
      });
    }
  });

  it('fences a crashed worker and commits result/counters once across duplicate deliveries', async () => {
    const user = await fixtureUser();
    const job = await enqueue(user);
    const claims = await Promise.all([
      jobs.claim(job.jobId),
      jobs.claim(job.jobId),
    ]);
    const first = claims.find(value => typeof value !== 'string')!;
    expect(claims.filter(value => value === 'busy')).toHaveLength(1);
    if (typeof first === 'string') throw new Error('No claim');
    await db.submissionOutbox.update({
      where: { jobId: job.jobId },
      data: { leaseUntil: new Date(0) },
    });
    const reclaimed = await new PrismaSubmissionJobs(db).claim(job.jobId);
    if (typeof reclaimed === 'string') throw new Error('Not reclaimed');
    expect(reclaimed.token).not.toBe(first.token);
    expect(await jobs.finish(first, accepted)).toBe(false);
    expect(await jobs.finish(reclaimed, accepted)).toBe(true);
    expect(await jobs.finish(reclaimed, accepted)).toBe(false);
    expect(await jobs.claim(job.jobId)).toBe('done');
    expect(
      await db.executionResult.count({
        where: { problemSubmissionId: job.submissionId },
      })
    ).toBe(1);
    expect(
      (await db.problem.findUniqueOrThrow({ where: { id: problemId } }))
        .submissionCount
    ).toBe(1);
  });

  it('retries infrastructure failures durably and stops after three claims without fake grades', async () => {
    const user = await fixtureUser();
    const job = await enqueue(user);
    const execute = vi
      .fn()
      .mockRejectedValue(new Error('Execution unavailable'));
    const worker = new ProcessSubmissionJob(jobs, { execute });
    for (let attempt = 1; attempt <= 3; attempt++) {
      await worker.execute(job.jobId);
      const row = await db.problemSubmission.findUniqueOrThrow({
        where: { id: job.submissionId },
      });
      expect(row.status).toBe(attempt === 3 ? 'system_error' : 'pending');
      if (attempt < 3) {
        await worker.execute(job.jobId); // Backoff cannot be bypassed by redelivery.
        expect(execute).toHaveBeenCalledTimes(attempt);
        await db.submissionOutbox.update({
          where: { jobId: job.jobId },
          data: { nextAttemptAt: new Date(0) },
        });
      }
    }
    await worker.execute(job.jobId);
    expect(execute).toHaveBeenCalledTimes(3);
    const read = await store.getOwned(job.submissionId, user);
    expect(read?.status).toBe('system_error');
    expect(read?.testResults).toEqual([]);
    expect(
      (
        await db.problemSubmission.findUniqueOrThrow({
          where: { id: job.submissionId },
        })
      ).score
    ).toBeNull();
  });

  it('counts solved/attempted problems once and excludes practice runs and infrastructure failures', async () => {
    const user = await fixtureUser();
    for (const [mode, status] of [
      ['submit', 'wrong_answer'],
      ['submit', 'accepted'],
      ['run', 'accepted'],
      ['submit', 'accepted'],
    ] as const) {
      const job = await enqueue(user, mode);
      const claim = await jobs.claim(job.jobId);
      if (typeof claim === 'string') throw new Error('Not claimed');
      await jobs.finish(claim, { ...accepted, status });
    }
    expect(
      await new PrismaProblemRepository(db).findProgressByUser(user)
    ).toMatchObject({ solved: 1, attempted: 0 });
  });

  it.skipIf(!rabbit || process.env.RUN_HARNESS_DOCKER_TESTS !== '1')(
    'HTTP → confirmed RabbitMQ → isolated code → persisted private result survives lost publish acknowledgement',
    async () => {
      const user = await fixtureUser();
      const response = await request(app)
        .post('/api/submissions')
        .set('Authorization', auth(user))
        .send({
          problemId,
          language: 'javascript',
          code: 'function double(x) { console.log("debug"); return x*2; }',
        })
        .expect(202);
      const id = response.body.data.submissionId as string;
      const outbox = await db.submissionOutbox.findUniqueOrThrow({
        where: { submissionId: id },
      });
      const queue = `api031.test.${randomUUID()}`;
      let broker = await RabbitSubmissionBroker.connect(rabbit!, queue);
      const before = (
        await db.problem.findUniqueOrThrow({ where: { id: problemId } })
      ).submissionCount;
      try {
        // Simulate a crash after broker confirmation but before the DB marker.
        await expect(
          jobs.relayOne(async jobId => {
            await broker.publish(jobId);
            throw new Error('Lost ack');
          })
        ).rejects.toThrow('Lost ack');
        expect(
          (
            await db.submissionOutbox.findUniqueOrThrow({
              where: { jobId: outbox.jobId },
            })
          ).publishedAt
        ).toBeNull();
        // Scope other pending fixture work away from this test relay.
        await broker.publish(outbox.jobId);
        await broker.close();
        broker = await RabbitSubmissionBroker.connect(rabbit!, queue);
        const worker = new ProcessSubmissionJob(
          jobs,
          createStoredSolutionGrader(db, new DockerCodeRunner())
        );
        await broker.consume(worker);
        await expect
          .poll(async () => (await store.getOwned(id, user))?.status, {
            timeout: 20000,
          })
          .toBe('accepted');
        const own = await request(app)
          .get(`/api/submissions/${id}`)
          .set('Authorization', auth(user))
          .expect(200);
        expect(own.body.data.passedTests).toBe(2);
        expect(own.body.data.testResults[0].stdout).toContain('debug');
        expect(own.body.data.testResults[1]).toEqual({ passed: true });
        await request(app)
          .get(`/api/submissions/${id}`)
          .set('Authorization', auth(await fixtureUser()))
          .expect(404);
        await worker.execute(outbox.jobId);
        expect(
          await db.executionResult.count({ where: { problemSubmissionId: id } })
        ).toBe(1);
        expect(
          (await db.problem.findUniqueOrThrow({ where: { id: problemId } }))
            .submissionCount
        ).toBe(before + 1);
      } finally {
        await broker.close();
        const cleanup = await amqp.connect(rabbit!);
        try {
          const ch = await cleanup.createChannel();
          await ch.deleteQueue(queue);
          await ch.deleteQueue(`${queue}.dead`);
        } finally {
          await cleanup.close();
        }
      }
    },
    30000
  );

  it('cancels and drains an active worker without persisting a partial success', async () => {
    const user = await fixtureUser();
    const job = await enqueue(user);
    const execute = vi
      .fn()
      .mockImplementation(async (input: { signal: AbortSignal }) => {
        await new Promise<void>(resolve =>
          input.signal.addEventListener('abort', () => resolve(), {
            once: true,
          })
        );
        return accepted;
      });
    const worker = new ProcessSubmissionJob(jobs, { execute });
    const processing = worker.execute(job.jobId);
    await expect.poll(() => execute.mock.calls.length).toBe(1);
    worker.stop();
    await worker.drain();
    await processing;
    expect((await store.getOwned(job.submissionId, user))?.status).toBe(
      'pending'
    );
    expect(
      await db.executionResult.count({
        where: { problemSubmissionId: job.submissionId },
      })
    ).toBe(0);
    await db.submissionOutbox.update({
      where: { jobId: job.jobId },
      data: { nextAttemptAt: new Date(0) },
    });
    await new ProcessSubmissionJob(jobs, {
      execute: async () => accepted,
    }).execute(job.jobId);
  });

  it.skipIf(process.env.RUN_HARNESS_DOCKER_TESTS !== '1')(
    'processes an actual Python function and stores the owner result',
    async () => {
      const user = await fixtureUser();
      const queued = await new QueueSubmission(store).execute(user, 'submit', {
        problemId,
        language: 'python',
        code: 'def double(x):\n    print("python debug")\n    return x*2',
      });
      const job = await db.submissionOutbox.findUniqueOrThrow({
        where: { submissionId: queued.submissionId },
      });
      await new ProcessSubmissionJob(
        jobs,
        createStoredSolutionGrader(db, new DockerCodeRunner())
      ).execute(job.jobId);
      const result = await store.getOwned(job.submissionId, user);
      expect(result?.status).toBe('accepted');
      expect(result?.passedTests).toBe(2);
      expect(result?.testResults[0]?.stdout).toContain('python debug');
      expect(result?.testResults[1]).toEqual({ passed: true });
    },
    15000
  );

  it('rejects unimplemented function runtimes before accepting durable work', async () => {
    const user = await fixtureUser();
    await request(app)
      .post('/api/submissions')
      .set('Authorization', auth(user))
      .send({ problemId, language: 'cpp', code: 'int main() {}' })
      .expect(400);
    expect(await db.problemSubmission.count({ where: { userId: user } })).toBe(
      0
    );
  });

  it('republishes an expired claim once without duplicating an unclaimed durable message', async () => {
    const job = await enqueue(await fixtureUser());
    const publish = vi.fn().mockResolvedValue(undefined);
    expect(await jobs.relayOne(publish)).toBe(true);
    expect(publish).toHaveBeenCalledWith(job.jobId);
    expect(await jobs.relayOne(publish)).toBe(false);
    const stale = await jobs.claim(job.jobId);
    if (typeof stale === 'string') throw new Error('Not claimed');
    await db.submissionOutbox.update({
      where: { jobId: job.jobId },
      data: { leaseUntil: new Date(0) },
    });
    expect(await jobs.relayOne(publish)).toBe(true);
    expect(publish).toHaveBeenCalledTimes(2);
    expect(await jobs.relayOne(publish)).toBe(false);
    expect(await jobs.finish(stale, accepted)).toBe(false);
    const next = await jobs.claim(job.jobId);
    if (typeof next === 'string') throw new Error('Not reclaimed');
    await jobs.finish(next, accepted);
  });

  it.skipIf(!rabbit)(
    'retains an unacked broker delivery across transient processing/storage failures',
    async () => {
      const queue = `api031.test.${randomUUID()}`;
      const broker = await RabbitSubmissionBroker.connect(rabbit!, queue);
      const connection = await amqp.connect(rabbit!);
      try {
        const jobId = randomUUID();
        const execute = vi
          .fn()
          .mockRejectedValueOnce(new Error('Database offline'))
          .mockRejectedValueOnce(new Error('Database offline'))
          .mockResolvedValue(undefined);
        await broker.consume({ execute });
        await broker.publish(jobId);
        await expect
          .poll(() => execute.mock.calls.length, { timeout: 10000 })
          .toBe(3);
        expect(broker.healthy()).toBe(true);
        expect(execute).toHaveBeenCalledWith(jobId);
        const ch = await connection.createChannel();
        expect((await ch.checkQueue(`${queue}.dead`)).messageCount).toBe(0);
        await ch.deleteQueue(queue);
        await ch.deleteQueue(`${queue}.dead`);
      } finally {
        await broker.close();
        await connection.close();
      }
    },
    15000
  );

  it.skipIf(!rabbit)(
    'dead-letters malformed messages without invoking execution',
    async () => {
      const queue = `api031.test.${randomUUID()}`;
      const broker = await RabbitSubmissionBroker.connect(rabbit!, queue);
      const connection = await amqp.connect(rabbit!);
      try {
        const ch = await connection.createConfirmChannel();
        const execute = vi.fn();
        await broker.consume({ execute });
        ch.sendToQueue(
          queue,
          Buffer.from(
            JSON.stringify({
              jobId: randomUUID(),
              code: 'untrusted message field',
            })
          ),
          { persistent: true }
        );
        await ch.waitForConfirms();
        await expect
          .poll(
            async () => (await ch.checkQueue(`${queue}.dead`)).messageCount,
            { timeout: 10000 }
          )
          .toBe(1);
        expect(execute).not.toHaveBeenCalled();
        await ch.deleteQueue(queue);
        await ch.deleteQueue(`${queue}.dead`);
      } finally {
        await broker.close();
        await connection.close();
      }
    },
    15000
  );

  it.skipIf(process.env.RUN_HARNESS_DOCKER_TESTS !== '1')(
    'practice evaluates examples only while submit grades private cases',
    async () => {
      const user = await fixtureUser();
      const worker = new ProcessSubmissionJob(
        jobs,
        createStoredSolutionGrader(db, new DockerCodeRunner())
      );
      const code = 'function double(x) { return x === 2 ? 4 : 0; }';
      for (const mode of ['run', 'submit'] as const) {
        const job = await enqueue(user, mode, code);
        await worker.execute(job.jobId);
        const read = await store.getOwned(job.submissionId, user);
        expect(read?.status).toBe(mode === 'run' ? 'accepted' : 'wrong_answer');
        expect(read?.totalTests).toBe(mode === 'run' ? 1 : 2);
      }
    },
    20000
  );
});
