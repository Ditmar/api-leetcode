
import { describe, it, expect } from 'vitest';
import { AuthUserName } from '../../../src/auth/domain/auth-user-name';

describe('AuthUserName', () => {
  it('accepts a valid user name', () => {
    const name = new AuthUserName('Alexander');

    expect(name.getValue()).toBe('Alexander');
  });

  it('accepts a user name with exactly 3 characters', () => {
    const name = new AuthUserName('Ana');

    expect(name.getValue()).toBe('Ana');
  });

  it('rejects an empty user name', () => {
    expect(() => new AuthUserName('')).toThrow(
      'User name cannot be empty'
    );
  });

  it('rejects a user name containing only spaces', () => {
    expect(() => new AuthUserName('   ')).toThrow(
      'User name cannot be empty'
    );
  });

  it('rejects a user name with fewer than 3 characters', () => {
    expect(() => new AuthUserName('Al')).toThrow(
      'User name must be at least 3 characters long'
    );
  });
});
