import logger from '@logger';
import type { TestsQuery } from '../routes/test.schemas';
import { Request, Response } from 'express';
import { GetTestsUseCase } from '../../application/get-tests/GetTestsUseCase';
import { GetTestByIdUseCase } from '../../application/get-test-by-id/GetTestByIdUseCase';
import { StartTestUseCase } from '../../application/start-test/StartTestUseCase';
import { GetQuestionsUseCase } from '../../application/get-questions/GetQuestionsUseCase';
import { SubmitTestUseCase } from '../../application/submit-test/SubmitTestUseCase';
import { AuthRequest } from '../../../share/infrastructure/middleware/auth.middleware';

export class TestController {
  constructor(
    private readonly getTestsUseCase: GetTestsUseCase,
    private readonly getTestByIdUseCase: GetTestByIdUseCase,
    private readonly startTestUseCase: StartTestUseCase,
    private readonly getQuestionsUseCase: GetQuestionsUseCase,
    private readonly submitTestUseCase: SubmitTestUseCase
  ) {}

  async getTests(req: Request, res: Response): Promise<void> {
    try {
      const query = req.query as unknown as TestsQuery;
      const result = await this.getTestsUseCase.execute(query);

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error: unknown) {
      (req.log ?? logger).error({ err: error }, 'Error in getTests');
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }

  async getTestById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params as { id: string };

      const result = await this.getTestByIdUseCase.execute(id);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const status = errorMessage === 'Test not found' ? 404 : 500;
      if (status === 500) {
        (req.log ?? logger).error({ err: error }, 'Error in getTestById');
      }
      res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : errorMessage,
      });
    }
  }

  async startTest(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params as { id: string };
      const userId = String(req.user!.id);

      const result = await this.startTestUseCase.execute(id, userId);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const status = errorMessage.includes('not found')
        ? 404
        : errorMessage.includes('not active')
          ? 400
          : 500;
      if (status === 500) {
        (req.log ?? logger).error({ err: error }, 'Error in startTest');
      }
      res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : errorMessage,
      });
    }
  }

  async getQuestions(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params as { id: string };
      const sessionId = req.query.sessionId as string;
      const userId = String(req.user!.id);

      const result = await this.getQuestionsUseCase.execute(
        id,
        sessionId,
        userId
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const status =
        errorMessage.includes('Unauthorized') ||
        errorMessage.includes('expired')
          ? 403
          : errorMessage.includes('session')
            ? 400
            : 500;
      if (status === 500) {
        (req.log ?? logger).error({ err: error }, 'Error in getQuestions');
      }
      res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : errorMessage,
      });
    }
  }

  async submitTest(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params as { id: string };
      const { sessionId, answers } = req.body;
      const userId = String(req.user!.id);

      const result = await this.submitTestUseCase.execute(
        id,
        sessionId,
        answers,
        userId
      );

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';

      let status = 500;
      if (errorMessage.includes('Submission already exists')) {
        status = 409;
      } else if (
        errorMessage.includes('Unauthorized') ||
        errorMessage.includes('expired')
      ) {
        status = 403;
      } else if (errorMessage.includes('session')) {
        status = 400;
      }

      if (status === 500) {
        (req.log ?? logger).error({ err: error }, 'Error in submitTest');
      }
      res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : errorMessage,
      });
    }
  }
}
