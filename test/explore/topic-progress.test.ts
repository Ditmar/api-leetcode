import { describe, it, expect } from 'vitest';
import { calculateProgress } from '../../src/explore/domain/services/topic-progress';
import { TopicDifficulty } from '../../src/explore/domain/value-objects/topic-difficulty.vo';

describe('calculateProgress', () => {
  it('returns 0 for a topic without problems', () => {
    expect(calculateProgress([])).toEqual({
      completedProblems: 0,
      totalProblems: 0,
      progress: 0,
    });
  });

  it('rounds the percentage to an integer', () => {
    expect(calculateProgress(['a', 'b', 'c'], new Set(['a']))).toEqual({
      completedProblems: 1,
      totalProblems: 3,
      progress: 33,
    });
  });

  it('ignores completed ids that are no longer in the topic', () => {
    const result = calculateProgress(['a', 'b'], new Set(['a', 'removed']));
    expect(result.completedProblems).toBe(1);
    expect(result.progress).toBe(50);
  });

  it('returns 100 when every problem is completed', () => {
    expect(calculateProgress(['a', 'b'], new Set(['a', 'b'])).progress).toBe(
      100
    );
  });
});

describe('TopicDifficulty', () => {
  it('parses any case and trims spaces', () => {
    expect(TopicDifficulty.parse('beginner')).toBe('BEGINNER');
    expect(TopicDifficulty.parse(' Intermediate ')).toBe('INTERMEDIATE');
    expect(TopicDifficulty.parse('ADVANCED')).toBe('ADVANCED');
  });

  it('returns null for unknown values', () => {
    expect(TopicDifficulty.parse('easy')).toBeNull();
    expect(TopicDifficulty.parse('')).toBeNull();
  });

  it('sends lowercase values in JSON (ADR-003)', () => {
    expect(TopicDifficulty.toJson('BEGINNER')).toBe('beginner');
    expect(TopicDifficulty.allJson()).toEqual([
      'beginner',
      'intermediate',
      'advanced',
    ]);
  });
});
