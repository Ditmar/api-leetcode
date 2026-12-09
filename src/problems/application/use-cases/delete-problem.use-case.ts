import { ProblemNotFoundError } from '../../domain/errors/problem-errors';
import type { ProblemRepository } from '../../domain/repositories/problem.repository';

/** Soft delete: the problem and its submissions stay in the database. */
export class DeleteProblemUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.problemRepository.findById(id);
    if (!existing || !existing.isActive) {
      throw new ProblemNotFoundError(`with id ${id}`);
    }
    await this.problemRepository.softDelete(id);
  }
}
