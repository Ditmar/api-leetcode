import logger from '@logger';
import { Request, Response } from 'express';
import { GetTestsUseCase } from '../../application/get-tests/GetTestsUseCase';
import { GetTestByIdUseCase } from '../../application/get-test-by-id/GetTestByIdUseCase';
import { StartTestUseCase } from '../../application/start-test/StartTestUseCase';
import { GetQuestionsUseCase } from '../../application/get-questions/GetQuestionsUseCase';
import type {
  AnswerInput,
  SubmitTestUseCase,
} from '../../application/submit-test/SubmitTestUseCase';
import { InvalidSelectionError } from '../../domain/grade-selection';
import { isAppError } from '../../../share/domain/errors';

export class TestController {
  constructor(
    private readonly getTestsUseCase: GetTestsUseCase,
    private readonly getTestByIdUseCase: GetTestByIdUseCase,
    private readonly startTestUseCase: StartTestUseCase,
    private readonly getQuestionsUseCase: GetQuestionsUseCase,
    private readonly submitTestUseCase: SubmitTestUseCase
  ) {}

  private isValidUUID(uuid: string): boolean {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  }

  async getTests(req: Request, res: Response): Promise<void> {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        companyId,
        difficulty,
        orderBy,
      } = req.query;

      if (companyId && !this.isValidUUID(companyId as string)) {
        res.status(400).json({
          success: false,
          error: 'Invalid companyId format',
        });
        return;
      }

      if (
        difficulty &&
        !['EASY', 'MEDIUM', 'HARD'].includes(difficulty as string)
      ) {
        res.status(400).json({
          success: false,
          error: 'Invalid difficulty. Must be EASY, MEDIUM, or HARD',
        });
        return;
      }

      const result = await this.getTestsUseCase.execute({
        page: Number(page),
        limit: Number(limit),
        search: search as string | undefined,
        companyId: companyId as string | undefined,
        difficulty: difficulty as 'EASY' | 'MEDIUM' | 'HARD' | undefined,
        orderBy: orderBy as string | undefined,
      });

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
      const { id } = req.params;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Test ID is required',
        });
        return;
      }

      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid test ID format',
        });
        return;
      }

      const result = await this.getTestByIdUseCase.execute(id.toString());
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

  async startTest(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }
      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Test ID is required',
        });
        return;
      }

      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid test ID format',
        });
        return;
      }

      const result = await this.startTestUseCase.execute(id.toString(), userId);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      this.handleError(error, req, res, 'startTest');
    }
  }

  async getQuestions(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { sessionId } = req.query;
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }
      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Test ID is required',
        });
        return;
      }
      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid test ID format',
        });
        return;
      }

      if (!sessionId || typeof sessionId !== 'string') {
        res.status(400).json({
          success: false,
          error: 'sessionId is required',
        });
        return;
      }

      if (!this.isValidUUID(sessionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid sessionId format',
        });
        return;
      }

      const result = await this.getQuestionsUseCase.execute(
        id.toString(),
        sessionId,
        userId
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      this.handleError(error, req, res, 'getQuestions');
    }
  }

  async submitTest(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { sessionId, answers } = req.body;
      const userId = req.userId;

      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }
      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Test ID is required',
        });
        return;
      }

      if (!this.isValidUUID(id.toString())) {
        res.status(400).json({
          success: false,
          error: 'Invalid test ID format',
        });
        return;
      }

      if (!sessionId) {
        res.status(400).json({
          success: false,
          error: 'sessionId is required',
        });
        return;
      }

      if (!this.isValidUUID(sessionId)) {
        res.status(400).json({
          success: false,
          error: 'Invalid sessionId format',
        });
        return;
      }

      if (!answers || !Array.isArray(answers)) {
        res.status(400).json({
          success: false,
          error: 'answers array is required',
        });
        return;
      }

      if (answers.length === 0) {
        res.status(400).json({
          success: false,
          error: 'At least one answer is required',
        });
        return;
      }

      if (answers.length > 100) {
        res.status(400).json({
          success: false,
          error: 'Maximum 100 answers allowed (DoS protection)',
        });
        return;
      }

      const parsedAnswers: AnswerInput[] = [];
      for (let i = 0; i < answers.length; i++) {
        const answer = answers[i];

        if (
          !answer ||
          typeof answer.questionId !== 'string' ||
          !answer.questionId
        ) {
          res.status(400).json({
            success: false,
            error: `Answer at index ${i}: questionId is required`,
          });
          return;
        }

        if (!this.isValidUUID(answer.questionId)) {
          res.status(400).json({
            success: false,
            error: `Answer at index ${i}: invalid questionId format`,
          });
          return;
        }

        const { selectedOption, selectedOptions } = answer;
        if (selectedOption !== undefined && selectedOptions !== undefined) {
          throw new InvalidSelectionError(
            `Answer at index ${i}: send only selectedOptions or selectedOption`
          );
        }

        const selection =
          selectedOptions !== undefined
            ? selectedOptions
            : selectedOption === undefined
              ? []
              : [selectedOption];
        if (
          !Array.isArray(selection) ||
          selection.some(
            option =>
              typeof option !== 'string' ||
              option.length > 500 ||
              !option.trim()
          )
        ) {
          throw new InvalidSelectionError(
            `Answer at index ${i}: options must be non-blank strings up to 500 characters`
          );
        }

        if (answer.code && answer.code.length > 50000) {
          res.status(400).json({
            success: false,
            error: `Answer at index ${i}: code too long (max 50KB)`,
          });
          return;
        }

        if (answer.language && answer.language.length > 50) {
          res.status(400).json({
            success: false,
            error: `Answer at index ${i}: language name too long (max 50 chars)`,
          });
          return;
        }
        parsedAnswers.push({
          questionId: answer.questionId,
          selectedOptions: selection,
          code: answer.code,
          language: answer.language,
        });
      }

      const result = await this.submitTestUseCase.execute(
        id.toString(),
        sessionId,
        parsedAnswers,
        userId
      );

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error: unknown) {
      this.handleError(error, req, res, 'submitTest');
    }
  }

  private handleError(
    error: unknown,
    req: Request,
    res: Response,
    operation: string
  ): void {
    if (isAppError(error)) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
      });
      return;
    }
    (req.log ?? logger).error({ err: error }, `Error in ${operation}`);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}
