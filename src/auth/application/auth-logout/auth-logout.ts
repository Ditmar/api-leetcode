import { RefreshTokenRepository } from '../../domain/repository/refresh-token-repository';
import { RefreshTokenToken } from '../../domain/refresh-token-token';
import { AuthUserId } from '../../domain/auth-user-id';

export class AuthLogout {
  constructor(private refreshTokenRepository: RefreshTokenRepository) {}

  async execute(refreshTokenValue: string): Promise<void> {
    await this.refreshTokenRepository.revoke(
      RefreshTokenToken.fromRaw(refreshTokenValue)
    );
  }

  async executeAll(userId: string): Promise<void> {
    await this.refreshTokenRepository.revokeAllByUserId(new AuthUserId(userId));
  }
}
