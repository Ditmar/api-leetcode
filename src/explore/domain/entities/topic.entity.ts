import type { TopicDifficultyValue } from '../value-objects/topic-difficulty.vo';

export interface Topic {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: TopicDifficultyValue;
  icon: string;
  position: number;
}

/** A problem as it is listed inside a topic. Only active problems are listed. */
export interface TopicProblemItem {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  position: number;
}

/** A topic with the ids of its active problems, used to count progress. */
export interface TopicWithProblemIds {
  topic: Topic;
  problemIds: string[];
}

export interface TopicWithProblems {
  topic: Topic;
  problems: TopicProblemItem[];
}
