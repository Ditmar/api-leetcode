import { ValidationError } from '../../../share/domain/errors';

export type DifficultyValue = 'EASY' | 'MEDIUM' | 'HARD';
/** JSON API value (ADR-003: enums are lowercase in JSON). */
export type DifficultyApiValue = 'easy' | 'medium' | 'hard';

export class Difficulty {
  private static readonly VALID_VALUES = ['EASY', 'MEDIUM', 'HARD'] as const;

  constructor(private readonly value: DifficultyValue) {
    if (!Difficulty.VALID_VALUES.includes(value)) {
      throw new ValidationError(
        `Invalid difficulty: ${value}. Must be EASY, MEDIUM or HARD`
      );
    }
  }

  getValue(): DifficultyValue {
    return this.value;
  }

  static isValid(value: string): value is DifficultyValue {
    return Difficulty.VALID_VALUES.includes(value as DifficultyValue);
  }

  /** Accepts `easy`, `Easy` or `EASY` (query strings and request bodies). */
  static parse(value: unknown): DifficultyValue | null {
    if (typeof value !== 'string') return null;
    const upper = value.trim().toUpperCase();
    return Difficulty.isValid(upper) ? upper : null;
  }

  static toApi(value: DifficultyValue): DifficultyApiValue {
    return value.toLowerCase() as DifficultyApiValue;
  }
}
