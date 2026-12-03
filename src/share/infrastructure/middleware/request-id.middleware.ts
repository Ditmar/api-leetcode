import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { isValidRequestId } from '../monitoring/request-id';

export const requestIdMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const supplied = req.headers['x-request-id'];
  const id =
    typeof supplied === 'string' && isValidRequestId(supplied)
      ? supplied
      : randomUUID();

  req.headers['x-request-id'] = id;
  res.setHeader('X-Request-Id', id);
  next();
};
