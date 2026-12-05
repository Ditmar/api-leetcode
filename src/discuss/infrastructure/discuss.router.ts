import { Router } from 'express';
import rateLimit from 'express-rate-limit';

import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { idSchema } from '../application/dtos/discuss.dto';
import type { DiscussController } from './controllers/discuss.controller';

export const createDiscussRouter = (controller: DiscussController): Router => {
  const router = Router();

  const createPostLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: req => req.userId!,
    message: {
      success: false,
      error: 'Too many posts, please try again later.',
    },
  });

  router.get('/posts', controller.listPosts);

  router.get('/posts/:id', controller.getPost);

  router.post(
    '/posts',
    AuthMiddleware.validateToken,
    (req, res, next) => {
      if (!idSchema.safeParse(req.userId).success) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      next();
    },
    createPostLimiter,
    controller.createPost
  );

  router.patch(
    '/posts/:id',
    AuthMiddleware.validateToken,
    controller.updatePost
  );

  router.delete(
    '/posts/:id',
    AuthMiddleware.validateToken,
    controller.deletePost
  );

  router.get('/posts/:id/comments', controller.listComments);

  router.post(
    '/posts/:id/comments',
    AuthMiddleware.validateToken,
    controller.createComment
  );

  router.put('/posts/:id/vote', AuthMiddleware.validateToken, controller.vote);

  router.delete(
    '/posts/:id/vote',
    AuthMiddleware.validateToken,
    controller.removeVote
  );

  return router;
};
