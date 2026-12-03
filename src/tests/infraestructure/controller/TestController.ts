import logger from '@logger';
import { Request, Response } from 'express';
import { GetTestsUseCase } from '../../application/get-tests/GetTestsUseCase';
import { GetTestByIdUseCase } from '../../application/get-test-by-id/GetTestByIdUseCase';
import { StartTestUseCase } from '../../application/start-test/StartTestUseCase';
import { GetQuestionsUseCase } from '../../application/get-questions/GetQuestionsUseCase';
import { SubmitTestUseCase } from '../../application/submit-test/SubmitTestUseCase';
import { GetTestSessionUseCase } from '../../application/get-test-session/GetTestSessionUseCase';
import { SaveTestAnswersUseCase } from '../../application/save-test-answers/SaveTestAnswersUseCase';
import { GetTestResultUseCase } from '../../application/get-test-result/GetTestResultUseCase';
import { GetTestHistoryUseCase } from '../../application/get-test-history/GetTestHistoryUseCase';
import { z } from 'zod';
import { TestSessionError } from '../../domain/entities/TestSessionError';
import { InvalidSelectionError } from '../../domain/grade-selection';

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const answerBatch = z.object({
  sessionId: z.string().regex(uuidPattern),
  answers: z
    .array(
      z
        .object({
          questionId: z.string().regex(uuidPattern),
          selectedOptions: z
            .array(z.string().min(1).max(500))
            .max(100)
            .optional(),
          selectedOption: z.string().max(500).optional(),
          code: z.string().max(50000).optional(),
          language: z.string().max(50).optional(),
        })
        .strict()
        .refine(
          answer =>
            !(
              answer.selectedOption !== undefined &&
              answer.selectedOptions !== undefined
            ),
          'Use one selection representation'
        )
        .transform(({ selectedOption, selectedOptions, ...answer }) => ({
          ...answer,
          selectedOptions:
            selectedOptions ??
            (selectedOption === undefined || selectedOption === ''
              ? []
              : [selectedOption]),
        }))
    )
    .max(100),
});

const sessionErrorStatus = {
  NOT_FOUND: 404,
  EXPIRED: 403,
  CLOSED: 409,
  INVALID_ANSWERS: 400,
  UNAVAILABLE: 503,
};

export class TestController {
  constructor(
    private readonly getTestsUseCase: GetTestsUseCase,
    private readonly getTestByIdUseCase: GetTestByIdUseCase,
    private readonly startTestUseCase: StartTestUseCase,
    private readonly getQuestionsUseCase: GetQuestionsUseCase,
    private readonly submitTestUseCase: SubmitTestUseCase,
    private readonly getTestSessionUseCase: GetTestSessionUseCase,
    private readonly saveTestAnswersUseCase: SaveTestAnswersUseCase,
    private readonly getTestResultUseCase: GetTestResultUseCase,
    private readonly getTestHistoryUseCase: GetTestHistoryUseCase
  ) {}

  async getSession(req: Request, res: Response): Promise<void> {
    const userId = this.getUserId(req, res);
    if (!userId) return;

    const testId = req.params.id;
    if (typeof testId !== 'string' || !this.isValidUUID(testId)) {
      res.status(400).json({ success: false, error: 'Invalid test ID format' });
      return;
    }

    try {
      const expected = req.query.sessionId;
      if (
        expected !== undefined &&
        (typeof expected !== 'string' || !this.isValidUUID(expected))
      ) {
        res.status(400).json({
          success: false,
          code: 'INVALID_SESSION',
          error: 'Invalid session ID',
        });
        return;
      }
      const session = await this.getTestSessionUseCase.execute(
        testId,
        userId,
        expected as string | undefined
      );
      res.json({ success: true, data: session });
    } catch (error) {
      this.sendSessionError(res, error);
    }
  }

  async saveAnswers(req: Request, res: Response): Promise<void> {
    const userId = this.getUserId(req, res);
    if (!userId) return;

    const testId = req.params.id;
    const body = answerBatch.safeParse(req.body);
    if (
      typeof testId !== 'string' ||
      !this.isValidUUID(testId) ||
      !body.success ||
      body.data.answers.length === 0
    ) {
      res
        .status(400)
        .json({ success: false, error: 'Invalid test ID or answer batch' });
      return;
    }

    try {
      const { sessionId, answers } = body.data;
      const result = await this.saveTestAnswersUseCase.execute(
        testId,
        sessionId,
        userId,
        answers
      );
      res.json({ success: true, data: result });
    } catch (error) {
      this.sendSessionError(res, error);
    }
  }

