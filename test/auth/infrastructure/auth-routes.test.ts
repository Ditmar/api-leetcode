import request from 'supertest';
import type { Application } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import type { Controllers } from '../../../src/container';
import { AuthGetMe } from '../../../src/auth/application/auth-get-me/auth-get-me';
import { AuthLogin } from '../../../src/auth/application/auth-login/auth-login';
import { AuthLogout } from '../../../src/auth/application/auth-logout/auth-logout';
import { AuthRefreshToken } from '../../../src/auth/application/auth-refresh-token/auth-refresh-token';
import { AuthSignup } from '../../../src/auth/application/auth-signup/auth-signup';
import { ExpressAuthController } from '../../../src/auth/infrastructure/controller/express-auth-controller';
import { AuthMockRepository } from '../../../src/auth/infrastructure/repository/auth-mock-repository';
import { InMemoryRefreshTokenRepository } from '../helpers/in-memory-refresh-token-repository';

// Pruebas de rutas de /api/auth usando createApp (API-021) con repositorios
// en memoria: no necesitan base de datos ni abren ningun puerto.
//
// Ojo: los limitadores de /signup, /login y /refresh permiten 10 peticiones
// por ruta en este archivo (authRateLimitMax). Si agregas mas pruebas que
// llamen a esas rutas, revisa que no pasen de ese numero.

// Las respuestas siguen el contrato del SPA: el contenido va dentro de `data`
// y logout responde 204 sin cuerpo.

// Los controladores que estas pruebas no usan nunca se tocan.
const unused = <T>(): T => ({}) as T;

const buildApp = (): Application => {
  const authRepository = new AuthMockRepository();
  const refreshTokenRepository = new InMemoryRefreshTokenRepository();

  const controllers: Controllers = {
    auth: new ExpressAuthController(
      new AuthSignup(authRepository),
      new AuthLogin(authRepository, refreshTokenRepository),
      new AuthGetMe(authRepository),
      new AuthRefreshToken(authRepository, refreshTokenRepository),
      new AuthLogout(refreshTokenRepository)
    ),
    course: unused<Controllers['course']>(),
    tests: unused<Controllers['tests']>(),
    contests: unused<Controllers['contests']>(),
    problems: unused<Controllers['problems']>(),
    submissions: unused<Controllers['submissions']>(),
    explore: unused<Controllers['explore']>(),
    admin: unused<Controllers['admin']>(),
    refreshTokenRepository,
  };

  return createApp({ controllers, checkDatabase: async () => {} });
};

const ANA = { name: 'Ana', email: 'ana@mail.com', password: 'secret1' };

describe('Rutas /api/auth', () => {
  let app: Application;

  beforeAll(async () => {
    app = buildApp();
    await request(app).post('/api/auth/signup').send(ANA).expect(201);
  });

  const login = () =>
    request(app)
      .post('/api/auth/login')
      .send({ email: ANA.email, password: ANA.password });

  describe('POST /api/auth/signup', () => {
    it('registra un usuario nuevo y no devuelve el password', async () => {
      const response = await request(app).post('/api/auth/signup').send({
        name: 'Beto',
        email: 'beto@mail.com',
        password: 'secret2',
      });

      expect(response.status).toBe(201);
      expect(response.body.data.user).toMatchObject({
        username: 'Beto',
        email: 'beto@mail.com',
      });
      expect(response.body.data.user.password).toBeUndefined();
    });

    it('responde 409 si el email ya existe', async () => {
      const response = await request(app).post('/api/auth/signup').send(ANA);

      expect(response.status).toBe(409);
    });

    it('responde 400 si el password es muy corto', async () => {
      const response = await request(app).post('/api/auth/signup').send({
        name: 'Caro',
        email: 'caro@mail.com',
        password: '123',
      });

      expect(response.status).toBe(400);
    });

    it('responde 400 si faltan campos', async () => {
      const response = await request(app)
        .post('/api/auth/signup')
        .send({ email: 'sin-nombre@mail.com' });

      expect(response.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('devuelve access token y refresh token con credenciales correctas', async () => {
      const response = await login();

      expect(response.status).toBe(200);
      expect(response.body.data.accessToken).toBeTruthy();
      expect(response.body.data.refreshToken).toBeTruthy();
      expect(response.body.data.user.email).toBe(ANA.email);
    });

    it('responde 401 con password incorrecto', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: ANA.email, password: 'incorrecta' });

      expect(response.status).toBe(401);
    });

    it('responde 401 si el usuario no existe', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nadie@mail.com', password: 'secret1' });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('devuelve el usuario cuando se envia un token valido', async () => {
      const { body } = await login();

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${body.data.accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.user).toMatchObject({
        username: ANA.name,
        email: ANA.email,
      });
    });

    it('responde 401 sin token', async () => {
      const response = await request(app).get('/api/auth/me');

      expect(response.status).toBe(401);
    });

    it('responde 401 con un token invalido', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer token-falso');

      expect(response.status).toBe(401);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('devuelve un access token nuevo con un refresh token valido', async () => {
      const { body } = await login();

      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: body.data.refreshToken });

      expect(response.status).toBe(200);
      expect(response.body.data.accessToken).toBeTruthy();
    });

    it('responde 401 con un refresh token que no existe', async () => {
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'no-existe' });

      expect(response.status).toBe(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('cierra la sesion y despues el refresh token ya no sirve', async () => {
      const { body } = await login();

      const logout = await request(app)
        .post('/api/auth/logout')
        .send({ refreshToken: body.data.refreshToken });
      expect(logout.status).toBe(204);

      const refresh = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: body.data.refreshToken });
      expect(refresh.status).toBe(401);
    });

    it('responde 400 si no se envia el refresh token', async () => {
      const response = await request(app).post('/api/auth/logout').send({});

      expect(response.status).toBe(400);
    });
  });
});
