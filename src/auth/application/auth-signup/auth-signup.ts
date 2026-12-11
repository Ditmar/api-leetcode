import { config } from '@config';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { AuthUser } from '../../domain/auth-user';
import { AuthUserEmail } from '../../domain/auth-user-email';
import { AuthUserName } from '../../domain/auth-user-name';
import { AuthUserPassword } from '../../domain/auth-user-password';
import { UserAlreadyExistsError } from '../../domain/errors/auth-errors';
import { AuthRepository } from '../../domain/repository/auth-repository';

export class AuthSignup {
  constructor(private repository: AuthRepository) {}

  async execute(
    name: string,
    email: string,
    password: string
  ): Promise<AuthUser> {
    const nameVO = new AuthUserName(name);
    const emailVO = new AuthUserEmail(email);
    const passwordVO = new AuthUserPassword(password);

    const existingUser = await this.repository.findByEmail(emailVO);

    if (existingUser) {
      throw new UserAlreadyExistsError(emailVO.getValue());
    }

    const hashedPassword = await bcrypt.hash(
      passwordVO.getValue(),
      config.JWT.saltRounds
    );

    const user = new AuthUser(
      uuidv4(),
      nameVO.getValue(),
      emailVO.getValue(),
      hashedPassword
    );

    return await this.repository.create(user);
  }
}
