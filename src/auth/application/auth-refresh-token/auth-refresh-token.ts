import { config } from '@config';
import jwt, { SignOptions } from 'jsonwebtoken';
import { AuthRepository } from '../../domain/repository/auth-repository';
import { RefreshTokenRepository } from '../../domain/repository/refresh-token-repository';
import { RefreshTokenToken } from '../../domain/refresh-token-token';
import { issueRefreshToken } from '../issue-refresh-token';
import {
  RefreshTokenNotFoundError,
  RefreshTokenExpiredError,
  RefreshTokenRevokedError,
} from '../../domain/errors/refresh-token-errors';
import { DEFAULT_USER_ROLE, getAccessTokenExpiresAt } from '../auth-session';

export interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: {
    id: string;
    username: string;
    email: string;
    role: string;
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
      RefreshTokenToken.fromRaw(refreshTokenValue)
    );

    if (!refreshToken) {
      throw new RefreshTokenNotFoundError();
    }

    // Verify user still exists
    const user = await this.authRepository.findById(refreshToken.userId);

    if (!user) {
      throw new RefreshTokenNotFoundError('User not found');
    }

    // Generate new access token
    const accessTokenOptions: SignOptions = {
      expiresIn: config.JWT.expiresIn,
      algorithm: 'HS256',
    };

    const accessToken = jwt.sign(
      {
        id: user.id.getValue(),
        email: user.email.getValue(),
      },
      config.JWT.secret,
      accessTokenOptions
    );

    const issued = issueRefreshToken(user.id.getValue());
    // Recheck validity inside the transaction, not on the earlier snapshot.
    const result = await this.refreshTokenRepository.rotate(
      refreshToken.token,
      issued.token
    );
    if (result === 'not_found') throw new RefreshTokenNotFoundError();
    if (result === 'expired') throw new RefreshTokenExpiredError();
    if (result === 'revoked') throw new RefreshTokenRevokedError();

    return {
      accessToken,
      refreshToken: issued.raw,
      expiresAt: getAccessTokenExpiresAt(accessToken),
      user: {
        id: user.id.getValue(),
        username: user.name.getValue(),
        email: user.email.getValue(),
        role: DEFAULT_USER_ROLE,
        createdAt: user.createdAt.getValue().toISOString(),
      },
    };
  }
}
