import { randomBytes, randomUUID } from 'node:crypto';
import { config } from '@config';
import { RefreshToken } from '../domain/refresh-token';
import { RefreshTokenToken } from '../domain/refresh-token-token';

export const issueRefreshToken = (userId: string) => {
  const raw = randomBytes(32).toString('base64url');
  const token = new RefreshToken(
    randomUUID(),
    RefreshTokenToken.fromRaw(raw).getValue(),
    userId,
    new Date(Date.now() + config.JWT.refreshTokenExpiresIn)
  );
  return { raw, token };
};
