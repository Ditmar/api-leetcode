import 'reflect-metadata';
import {
  createContainer,
  createTestSubmissionUseCase,
} from '../../../src/container';
import { createApp } from '../../../src/app';
import { startTestExpiryFinalizer } from '../../../src/tests/application/finalize-expired/FinalizeExpiredTests';
import { companyTestDb, createCompanyFixture } from './company-fixture';
import { DockerCodeRunner } from './docker-code-runner';

async function main() {
  if (process.env.COMPANY_LOCAL_E2E !== '1')
    throw new Error('Local company integration server is disabled');
  const prisma = companyTestDb();
  const fixture = await createCompanyFixture(prisma, true);
  const runner = new DockerCodeRunner();
  const app = createApp({
    controllers: createContainer(prisma, { testRunner: runner }),
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  });
  const server = app.listen(3211, '127.0.0.1');
  const stop = startTestExpiryFinalizer(
    prisma,
    createTestSubmissionUseCase(prisma, runner),
    () => process.stderr.write('Local expiry retry pending\n')
  );
  process.stdout.write(
    `${JSON.stringify({ testId: fixture.testId, userId: fixture.userId, email: fixture.email, password: fixture.password })}\n`
  );
  process.stdout.write(
    `Local API ready at http://127.0.0.1:3211; fixture ${fixture.testId}\n`
  );
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    stop();
    server.close(() => {
      void fixture
        .cleanup()
        .then(() => prisma.$disconnect())
        .then(() => process.exit(0));
    });
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}
void main().catch(error => {
  process.stderr.write(`${String(error)}\n`);
  process.exitCode = 1;
});
