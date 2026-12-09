import { describe, it, expect, vi, afterAll, beforeAll } from 'vitest';
import express from 'express';
import { AddressInfo } from 'net';
import { Server } from 'http';
import { createSlowRequestMiddleware } from '../../src/share/infrastructure/middleware/slow-request.middleware';
import { createSlowQueryLogger } from '../../src/share/infrastructure/monitoring/slow-query-logger';

describe('API-041 slow request logging', () => {
  const logger = { warn: vi.fn() };
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const app = express();
    app.use(createSlowRequestMiddleware(50, logger));
    app.get('/fast', (req, res) => {
      res.json({ ok: true });
    });
    app.get('/slow', (req, res) => {
      setTimeout(() => res.status(201).json({ ok: true }), 120);
    });

    await new Promise<void>(resolve => {
      server = app.listen(0, () => resolve());
    });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
  });

  it('does not log a request faster than the threshold', async () => {
    await fetch(`${url}/fast`);

    await new Promise(resolve => setTimeout(resolve, 20));
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('logs a slow request with method, path, status, time and request ID', async () => {
    await fetch(`${url}/slow?token=secret`, {
      headers: { 'X-Request-Id': 'req-9' },
    });

    await vi.waitFor(() => expect(logger.warn).toHaveBeenCalledTimes(1));
    const [fields, message] = logger.warn.mock.calls[0] as [
      Record<string, unknown>,
      string,
    ];
    expect(message).toBe('Slow request');
    expect(fields).toMatchObject({
      method: 'GET',
      path: '/slow',
      status: 201,
      requestId: 'req-9',
    });
    expect(fields.durationMs).toBeGreaterThanOrEqual(100);
    expect(JSON.stringify(fields)).not.toContain('secret');
  });
});

describe('API-041 slow database query logging', () => {
  it('logs only queries that reach the threshold', () => {
    const logger = { warn: vi.fn() };
    const log = createSlowQueryLogger(1000, logger);

    log({ query: 'SELECT 1', duration: 999, target: 'quaint' });
    expect(logger.warn).not.toHaveBeenCalled();

    log({ query: 'SELECT * FROM "User"', duration: 1500, target: 'quaint' });
    expect(logger.warn).toHaveBeenCalledWith(
      {
        durationMs: 1500,
        target: 'quaint',
        query: 'SELECT * FROM "User"',
      },
      'Slow database query'
    );
  });

  it('cuts very long queries', () => {
    const logger = { warn: vi.fn() };

    createSlowQueryLogger(
      1,
      logger
    )({
      query: 'x'.repeat(2000),
      duration: 5,
      target: 'quaint',
    });

    const [fields] = logger.warn.mock.calls[0] as [{ query: string }];
    expect(fields.query).toHaveLength(500);
  });
});
