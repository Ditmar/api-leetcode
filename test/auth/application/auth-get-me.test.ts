import { describe, it, expect } from 'vitest';
import { v4 as uuidv4 } from 'uuid';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthGetMe } from '../../../src/auth/application/auth-get-me/auth-get-me';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { UserNotFoundError } from '../../../src/auth/domain/errors/auth-errors';

describe('AuthGetMe', () => {
  it('devuelve el usuario con username y role', async () => {
    const repository = new AuthMockRepository();
    const user = await new AuthSignup(repository).execute(
      'Ana',
      'ana@mail.com',
      'secret123'
    );

    const result = await new AuthGetMe(repository).execute(user.id.getValue());

    expect(result.id).toBe(user.id.getValue());
    expect(result.username).toBe('Ana');
    expect(result.email).toBe('ana@mail.com');
    expect(result.role).toBe('user');
  });

  it('falla si el usuario no existe', async () => {
    const getMe = new AuthGetMe(new AuthMockRepository());

    await expect(getMe.execute(uuidv4())).rejects.toBeInstanceOf(
      UserNotFoundError
    );
  });
});
