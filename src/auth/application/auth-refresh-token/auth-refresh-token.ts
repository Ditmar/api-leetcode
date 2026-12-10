import { config } from '@config';
import jwt, { SignOptions } from 'jsonwebtoken';
import { AuthRepository } from '../../domain/repository/auth-repository';
import { RefreshTokenRepository } from '../../domain/repository/refresh-token-repository';
import { RefreshTokenToken } from '../../domain/refresh-token-token';
import {
  RefreshTokenNotFoundError,
  RefreshTokenExpiredError,
  RefreshTokenRevokedError,
} from '../../domain/errors/refresh-token-errors';
import { getAccessTokenExpiresAt } from '../auth-session';

export interface RefreshTokenResponse {
  accessToken: string;
  expiresAt: number;
  user: {
    id: string;
    username: string;
    email: string;
    role: 'user' | 'admin';
    createdAt: string;
  };
}

export class AuthRefreshToken {
  constructor(
    private authRepository: AuthRepository,
    private refreshTokenRepository: RefreshTokenRepository
  ) {}

  async execute(refreshTokenValue: string): Promise<RefreshTokenResponse> {
    const refreshToken = await this.refreshTokenRepository.findByToken(
      new RefreshTokenToken(refreshTokenValue)
    );

    if (!refreshToken) {
      throw new RefreshTokenNotFoundError();
    }

    if (refreshToken.isRevoked.getValue()) {
      throw new RefreshTokenRevokedError();
    }

    if (refreshToken.expiresAt.isExpired()) {
      throw new RefreshTokenExpiredError();
    }

    // Verify user still exists
    const user = await this.authRepository.findById(refreshToken.userId);

    if (!user) {
      throw new RefreshTokenNotFoundError('User not found');
    }

    // Generate new access token
    const accessTokenOptions: SignOptions = {
      expiresIn: config.JWT.accessTtlSeconds,
      algorithm: 'HS256',
    };

    const accessToken = jwt.sign(
      {
        id: user.id.getValue(),
        email: user.email.getValue(),
        role: user.role,
      },
      config.JWT.secret,
      accessTokenOptions
    );

    return {
      accessToken,
      expiresAt: getAccessTokenExpiresAt(accessToken),
      user: {
        id: user.id.getValue(),
        username: user.name.getValue(),
        email: user.email.getValue(),
        role: user.role === 'ADMIN' ? 'admin' : 'user',
        createdAt: user.createdAt.getValue().toISOString(),
      },
    };
  }
}
