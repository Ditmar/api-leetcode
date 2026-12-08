import { beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { config } from '@config';
import { AuthLogin } from '../../../src/auth/application/auth-login/auth-login';
import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import {
  RefreshTokenNotFoundError,
  RefreshTokenRevokedError,
} from '../../../src/auth/domain/errors/refresh-token-errors';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('AuthRefreshToken', () => {
  let login: AuthLogin;
  let refresh: AuthRefreshToken;
  let tokens: InMemoryRefreshTokenRepository;
  let original: string;

  beforeEach(async () => {
    const users = new AuthMockRepository();
    tokens = new InMemoryRefreshTokenRepository();
    await new AuthSignup(users).execute('Ana', 'ana@mail.com', 'secret1');
    login = new AuthLogin(users, tokens);
    refresh = new AuthRefreshToken(users, tokens);
    original = (await login.execute('ana@mail.com', 'secret1')).refreshToken;
  });

  it('rotates the refresh token and invalidates the old one', async () => {
    const rotated = await refresh.execute(original);
    expect(rotated.accessToken).toBeTruthy();
    expect(rotated.refreshToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe(original);
    await expect(refresh.execute(rotated.refreshToken)).resolves.toMatchObject({
      accessToken: expect.any(String),
    });
    await expect(refresh.execute(original)).rejects.toBeInstanceOf(
      RefreshTokenRevokedError
    );
  });

  it('revokes every active token when a revoked token is reused', async () => {
    const secondLogin = await login.execute('ana@mail.com', 'secret1');
    const rotated = await refresh.execute(original);
    await expect(refresh.execute(original)).rejects.toBeInstanceOf(
      RefreshTokenRevokedError
    );
    await expect(refresh.execute(rotated.refreshToken)).rejects.toBeInstanceOf(
      RefreshTokenRevokedError
    );
    await expect(refresh.execute(secondLogin.refreshToken)).rejects.toBeInstanceOf(
      RefreshTokenRevokedError
    );
  });

  it('returns the SPA session fields on refresh', async () => {
    const session = await login.execute('ana@mail.com', 'secret1');
    const result = await refresh.execute(session.refreshToken);
    const payload = jwt.verify(result.accessToken, config.JWT.secret) as { exp: number };
    expect(result.expiresAt).toBe(payload.exp * 1000);
    expect(result.user.id).toBe(session.user.id);
    expect(result.user.username).toBe('Ana');
    expect(result.user.role).toBe('user');
  });

  it('rejects an unknown refresh token', async () => {
    await expect(refresh.execute('no-existe')).rejects.toBeInstanceOf(
      RefreshTokenNotFoundError
    );
  });
});
