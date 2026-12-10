import { NextFunction, Request, Response } from 'express';
import logger from '@logger';

const isPayloadTooLargeError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'type' in error &&
  error.type === 'entity.too.large';

const isBodyParseError = (error: unknown): boolean => {
  if (error instanceof SyntaxError) {
    const syntaxError = error as SyntaxError & {
      status?: number;
      body?: unknown;
    };
    return syntaxError.status === 400 && 'body' in syntaxError;
  }

  return Boolean(
    typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.parse.failed'
  );
};

export const getStatusCode = (error: unknown): number => {
  if (isPayloadTooLargeError(error)) {
    return 413;
  }

  if (isBodyParseError(error)) {
    return 400;
  }

  if (typeof error === 'object' && error !== null && 'code' in error) {
    if (String((error as { code?: unknown }).code) === 'P2002') {
      return 409;
    }
  }

  if (typeof error === 'object' && error !== null && 'name' in error) {
    const name = String((error as { name?: string }).name);
    const statusByErrorName: Record<string, number> = {
      AlreadyEnrolledError: 409,
      ContestNotFoundError: 404,
      ContestValidationError: 400,
      CourseNotFoundError: 404,
      InvalidCredentialsError: 401,
      InvalidRefreshTokenError: 401,
      InvalidTokenError: 401,
      JsonWebTokenError: 401,
      RefreshTokenExpiredError: 401,
      RefreshTokenNotFoundError: 404,
      RefreshTokenRevokedError: 401,
      TokenExpiredError: 401,
      UnauthorizedError: 401,
      UserAlreadyExistsError: 409,
      UserAlreadyEnrolledError: 409,
      UserNotFoundError: 404,
      ValidationError: 400,
    };

    if (statusByErrorName[name]) {
      return statusByErrorName[name];
    }
  }

  return 500;
};

const getErrorCodeAndMessage = (
  error: unknown,
  statusCode: number
): { code: string; message: string; details?: unknown } => {
  if (isBodyParseError(error)) {
    return {
      code: 'INVALID_JSON_PAYLOAD',
      message: 'Invalid JSON payload',
    };
  }

  if (typeof error === 'object' && error !== null && 'code' in error) {
    if (String((error as { code?: unknown }).code) === 'P2002') {
      return {
        code: 'RESOURCE_EXISTS',
        message: 'Resource already exists',
      };
    }
  }

  if (statusCode === 413) {
    return {
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Payload too large',
    };
  }

  if (statusCode === 404) {
    return {
      code: 'NOT_FOUND',
      message: 'Resource not found',
    };
  }

  if (statusCode === 401) {
    return {
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
    };
  }

  if (statusCode === 409) {
    return {
      code: 'CONFLICT',
      message: 'Resource conflict',
    };
  }

  if (statusCode === 400) {
    let msg = 'Bad request';
    if (typeof error === 'object' && error !== null && 'message' in error) {
      const message = String((error as { message?: string }).message ?? '');
      if (message) {
        msg = message;
      }
    }
    return {
      code: 'BAD_REQUEST',
      message: msg,
    };
  }

  return {
    code: 'INTERNAL_ERROR',
    message: 'Internal server error',
  };
};

export const errorHandler = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const statusCode = getStatusCode(error);
  const { code, message, details } = getErrorCodeAndMessage(error, statusCode);

  let safeError: Error;

  if (isBodyParseError(error)) {
    safeError = new Error('Malformed JSON payload');
    safeError.name = error instanceof Error ? error.name : 'SyntaxError';
    safeError.stack = 'Malformed JSON payload';
  } else if (error instanceof Error) {
    safeError = new Error(error.message);
    safeError.name = error.name;
    safeError.stack = error.stack;
  } else {
    safeError = new Error('Unknown error');
    safeError.name = 'UnknownError';
  }

  logger.error(
    {
      err: safeError,
      method: req.method,
      url: req.originalUrl,
      statusCode,
    },
    'Request failed'
  );

  if (res.headersSent) {
    next(error);
    return;
  }

  const responseBody: { code: string; message: string; details?: unknown } = {
    code,
    message,
  };

  if (details !== undefined) {
    responseBody.details = details;
  }

  res.status(statusCode).json(responseBody);
};
