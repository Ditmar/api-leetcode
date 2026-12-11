import { describe, it, expect, beforeEach, vi } from 'vitest';
import bcrypt from 'bcrypt';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { AuthUserEmail } from '../../../src/auth/domain/auth-user-email';
import { UserAlreadyExistsError } from '../../../src/auth/domain/errors/auth-errors';

describe('AuthSignup', () => {
  let repository: AuthMockRepository;
  let signup: AuthSignup;

  beforeEach(() => {
    repository = new AuthMockRepository();
    signup = new AuthSignup(repository);
  });

  it('creates a user with the provided data', async () => {
    const user = await signup.execute('Ana', 'ana@mail.com', 'secret123');

    expect(user.name.getValue()).toBe('Ana');
    expect(user.email.getValue()).toBe('ana@mail.com');
    expect(user.id.getValue()).toBeTruthy();
  });

  it('stores a hashed password instead of plaintext', async () => {
    const user = await signup.execute('Ana', 'ana@mail.com', 'secret123');

    const stored = user.password.getValue();

    expect(stored).not.toBe('secret123');
    expect(await bcrypt.compare('secret123', stored)).toBe(true);
  });

  it('stores the user in the repository', async () => {
    await signup.execute('Ana', 'ana@mail.com', 'secret123');

    const found = await repository.findByEmail(
      new AuthUserEmail('ana@mail.com')
    );

    expect(found).not.toBeNull();
  });

  it('stores the normalized email', async () => {
    const user = await signup.execute('Ana', '  ANA@MAIL.COM  ', 'secret123');

    expect(user.email.getValue()).toBe('ana@mail.com');
  });

  it('rejects an already registered email', async () => {
    await signup.execute('Ana', 'ana@mail.com', 'secret123');

    await expect(
      signup.execute('Otra Ana', 'ana@mail.com', 'secret456')
    ).rejects.toBeInstanceOf(UserAlreadyExistsError);
  });

  it('rejects duplicate emails regardless of case', async () => {
    await signup.execute('Ana', 'ANA@MAIL.COM', 'secret123');

    await expect(
      signup.execute('Otra Ana', 'ana@mail.com', 'secret456')
    ).rejects.toBeInstanceOf(UserAlreadyExistsError);
  });

  it('rejects a short password', async () => {
    await expect(signup.execute('Ana', 'ana@mail.com', '123')).rejects.toThrow(
      'Password must be at least 8 characters long'
    );
  });

  it('validates the name before hashing the password', async () => {
    const hashSpy = vi.spyOn(bcrypt, 'hash');

    try {
      await expect(
        signup.execute('', 'ana@mail.com', 'secret123')
      ).rejects.toThrow('User name cannot be empty');

      expect(hashSpy).not.toHaveBeenCalled();
    } finally {
      hashSpy.mockRestore();
    }
  });

  it('validates the email before hashing the password', async () => {
    const hashSpy = vi.spyOn(bcrypt, 'hash');

    try {
      await expect(
        signup.execute('Ana', 'invalid-email', 'secret123')
      ).rejects.toThrow('Invalid email format');

      expect(hashSpy).not.toHaveBeenCalled();
    } finally {
      hashSpy.mockRestore();
    }
  });

  it('validates the password before hashing', async () => {
    const hashSpy = vi.spyOn(bcrypt, 'hash');

    try {
      await expect(
        signup.execute('Ana', 'ana@mail.com', '123')
      ).rejects.toThrow('Password must be at least 8 characters long');

      expect(hashSpy).not.toHaveBeenCalled();
    } finally {
      hashSpy.mockRestore();
    }
  });
});
