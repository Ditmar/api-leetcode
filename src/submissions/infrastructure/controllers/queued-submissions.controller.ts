import type { Request, Response } from 'express';
import {
  QueueSubmission,
  SubmissionRequestError,
} from '../../application/queue-submission';
import {
  isSubmissionId,
  parseSubmissionFilters,
  type SubmissionReadStore,
} from '../../application/submission-queries';

/** Mount after authentication when the durable intake adapter is available. */
export class QueuedSubmissionsController {
  constructor(
    private readonly intake: QueueSubmission,
    private readonly reads: SubmissionReadStore
  ) {}

  async getById(req: Request, res: Response): Promise<void> {
    if (!req.userId) {
      res
        .status(401)
        .json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
      return;
    }
    if (!isSubmissionId(req.params.id)) {
      this.notFound(res);
      return;
    }
    try {
      const data = await this.reads.getOwned(req.params.id, req.userId);
      if (!data) {
        this.notFound(res);
        return;
      }
      res.json({ data });
    } catch {
      res.status(503).json({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Unable to read submission',
      });
    }
  }

  async list(req: Request, res: Response): Promise<void> {
    if (!req.userId) {
      res
        .status(401)
        .json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
      return;
    }
    try {
      const filters = parseSubmissionFilters(req.query);
      const { items, total } = await this.reads.listOwned(req.userId, filters);
      const totalPages = Math.ceil(total / filters.limit);
      res.json({
        data: {
          items,
          total,
          totalPages,
          page: filters.page,
          limit: filters.limit,
        },
        meta: {
          totalCount: total,
          pageCount: totalPages,
          currentPage: filters.page,
          perPage: filters.limit,
        },
      });
    } catch (error) {
      if (error instanceof SubmissionRequestError) {
        res
          .status(error.statusCode)
          .json({ code: error.code, message: error.message });
        return;
      }
      res.status(503).json({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Unable to list submissions',
      });
    }
  }

  async getByUserId(req: Request, res: Response): Promise<void> {
    if (!req.userId) {
      res
        .status(401)
        .json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
      return;
    }
    if (req.params.id !== req.userId) {
      this.notFound(res);
      return;
    }
    await this.list(req, res);
  }

  private notFound(res: Response): void {
    res
      .status(404)
      .json({ code: 'NOT_FOUND', message: 'Submission not found' });
  }

  async create(
    req: Request,
    res: Response,
    mode: 'run' | 'submit'
  ): Promise<void> {
    try {
      const userId = (req as Request & { userId?: string }).userId;
      const data = await this.intake.execute(userId, mode, req.body);
      res.status(202).json({ data });
    } catch (error) {
      if (error instanceof SubmissionRequestError) {
        if (error.statusCode === 429) res.setHeader('Retry-After', '60');
        res
          .status(error.statusCode)
          .json({ code: error.code, message: error.message });
        return;
      }
      res.status(500).json({
        code: 'INTERNAL_ERROR',
        message: 'Unable to queue submission',
      });
    }
  }
}
