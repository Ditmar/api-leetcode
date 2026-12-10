import { Router } from 'express';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { optionalAuth } from './middleware/optional-auth.middleware';
import type { ExploreController } from './controllers/explore.controller';

/** Routes of the explore module. The controller is built in `src/container.ts`. */
export const createExploreRouter = (controller: ExploreController): Router => {
  const exploreRouter = Router();

  /**
   * @swagger
   * components:
   *   schemas:
   *     ExploreTopic:
   *       type: object
   *       properties:
   *         id: { type: string, format: uuid }
   *         title: { type: string }
   *         description: { type: string }
   *         category: { type: string }
   *         difficulty: { type: string, enum: [beginner, intermediate, advanced] }
   *         icon: { type: string }
   *         totalProblems: { type: integer }
   *         progress: { type: integer, minimum: 0, maximum: 100, description: 'Percentage of completed problems for the current user (0 when anonymous)' }
   *     TopicProblem:
   *       type: object
   *       properties:
   *         id: { type: string, format: uuid }
   *         slug: { type: string }
   *         title: { type: string }
   *         difficulty: { type: string, enum: [easy, medium, hard] }
   *         completed: { type: boolean }
   *     TopicDetail:
   *       allOf:
   *         - $ref: '#/components/schemas/ExploreTopic'
   *         - type: object
   *           properties:
   *             problems: { type: array, items: { $ref: '#/components/schemas/TopicProblem' } }
   *     TopicProgress:
   *       type: object
   *       properties:
   *         topicId: { type: string, format: uuid }
   *         problemId: { type: string, format: uuid }
   *         completed: { type: boolean }
   *         completedProblems: { type: integer }
   *         totalProblems: { type: integer }
   *         progress: { type: integer, minimum: 0, maximum: 100 }
   *     ExploreMetadata:
   *       type: object
   *       properties:
   *         categories: { type: array, items: { type: string } }
   *         difficulties: { type: array, items: { type: string, enum: [beginner, intermediate, advanced] } }
   *     ExploreError:
   *       type: object
   *       properties:
   *         code: { type: string, example: TOPIC_NOT_FOUND }
   *         message: { type: string }
   *         details: { type: object }
   */

  /**
   * @swagger
   * /api/explore/topics:
   *   get:
   *     summary: List explore topics (progress needs a token, it is optional)
   *     tags: [Explore]
   *     parameters:
   *       - in: query
   *         name: category
   *         schema: { type: string }
   *       - in: query
   *         name: difficulty
   *         schema: { type: string, enum: [beginner, intermediate, advanced] }
   *         description: Case does not matter
   *     responses:
   *       200:
   *         description: Topics
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { $ref: '#/components/schemas/ExploreTopic' } }
   *       400:
   *         description: VALIDATION_ERROR
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/ExploreError' }
   */
  exploreRouter.get('/topics', optionalAuth, (req, res) =>
    controller.listTopics(req, res)
  );

  /**
   * @swagger
   * /api/explore/metadata:
   *   get:
   *     summary: Categories and difficulties for the explore filters
   *     tags: [Explore]
   *     responses:
   *       200:
   *         description: Filter values
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/ExploreMetadata' }
   */
  exploreRouter.get('/metadata', (req, res) => controller.metadata(req, res));

  /**
   * @swagger
   * /api/explore/topics/{id}:
   *   get:
   *     summary: One topic with its problems (completed needs a token, it is optional)
   *     tags: [Explore]
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Topic detail
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/TopicDetail' }
   *       400:
   *         description: VALIDATION_ERROR (id is not a UUID)
   *       404:
   *         description: TOPIC_NOT_FOUND
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/ExploreError' }
   */
  exploreRouter.get('/topics/:id', optionalAuth, (req, res) =>
    controller.getTopic(req, res)
  );

  /**
   * @swagger
   * /api/explore/topics/{topicId}/problems/{problemId}:
   *   patch:
   *     summary: Mark a problem of a topic as completed or not completed
   *     tags: [Explore]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: topicId
   *         required: true
   *         schema: { type: string, format: uuid }
   *       - in: path
   *         name: problemId
   *         required: true
   *         schema: { type: string, format: uuid }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [completed]
   *             properties:
   *               completed: { type: boolean }
   *     responses:
   *       200:
   *         description: New progress of the topic
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { $ref: '#/components/schemas/TopicProgress' }
   *       400:
   *         description: VALIDATION_ERROR
   *       401:
   *         description: No token or invalid token
   *       404:
   *         description: TOPIC_NOT_FOUND or TOPIC_PROBLEM_NOT_FOUND
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/ExploreError' }
   */
  exploreRouter.patch(
    '/topics/:topicId/problems/:problemId',
    AuthMiddleware.validateToken,
    (req, res) => controller.setProgress(req, res)
  );

  return exploreRouter;
};
