import logger from '@logger';
import { ExploreError } from '../../application/errors/explore.errors';
import {
  parseCompleted,
  parseTopicFilters,
  parseUuid,
} from './explore-request';
import type { Request, Response } from 'express';
import type { GetTopicsUseCase } from '../../application/use-cases/get-topics.use-case';
import type { GetTopicByIdUseCase } from '../../application/use-cases/get-topic-by-id.use-case';
import type { GetExploreMetadataUseCase } from '../../application/use-cases/get-explore-metadata.use-case';
import type { UpdateTopicProgressUseCase } from '../../application/use-cases/update-topic-progress.use-case';

/**
 * Responses follow ADR-003: `{ data }` on success and
 * `{ code, message, details? }` on error.
 */
export class ExploreController {
  constructor(
    private readonly getTopics: GetTopicsUseCase,
    private readonly getTopicById: GetTopicByIdUseCase,
    private readonly getMetadata: GetExploreMetadataUseCase,
    private readonly updateProgress: UpdateTopicProgressUseCase
  ) {}

  async listTopics(req: Request, res: Response): Promise<void> {
    try {
      const filters = parseTopicFilters(req.query);
      const data = await this.getTopics.execute(filters, req.userId);
      res.json({ data });
    } catch (error) {
      this.sendError(res, error, 'Failed to list explore topics');
    }
  }

  async getTopic(req: Request, res: Response): Promise<void> {
    try {
      const id = parseUuid(req.params.id, 'id');
      const data = await this.getTopicById.execute(id, req.userId);
      res.json({ data });
    } catch (error) {
      this.sendError(res, error, 'Failed to get explore topic');
    }
  }

  async metadata(_req: Request, res: Response): Promise<void> {
    try {
      const data = await this.getMetadata.execute();
      res.json({ data });
    } catch (error) {
      this.sendError(res, error, 'Failed to get explore metadata');
    }
  }

  async setProgress(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      if (!userId) {
        res
          .status(401)
          .json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
        return;
      }

      const data = await this.updateProgress.execute({
        userId,
        topicId: parseUuid(req.params.topicId, 'topicId'),
        problemId: parseUuid(req.params.problemId, 'problemId'),
        completed: parseCompleted(req.body),
      });
      res.json({ data });
    } catch (error) {
      this.sendError(res, error, 'Failed to update topic progress');
    }
  }

  private sendError(res: Response, error: unknown, logMessage: string): void {
    if (error instanceof ExploreError) {
      res.status(error.status).json({
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      });
      return;
    }

    // Unexpected errors: log them, never send internal messages to the client.
    logger.error({ err: error }, logMessage);
    res.status(500).json({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
  }
}
