import { describe, it, expect } from 'vitest';
import { AuthUserEmail } from '../../../src/auth/domain/auth-user-email';

describe('AuthUserEmail', () => {
  it('accepts a valid email', () => {
    const email = new AuthUserEmail('ana@mail.com');

    expect(email.getValue()).toBe('ana@mail.com');
  });

  it('normalizes uppercase emails', () => {
    const email = new AuthUserEmail('ANA@MAIL.COM');

    expect(email.getValue()).toBe('ana@mail.com');
  });

  it('removes surrounding whitespace', () => {
    const email = new AuthUserEmail('  ana@mail.com  ');

    expect(email.getValue()).toBe('ana@mail.com');
  });

  it('normalizes uppercase emails with whitespace', () => {
    const email = new AuthUserEmail('  ANA@MAIL.COM  ');

    expect(email.getValue()).toBe('ana@mail.com');
  });

  it('rejects an empty email', () => {
    expect(() => new AuthUserEmail('')).toThrow('Email cannot be empty');
  });

  it('rejects an email containing only spaces', () => {
    expect(() => new AuthUserEmail('   ')).toThrow('Email cannot be empty');
  });

  it('rejects an email without an at sign', () => {
    expect(() => new AuthUserEmail('anamail.com')).toThrow(
      'Invalid email format'
    );
  });

  it('rejects an email without a domain', () => {
    expect(() => new AuthUserEmail('ana@')).toThrow('Invalid email format');
  });
});
