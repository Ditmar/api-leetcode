import type { Request, Response } from 'express';
import {
  QueueSubmission,
  SubmissionRequestError,
} from '../../application/queue-submission';

/** Mount after authentication when the durable intake adapter is available. */
export class QueuedSubmissionsController {
  constructor(private readonly intake: QueueSubmission) {}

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
