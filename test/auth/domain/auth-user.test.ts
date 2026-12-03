
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import { AuthUser } from '../../../src/auth/domain/auth-user';
import { AuthUserHashedPassword } from '../../../src/auth/domain/auth-user-hashed-password';

describe('AuthUser', () => {
  const id = 'user-1';
  const name = 'Ana';
  const email = 'ana@mail.com';
  const password = 'a'.repeat(60);

  const createdAt = new Date(
    '2026-01-01T12:00:00.000Z'
  );

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(createdAt);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function createUser(): AuthUser {
    return new AuthUser(
      id,
      name,
      email,
      password,
      createdAt
    );
  }

  it('creates a user with valid information', () => {
    const user = createUser();

    expect(user.id.getValue()).toBe(id);
    expect(user.name.getValue()).toBe(name);
    expect(user.email.getValue()).toBe(email);
    expect(user.password.getValue()).toBe(password);
    expect(user.createdAt.getValue()).toEqual(createdAt);
  });

  it('uses the current date when createdAt is omitted', () => {
    const user = new AuthUser(id, name, email, password);

    expect(user.createdAt.getValue()).toEqual(createdAt);
  });

  it('updates the hashed password', () => {
    const user = createUser();

    const newPassword = new AuthUserHashedPassword(
      'b'.repeat(60)
    );

    user.setHashedPassword(newPassword);

    expect(user.password.getValue()).toBe(
      newPassword.getValue()
    );
  });

  it('serializes user information to JSON', () => {
    const user = createUser();

    expect(user.toJSON()).toEqual({
      id,
      name,
      email,
      createdAt: createdAt.toISOString(),
    });
  });

  it('excludes the password from JSON serialization', () => {
    const user = createUser();

    expect(user.toJSON()).not.toHaveProperty('password');
  });

  it('prints user information without exposing the password', () => {
    const user = createUser();

    const logSpy = vi.spyOn(
      console,
      'log'
    ).mockImplementation(() => {});

    user.print();

    expect(logSpy).toHaveBeenCalledWith(
      `AuthUser [ID: ${id}, Name: ${name}, Email: ${email}, Created At: ${createdAt.toISOString()}]`
    );

    expect(logSpy.mock.calls.flat().join(' ')).not.toContain(
      password
    );
  });
});
