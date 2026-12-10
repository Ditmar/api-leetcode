import { TopicDifficulty } from '../../domain/value-objects/topic-difficulty.vo';
import type { TopicDifficultyJson } from '../../domain/value-objects/topic-difficulty.vo';
import type {
  Topic,
  TopicProblemItem,
} from '../../domain/entities/topic.entity';
import type { ProgressResult } from '../../domain/services/topic-progress';

export interface ExploreTopicDto {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: TopicDifficultyJson;
  icon: string;
  totalProblems: number;
  progress: number;
}

export interface TopicProblemDto {
  id: string;
  slug: string;
  title: string;
  /** Problem difficulty in lowercase: 'easy' | 'medium' | 'hard'. */
  difficulty: string;
  completed: boolean;
}

export interface TopicDetailDto extends ExploreTopicDto {
  problems: TopicProblemDto[];
}

export interface TopicProgressDto {
  topicId: string;
  problemId: string;
  completed: boolean;
  completedProblems: number;
  totalProblems: number;
  progress: number;
}

export interface ExploreMetadataDto {
  categories: string[];
  difficulties: TopicDifficultyJson[];
}

export const toExploreTopicDto = (
  topic: Topic,
  result: ProgressResult
): ExploreTopicDto => ({
  id: topic.id,
  title: topic.title,
  description: topic.description,
  category: topic.category,
  difficulty: TopicDifficulty.toJson(topic.difficulty),
  icon: topic.icon,
  totalProblems: result.totalProblems,
  progress: result.progress,
});

export const toTopicProblemDto = (
  problem: TopicProblemItem,
  completed: boolean
): TopicProblemDto => ({
  id: problem.id,
  slug: problem.slug,
  title: problem.title,
  difficulty: problem.difficulty.toLowerCase(),
  completed,
});
