import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { isValidRequestId } from '../monitoring/request-id';

export const requestIdMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const existing = (req as Request & { id?: unknown }).id;
  const supplied = req.headers['x-request-id'];
  const id =
    typeof existing === 'string' && isValidRequestId(existing)
      ? existing
      : typeof supplied === 'string' && isValidRequestId(supplied)
        ? supplied
        : randomUUID();

  req.headers['x-request-id'] = id;
  res.setHeader('X-Request-Id', id);
  next();
};
