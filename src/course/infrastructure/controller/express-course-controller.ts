import type { CoursesQuery } from '../routes/course.schemas';
import { Request, Response } from 'express';
import { AlreadyEnrolledError, CourseNotFoundError } from '../../domain/errors';
import logger from '@logger';
import { CourseGetAll } from '../../application/course-get-all/course-get-all';
import { CourseGetById } from '../../application/course-get-by-id/course-get-by-id';
import { CourseEnroll } from '../../application/course-enroll/course-enroll';
import { CourseGetByUser } from '../../application/course-get-by-user/course-get-by-user';
import { CourseGetLessons } from '../../application/course-get-lessons/course-get-lessons';
import { CourseCompleteLesson } from '../../application/course-complete-lesson/course-complete-lesson';
import {
  LessonNotFoundError,
  NotEnrolledError,
} from '../../domain/errors/lesson-errors';

export class ExpressCourseController {
  constructor(
    private readonly getAllUseCase: CourseGetAll,
    private readonly getByIdUseCase: CourseGetById,
    private readonly enrollUseCase: CourseEnroll,
    private readonly getByUserUseCase: CourseGetByUser,
    private readonly getLessonsUseCase: CourseGetLessons,
    private readonly completeLessonUseCase: CourseCompleteLesson
  ) {}

  async getCourses(req: Request, res: Response): Promise<void> {
    try {
      const query = req.query as unknown as CoursesQuery;
      const result = await this.getAllUseCase.execute(query);
      res.status(200).json({ success: true, ...result });
    } catch (_error: unknown) {
      logger.error({ err: _error }, 'Error in getCourses');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  async getCourseById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params as { id: string };

      const course = await this.getByIdUseCase.execute(id);
      res.status(200).json({ success: true, data: course });
    } catch (error) {
      if (error instanceof CourseNotFoundError) {
        res.status(404).json({ success: false, error: error.message });
        return;
      }
      logger.error({ err: error }, 'Error in getCourseById');
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async enrollInCourse(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params as { id: string };
      const userId = req.userId; // viene del AuthMiddleware

      if (!userId) {
        res
          .status(401)
          .json({ success: false, error: 'Authentication required' });
        return;
      }

      const result = await this.enrollUseCase.execute(userId, id);
      res.status(201).json({
        success: true,
        message: 'Successfully enrolled in course',
        data: { enrollmentId: result.enrollmentId },
      });
    } catch (error) {
      if (error instanceof AlreadyEnrolledError) {
        res.status(409).json({
          success: false,
          error: error instanceof Error ? error.message : 'Already enrolled',
        });
        return;
      }
      if (error instanceof CourseNotFoundError) {
        res.status(404).json({ success: false, error: error.message });
        return;
      }
      logger.error({ err: error }, 'Error in enrollInCourse');
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async getLessons(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.userId;

      if (!id || !this.isValidUUID(id.toString())) {
        res
          .status(400)
          .json({ success: false, error: 'Invalid course ID format' });
        return;
      }
      if (!userId) {
        res
          .status(401)
          .json({ success: false, error: 'Authentication required' });
        return;
      }

      const result = await this.getLessonsUseCase.execute(
        userId,
        id.toString()
      );
      res.status(200).json({
        success: true,
        data: result.lessons,
        meta: { enrolled: result.enrolled, totalLessons: result.totalLessons },
      });
    } catch (error) {
      if (error instanceof CourseNotFoundError) {
        res.status(404).json({ success: false, error: error.message });
        return;
      }
      logger.error({ err: error }, 'Error in getLessons');
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async completeLesson(req: Request, res: Response): Promise<void> {
    try {
      const { id, lessonId } = req.params;
      const userId = req.userId;

      if (
        !id ||
        !lessonId ||
        !this.isValidUUID(id.toString()) ||
        !this.isValidUUID(lessonId.toString())
      ) {
        res.status(400).json({
          success: false,
          error: 'Invalid course or lesson ID format',
        });
        return;
      }
      if (!userId) {
        res
          .status(401)
          .json({ success: false, error: 'Authentication required' });
        return;
      }

      const result = await this.completeLessonUseCase.execute(
        userId,
        id.toString(),
        lessonId.toString()
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      if (
        error instanceof CourseNotFoundError ||
        error instanceof LessonNotFoundError
      ) {
        res.status(404).json({ success: false, error: error.message });
        return;
      }
      if (error instanceof NotEnrolledError) {
        res.status(403).json({ success: false, error: error.message });
        return;
      }
      logger.error({ err: error }, 'Error in completeLesson');
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async getEnrolledCourses(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      if (!userId) {
        res
          .status(401)
          .json({ success: false, error: 'Authentication required' });
        return;
      }

      const courses = await this.getByUserUseCase.execute(userId);
      res.status(200).json({ success: true, data: courses });
    } catch (_error) {
      logger.error({ err: _error }, 'Error in getEnrolledCourses');
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }
}
