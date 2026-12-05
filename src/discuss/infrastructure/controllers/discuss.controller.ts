import type { Request, Response } from 'express';

import { ZodError } from 'zod';

import { withSafeMarkdown } from '../security/markdown-sanitizer';

import logger from '@logger';

import { DiscussUseCases } from '../../application/use-cases/discuss.use-cases';

import {
  idSchema,
  createPostSchema,
  updatePostSchema,
  createCommentSchema,
  voteSchema,
  paginationSchema,
  postFiltersSchema,
} from '../../application/dtos/discuss.dto';

import {
  PostNotFoundError,
  DiscussForbiddenError,
  DiscussValidationError,
  DiscussProblemNotFoundError,
} from '../../domain/errors/discuss.errors';

export class DiscussController {
  constructor(private readonly useCases: DiscussUseCases) {}

  listPosts = async (req: Request, res: Response): Promise<void> => {
    try {
      const filters = postFiltersSchema.parse(req.query);
      const result = await this.useCases.listPosts(filters);

      res.status(200).json({
        success: true,
        data: result.posts.map(withSafeMarkdown),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total: result.total,
          totalPages: Math.ceil(result.total / filters.limit),
        },
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  getPost = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = idSchema.parse(req.params.id);
      const post = await this.useCases.getPost(id);

      res.status(200).json({
        success: true,
        data: withSafeMarkdown(post),
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  createPost = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = this.getUserId(req, res);
      if (!userId) return;

      const input = createPostSchema.parse(req.body);
      const post = await this.useCases.createPost(userId, input);

      res.status(201).json({
        success: true,
        data: withSafeMarkdown(post),
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  updatePost = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = this.getUserId(req, res);
      if (!userId) return;

      const id = idSchema.parse(req.params.id);
      const input = updatePostSchema.parse(req.body);

      const post = await this.useCases.updatePost(id, userId, input);

      res.status(200).json({
        success: true,
        data: withSafeMarkdown(post),
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  deletePost = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = this.getUserId(req, res);
      if (!userId) return;

      const id = idSchema.parse(req.params.id);

      await this.useCases.deleteOwnPost(id, userId);

      res.status(204).send();
    } catch (error) {
      this.handleError(error, res);
    }
  };

  listComments = async (req: Request, res: Response): Promise<void> => {
    try {
      const postId = idSchema.parse(req.params.id);
      const { page, limit } = paginationSchema.parse(req.query);

      const comments = await this.useCases.listComments(postId, page, limit);

      res.status(200).json({
        success: true,
        data: comments.map(withSafeMarkdown),
        pagination: { page, limit },
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  createComment = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = this.getUserId(req, res);
      if (!userId) return;

      const postId = idSchema.parse(req.params.id);
      const { body } = createCommentSchema.parse(req.body);

      const comment = await this.useCases.createComment(postId, userId, body);

      res.status(201).json({
        success: true,
        data: withSafeMarkdown(comment),
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  vote = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = this.getUserId(req, res);
      if (!userId) return;

      const postId = idSchema.parse(req.params.id);
      const { value } = voteSchema.parse(req.body);

      const vote = await this.useCases.vote(postId, userId, value);

      res.status(200).json({
        success: true,
        data: vote,
      });
    } catch (error) {
      this.handleError(error, res);
    }
  };

  removeVote = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = this.getUserId(req, res);
      if (!userId) return;

      const postId = idSchema.parse(req.params.id);

      await this.useCases.removeVote(postId, userId);

      res.status(204).send();
    } catch (error) {
      this.handleError(error, res);
    }
  };

  private getUserId(req: Request, res: Response): string | null {
    const result = idSchema.safeParse(req.userId);

    if (!result.success) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });

      return null;
    }

    return result.data;
  }

  private handleError(error: unknown, res: Response): void {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: 'Invalid request data',
        details: error.issues,
      });
      return;
    }

    if (error instanceof DiscussValidationError) {
      res.status(400).json({
        success: false,
        error: error.message,
      });
      return;
    }

    if (error instanceof DiscussForbiddenError) {
      res.status(403).json({
        success: false,
        error: error.message,
      });
      return;
    }

    if (
      error instanceof PostNotFoundError ||
      error instanceof DiscussProblemNotFoundError
    ) {
      res.status(404).json({
        success: false,
        error: error.message,
      });
      return;
    }

    logger.error('Unexpected discuss module error', undefined, String(error));

    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}
