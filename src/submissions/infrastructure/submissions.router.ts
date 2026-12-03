import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { SubmissionsController } from './controllers/submissions.controller';

export const createSubmissionsRouter = (
  controller: SubmissionsController
): Router => {
  const submissionsRouter = Router();

  /**
   * @swagger
   * /api/submissions/run:
   *   post:
   *     summary: Run code against visible examples
   *     tags: [Submissions]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [problemId, language, code]
   *             properties:
   *               problemId: { type: string }
   *               language: { type: string, enum: [python] }
   *               code: { type: string }
   *     responses:
   *       202:
   *         description: Execution queued
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data:
   *                   type: object
   *                   properties:
   *                     submissionId: { type: string }
   *                     status: { type: string, enum: [pending] }
   */
  submissionsRouter.post(
    '/submissions/run',
    AuthMiddleware.validateToken,
    (req, res) => controller.run(req, res)
  );
  /**
   * @swagger
   * /api/submissions:
   *   post:
   *     summary: Submit code against all test cases
   *     tags: [Submissions]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [problemId, language, code]
   *             properties:
   *               problemId: { type: string }
   *               language: { type: string, enum: [python] }
   *               code: { type: string }
   *     responses:
   *       202:
   *         description: Submission queued
   */
  submissionsRouter.post(
    '/submissions',
    AuthMiddleware.validateToken,
    (req, res) => controller.create(req, res)
  );
  /**
   * @swagger
   * /api/submissions/{id}:
   *   get:
   *     summary: Poll a code execution
   *     tags: [Submissions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Current submission state and visible testcase details
   *       404:
   *         description: Submission not found
   */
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
