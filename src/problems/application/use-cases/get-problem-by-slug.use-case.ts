import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import type { ProblemDetailDto } from '../dtos/problem-response.dto';
import { toVisibleDetail } from './problem-detail.reader';

export class GetProblemBySlugUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(slug: string, viewerId?: string): Promise<ProblemDetailDto> {
    const problem = await this.problemRepository.findBySlug(slug);
    return toVisibleDetail(
      this.problemRepository,
      problem,
      `with slug "${slug}"`,
      viewerId
    );
  }
}
