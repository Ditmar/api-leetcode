import { Difficulty } from '../../domain/value-objects/difficulty.vo';
import {
  PROBLEM_STATUSES,
  isProblemStatus,
} from '../../domain/value-objects/problem-status.vo';
import { MAX_PAGE_SIZE } from '../../application/dtos/get-problems.dto';
import {
  CreateProblemDto,
  UpdateProblemDto,
} from '../../application/dtos/create-problem.dto';
import {
  sendProblemError,
  sendValidationError,
  validBody,
} from './problem-http';
import type { Request, Response } from 'express';
import type { GetProblemsDto } from '../../application/dtos/get-problems.dto';
import type { CreateProblemUseCase } from '../../application/use-cases/create-problem.use-case';
import type { DeleteProblemUseCase } from '../../application/use-cases/delete-problem.use-case';
import type { GetProblemByIdUseCase } from '../../application/use-cases/get-problem-by-id.use-case';
import type { GetProblemBySlugUseCase } from '../../application/use-cases/get-problem-by-slug.use-case';
import type { GetProblemsUseCase } from '../../application/use-cases/get-problems.use-case';
import type { GetStatsUseCase } from '../../application/use-cases/get-stats.use-case';
import type { GetTagsUseCase } from '../../application/use-cases/get-tags.use-case';
import type { UpdateProblemUseCase } from '../../application/use-cases/update-problem.use-case';

/**
 * HTTP adapter for the problems module (API-029). Responses follow ADR-003:
 * success `{ data, meta? }`, errors `{ code, message, details? }`, lowercase enums.
 */
export class ProblemsController {
  constructor(
    private readonly getProblems: GetProblemsUseCase,
    private readonly getProblemById: GetProblemByIdUseCase,
    private readonly getProblemBySlug: GetProblemBySlugUseCase,
    private readonly getTags: GetTagsUseCase,
    private readonly getStats: GetStatsUseCase,
    private readonly createProblem: CreateProblemUseCase,
    private readonly updateProblem: UpdateProblemUseCase,
    private readonly deleteProblem: DeleteProblemUseCase
  ) {}

  async list(req: Request, res: Response): Promise<void> {
    const query = parseListQuery(req.query, req.userId);
    if ('error' in query) {
      sendValidationError(res, 'Invalid query parameters', query.error);
      return;
    }

    try {
      res.json(await this.getProblems.execute(query));
    } catch (error) {
      sendProblemError(res, error, 'listing problems');
    }
  }

  async getById(req: Request, res: Response): Promise<void> {
    try {
      const data = await this.getProblemById.execute(
        String(req.params.id),
        req.userId
      );
      res.json({ data });
    } catch (error) {
      sendProblemError(res, error, 'reading a problem');
    }
  }

  async getBySlug(req: Request, res: Response): Promise<void> {
    try {
      const data = await this.getProblemBySlug.execute(
        String(req.params.slug),
        req.userId
      );
      res.json({ data });
    } catch (error) {
      sendProblemError(res, error, 'reading a problem');
    }
  }

  async tags(_req: Request, res: Response): Promise<void> {
    try {
      res.json({ data: await this.getTags.execute() });
    } catch (error) {
      sendProblemError(res, error, 'listing tags');
    }
  }

  async stats(req: Request, res: Response): Promise<void> {
    try {
      res.json({ data: await this.getStats.execute(req.userId) });
    } catch (error) {
      sendProblemError(res, error, 'reading problem stats');
    }
  }

  async create(req: Request, res: Response): Promise<void> {
    const dto = await validBody(res, CreateProblemDto, req.body);
    if (!dto) return;

    try {
      res.status(201).json({ data: await this.createProblem.execute(dto) });
    } catch (error) {
      sendProblemError(res, error, 'creating a problem');
    }
  }

  async update(req: Request, res: Response): Promise<void> {
    const dto = await validBody(res, UpdateProblemDto, req.body);
    if (!dto) return;

    try {
      const data = await this.updateProblem.execute(String(req.params.id), dto);
      res.json({ data });
    } catch (error) {
      sendProblemError(res, error, 'updating a problem');
    }
  }

  async remove(req: Request, res: Response): Promise<void> {
    try {
      await this.deleteProblem.execute(String(req.params.id));
      res.status(204).send();
    } catch (error) {
      sendProblemError(res, error, 'deleting a problem');
    }
  }
}

type ListQuery = GetProblemsDto | { error: Record<string, string> };

/** `?search&difficulty&tag&status&page&pageSize` → use case input, or field errors. */
function parseListQuery(query: Request['query'], viewerId?: string): ListQuery {
  const error: Record<string, string> = {};
  const text = (name: string) =>
    typeof query[name] === 'string' ? (query[name] as string) : undefined;
  const positiveInt = (name: string, max?: number) => {
    const raw = text(name);
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || (max && value > max)) {
      error[name] = max
        ? `${name} must be an integer between 1 and ${max}`
        : `${name} must be a positive integer`;
      return undefined;
    }
    return value;
  };

  const difficultyRaw = text('difficulty');
  const difficulty = difficultyRaw
    ? Difficulty.parse(difficultyRaw)
    : undefined;
  if (difficultyRaw && !difficulty) {
    error.difficulty = 'difficulty must be easy, medium or hard';
  }

  const statusRaw = text('status');
  if (statusRaw && !isProblemStatus(statusRaw)) {
    error.status = `status must be ${PROBLEM_STATUSES.join(', ')}`;
  }

  const result: GetProblemsDto = {
    search: text('search'),
    tag: text('tag'),
    difficulty: difficulty ?? undefined,
    status: isProblemStatus(statusRaw) ? statusRaw : undefined,
    page: positiveInt('page'),
    pageSize: positiveInt('pageSize', MAX_PAGE_SIZE),
    viewerId,
  };

  return Object.keys(error).length > 0 ? { error } : result;
}
