import type { PrismaClient } from '@prisma/client';
import { TopicRepository } from '../../domain/repositories/topic.repository';
import { TopicDifficulty } from '../../domain/value-objects/topic-difficulty.vo';
import type { TopicFilters } from '../../domain/repositories/topic.repository';
import type {
  Topic,
  TopicWithProblemIds,
  TopicWithProblems,
} from '../../domain/entities/topic.entity';

interface TopicRow {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  icon: string;
  position: number;
}

const ORDER_TOPICS = [{ position: 'asc' as const }, { title: 'asc' as const }];
const ORDER_PROBLEMS = [
  { position: 'asc' as const },
  { problemId: 'asc' as const },
];
const ACTIVE_PROBLEM = { problem: { isActive: true } };

export class PrismaTopicRepository extends TopicRepository {
  constructor(private readonly prisma: PrismaClient) {
    super();
  }

  private toTopic(row: TopicRow): Topic {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      // Unknown values are stored by mistake; read them as BEGINNER.
      difficulty: TopicDifficulty.isValid(row.difficulty)
        ? row.difficulty
        : 'BEGINNER',
      icon: row.icon,
      position: row.position,
    };
  }

  async findTopics(filters: TopicFilters): Promise<TopicWithProblemIds[]> {
    const rows = await this.prisma.topic.findMany({
      where: {
        isActive: true,
        ...(filters.category ? { category: filters.category } : {}),
        ...(filters.difficulty ? { difficulty: filters.difficulty } : {}),
      },
      orderBy: ORDER_TOPICS,
      include: {
        problems: {
          where: ACTIVE_PROBLEM,
          select: { problemId: true },
        },
      },
    });

    return rows.map(row => ({
      topic: this.toTopic(row),
      problemIds: row.problems.map(item => item.problemId),
    }));
  }

  async findTopicById(id: string): Promise<TopicWithProblems | null> {
    const row = await this.prisma.topic.findFirst({
      where: { id, isActive: true },
      include: {
        problems: {
          where: ACTIVE_PROBLEM,
          orderBy: ORDER_PROBLEMS,
          include: {
            problem: {
              select: { id: true, slug: true, title: true, difficulty: true },
            },
          },
        },
      },
    });

    if (!row) {
      return null;
    }

    return {
      topic: this.toTopic(row),
      problems: row.problems.map(item => ({
        id: item.problem.id,
        slug: item.problem.slug,
        title: item.problem.title,
        difficulty: item.problem.difficulty,
        position: item.position,
      })),
    };
  }

  async findCategories(): Promise<string[]> {
    const rows = await this.prisma.topic.findMany({
      where: { isActive: true },
      distinct: ['category'],
      select: { category: true },
    });

    return rows.map(row => row.category);
  }

  async findCompletedProblemIds(
    userId: string,
    topicIds: string[]
  ): Promise<Map<string, Set<string>>> {
    const result = new Map<string, Set<string>>();
    if (topicIds.length === 0) {
      return result;
    }

    const rows = await this.prisma.topicProblemProgress.findMany({
      where: { userId, topicId: { in: topicIds } },
      select: { topicId: true, problemId: true },
    });

    for (const row of rows) {
      const ids = result.get(row.topicId) ?? new Set<string>();
      ids.add(row.problemId);
      result.set(row.topicId, ids);
    }

    return result;
  }

  async markCompleted(
    userId: string,
    topicId: string,
    problemId: string
  ): Promise<void> {
    await this.prisma.topicProblemProgress.upsert({
      where: { userId_topicId_problemId: { userId, topicId, problemId } },
      create: { userId, topicId, problemId },
      update: {},
    });
  }

  async unmarkCompleted(
    userId: string,
    topicId: string,
    problemId: string
  ): Promise<void> {
    await this.prisma.topicProblemProgress.deleteMany({
      where: { userId, topicId, problemId },
    });
  }
}
