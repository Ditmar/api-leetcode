import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { config } from '@config';
import { describe, expect, it, vi } from 'vitest';
import { createProblemsRouter } from '../../../../src/problems/infrastructure/problems.router';
import type { ProblemsController } from '../../../../src/problems/infrastructure/controllers/problems.controller';

const createToken = (role?: 'USER' | 'ADMIN'): string => {
  return jwt.sign(
    {
      id: 'user-1',
      email: 'user@example.com',
      role,
    },
    config.JWT.secret,
    {
      algorithm: 'HS256',
      expiresIn: '5m',
    }
  );
};

const buildApp = () => {
  const create = vi.fn((_req: express.Request, res: express.Response) => {
    res.status(201).json({ success: true });
  });

  const controller = { create } as unknown as ProblemsController;

  const app = express();
  app.use(express.json());
  app.use('/api/problems', createProblemsRouter(controller));

  return { app, create };
};

describe('API-026 role authorization', () => {
  it('rechaza con 403 a un usuario normal en una ruta administrativa', async () => {
    const { app, create } = buildApp();

    const response = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${createToken('USER')}`);

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('Forbidden');
    expect(create).not.toHaveBeenCalled();
  });

  it('permite el acceso a un administrador', async () => {
    const { app, create } = buildApp();

    const response = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${createToken('ADMIN')}`);

    expect(response.status).toBe(201);
    expect(create).toHaveBeenCalledOnce();
  });

  it('rechaza con 401 una solicitud sin token', async () => {
    const { app, create } = buildApp();

    const response = await request(app).post('/api/problems');

    expect(response.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it('rechaza con 403 un token sin rol', async () => {
    const { app, create } = buildApp();

    const response = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${createToken()}`);

    expect(response.status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });
});
