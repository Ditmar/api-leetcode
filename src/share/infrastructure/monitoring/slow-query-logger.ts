import type { Logger } from 'pino';

export interface QueryEvent {
  query: string;
  duration: number;
  target: string;
}

const MAX_QUERY_LENGTH = 500;

export const createSlowQueryLogger =
  (thresholdMs: number, logger: Pick<Logger, 'warn'>) =>
  (event: QueryEvent): void => {
    if (event.duration < thresholdMs) return;

    logger.warn(
      {
        durationMs: event.duration,
        target: event.target,
        query: event.query.slice(0, MAX_QUERY_LENGTH),
      },
      'Slow database query'
    );
  };
