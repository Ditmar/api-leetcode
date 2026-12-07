import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { SubmissionsController } from './controllers/submissions.controller';

export const createSubmissionsRouter = (
  controller: SubmissionsController
): Router => {
  const submissionsRouter = Router();

  submissionsRouter.post(
    '/submissions',
    AuthMiddleware.validateToken,
    (req, res) => controller.create(req, res)
  );
  submissionsRouter.get(
    '/submissions/:id',
    AuthMiddleware.validateToken,
    (req, res) => controller.getById(req, res)
  );
  submissionsRouter.get(
    '/users/:id/submissions',
    AuthMiddleware.validateToken,
    (req, res) => controller.getByUserId(req, res)
  );

  return submissionsRouter;
};
