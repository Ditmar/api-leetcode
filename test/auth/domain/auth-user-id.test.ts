
import { describe, it, expect } from 'vitest';
import { AuthUserId } from '../../../src/auth/domain/auth-user-id';

describe('AuthUserId', () => {
  it('accepts a valid user identifier', () => {
    const id = new AuthUserId('user-1');

    expect(id.getValue()).toBe('user-1');
  });

  it('rejects an empty identifier', () => {
    expect(() => new AuthUserId('')).toThrow(
      'User ID cannot be empty'
    );
  });

  it('rejects an identifier containing only spaces', () => {
    expect(() => new AuthUserId('   ')).toThrow(
      'User ID cannot be empty'
    );
  });
});
