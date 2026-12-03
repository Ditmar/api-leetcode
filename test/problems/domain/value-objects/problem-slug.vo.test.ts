
import { describe, it, expect } from 'vitest';

import { ProblemSlug } from '../../../../src/problems/domain/value-objects/problem-slug.vo';

describe('ProblemSlug', () => {
  it.each([
    'two-sum',
    'palindrome',
    'problem-123',
    '123',
    'a-b-c',
  ])('accepts a valid slug: %s', value => {
    const slug = new ProblemSlug(value);

    expect(slug.getValue()).toBe(value);
  });

  it.each(['', '   '])(
    'rejects an empty slug: "%s"',
    value => {
      expect(
        () => new ProblemSlug(value)
      ).toThrow('Slug cannot be empty');
    }
  );

  it.each([
    'Two-Sum',
    'two sum',
    'two_sum',
    '-two-sum',
    'two-sum-',
    'two--sum',
    'two@sum',
  ])('rejects an invalid slug: %s', value => {
    expect(
      () => new ProblemSlug(value)
    ).toThrow('Invalid slug format');
  });
});
