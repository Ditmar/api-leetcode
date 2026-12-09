// Explicit local browser fixture. Never starts production execution or uses a real account.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const stopFile = path.resolve('tmp/api031-browser.stop');
if (
  process.env.NODE_ENV !== 'test' ||
  process.env.RUN_HARNESS_DOCKER_TESTS !== '1' ||
  process.env.DATABASE_URL !==
    'postgresql://test:test@127.0.0.1:55431/api031_worker_test'
)
  throw new Error(
    'Use only the disposable local API-031 database and explicit test execution flag.'
  );
require('ts-node').register({
  transpileOnly: true,
  project: path.resolve('tsconfig.json'),
});
require('reflect-metadata');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const { createApp } = require('../dist/app');
const { createContainer } = require('../dist/container');
const {
  seedHarnessProblems,
  harnessFixtures,
} = require('../dist/code-harness/infrastructure/seed-harness-problems');
const {
  PrismaSubmissionJobs,
} = require('../dist/submissions/worker/prisma-submission-jobs');
const {
  ProcessSubmissionJob,
} = require('../dist/submissions/worker/process-submission-job');
const {
  RabbitSubmissionBroker,
} = require('../dist/submissions/worker/rabbit-submission-broker');
const {
  createStoredSolutionGrader,
} = require('../dist/code-harness/infrastructure/create-stored-solution-grader');
const {
  DockerCodeRunner,
} = require('../test/code-harness/support/docker-code-runner.ts');
const amqp = require('amqplib');
const db = new PrismaClient();
const rabbit = 'amqp://test:test@127.0.0.1:56731';
const queue = `samira.api031.browser.${randomUUID()}`;
let stopping = false,
  server,
  broker,
  worker,
  user,
  seeded = false;
process.on('SIGINT', () => {
  stopping = true;
});
process.on('SIGTERM', () => {
  stopping = true;
});
process.stdin.on('data', value => {
  if (String(value).trim() === 'stop') stopping = true;
});
(async () => {
  try {
    if (
      await db.problem.count({
        where: { id: { in: harnessFixtures.map(item => item.id) } },
      })
    )
      throw new Error(
        'Fixture IDs already exist; use a clean disposable worker database.'
      );
    await seedHarnessProblems(db);
    seeded = true;
    user = await db.user.create({
      data: {
        name: 'Browser fixture',
        email: 'api031-browser@example.test',
        password: await bcrypt.hash('Local-demo-only-123!', 4),
      },
    });
    const jobs = new PrismaSubmissionJobs(db);
    worker = new ProcessSubmissionJob(
      jobs,
      createStoredSolutionGrader(db, new DockerCodeRunner())
    );
    broker = await RabbitSubmissionBroker.connect(rabbit, queue);
    await broker.consume(worker);
    server = createApp({
      controllers: createContainer(db),
      checkDatabase: () => db.$queryRaw`SELECT 1`,
    }).listen(3211, '127.0.0.1');
    console.log(
      'Local browser fixture ready: http://127.0.0.1:3211; demo account api031-browser@example.test / Local-demo-only-123!'
    );
    while (!stopping && !fs.existsSync(stopFile)) {
      await jobs.relayOne(id => broker.publish(id));
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  } finally {
    worker?.stop();
    await broker?.close();
    await worker?.drain();
    if (server) await new Promise(resolve => server.close(resolve));
    if (user) await db.user.delete({ where: { id: user.id } });
    if (seeded)
      await db.problem.deleteMany({
        where: { id: { in: harnessFixtures.map(item => item.id) } },
      });
    await db.$disconnect();
    if (broker) {
      const connection = await amqp.connect(rabbit);
      try {
        const ch = await connection.createChannel();
        await ch.deleteQueue(queue);
        await ch.deleteQueue(queue + '.dead');
      } finally {
        await connection.close();
      }
    }
    console.log('Local browser fixture cleaned up.');
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
