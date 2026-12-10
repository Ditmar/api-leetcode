import { AuthMiddleware } from '../../../auth/infrastructure/middleware/auth-middleware';
import type { NextFunction, Request, Response } from 'express';

/**
 * Lets anonymous users through. When the request has an Authorization
 * header, the token is checked like in AuthMiddleware.validateToken, so a bad
 * or expired token still gets 401 (the BFF then refreshes the session).
 */
export function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.headers.authorization) {
    next();
    return;
  }

  AuthMiddleware.validateToken(req, res, next);
}
