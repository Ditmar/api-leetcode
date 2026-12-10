import { TopicDifficulty } from '../../domain/value-objects/topic-difficulty.vo';
import type { ExploreMetadataDto } from '../dtos/explore-response.dto';
import type { TopicRepository } from '../../domain/repositories/topic.repository';

export class GetExploreMetadataUseCase {
  constructor(private readonly repository: TopicRepository) {}

  async execute(): Promise<ExploreMetadataDto> {
    const categories = await this.repository.findCategories();

    return {
      categories: [...new Set(categories)].sort((a, b) => a.localeCompare(b)),
      difficulties: TopicDifficulty.allJson(),
    };
  }
}
