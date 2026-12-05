import type { Problem } from '../entities/problem.entity';
import type { DifficultyValue } from '../value-objects/difficulty.vo';
import type { ProblemStatus } from '../value-objects/problem-status.vo';

export interface ProblemFilters {
  search?: string;
  difficulty?: DifficultyValue;
  tag?: string;
  /** Only with `viewerId`: anonymous users have no status (see the use case). */
  status?: ProblemStatus;
  viewerId?: string;
  page: number;
  pageSize: number;
}

export interface ProblemCounts {
  total: number;
  byDifficulty: Record<DifficultyValue, number>;
}

export interface UserProblemProgress {
  solved: number;
  attempted: number;
}

/** Fields an admin can change with PATCH. Test cases and starter code are set on create. */
export interface ProblemChanges {
  title?: string;
  description?: string;
  difficulty?: DifficultyValue;
  tags?: string[];
  constraints?: string[];
  isPublished?: boolean;
  functionName?: string | null;
  outputTolerance?: number | null;
  ignoreOrder?: boolean;
}

export abstract class ProblemRepository {
  /** Visible problems only (active and published), ordered by `number`. */
  abstract findMany(
    filters: ProblemFilters
  ): Promise<{ problems: Problem[]; total: number }>;

  /** Any problem, also drafts and soft-deleted ones (the use case decides). */
  abstract findById(id: string): Promise<Problem | null>;
  abstract findBySlug(slug: string): Promise<Problem | null>;

  /** Tags used by at least one visible problem, sorted by name. */
  abstract findAllTags(): Promise<string[]>;

  abstract countVisible(): Promise<ProblemCounts>;
  abstract findProgressByUser(userId: string): Promise<UserProblemProgress>;
  abstract findStatusesByUser(
    userId: string,
    problemIds: string[]
  ): Promise<Map<string, ProblemStatus>>;

  /** Throws `ProblemSlugTakenError` when the slug exists. */
  abstract save(problem: Problem): Promise<Problem>;
  abstract update(id: string, changes: ProblemChanges): Promise<Problem>;
  abstract softDelete(id: string): Promise<void>;
}
