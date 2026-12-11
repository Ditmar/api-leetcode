import { describe, it, expect, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { config } from '@config';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthLogin } from '../../../src/auth/application/auth-login/auth-login';
import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { RefreshTokenNotFoundError } from '../../../src/auth/domain/errors/refresh-token-errors';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('AuthRefreshToken', () => {
  let login: AuthLogin;
  let refresh: AuthRefreshToken;

  beforeEach(async () => {
    const authRepository = new AuthMockRepository();
    const refreshRepository = new InMemoryRefreshTokenRepository();
    login = new AuthLogin(authRepository, refreshRepository);
    refresh = new AuthRefreshToken(authRepository, refreshRepository);

    await new AuthSignup(authRepository).execute(
      'Ana',
      'ana@mail.com',
      'secret123'
    );
  });

  it('devuelve un access token nuevo con expiresAt, role y username', async () => {
    const session = await login.execute('ana@mail.com', 'secret123');

    const result = await refresh.execute(session.refreshToken);

    const payload = jwt.verify(result.accessToken, config.JWT.secret) as {
      exp: number;
    };
    expect(result.expiresAt).toBe(payload.exp * 1000);
    expect(result.user.id).toBe(session.user.id);
    expect(result.user.username).toBe('Ana');
    expect(result.user.role).toBe('user');
  });

  it('rechaza un refresh token que no existe', async () => {
    await expect(refresh.execute('no-existe')).rejects.toBeInstanceOf(
      RefreshTokenNotFoundError
    );
  });
});
