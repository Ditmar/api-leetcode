import { RefreshToken } from '../refresh-token';
import { RefreshTokenToken } from '../refresh-token-token';
import { AuthUserId } from '../auth-user-id';

export type RotationResult = 'rotated' | 'not_found' | 'expired' | 'revoked';

export interface RefreshTokenRepository {
  create(refreshToken: RefreshToken): Promise<RefreshToken>;
  // Atomically consume a token and save its successor. Reuse revokes all user tokens.
  rotate(
    token: RefreshTokenToken,
    replacement: RefreshToken
  ): Promise<RotationResult>;
  findByToken(token: RefreshTokenToken): Promise<RefreshToken | null>;
  findByUserId(userId: AuthUserId): Promise<RefreshToken[]>;
  revoke(token: RefreshTokenToken): Promise<void>;
  revokeAllByUserId(userId: AuthUserId): Promise<void>;
  deleteExpired(): Promise<void>;
}
