import type { Request, Response } from 'express';
import type { ManageQuestions } from '../../application/manage-questions';
import type { QuestionDraft } from '../../domain/admin-content';
import { questionBody, questionParams, testIdParam } from '../admin.schemas';
import { parseOr400, sendAdminError } from '../admin-http';

/**
 * Questions of one test: `/api/admin/tests/{testId}/questions` (API-034).
 * Responses include the correct answer and every test case (admin only).
 */
export class AdminQuestionsController {
  constructor(private readonly questions: ManageQuestions) {}

  async list(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, testIdParam, req.params);
    if (!params) return;

    try {
      res.json({ data: await this.questions.list(params.testId) });
    } catch (error) {
      sendAdminError(res, error, 'listing questions');
    }
  }

  async get(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, questionParams, req.params);
    if (!params) return;

    try {
      const data = await this.questions.get(params.testId, params.questionId);
      res.json({ data });
    } catch (error) {
      sendAdminError(res, error, 'reading a question');
    }
  }

  async create(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, testIdParam, req.params);
    if (!params) return;
    const body = parseOr400(res, questionBody, req.body);
    if (!body) return;

    try {
      const data = await this.questions.create(
        params.testId,
        body as QuestionDraft
      );
      res.status(201).json({ data });
    } catch (error) {
      sendAdminError(res, error, 'creating a question');
    }
  }

  async replace(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, questionParams, req.params);
    if (!params) return;
    const body = parseOr400(res, questionBody, req.body);
    if (!body) return;

    try {
      const data = await this.questions.replace(
        params.testId,
        params.questionId,
        body as QuestionDraft
      );
      res.json({ data });
    } catch (error) {
      sendAdminError(res, error, 'replacing a question');
    }
  }

  async remove(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, questionParams, req.params);
    if (!params) return;

    try {
      await this.questions.delete(params.testId, params.questionId);
      res.status(204).send();
    } catch (error) {
      sendAdminError(res, error, 'deleting a question');
    }
  }
}
