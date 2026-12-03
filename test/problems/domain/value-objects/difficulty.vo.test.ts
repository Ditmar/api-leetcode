
import { describe, it, expect } from 'vitest';

import { Difficulty } from '../../../../src/problems/domain/value-objects/difficulty.vo';

describe('Difficulty', () => {
  it.each(['EASY', 'MEDIUM', 'HARD'] as const)(
    'accepts a valid difficulty: %s',
    value => {
      const difficulty = new Difficulty(value);

      expect(difficulty.getValue()).toBe(value);
    }
  );

  it.each(['EASY', 'MEDIUM', 'HARD'])(
    'validates a supported difficulty: %s',
    value => {
      expect(Difficulty.isValid(value)).toBe(true);
    }
  );

  it.each(['', 'easy', 'INVALID', 'EXTREME'])(
    'rejects an unsupported difficulty: %s',
    value => {
      expect(Difficulty.isValid(value)).toBe(false);
    }
  );

  it('throws when constructing an invalid difficulty', () => {
    expect(
      () => new Difficulty('INVALID' as 'EASY')
    ).toThrow(
      'Invalid difficulty: INVALID. Must be EASY, MEDIUM or HARD'
    );
  });
});
