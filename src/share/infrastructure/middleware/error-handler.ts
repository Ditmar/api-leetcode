import { NextFunction, Request, Response } from 'express';
import logger from '@logger';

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

const getHttpErrorStatus = (error: unknown): number | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const errorWithStatus = error as {
    statusCode?: unknown;
    status?: unknown;
  };
  for (const key of ['statusCode', 'status'] as const) {
    if (key in error) {
      const statusCode = Number(errorWithStatus[key]);
      if (
        Number.isInteger(statusCode) &&
        statusCode >= 400 &&
        statusCode <= 599
      ) {
        return statusCode;
      }
    }
  }

  return undefined;
};

const getStatusCode = (error: unknown): number => {
  const httpErrorStatus = getHttpErrorStatus(error);
  if (httpErrorStatus !== undefined) {
    return httpErrorStatus;
  }

  if (isBodyParseError(error)) {
    return 400;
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

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes('not found')) {
      return 404;
    }
    if (
      message.includes('cannot be empty') ||
      message.includes('must be at least') ||
      message.includes('invalid email format') ||
      message.includes('invalid slug format') ||
      message.includes('invalid difficulty')
    ) {
      return 400;
    }
    if (message.includes('submission already exists')) {
      return 409;
    }
    if (message.includes('unauthorized')) {
      return 403;
    }
    if (
      message.includes('invalid session') ||
      message.includes('session is not active') ||
      message.includes('session does not match') ||
      message.includes('session does not belong to') ||
      message.includes('test is not active') ||
      message.includes('test has no questions') ||
      message.includes('userid is required')
    ) {
      return 400;
    }
    if (message.includes('session has expired')) {
      return 403;
    }
  }

  return 500;
};

const getClientMessage = (error: unknown, statusCode: number): string => {
  if (isBodyParseError(error)) {
    return 'Invalid JSON payload';
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = String((error as { message?: string }).message ?? '');
    if (message && statusCode < 500) {
      return message;
    }
  }

  if (statusCode === 404) {
    return 'Resource not found';
  }

  if (statusCode === 401) {
    return 'Unauthorized';
  }

  if (statusCode === 400) {
    return 'Bad request';
  }

  return 'Internal server error';
};

export const errorHandler = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const statusCode = getStatusCode(error);
  const message = getClientMessage(error, statusCode);

  logger.error(
    {
      err: error,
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

  res.status(statusCode).json({
    success: false,
    error: message,
  });
};
