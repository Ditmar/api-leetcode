
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import jwt from 'jsonwebtoken';
import { config } from '@config';

import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthLogin } from '../../../src/auth/application/auth-login/auth-login';
import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';

import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';

import {
  RefreshTokenNotFoundError,
  RefreshTokenExpiredError,
  RefreshTokenRevokedError,
} from '../../../src/auth/domain/errors/refresh-token-errors';

import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('AuthRefreshToken', () => {
  let authRepository: AuthMockRepository;
  let refreshRepository: InMemoryRefreshTokenRepository;
  let useCase: AuthRefreshToken;
  let refreshToken: string;
  let userId: string;

  beforeEach(async () => {
    authRepository = new AuthMockRepository();
    refreshRepository = new InMemoryRefreshTokenRepository();

    useCase = new AuthRefreshToken(
      authRepository,
      refreshRepository
    );

    const signup = new AuthSignup(authRepository);

    await signup.execute(
      'Ana',
      'ana@mail.com',
      'Secret123'
    );

    const login = new AuthLogin(
      authRepository,
      refreshRepository
    );

    const session = await login.execute(
      'ana@mail.com',
      'Secret123'
    );

    refreshToken = session.refreshToken;
    userId = session.user.id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates a valid access token', async () => {
    const result = await useCase.execute(refreshToken);

    expect(result.accessToken).toBeTruthy();

    const payload = jwt.verify(
      result.accessToken,
      config.JWT.secret,
      { algorithms: ['HS256'] }
    ) as jwt.JwtPayload;

    expect(payload.id).toBe(userId);
    expect(payload.email).toBe('ana@mail.com');
    expect(payload.exp).toBeGreaterThan(payload.iat!);
  });

  it('returns a new access token with expiresAt, role and username', async () => {
    const result = await useCase.execute(refreshToken);

    const payload = jwt.verify(
      result.accessToken,
      config.JWT.secret
    ) as jwt.JwtPayload;

    expect(result.expiresAt).toBe(payload.exp! * 1000);
    expect(result.user.id).toBe(userId);
    expect(result.user.username).toBe('Ana');
    expect(result.user.role).toBe('user');
  });

  it('rejects an unknown refresh token', async () => {
    await expect(
      useCase.execute('unknown-refresh-token')
    ).rejects.toBeInstanceOf(
      RefreshTokenNotFoundError
    );
  });

  it('rejects a revoked refresh token', async () => {
    const storedToken = refreshRepository.tokens[0]!;

    vi.spyOn(
      storedToken.isRevoked,
      'getValue'
    ).mockReturnValue(true);

    vi.spyOn(
      refreshRepository,
      'findByToken'
    ).mockResolvedValueOnce(storedToken);

    await expect(
      useCase.execute(refreshToken)
    ).rejects.toBeInstanceOf(
      RefreshTokenRevokedError
    );
  });

  it('rejects an expired refresh token', async () => {
    const storedToken = refreshRepository.tokens[0]!;

    vi.spyOn(
      storedToken.expiresAt,
      'isExpired'
    ).mockReturnValue(true);

    vi.spyOn(
      refreshRepository,
      'findByToken'
    ).mockResolvedValueOnce(storedToken);

    await expect(
      useCase.execute(refreshToken)
    ).rejects.toBeInstanceOf(
      RefreshTokenExpiredError
    );
  });

  it('rejects a token when its user no longer exists', async () => {
    vi.spyOn(
      authRepository,
      'findById'
    ).mockResolvedValueOnce(null);

    await expect(
      useCase.execute(refreshToken)
    ).rejects.toBeInstanceOf(
      RefreshTokenNotFoundError
    );
  });

  it('does not create another refresh token', async () => {
    const createSpy = vi.spyOn(
      refreshRepository,
      'create'
    );

    await useCase.execute(refreshToken);

    expect(createSpy).not.toHaveBeenCalled();
    expect(refreshRepository.tokens).toHaveLength(1);
  });
});
