import { config } from '@config';
import logger from '@logger';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AuthUserRole } from '../../domain/auth-user';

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

const authenticateToken = (
  req: Request,
  res: Response,
  next: NextFunction,
  required: boolean
): void => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      if (required) {
        res.status(401).json({
          error: 'No token provided',
          message: 'Authorization header must be in format: Bearer <token>',
        });
        return;
      }

      next();
      return;
    }

    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Invalid authorization header',
        message: 'Authorization header must be in format: Bearer <token>',
      });
      return;
    }

    const token = authHeader.substring(7);

    const decoded = jwt.verify(token, config.JWT.secret, {
      algorithms: ['HS256'],
    }) as JWTPayload;

    if (
      decoded.role !== undefined &&
      decoded.role !== 'USER' &&
      decoded.role !== 'ADMIN'
    ) {
      res.status(401).json({
        error: 'Invalid token',
        message: 'Invalid user role',
      });
      return;
    }

    req.userId = decoded.id;

    // Los tokens antiguos sin role se consideran usuarios normales.
    req.userRole = decoded.role ?? 'USER';

    next();
  } catch (error) {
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

    logger.error('Unexpected error validating token', undefined, String(error));

    res.status(500).json({
      error: 'Internal server error',
      message: 'Error validating token',
    });
  }
};

export class AuthMiddleware {
  static validateToken(req: Request, res: Response, next: NextFunction): void {
    authenticateToken(req, res, next, true);
  }

  static optionalValidateToken(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    authenticateToken(req, res, next, false);
  }
}
