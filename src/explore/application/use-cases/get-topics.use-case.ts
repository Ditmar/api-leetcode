import { calculateProgress } from '../../domain/services/topic-progress';
import { toExploreTopicDto } from '../dtos/explore-response.dto';
import type { ExploreTopicDto } from '../dtos/explore-response.dto';
import type {
  TopicFilters,
  TopicRepository,
} from '../../domain/repositories/topic.repository';

export class GetTopicsUseCase {
  constructor(private readonly repository: TopicRepository) {}

  /** `userId` is optional: anonymous users get `progress: 0`. */
  async execute(
    filters: TopicFilters,
    userId?: string
  ): Promise<ExploreTopicDto[]> {
    const topics = await this.repository.findTopics(filters);

    const completed =
      userId && topics.length > 0
        ? await this.repository.findCompletedProblemIds(
            userId,
            topics.map(({ topic }) => topic.id)
          )
        : new Map<string, Set<string>>();

    return topics.map(({ topic, problemIds }) =>
      toExploreTopicDto(
        topic,
        calculateProgress(problemIds, completed.get(topic.id))
      )
    );
  }
}
