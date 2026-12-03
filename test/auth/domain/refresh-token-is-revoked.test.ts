
import { describe, it, expect } from 'vitest';
import { RefreshTokenIsRevoked } from '../../../src/auth/domain/refresh-token-is-revoked';

describe('RefreshTokenIsRevoked', () => {
  it('defaults to false', () => {
    const revoked = new RefreshTokenIsRevoked();

    expect(revoked.getValue()).toBe(false);
  });

  it('accepts a revoked state', () => {
    const revoked = new RefreshTokenIsRevoked(true);

    expect(revoked.getValue()).toBe(true);
  });

  it('recognizes equal states', () => {
    const first = new RefreshTokenIsRevoked(true);
    const second = new RefreshTokenIsRevoked(true);

    expect(first.equals(second)).toBe(true);
  });

  it('recognizes different states', () => {
    const first = new RefreshTokenIsRevoked(true);
    const second = new RefreshTokenIsRevoked(false);

    expect(first.equals(second)).toBe(false);
  });
});
