export const TOPIC_DIFFICULTIES = [
  'BEGINNER',
  'INTERMEDIATE',
  'ADVANCED',
] as const;

/** How a topic difficulty is stored in the database. */
export type TopicDifficultyValue = (typeof TOPIC_DIFFICULTIES)[number];

/** How a topic difficulty is sent in JSON (ADR-003: lowercase enums). */
export type TopicDifficultyJson = Lowercase<TopicDifficultyValue>;

export class TopicDifficulty {
  static isValid(value: string): value is TopicDifficultyValue {
    return (TOPIC_DIFFICULTIES as readonly string[]).includes(value);
  }

  /**
   * Reads a value from a query string. Case does not matter, so
   * "beginner", "Beginner" and "BEGINNER" are all accepted.
   */
  static parse(value: string): TopicDifficultyValue | null {
    const normalized = value.trim().toUpperCase();
    return TopicDifficulty.isValid(normalized) ? normalized : null;
  }

  static toJson(value: string): TopicDifficultyJson {
    return value.toLowerCase() as TopicDifficultyJson;
  }

  static allJson(): TopicDifficultyJson[] {
    return TOPIC_DIFFICULTIES.map(value => TopicDifficulty.toJson(value));
  }
}
