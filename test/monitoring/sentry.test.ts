import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import type { ErrorEvent } from '@sentry/node';

const sentry = vi.hoisted(() => {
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
    withScope: vi.fn((callback: (s: typeof scope) => void) => callback(scope)),
  };
});

vi.mock('@sentry/node', () => sentry);

vi.mock('@config', () => ({
  config: {
    app: { nodeEnv: 'test' },
    monitoring: { sentryDsn: 'https://key@example.ingest.sentry.io/1' },
  },
}));

import {
  initSentry,
  scrubEvent,
  sentryErrorReporter,
} from '../../src/share/infrastructure/monitoring/sentry';

const buildRequest = (headers: Record<string, string> = {}) =>
  ({
    method: 'POST',
    headers,
    route: { path: '/login' },
  }) as unknown as Request;

describe('API-041 scrubEvent', () => {
  const event = {
    type: undefined,
    request: {
      url: 'http://localhost/api/auth/login?token=abc',
      query_string: 'token=abc',
      cookies: { session: 'secret-cookie' },
      data: { email: 'ana@mail.com', password: 'secret1' },
      headers: { authorization: 'Bearer abc', cookie: 'session=1' },
    },
    user: { id: '1', email: 'ana@mail.com', ip_address: '1.1.1.1' },
    breadcrumbs: [{ message: 'GET /api/auth/login' }],
    extra: {
      password: 'secret1',
      nested: { refreshToken: 'r-token', sourceCode: 'print(1)', ok: 'value' },
      list: [{ accessToken: 'a-token' }],
    },
    contexts: { custom: { authorization: 'Bearer abc', name: 'visible' } },
    exception: {
      values: [
        {
          type: 'SyntaxError',
          value: 'Unexpected token in solution: print(user_solution_42)',
          stacktrace: {
            frames: [
              {
                filename: 'auth.js',
                pre_context: ['const password = "secret1";'],
                context_line: 'throw new Error(password);',
                post_context: ['print(1)'],
              },
            ],
          },
        },
      ],
    },
  } as unknown as ErrorEvent;

  const scrubbed = scrubEvent(structuredClone(event));
  const serialized = JSON.stringify(scrubbed);

  it('removes the query string and fragment from the request URL', () => {
    expect(scrubbed.request?.url).toBe('http://localhost/api/auth/login');
  });

  it('removes the request body, cookies, headers and query string', () => {
    expect(scrubbed.request?.data).toBeUndefined();
    expect(scrubbed.request?.cookies).toBeUndefined();
    expect(scrubbed.request?.headers).toBeUndefined();
    expect(scrubbed.request?.query_string).toBeUndefined();
  });

  it('removes the user and the breadcrumbs', () => {
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.breadcrumbs).toBeUndefined();
  });

  it('filters sensitive keys inside extra data and contexts', () => {
    expect(scrubbed.extra).toEqual({
      password: '[Filtered]',
      nested: {
        refreshToken: '[Filtered]',
        sourceCode: '[Filtered]',
        ok: 'value',
      },
      list: [{ accessToken: '[Filtered]' }],
    });
    expect(scrubbed.contexts).toEqual({
      custom: { authorization: '[Filtered]', name: 'visible' },
    });
  });

  it('replaces the exception message and keeps the exception type', () => {
    const [exception] = scrubbed.exception?.values ?? [];

    expect(exception?.type).toBe('SyntaxError');
    expect(exception?.value).toBe('[Filtered]');
    expect(serialized).not.toContain('user_solution_42');
  });

  it('removes the source code lines from the stack frames', () => {
    const [frame] = scrubbed.exception?.values?.[0]?.stacktrace?.frames ?? [];

    expect(frame?.filename).toBe('auth.js');
    expect(frame?.pre_context).toBeUndefined();
    expect(frame?.context_line).toBeUndefined();
    expect(frame?.post_context).toBeUndefined();
  });

  it('leaves no password, token or cookie value in the event', () => {
    for (const value of [
      'secret1',
      'Bearer abc',
      'secret-cookie',
      'r-token',
      'a-token',
      'print(1)',
    ]) {
      expect(serialized).not.toContain(value);
    }
  });
});

describe('API-041 sentryErrorReporter', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is turned on only when a DSN is configured', () => {
    expect(initSentry()).toBe(true);
    expect(sentry.init).toHaveBeenCalledTimes(1);
    expect(sentry.init.mock.calls[0]?.[0]).toMatchObject({
      dsn: 'https://key@example.ingest.sentry.io/1',
      environment: 'test',
      maxBreadcrumbs: 0,
    });
  });

  it('stops the process on an unhandled rejection after reporting it', () => {
    initSentry();

    expect(sentry.onUnhandledRejectionIntegration).toHaveBeenCalledWith({
      mode: 'strict',
    });
    expect(sentry.init.mock.calls[0]?.[0].integrations).toEqual([
      { name: 'OnUnhandledRejection', options: { mode: 'strict' } },
    ]);
  });

  it('reports a server error with the request ID from the header', () => {
    const next = vi.fn();
    const error = new Error('boom');

    sentryErrorReporter(
      error,
      buildRequest({ 'x-request-id': 'req-123' }),
      { locals: {} } as unknown as Response,
      next
    );

    expect(sentry.scope.setTag).toHaveBeenCalledWith('request_id', 'req-123');
    expect(sentry.captureException).toHaveBeenCalledWith(error);
    expect(next).toHaveBeenCalledWith(error);
  });

  it('reports the error without a request ID when none exists', () => {
    sentryErrorReporter(
      new Error('boom'),
      buildRequest(),
      { locals: {} } as unknown as Response,
      vi.fn()
    );

    expect(sentry.scope.setTag).not.toHaveBeenCalledWith(
      'request_id',
      expect.anything()
    );
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
  });

  it('does not report client errors (4xx) but still passes them on', () => {
    const next = vi.fn();
    const error = Object.assign(new Error('not found'), { status: 404 });

    sentryErrorReporter(
      error,
      buildRequest(),
      { locals: {} } as unknown as Response,
      next
    );

    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(error);
  });
  it('does not report domain errors with 401 or 404 status codes to Sentry', () => {
    const next = vi.fn();
    class InvalidCredentialsError extends Error {
      constructor() {
        super('Invalid credentials');
        this.name = 'InvalidCredentialsError';
      }
    }
    class ContestNotFoundError extends Error {
      constructor() {
        super('Contest not found');
        this.name = 'ContestNotFoundError';
      }
    }

    const authError = new InvalidCredentialsError();
    const contestError = new ContestNotFoundError();

    sentryErrorReporter(
      authError,
      buildRequest(),
      { locals: {} } as unknown as Response,
      next
    );
    sentryErrorReporter(
      contestError,
      buildRequest(),
      { locals: {} } as unknown as Response,
      next
    );

    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(authError);
    expect(next).toHaveBeenCalledWith(contestError);
  });

});
