import { calculateProgress } from '../../domain/services/topic-progress';
import {
  toExploreTopicDto,
  toTopicProblemDto,
} from '../dtos/explore-response.dto';
import { topicNotFound } from '../errors/explore.errors';
import type { TopicDetailDto } from '../dtos/explore-response.dto';
import type { TopicRepository } from '../../domain/repositories/topic.repository';

export class GetTopicByIdUseCase {
  constructor(private readonly repository: TopicRepository) {}

  /** `userId` is optional: anonymous users see every problem as not completed. */
  async execute(id: string, userId?: string): Promise<TopicDetailDto> {
    const found = await this.repository.findTopicById(id);
    if (!found) {
      throw topicNotFound(id);
    }

    const completedIds = userId
      ? ((await this.repository.findCompletedProblemIds(userId, [id])).get(
          id
        ) ?? new Set<string>())
      : new Set<string>();

    const problemIds = found.problems.map(problem => problem.id);

    return {
      ...toExploreTopicDto(
        found.topic,
        calculateProgress(problemIds, completedIds)
      ),
      problems: found.problems.map(problem =>
        toTopicProblemDto(problem, completedIds.has(problem.id))
      ),
    };
  }
}
