import { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { getRequestId } from '../monitoring/request-id';

export const createSlowRequestMiddleware =
  (thresholdMs: number, logger: Pick<Logger, 'warn'>) =>
  (req: Request, res: Response, next: NextFunction) => {
    const startedAt = process.hrtime.bigint();

    res.once('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      if (durationMs < thresholdMs) return;

      logger.warn(
        {
          method: req.method,
          path: req.originalUrl.split('?')[0],
          status: res.statusCode,
          durationMs: Math.round(durationMs),
          requestId: getRequestId(req),
        },
        'Slow request'
      );
    });

    next();
  };
