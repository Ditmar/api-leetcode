import { config } from '@config';
import logger from '@logger';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthUserRole } from '../../domain/auth-user';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: AuthUserRole;
    }
  }
}

export interface JWTPayload {
  id: string;
  email: string;
  role?: AuthUserRole;
  iat?: number;
  exp?: number;
}

export class AuthMiddleware {
  /**
   * For public routes that show more to a logged-in user (API-029).
   * - No `Authorization` header: continue as anonymous (`req.userId` is undefined).
   * - A header is sent: it must be valid, like `validateToken` (401 if invalid or
   *   expired, so the client can refresh instead of silently becoming anonymous).
   */
  static optionalToken(req: Request, res: Response, next: NextFunction): void {
    if (!req.headers.authorization) {
      next();
      return;
    }
    AuthMiddleware.validateToken(req, res, next);
  }

  static validateToken(req: Request, res: Response, next: NextFunction): void {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({
          error: 'No token provided',
          message: 'Authorization header must be in format: Bearer <token>',
        });
        return;
      }

      const token = authHeader.substring(7);

      //  FIX: Use config validated at startup + explicit algorithm
      const decoded = jwt.verify(token, config.JWT.secret, {
        algorithms: ['HS256'],
      }) as JWTPayload;

      req.userId = decoded.id;
      req.userRole = decoded.role === 'ADMIN' ? 'ADMIN' : 'USER';

      next();
    } catch (error) {
      //  FIX: Check TokenExpiredError BEFORE JsonWebTokenError
      if (error instanceof jwt.TokenExpiredError) {
        logger.warn('Token expired for request');
        res.status(401).json({
          error: 'Token expired',
          message: 'Your session has expired, please login again',
        });
        return;
      }

      if (error instanceof jwt.JsonWebTokenError) {
        logger.warn(
          `Invalid token for request - Path: ${req.path}, Error: ${error.message}`
        );
        res.status(401).json({
          error: 'Invalid token',
          message: error.message,
        });
        return;
      }

      logger.error({ err: error }, 'Unexpected error validating token');
      res.status(500).json({
        error: 'Internal server error',
        message: 'Error validating token',
      });
    }
  }
}
