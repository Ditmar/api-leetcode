import { describe, it, expect } from 'vitest';
import { AuthUserPassword } from '../../../src/auth/domain/auth-user-password';

describe('AuthUserPassword', () => {
  it('accepts a password with 8 characters', () => {
    const password = new AuthUserPassword('abc12345');

    expect(password.getValue()).toBe('abc12345');
  });

  it('accepts a valid long password', () => {
    const password = new AuthUserPassword('una-clave-larga-123');

    expect(password.getValue()).toBe('una-clave-larga-123');
  });

  it('rejects an empty password', () => {
    expect(() => new AuthUserPassword('')).toThrow('Password cannot be empty');
  });

  it('rejects a password containing only spaces', () => {
    expect(() => new AuthUserPassword('        ')).toThrow(
      'Password cannot be empty'
    );
  });

  it.each(['12345', 'abc123', 'abc1234'])(
    'rejects a password shorter than 8 characters: %s',
    value => {
      expect(() => new AuthUserPassword(value)).toThrow(
        'Password must be at least 8 characters long'
      );
    }
  );

  it('accepts a password of exactly 72 bytes', () => {
    const value = 'a'.repeat(72);

    expect(new AuthUserPassword(value).getValue()).toBe(value);
  });

  it('rejects a password exceeding 72 bytes', () => {
    expect(() => new AuthUserPassword('a'.repeat(73))).toThrow(
      'Password must not exceed 72 bytes'
    );
  });

  it('accepts a multibyte password of exactly 72 bytes', () => {
    const value = 'é'.repeat(36);

    expect(new AuthUserPassword(value).getValue()).toBe(value);
  });

  it('rejects a multibyte password exceeding 72 bytes', () => {
    expect(() => new AuthUserPassword('é'.repeat(37))).toThrow(
      'Password must not exceed 72 bytes'
    );
  });
});
