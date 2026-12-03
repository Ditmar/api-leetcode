
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import { RefreshTokenCreatedAt } from '../../../src/auth/domain/refresh-token-created-at';

describe('RefreshTokenCreatedAt', () => {
  const fixedDate = new Date('2026-01-01T12:00:00.000Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedDate);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts a provided creation date', () => {
    const date = new Date('2026-01-02T12:00:00.000Z');
    const createdAt = new RefreshTokenCreatedAt(date);

    expect(createdAt.getValue()).toEqual(date);
  });

  it('uses the current date when no value is provided', () => {
    const createdAt = new RefreshTokenCreatedAt();

    expect(createdAt.getValue()).toEqual(fixedDate);
  });

  it('recognizes equal creation dates', () => {
    const first = new RefreshTokenCreatedAt(fixedDate);
    const second = new RefreshTokenCreatedAt(
      new Date(fixedDate.getTime())
    );

    expect(first.equals(second)).toBe(true);
  });

  it('recognizes different creation dates', () => {
    const first = new RefreshTokenCreatedAt(fixedDate);
    const second = new RefreshTokenCreatedAt(
      new Date('2026-01-03T12:00:00.000Z')
    );

    expect(first.equals(second)).toBe(false);
  });
});
