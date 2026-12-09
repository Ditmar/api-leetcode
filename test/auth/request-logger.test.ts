import { Writable } from 'node:stream';
import express from 'express';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRequestLogger } from '../../src/share/infrastructure/middleware/request-logger.middleware';

describe('request logging', () => {
  it('logs each response once with its ID and omits credential fields', async () => {
    const lines: string[] = [];
    const output = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });
    const app = express();
    app.use(createRequestLogger(pino(output)));
    app.use(express.json());
    const router = express.Router();
    router.post('/login', (_req, res) => res.status(201).end());
    app.use('/api/auth', router);
    app.get('/failure', (_req, res) => res.status(500).end());

    const success = await request(app)
      .post('/api/auth/login?accessToken=secret-query')
      .set('X-Request-Id', 'request-123')
      .set('Authorization', 'Bearer secret-header')
      .set('Cookie', 'session=secret-cookie')
      .send({ password: 'secret-password', refreshToken: 'secret-refresh' })
      .expect(201);
    const failure = await request(app)
      .get('/failure')
      .set('X-Request-Id', 'invalid id')
      .expect(500);

    expect(success.headers['x-request-id']).toBe('request-123');
    expect(failure.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
    expect(lines).toHaveLength(2);
    expect(lines.join('')).not.toMatch(/secret-/);
    expect(JSON.parse(lines[0]!)).toMatchObject({
      reqId: 'request-123',
      method: 'POST',
      path: '/api/auth/login',
      status: 201,
      responseTime: expect.any(Number),
    });
    expect(JSON.parse(lines[1]!)).toMatchObject({
      reqId: failure.headers['x-request-id'],
      method: 'GET',
      path: '/failure',
      status: 500,
      responseTime: expect.any(Number),
    });
  });
});
