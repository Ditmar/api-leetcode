
import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { config } from '@config';

import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';
import { AuthUser, AuthUserRole } from '../../../src/auth/domain/auth-user';
import { RefreshToken } from '../../../src/auth/domain/refresh-token';
import { RefreshTokenToken } from '../../../src/auth/domain/refresh-token-token';

import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

import {
  RefreshTokenNotFoundError,
  RefreshTokenExpiredError,
  RefreshTokenRevokedError,
} from '../../../src/auth/domain/errors/refresh-token-errors';

const HASHED_PASSWORD = bcrypt.hashSync('test-password', 4);

const buildScenario = async (
  role: AuthUserRole = 'USER',
  expirationDate = new Date(Date.now() + 60_000)
) => {
  const authRepository = new AuthMockRepository();
  const refreshRepository = new InMemoryRefreshTokenRepository();

  const user = new AuthUser(
    uuidv4(),
    'Ana',
    'ana@mail.com',
    HASHED_PASSWORD,
    new Date(),
    role
  );

  await authRepository.create(user);

  const refreshTokenValue = uuidv4();

  await refreshRepository.create(
    new RefreshToken(
      uuidv4(),
      refreshTokenValue,
      user.id.getValue(),
      expirationDate
    )
  );

  const refresh = new AuthRefreshToken(
    authRepository,
    refreshRepository
  );

  return {
    refresh,
    refreshRepository,
    refreshTokenValue,
    user,
  };
};

describe('AuthRefreshToken', () => {
  it('genera un nuevo access token para un usuario normal', async () => {
    const scenario = await buildScenario('USER');

    const result = await scenario.refresh.execute(
      scenario.refreshTokenValue
    );

    const payload = jwt.verify(
      result.accessToken,
      config.JWT.secret
    ) as {
      id: string;
      email: string;
      role: string;
    };

    expect(payload.id).toBe(scenario.user.id.getValue());
    expect(payload.email).toBe('ana@mail.com');
    expect(payload.role).toBe('USER');
  });

  it('conserva el rol ADMIN al renovar el access token', async () => {
    const scenario = await buildScenario('ADMIN');

    const result = await scenario.refresh.execute(
      scenario.refreshTokenValue
    );

    const payload = jwt.verify(
      result.accessToken,
      config.JWT.secret
    ) as {
      id: string;
      email: string;
      role: string;
    };

    expect(payload.id).toBe(scenario.user.id.getValue());
    expect(payload.email).toBe('ana@mail.com');
    expect(payload.role).toBe('ADMIN');
  });

  it('rechaza un refresh token inexistente', async () => {
    const scenario = await buildScenario();

    await expect(
      scenario.refresh.execute('token-inexistente')
    ).rejects.toBeInstanceOf(RefreshTokenNotFoundError);
  });

  it('rechaza un refresh token vencido', async () => {
    const scenario = await buildScenario(
      'USER',
      new Date(Date.now() - 60_000)
    );

    await expect(
      scenario.refresh.execute(scenario.refreshTokenValue)
    ).rejects.toBeInstanceOf(RefreshTokenExpiredError);
  });

  it('rechaza un refresh token revocado', async () => {
    const scenario = await buildScenario();

    await scenario.refreshRepository.revoke(
      new RefreshTokenToken(scenario.refreshTokenValue)
    );

    await expect(
      scenario.refresh.execute(scenario.refreshTokenValue)
    ).rejects.toBeInstanceOf(RefreshTokenRevokedError);
  });

  it('rechaza un refresh token cuyo usuario ya no existe', async () => {
    const authRepository = new AuthMockRepository();
    const refreshRepository = new InMemoryRefreshTokenRepository();

    const refreshTokenValue = uuidv4();

    await refreshRepository.create(
      new RefreshToken(
        uuidv4(),
        refreshTokenValue,
        uuidv4(),
        new Date(Date.now() + 60_000)
      )
    );

    const refresh = new AuthRefreshToken(
      authRepository,
      refreshRepository
    );

    await expect(
      refresh.execute(refreshTokenValue)
    ).rejects.toBeInstanceOf(RefreshTokenNotFoundError);
  });
});