  private getUserId(req: Request, res: Response): string | null {
    if (typeof req.userId === 'string' && req.userId.trim()) return req.userId;
    res.status(401).json({ success: false, error: 'Authentication required' });
    return null;
  }

  private sendSessionError(res: Response, error: unknown): void {
    if (error instanceof TestSessionError) {
      res.status(sessionErrorStatus[error.code]).json({
        success: false,
        code:
          error.code === 'NOT_FOUND' &&
          error.message === 'No active session found'
            ? 'NO_ACTIVE_SESSION'
            : error.code,
        error: error.message,
      });
      return;
    }
    if (error instanceof InvalidSelectionError) {
      res.status(400).json({
        success: false,
        code: 'INVALID_ANSWERS',
        error: error.message,
      });
      return;
    }
    (res.req.log ?? logger).error({ err: error }, 'Error in test session');
    res.status(500).json({ success: false, error: 'Internal server error' });
  }

  async getResult(req: Request, res: Response): Promise<void> {
    const { userId } = req;
    const { submissionId } = req.params;
    if (typeof userId !== 'string' || !userId.trim()) {
      res
        .status(401)
        .json({ success: false, error: 'Authentication required' });
      return;
    }
    if (typeof submissionId !== 'string' || !this.isValidUUID(submissionId)) {
      res.status(404).json({ success: false, error: 'Submission not found' });
      return;
    }

    try {
      const result = await this.getTestResultUseCase.execute(
        submissionId,
        userId
      );
      if (!result) {
        res.status(404).json({ success: false, error: 'Submission not found' });
        return;
      }
      res.status(200).json({ success: true, data: result });
    } catch {
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async getHistory(req: Request, res: Response): Promise<void> {
    const { userId } = req;
    if (typeof userId !== 'string' || !userId.trim()) {
      res
        .status(401)
        .json({ success: false, error: 'Authentication required' });
      return;
    }

    const { page: rawPage = '1', limit: rawLimit = '10' } = req.query;
    const page = this.parsePositiveInteger(rawPage);
    const limit = this.parsePositiveInteger(rawLimit);
    if (!page || !limit || limit > 100 || (page - 1) * limit > 2147483647) {
      res.status(400).json({ success: false, error: 'Invalid pagination' });
      return;
    }

    try {
      const history = await this.getTestHistoryUseCase.execute(
        userId,
        page,
        limit
      );
      res.status(200).json({ success: true, ...history });
    } catch {
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  private parsePositiveInteger(value: unknown): number | null {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }

  private isValidUUID(uuid: string): boolean {
    return uuidPattern.test(uuid);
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
      if (status === 500)
        (req.log ?? logger).error({ err: error }, 'Error in getTestById');
      res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : errorMessage,
      });
    }
  }

  async startTest(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const userId = this.getUserId(req, res);
      if (!userId) return;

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
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const status = errorMessage.includes('not found')
        ? 404
        : errorMessage.includes('not active')
          ? 400
          : 500;
      if (status === 500)
        (req.log ?? logger).error({ err: error }, 'Error in startTest');
      res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : errorMessage,
      });
    }
  }

  async getQuestions(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { sessionId } = req.query;
      const userId = this.getUserId(req, res);
      if (!userId) return;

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
    } catch (error) {
      this.sendSessionError(res, error);
    }
  }

  async submitTest(req: Request, res: Response): Promise<void> {
    const userId = this.getUserId(req, res);
    if (!userId) return;

    const testId = req.params.id;
    const body = answerBatch.safeParse(req.body);
    if (
      typeof testId !== 'string' ||
      !this.isValidUUID(testId) ||
      !body.success
    ) {
      res
        .status(400)
        .json({ success: false, error: 'Invalid test ID or answer batch' });
      return;
    }

    try {
      const { sessionId, answers } = body.data;
      const result = await this.submitTestUseCase.execute(
        testId,
        sessionId,
        answers,
        userId
      );
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      this.sendSessionError(res, error);
    }
  }
}
