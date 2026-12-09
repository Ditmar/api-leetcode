import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { ProblemsController } from './controllers/problems.controller';
import { requireRole } from '../../auth/infrastructure/middleware/require-role';

/**
 * Problems module (API-029). Reads are public; with a valid `Authorization` header
 * they also return the user's `status`. Writes need a token (roles: API-026).
 */
export const createProblemsRouter = (
  controller: ProblemsController
): Router => {
  const problemsRouter = Router();
  const optionalAuth = AuthMiddleware.optionalToken;
  const requireAuth = AuthMiddleware.validateToken;

  /**
   * @swagger
   * /api/problems:
   *   get:
   *     summary: List problems (ordered by number)
   *     tags: [Problems]
   *     security: [{}, { bearerAuth: [] }]
   *     parameters:
   *       - { in: query, name: search, schema: { type: string }, description: Part of the title }
   *       - { in: query, name: difficulty, schema: { type: string, enum: [easy, medium, hard] } }
   *       - { in: query, name: tag, schema: { type: string }, description: One tag name }
   *       - in: query
   *         name: status
   *         schema: { type: string, enum: [solved, attempted, unsolved] }
   *         description: For the logged-in user. Anonymous users have no solved or attempted problems.
   *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
   *       - { in: query, name: pageSize, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
   *     responses:
   *       200:
   *         description: One page of problems
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { $ref: '#/components/schemas/ProblemSummary' } }
   *                 meta: { $ref: '#/components/schemas/PageMeta' }
   *       400:
   *         description: VALIDATION_ERROR (invalid query parameter)
   *         content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } }
   *       401:
   *         description: An Authorization header was sent but the token is invalid or expired
   */
  problemsRouter.get('/', optionalAuth, (req, res) =>
    controller.list(req, res)
  );

  /**
   * @swagger
   * /api/problems/tags:
   *   get:
   *     summary: Tags used by at least one problem
   *     tags: [Problems]
   *     security: []
   *     responses:
   *       200:
   *         description: Tag names, sorted
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { type: string }, example: [Array, Hash Table] }
   */
  problemsRouter.get('/tags', (req, res) => controller.tags(req, res));

  /**
   * @swagger
   * /api/problems/stats:
   *   get:
   *     summary: Problem totals (public) and the user's progress (logged in)
   *     tags: [Problems]
   *     security: [{}, { bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Totals. `solved`, `attempted` and `unsolved` only for a logged-in user.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/ProblemStats' }
   *       401:
   *         description: An Authorization header was sent but the token is invalid or expired
   */
  problemsRouter.get('/stats', optionalAuth, (req, res) =>
    controller.stats(req, res)
  );

  /**
   * @swagger
   * /api/problems/slug/{slug}:
   *   get:
   *     summary: Problem detail by slug
   *     tags: [Problems]
   *     security: [{}, { bearerAuth: [] }]
   *     parameters:
   *       - { in: path, name: slug, required: true, schema: { type: string }, example: two-sum }
   *     responses:
   *       200:
   *         description: Problem detail (no hidden test cases, no expected outputs)
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/ProblemDetail' }
   *       404:
   *         description: PROBLEM_NOT_FOUND (also for drafts and deleted problems)
   *         content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } }
   */
  problemsRouter.get('/slug/:slug', optionalAuth, (req, res) =>
    controller.getBySlug(req, res)
  );

  /**
   * @swagger
   * /api/problems/{id}:
   *   get:
   *     summary: Problem detail by UUID
   *     tags: [Problems]
   *     security: [{}, { bearerAuth: [] }]
   *     parameters:
   *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       200:
   *         description: Problem detail (no hidden test cases, no expected outputs)
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/ProblemDetail' }
   *       404:
   *         description: PROBLEM_NOT_FOUND (also for drafts and deleted problems)
   *         content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } }
   */
  problemsRouter.get('/:id', optionalAuth, (req, res) =>
    controller.getById(req, res)
  );

  /**
   * @swagger
   * /api/problems:
   *   post:
   *     summary: Create a problem
   *     tags: [Problems]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/CreateProblemRequest' }
   *     responses:
   *       201:
   *         description: Created
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/ProblemAdmin' }
   *       400:
   *         description: VALIDATION_ERROR, with `details` per field
   *         content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } }
   *       401: { description: Not logged in }
   *       403: { description: Not an administrator }
   *       409:
   *         description: PROBLEM_SLUG_TAKEN
   *         content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } }
   */
  problemsRouter.post('/', requireAuth, requireRole('ADMIN'), (req, res) =>
    controller.create(req, res)
  );

  /**
   * @swagger
   * /api/problems/{id}:
   *   patch:
   *     summary: Update a problem (not its test cases or starter code)
   *     tags: [Problems]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/UpdateProblemRequest' }
   *     responses:
   *       200:
   *         description: Updated
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/ProblemAdmin' }
   *       400: { description: VALIDATION_ERROR }
   *       401: { description: Not logged in }
   *       403: { description: Not an administrator }
   *       404: { description: PROBLEM_NOT_FOUND }
   */
  problemsRouter.patch('/:id', requireAuth, requireRole('ADMIN'), (req, res) =>
    controller.update(req, res)
  );

  /**
   * @swagger
   * /api/problems/{id}:
   *   delete:
   *     summary: Delete a problem (soft delete)
   *     tags: [Problems]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       204: { description: Deleted }
   *       401: { description: Not logged in }
   *       403: { description: Not an administrator }
   *       404: { description: PROBLEM_NOT_FOUND }
   */
  problemsRouter.delete('/:id', requireAuth, requireRole('ADMIN'), (req, res) =>
    controller.remove(req, res)
  );

  return problemsRouter;
};
