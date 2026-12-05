import { describe, expect, it } from 'vitest';

import {
  createPostSchema,
  updatePostSchema,
  createCommentSchema,
  voteSchema,
  postFiltersSchema,
} from '../../src/discuss/application/dtos/discuss.dto';

describe('Discuss input validation', () => {
  it('accepts a valid post', () => {
    const result = createPostSchema.safeParse({
      title: 'My solution',
      body: 'Explanation of my solution',
    });

    expect(result.success).toBe(true);
  });

  it('rejects an empty title', () => {
    const result = createPostSchema.safeParse({
      title: '   ',
      body: 'Valid content',
    });

    expect(result.success).toBe(false);
  });

  it('rejects titles exceeding 200 characters', () => {
    const result = createPostSchema.safeParse({
      title: 'a'.repeat(201),
      body: 'Valid content',
    });

    expect(result.success).toBe(false);
  });

  it('rejects posts exceeding 10000 characters', () => {
    const result = createPostSchema.safeParse({
      title: 'Valid title',
      body: 'a'.repeat(10001),
    });

    expect(result.success).toBe(false);
  });

  it('rejects comments exceeding 2000 characters', () => {
    const result = createCommentSchema.safeParse({
      body: 'a'.repeat(2001),
    });

    expect(result.success).toBe(false);
  });

  it('rejects empty comments', () => {
    expect(createCommentSchema.safeParse({ body: '   ' }).success).toBe(false);
  });

  it('rejects an authorId supplied by the client', () => {
    const result = createPostSchema.safeParse({
      title: 'Valid title',
      body: 'Valid content',
      authorId: 'another-user',
    });

    expect(result.success).toBe(false);
  });

  it('rejects unauthorized moderation fields', () => {
    const result = updatePostSchema.safeParse({
      title: 'Updated title',
      isHidden: true,
    });

    expect(result.success).toBe(false);
  });

  it('rejects empty updates', () => {
    expect(updatePostSchema.safeParse({}).success).toBe(false);
  });

  it('accepts valid vote values', () => {
    expect(voteSchema.safeParse({ value: 1 }).success).toBe(true);
    expect(voteSchema.safeParse({ value: -1 }).success).toBe(true);
  });

  it('rejects invalid vote values', () => {
    expect(voteSchema.safeParse({ value: 0 }).success).toBe(false);
    expect(voteSchema.safeParse({ value: 100 }).success).toBe(false);
  });

  it('rejects excessive pagination limits', () => {
    expect(postFiltersSchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it('rejects invalid sorting options', () => {
    expect(postFiltersSchema.safeParse({ sort: 'invalid' }).success).toBe(
      false
    );
  });

  it('rejects invalid problem identifiers', () => {
    const result = createPostSchema.safeParse({
      title: 'Valid title',
      body: 'Valid content',
      problemId: 'invalid-id',
    });

    expect(result.success).toBe(false);
  });
});
