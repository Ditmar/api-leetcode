
import { describe, it, expect } from 'vitest';
import { AuthUserCreateAt } from '../../../src/auth/domain/auth-user-create-at';

describe('AuthUserCreateAt', () => {
  it('accepts a valid creation date', () => {
    const date = new Date('2026-01-01T12:00:00.000Z');
    const createdAt = new AuthUserCreateAt(date);

    expect(createdAt.getValue()).toEqual(date);
  });

  it('rejects an invalid creation date', () => {
    expect(
      () => new AuthUserCreateAt(new Date('invalid'))
    ).toThrow('Invalid date');
  });
});
