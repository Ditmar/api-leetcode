import { Difficulty } from '../../domain/value-objects/difficulty.vo';
import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import type { DifficultyApiValue } from '../../domain/value-objects/difficulty.vo';

export interface ProblemStatsDto {
  total: number;
  byDifficulty: Record<DifficultyApiValue, number>;
  /** Only for a logged-in user. */
  solved?: number;
  attempted?: number;
  unsolved?: number;
}

/** Public totals for everyone; solved/attempted/unsolved for the logged-in user. */
export class GetStatsUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(viewerId?: string): Promise<ProblemStatsDto> {
    const counts = await this.problemRepository.countVisible();
    const byDifficulty = {
      [Difficulty.toApi('EASY')]: counts.byDifficulty.EASY,
      [Difficulty.toApi('MEDIUM')]: counts.byDifficulty.MEDIUM,
      [Difficulty.toApi('HARD')]: counts.byDifficulty.HARD,
    } as Record<DifficultyApiValue, number>;

    if (!viewerId) {
      return { total: counts.total, byDifficulty };
    }

    const { solved, attempted } =
      await this.problemRepository.findProgressByUser(viewerId);

    return {
      total: counts.total,
      byDifficulty,
      solved,
      attempted,
      unsolved: Math.max(0, counts.total - solved - attempted),
    };
  }
}
