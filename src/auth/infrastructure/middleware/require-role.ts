import { NextFunction, Request, Response } from 'express';
import type { AuthUserRole } from '../../domain/auth-user';

export const requireRole = (role: AuthUserRole) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.userRole !== role) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Insufficient permissions',
      });
      return;
    }

    next();
  };
};
