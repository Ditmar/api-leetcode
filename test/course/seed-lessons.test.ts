import { describe, it, expect, vi } from 'vitest';
import {
  SEED_COURSE_ID,
  assertSeedAllowed,
  seedLessons,
  seedLessonsData,
} from '../../prisma/seed-lessons';

const buildFakeClient = () => ({
  course: { upsert: vi.fn().mockResolvedValue({}) },
  lesson: { upsert: vi.fn().mockResolvedValue({}) },
});

describe('lessons seed', () => {
  it('upserts the course and every lesson with fixed IDs, so it can run twice', async () => {
    const client = buildFakeClient();

    await seedLessons(client as never);
    await seedLessons(client as never);

    expect(client.course.upsert).toHaveBeenCalledTimes(2);
    expect(client.course.upsert.mock.calls[0]?.[0].where).toEqual({
      id: SEED_COURSE_ID,
    });
    expect(client.lesson.upsert).toHaveBeenCalledTimes(
      seedLessonsData.length * 2
    );
    const firstRunIds = client.lesson.upsert.mock.calls
      .slice(0, seedLessonsData.length)
      .map(call => call[0].where.id);
    const secondRunIds = client.lesson.upsert.mock.calls
      .slice(seedLessonsData.length)
      .map(call => call[0].where.id);
    expect(secondRunIds).toEqual(firstRunIds);
  });

  it('gives each lesson a different order, starting at 1', () => {
    const orders = seedLessonsData.map(lesson => lesson.order);

    expect(orders).toEqual([1, 2, 3, 4]);
  });

  it('refuses to run in production unless ALLOW_SEED is true', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrow();
    expect(() =>
      assertSeedAllowed({ NODE_ENV: 'production', ALLOW_SEED: 'true' })
    ).not.toThrow();
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' })).not.toThrow();
  });
});
