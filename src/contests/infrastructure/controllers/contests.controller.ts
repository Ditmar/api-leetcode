import { Request, Response } from 'express';
import {
  parsePagination,
  paginationError,
} from '../../../share/infrastructure/middleware/pagination.schema';
import { GetContestsUseCase } from '../../application/use-cases/get-contests.use-case';
import { GetContestByIdUseCase } from '../../application/use-cases/get-contest-by-id.use-case';
import { CreateContestUseCase } from '../../application/use-cases/create-contest.use-case';
import { RegisterForContestUseCase } from '../../application/use-cases/register-for-contest.use-case';
import { GetContestStatsUseCase } from '../../application/use-cases/get-contest-stats.use-case';
import { UnregisterFromContestUseCase } from '../../application/use-cases/unregister-from-contest.use-case';
import { ContestResponseDTO } from '../../application/dtos/contest-response.dto';
import { Contest, ContestProblem } from '../../domain/entities/contest.entity';

interface AuthenticatedRequest extends Request {
  user?: { id: string };
  userId?: string;
}

export class ContestsController {
  constructor(
    private getContestsUseCase: GetContestsUseCase,
    private getContestByIdUseCase: GetContestByIdUseCase,
    private createContestUseCase: CreateContestUseCase,
    private registerForContestUseCase: RegisterForContestUseCase,
    private getContestStatsUseCase: GetContestStatsUseCase,
    private unregisterFromContestUseCase: UnregisterFromContestUseCase
  ) {}

  async getContests(req: Request, res: Response): Promise<void> {
    try {
      const {
        status,
        page,
        pageSize,
        limit,
        skip = 0,
        take = '10',
      } = req.query;
      let offset = Number(skip);
      let size = Number(take);
      if (page !== undefined || pageSize !== undefined || limit !== undefined) {
        const pagination = parsePagination({
          page,
          pageSize,
          limit: limit ?? take,
        });
        if (!pagination.success) {
          res.status(400).json({ success: false, error: paginationError });
          return;
        }
        offset = pagination.data.offset;
        size = pagination.data.pageSize;
      }
      const validStatus = ['upcoming', 'active', 'past'] as const;
      const statusValue =
        typeof status === 'string' &&
        (validStatus as readonly string[]).includes(status)
          ? (status as (typeof validStatus)[number])
          : undefined;

      const contests = await this.getContestsUseCase.execute({
        status: statusValue,
        skip: offset,
        take: size,
      });

      const dto = contests.map(c => this.mapToResponseDTO(c));
      res.status(200).json({
        success: true,
        data: dto,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  async getContestStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await this.getContestStatsUseCase.execute();
      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  async getContestById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const contest = await this.getContestByIdUseCase.execute(id as string);

      if (!contest) {
        res.status(404).json({
          success: false,
          error: 'Contest not found',
        });
        return;
      }

      const dto = this.mapToResponseDTO(contest);
      res.status(200).json({
        success: true,
        data: dto,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'ContestValidationError') {
        res.status(400).json({
          success: false,
          error: error.message,
        });
        return;
      }

      if (error instanceof Error && error.name === 'ContestNotFoundError') {
        res.status(404).json({
          success: false,
          error: error.message,
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  async createContest(req: Request, res: Response): Promise<void> {
    try {
      const {
        title,
        description,
        difficulty,
        startTime,
        endTime,
        durationMins,
        prize,
        problemIds,
      } = req.body;

      const contest = await this.createContestUseCase.execute({
        title,
        description,
        difficulty,
        startTime,
        endTime,
        durationMins,
        prize,
        problemIds,
      });

      const dto = this.mapToResponseDTO(contest);
      res.status(201).json({
        success: true,
        data: dto,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'ContestValidationError') {
        res.status(400).json({
          success: false,
          error: error.message,
        });
        return;
      }

      if (error instanceof Error && error.name === 'ContestNotFoundError') {
        res.status(404).json({
          success: false,
          error: error.message,
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  async registerForContest(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { user, userId } = req as AuthenticatedRequest;
      const currentUserId = user?.id || userId;

      if (!currentUserId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      const result = await this.registerForContestUseCase.execute(
        id as string,
        currentUserId
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      this.handleRegistrationError(error, res);
    }
  }

  async unregisterFromContest(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { user, userId } = req as AuthenticatedRequest;
      const currentUserId = user?.id || userId;

      if (!currentUserId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      const result = await this.unregisterFromContestUseCase.execute(
        id as string,
        currentUserId
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      this.handleRegistrationError(error, res);
    }
  }

  // API-037: 404 if the contest or registration does not exist,
  // 409 if the contest is no longer upcoming.
  private handleRegistrationError(error: unknown, res: Response): void {
    if (
      error instanceof Error &&
      (error.name === 'ContestNotFoundError' ||
        error.name === 'NotRegisteredError')
    ) {
      res.status(404).json({
        success: false,
        error: error.message,
      });
      return;
    }

    if (
      error instanceof Error &&
      error.name === 'ContestRegistrationClosedError'
    ) {
      res.status(409).json({
        success: false,
        error: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Internal server error',
    });
  }

  private visibleProblems(contest: Contest): ContestProblem[] {
    return contest.canShowProblems() ? contest.getProblems() : [];
  }

  private mapToResponseDTO(contest: Contest): ContestResponseDTO {
    return {
      id: contest.getId(),
      title: contest.getTitle(),
      description: contest.getDescription(),
      difficulty: contest.getDifficulty(),
      status: contest.getStatus().getValue(),
      startTime: contest.getStartTime().toISOString(),
      endTime: contest.getEndTime().toISOString(),
      durationMins: contest.getDurationMins(),
      prize: contest.getPrize(),
      isActive: contest.isActiveContest(),
      createdAt: contest.getCreatedAt().toISOString(),
      updatedAt: contest.getUpdatedAt().toISOString(),
      // API-037: problems stay hidden until the contest starts.
      problems: this.visibleProblems(contest).map((p: ContestProblem) => ({
        id: p.id,
        problemId: p.problemId,
        order: p.order,
        points: p.points,
        problem: p.problem && {
          id: p.problem.id,
          title: p.problem.title,
          description: p.problem.description,
          difficulty: p.problem.difficulty,
        },
      })),
    };
  }
}
