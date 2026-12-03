
import { describe, it, expect } from 'vitest';
import { AuthUserHashedPassword } from '../../../src/auth/domain/auth-user-hashed-password';

describe('AuthUserHashedPassword', () => {
  it('accepts a value with 60 characters', () => {
    const value = 'a'.repeat(60);
    const password = new AuthUserHashedPassword(value);

    expect(password.getValue()).toBe(value);
  });

  it('accepts the minimum length of 50 characters', () => {
    const value = 'a'.repeat(50);
    const password = new AuthUserHashedPassword(value);

    expect(password.getValue()).toBe(value);
  });

  it('rejects an empty hashed password', () => {
    expect(
      () => new AuthUserHashedPassword('')
    ).toThrow('Hashed password cannot be empty');
  });

  it('rejects a hashed password containing only spaces', () => {
    expect(
      () => new AuthUserHashedPassword('   ')
    ).toThrow('Hashed password cannot be empty');
  });

  it('rejects a value shorter than 50 characters', () => {
    expect(
      () => new AuthUserHashedPassword('a'.repeat(49))
    ).toThrow('Invalid hashed password format');
  });
});
