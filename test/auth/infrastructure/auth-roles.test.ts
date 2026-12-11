import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { config } from '@config';
import { describe, it, expect, beforeEach } from 'vitest';
import { AuthUser } from '../../../src/auth/domain/auth-user';
import { AuthUserEmail } from '../../../src/auth/domain/auth-user-email';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { AuthLogin } from '../../../src/auth/application/auth-login/auth-login';
import { AuthGetMe } from '../../../src/auth/application/auth-get-me/auth-get-me';
import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';
import { AuthLogout } from '../../../src/auth/application/auth-logout/auth-logout';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { ExpressAuthController } from '../../../src/auth/infrastructure/controller/express-auth-controller';
import { createAuthRoutes } from '../../../src/auth/infrastructure/routes/auth-routes';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

describe('API-026 authentication roles', () => {
  let repository: AuthMockRepository;
  let refreshRepository: InMemoryRefreshTokenRepository;
  let app: express.Application;

  beforeEach(async () => {
    repository = new AuthMockRepository();
    refreshRepository = new InMemoryRefreshTokenRepository();

    const controller = new ExpressAuthController(
      new AuthSignup(repository),
      new AuthLogin(repository, refreshRepository),
      new AuthGetMe(repository),
      new AuthRefreshToken(repository, refreshRepository),
      new AuthLogout(refreshRepository)
    );

    app = express();
    app.use(express.json());
    app.use('/api/auth', createAuthRoutes(controller));

    const admin = new AuthUser(
      randomUUID(),
      'Administrador',
      'admin@example.com',
      await bcrypt.hash('secret123', 10),
      new Date(),
      'ADMIN'
    );

    await repository.create(admin);
  });

  it('no permite asignar el rol ADMIN desde signup', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      name: 'Usuario',
      email: 'user@example.com',
      password: 'secret123',
      role: 'ADMIN',
    });

    expect(response.status).toBe(201);

    const user = await repository.findByEmail(
      new AuthUserEmail('user@example.com')
    );

    expect(user).not.toBeNull();
    expect(user?.role).toBe('USER');
  });

  it('incluye el rol ADMIN en el access token del administrador', async () => {
    const response = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'secret123',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.user.role).toBe('admin');

    const payload = jwt.verify(response.body.data.accessToken, config.JWT.secret);

    expect(payload).toMatchObject({
      role: 'ADMIN',
    });
  });

  it('conserva el rol ADMIN al renovar el access token', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'secret123',
    });

    expect(login.status).toBe(200);

    const response = await request(app).post('/api/auth/refresh').send({
      refreshToken: login.body.data.refreshToken,
    });

    expect(response.status).toBe(200);

    const payload = jwt.verify(response.body.data.accessToken, config.JWT.secret);

    expect(payload).toMatchObject({
      role: 'ADMIN',
    });
  });

  it('devuelve el rol admin en GET /auth/me', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'secret123',
    });

    expect(login.status).toBe(200);

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.user.role).toBe('admin');
  });

  it('devuelve el rol user en GET /auth/me', async () => {
    await new AuthSignup(repository).execute(
      'Usuario',
      'user@example.com',
      'secret123'
    );

    const login = await request(app).post('/api/auth/login').send({
      email: 'user@example.com',
      password: 'secret123',
    });

    expect(login.status).toBe(200);

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.user.role).toBe('user');
  });
});
