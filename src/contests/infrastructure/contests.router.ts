import { Router } from 'express';
import { ContestsController } from './controllers/contests.controller';
import { AuthMiddleware } from '../../auth/infrastructure/middleware/auth-middleware';
import { asyncHandler } from '../../share/infrastructure/middleware/async-handler';

export const createContestRoutes = (controller: ContestsController): Router => {
  const router = Router();

  /**
   * @swagger
   * /api/contests/stats:
   *   get:
   *     summary: Estadísticas de concursos
   *     tags: [Contests]
   *     responses:
   *       200:
   *         description: Estadísticas
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/ContestStatsResponse' }
   */
  router.get(
    '/stats',
    asyncHandler((req, res) => controller.getContestStats(req, res))
  );

  /**
   * @swagger
   * /api/contests/{id}:
   *   get:
   *     summary: Obtener concurso por ID
   *     tags: [Contests]
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Concurso encontrado
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/ContestResponse' }
   *       404:
   *         description: Concurso no encontrado
   */
  router.get(
    '/:id',
    asyncHandler((req, res) => controller.getContestById(req, res))
  );

  /**
   * @swagger
   * /api/contests:
   *   get:
   *     summary: Listar concursos
   *     tags: [Contests]
   *     parameters:
   *       - in: query
   *         name: page
   *         schema: { type: integer, default: 1 }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, default: 10 }
   *       - in: query
   *         name: status
   *         schema: { type: string, enum: [UPCOMING, ACTIVE, FINISHED] }
   *     responses:
   *       200:
   *         description: Lista de concursos
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { $ref: '#/components/schemas/ContestResponse' } }
   *                 pagination: { $ref: '#/components/schemas/PaginationMeta' }
   */
  router.get(
    '/',
    asyncHandler((req, res) => controller.getContests(req, res))
  );

  /**
   * @swagger
   * /api/contests/{id}/register:
   *   post:
   *     summary: Registrarse en un concurso
   *     tags: [Contests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Registro exitoso
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/RegisterResponse' }
   *       401:
   *         description: No autorizado
   *       404:
   *         description: Concurso no encontrado
   *       409:
   *         description: El concurso ya empezó o terminó
   */
  router.post(
    '/:id/register',
    AuthMiddleware.validateToken,
    asyncHandler((req, res) => controller.registerForContest(req, res))
  );

  /**
   * @swagger
   * /api/contests/{id}/register:
   *   delete:
   *     summary: Cancelar la inscripción a un concurso
   *     description: Solo se permite mientras el concurso está en estado upcoming.
   *     tags: [Contests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Inscripción cancelada
   *       401:
   *         description: No autorizado
   *       404:
   *         description: Concurso no encontrado o el usuario no estaba inscrito
   *       409:
   *         description: El concurso ya empezó o terminó
   */
  router.delete('/:id/register', AuthMiddleware.validateToken, (req, res) =>
    controller.unregisterFromContest(req, res)
  );

  /**
   * @swagger
   * /api/contests:
   *   post:
   *     summary: Crear un nuevo concurso
   *     tags: [Contests]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/CreateContestRequest' }
   *     responses:
   *       201:
   *         description: Concurso creado
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/ContestResponse' }
   *       400:
   *         description: Datos inválidos
   *       401:
   *         description: No autorizado
   */
  router.post(
    '/',
    AuthMiddleware.validateToken,
    asyncHandler((req, res) => controller.createContest(req, res))
  );

  return router;
};
