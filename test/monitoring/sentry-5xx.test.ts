import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  afterAll,
  beforeEach,
} from 'vitest';
import express, { ErrorRequestHandler } from 'express';
import request from 'supertest';
import { AddressInfo } from 'net';
import { Server } from 'http';

const sentry = vi.hoisted(() => {
  process.env.SENTRY_DSN = 'https://key@example.ingest.sentry.io/1';
  const scope = { setTag: vi.fn() };
  return {
    scope,
    init: vi.fn(),
    flush: vi.fn().mockResolvedValue(true),
    captureException: vi.fn(),
    onUnhandledRejectionIntegration: vi.fn((options: unknown) => ({
      name: 'OnUnhandledRejection',
      options,
    })),
    captureEvent: vi.fn(),
    withScope: vi.fn((callback: (s: typeof scope) => void) => callback(scope)),
  };
});

vi.mock('@sentry/node', () => sentry);

import { createApp } from '../../src/app';
import type { AppDependencies } from '../../src/app';
import type { Controllers } from '../../src/container';
import {
  initSentry,
  sentryErrorReporter,
  sentryResponseReporter,
} from '../../src/share/infrastructure/monitoring/sentry';

const eventsSent = () =>
  sentry.captureException.mock.calls.length +
  sentry.captureEvent.mock.calls.length;

const buildDependencies = (
  checkDatabase: () => Promise<void>
): AppDependencies => ({
  controllers: {} as Controllers,
  checkDatabase,
});

describe('API-041 reporting of 5xx responses in the app', () => {
  beforeAll(() => {
    initSentry();
  });

  beforeEach(() => vi.clearAllMocks());

  it('reports the 503 of /health/ready exactly once and keeps its response', async () => {
    const app = createApp(
      buildDependencies(async () => {
        throw new Error('connection refused');
      })
    );

    const res = await request(app)
      .get('/health/ready')
      .set('X-Request-Id', 'req-ready-1');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      status: 'unavailable',
      database: 'disconnected',
    });

    await vi.waitFor(() => expect(eventsSent()).toBe(1));
    expect(sentry.captureEvent).toHaveBeenCalledWith({
      message: 'HTTP 503 GET /health/ready',
      level: 'error',
      fingerprint: ['http-5xx', '503', 'GET', '/health/ready'],
    });
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.scope.setTag).toHaveBeenCalledWith(
      'request_id',
      'req-ready-1'
    );
  });

  it('does not report /health/ready when the database answers', async () => {
    const app = createApp(buildDependencies(async () => {}));

    const res = await request(app).get('/health/ready');

    expect(res.status).toBe(200);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(eventsSent()).toBe(0);
  });

  it('does not report a route that does not exist', async () => {
    const app = createApp(buildDependencies(async () => {}));

    const res = await request(app).get('/no-such-route');

    expect(res.status).toBe(404);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(eventsSent()).toBe(0);
  });
});

describe('API-041 reporting of errors and direct 5xx responses', () => {
  const finalHandler: ErrorRequestHandler = (err, req, res, next) => {
    res.status(500).json({ error: 'Internal Server Error' });
  };
  let server: Server;
  let url: string;

  beforeAll(async () => {
    initSentry();

    const app = express();
    app.use(sentryResponseReporter);
    app.get('/direct-500', (req, res) => {
      res.status(500).json({ error: 'Something failed' });
    });
    app.get('/thrown', () => {
      throw new Error('boom');
    });
    app.get('/bad-input', (req, res) => {
      res.status(400).json({ error: 'Bad request' });
    });
    app.get('/ok', (req, res) => {
      res.json({ ok: true });
    });
    app.use(sentryErrorReporter);
    app.use(finalHandler);

    await new Promise<void>(resolve => {
      server = app.listen(0, resolve);
    });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => vi.clearAllMocks());

  it('reports a 500 sent directly by a controller exactly once', async () => {
    const res = await fetch(`${url}/direct-500`);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Something failed' });

    await vi.waitFor(() => expect(eventsSent()).toBe(1));
    expect(sentry.captureEvent).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'HTTP 500 GET /direct-500' })
    );
  });

  it('reports an error passed to next() once, not again when the 500 is sent', async () => {
    const res = await fetch(`${url}/thrown`);

    expect(res.status).toBe(500);

    await vi.waitFor(() => expect(eventsSent()).toBe(1));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(eventsSent()).toBe(1);
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    expect(sentry.captureEvent).not.toHaveBeenCalled();
  });

  it('does not report successful or client error responses', async () => {
    await fetch(`${url}/ok`);
    await fetch(`${url}/bad-input`);

    await new Promise(resolve => setTimeout(resolve, 50));
    expect(eventsSent()).toBe(0);
  });
});
