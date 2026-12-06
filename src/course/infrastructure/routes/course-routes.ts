import { Router } from 'express';
import { ExpressCourseController } from '../controller/express-course-controller';
import { AuthMiddleware } from '../../../auth/infrastructure/middleware/auth-middleware';

export const createCourseRoutes = (
  controller: ExpressCourseController
): Router => {
  const router = Router();

  /**
   * @swagger
   * /api/courses:
   *   get:
   *     summary: Listar cursos activos
   *     tags: [Courses]
   *     parameters:
   *       - in: query
   *         name: page
   *         schema: { type: integer, default: 1 }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, default: 10 }
   *       - in: query
   *         name: search
   *         schema: { type: string }
   *       - in: query
   *         name: orderBy
   *         schema:
   *           type: string
   *           enum: [title, createdAt, numberOfLessons]
   *     responses:
   *       200:
   *         description: Lista de cursos activos
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { $ref: '#/components/schemas/CourseResponse' } }
   *                 pagination: { $ref: '#/components/schemas/PaginationMeta' }
   */
  router.get('/', (req, res) => controller.getCourses(req, res));

  /**
   * @swagger
   * /api/courses/{id}:
   *   get:
   *     summary: Obtener curso por ID
   *     tags: [Courses]
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Curso encontrado
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/CourseResponse' }
   *       404:
   *         description: Curso no encontrado
   */
  router.get('/:id', (req, res) => controller.getCourseById(req, res));

  /**
   * @swagger
   * /api/courses/{id}/enroll:
   *   post:
   *     summary: Inscribirse en un curso
   *     tags: [Courses]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       201:
   *         description: Inscripción exitosa
   *       401:
   *         description: No autorizado
   *       404:
   *         description: Curso no encontrado o inactivo
   *       409:
   *         description: El usuario ya está inscrito
   */
  router.post('/:id/enroll', AuthMiddleware.validateToken, (req, res) =>
    controller.enrollInCourse(req, res)
  );

  /**
   * @swagger
   * /api/courses/{id}/enroll:
   *   delete:
   *     summary: Cancelar inscripción en un curso
   *     tags: [Courses]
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
   *         description: El usuario no está inscrito en el curso
   */
  router.delete('/:id/enroll', AuthMiddleware.validateToken, (req, res) =>
    controller.unenrollFromCourse(req, res)
  );

  return router;
};
