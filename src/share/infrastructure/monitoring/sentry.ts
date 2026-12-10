import * as Sentry from '@sentry/node';
import { getStatusCode } from '../middleware/error-handler';

import { ErrorRequestHandler, Request, RequestHandler } from 'express';
import { config } from '@config';
import { getRequestId } from './request-id';

const REDACTED = '[Filtered]';
const SENSITIVE_KEY =
  /pass(word)?|token|secret|authorization|cookie|api[-_]?key|code|source/i;

const redact = (value: unknown, depth = 0): unknown => {
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => redact(item, depth + 1));

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : redact(item, depth + 1),
    ])
  );
};

export const scrubEvent = <T extends Sentry.ErrorEvent>(event: T): T => {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    if (event.request.url) {
      event.request.url = event.request.url.split(/[?#]/)[0];
    }
    event.request.headers = undefined;
  }

  delete event.user;
  event.breadcrumbs = undefined;

  for (const exception of event.exception?.values ?? []) {
    exception.value = REDACTED;
    for (const frame of exception.stacktrace?.frames ?? []) {
      delete frame.pre_context;
      delete frame.context_line;
      delete frame.post_context;
    }
  }

  if (event.extra) event.extra = redact(event.extra) as typeof event.extra;
  if (event.contexts) {
    event.contexts = redact(event.contexts) as typeof event.contexts;
  }

  return event;
};

let enabled = false;

export const initSentry = (): boolean => {
  const dsn = config.monitoring.sentryDsn;
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: config.app.nodeEnv,
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    integrations: [Sentry.onUnhandledRejectionIntegration({ mode: 'strict' })],
    beforeSend: scrubEvent,
  });
  enabled = true;
  return true;
};

export const flushSentry = async (timeoutMs = 2000): Promise<void> => {
  if (enabled) await Sentry.flush(timeoutMs);
};

const statusOf = (err: unknown): number => {
  const candidate = err as { status?: unknown; statusCode?: unknown };
  const status = candidate?.status ?? candidate?.statusCode;
  if (typeof status === 'number') {
    return status;
  }
  return getStatusCode(err);
};

const routeOf = (req: Request): string =>
  `${req.baseUrl}${req.route?.path ?? ''}` || 'unmatched';

const reportToSentry = (req: Request, report: () => void): void => {
  Sentry.withScope(scope => {
    const requestId = getRequestId(req);
    if (requestId) scope.setTag('request_id', requestId);
    scope.setTag('http.method', req.method);
    scope.setTag('http.route', routeOf(req));
    report();
  });
};

export const sentryErrorReporter: ErrorRequestHandler = (
  err,
  req,
  res,
  next
) => {
  if (enabled && statusOf(err) >= 500) {
    res.locals.sentryReported = true;
    reportToSentry(req, () => Sentry.captureException(err));
  }
  next(err);
};

export const sentryResponseReporter: RequestHandler = (req, res, next) => {
  res.once('finish', () => {
    if (!enabled || res.statusCode < 500 || res.locals.sentryReported) return;

    res.locals.sentryReported = true;
    const route = routeOf(req);
    reportToSentry(req, () =>
      Sentry.captureEvent({
        message: `HTTP ${res.statusCode} ${req.method} ${route}`,
        level: 'error',
        fingerprint: ['http-5xx', String(res.statusCode), req.method, route],
      })
    );
  });
  next();
};
