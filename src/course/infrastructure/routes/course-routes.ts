import { Router } from 'express';
import { validate } from '../../../share/infrastructure/middleware/validate.middleware';
import { idParamsSchema } from '../../../share/infrastructure/middleware/request.schemas';
import { coursesQuerySchema, lessonParamsSchema } from './course.schemas';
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
   *     summary: Listar cursos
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
   *         name: isActive
   *         schema: { type: boolean }
   *     responses:
   *       200:
   *         description: Lista de cursos
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 data: { type: array, items: { $ref: '#/components/schemas/CourseResponse' } }
   *                 pagination: { $ref: '#/components/schemas/PaginationMeta' }
   */
  router.get('/', validate({ query: coursesQuerySchema }), (req, res) =>
    controller.getCourses(req, res)
  );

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
  router.get('/:id', validate({ params: idParamsSchema }), (req, res) =>
    controller.getCourseById(req, res)
  );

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
   *       200:
   *         description: Inscripción exitosa
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/EnrollRequest' }
   *       401:
   *         description: No autorizado
   *       404:
   *         description: Curso no encontrado
   */
  router.post(
    '/:id/enroll',
    AuthMiddleware.validateToken,
    validate({ params: idParamsSchema }),
    (req, res) => controller.enrollInCourse(req, res)
  );

  /**
   * @swagger
   * /api/courses/{id}/lessons:
   *   get:
   *     summary: Listar las lecciones de un curso
   *     description: Los usuarios inscritos ven todas las lecciones. Quien no está inscrito solo ve la primera lección.
   *     tags: [Courses]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Lecciones del curso, con el progreso del usuario
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/LessonsResponse' }
   *       400:
   *         description: ID de curso inválido
   *       401:
   *         description: No autorizado
   *       404:
   *         description: Curso no encontrado
   */
  router.get(
    '/:id/lessons',
    AuthMiddleware.validateToken,
    validate({ params: idParamsSchema }),
    (req, res) => controller.getLessons(req, res)
  );

  /**
   * @swagger
   * /api/courses/{id}/lessons/{lessonId}/complete:
   *   post:
   *     summary: Marcar una lección como completada
   *     description: Solo para usuarios inscritos. Es idempotente, completar dos veces la misma lección no cambia el progreso.
   *     tags: [Courses]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: string, format: uuid }
   *       - in: path
   *         name: lessonId
   *         required: true
   *         schema: { type: string, format: uuid }
   *     responses:
   *       200:
   *         description: Lección completada y progreso actualizado
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/CompleteLessonResponse' }
   *       400:
   *         description: ID inválido
   *       401:
   *         description: No autorizado
   *       403:
   *         description: El usuario no está inscrito en el curso
   *       404:
   *         description: Curso o lección no encontrados
   */
  router.post(
    '/:id/lessons/:lessonId/complete',
    AuthMiddleware.validateToken,
    validate({ params: lessonParamsSchema }),
    (req, res) => controller.completeLesson(req, res)
  );

  /**
   * @swagger
   * /api/courses/me/courses:
   *   get:
   *     summary: Obtener cursos en los que estoy inscrito
   *     tags: [Courses]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de cursos inscritos
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/EnrolledCoursesResponse' }
   *       401:
   *         description: No autorizado
   */
  router.get('/me/courses', AuthMiddleware.validateToken, (req, res) =>
    controller.getEnrolledCourses(req, res)
  );

  return router;
};
