import type { PrismaClient } from '@prisma/client';
import type { SubmitTestUseCase } from '../submit-test/SubmitTestUseCase';

/** Durable pending work is the unclosed expired DB session, not a process timer. */
export async function finalizeExpiredTests(
  prisma: PrismaClient,
  submit: SubmitTestUseCase,
  onError: () => void = () => undefined
) {
  const sessions = await prisma.$queryRaw<
    Array<{ id: string; testId: string; userId: string }>
  >`
    SELECT s.id, s.test_id AS "testId", s.user_id AS "userId"
    FROM test_sessions s
    WHERE s.is_active = true AND s.expires_at <= clock_timestamp()
      AND (s.grading_retry_at IS NULL OR s.grading_retry_at <= clock_timestamp())
      AND NOT EXISTS (SELECT 1 FROM submissions x WHERE x.session_id = s.id)
    ORDER BY s.expires_at, s.id LIMIT 5
  `;
  let completed = 0;
  for (const session of sessions) {
    try {
      await submit.execute(session.testId, session.id, [], session.userId);
      completed++;
    } catch {
      await prisma.$executeRaw`UPDATE test_sessions SET grading_retry_at = clock_timestamp() + INTERVAL '60 seconds' WHERE id = ${session.id} AND is_active = true`;
      onError();
    }
  }
  return completed;
}

export function startTestExpiryFinalizer(
  prisma: PrismaClient,
  submit: SubmitTestUseCase,
  onError: () => void
) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await finalizeExpiredTests(prisma, submit, onError);
    } catch {
      onError();
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => {
    void tick();
  }, 10000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
