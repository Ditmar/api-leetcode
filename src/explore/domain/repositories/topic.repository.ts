import type {
  TopicWithProblemIds,
  TopicWithProblems,
} from '../entities/topic.entity';
import type { TopicDifficultyValue } from '../value-objects/topic-difficulty.vo';

export interface TopicFilters {
  category?: string;
  difficulty?: TopicDifficultyValue;
}

export abstract class TopicRepository {
  /** Active topics, ordered by position and title. */
  abstract findTopics(filters: TopicFilters): Promise<TopicWithProblemIds[]>;

  /** One active topic with its active problems, or null. */
  abstract findTopicById(id: string): Promise<TopicWithProblems | null>;

  /** Categories of the active topics, without duplicates. */
  abstract findCategories(): Promise<string[]>;

  /** Ids of the problems the user completed, grouped by topic id. */
  abstract findCompletedProblemIds(
    userId: string,
    topicIds: string[]
  ): Promise<Map<string, Set<string>>>;

  abstract markCompleted(
    userId: string,
    topicId: string,
    problemId: string
  ): Promise<void>;

  abstract unmarkCompleted(
    userId: string,
    topicId: string,
    problemId: string
  ): Promise<void>;
}
