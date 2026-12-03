import { calculateProgress } from '../../domain/services/topic-progress';
import { topicNotFound, topicProblemNotFound } from '../errors/explore.errors';
import type { TopicProgressDto } from '../dtos/explore-response.dto';
import type { TopicRepository } from '../../domain/repositories/topic.repository';

export interface UpdateTopicProgressInput {
  userId: string;
  topicId: string;
  problemId: string;
  completed: boolean;
}

export class UpdateTopicProgressUseCase {
  constructor(private readonly repository: TopicRepository) {}

  /** Marks or unmarks a problem as completed. Calling it twice is safe. */
  async execute(input: UpdateTopicProgressInput): Promise<TopicProgressDto> {
    const { userId, topicId, problemId, completed } = input;

    const found = await this.repository.findTopicById(topicId);
    if (!found) {
      throw topicNotFound(topicId);
    }

    // Only active problems are listed, so this also rejects inactive ones.
    if (!found.problems.some(problem => problem.id === problemId)) {
      throw topicProblemNotFound(topicId, problemId);
    }

    if (completed) {
      await this.repository.markCompleted(userId, topicId, problemId);
    } else {
      await this.repository.unmarkCompleted(userId, topicId, problemId);
    }

    const completedIds =
      (await this.repository.findCompletedProblemIds(userId, [topicId])).get(
        topicId
      ) ?? new Set<string>();

    const result = calculateProgress(
      found.problems.map(problem => problem.id),
      completedIds
    );

    return { topicId, problemId, completed, ...result };
  }
}
