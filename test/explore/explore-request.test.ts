import { describe, it, expect } from 'vitest';
import {
  parseCompleted,
  parseTopicFilters,
  parseUuid,
} from '../../src/explore/infrastructure/controllers/explore-request';

const validation = { status: 400, code: 'VALIDATION_ERROR' };

const errorOf = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('parseTopicFilters', () => {
  it('reads category and difficulty in any case', () => {
    expect(
      parseTopicFilters({
        category: ' Data Structures ',
        difficulty: 'Beginner',
      })
    ).toEqual({ category: 'Data Structures', difficulty: 'BEGINNER' });
  });

  it('treats empty values as no filter', () => {
    expect(parseTopicFilters({ category: '', difficulty: '' })).toEqual({});
  });

  it('rejects an unknown difficulty', () => {
    expect(
      errorOf(() => parseTopicFilters({ difficulty: 'easy' }))
    ).toMatchObject(validation);
  });

  it('rejects repeated query parameters', () => {
    expect(
      errorOf(() => parseTopicFilters({ category: ['a', 'b'] }))
    ).toMatchObject(validation);
  });

  it('rejects a very long category', () => {
    expect(
      errorOf(() => parseTopicFilters({ category: 'x'.repeat(101) }))
    ).toMatchObject(validation);
  });
});

describe('parseUuid', () => {
  it('accepts a UUID and lowercases it', () => {
    expect(parseUuid('AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA', 'id')).toBe(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    );
  });

  it('rejects numbers and other text', () => {
    expect(errorOf(() => parseUuid('1', 'id'))).toMatchObject(validation);
    expect(errorOf(() => parseUuid(undefined, 'id'))).toMatchObject(validation);
  });
});

describe('parseCompleted', () => {
  it('accepts true and false', () => {
    expect(parseCompleted({ completed: true })).toBe(true);
    expect(parseCompleted({ completed: false })).toBe(false);
  });

  it('rejects missing or non-boolean values', () => {
    for (const body of [
      undefined,
      {},
      { completed: 'true' },
      { completed: 1 },
    ]) {
      expect(errorOf(() => parseCompleted(body))).toMatchObject(validation);
    }
  });
});
