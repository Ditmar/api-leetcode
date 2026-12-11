import { describe, expect, it } from 'vitest';
import {
  bearer,
  createUser,
  DEFAULT_PASSWORD,
  signAccessToken,
} from './support/factories';
import { useIntegrationContext } from './support/test-context';

const userShape = {
  id: expect.any(String),
  username: expect.any(String),
  role: expect.any(String),
  email: expect.any(String),
  createdAt: expect.any(String),
};

describe('/api/auth', () => {
  const { prisma, api } = useIntegrationContext();

  const login = (email: string, password = DEFAULT_PASSWORD) =>
    api().post('/api/auth/login').send({ email, password });

  describe('POST /signup', () => {
    it('creates the user (201) and never returns the password', async () => {
      const res = await api()
        .post('/api/auth/signup')
        .send({ name: 'Bob', email: 'bob@test.dev', password: 'Password123!' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        data: { user: userShape },
      });
      expect(JSON.stringify(res.body)).not.toContain('Password123!');

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email: 'bob@test.dev' },
      });
      expect(stored.password).not.toBe('Password123!');
    });

    it('answers 409 when the email already exists', async () => {
      await createUser(prisma, { email: 'bob@test.dev' });
      const res = await api()
        .post('/api/auth/signup')
        .send({ name: 'Bob', email: 'bob@test.dev', password: 'Password123!' });
      expect(res.status).toBe(409);
      expect(res.body.error).toBe('User already exists');
    });

    it.each([
      [
        { email: 'bob@test.dev', password: 'Password123!' },
        'Missing required fields',
      ],
      [
        { name: 'Bob', email: 'not-an-email', password: 'Password123!' },
        'Validation error',
      ],
      [
        { name: 'Bob', email: 'bob@test.dev', password: '1' },
        'Validation error',
      ],
    ])('answers 400 for an invalid body %#', async (body, error) => {
      const res = await api().post('/api/auth/signup').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(error);
    });

    it('rejects passwords longer than 72 UTF-8 bytes', async () => {
      const res = await api()
        .post('/api/auth/signup')
        .send({
          username: 'Bob',
          email: 'bob@test.dev',
          password: 'a'.repeat(100),
        });

      expect(res.status).toBe(400);
    });

    it('normalizes email before storing the user', async () => {
      const res = await api().post('/api/auth/signup').send({
        name: 'Bob',
        email: '  BOB@TEST.DEV  ',
        password: 'Password123!',
      });

      expect(res.status).toBe(201);
      expect(res.body.data.user.email).toBe('bob@test.dev');

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email: 'bob@test.dev' },
      });

      expect(stored.email).toBe('bob@test.dev');
    });

    it('rejects duplicate emails regardless of case', async () => {
      await createUser(prisma, {
        email: 'bob@test.dev',
      });

      const res = await api().post('/api/auth/signup').send({
        name: 'Bob',
        email: 'BOB@TEST.DEV',
        password: 'Password123!',
      });

      expect(res.status).toBe(409);
    });

    it('allows only one concurrent signup for the same email', async () => {
      const signup = (email: string) =>
        api().post('/api/auth/signup').send({
          name: 'Bob',
          email,
          password: 'Password123!',
        });

      const results = await Promise.all([
        signup('bob@test.dev'),
        signup('BOB@TEST.DEV'),
      ]);

      const statuses = results
        .map(result => result.status)
        .sort((a, b) => a - b);

      expect(statuses).toEqual([201, 409]);

      const count = await prisma.user.count({
        where: { email: 'bob@test.dev' },
      });

      expect(count).toBe(1);
    });
  });

  describe('POST /login', () => {
    it('returns an access token, a refresh token and the user (200)', async () => {
      const user = await createUser(prisma, { email: 'ana@test.dev' });
      const res = await login(user.email);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: {
          accessToken: expect.any(String),
          refreshToken: expect.any(String),
          expiresAt: expect.any(Number),
          user: { ...userShape, id: user.id, email: 'ana@test.dev' },
        },
      });
      expect(
        await prisma.refreshToken.count({ where: { userId: user.id } })
      ).toBe(1);
    });

    it('answers 401 with the same message for a wrong password and an unknown email', async () => {
      await createUser(prisma, { email: 'ana@test.dev' });
      const wrong = await login('ana@test.dev', 'wrong-password');
      const unknown = await login('nobody@test.dev', 'wrong-password');

      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body).toEqual(unknown.body);
    });

    it('answers 400 when email or password is missing', async () => {
      const res = await api()
        .post('/api/auth/login')
        .send({ email: 'ana@test.dev' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /me', () => {
    it('returns the logged-in user (200)', async () => {
      const user = await createUser(prisma);
      const res = await api()
        .get('/api/auth/me')
        .set('Authorization', bearer(user));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        data: { user: { ...userShape, id: user.id, email: user.email } },
      });
    });

    it('works with the token from a real login', async () => {
      const user = await createUser(prisma);
      const { body } = await login(user.email);
      const res = await api()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${body.data.accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.user.id).toBe(user.id);
    });

    it.each([
      ['no header', undefined, 'No token provided'],
      ['a malformed token', 'Bearer not-a-jwt', 'Invalid token'],
      [
        'a token signed with another secret',
        'Bearer eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IngifQ.c2lnbmF0dXJl',
        'Invalid token',
      ],
    ])('answers 401 with %s', async (_label, header, error) => {
      const req = api().get('/api/auth/me');
      const res = header ? await req.set('Authorization', header) : await req;
      expect(res.status).toBe(401);
      expect(res.body.error).toBe(error);
    });

    it('answers 401 with an expired token', async () => {
      const user = await createUser(prisma);
      const expired = signAccessToken(user.id, user.email, { expiresIn: -10 });
      const res = await api()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expired}`);
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Token expired');
    });

    it('answers 404 when the user of a valid token no longer exists', async () => {
      const user = await createUser(prisma);
      await prisma.user.delete({ where: { id: user.id } });
      const res = await api()
        .get('/api/auth/me')
        .set('Authorization', bearer(user));
      expect(res.status).toBe(404);
    });
  });

  describe('POST /refresh', () => {
    it('returns a new access token for a valid refresh token (200)', async () => {
      const user = await createUser(prisma);
      const { body } = await login(user.email);
      const res = await api()
        .post('/api/auth/refresh')
        .send({ refreshToken: body.data.refreshToken });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toEqual(expect.any(String));
    });

    it('answers 400 without a refresh token', async () => {
      const res = await api().post('/api/auth/refresh').send({});
      expect(res.status).toBe(400);
    });

    it('rejects an unknown refresh token (404 today; 401 after API-009)', async () => {
      const res = await api()
        .post('/api/auth/refresh')
        .send({ refreshToken: 'unknown' });
      expect([401, 404]).toContain(res.status);
    });

    it('rejects a refresh token after logout', async () => {
      const user = await createUser(prisma);
      const { body } = await login(user.email);
      await api()
        .post('/api/auth/logout')
        .send({ refreshToken: body.data.refreshToken });
      const res = await api()
        .post('/api/auth/refresh')
        .send({ refreshToken: body.data.refreshToken });
      expect(res.status).toBe(401);
    });

    // API-009 (#63): rotation. Fails today (the same token works twice); remove `.fails`
    // when API-009 is merged.
    it.fails(
      'KNOWN BUG API-009: a refresh token cannot be used twice',
      async () => {
        const user = await createUser(prisma);
        const { body } = await login(user.email);
        await api()
          .post('/api/auth/refresh')
          .send({ refreshToken: body.data.refreshToken });
        const second = await api()
          .post('/api/auth/refresh')
          .send({ refreshToken: body.data.refreshToken });
        expect(second.status).toBe(401);
      }
    );
  });

  describe('POST /logout', () => {
    it('revokes the refresh token (204)', async () => {
      const user = await createUser(prisma);
      const { body } = await login(user.email);
      const res = await api()
        .post('/api/auth/logout')
        .send({ refreshToken: body.data.refreshToken });
      expect(res.status).toBe(204);
      expect(res.text).toBe('');
      const stored = await prisma.refreshToken.findFirstOrThrow({
        where: { userId: user.id },
      });
      expect(stored.isRevoked).toBe(true);
    });

    it('answers 400 without a refresh token', async () => {
      const res = await api().post('/api/auth/logout').send({});
      expect(res.status).toBe(400);
    });

    it('does not fail with 5xx for an unknown token (404 today; 204 after API-009)', async () => {
      const res = await api()
        .post('/api/auth/logout')
        .send({ refreshToken: 'unknown' });
      expect([204, 404]).toContain(res.status);
    });
  });
});
