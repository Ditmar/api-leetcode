
import { describe, it, expect } from 'vitest';
import { validate as uuidValidate } from 'uuid';
import { RefreshTokenId } from '../../../src/auth/domain/refresh-token-id';

describe('RefreshTokenId', () => {
  const validId = '11111111-1111-4111-8111-111111111111';

  it('accepts a valid UUID', () => {
    const id = new RefreshTokenId(validId);

    expect(id.getValue()).toBe(validId);
  });

  it('generates a valid UUID when no value is provided', () => {
    const id = new RefreshTokenId();

    expect(uuidValidate(id.getValue())).toBe(true);
  });

  it('rejects an invalid UUID', () => {
    expect(() => new RefreshTokenId('invalid-id')).toThrow(
      'Invalid UUID format for RefreshTokenId'
    );
  });

  it('recognizes equal identifiers', () => {
    const first = new RefreshTokenId(validId);
    const second = new RefreshTokenId(validId);

    expect(first.equals(second)).toBe(true);
  });

  it('recognizes different identifiers', () => {
    const first = new RefreshTokenId(validId);
    const second = new RefreshTokenId(
      '22222222-2222-4222-8222-222222222222'
    );

    expect(first.equals(second)).toBe(false);
  });
});
