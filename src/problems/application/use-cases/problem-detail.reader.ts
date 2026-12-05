import { ProblemNotFoundError } from '../../domain/errors/problem-errors';
import type { Problem } from '../../domain/entities/problem.entity';
import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import {
  toProblemDetailDto,
  type ProblemDetailDto,
} from '../dtos/problem-response.dto';

/**
 * Shared by "detail by id" and "detail by slug": drafts and deleted problems are
 * not found for students, and the viewer's status is added.
 */
export async function toVisibleDetail(
  repository: ProblemRepository,
  problem: Problem | null,
  reference: string,
  viewerId?: string
): Promise<ProblemDetailDto> {
  if (!problem || !problem.isVisibleToStudents) {
    throw new ProblemNotFoundError(reference);
  }

  const status = viewerId
    ? (await repository.findStatusesByUser(viewerId, [problem.id])).get(
        problem.id
      )
    : undefined;

  return toProblemDetailDto(problem, status);
}
