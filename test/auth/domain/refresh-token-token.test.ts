
import { describe, it, expect } from 'vitest';
import { RefreshTokenToken } from '../../../src/auth/domain/refresh-token-token';

describe('RefreshTokenToken', () => {
  it('accepts a valid token', () => {
    const token = new RefreshTokenToken('sample-token');

    expect(token.getValue()).toBe('sample-token');
  });

  it('rejects an empty token', () => {
    expect(() => new RefreshTokenToken('')).toThrow(
      'Refresh token cannot be empty'
    );
  });

  it('rejects a token containing only spaces', () => {
    expect(() => new RefreshTokenToken('   ')).toThrow(
      'Refresh token cannot be empty'
    );
  });

  it('recognizes equal tokens', () => {
    const first = new RefreshTokenToken('token-1');
    const second = new RefreshTokenToken('token-1');

    expect(first.equals(second)).toBe(true);
  });

  it('recognizes different tokens', () => {
    const first = new RefreshTokenToken('token-1');
    const second = new RefreshTokenToken('token-2');

    expect(first.equals(second)).toBe(false);
  });
});
