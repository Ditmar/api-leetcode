import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import type { ProblemDetailDto } from '../dtos/problem-response.dto';
import { toVisibleDetail } from './problem-detail.reader';

export class GetProblemByIdUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(id: string, viewerId?: string): Promise<ProblemDetailDto> {
    const problem = await this.problemRepository.findById(id);
    return toVisibleDetail(
      this.problemRepository,
      problem,
      `with id ${id}`,
      viewerId
    );
  }
}
