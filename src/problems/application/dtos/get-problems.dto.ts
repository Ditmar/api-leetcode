import type { DifficultyValue } from '../../domain/value-objects/difficulty.vo';
import type { ProblemStatus } from '../../domain/value-objects/problem-status.vo';

export interface GetProblemsDto {
  search?: string;
  difficulty?: DifficultyValue;
  tag?: string;
  status?: ProblemStatus;
  page?: number;
  pageSize?: number;
  /** Logged-in user, if any. Adds `status` to each problem. */
  viewerId?: string;
}

export interface GetProblemsMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
