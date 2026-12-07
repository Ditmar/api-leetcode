import { AuthRepository } from '../../domain/repository/auth-repository';
import { AuthUserId } from '../../domain/auth-user-id';
import { UserNotFoundError } from '../../domain/errors/auth-errors';
import { DEFAULT_USER_ROLE } from '../auth-session';

export interface GetMeResponse {
  id: string;
  username: string;
  email: string;
  role: string;
  createdAt: string;
}

export class AuthGetMe {
  constructor(private repository: AuthRepository) {}

  async execute(userId: string): Promise<GetMeResponse> {
    const user = await this.repository.findById(new AuthUserId(userId));

    if (!user) {
      throw new UserNotFoundError(userId);
    }

    return {
      id: user.id.getValue(),
      username: user.name.getValue(),
      email: user.email.getValue(),
      role: DEFAULT_USER_ROLE,
      createdAt: user.createdAt.getValue().toISOString(),
    };
  }
}
