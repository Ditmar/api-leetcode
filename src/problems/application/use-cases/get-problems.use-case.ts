import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type GetProblemsDto,
} from '../dtos/get-problems.dto';
import {
  toProblemSummaryDto,
  type PaginatedProblemsDto,
} from '../dtos/problem-response.dto';

export class GetProblemsUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(dto: GetProblemsDto): Promise<PaginatedProblemsDto> {
    const page = isPositiveInt(dto.page) ? dto.page : 1;
    const pageSize = isPositiveInt(dto.pageSize)
      ? Math.min(dto.pageSize, MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;
    const emptyMeta = { page, pageSize, total: 0, totalPages: 0 };

    // Anonymous users have no submissions: nothing is solved or attempted,
    // and "unsolved" is every problem.
    if (
      !dto.viewerId &&
      (dto.status === 'solved' || dto.status === 'attempted')
    ) {
      return { data: [], meta: emptyMeta };
    }

    const { problems, total } = await this.problemRepository.findMany({
      search: dto.search?.trim() || undefined,
      difficulty: dto.difficulty,
      tag: dto.tag?.trim() || undefined,
      status: dto.viewerId ? dto.status : undefined,
      viewerId: dto.viewerId,
      page,
      pageSize,
    });

    const statuses = dto.viewerId
      ? await this.problemRepository.findStatusesByUser(
          dto.viewerId,
          problems.map(p => p.id)
        )
      : new Map();

    return {
      data: problems.map(p => toProblemSummaryDto(p, statuses.get(p.id))),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }
}

function isPositiveInt(value: number | undefined): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}
