import { ProblemNotFoundError } from '../../domain/errors/problem-errors';
import { normalizeTags } from './normalize-tags';
import type {
  ProblemChanges,
  ProblemRepository,
} from '../../domain/repositories/problem.repository';
import type { UpdateProblemDto } from '../dtos/create-problem.dto';
import {
  toProblemAdminDto,
  type ProblemAdminDto,
} from '../dtos/problem-response.dto';

export class UpdateProblemUseCase {
  constructor(private readonly problemRepository: ProblemRepository) {}

  async execute(id: string, dto: UpdateProblemDto): Promise<ProblemAdminDto> {
    const existing = await this.problemRepository.findById(id);
    if (!existing || !existing.isActive) {
      throw new ProblemNotFoundError(`with id ${id}`);
    }

    const changes: ProblemChanges = {
      title: dto.title?.trim(),
      description: dto.description,
      difficulty: dto.difficulty,
      tags: dto.tags ? normalizeTags(dto.tags) : undefined,
      constraints: dto.constraints,
      isPublished: dto.isPublished,
      functionName: dto.functionName,
      outputTolerance: dto.outputTolerance,
      ignoreOrder: dto.ignoreOrder,
    };

    return toProblemAdminDto(await this.problemRepository.update(id, changes));
  }
}
