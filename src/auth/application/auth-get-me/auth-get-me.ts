import { AuthRepository } from '../../domain/repository/auth-repository';
import { AuthUserId } from '../../domain/auth-user-id';
import { UserNotFoundError } from '../../domain/errors/auth-errors';

export interface GetMeResponse {
  id: string;
  username: string;
  email: string;
  role: 'user' | 'admin';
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
      role: user.role === 'ADMIN' ? 'admin' : 'user',
      createdAt: user.createdAt.getValue().toISOString(),
    };
  }
}
