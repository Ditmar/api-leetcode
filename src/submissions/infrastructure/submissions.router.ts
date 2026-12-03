import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { SubmissionsController } from './controllers/submissions.controller';
import { asyncHandler } from '../../share/infrastructure/middleware/async-handler';

export const createSubmissionsRouter = (
  controller: SubmissionsController
): Router => {
  const submissionsRouter = Router();

  submissionsRouter.post(
    '/submissions',
    AuthMiddleware.validateToken,
    asyncHandler((req, res) => controller.create(req, res))
  );
  submissionsRouter.get(
    '/submissions/:id',
    AuthMiddleware.validateToken,
    asyncHandler((req, res) => controller.getById(req, res))
  );
  submissionsRouter.get(
    '/users/:id/submissions',
    AuthMiddleware.validateToken,
    asyncHandler((req, res) => controller.getByUserId(req, res))
  );

  return submissionsRouter;
};
