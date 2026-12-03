
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { RefreshToken } from '../../../src/auth/domain/refresh-token';

describe('RefreshToken', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const tokenValue = 'sample-refresh-token';
  const userId = 'user-1';

  const now = new Date('2026-01-01T12:00:00.000Z');
  const future = new Date('2026-01-02T12:00:00.000Z');
  const past = new Date('2026-01-01T11:00:00.000Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function createToken(
    expiresAt: Date = future,
    revoked: boolean = false
  ): RefreshToken {
    return new RefreshToken(
      id,
      tokenValue,
      userId,
      expiresAt,
      now,
      revoked
    );
  }

  it('creates a valid refresh token', () => {
    const token = createToken();

    expect(token.id.getValue()).toBe(id);
    expect(token.token.getValue()).toBe(tokenValue);
    expect(token.userId.getValue()).toBe(userId);
    expect(token.isValid()).toBe(true);
  });

  it('identifies an expired refresh token as invalid', () => {
    const token = createToken(past);

    expect(token.isValid()).toBe(false);
  });

  it('identifies a revoked refresh token as invalid', () => {
    const token = createToken(future, true);

    expect(token.isValid()).toBe(false);
  });

  it('revokes an active refresh token', () => {
    const token = createToken();

    expect(token.isValid()).toBe(true);

    token.revoke();

    expect(token.isRevoked.getValue()).toBe(true);
    expect(token.isValid()).toBe(false);
  });

  it('defaults to a non-revoked state', () => {
    const token = new RefreshToken(
      id,
      tokenValue,
      userId,
      future
    );

    expect(token.isRevoked.getValue()).toBe(false);
    expect(token.createdAt.getValue()).toEqual(now);
  });

  it('serializes the refresh token to JSON', () => {
    const token = createToken();

    expect(token.toJSON()).toEqual({
      id,
      token: tokenValue,
      userId,
      expiresAt: future.toISOString(),
      createdAt: now.toISOString(),
      isRevoked: false,
    });
  });
});
