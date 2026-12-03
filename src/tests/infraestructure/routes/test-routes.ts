import { Router } from 'express';
import { TestController } from '../controller/TestController';
import { AuthMiddleware } from '../../../auth/infrastructure/middleware/auth-middleware';

export const createTestRoutes = (controller: TestController): Router => {
  const router = Router();

  /**
   * @swagger
   * /api/tests/results/{submissionId}:
   *   get:
   *     summary: Consultar el resultado de una entrega propia
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: submissionId
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Puntuación, fecha y revisión de la entrega
   *       401:
   *         description: Autenticación requerida
   *       404:
   *         description: Entrega no encontrada
   * /api/tests/me/history:
   *   get:
   *     summary: Consultar el historial de entregas propias
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: page
   *         schema: { type: integer, minimum: 1, default: 1 }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, minimum: 1, maximum: 100, default: 10 }
   *     responses:
   *       200:
   *         description: Entregas paginadas de la más reciente a la más antigua
   *       400:
   *         description: Paginación inválida
   *       401:
   *         description: Autenticación requerida
   */
  router.get(
    '/results/:submissionId',
    AuthMiddleware.validateToken,
    (req, res) => controller.getResult(req, res)
  );
  router.get('/me/history', AuthMiddleware.validateToken, (req, res) =>
    controller.getHistory(req, res)
  );

  /**
   * @swagger
   * /api/tests/{id}/session:
   *   get:
   *     summary: Recuperar la sesión activa y sus respuestas guardadas
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Sesión, respuestas guardadas y tiempo restante en segundos
   *       401:
   *         description: Autenticación requerida
   *       404:
   *         description: No existe una sesión activa y vigente para el usuario
   * /api/tests/{id}/answers:
   *   put:
   *     summary: Guardar o actualizar respuestas de una sesión activa
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/SubmitTestRequest' }
   *     responses:
   *       200:
   *         description: Lote de respuestas guardado
   *       400:
   *         description: Lote inválido, con preguntas repetidas o ajenas al examen
   *       401:
   *         description: Autenticación requerida
   *       403:
   *         description: Sesión vencida
   *       404:
   *         description: Sesión no encontrada
   *       409:
   *         description: Sesión finalizada
   */
  router.get('/:id/session', AuthMiddleware.validateToken, (req, res) =>
    controller.getSession(req, res)
  );
  router.put('/:id/answers', AuthMiddleware.validateToken, (req, res) =>
    controller.saveAnswers(req, res)
  );

  /**
   * @swagger
   * /api/tests:
   *   get:
   *     summary: Listar tests
   *     tags: [Tests]
   *     parameters:
   *       - in: query
   *         name: page
   *         schema: { type: integer, default: 1 }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, default: 10 }
   *       - in: query
   *         name: difficulty
   *         schema: { type: string, enum: [EASY, MEDIUM, HARD] }
   *       - in: query
   *         name: company
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Lista de tests
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { $ref: '#/components/schemas/TestResponse' } }
   *                 pagination: { $ref: '#/components/schemas/PaginationMeta' }
   *                 companies:
   *                   type: array
   *                   description: All companies with active tests, independent of page and filters
   *                   items:
   *                     type: object
   *                     required: [id, name]
   *                     properties:
   *                       id: { type: string, format: uuid }
   *                       name: { type: string }
   */
  router.get('/', (req, res) => controller.getTests(req, res));

  /**
   * @swagger
   * /api/tests/{id}:
   *   get:
   *     summary: Obtener test por ID (con preguntas)
   *     tags: [Tests]
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Test encontrado
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/TestDetailResponse' }
   *       404:
   *         description: Test no encontrado
   */
  router.get('/:id', (req, res) => controller.getTestById(req, res));

  /**
   * @swagger
   * /api/tests/{id}/start:
   *   post:
   *     summary: Iniciar un test
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       201:
   *         description: Test iniciado
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/StartTestResponse' }
   *       401:
   *         description: No autorizado
   *       404:
   *         description: Test no encontrado
   */
  router.post('/:id/start', AuthMiddleware.validateToken, (req, res) =>
    controller.startTest(req, res)
  );

  /**
   * @swagger
   * /api/tests/{id}/questions:
   *   get:
   *     summary: Obtener preguntas de un test (requiere haber iniciado)
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Lista de preguntas
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success: { type: boolean }
   *                 data:
   *                   type: object
   *                   properties:
   *                     questions:
   *                       type: array
   *                       items: { $ref: '#/components/schemas/PublicQuestion' }
   *       401:
   *         description: No autorizado
   *       403:
   *         description: Sesión vencida
   *       404:
   *         description: Sesión no encontrada
   *       409:
   *         description: Sesión finalizada
   */
  router.get('/:id/questions', AuthMiddleware.validateToken, (req, res) =>
    controller.getQuestions(req, res)
  );

  /**
   * @swagger
   * /api/tests/{id}/submit:
   *   post:
   *     summary: Enviar respuestas de un test
   *     tags: [Tests]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/SubmitTestRequest' }
   *     responses:
   *       201:
   *         description: Resultado del test
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/SubmitTestResponse' }
   *       400:
   *         description: Invalid answer selection or request
   *       401:
   *         description: No autorizado
   *       403:
   *         description: Sesión vencida
   *       404:
   *         description: Sesión no encontrada
   *       409:
   *         description: Sesión finalizada
   */
  router.post('/:id/submit', AuthMiddleware.validateToken, (req, res) =>
    controller.submitTest(req, res)
  );

  return router;
};
