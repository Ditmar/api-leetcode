import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

const { loggerError } = vi.hoisted(() => ({
  loggerError: vi.fn(),
}));

vi.mock('@logger', () => ({
  default: {
    error: loggerError,
    fatal: vi.fn(),
  },
}));
import { asyncHandler } from '../../src/share/infrastructure/middleware/async-handler';
import { errorHandler } from '../../src/share/infrastructure/middleware/error-handler';

const createResponse = () => {
  const response = {
    headersSent: false,
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };

  return response as unknown as Response & {
    statusCode: number;
    body: unknown;
  };
};

describe('API error handling', () => {
  it('returns a generic 500 for an unexpected Prisma P2025 error', () => {
    const error = Object.assign(new Error('Invalid prisma.user.update() invocation'), {
      code: 'P2025',
    });
    const response = createResponse();

    errorHandler(error, {} as Request, response, vi.fn() as NextFunction);

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  });

  it('returns 409 for a Prisma P2002 duplicate resource', () => {
    const error = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
    });
    const response = createResponse();

    errorHandler(error, {} as Request, response, vi.fn() as NextFunction);

    expect(response.statusCode).toBe(409);
    expect(response.body).toEqual({
      code: 'RESOURCE_EXISTS',
      message: 'Resource already exists',
    });
  });

  it('returns 400 for malformed JSON without exposing its body', () => {
    const error = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      body: '{"password":"SuperSecret123",}',
    });
    const response = createResponse();

    errorHandler(error, { method: 'POST', originalUrl: '/api/auth/login' } as Request, response, vi.fn() as NextFunction);

    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({
      code: 'INVALID_JSON_PAYLOAD',
      message: 'Invalid JSON payload',
    });

    const loggedContext = loggerError.mock.calls[loggerError.mock.calls.length - 1]?.[0];
    expect(JSON.stringify(loggedContext)).not.toContain('SuperSecret123');
    expect(JSON.stringify(loggedContext)).not.toContain('body');
  });

  it('returns 413 for a payload-too-large parser error', () => {
    const error = Object.assign(new Error('request entity too large'), {
      type: 'entity.too.large',
    });
    const response = createResponse();

    errorHandler(error, {} as Request, response, vi.fn() as NextFunction);

    expect(response.statusCode).toBe(413);
    expect(response.body).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Payload too large',
    });
  });

  it('maps a known validation domain error to 400', () => {
    const error = Object.assign(new Error('Password must be at least 6 characters'), {
      name: 'ValidationError',
    });
    const response = createResponse();

    errorHandler(error, {} as Request, response, vi.fn() as NextFunction);

    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({
      code: 'BAD_REQUEST',
      message: 'Password must be at least 6 characters',
    });
  });

  it('passes async handler rejections to next', async () => {
    const rejection = new Error('unexpected');
    const next = vi.fn();
    const handler = asyncHandler(async () => {
      throw rejection;
    });

    handler({} as Request, createResponse(), next);

    await vi.waitFor(() => {
      expect(next).toHaveBeenCalledWith(rejection);
    });
  });
});

