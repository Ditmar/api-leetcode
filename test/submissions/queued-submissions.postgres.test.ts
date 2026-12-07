import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  QueueSubmission,
  type PendingCodeSubmission,
} from '../../src/submissions/application/queue-submission';
import { PrismaQueuedSubmissionStore } from '../../src/submissions/infrastructure/persistence/prisma-queued-submission.store';

const url = process.env.SUBMISSION_TEST_DATABASE_URL;
// Never use DATABASE_URL: integration fixtures are restricted to our disposable DB.
if (url) {
  const target = new URL(url);
  if (
    !['localhost', '127.0.0.1'].includes(target.hostname) ||
    target.pathname !== '/api031_test'
  )
    throw new Error(
      'SUBMISSION_TEST_DATABASE_URL must target local api031_test'
    );
}
describe.skipIf(!url)('queued submissions on PostgreSQL', () => {
  const prisma = new PrismaClient({
    datasources: {
      db: { url: url ?? 'postgresql://test:test@127.0.0.1:55431/api031_test' },
    },
  });
  const store = new PrismaQueuedSubmissionStore(prisma, true);
  const users: string[] = [];
  const problemId = randomUUID();
  const otherProblemId = randomUUID();
  const fixtureUser = async () => {
    const id = randomUUID();
    users.push(id);
    await prisma.user.create({
      data: {
        id,
        email: `${id}@example.test`,
        name: 'Fixture',
        password: 'not-used',
      },
    });
    return id;
  };
  const payload = {
    problemId,
    language: 'python',
    code: 'def solve(x): return x',
  };
  const record = (userId: string): PendingCodeSubmission => ({
    ...payload,
    id: randomUUID(),
    userId,
    mode: 'submit',
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
  beforeAll(async () => {
    await prisma.$connect();
    for (const id of [problemId, otherProblemId])
      await prisma.problem.create({
        data: {
          id,
          slug: `fixture-${id}`,
          title: 'Fixture',
          description: 'Test fixture',
          difficulty: 'EASY',
          constraints: [],
        },
      });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.problem.deleteMany({
      where: { id: { in: [problemId, otherProblemId] } },
    });
    await prisma.$disconnect();
  });
  it('accepts exactly 3 of 12 concurrent requests, each with one durable job', async () => {
    const userId = await fixtureUser();
    const responses = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        new QueueSubmission(store).execute(userId, 'submit', payload)
      )
    );
    expect(
      responses.filter(result => result.status === 'fulfilled')
    ).toHaveLength(3);
    for (const response of responses)
      if (response.status === 'rejected')
        expect(response.reason).toMatchObject({ statusCode: 429 });
    const rows = await prisma.problemSubmission.findMany({
      where: { userId },
      include: { outboxJob: true },
    });
    expect(rows).toHaveLength(3);
    expect(
      rows.every(
        row =>
          row.status === 'pending' && row.outboxJob?.submissionId === row.id
      )
    ).toBe(true);
    // A new Prisma connection still sees the jobs after intake has returned.
    const reopened = new PrismaClient({ datasources: { db: { url } } });
    try {
      expect(
        await reopened.submissionOutbox.count({
          where: { submissionId: { in: rows.map(row => row.id) } },
        })
      ).toBe(3);
    } finally {
      await reopened.$disconnect();
    }
  }, 20000);
  it('enforces the rolling minute limit across run and submit, using database time', async () => {
    const userId = await fixtureUser();
    await prisma.problemSubmission.createMany({
      data: Array.from({ length: 10 }, (_, index) => ({
        ...record(userId),
        createdAt: new Date(),
        status: 'accepted',
        mode: index % 2 ? 'run' : 'submit',
      })),
    });
    await expect(
      new QueueSubmission(store, () => new Date('1990-01-01')).execute(
        userId,
        'run',
        payload
      )
    ).rejects.toMatchObject({ statusCode: 429 });
    await prisma.problemSubmission.updateMany({
      where: { userId },
      data: { createdAt: new Date(Date.now() - 61000) },
    });
    await expect(
      new QueueSubmission(store).execute(userId, 'run', payload)
    ).resolves.toMatchObject({ status: 'pending' });
  });
  it('rolls back the submission if writing its outbox job fails', async () => {
    const userId = await fixtureUser();
    const first = await new QueueSubmission(store).execute(
      userId,
      'submit',
      payload
    );
    const job = await prisma.submissionOutbox.findUniqueOrThrow({
      where: { submissionId: first.submissionId },
    });
    const submission = record(userId);
    await expect(
      store.accept({
        submission,
        job: {
          jobId: job.jobId,
          submissionId: submission.id,
          mode: 'submit',
          attempt: 0,
          requestedAt: submission.createdAt,
        },
        maximumPending: 3,
        maximumPerMinute: 10,
      })
    ).rejects.toThrow();
    expect(
      await prisma.problemSubmission.findUnique({
        where: { id: submission.id },
      })
    ).toBeNull();
  });
  it('never exposes another owner or hidden test data, even if worker flags lie', async () => {
    const owner = await fixtureUser();
    const other = await fixtureUser();
    const result = await new QueueSubmission(store).execute(
      owner,
      'submit',
      payload
    );
    const visibleId = randomUUID();
    const hiddenId = randomUUID();
    await prisma.testCase.createMany({
      data: [
        {
          id: visibleId,
          problemId,
          input: 'visible',
          expectedOutput: '1',
          isExample: true,
          isHidden: false,
        },
        {
          id: hiddenId,
          problemId,
          input: 'SECRET',
          expectedOutput: 'SECRET',
          isExample: false,
        },
      ],
    });
    await prisma.executionResult.create({
      data: {
        problemSubmissionId: result.submissionId,
        testCaseResults: [
          {
            testCaseId: visibleId,
            passed: true,
            input: 'visible',
            expectedOutput: '1',
            actualOutput: '1',
          },
          {
            testCaseId: hiddenId,
            passed: false,
            isHidden: false,
            input: 'SECRET',
            expectedOutput: 'SECRET',
            actualOutput: 'SECRET',
            stdout: 'SECRET',
          },
          {
            testCaseId: randomUUID(),
            passed: false,
            input: 'SECRET',
            expectedOutput: 'SECRET',
          },
        ],
      },
    });
    expect(await store.getOwned(result.submissionId, other)).toBeNull();
    const view = await store.getOwned(result.submissionId, owner);
    expect(view?.testResults).toEqual([
      {
        passed: true,
        input: 'visible',
        expectedOutput: '1',
        actualOutput: '1',
      },
      { passed: false },
      { passed: false },
    ]);
    expect(JSON.stringify(view)).not.toContain('SECRET');
  });
  it('lists own submit history with filters and excludes practice runs', async () => {
    const owner = await fixtureUser();
    const other = await fixtureUser();
    await prisma.problemSubmission.createMany({
      data: [
        { ...record(owner), status: 'accepted' },
        { ...record(owner), status: 'system_error' },
        { ...record(owner), status: 'accepted', mode: 'run' },
        { ...record(other), status: 'accepted' },
        { ...record(owner), status: 'accepted', problemId: otherProblemId },
      ],
    });
    const history = await store.listOwned(owner, {
      page: 1,
      limit: 1,
      status: 'accepted',
      language: 'python',
      problemId,
    });
    expect(history.total).toBe(1);
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({
      problemId,
      language: 'python',
      status: 'accepted',
    });
  });
  it('fails closed when disabled and rejects missing or inactive problems', async () => {
    const owner = await fixtureUser();
    await expect(
      new QueueSubmission(new PrismaQueuedSubmissionStore(prisma)).execute(
        owner,
        'submit',
        payload
      )
    ).rejects.toMatchObject({ statusCode: 503 });
    await expect(
      new QueueSubmission(store).execute(owner, 'submit', {
        ...payload,
        problemId: randomUUID(),
      })
    ).rejects.toMatchObject({ statusCode: 404 });
    await prisma.problem.update({
      where: { id: otherProblemId },
      data: { isActive: false },
    });
    await expect(
      new QueueSubmission(store).execute(owner, 'submit', {
        ...payload,
        problemId: otherProblemId,
      })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});
