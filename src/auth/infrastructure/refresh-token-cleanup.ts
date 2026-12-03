import type { RefreshTokenRepository } from '../domain/repository/refresh-token-repository';

/** Start once at the composition root. Return a disposer for graceful shutdown. */
export const startRefreshTokenCleanup = (
  repository: Pick<RefreshTokenRepository, 'deleteExpired'>,
  logger: { error: (message: string) => void },
  intervalMs = 60 * 60 * 1000
): (() => Promise<void>) => {
  let running: Promise<void> | undefined;
  let stopped = false;
  const run = (): void => {
    if (stopped || running) return;
    running = Promise.resolve()
      .then(() => repository.deleteExpired())
      .catch(() => logger.error('Expired refresh token cleanup failed'))
      .finally(() => {
        running = undefined;
      });
  };
  const timer = setInterval(run, intervalMs);
  timer.unref();
  run();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await running;
  };
};
