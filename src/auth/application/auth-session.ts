import jwt from 'jsonwebtoken';

export const DEFAULT_USER_ROLE = 'user';
export function getAccessTokenExpiresAt(accessToken: string): number {
  const payload = jwt.decode(accessToken);

  if (
    !payload ||
    typeof payload === 'string' ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Access token has no exp claim');
  }

  return payload.exp * 1000;
}
