import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request } from 'express';
import type { Logger } from 'pino';
import pinoHttp from 'pino-http';

const requestIdPattern = /^[A-Za-z0-9._-]{1,128}$/;

function requestFields(
  req: IncomingMessage,
  res: ServerResponse,
  responseTime: number
) {
  return {
    method: req.method,
    path: ((req as Partial<Request>).originalUrl ?? req.url)?.split('?', 1)[0],
    status: res.statusCode,
    responseTime,
  };
}

export function createRequestLogger(logger: Logger) {
  return pinoHttp({
    logger,
    quietReqLogger: true,
    quietResLogger: true,
    genReqId(req, res) {
      const suppliedId = req.headers['x-request-id'];
      const id =
        typeof suppliedId === 'string' && requestIdPattern.test(suppliedId)
          ? suppliedId
          : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    customSuccessObject(req, res, { responseTime }) {
      return requestFields(req, res, responseTime);
    },
    customErrorObject(req, res, _error, { responseTime }) {
      return requestFields(req, res, responseTime);
    },
  });
}
