import { createHash } from 'node:crypto';

/** Only the SHA-256 digest belongs in the domain and persistence layer. */
export class RefreshTokenToken {
  private readonly value: string;

  constructor(value: string) {
    if (!value || value.trim().length === 0) {
      throw new Error('Refresh token cannot be empty');
    }
    this.value = /^[a-f0-9]{64}$/.test(value)
      ? value
      : createHash('sha256').update(value).digest('hex');
  }

  public static fromRaw(value: string): RefreshTokenToken {
    return new RefreshTokenToken(value);
  }

  public getValue(): string {
    return this.value;
  }

  public equals(other: RefreshTokenToken): boolean {
    return this.value === other.value;
  }
}
