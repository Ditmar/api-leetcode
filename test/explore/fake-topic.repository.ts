import { TopicRepository } from '../../src/explore/domain/repositories/topic.repository';
import type { TopicFilters } from '../../src/explore/domain/repositories/topic.repository';
import type {
  Topic,
  TopicProblemItem,
  TopicWithProblemIds,
  TopicWithProblems,
} from '../../src/explore/domain/entities/topic.entity';

export const TOPIC_ARRAYS = '11111111-1111-4111-8111-111111111111';
export const TOPIC_GRAPHS = '22222222-2222-4222-8222-222222222222';
export const PROBLEM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const PROBLEM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const PROBLEM_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const USER_ID = 'user-1';

interface StoredTopic {
  topic: Topic;
  problems: TopicProblemItem[];
}

const problem = (
  id: string,
  title: string,
  difficulty: string,
  position: number
): TopicProblemItem => ({
  id,
  slug: title.toLowerCase().replace(/ /g, '-'),
  title,
  difficulty,
  position,
});

/** In-memory repository: only active topics and active problems are stored. */
export class FakeTopicRepository extends TopicRepository {
  topics: StoredTopic[] = [
    {
      topic: {
        id: TOPIC_ARRAYS,
        title: 'Arrays 101',
        description: 'Start here',
        category: 'Data Structures',
        difficulty: 'BEGINNER',
        icon: 'array',
        position: 1,
      },
      problems: [
        problem(PROBLEM_A, 'Two Sum', 'EASY', 1),
        problem(PROBLEM_B, 'Three Sum', 'MEDIUM', 2),
        problem(PROBLEM_C, 'Trapping Rain Water', 'HARD', 3),
      ],
    },
    {
      topic: {
        id: TOPIC_GRAPHS,
        title: 'Graphs',
        description: 'BFS and DFS',
        category: 'Algorithms',
        difficulty: 'ADVANCED',
        icon: 'graph',
        position: 2,
      },
      problems: [],
    },
  ];

  /** userId -> topicId -> completed problem ids */
  progress = new Map<string, Map<string, Set<string>>>();

  async findTopics(filters: TopicFilters): Promise<TopicWithProblemIds[]> {
    return this.topics
      .filter(
        ({ topic }) =>
          (!filters.category || topic.category === filters.category) &&
          (!filters.difficulty || topic.difficulty === filters.difficulty)
      )
      .map(({ topic, problems }) => ({
        topic,
        problemIds: problems.map(p => p.id),
      }));
  }

  async findTopicById(id: string): Promise<TopicWithProblems | null> {
    const found = this.topics.find(({ topic }) => topic.id === id);
    return found ? { topic: found.topic, problems: found.problems } : null;
  }

  async findCategories(): Promise<string[]> {
    return this.topics.map(({ topic }) => topic.category);
  }

  async findCompletedProblemIds(
    userId: string,
    topicIds: string[]
  ): Promise<Map<string, Set<string>>> {
    const byTopic = this.progress.get(userId) ?? new Map();
    const result = new Map<string, Set<string>>();
    for (const topicId of topicIds) {
      const ids = byTopic.get(topicId);
      if (ids) {
        result.set(topicId, new Set(ids));
      }
    }
    return result;
  }

  async markCompleted(
    userId: string,
    topicId: string,
    problemId: string
  ): Promise<void> {
    const byTopic = this.progress.get(userId) ?? new Map();
    const ids = byTopic.get(topicId) ?? new Set<string>();
    ids.add(problemId);
    byTopic.set(topicId, ids);
    this.progress.set(userId, byTopic);
  }

  async unmarkCompleted(
    userId: string,
    topicId: string,
    problemId: string
  ): Promise<void> {
    this.progress.get(userId)?.get(topicId)?.delete(problemId);
  }
}
