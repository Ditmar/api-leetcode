
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { RefreshTokenExpiresAt } from '../../../src/auth/domain/refresh-token-expires-at';

describe('RefreshTokenExpiresAt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date('2026-01-01T12:00:00.000Z')
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts a valid expiration date', () => {
    const date = new Date('2026-01-02T12:00:00.000Z');
    const expiresAt = new RefreshTokenExpiresAt(date);

    expect(expiresAt.getValue()).toEqual(date);
  });

  it('rejects an invalid expiration date', () => {
    expect(
      () => new RefreshTokenExpiresAt(new Date('invalid'))
    ).toThrow('Invalid expiration date');
  });

  it('returns true when the token has expired', () => {
    const expiresAt = new RefreshTokenExpiresAt(
      new Date('2026-01-01T11:00:00.000Z')
    );

    expect(expiresAt.isExpired()).toBe(true);
  });

  it('returns false when the token has not expired', () => {
    const expiresAt = new RefreshTokenExpiresAt(
      new Date('2026-01-01T13:00:00.000Z')
    );

    expect(expiresAt.isExpired()).toBe(false);
  });

  it('compares equal expiration dates', () => {
    const first = new RefreshTokenExpiresAt(
      new Date('2026-01-02T12:00:00.000Z')
    );

    const second = new RefreshTokenExpiresAt(
      new Date('2026-01-02T12:00:00.000Z')
    );

    expect(first.equals(second)).toBe(true);
  });

  it('compares different expiration dates', () => {
    const first = new RefreshTokenExpiresAt(
      new Date('2026-01-02T12:00:00.000Z')
    );

    const second = new RefreshTokenExpiresAt(
      new Date('2026-01-03T12:00:00.000Z')
    );

    expect(first.equals(second)).toBe(false);
  });
});
