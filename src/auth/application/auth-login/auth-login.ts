import { config } from '@config';
import bcrypt from 'bcrypt';
import jwt, { SignOptions } from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { AuthUserEmail } from '../../domain/auth-user-email';
import { InvalidCredentialsError } from '../../domain/errors/auth-errors';
import { AuthRepository } from '../../domain/repository/auth-repository';
import { RefreshTokenRepository } from '../../domain/repository/refresh-token-repository';
import { RefreshToken } from '../../domain/refresh-token';
import { DEFAULT_USER_ROLE, getAccessTokenExpiresAt } from '../auth-session';

export interface LoginResponse {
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

export class AuthLogin {
  private dummyPasswordHash?: Promise<string>;

  constructor(
    private authRepository: AuthRepository,
    private refreshTokenRepository: RefreshTokenRepository
  ) {}

  private getDummyPasswordHash(): Promise<string> {
    if (!this.dummyPasswordHash) {
      this.dummyPasswordHash = bcrypt.hash(
        'dummy-password-for-authentication',
        config.JWT.saltRounds
      );
    }

    return this.dummyPasswordHash;
  }

  async execute(email: string, password: string): Promise<LoginResponse> {
    const normalizedEmail = new AuthUserEmail(email);

    if (typeof password !== 'string') {
      throw new InvalidCredentialsError();
    }

    const dummyHash = await this.getDummyPasswordHash();

    const user = await this.authRepository.findByEmail(normalizedEmail);

    const passwordHash = user ? user.password.getValue() : dummyHash;

    const isPasswordValid = await bcrypt.compare(password, passwordHash);

    if (!user || !isPasswordValid) {
      throw new InvalidCredentialsError();
    }

    const accessTokenOptions: SignOptions = {
      expiresIn: config.JWT.accessTtlSeconds,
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

    const refreshTokenValue = uuidv4();

    const refreshTokenExpiresAt = new Date(
      Date.now() + config.JWT.refreshTtlSeconds * 1000
    );

    const refreshToken = new RefreshToken(
      uuidv4(),
      refreshTokenValue,
      user.id.getValue(),
      refreshTokenExpiresAt
    );

    await this.refreshTokenRepository.create(refreshToken);

    return {
      accessToken,
      refreshToken: refreshTokenValue,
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
