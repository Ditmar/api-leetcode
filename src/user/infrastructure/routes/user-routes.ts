import { Router } from 'express';
import { ExpressCourseController } from '../../../course/infrastructure/controller/express-course-controller';
import { AuthMiddleware } from '../../../auth/infrastructure/middleware/auth-middleware';

export const createUserRoutes = (
  courseController: ExpressCourseController
): Router => {
  const router = Router();

  /**
   * @swagger
   * /api/users/me/courses:
   *   get:
   *     summary: Obtener cursos en los que estoy inscrito
   *     tags: [Users]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de cursos inscritos
   *       401:
   *         description: No autorizado
   */
  router.get('/me/courses', AuthMiddleware.validateToken, (req, res) =>
    courseController.getEnrolledCourses(req, res)
  );

  return router;
};
