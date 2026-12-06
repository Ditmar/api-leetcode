import { Request, Response } from 'express';
import {
  AlreadyEnrolledError,
  CourseNotFoundError,
  EnrollmentNotFoundError,
} from '../../domain/errors';
import logger from '@logger';
import { CourseGetAll } from '../../application/course-get-all/course-get-all';
import { CourseGetById } from '../../application/course-get-by-id/course-get-by-id';
import { CourseEnroll } from '../../application/course-enroll/course-enroll';
import { CourseGetByUser } from '../../application/course-get-by-user/course-get-by-user';
import { CourseUnenroll } from '../../application/course-unenroll/course-unenroll';

export class ExpressCourseController {
  constructor(
    private readonly getAllUseCase: CourseGetAll,
    private readonly getByIdUseCase: CourseGetById,
    private readonly enrollUseCase: CourseEnroll,
    private readonly getByUserUseCase: CourseGetByUser,
    private readonly unenrollUseCase: CourseUnenroll
  ) {}

  private isValidUUID(uuid: string): boolean {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  }

  async getCourses(req: Request, res: Response): Promise<void> {
    try {
      const { page = 1, limit = 10, search, isActive, orderBy } = req.query;

      if (
        isActive !== undefined &&
        isActive !== 'true' &&
        isActive !== 'false'
      ) {
        res.status(400).json({
          success: false,
          error: 'isActive must be "true" or "false"',
        });
        return;
      }

      if (isActive === 'false') {
        res.status(400).json({
          success: false,
          error: 'Cannot request inactive courses',
        });
        return;
      }

      const validOrderBy = ['title', 'createdAt', 'numberOfLessons'];

      if (
        orderBy !== undefined &&
        (typeof orderBy !== 'string' || !validOrderBy.includes(orderBy))
      ) {
        res.status(400).json({
          success: false,
          error: 'Invalid orderBy value',
        });
        return;
      }

      const parsedParams = {
        page: Number(page),
        limit: Number(limit),
        search: search as string | undefined,
        isActive: true,
        orderBy: orderBy as
          | 'title'
          | 'createdAt'
          | 'numberOfLessons'
          | undefined,
      };

      const result = await this.getAllUseCase.execute(parsedParams);
      res.status(200).json({ success: true, ...result });
    } catch (_error: unknown) {
      logger.error({ error: _error }, 'Error in getCourses');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  async getCourseById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Course ID is required',
        });
        return;
      }

      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid course ID format',
        });
        return;
      }

      const course = await this.getByIdUseCase.execute(id.toString());
      res.status(200).json({ success: true, data: course });
    } catch (error) {
      if (error instanceof CourseNotFoundError) {
        res.status(404).json({ success: false, error: error.message });
        return;
      }

      logger.error({ error }, 'Error in getCourseById');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  async enrollInCourse(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.userId;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Course ID is required',
        });
        return;
      }

      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid course ID format',
        });
        return;
      }

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      const result = await this.enrollUseCase.execute(userId, id.toString());

      res.status(201).json({
        success: true,
        message: 'Successfully enrolled in course',
        data: { enrollmentId: result.enrollmentId },
      });
    } catch (error) {
      if (error instanceof AlreadyEnrolledError) {
        res.status(409).json({
          success: false,
          error: error.message,
        });
        return;
      }

      if (error instanceof CourseNotFoundError) {
        res.status(404).json({
          success: false,
          error: error.message,
        });
        return;
      }

      logger.error({ error }, 'Error in enrollInCourse');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  async getEnrolledCourses(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      const courses = await this.getByUserUseCase.execute(userId);
      res.status(200).json({ success: true, data: courses });
    } catch (_error) {
      logger.error({ error: _error }, 'Error in getEnrolledCourses');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  async unenrollFromCourse(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.userId;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Course ID is required',
        });
        return;
      }

      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid course ID format',
        });
        return;
      }

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      await this.unenrollUseCase.execute(userId, id.toString());

      res.status(200).json({
        success: true,
        message: 'Successfully unenrolled from course',
      });
    } catch (error) {
      if (error instanceof EnrollmentNotFoundError) {
        res.status(404).json({
          success: false,
          error: error.message,
        });
        return;
      }

      logger.error({ error }, 'Error in unenrollFromCourse');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }
}
