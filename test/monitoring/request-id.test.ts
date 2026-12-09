import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { requestIdMiddleware } from '../../src/share/infrastructure/middleware/request-id.middleware';
import { getRequestId } from '../../src/share/infrastructure/monitoring/request-id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const buildApp = () => {
  const app = express();
  app.use(requestIdMiddleware);
  app.get('/id', (req, res) => {
    res.json({ seenByHandlers: getRequestId(req) });
  });
  return app;
};

describe('API-041 request ID', () => {
  it('generates an ID when the request has none, and returns it in the response', async () => {
    const res = await request(buildApp()).get('/id');

    expect(res.headers['x-request-id']).toMatch(UUID);
    expect(res.body.seenByHandlers).toBe(res.headers['x-request-id']);
  });

  it('keeps a valid ID sent by the client', async () => {
    const res = await request(buildApp())
      .get('/id')
      .set('X-Request-Id', 'client-id-123');

    expect(res.headers['x-request-id']).toBe('client-id-123');
    expect(res.body.seenByHandlers).toBe('client-id-123');
  });

  it('replaces an ID that is too long or has unsafe characters', async () => {
    const tooLong = await request(buildApp())
      .get('/id')
      .set('X-Request-Id', 'a'.repeat(129));
    const unsafe = await request(buildApp())
      .get('/id')
      .set('X-Request-Id', 'id with spaces <script>');

    expect(tooLong.headers['x-request-id']).toMatch(UUID);
    expect(unsafe.headers['x-request-id']).toMatch(UUID);
  });

  it('reuses an ID that an earlier middleware already set, such as the request logger', async () => {
    const app = express();
    app.use((req, res, next) => {
      (req as typeof req & { id?: string }).id = 'logger-id-1';
      res.setHeader('X-Request-Id', 'logger-id-1');
      next();
    });
    app.use(requestIdMiddleware);
    app.get('/id', (req, res) => {
      res.json({ seenByHandlers: getRequestId(req) });
    });

    const res = await request(app).get('/id');

    expect(res.headers['x-request-id']).toBe('logger-id-1');
    expect(res.body.seenByHandlers).toBe('logger-id-1');
  });

  it('lets a later middleware reuse the generated ID from the request header', async () => {
    const app = express();
    app.use(requestIdMiddleware);
    app.use((req, res, next) => {
      (req as typeof req & { id?: string }).id = String(
        req.headers['x-request-id']
      );
      next();
    });
    app.get('/id', (req, res) => {
      res.json({ seenByHandlers: getRequestId(req) });
    });

    const res = await request(app).get('/id');

    expect(res.headers['x-request-id']).toMatch(UUID);
    expect(res.body.seenByHandlers).toBe(res.headers['x-request-id']);
  });

  it('generates a different ID for each request', async () => {
    const app = buildApp();
    const first = await request(app).get('/id');
    const second = await request(app).get('/id');

    expect(first.headers['x-request-id']).not.toBe(
      second.headers['x-request-id']
    );
  });
});
