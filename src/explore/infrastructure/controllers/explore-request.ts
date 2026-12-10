import { TopicDifficulty } from '../../domain/value-objects/topic-difficulty.vo';
import { validationError } from '../../application/errors/explore.errors';
import type { TopicFilters } from '../../domain/repositories/topic.repository';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CATEGORY_LENGTH = 100;

const single = (value: unknown, name: string): string | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw validationError(`Query parameter "${name}" must be one value`, {
      [name]: 'Must be a single string',
    });
  }
  return value;
};

/** Reads `?category=&difficulty=`. Empty values mean "no filter". */
export function parseTopicFilters(
  query: Record<string, unknown>
): TopicFilters {
  const filters: TopicFilters = {};

  const category = single(query.category, 'category')?.trim();
  if (category) {
    if (category.length > MAX_CATEGORY_LENGTH) {
      throw validationError('Category is too long', {
        category: `Max ${MAX_CATEGORY_LENGTH} characters`,
      });
    }
    filters.category = category;
  }

  const difficulty = single(query.difficulty, 'difficulty')?.trim();
  if (difficulty) {
    const parsed = TopicDifficulty.parse(difficulty);
    if (!parsed) {
      throw validationError('Invalid difficulty', {
        difficulty: `Must be one of: ${TopicDifficulty.allJson().join(', ')}`,
      });
    }
    filters.difficulty = parsed;
  }

  return filters;
}

export function parseUuid(value: unknown, name: string): string {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw validationError(`"${name}" must be a UUID`, {
      [name]: 'Must be a UUID',
    });
  }
  return value.toLowerCase();
}

/** Reads the `{ completed: boolean }` body of the progress update. */
export function parseCompleted(body: unknown): boolean {
  const completed =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>).completed
      : undefined;

  if (typeof completed !== 'boolean') {
    throw validationError('Invalid request data', {
      completed: 'Must be true or false',
    });
  }
  return completed;
}
