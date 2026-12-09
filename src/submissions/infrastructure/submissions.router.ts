import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { QueuedSubmissionsController } from './controllers/queued-submissions.controller';

export const createSubmissionsRouter = (
  controller: QueuedSubmissionsController
): Router => {
  const submissionsRouter = Router();

  submissionsRouter.post(
    '/submissions',
    AuthMiddleware.validateToken,
    (req, res) => controller.create(req, res, 'submit')
  );
  submissionsRouter.post(
    '/submissions/run',
    AuthMiddleware.validateToken,
    (req, res) => controller.create(req, res, 'run')
  );
  submissionsRouter.get(
    '/submissions',
    AuthMiddleware.validateToken,
    (req, res) => controller.list(req, res)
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
