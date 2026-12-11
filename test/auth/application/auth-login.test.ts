import { describe, it, expect, beforeEach, vi } from 'vitest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '@config';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthLogin } from '../../../src/auth/application/auth-login/auth-login';
import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { InvalidCredentialsError } from '../../../src/auth/domain/errors/auth-errors';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('AuthLogin', () => {
  let refreshRepository: InMemoryRefreshTokenRepository;
  let login: AuthLogin;
  let refresh: AuthRefreshToken;

  beforeEach(async () => {
    const authRepository = new AuthMockRepository();
    refreshRepository = new InMemoryRefreshTokenRepository();
    login = new AuthLogin(authRepository, refreshRepository);
    refresh = new AuthRefreshToken(authRepository, refreshRepository);

    await new AuthSignup(authRepository).execute(
      'Ana',
      'ana@mail.com',
      'secret123'
    );
  });

  it('devuelve access token, refresh token y datos del usuario', async () => {
    const result = await login.execute('ana@mail.com', 'secret123');

    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.email).toBe('ana@mail.com');
    expect(result.user.username).toBe('Ana');
  });

  it('firma el access token con el id y email del usuario', async () => {
    const result = await login.execute('ana@mail.com', 'secret123');

    const payload = jwt.verify(result.accessToken, config.JWT.secret) as {
      id: string;
      email: string;
    };
    expect(payload.id).toBe(result.user.id);
    expect(payload.email).toBe('ana@mail.com');
  });

  it('devuelve role y expiresAt en milisegundos que coincide con el token', async () => {
    const result = await login.execute('ana@mail.com', 'secret123');

    const payload = jwt.verify(result.accessToken, config.JWT.secret) as {
      exp: number;
    };
    expect(result.user.role).toBe('user');
    expect(result.expiresAt).toBe(payload.exp * 1000);
    expect(result.expiresAt).toBeGreaterThan(Date.now());
  });

  it('guarda el refresh token en el repositorio', async () => {
    const result = await login.execute('ana@mail.com', 'secret123');

    expect(refreshRepository.tokens).toHaveLength(1);
    expect(refreshRepository.tokens[0]?.token.getValue()).toBe(
      result.refreshToken
    );
  });

  it('rechaza un password incorrecto', async () => {
    await expect(
      login.execute('ana@mail.com', 'incorrecta')
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('rechaza un usuario que no existe', async () => {
    await expect(
      login.execute('nadie@mail.com', 'secret123')
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('no guarda ningún refresh token si el login falla', async () => {
    await login.execute('ana@mail.com', 'incorrecta').catch(() => undefined);

    expect(refreshRepository.tokens).toHaveLength(0);
  });

  it('genera un access token con una duración de 900 segundos', async () => {
    const result = await login.execute('ana@mail.com', 'secret123');

    const payload = jwt.verify(result.accessToken, config.JWT.secret);

    if (typeof payload === 'string') {
      throw new Error('Expected a JWT object payload');
    }

    expect(payload.exp).toBeDefined();
    expect(payload.iat).toBeDefined();
    expect(payload.exp! - payload.iat!).toBe(900);
  });

  it('genera un refresh token con una duración de 7 días', async () => {
    const before = Date.now();

    await login.execute('ana@mail.com', 'secret123');

    const after = Date.now();
    const expiresAt =
      refreshRepository.tokens[0]!.expiresAt.getValue().getTime();

    expect(expiresAt).toBeGreaterThanOrEqual(before + 604800000);
    expect(expiresAt).toBeLessThanOrEqual(after + 604800000);
  });

  it('renueva el access token con una duración de 900 segundos', async () => {
    const result = await login.execute('ana@mail.com', 'secret123');

    const renewed = await refresh.execute(result.refreshToken);

    const payload = jwt.verify(renewed.accessToken, config.JWT.secret);

    if (typeof payload === 'string') {
      throw new Error('Expected a JWT object payload');
    }

    expect(payload.exp).toBeDefined();
    expect(payload.iat).toBeDefined();
    expect(payload.exp! - payload.iat!).toBe(900);
  });

  it('allows login with an uppercase email', async () => {
    const result = await login.execute('ANA@MAIL.COM', 'secret123');

    expect(result.user.email).toBe('ana@mail.com');
    expect(result.accessToken).toBeTruthy();
  });

  it('allows login with surrounding email whitespace', async () => {
    const result = await login.execute('  ana@mail.com  ', 'secret123');

    expect(result.user.email).toBe('ana@mail.com');
  });

  it('performs bcrypt comparison for an unknown user', async () => {
    const compareSpy = vi.spyOn(bcrypt, 'compare');

    try {
      await expect(
        login.execute('nadie@mail.com', 'secret123')
      ).rejects.toBeInstanceOf(InvalidCredentialsError);

      expect(compareSpy).toHaveBeenCalledTimes(1);
      expect(refreshRepository.tokens).toHaveLength(0);
    } finally {
      compareSpy.mockRestore();
    }
  });
});
