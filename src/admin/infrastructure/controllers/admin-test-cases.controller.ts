import type { Request, Response } from 'express';
import type { ManageTestCases } from '../../application/manage-test-cases';
import type { TestCaseDraft } from '../../domain/admin-content';
import { problemIdParam, testCaseBody, testCaseParams } from '../admin.schemas';
import { parseOr400, sendAdminError } from '../admin-http';

/**
 * Test cases of one problem: `/api/admin/problems/{problemId}/test-cases` (API-034).
 * Responses include hidden cases and expected outputs (admin only).
 */
export class AdminTestCasesController {
  constructor(private readonly testCases: ManageTestCases) {}

  async list(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, problemIdParam, req.params);
    if (!params) return;

    try {
      res.json({ data: await this.testCases.list(params.problemId) });
    } catch (error) {
      sendAdminError(res, error, 'listing test cases');
    }
  }

  async get(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, testCaseParams, req.params);
    if (!params) return;

    try {
      const data = await this.testCases.get(
        params.problemId,
        params.testCaseId
      );
      res.json({ data });
    } catch (error) {
      sendAdminError(res, error, 'reading a test case');
    }
  }

  async create(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, problemIdParam, req.params);
    if (!params) return;
    const body = parseOr400(res, testCaseBody, req.body);
    if (!body) return;

    try {
      const data = await this.testCases.create(
        params.problemId,
        body as TestCaseDraft
      );
      res.status(201).json({ data });
    } catch (error) {
      sendAdminError(res, error, 'creating a test case');
    }
  }

  async replace(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, testCaseParams, req.params);
    if (!params) return;
    const body = parseOr400(res, testCaseBody, req.body);
    if (!body) return;

    try {
      const data = await this.testCases.replace(
        params.problemId,
        params.testCaseId,
        body as TestCaseDraft
      );
      res.json({ data });
    } catch (error) {
      sendAdminError(res, error, 'replacing a test case');
    }
  }

  async remove(req: Request, res: Response): Promise<void> {
    const params = parseOr400(res, testCaseParams, req.params);
    if (!params) return;

    try {
      await this.testCases.delete(params.problemId, params.testCaseId);
      res.status(204).send();
    } catch (error) {
      sendAdminError(res, error, 'deleting a test case');
    }
  }
}
